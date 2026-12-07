import type {
  ConceptNode,
  LemmaRecord,
  PackManifest,
  PhraseRecord,
  SenseRecord
} from '../types/schema';
import type { DataRepository } from '../db/DataRepository';
import { createInitialConceptCards } from './scheduler';

export const DEFAULT_PACK_BASE_URL = '/packs/w1_triad_50';

export interface PackBootstrapStatus {
  offlineReady: boolean;
  cachedConcepts: number;
  totalConcepts: number;
  packVersion: string;
  error?: string;
}

export async function bootstrapDefaultPack(
  repo: DataRepository,
  packBaseUrl: string = DEFAULT_PACK_BASE_URL
): Promise<PackBootstrapStatus> {
  // Request persistent storage so Android Chrome does not evict IndexedDB
  if (navigator.storage?.persist) {
    void navigator.storage.persist();
  }

  const manifestRes = await fetch(`${packBaseUrl}/manifest.json`);
  if (!manifestRes.ok) {
    throw new Error('Could not load pack manifest.json');
  }
  const manifest: PackManifest = await manifestRes.json();

  const installed = await repo.getInstalledPacks();
  const current = installed.find((p) => p.pack_id === manifest.pack_id);

  if (!current || current.content_version !== manifest.content_version) {
    const [conceptsRes, lemmasRes, sensesRes, phrasesRes] = await Promise.all([
      fetch(`${packBaseUrl}/${manifest.files.data_file}`),
      fetch(`${packBaseUrl}/${manifest.files.lemmas_file ?? 'data/lemmas.json'}`),
      fetch(`${packBaseUrl}/${manifest.files.senses_file ?? 'data/senses.json'}`),
      fetch(`${packBaseUrl}/${manifest.files.phrases_file ?? 'data/phrases.json'}`)
    ]);

    const [concepts, lemmas, senses, phrases]: [
      ConceptNode[],
      LemmaRecord[],
      SenseRecord[],
      PhraseRecord[]
    ] = await Promise.all([
      conceptsRes.json(),
      lemmasRes.json(),
      sensesRes.json(),
      phrasesRes.json()
    ]);

    await repo.installOrUpgradePack({
      manifest,
      concepts,
      lemmas,
      senses,
      phrases
    });

    // Seed FSRS cards ONLY for concepts that do not yet exist in user_fsrs_state
    const existingCards = await repo.getAllFsrsCards();
    const existingIds = new Set(existingCards.map((c) => c.card_id));
    const missingCards = concepts
      .flatMap((c) => createInitialConceptCards(c))
      .filter((card) => !existingIds.has(card.card_id));

    if (missingCards.length > 0) {
      await repo.bulkUpsertFsrsCards(missingCards);
    }
  }

  // Warm Cache API for Audio Sprites so Offline-Ready badge reflects actual cached state
  let offlineReady = false;
  try {
    if ('caches' in window) {
      const cache = await caches.open('triad-pack-assets-v1');
      for (const sprite of manifest.files.audio_sprites) {
        const spriteUrl = `${packBaseUrl}/${sprite.file}`;
        const hit = await cache.match(spriteUrl);
        if (!hit) {
          await cache.add(spriteUrl);
        }
      }
      offlineReady = true;
    } else {
      offlineReady = true;
    }
  } catch {
    offlineReady = false;
  }

  const allConcepts = await repo.getAllConcepts();
  return {
    offlineReady,
    cachedConcepts: allConcepts.length,
    totalConcepts: manifest.concept_count,
    packVersion: manifest.content_version
  };
}

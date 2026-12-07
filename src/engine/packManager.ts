import type { DataRepository } from '../db/DataRepository';
import type {
  ConceptNode,
  LangCode,
  LemmaRecord,
  PackManifest,
  PhraseRecord,
  SenseRecord
} from '../types/schema';
import { createInitialConceptCards } from './scheduler';

export interface PackCatalogEntry {
  pack_id: string;
  title: string;
  wave: 1 | 2 | 3;
  languages: LangCode[];
  description: string;
  localBaseUrl: string;
  estimatedSizeLabel: string;
}

export const PACK_CATALOG: PackCatalogEntry[] = [
  {
    pack_id: 'pack_w1_triad_50',
    title: 'Wave 1 — Primary Triad (TA | EN | TR)',
    wave: 1,
    languages: ['ta', 'en', 'tr'],
    description:
      '50 real-friction C1/C2 concepts: Tamil roots, Turkish→English nuance gaps, false friends, and idioms.',
    localBaseUrl: '/packs/w1_triad_50',
    estimatedSizeLabel: '1.5 MB'
  },
  {
    pack_id: 'w2_uae_ar_hi_ml',
    title: 'Wave 2 — UAE Daily Utility (AR | HI | ML)',
    wave: 2,
    languages: ['ar', 'hi', 'ml'],
    description:
      '15 UAE daily concepts: Arabic MSA + Gulf spoken, Hindi Latin phonetic, and Malayalam with Tamil-cognate bridges.',
    localBaseUrl: '/packs/w2_uae_ar_hi_ml',
    estimatedSizeLabel: '412 KB'
  },
  {
    pack_id: 'w3_si_fr_es_zh',
    title: 'Wave 3 — Heritage & Global (SI | FR | ES | ZH)',
    wave: 3,
    languages: ['si', 'fr', 'es', 'zh'],
    description:
      '8 heritage & global starter concepts: Sinhala script, French/Spanish phonetic overlays, and tone-coded Pinyin Mandarin.',
    localBaseUrl: '/packs/w3_si_fr_es_zh',
    estimatedSizeLabel: '204 KB'
  }
];

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url} (HTTP ${res.status})`);
  }
  return (await res.json()) as T;
}

export async function installCatalogPack(
  repo: DataRepository,
  entry: PackCatalogEntry,
  enableModes3And4 = true
): Promise<{ manifest: PackManifest; newCardsCreated: number }> {
  const base = entry.localBaseUrl;
  const manifest = await fetchJson<PackManifest>(`${base}/manifest.json`);

  const [concepts, lemmas, senses, phrases] = await Promise.all([
    fetchJson<ConceptNode[]>(`${base}/${manifest.files.data_file}`),
    fetchJson<LemmaRecord[]>(`${base}/${manifest.files.lemmas_file ?? 'lemmas.json'}`),
    fetchJson<SenseRecord[]>(`${base}/${manifest.files.senses_file ?? 'senses.json'}`),
    fetchJson<PhraseRecord[]>(`${base}/${manifest.files.phrases_file ?? 'phrases.json'}`)
  ]);

  await repo.installOrUpgradePack({ manifest, concepts, lemmas, senses, phrases });

  const existingCards = await repo.getAllFsrsCards();
  const existingIds = new Set(existingCards.map((c) => c.card_id));
  const missingCards = [];
  for (const concept of concepts) {
    for (const card of createInitialConceptCards(concept, new Date(), enableModes3And4)) {
      if (!existingIds.has(card.card_id)) {
        missingCards.push(card);
      }
    }
  }
  if (missingCards.length > 0) {
    await repo.bulkUpsertFsrsCards(missingCards);
  }

  return { manifest, newCardsCreated: missingCards.length };
}

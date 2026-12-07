import Dexie, { type Table } from 'dexie';
import type {
  BackupEnvelopeV1,
  ConceptNode,
  InstalledPackRow,
  LangCode,
  LemmaLookupResult,
  LemmaRecord,
  MergeReport,
  PhraseRecord,
  QuickCaptureRow,
  ReviewLogRow,
  SenseRecord,
  UserFsrsRow,
  UserOverrideRow,
  UserSettings
} from '../types/schema';
import { normalizeText } from '../utils/normalize';
import {
  CURRENT_BACKUP_SCHEMA_VERSION,
  mergeBackupV1,
  migrateBackupEnvelope
} from '../utils/backup';
import type { DataRepository, PackLoadPayload } from './DataRepository';

interface ConceptRow {
  concept_id: string;
  pack_id: string;
  wave: number;
  tier: string;
  gap_type: string;
  payload: ConceptNode;
}

class TriadLexiconDexie extends Dexie {
  // Read-only Content Layer
  installed_packs!: Table<InstalledPackRow, string>;
  concepts!: Table<ConceptRow, string>;
  lemmas!: Table<LemmaRecord, string>;
  senses!: Table<SenseRecord, string>;
  phrases!: Table<PhraseRecord, string>;

  // Mutable User State Layer
  user_fsrs_state!: Table<UserFsrsRow, string>;
  quick_capture_cards!: Table<QuickCaptureRow, string>;
  user_overrides!: Table<UserOverrideRow, string>;
  review_logs!: Table<ReviewLogRow, string>;
  settings!: Table<UserSettings, string>;

  constructor() {
    super('TriadLexiconDB_v1');
    this.version(1).stores({
      installed_packs: 'pack_id',
      concepts: 'concept_id, pack_id, wave, gap_type',
      lemmas: 'lemma_id, pack_id, [lang+headword_norm]',
      senses: 'sense_id, lemma_id, pack_id',
      phrases: 'phrase_id, pack_id, lang, phrase_norm',
      user_fsrs_state: 'card_id, [due_iso+buried_until_date], concept_id, card_tier',
      quick_capture_cards: 'qcard_id, lang, needs_triad_enrichment, created_at_iso',
      user_overrides: 'override_id, concept_id',
      review_logs: 'log_id, card_id, reviewed_at_iso',
      settings: 'id'
    });
  }
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  id: 'singleton',
  daily_new_concepts_cap: 5,
  target_retention_primary: 0.92,
  drawer_depth_cap: 4,
  sprint_size: 10,
  backlog_spread_days: 5,
  updated_at_iso: new Date(0).toISOString()
};

export class WebStorageAdapter implements DataRepository {
  private db: TriadLexiconDexie;

  constructor() {
    this.db = new TriadLexiconDexie();
  }

  async getInstalledPacks(): Promise<InstalledPackRow[]> {
    return this.db.installed_packs.toArray();
  }

  async installOrUpgradePack(payload: PackLoadPayload): Promise<void> {
    const packId = payload.manifest.pack_id;
    // Strictly touch ONLY Read-Only Content tables; User State tables remain untouched.
    await this.db.transaction(
      'rw',
      [
        this.db.installed_packs,
        this.db.concepts,
        this.db.lemmas,
        this.db.senses,
        this.db.phrases
      ],
      async () => {
        await this.db.concepts.where('pack_id').equals(packId).delete();
        await this.db.lemmas.where('pack_id').equals(packId).delete();
        await this.db.senses.where('pack_id').equals(packId).delete();
        await this.db.phrases.where('pack_id').equals(packId).delete();

        await this.db.concepts.bulkPut(
          payload.concepts.map((c) => ({
            concept_id: c.concept_id,
            pack_id: packId,
            wave: c.wave,
            tier: c.tier,
            gap_type: c.gap_type,
            payload: c
          }))
        );
        await this.db.lemmas.bulkPut(payload.lemmas);
        await this.db.senses.bulkPut(payload.senses);
        await this.db.phrases.bulkPut(payload.phrases);

        await this.db.installed_packs.put({
          pack_id: packId,
          schema_version: payload.manifest.schema_version,
          content_version: payload.manifest.content_version,
          total_bytes: payload.manifest.total_bytes,
          installed_at: new Date().toISOString()
        });
      }
    );
  }

  async getAllConcepts(): Promise<ConceptNode[]> {
    const rows = await this.db.concepts.toArray();
    return rows.map((r) => r.payload);
  }

  async getConcept(conceptId: string): Promise<ConceptNode | null> {
    const row = await this.db.concepts.get(conceptId);
    return row ? row.payload : null;
  }

  async getLemmaWithSenses(
    lemmaId: string,
    senseId?: string
  ): Promise<LemmaLookupResult | null> {
    const lemma = await this.db.lemmas.get(lemmaId);
    if (!lemma) return null;
    const senses = await this.db.senses.where('lemma_id').equals(lemmaId).toArray();
    const matched_sense = senseId
      ? senses.find((s) => s.sense_id === senseId) ?? senses[0]
      : senses[0];

    // Check if any ConceptNode uses this lemma_id as a headword
    const allConcepts = await this.getAllConcepts();
    const matchingConcept = allConcepts.find((c) =>
      Object.values(c.entries).some((entry) => entry?.lemma_id === lemmaId)
    );

    return {
      lemma,
      senses,
      matched_sense,
      concept_id: matchingConcept?.concept_id
    };
  }

  async getPhrase(phraseId: string): Promise<PhraseRecord | null> {
    return (await this.db.phrases.get(phraseId)) ?? null;
  }

  async searchLemmas(lang: LangCode, query: string, limit = 20): Promise<LemmaRecord[]> {
    const norm = normalizeText(query, lang);
    if (!norm) return [];
    const allForLang = await this.db.lemmas
      .where('[lang+headword_norm]')
      .between([lang, norm], [lang, norm + '\uffff'])
      .limit(limit)
      .toArray();
    return allForLang;
  }

  async getSettings(): Promise<UserSettings> {
    const existing = await this.db.settings.get('singleton');
    return existing ?? DEFAULT_USER_SETTINGS;
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    await this.db.settings.put({
      ...settings,
      id: 'singleton',
      updated_at_iso: new Date().toISOString()
    });
  }

  async getAllFsrsCards(): Promise<UserFsrsRow[]> {
    return this.db.user_fsrs_state.toArray();
  }

  async bulkUpsertFsrsCards(cards: UserFsrsRow[]): Promise<void> {
    await this.db.user_fsrs_state.bulkPut(cards);
  }

  async saveReviewTransaction(
    updatedCard: UserFsrsRow,
    logRow: ReviewLogRow,
    siblingCardIdsToBury: string[],
    buriedUntilDate: string
  ): Promise<void> {
    await this.db.transaction(
      'rw',
      [this.db.user_fsrs_state, this.db.review_logs],
      async () => {
        await this.db.user_fsrs_state.put(updatedCard);
        await this.db.review_logs.put(logRow);
        const nowIso = new Date().toISOString();
        for (const sibId of siblingCardIdsToBury) {
          const sib = await this.db.user_fsrs_state.get(sibId);
          if (sib) {
            await this.db.user_fsrs_state.put({
              ...sib,
              buried_until_date: buriedUntilDate,
              updated_at_iso: nowIso
            });
          }
        }
      }
    );
  }

  async getQuickCaptures(): Promise<QuickCaptureRow[]> {
    return this.db.quick_capture_cards.orderBy('created_at_iso').reverse().toArray();
  }

  async upsertQuickCapture(
    card: QuickCaptureRow,
    initialFsrs: UserFsrsRow
  ): Promise<void> {
    await this.db.transaction(
      'rw',
      [this.db.quick_capture_cards, this.db.user_fsrs_state],
      async () => {
        await this.db.quick_capture_cards.put(card);
        await this.db.user_fsrs_state.put(initialFsrs);
      }
    );
  }

  async markQuickCapturesExported(
    qcardIds: string[],
    exportedAtIso: string
  ): Promise<void> {
    await this.db.transaction('rw', this.db.quick_capture_cards, async () => {
      for (const id of qcardIds) {
        const row = await this.db.quick_capture_cards.get(id);
        if (row) {
          await this.db.quick_capture_cards.put({
            ...row,
            exported_at_iso: exportedAtIso,
            updated_at_iso: exportedAtIso
          });
        }
      }
    });
  }

  async getUserOverrides(conceptId?: string): Promise<UserOverrideRow[]> {
    if (conceptId) {
      return this.db.user_overrides.where('concept_id').equals(conceptId).toArray();
    }
    return this.db.user_overrides.toArray();
  }

  async saveUserOverride(override: UserOverrideRow): Promise<void> {
    await this.db.user_overrides.put(override);
  }

  async getReviewLogs(): Promise<ReviewLogRow[]> {
    return this.db.review_logs.toArray();
  }

  async exportBackupV1(appVersion: string): Promise<BackupEnvelopeV1> {
    const [
      user_fsrs_state,
      quick_capture_cards,
      user_overrides,
      review_logs,
      settings
    ] = await Promise.all([
      this.getAllFsrsCards(),
      this.getQuickCaptures(),
      this.getUserOverrides(),
      this.getReviewLogs(),
      this.getSettings()
    ]);

    return {
      backup_schema_version: CURRENT_BACKUP_SCHEMA_VERSION,
      app_version: appVersion,
      exported_at_iso: new Date().toISOString(),
      device_label: 'Android-PWA-Milestone1',
      payload: {
        user_fsrs_state,
        quick_capture_cards: quick_capture_cards.map((c) => ({
          ...c,
          voice_memo_path: c.voice_memo_path?.startsWith('data:') ? null : c.voice_memo_path
        })),
        user_overrides,
        review_logs,
        settings
      }
    };
  }

  async importBackupV1(rawEnvelope: BackupEnvelopeV1): Promise<MergeReport> {
    const validated = migrateBackupEnvelope(rawEnvelope);
    const localSnapshot = {
      user_fsrs_state: await this.getAllFsrsCards(),
      quick_capture_cards: await this.getQuickCaptures(),
      user_overrides: await this.getUserOverrides(),
      review_logs: await this.getReviewLogs(),
      settings: await this.getSettings()
    };

    const { merged, report } = mergeBackupV1(localSnapshot, validated);

    await this.db.transaction(
      'rw',
      [
        this.db.user_fsrs_state,
        this.db.quick_capture_cards,
        this.db.user_overrides,
        this.db.review_logs,
        this.db.settings
      ],
      async () => {
        await this.db.user_fsrs_state.bulkPut(merged.user_fsrs_state);
        await this.db.quick_capture_cards.bulkPut(merged.quick_capture_cards);
        await this.db.user_overrides.bulkPut(merged.user_overrides);
        await this.db.review_logs.bulkPut(merged.review_logs);
        await this.db.settings.put(merged.settings);
      }
    );

    return report;
  }
}

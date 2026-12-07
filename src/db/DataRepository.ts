import type {
  BackupEnvelopeV1,
  ConceptNode,
  InstalledPackRow,
  LangCode,
  LemmaLookupResult,
  LemmaRecord,
  MergeReport,
  PackManifest,
  PhraseRecord,
  QuickCaptureRow,
  ReviewLogRow,
  SenseRecord,
  UserFsrsRow,
  UserOverrideRow,
  UserSettings
} from '../types/schema';

export interface PackLoadPayload {
  manifest: PackManifest;
  concepts: ConceptNode[];
  lemmas: LemmaRecord[];
  senses: SenseRecord[];
  phrases: PhraseRecord[];
}

export interface DataRepository {
  // Read-only Content Pack Layer
  getInstalledPacks(): Promise<InstalledPackRow[]>;
  installOrUpgradePack(payload: PackLoadPayload): Promise<void>;
  getAllConcepts(): Promise<ConceptNode[]>;
  getConcept(conceptId: string): Promise<ConceptNode | null>;
  getLemmaWithSenses(lemmaId: string, senseId?: string): Promise<LemmaLookupResult | null>;
  getPhrase(phraseId: string): Promise<PhraseRecord | null>;
  searchLemmas(lang: LangCode, query: string, limit?: number): Promise<LemmaRecord[]>;

  // Mutable User State Layer (Never dropped by pack upgrades)
  getSettings(): Promise<UserSettings>;
  saveSettings(settings: UserSettings): Promise<void>;
  getAllFsrsCards(): Promise<UserFsrsRow[]>;
  bulkUpsertFsrsCards(cards: UserFsrsRow[]): Promise<void>;
  saveReviewTransaction(
    updatedCard: UserFsrsRow,
    logRow: ReviewLogRow,
    siblingCardIdsToBury: string[],
    buriedUntilDate: string
  ): Promise<void>;
  getQuickCaptures(): Promise<QuickCaptureRow[]>;
  upsertQuickCapture(card: QuickCaptureRow, initialFsrs: UserFsrsRow): Promise<void>;
  markQuickCapturesExported(qcardIds: string[], exportedAtIso: string): Promise<void>;
  getUserOverrides(conceptId?: string): Promise<UserOverrideRow[]>;
  saveUserOverride(override: UserOverrideRow): Promise<void>;
  getReviewLogs(): Promise<ReviewLogRow[]>;
  exportBackupV1(appVersion: string): Promise<BackupEnvelopeV1>;
  importBackupV1(envelope: BackupEnvelopeV1): Promise<MergeReport>;
}

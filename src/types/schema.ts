export type LangCode =
  | 'ta'
  | 'en'
  | 'tr'
  | 'ar'
  | 'hi'
  | 'ml'
  | 'si'
  | 'fr'
  | 'es'
  | 'zh';

export type PrimaryLangCode = 'ta' | 'en' | 'tr';

export type RecallMode =
  | 'm1_ta_dual'
  | 'm2_gap_fill'
  | 'm3_mono_def'
  | 'm4_audio_first';

export type Milestone1RecallMode = 'm1_ta_dual' | 'm2_gap_fill';

export type GapType = 'direct' | 'asymmetric_gap' | 'false_friend' | 'idiom';

export type ContextChip = 'office' | 'street' | 'reading' | 'conversation';

export interface TokenSpan {
  display: string;
  lemma_id?: string;
  sense_id?: string;
  phrase_id?: string;
  lang: LangCode;
  is_tappable: boolean;
}

export interface AudioSpriteSlice {
  sprite_file: string;
  start_ms: number;
  duration_ms: number;
}

export interface AudioSpriteRef extends AudioSpriteSlice {
  slow_sprite_ref?: AudioSpriteSlice;
}

export interface ArabicExtension {
  script_msa: string;
  spoken_gulf_uae: string;
  spoken_gulf_phonetic: string;
  spoken_audio: AudioSpriteRef;
}

export interface ChineseExtension {
  pinyin_numbered: string;
  tone_pattern: number[];
}

export interface CognateBridge {
  source_primary_lang: PrimaryLangCode;
  source_word: string;
  relationship: 'direct_cognate' | 'loanword' | 'shared_root' | 'false_friend';
  bridge_note: string;
}

export interface LanguageEntry {
  lemma_id: string;
  sense_id: string;
  headword: string;
  phonetic_guide: string;
  ipa?: string;
  register: 'formal' | 'neutral' | 'colloquial' | 'literary';
  audio: AudioSpriteRef;
  definition_tokens: TokenSpan[];
  example_tokens: TokenSpan[];
  collocations?: string[];
  arabic_ext?: ArabicExtension;
  chinese_ext?: ChineseExtension;
  cognate_bridge?: CognateBridge;
}

export interface ConceptNode {
  concept_id: string;
  wave: 1 | 2 | 3;
  tier: 'primary_advanced' | 'secondary_beginner';
  cefr: 'A1' | 'A2' | 'B2' | 'C1' | 'C2';
  gap_type: GapType;
  domain_tags: string[];
  visual: {
    kind: 'photo' | 'visual_metaphor' | 'life_anchor';
    webp_path: string;
    alt_text: string;
  };
  life_anchor_context?: {
    region: 'sri_lanka' | 'turkey' | 'uae';
    scene_cue: string;
  };
  false_friend_warnings: Array<{
    lang_a: LangCode;
    lang_b: LangCode;
    note: string;
  }>;
  entries: Partial<Record<LangCode, LanguageEntry>>;
}

export interface LemmaRecord {
  lemma_id: string;
  pack_id: string;
  lang: LangCode;
  headword_raw: string;
  headword_norm: string;
  phonetic_guide?: string;
  ipa?: string;
  audio?: AudioSpriteRef;
}

export interface SenseRecord {
  sense_id: string;
  lemma_id: string;
  pack_id: string;
  pos: string;
  definition_tokens: TokenSpan[];
  example_tokens?: TokenSpan[];
  triad_links?: Partial<Record<PrimaryLangCode, string>>;
  audio?: AudioSpriteRef;
}

export interface PhraseRecord {
  phrase_id: string;
  pack_id: string;
  lang: LangCode;
  phrase_text: string;
  phrase_norm: string;
  definition_tokens: TokenSpan[];
  example_tokens?: TokenSpan[];
  triad_links?: Partial<Record<PrimaryLangCode, string>>;
  audio?: AudioSpriteRef;
}

export interface PackManifest {
  pack_id: string;
  schema_version: number;
  content_version: string;
  wave: 1 | 2 | 3;
  languages: LangCode[];
  concept_count: number;
  lemma_count: number;
  total_bytes: number;
  sha256: string;
  storage_format: 'json_static_m1' | 'sqlite_shard_m2';
  files: {
    data_file: string;
    lemmas_file?: string;
    senses_file?: string;
    phrases_file?: string;
    audio_sprites: Array<{ file: string; bytes: number; sha256: string }>;
    webp_bundle_index: string;
  };
  built_at_iso: string;
}

export interface InstalledPackRow {
  pack_id: string;
  schema_version: number;
  content_version: string;
  total_bytes: number;
  installed_at: string;
}

export interface UserFsrsRow {
  card_id: string;
  card_tier: 'triad_concept' | 'quick_capture';
  concept_id: string | null;
  lemma_id: string | null;
  target_lang: LangCode;
  recall_mode: RecallMode;
  state: number;
  due_iso: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  buried_until_date: string | null;
  last_review_iso: string | null;
  updated_at_iso: string;
}

export interface QuickCaptureRow {
  qcard_id: string;
  lang: LangCode;
  raw_text: string;
  context_chip: ContextChip;
  user_note: string | null;
  voice_memo_path: string | null;
  needs_triad_enrichment: 0 | 1;
  exported_at_iso: string | null;
  created_at_iso: string;
  updated_at_iso: string;
}

export interface UserOverrideRow {
  override_id: string;
  concept_id: string;
  field_key: 'life_anchor_cue' | 'custom_note' | 'preferred_tr' | 'custom_photo';
  override_value: string;
  updated_at_iso: string;
}

export interface ReviewLogRow {
  log_id: string;
  card_id: string;
  rating: 1 | 2 | 3 | 4;
  response_ms: number;
  shadow_replays: number;
  tap_recursion_depth: number;
  tapped_lemma_ids?: string[];
  reviewed_at_iso: string;
}

export interface UserSettings {
  id: 'singleton';
  daily_new_concepts_cap: number;
  target_retention_primary: number;
  drawer_depth_cap: number;
  sprint_size: number;
  backlog_spread_days: number;
  online_fallback_worker_url?: string;
  updated_at_iso: string;
}

export interface BackupEnvelopeV1 {
  backup_schema_version: 1;
  app_version: string;
  exported_at_iso: string;
  device_label: string;
  payload: {
    user_fsrs_state: UserFsrsRow[];
    quick_capture_cards: QuickCaptureRow[];
    user_overrides: UserOverrideRow[];
    review_logs: ReviewLogRow[];
    settings: UserSettings;
  };
}

export interface MergeReport {
  fsrs_updated: number;
  fsrs_skipped_older: number;
  captures_merged: number;
  overrides_merged: number;
  logs_added: number;
}

export interface LemmaLookupResult {
  lemma: LemmaRecord;
  senses: SenseRecord[];
  matched_sense?: SenseRecord;
  concept_id?: string;
}

export interface ActiveReviewItem {
  fsrs: UserFsrsRow;
  concept?: ConceptNode;
  quickCapture?: QuickCaptureRow;
  customNote?: string;
  retrievability: number;
}

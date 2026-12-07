import type {
  BackupEnvelopeV1,
  MergeReport,
  QuickCaptureRow,
  ReviewLogRow,
  UserFsrsRow,
  UserOverrideRow,
  UserSettings
} from '../types/schema';

export const CURRENT_BACKUP_SCHEMA_VERSION = 1;

export interface LocalUserStateSnapshot {
  user_fsrs_state: UserFsrsRow[];
  quick_capture_cards: QuickCaptureRow[];
  user_overrides: UserOverrideRow[];
  review_logs: ReviewLogRow[];
  settings: UserSettings;
}

export interface MergedUserStateResult {
  merged: LocalUserStateSnapshot;
  report: MergeReport;
}

export function migrateBackupEnvelope(raw: unknown): BackupEnvelopeV1 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid backup JSON: expected an object.');
  }
  const obj = raw as Record<string, unknown>;
  const version = Number(obj.backup_schema_version);
  if (!Number.isInteger(version) || version < 1) {
    throw new Error('Invalid backup_schema_version.');
  }
  if (version > CURRENT_BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `Backup schema v${version} is newer than app schema v${CURRENT_BACKUP_SCHEMA_VERSION}. Please update Triad Lexicon first.`
    );
  }
  return raw as BackupEnvelopeV1;
}

/**
 * Deterministic Conflict-Merge Rules (Workstream A4):
 * - user_fsrs_state, quick_capture_cards, user_overrides, settings:
 *   Last-Write-Wins on updated_at_iso (never overwrite newer local state with older backup).
 * - review_logs: pure set-union deduplicated by log_id (append-only, zero history loss).
 */
export function mergeBackupV1(
  local: LocalUserStateSnapshot,
  incoming: BackupEnvelopeV1
): MergedUserStateResult {
  const fsrsMap = new Map<string, UserFsrsRow>();
  for (const row of local.user_fsrs_state) fsrsMap.set(row.card_id, row);

  let fsrs_updated = 0;
  let fsrs_skipped_older = 0;
  for (const inc of incoming.payload.user_fsrs_state) {
    const existing = fsrsMap.get(inc.card_id);
    if (!existing || inc.updated_at_iso > existing.updated_at_iso) {
      fsrsMap.set(inc.card_id, inc);
      fsrs_updated++;
    } else {
      fsrs_skipped_older++;
    }
  }

  const captureMap = new Map<string, QuickCaptureRow>();
  for (const row of local.quick_capture_cards) captureMap.set(row.qcard_id, row);
  let captures_merged = 0;
  for (const inc of incoming.payload.quick_capture_cards) {
    const existing = captureMap.get(inc.qcard_id);
    if (!existing || inc.updated_at_iso > existing.updated_at_iso) {
      captureMap.set(inc.qcard_id, inc);
      captures_merged++;
    }
  }

  const overrideMap = new Map<string, UserOverrideRow>();
  for (const row of local.user_overrides) overrideMap.set(row.override_id, row);
  let overrides_merged = 0;
  for (const inc of incoming.payload.user_overrides) {
    const existing = overrideMap.get(inc.override_id);
    if (!existing || inc.updated_at_iso > existing.updated_at_iso) {
      overrideMap.set(inc.override_id, inc);
      overrides_merged++;
    }
  }

  const logMap = new Map<string, ReviewLogRow>();
  for (const row of local.review_logs) logMap.set(row.log_id, row);
  let logs_added = 0;
  for (const inc of incoming.payload.review_logs) {
    if (!logMap.has(inc.log_id)) {
      logMap.set(inc.log_id, inc);
      logs_added++;
    }
  }

  const mergedSettings =
    incoming.payload.settings &&
    incoming.payload.settings.updated_at_iso > local.settings.updated_at_iso
      ? incoming.payload.settings
      : local.settings;

  return {
    merged: {
      user_fsrs_state: Array.from(fsrsMap.values()),
      quick_capture_cards: Array.from(captureMap.values()),
      user_overrides: Array.from(overrideMap.values()),
      review_logs: Array.from(logMap.values()),
      settings: mergedSettings
    },
    report: {
      fsrs_updated,
      fsrs_skipped_older,
      captures_merged,
      overrides_merged,
      logs_added
    }
  };
}

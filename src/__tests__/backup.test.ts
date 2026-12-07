import { describe, expect, it } from 'vitest';
import { mergeBackupV1, migrateBackupEnvelope } from '../utils/backup';
import { DEFAULT_USER_SETTINGS } from '../db/WebStorageAdapter';
import type { BackupEnvelopeV1, UserFsrsRow } from '../types/schema';

const makeCard = (cardId: string, updatedIso: string, stability: number): UserFsrsRow => ({
  card_id: cardId,
  card_tier: 'triad_concept',
  concept_id: 'c_0001_nuance',
  lemma_id: null,
  target_lang: 'en',
  recall_mode: 'm2_gap_fill',
  state: 2,
  due_iso: '2026-12-10T09:00:00Z',
  stability,
  difficulty: 5,
  elapsed_days: 1,
  scheduled_days: 3,
  reps: 2,
  lapses: 0,
  buried_until_date: null,
  last_review_iso: updatedIso,
  updated_at_iso: updatedIso
});

describe('BackupEnvelopeV1 Migration & Last-Write-Wins Merge', () => {
  it('preserves newer local FSRS state while adopting newer incoming rows and unioning logs', () => {
    const local = {
      user_fsrs_state: [
        makeCard('card::c1', '2026-12-07T12:00:00Z', 20), // Newer locally
        makeCard('card::c2', '2026-12-05T12:00:00Z', 5)   // Older locally
      ],
      quick_capture_cards: [],
      user_overrides: [],
      review_logs: [
        {
          log_id: 'log-1',
          card_id: 'card::c1',
          rating: 3 as const,
          response_ms: 1200,
          shadow_replays: 1,
          tap_recursion_depth: 1,
          reviewed_at_iso: '2026-12-07T12:00:00Z'
        }
      ],
      settings: DEFAULT_USER_SETTINGS
    };

    const incoming: BackupEnvelopeV1 = {
      backup_schema_version: 1,
      app_version: '1.0.0-m1',
      exported_at_iso: '2026-12-07T13:00:00Z',
      device_label: 'Android',
      payload: {
        user_fsrs_state: [
          makeCard('card::c1', '2026-12-06T12:00:00Z', 8),  // Older incoming -> skip
          makeCard('card::c2', '2026-12-07T10:00:00Z', 15)  // Newer incoming -> adopt
        ],
        quick_capture_cards: [],
        user_overrides: [],
        review_logs: [
          {
            log_id: 'log-1', // Duplicate -> ignore
            card_id: 'card::c1',
            rating: 3,
            response_ms: 1200,
            shadow_replays: 1,
            tap_recursion_depth: 1,
            reviewed_at_iso: '2026-12-07T12:00:00Z'
          },
          {
            log_id: 'log-2', // New -> append
            card_id: 'card::c2',
            rating: 4,
            response_ms: 900,
            shadow_replays: 0,
            tap_recursion_depth: 2,
            reviewed_at_iso: '2026-12-07T10:00:00Z'
          }
        ],
        settings: DEFAULT_USER_SETTINGS
      }
    };

    const { merged, report } = mergeBackupV1(local, incoming);
    expect(report.fsrs_skipped_older).toBe(1);
    expect(report.fsrs_updated).toBe(1);
    expect(report.logs_added).toBe(1);

    const c1 = merged.user_fsrs_state.find((c) => c.card_id === 'card::c1');
    const c2 = merged.user_fsrs_state.find((c) => c.card_id === 'card::c2');
    expect(c1?.stability).toBe(20);
    expect(c2?.stability).toBe(15);
    expect(merged.review_logs).toHaveLength(2);
  });

  it('rejects backups with a newer schema version than supported', () => {
    expect(() =>
      migrateBackupEnvelope({ backup_schema_version: 99 })
    ).toThrow(/newer than app schema/);
  });
});

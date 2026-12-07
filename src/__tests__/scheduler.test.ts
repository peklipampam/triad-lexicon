import { describe, expect, it } from 'vitest';
import {
  buildDueQueue,
  createInitialConceptCards,
  getBuryDate,
  getSiblingCardIdsToBury,
  gradeFsrsCard,
  spreadBacklogOverDays
} from '../engine/scheduler';
import type { ConceptNode, UserFsrsRow } from '../types/schema';

const mockConcept: ConceptNode = {
  concept_id: 'c_0001_nuance',
  wave: 1,
  tier: 'primary_advanced',
  cefr: 'C1',
  gap_type: 'asymmetric_gap',
  domain_tags: ['communication'],
  visual: {
    kind: 'visual_metaphor',
    webp_path: 'images/c_0001.webp',
    alt_text: 'Prism'
  },
  false_friend_warnings: [],
  entries: {}
};

describe('FSRS v5 Scheduler & Anti-Burnout Guardrails', () => {
  it('creates Milestone 1 cards (m1_ta_dual and m2_gap_fill) with composite card_id', () => {
    const cards = createInitialConceptCards(mockConcept, new Date('2026-12-07T09:00:00Z'));
    expect(cards).toHaveLength(2);
    expect(cards[0].card_id).toBe('card::c_0001_nuance::ta::m1_ta_dual');
    expect(cards[1].card_id).toBe('card::c_0001_nuance::en::m2_gap_fill');
  });

  it('buries sibling recall modes of the same concept until tomorrow', () => {
    const now = new Date('2026-12-07T09:00:00Z');
    const cards = createInitialConceptCards(mockConcept, now);
    const siblings = getSiblingCardIdsToBury(cards[0], cards);
    expect(siblings).toEqual(['card::c_0001_nuance::en::m2_gap_fill']);

    const buryDate = getBuryDate(now);
    const updated = [
      gradeFsrsCard(cards[0], 3, 0.92, now),
      { ...cards[1], buried_until_date: buryDate }
    ];

    const queue = buildDueQueue(updated, {
      dailyNewConceptsCap: 5,
      sprintSize: 10,
      now
    });
    expect(queue.find((q) => q.card.card_id === cards[1].card_id)).toBeUndefined();
  });

  it('spreads overdue backlog evenly over N days without resetting stability or lapses', () => {
    const now = new Date('2026-12-07T10:00:00Z');
    const overdue: UserFsrsRow[] = [1, 2, 3, 4].map((i) => ({
      card_id: `card::c_000${i}::en::m2_gap_fill`,
      card_tier: 'triad_concept',
      concept_id: `c_000${i}`,
      lemma_id: null,
      target_lang: 'en',
      recall_mode: 'm2_gap_fill',
      state: 2,
      due_iso: '2026-12-01T09:00:00Z',
      stability: 14.5,
      difficulty: 5.2,
      elapsed_days: 6,
      scheduled_days: 10,
      reps: 4,
      lapses: 1,
      buried_until_date: null,
      last_review_iso: '2026-11-21T09:00:00Z',
      updated_at_iso: '2026-11-21T09:00:00Z'
    }));

    const spread = spreadBacklogOverDays(overdue, 2, now);
    expect(spread).toHaveLength(4);
    expect(spread.every((c) => c.stability === 14.5 && c.lapses === 1)).toBe(true);
    const uniqueDueDays = new Set(spread.map((c) => c.due_iso.slice(0, 10)));
    expect(uniqueDueDays.size).toBe(2);
  });
});

import { describe, expect, it } from 'vitest';
import type { ConceptNode } from '../types/schema';
import {
  buildDueQueue,
  createInitialConceptCards,
  getTargetRetentionForLang
} from '../engine/scheduler';
import { buildConfusionPairs } from '../engine/confusionMatrix';
import { WebStorageAdapter } from '../db/WebStorageAdapter';

const sampleWave1Concept = (id: string, hasFalseFriend = false): ConceptNode => ({
  concept_id: id,
  wave: 1,
  tier: 'primary_advanced',
  cefr: 'C1',
  gap_type: hasFalseFriend ? 'false_friend' : 'asymmetric_gap',
  domain_tags: ['nuance', 'work'],
  visual: { kind: 'photo', webp_path: 'visuals/a.webp', alt_text: 'cue' },
  false_friend_warnings: hasFalseFriend
    ? [{ lang_a: 'tr', lang_b: 'en', note: 'False friend trap' }]
    : [],
  entries: {
    ta: {
      lemma_id: `l_ta_${id}`,
      sense_id: `s_ta_${id}_01`,
      headword: 'சொல்',
      phonetic_guide: 'sol',
      register: 'neutral',
      audio: { sprite_file: 'audio/s.opus', start_ms: 0, duration_ms: 500 },
      definition_tokens: [],
      example_tokens: []
    },
    en: {
      lemma_id: `l_en_${id}`,
      sense_id: `s_en_${id}_01`,
      headword: 'nuance',
      phonetic_guide: 'nyoo-ahns',
      register: 'formal',
      audio: { sprite_file: 'audio/s.opus', start_ms: 500, duration_ms: 500 },
      definition_tokens: [],
      example_tokens: []
    },
    tr: {
      lemma_id: `l_tr_${id}`,
      sense_id: `s_tr_${id}_01`,
      headword: 'nüans',
      phonetic_guide: 'nü-ans',
      register: 'formal',
      audio: { sprite_file: 'audio/s.opus', start_ms: 1000, duration_ms: 500 },
      definition_tokens: [],
      example_tokens: []
    }
  }
});

describe('Milestone 2 Engine Features', () => {
  it('generates all 4 recall modes when Modes 3 & 4 are enabled', () => {
    const cards = createInitialConceptCards(sampleWave1Concept('c_0001_test'), new Date(), true);
    expect(cards.map((c) => c.recall_mode)).toEqual([
      'm1_ta_dual',
      'm2_gap_fill',
      'm3_mono_def',
      'm4_audio_first'
    ]);
  });

  it('defers m4_audio_first cards automatically when Silent Mode is ON', () => {
    const now = new Date('2026-12-07T10:00:00Z');
    const cards = createInitialConceptCards(sampleWave1Concept('c_0002_audio'), now, true).map(
      (c) => ({ ...c, state: 2, due_iso: '2026-12-07T08:00:00Z', last_review_iso: '2026-12-01T08:00:00Z', stability: 4 })
    );

    const normalQueue = buildDueQueue(cards, {
      dailyNewConceptsCap: 5,
      sprintSize: 10,
      silentMode: false,
      now
    });
    expect(normalQueue.some((q) => q.card.recall_mode === 'm4_audio_first')).toBe(true);

    const silentQueue = buildDueQueue(cards, {
      dailyNewConceptsCap: 5,
      sprintSize: 10,
      silentMode: true,
      now
    });
    expect(silentQueue.some((q) => q.card.recall_mode === 'm4_audio_first')).toBe(false);
    expect(silentQueue.length).toBe(3);
  });

  it('applies 0.92 retention for Primary Triad and 0.85 for Secondary Waves', () => {
    expect(getTargetRetentionForLang('ta')).toBe(0.92);
    expect(getTargetRetentionForLang('en')).toBe(0.92);
    expect(getTargetRetentionForLang('tr')).toBe(0.92);
    expect(getTargetRetentionForLang('ar')).toBe(0.85);
    expect(getTargetRetentionForLang('hi')).toBe(0.85);
    expect(getTargetRetentionForLang('zh')).toBe(0.85);
  });

  it('builds Confusion Matrix pairs prioritizing false friends and high lapses', () => {
    const c1 = sampleWave1Concept('c_0010_ff1', true);
    const c2 = sampleWave1Concept('c_0011_ff2', true);
    const pairs = buildConfusionPairs([c1, c2], [], 5);
    expect(pairs.length).toBe(1);
    expect(pairs[0].reason).toBe('false_friend_trap');
    expect(pairs[0].score).toBeGreaterThanOrEqual(50);
  });

  it('instantiates lean WebStorageAdapter directly in PWA-only mode', () => {
    const adapter = new WebStorageAdapter();
    expect(adapter).toBeInstanceOf(WebStorageAdapter);
  });
});

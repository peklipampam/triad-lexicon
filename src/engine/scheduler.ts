import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade
} from 'ts-fsrs';
import type {
  ConceptNode,
  LangCode,
  Milestone1RecallMode,
  RecallMode,
  UserFsrsRow
} from '../types/schema';
import {
  buildCardId,
  getLocalDateString,
  getTomorrowLocalDateString
} from '../utils/normalize';

export const MILESTONE_1_MODES: Milestone1RecallMode[] = [
  'm1_ta_dual',
  'm2_gap_fill'
];

export const MILESTONE_2_MODES: RecallMode[] = [
  'm1_ta_dual',
  'm2_gap_fill',
  'm3_mono_def',
  'm4_audio_first'
];

const PRIMARY_LANGS = new Set<LangCode>(['ta', 'en', 'tr']);

export function getTargetRetentionForLang(
  lang: LangCode,
  primaryRetention = 0.92,
  secondaryRetention = 0.85
): number {
  return PRIMARY_LANGS.has(lang) ? primaryRetention : secondaryRetention;
}

export function createFsrsScheduler(targetRetention = 0.92) {
  const params = generatorParameters({
    request_retention: targetRetention,
    enable_fuzz: true,
    enable_short_term: true
  });
  return fsrs(params);
}

export function rowToFsrsCard(row: UserFsrsRow): Card {
  return {
    due: new Date(row.due_iso),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    last_review: row.last_review_iso ? new Date(row.last_review_iso) : undefined
  };
}

export function createInitialConceptCards(
  concept: ConceptNode,
  now: Date = new Date(),
  enableModes3And4 = false
): UserFsrsRow[] {
  const nowIso = now.toISOString();
  const empty = createEmptyCard(now);
  const cards: UserFsrsRow[] = [];

  const availableLangs = Object.keys(concept.entries) as LangCode[];
  const isWave1 = concept.wave === 1;

  if (isWave1) {
    const modes: RecallMode[] = enableModes3And4
      ? MILESTONE_2_MODES
      : MILESTONE_1_MODES;

    for (const mode of modes) {
      const targetLang: LangCode =
        mode === 'm1_ta_dual'
          ? 'ta'
          : mode === 'm2_gap_fill'
          ? 'en'
          : mode === 'm3_mono_def'
          ? 'tr'
          : 'en';

      cards.push({
        card_id: buildCardId(concept.concept_id, targetLang, mode),
        card_tier: 'triad_concept',
        concept_id: concept.concept_id,
        lemma_id: concept.entries[targetLang]?.lemma_id ?? null,
        target_lang: targetLang,
        recall_mode: mode,
        state: empty.state,
        due_iso: empty.due.toISOString(),
        stability: empty.stability,
        difficulty: empty.difficulty,
        elapsed_days: empty.elapsed_days,
        scheduled_days: empty.scheduled_days,
        reps: empty.reps,
        lapses: empty.lapses,
        buried_until_date: null,
        last_review_iso: null,
        updated_at_iso: nowIso
      });
    }
  } else {
    // Wave 2 (AR/HI/ML) & Wave 3 (SI/FR/ES/ZH): create Gap Fill + Audio-First cards
    const primaryTarget = availableLangs[0] ?? 'ar';
    const secondaryTarget = availableLangs[1] ?? primaryTarget;
    const wavePairs: Array<{ lang: LangCode; mode: RecallMode }> = [
      { lang: primaryTarget, mode: 'm2_gap_fill' },
      ...(enableModes3And4
        ? [{ lang: secondaryTarget, mode: 'm4_audio_first' as RecallMode }]
        : [])
    ];

    for (const { lang, mode } of wavePairs) {
      cards.push({
        card_id: buildCardId(concept.concept_id, lang, mode),
        card_tier: 'triad_concept',
        concept_id: concept.concept_id,
        lemma_id: concept.entries[lang]?.lemma_id ?? null,
        target_lang: lang,
        recall_mode: mode,
        state: empty.state,
        due_iso: empty.due.toISOString(),
        stability: empty.stability,
        difficulty: empty.difficulty,
        elapsed_days: empty.elapsed_days,
        scheduled_days: empty.scheduled_days,
        reps: empty.reps,
        lapses: empty.lapses,
        buried_until_date: null,
        last_review_iso: null,
        updated_at_iso: nowIso
      });
    }
  }

  return cards;
}

export function createInitialQuickCaptureFsrs(
  qcardId: string,
  lang: UserFsrsRow['target_lang'],
  now: Date = new Date()
): UserFsrsRow {
  const empty = createEmptyCard(now);
  const nowIso = now.toISOString();
  return {
    card_id: qcardId,
    card_tier: 'quick_capture',
    concept_id: null,
    lemma_id: null,
    target_lang: lang,
    recall_mode: 'm2_gap_fill',
    state: empty.state,
    due_iso: empty.due.toISOString(),
    stability: empty.stability,
    difficulty: empty.difficulty,
    elapsed_days: empty.elapsed_days,
    scheduled_days: empty.scheduled_days,
    reps: empty.reps,
    lapses: empty.lapses,
    buried_until_date: null,
    last_review_iso: null,
    updated_at_iso: nowIso
  };
}

export function computeRetrievability(row: UserFsrsRow, now: Date = new Date()): number {
  if (row.state === State.New || !row.last_review_iso || row.stability <= 0) {
    return 1;
  }
  const elapsedDays = Math.max(
    0,
    (now.getTime() - new Date(row.last_review_iso).getTime()) / (1000 * 60 * 60 * 24)
  );
  return Math.pow(1 + elapsedDays / (9 * row.stability), -1);
}

export function previewIntervals(
  row: UserFsrsRow,
  targetRetention = 0.92,
  now: Date = new Date()
): Record<1 | 2 | 3 | 4, string> {
  const retention = getTargetRetentionForLang(row.target_lang, targetRetention, 0.85);
  const scheduler = createFsrsScheduler(retention);
  const card = rowToFsrsCard(row);
  const record = scheduler.repeat(card, now);

  const fmt = (days: number, due: Date): string => {
    const mins = Math.max(1, Math.round((due.getTime() - now.getTime()) / 60000));
    if (days < 1) {
      return mins < 60 ? `${mins}m` : `${Math.round(mins / 60)}h`;
    }
    if (days < 30) return `${days}d`;
    if (days < 365) return `${(days / 30).toFixed(1)}mo`;
    return `${(days / 365).toFixed(1)}y`;
  };

  return {
    1: fmt(record[Rating.Again].card.scheduled_days, record[Rating.Again].card.due),
    2: fmt(record[Rating.Hard].card.scheduled_days, record[Rating.Hard].card.due),
    3: fmt(record[Rating.Good].card.scheduled_days, record[Rating.Good].card.due),
    4: fmt(record[Rating.Easy].card.scheduled_days, record[Rating.Easy].card.due)
  };
}

export function gradeFsrsCard(
  row: UserFsrsRow,
  rating: 1 | 2 | 3 | 4,
  targetRetention = 0.92,
  now: Date = new Date()
): UserFsrsRow {
  const retention = getTargetRetentionForLang(row.target_lang, targetRetention, 0.85);
  const scheduler = createFsrsScheduler(retention);
  const card = rowToFsrsCard(row);
  const grade = rating as Grade;
  const next = scheduler.next(card, now, grade).card;

  return {
    ...row,
    state: next.state,
    due_iso: next.due.toISOString(),
    stability: next.stability,
    difficulty: next.difficulty,
    elapsed_days: next.elapsed_days,
    scheduled_days: next.scheduled_days,
    reps: next.reps,
    lapses: next.lapses,
    buried_until_date: null,
    last_review_iso: now.toISOString(),
    updated_at_iso: now.toISOString()
  };
}

export function getSiblingCardIdsToBury(
  reviewedCard: UserFsrsRow,
  allCards: UserFsrsRow[]
): string[] {
  if (!reviewedCard.concept_id) return [];
  return allCards
    .filter(
      (c) =>
        c.concept_id === reviewedCard.concept_id &&
        c.card_id !== reviewedCard.card_id
    )
    .map((c) => c.card_id);
}

export interface QueueBuildOptions {
  dailyNewConceptsCap: number;
  sprintSize: number;
  silentMode?: boolean;
  now?: Date;
}

/**
 * Build due queue enforcing:
 * - Excludes cards buried until tomorrow (Sibling Burying)
 * - Milestone 2 Silent Mode: automatically defers m4_audio_first cards without lapsing
 * - Caps new concepts introduced today
 * - Sorts overdue/due review cards by lowest retrievability R(t) first
 */
export function buildDueQueue(
  allCards: UserFsrsRow[],
  options: QueueBuildOptions
): Array<{ card: UserFsrsRow; retrievability: number }> {
  const now = options.now ?? new Date();
  const todayStr = getLocalDateString(now);

  const eligible = allCards.filter((c) => {
    if (options.silentMode && c.recall_mode === 'm4_audio_first') {
      return false;
    }
    if (c.buried_until_date && c.buried_until_date > todayStr) {
      return false;
    }
    return new Date(c.due_iso).getTime() <= now.getTime();
  });

  const reviewCards = eligible
    .filter((c) => c.state !== State.New)
    .map((card) => ({
      card,
      retrievability: computeRetrievability(card, now)
    }))
    .sort((a, b) => a.retrievability - b.retrievability);

  const seenNewConcepts = new Set<string>();
  const newCards: Array<{ card: UserFsrsRow; retrievability: number }> = [];
  for (const card of eligible.filter((c) => c.state === State.New)) {
    if (card.concept_id) {
      if (seenNewConcepts.has(card.concept_id)) continue;
      if (seenNewConcepts.size >= options.dailyNewConceptsCap) continue;
      seenNewConcepts.add(card.concept_id);
    }
    newCards.push({ card, retrievability: 1 });
  }

  return [...reviewCards, ...newCards].slice(0, options.sprintSize);
}

export function spreadBacklogOverDays(
  allCards: UserFsrsRow[],
  spreadDays: number,
  now: Date = new Date()
): UserFsrsRow[] {
  const n = Math.max(1, Math.floor(spreadDays));
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const overdue = allCards
    .filter(
      (c) =>
        c.state !== State.New &&
        new Date(c.due_iso).getTime() < startOfToday.getTime()
    )
    .sort((a, b) => computeRetrievability(a, now) - computeRetrievability(b, now));

  const nowIso = now.toISOString();
  return overdue.map((card, idx) => {
    const dayOffset = idx % n;
    const nextDue = new Date(now);
    nextDue.setDate(nextDue.getDate() + dayOffset);
    nextDue.setHours(9, 0, 0, 0);
    return {
      ...card,
      due_iso: nextDue.toISOString(),
      updated_at_iso: nowIso
    };
  });
}

export function getBuryDate(now: Date = new Date()): string {
  return getTomorrowLocalDateString(now);
}

import type { ConceptNode, UserFsrsRow } from '../types/schema';

export interface ConfusionPair {
  pair_id: string;
  reason: 'false_friend_trap' | 'high_lapse_cluster' | 'shared_domain_contrast';
  score: number;
  conceptA: ConceptNode;
  conceptB: ConceptNode;
  contrastPrompt: string;
}

/**
 * Generates side-by-side Confusion Matrix contrast drills from:
 * 1. Concepts with explicit false-friend warnings
 * 2. Concepts with high FSRS lapse counts (lapses >= 1)
 * 3. Concepts sharing overlapping domain tags / gap types
 */
export function buildConfusionPairs(
  concepts: ConceptNode[],
  fsrsCards: UserFsrsRow[],
  limit = 10
): ConfusionPair[] {
  const lapsesByConcept = new Map<string, number>();
  for (const card of fsrsCards) {
    if (!card.concept_id) continue;
    lapsesByConcept.set(
      card.concept_id,
      (lapsesByConcept.get(card.concept_id) ?? 0) + card.lapses
    );
  }

  const pairs: ConfusionPair[] = [];
  for (let i = 0; i < concepts.length; i++) {
    for (let j = i + 1; j < concepts.length; j++) {
      const a = concepts[i];
      const b = concepts[j];
      if (a.wave !== b.wave) continue;

      const sharedTags = a.domain_tags.filter((t) => b.domain_tags.includes(t));
      const bothFalseFriends =
        a.false_friend_warnings.length > 0 && b.false_friend_warnings.length > 0;
      const combinedLapses =
        (lapsesByConcept.get(a.concept_id) ?? 0) +
        (lapsesByConcept.get(b.concept_id) ?? 0);

      let score = 0;
      let reason: ConfusionPair['reason'] = 'shared_domain_contrast';

      if (bothFalseFriends) {
        score += 50;
        reason = 'false_friend_trap';
      }
      if (combinedLapses >= 2) {
        score += 40 + combinedLapses * 5;
        reason = 'high_lapse_cluster';
      }
      if (sharedTags.length > 0) {
        score += sharedTags.length * 15;
      }
      if (a.gap_type === b.gap_type && a.gap_type !== 'direct') {
        score += 10;
      }

      if (score >= 30) {
        const labelA =
          a.entries.en?.headword ?? a.entries.ar?.headword ?? a.entries.fr?.headword ?? a.concept_id;
        const labelB =
          b.entries.en?.headword ?? b.entries.ar?.headword ?? b.entries.fr?.headword ?? b.concept_id;
        pairs.push({
          pair_id: `${a.concept_id}::${b.concept_id}`,
          reason,
          score,
          conceptA: a,
          conceptB: b,
          contrastPrompt: `Distinguish exact register & nuance between "${labelA}" and "${labelB}".`
        });
      }
    }
  }

  return pairs.sort((x, y) => y.score - x.score).slice(0, limit);
}

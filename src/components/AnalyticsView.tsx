import React from 'react';
import { Activity, CheckCircle2, Layers, Mic } from 'lucide-react';
import type {
  ConceptNode,
  ReviewLogRow,
  UserFsrsRow
} from '../types/schema';
import { computeRetrievability } from '../engine/scheduler';

interface AnalyticsViewProps {
  concepts: ConceptNode[];
  fsrsCards: UserFsrsRow[];
  reviewLogs: ReviewLogRow[];
  brokenTapCount: number;
}

function formatLemmaLabel(lemmaId: string): { lang: string; word: string } {
  const m = lemmaId.match(/^l_([a-z]{2})_(.+)$/);
  if (!m) return { lang: 'LEX', word: lemmaId };
  return { lang: m[1].toUpperCase(), word: m[2].replace(/_/g, ' ') };
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  concepts,
  fsrsCards,
  reviewLogs,
  brokenTapCount
}) => {
  const now = new Date();

  const cardsByConcept = new Map<string, UserFsrsRow[]>();
  for (const c of fsrsCards) {
    if (!c.concept_id) continue;
    const arr = cardsByConcept.get(c.concept_id) ?? [];
    arr.push(c);
    cardsByConcept.set(c.concept_id, arr);
  }

  let symmetricConcepts = 0;
  for (const concept of concepts) {
    const cards = cardsByConcept.get(concept.concept_id) ?? [];
    if (
      cards.length > 0 &&
      cards.every(
        (c) => c.stability >= 7 && computeRetrievability(c, now) >= 0.85
      )
    ) {
      symmetricConcepts++;
    }
  }
  const triadSymmetryPct =
    concepts.length > 0
      ? Math.round((symmetricConcepts / concepts.length) * 100)
      : 0;

  const goodLogs = reviewLogs.filter((l) => l.rating >= 3);
  const avgShadowReplays =
    goodLogs.length > 0
      ? (
          goodLogs.reduce((sum, l) => sum + l.shadow_replays, 0) /
          goodLogs.length
        ).toFixed(2)
      : '0.00';

  const avgTapDepth =
    reviewLogs.length > 0
      ? (
          reviewLogs.reduce((sum, l) => sum + l.tap_recursion_depth, 0) /
          reviewLogs.length
        ).toFixed(2)
      : '0.00';

  const tapCounts = new Map<string, number>();
  for (const log of reviewLogs) {
    for (const lid of log.tapped_lemma_ids ?? []) {
      tapCounts.set(lid, (tapCounts.get(lid) ?? 0) + 1);
    }
  }
  const topTapped = Array.from(tapCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);

  const activeDays = new Set(
    reviewLogs.map((l) => l.reviewed_at_iso.slice(0, 10))
  ).size;

  const sortedMs = reviewLogs
    .map((l) => l.response_ms)
    .sort((a, b) => a - b);
  const medianCardSec =
    sortedMs.length > 0
      ? sortedMs[Math.floor(sortedMs.length / 2)] / 1000
      : 0;
  const estSprintMin = ((medianCardSec * 10) / 60).toFixed(1);

  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-3 pb-20 pt-3 animate-card-enter">
      <h2 className="text-base font-bold text-white">Diagnostic Telemetry</h2>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-slateborder bg-slatecard p-3">
          <div className="flex items-center gap-1 text-[11px] text-sky-400">
            <Layers className="h-3.5 w-3.5" /> Symmetry
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-white">
            {triadSymmetryPct}%
          </div>
          <div className="text-[10px] text-slate-400">
            {symmetricConcepts}/{concepts.length} concepts
          </div>
        </div>

        <div className="rounded-xl border border-slateborder bg-slatecard p-3">
          <div className="flex items-center gap-1 text-[11px] text-emerald-400">
            <Mic className="h-3.5 w-3.5" /> Shadow Avg
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-white">
            {avgShadowReplays}
          </div>
          <div className="text-[10px] text-slate-400">replays / Good</div>
        </div>

        <div className="rounded-xl border border-slateborder bg-slatecard p-3">
          <div className="flex items-center gap-1 text-[11px] text-amber-400">
            <Activity className="h-3.5 w-3.5" /> Tap Depth
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-white">
            {avgTapDepth}
          </div>
          <div className="text-[10px] text-slate-400">avg depth / card</div>
        </div>
      </div>

      <div className="rounded-2xl border border-slateborder bg-slatecard p-4">
        <div className="mb-2.5 flex items-center gap-1.5 text-sm font-bold text-white">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          14-Day Habit Gate
        </div>
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between rounded-lg bg-obsidian px-3 py-2">
            <span className="text-slate-300">Daily Completion (Target ≥ 11/14)</span>
            <span className="font-mono font-bold text-sky-300">
              {activeDays} / 14 days
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-obsidian px-3 py-2">
            <span className="text-slate-300">Est. 10-Card Sprint (Target ≤ 3.0m)</span>
            <span className="font-mono font-bold text-emerald-300">
              {estSprintMin} min
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg bg-obsidian px-3 py-2">
            <span className="text-slate-300">Broken Tap-to-Define Lookups (Target 0)</span>
            <span
              className={`font-mono font-bold ${
                brokenTapCount === 0 ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {brokenTapCount}
            </span>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slateborder bg-slatecard p-4">
        <h3 className="mb-2 text-sm font-bold text-white">
          Top Tapped Words (Enrichment Candidates)
        </h3>
        {topTapped.length === 0 ? (
          <p className="text-xs text-slate-400">
            Tap any word inside definitions during reviews to populate telemetry.
          </p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {topTapped.map(([lemmaId, count]) => {
              const { lang, word } = formatLemmaLabel(lemmaId);
              return (
                <li
                  key={lemmaId}
                  className="flex items-center justify-between rounded-lg bg-obsidian px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      {lang}
                    </span>
                    <span className="font-medium text-slate-100">{word}</span>
                  </div>
                  <span className="font-mono text-sky-400">
                    {count} {count === 1 ? 'tap' : 'taps'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

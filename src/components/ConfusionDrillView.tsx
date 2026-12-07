import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Shuffle } from 'lucide-react';
import type { ConceptNode, LangCode, UserFsrsRow } from '../types/schema';
import { buildConfusionPairs } from '../engine/confusionMatrix';

interface ConfusionDrillViewProps {
  concepts: ConceptNode[];
  fsrsCards: UserFsrsRow[];
}

export const ConfusionDrillView: React.FC<ConfusionDrillViewProps> = ({
  concepts,
  fsrsCards
}) => {
  const pairs = useMemo(
    () => buildConfusionPairs(concepts, fsrsCards, 12),
    [concepts, fsrsCards]
  );
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const pair = pairs[idx % Math.max(1, pairs.length)];

  if (!pair) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-slate-400">
        No confusion pairs detected yet. Complete more reviews or install Wave 1 false-friend concepts.
      </div>
    );
  }

  const renderHalf = (concept: ConceptNode, badge: string) => {
    const langs = Object.keys(concept.entries) as LangCode[];
    return (
      <div className="rounded-xl border border-slateborder bg-slatecard p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
            {badge} • {concept.cefr}
          </span>
          <span className="text-[11px] text-slate-400">
            {concept.gap_type.replace('_', ' ')}
          </span>
        </div>

        <div className="space-y-2">
          {langs.map((lang) => {
            const entry = concept.entries[lang];
            if (!entry) return null;
            return (
              <div key={lang} className="rounded-lg bg-obsidian/70 p-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-amber-300">
                    {lang}
                  </span>
                  <span className="text-[10px] text-slate-400">{entry.register}</span>
                </div>
                <div className="mt-0.5 text-base font-bold text-white">
                  {entry.headword}
                </div>
                {revealed && (
                  <p className="mt-1 text-xs text-slate-300">
                    {entry.definition_tokens.map((t) => t.display).join('')}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {revealed && concept.false_friend_warnings.length > 0 && (
          <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
            <AlertTriangle className="mr-1 inline h-3 w-3" />
            {concept.false_friend_warnings[0].note}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-4">
      <div className="space-y-3">
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-300">
              Confusion Matrix Contrast ({(idx % pairs.length) + 1}/{pairs.length})
            </span>
            <span className="rounded-md bg-obsidian/60 px-2 py-0.5 font-mono text-[10px] text-amber-200">
              {pair.reason.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-200">{pair.contrastPrompt}</p>
        </div>

        {renderHalf(pair.conceptA, 'CONCEPT A')}
        {renderHalf(pair.conceptB, 'CONCEPT B')}
      </div>

      <div className="sticky bottom-0 mt-4 flex gap-2 border-t border-slateborder bg-obsidian/95 py-2.5">
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="w-full rounded-xl bg-sky-500 py-3.5 text-sm font-bold text-slate-950 active:scale-[0.99]"
          >
            Reveal Nuance Contrast
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setRevealed(false);
              setIdx((n) => n + 1);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 active:scale-[0.99]"
          >
            <Check className="h-4 w-4" /> Next Contrast Pair <Shuffle className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

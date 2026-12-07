import React from 'react';
import { ArrowLeft, Globe, Mic, PlusCircle, Volume2, X } from 'lucide-react';
import type { AudioSpriteRef, LangCode, TokenSpan } from '../types/schema';
import type { DrawerFrame } from '../engine/drawer';
import type { OnlineLookupResult } from '../engine/onlineFallback';
import { TokenText } from './TokenText';

interface DefinitionDrawerProps {
  stack: DrawerFrame[];
  depthCap: number;
  cappedWarning: boolean;
  onlineResult?: OnlineLookupResult | null;
  onlineLoading?: boolean;
  hasOnlineProxy?: boolean;
  onOnlineFallback?: (word: string, lang: LangCode) => void;
  onBackStep: () => void;
  onCloseAll: () => void;
  onTapToken: (token: TokenSpan) => void;
  onInspectLiteral: (lemmaId: string, senseId: string | undefined, lang: LangCode) => void;
  onPlayAudio: (ref: AudioSpriteRef, rate: 1.0 | 0.75) => void;
  onShadowRecord: (ref: AudioSpriteRef) => void;
  onAddToFsrsQueue: (word: string, lang: LangCode, note: string) => void;
}

export const DefinitionDrawer: React.FC<DefinitionDrawerProps> = ({
  stack,
  depthCap,
  cappedWarning,
  onlineResult,
  onlineLoading,
  hasOnlineProxy,
  onOnlineFallback,
  onBackStep,
  onCloseAll,
  onTapToken,
  onInspectLiteral,
  onPlayAudio,
  onShadowRecord,
  onAddToFsrsQueue
}) => {
  if (stack.length === 0) return null;
  const current = stack[stack.length - 1];

  const audioRef =
    current.kind === 'phrase'
      ? current.phrase?.audio
      : current.lemmaResult?.matched_sense?.audio ?? current.lemmaResult?.lemma.audio;

  const triadLinks =
    current.kind === 'phrase'
      ? current.phrase?.triad_links
      : current.lemmaResult?.matched_sense?.triad_links;

  const defTokens =
    current.kind === 'phrase'
      ? current.phrase?.definition_tokens ?? []
      : current.lemmaResult?.matched_sense?.definition_tokens ?? [];

  const exTokens =
    current.kind === 'phrase'
      ? current.phrase?.example_tokens
      : current.lemmaResult?.matched_sense?.example_tokens;

  const plainDefSummary = defTokens.map((t) => t.display).join('');

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col justify-end bg-black/60 backdrop-blur-xs"
      onClick={onCloseAll}
    >
      <div
        className="max-h-[78vh] w-full overflow-y-auto rounded-t-3xl border-t border-slateborder bg-slatecard p-4 pb-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Breadcrumb + Back to Card Escape */}
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-slateborder pb-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs text-slate-400">
            {stack.length > 1 && (
              <button
                type="button"
                onClick={onBackStep}
                className="flex items-center gap-0.5 rounded-md bg-obsidian px-2 py-1 text-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}
            <span className="truncate font-mono">
              {stack.map((f) => f.title).join(' → ')}
            </span>
            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px]">
              {stack.length}/{depthCap}
            </span>
          </div>

          <button
            type="button"
            onClick={onCloseAll}
            className="flex shrink-0 items-center gap-1 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-300"
          >
            <X className="h-3.5 w-3.5" /> Back to Card
          </button>
        </div>

        {cappedWarning && (
          <div className="mb-2.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-[11px] text-amber-300">
            Depth cap ({depthCap}) reached — replaced top lookup to protect your sprint.
          </div>
        )}

        {/* Word Header & Audio/Queue Controls */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
              {current.kind === 'phrase' ? 'Idiom / Phrase' : 'Dictionary Lemma'} •{' '}
              {current.lang.toUpperCase()}
              {current.lemmaResult?.matched_sense?.pos
                ? ` • ${current.lemmaResult.matched_sense.pos}`
                : ''}
            </span>
            <h3 className="mt-0.5 text-2xl font-bold text-white">{current.title}</h3>
            {current.lemmaResult?.lemma.phonetic_guide && (
              <p className="font-mono text-xs text-slate-400">
                {current.lemmaResult.lemma.phonetic_guide}
                {current.lemmaResult.lemma.ipa
                  ? ` • ${current.lemmaResult.lemma.ipa}`
                  : ''}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              onAddToFsrsQueue(current.title, current.lang, plainDefSummary)
            }
            className="flex shrink-0 items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 active:scale-95"
          >
            <PlusCircle className="h-3.5 w-3.5" /> Queue
          </button>
        </div>

        {/* Audio Controls */}
        {audioRef && (
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPlayAudio(audioRef, 1.0)}
              className="flex items-center gap-1.5 rounded-lg border border-slateborder bg-obsidian px-3 py-1.5 text-xs font-medium text-sky-300 active:scale-95"
            >
              <Volume2 className="h-3.5 w-3.5" /> Play 1.0x
            </button>
            <button
              type="button"
              onClick={() => onPlayAudio(audioRef, 0.75)}
              className="rounded-lg border border-slateborder bg-obsidian px-3 py-1.5 font-mono text-xs text-slate-300 active:scale-95"
            >
              0.75x Slow
            </button>
            <button
              type="button"
              onClick={() => onShadowRecord(audioRef)}
              className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300 active:scale-95"
            >
              <Mic className="h-3.5 w-3.5" /> Shadow
            </button>
          </div>
        )}

        {/* Triad Equivalents Strip */}
        {triadLinks && Object.keys(triadLinks).length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-obsidian p-2.5 text-xs">
            {triadLinks.ta && (
              <div>
                <span className="block text-[10px] font-bold text-amber-400">TA</span>
                <span className="text-slate-100">{triadLinks.ta}</span>
              </div>
            )}
            {triadLinks.en && (
              <div>
                <span className="block text-[10px] font-bold text-sky-400">EN</span>
                <span className="text-slate-100">{triadLinks.en}</span>
              </div>
            )}
            {triadLinks.tr && (
              <div>
                <span className="block text-[10px] font-bold text-rose-400">TR</span>
                <span className="text-slate-100">{triadLinks.tr}</span>
              </div>
            )}
          </div>
        )}

        {/* Recursive Tappable Definition & Example */}
        <div className="mt-3 space-y-2 text-sm text-slate-200">
          <TokenText tokens={defTokens} onTapToken={onTapToken} />
          {exTokens && exTokens.length > 0 && (
            <div className="rounded-lg bg-obsidian/70 p-2.5 text-xs text-slate-300">
              <TokenText tokens={exTokens} onTapToken={onTapToken} />
            </div>
          )}
        </div>

        {/* Milestone 2: Optional Online Worker Fallback */}
        {hasOnlineProxy && onOnlineFallback && (
          <div className="mt-3 border-t border-slateborder pt-3">
            <button
              type="button"
              disabled={onlineLoading}
              onClick={() => onOnlineFallback(current.title, current.lang)}
              className="flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 disabled:opacity-50"
            >
              <Globe className="h-3.5 w-3.5" />
              {onlineLoading ? 'Querying Worker...' : 'Online Fallback Lookup'}
            </button>
            {onlineResult && onlineResult.word === current.title && (
              <div className="mt-2 rounded-lg border border-slateborder bg-obsidian p-2.5 text-xs text-slate-200">
                <p>{onlineResult.summary}</p>
                {typeof onlineResult.remainingQuota === 'number' && (
                  <p className="mt-1 font-mono text-[10px] text-slate-400">
                    Daily Worker quota remaining: {onlineResult.remainingQuota}/200
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Secondary Chip: Inspect Literal Word when inside an Idiom */}
        {current.kind === 'phrase' && current.literalFallback && (
          <div className="mt-4 border-t border-slateborder pt-3">
            <button
              type="button"
              onClick={() =>
                onInspectLiteral(
                  current.literalFallback!.lemma_id,
                  current.literalFallback!.sense_id,
                  current.lang
                )
              }
              className="rounded-lg border border-slateborder bg-obsidian px-3 py-1.5 text-xs text-slate-300 hover:border-sky-500/50"
            >
              Inspect literal word: “{current.literalFallback.display}”
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

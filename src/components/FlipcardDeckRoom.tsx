import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Link2,
  RotateCcw,
  Shuffle,
  Star,
  Undo2,
  Volume2,
  X
} from 'lucide-react';
import type {
  AudioSpriteRef,
  ConceptNode,
  LangCode,
  TokenSpan
} from '../types/schema';
import { sfx } from '../engine/sfx';
import { TokenText } from './TokenText';

interface FlipcardDeckRoomProps {
  concepts: ConceptNode[];
  favorites: Set<string>;
  onToggleFavorite: (conceptId: string) => void;
  getPackBaseUrl: (wave: 1 | 2 | 3) => string;
  onPlayAudio: (
    ref: AudioSpriteRef,
    rate: 1.0 | 0.75,
    baseUrl?: string
  ) => Promise<void>;
  onTapToken: (token: TokenSpan) => void;
}

const KNOWN_STORAGE_KEY = 'triad_flip_known_v1';
const STUDY_STORAGE_KEY = 'triad_flip_study_v1';

const LANG_META: Record<
  LangCode,
  { short: string; label: string; badge: string; glow: string }
> = {
  ta: {
    short: 'TA',
    label: 'Tamil',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    glow: 'from-amber-500/15 via-slatecard to-slatecard border-amber-500/35'
  },
  en: {
    short: 'EN',
    label: 'English',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    glow: 'from-sky-500/15 via-slatecard to-slatecard border-sky-500/35'
  },
  tr: {
    short: 'TR',
    label: 'Turkish',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    glow: 'from-rose-500/15 via-slatecard to-slatecard border-rose-500/35'
  },
  ar: {
    short: 'AR',
    label: 'Arabic',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    glow: 'from-emerald-500/15 via-slatecard to-slatecard border-emerald-500/35'
  },
  hi: {
    short: 'HI',
    label: 'Hindi',
    badge: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    glow: 'from-orange-500/15 via-slatecard to-slatecard border-orange-500/35'
  },
  ml: {
    short: 'ML',
    label: 'Malayalam',
    badge: 'bg-teal-500/15 text-teal-300 border-teal-500/40',
    glow: 'from-teal-500/15 via-slatecard to-slatecard border-teal-500/35'
  },
  si: {
    short: 'SI',
    label: 'Sinhala',
    badge: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/40',
    glow: 'from-yellow-500/15 via-slatecard to-slatecard border-yellow-500/35'
  },
  fr: {
    short: 'FR',
    label: 'French',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
    glow: 'from-indigo-500/15 via-slatecard to-slatecard border-indigo-500/35'
  },
  es: {
    short: 'ES',
    label: 'Spanish',
    badge: 'bg-red-500/15 text-red-300 border-red-500/40',
    glow: 'from-red-500/15 via-slatecard to-slatecard border-red-500/35'
  },
  zh: {
    short: 'ZH',
    label: 'Mandarin',
    badge: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    glow: 'from-purple-500/15 via-slatecard to-slatecard border-purple-500/35'
  }
};

function readSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function writeSet(key: string, s: Set<string>): void {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(s)));
  } catch {
    // Ignore storage errors
  }
}

type DeckFilter = 'all' | 'unseen' | 'study' | 'known' | 'favorites';

export const FlipcardDeckRoom: React.FC<FlipcardDeckRoomProps> = ({
  concepts,
  favorites,
  onToggleFavorite,
  getPackBaseUrl,
  onPlayAudio,
  onTapToken
}) => {
  const [knownIds, setKnownIds] = useState<Set<string>>(() =>
    readSet(KNOWN_STORAGE_KEY)
  );
  const [studyIds, setStudyIds] = useState<Set<string>>(() =>
    readSet(STUDY_STORAGE_KEY)
  );
  const [filter, setFilter] = useState<DeckFilter>('all');
  const [frontLang, setFrontLang] = useState<'auto' | LangCode>('auto');
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [deckIdx, setDeckIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [history, setHistory] = useState<
    Array<{ conceptId: string; prevIdx: number; action: 'known' | 'study' }>
  >([]);

  // Touch / Pointer Swipe State
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [flyDir, setFlyDir] = useState<'left' | 'right' | null>(null);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const movedRef = useRef(false);

  const deck = useMemo(() => {
    const filtered = concepts.filter((c) => {
      if (filter === 'unseen')
        return !knownIds.has(c.concept_id) && !studyIds.has(c.concept_id);
      if (filter === 'study') return studyIds.has(c.concept_id);
      if (filter === 'known') return knownIds.has(c.concept_id);
      if (filter === 'favorites') return favorites.has(c.concept_id);
      return true;
    });
    if (shuffleSeed === 0) return filtered;
    const copy = [...filtered];
    let s = shuffleSeed;
    for (let i = copy.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      const j = s % (i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }, [concepts, filter, knownIds, studyIds, favorites, shuffleSeed]);

  const currentConcept =
    deck.length > 0 ? deck[deckIdx % deck.length] : null;

  const availableLangs = useMemo(
    () =>
      currentConcept
        ? (Object.keys(currentConcept.entries) as LangCode[])
        : [],
    [currentConcept]
  );

  const activeLang: LangCode = useMemo(() => {
    if (!currentConcept) return 'en';
    if (frontLang !== 'auto' && currentConcept.entries[frontLang]) {
      return frontLang;
    }
    return (
      (currentConcept.entries.en ? 'en' : availableLangs[0]) ?? 'en'
    );
  }, [currentConcept, frontLang, availableLangs]);

  const commitSwipe = (direction: 'left' | 'right') => {
    if (!currentConcept) return;
    setFlyDir(direction);
    const id = currentConcept.concept_id;

    if (direction === 'right') {
      sfx.playGood(2);
      setKnownIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        writeSet(KNOWN_STORAGE_KEY, next);
        return next;
      });
      setStudyIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        writeSet(STUDY_STORAGE_KEY, next);
        return next;
      });
    } else {
      sfx.playAgain();
      setStudyIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        writeSet(STUDY_STORAGE_KEY, next);
        return next;
      });
      setKnownIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        writeSet(KNOWN_STORAGE_KEY, next);
        return next;
      });
    }

    setHistory((h) => [
      ...h.slice(-19),
      {
        conceptId: id,
        prevIdx: deckIdx,
        action: direction === 'right' ? 'known' : 'study'
      }
    ]);

    window.setTimeout(() => {
      setFlyDir(null);
      setDragX(0);
      setFlipped(false);
      setDeckIdx((n) => n + 1);
    }, 180);
  };

  const handleUndo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    sfx.playTap();
    setHistory((h) => h.slice(0, -1));
    setFlipped(false);
    setDeckIdx(last.prevIdx);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do not hijack button clicks
    if ((e.target as HTMLElement).closest('button')) return;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    movedRef.current = false;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || startXRef.current === null || startYRef.current === null)
      return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;
    // Only engage horizontal swipe if clearly moving horizontally
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      movedRef.current = true;
      setDragX(dx);
    }
  };

  const handlePointerUp = () => {
    if (!isDragging) return;
    setIsDragging(false);
    startXRef.current = null;
    startYRef.current = null;

    if (dragX > 85) {
      commitSwipe('right');
    } else if (dragX < -85) {
      commitSwipe('left');
    } else {
      setDragX(0);
      if (!movedRef.current) {
        sfx.playReveal();
        setFlipped((f) => !f);
      }
    }
  };

  const swipeTranslate =
    flyDir === 'right'
      ? 'translateX(120%) rotate(14deg)'
      : flyDir === 'left'
      ? 'translateX(-120%) rotate(-14deg)'
      : `translateX(${dragX}px) rotate(${dragX * 0.045}deg)`;

  const rightOpacity = Math.min(1, Math.max(0, (dragX - 24) / 70));
  const leftOpacity = Math.min(1, Math.max(0, (-dragX - 24) / 70));

  const frontEntry = currentConcept?.entries[activeLang];
  const frontMeta = LANG_META[activeLang];
  const baseUrl = currentConcept ? getPackBaseUrl(currentConcept.wave) : '';

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Compact Deck Controls Bar */}
      <div className="space-y-2 border-b border-slateborder bg-obsidian/70 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1 overflow-x-auto">
            {(
              [
                ['all', `All (${concepts.length})`],
                ['study', `Study (${studyIds.size})`],
                ['known', `Known (${knownIds.size})`],
                ['favorites', `★ (${favorites.size})`],
                ['unseen', 'Unseen']
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  sfx.playTap();
                  setFilter(id);
                  setDeckIdx(0);
                  setFlipped(false);
                }}
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  filter === id
                    ? 'border-sky-500/60 bg-sky-500/20 text-sky-300'
                    : 'border-slateborder bg-slatecard text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <select
              value={frontLang}
              onChange={(e) => {
                sfx.playTap();
                setFrontLang(e.target.value as 'auto' | LangCode);
                setFlipped(false);
              }}
              aria-label="Front language"
              className="rounded-lg border border-slateborder bg-slatecard px-2 py-1 font-mono text-[10px] font-bold text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              <option value="auto">Side: Auto</option>
              <option value="en">Side: EN</option>
              <option value="ta">Side: TA</option>
              <option value="tr">Side: TR</option>
              <option value="ar">Side: AR</option>
              <option value="hi">Side: HI</option>
              <option value="ml">Side: ML</option>
              <option value="si">Side: SI</option>
              <option value="fr">Side: FR</option>
              <option value="es">Side: ES</option>
              <option value="zh">Side: ZH</option>
            </select>
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                setShuffleSeed((s) => s + 1);
                setDeckIdx(0);
                setFlipped(false);
              }}
              title="Shuffle deck"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slateborder bg-slatecard text-slate-300 active:scale-90"
            >
              <Shuffle className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Swipeable 3D Flipcard Arena */}
      {!currentConcept || !frontEntry ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center animate-card-enter">
          <p className="text-sm font-bold text-slate-200">
            No cards in this filter yet.
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Swipe cards left/right or tap ★ to populate your Study, Known, or
            Favorites decks.
          </p>
          <button
            type="button"
            onClick={() => {
              sfx.playTap();
              setFilter('all');
              setDeckIdx(0);
            }}
            className="mt-4 flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Show All Words
          </button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-3">
          {/* Progress indicator */}
          <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-mono">
              Card {(deckIdx % deck.length) + 1} / {deck.length}
            </span>
            <span>Tap to flip • Swipe ← Study • Swipe → Got it</span>
          </div>

          {/* 3D Flip + Touch Swipe Container */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              transform: swipeTranslate,
              transition: isDragging
                ? 'none'
                : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease',
              opacity: flyDir ? 0.15 : 1,
              touchAction: 'pan-y'
            }}
            className="flip-scene relative flex-1 select-none"
          >
            {/* Swipe Stamp Overlays */}
            {rightOpacity > 0.05 && (
              <div
                style={{ opacity: rightOpacity }}
                className="pointer-events-none absolute left-4 top-6 z-30 -rotate-12 rounded-xl border-2 border-emerald-400 bg-emerald-500/20 px-3 py-1 font-mono text-sm font-black tracking-wider text-emerald-300"
              >
                GOT IT ✓
              </div>
            )}
            {leftOpacity > 0.05 && (
              <div
                style={{ opacity: leftOpacity }}
                className="pointer-events-none absolute right-4 top-6 z-30 rotate-12 rounded-xl border-2 border-amber-400 bg-amber-500/20 px-3 py-1 font-mono text-sm font-black tracking-wider text-amber-300"
              >
                STUDY AGAIN ↺
              </div>
            )}

            <div
              className={`flip-card-inner min-h-[380px] ${
                flipped ? 'is-flipped' : ''
              }`}
            >
              {/* FRONT FACE — Giant Hero Word */}
              <div
                className={`flip-card-face absolute inset-0 flex flex-col justify-between rounded-3xl border bg-gradient-to-b p-5 shadow-2xl ${frontMeta.glow}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold ${frontMeta.badge}`}
                    >
                      {frontMeta.short} • {frontEntry.register}
                    </span>
                    <span className="rounded-md bg-slate-800/90 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                      {currentConcept.cefr}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      sfx.playTap();
                      onToggleFavorite(currentConcept.concept_id);
                    }}
                    aria-label="Toggle favorite"
                    className={`flex h-8 w-8 items-center justify-center rounded-full border transition active:scale-90 ${
                      favorites.has(currentConcept.concept_id)
                        ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                        : 'border-slateborder bg-obsidian/70 text-slate-400'
                    }`}
                  >
                    <Star
                      className="h-4 w-4"
                      fill={
                        favorites.has(currentConcept.concept_id)
                          ? 'currentColor'
                          : 'none'
                      }
                    />
                  </button>
                </div>

                {/* Center Hero Word */}
                <div className="my-auto flex flex-col items-center py-6 text-center">
                  <h2 className="break-words text-4xl font-black leading-tight tracking-tight text-white sm:text-5xl">
                    {frontEntry.headword}
                  </h2>
                  {frontEntry.phonetic_guide && (
                    <p className="mt-2 font-mono text-sm text-slate-300/85">
                      {frontEntry.phonetic_guide}
                    </p>
                  )}

                  {/* Audio Pills */}
                  <div className="mt-5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onPlayAudio(frontEntry.audio, 1.0, baseUrl);
                      }}
                      className="flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-obsidian/90 px-4 py-2 text-xs font-bold text-sky-300 active:scale-95"
                    >
                      <Volume2 className="h-4 w-4" /> Listen 1.0x
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onPlayAudio(frontEntry.audio, 0.75, baseUrl);
                      }}
                      className="rounded-full border border-slateborder bg-obsidian/90 px-3.5 py-2 font-mono text-xs text-slate-300 active:scale-95"
                    >
                      0.75x
                    </button>
                  </div>
                </div>

                {/* Oxford Topic Tags Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slateborder/60 pt-3">
                  <div className="flex flex-wrap gap-1">
                    {currentConcept.domain_tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-md bg-obsidian/70 px-2 py-0.5 text-[10px] text-slate-400"
                      >
                        #{tag.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                  <span className="text-[11px] font-semibold text-sky-300">
                    Tap to flip ↻
                  </span>
                </div>
              </div>

              {/* BACK FACE — Oxford Definition + Parallel Meanings */}
              <div className="flip-card-face flip-card-back flex min-h-[380px] flex-col justify-between rounded-3xl border border-slateborder bg-slatecard p-4 shadow-2xl">
                <div className="space-y-3 overflow-y-auto">
                  <div className="flex items-center justify-between border-b border-slateborder/70 pb-2">
                    <div>
                      <span className="font-mono text-[10px] font-bold uppercase text-sky-300">
                        Oxford Meaning &amp; Usage • {currentConcept.cefr}
                      </span>
                      <h3 className="text-lg font-extrabold text-white">
                        {frontEntry.headword}
                      </h3>
                    </div>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                      {frontEntry.register}
                    </span>
                  </div>

                  {/* Primary Definition (Tappable) */}
                  <div className="text-sm leading-relaxed text-slate-100">
                    <TokenText
                      tokens={frontEntry.definition_tokens}
                      onTapToken={onTapToken}
                    />
                  </div>

                  {/* Example Sentence in Context */}
                  <div className="rounded-xl border border-slateborder/80 bg-obsidian/70 px-3 py-2 text-xs italic leading-relaxed text-slate-300">
                    &ldquo;
                    <TokenText
                      tokens={frontEntry.example_tokens}
                      onTapToken={onTapToken}
                    />
                    &rdquo;
                  </div>

                  {/* Parallel Language Equivalents */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      Parallel Meanings
                    </span>
                    {availableLangs
                      .filter((l) => l !== activeLang)
                      .map((l) => {
                        const entry = currentConcept.entries[l];
                        if (!entry) return null;
                        return (
                          <div
                            key={l}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slateborder/70 bg-obsidian/60 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`rounded border px-1.5 py-0.2 font-mono text-[9px] font-bold ${LANG_META[l].badge}`}
                                >
                                  {LANG_META[l].short}
                                </span>
                                <span className="truncate text-sm font-bold text-white">
                                  {entry.headword}
                                </span>
                              </div>
                              {entry.phonetic_guide && (
                                <p className="truncate font-mono text-[10px] text-slate-400">
                                  {entry.phonetic_guide}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onPlayAudio(entry.audio, 1.0, baseUrl);
                              }}
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slateborder bg-slatecard text-sky-300 active:scale-90"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                  </div>

                  {/* Cognate Bridge or False Friend Warning */}
                  {frontEntry.cognate_bridge && (
                    <div className="flex items-start gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 py-2 text-[11px] text-sky-200">
                      <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                      <span>
                        <strong className="uppercase">
                          {frontEntry.cognate_bridge.source_primary_lang} Root:
                        </strong>{' '}
                        {frontEntry.cognate_bridge.source_word} —{' '}
                        {frontEntry.cognate_bridge.bridge_note}
                      </span>
                    </div>
                  )}

                  {currentConcept.false_friend_warnings.length > 0 && (
                    <div className="flex items-start gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                      <span>{currentConcept.false_friend_warnings[0].note}</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 border-t border-slateborder/60 pt-2 text-center text-[11px] text-slate-400">
                  Tap card to flip back • Swipe ← Study • Swipe → Got it
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Tactile Swipe Action Buttons */}
          <div className="mt-4 flex items-center justify-center gap-4 pb-1">
            <button
              type="button"
              onClick={() => commitSwipe('left')}
              className="flex h-13 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-amber-500/45 bg-amber-500/15 py-3 text-xs font-extrabold text-amber-300 transition active:scale-95"
            >
              <X className="h-4 w-4" /> Study Again
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              aria-label="Undo last swipe"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slateborder bg-slatecard text-slate-300 transition active:scale-90 disabled:opacity-30"
            >
              <Undo2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => commitSwipe('right')}
              className="flex h-13 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-emerald-500/45 bg-emerald-500/15 py-3 text-xs font-extrabold text-emerald-300 transition active:scale-95"
            >
              <Check className="h-4 w-4" /> Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

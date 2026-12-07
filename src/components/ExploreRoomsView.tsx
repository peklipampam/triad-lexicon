import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  Headphones,
  Layers,
  Link2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  Zap
} from 'lucide-react';
import type {
  AudioSpriteRef,
  ConceptNode,
  LangCode,
  TokenSpan,
  UserFsrsRow
} from '../types/schema';
import { sfx } from '../engine/sfx';
import { ConfusionDrillView } from './ConfusionDrillView';
import { FlipcardDeckRoom } from './FlipcardDeckRoom';
import { OxfordContextRoom } from './OxfordContextRoom';
import { TokenText } from './TokenText';

type RoomId = 'hub' | 'flipcards' | 'context' | 'vault' | 'lounge' | 'blitz' | 'arena';

interface ExploreRoomsViewProps {
  concepts: ConceptNode[];
  fsrsCards: UserFsrsRow[];
  getPackBaseUrl: (wave: 1 | 2 | 3) => string;
  onPlayAudio: (
    ref: AudioSpriteRef,
    rate: 1.0 | 0.75,
    baseUrl?: string
  ) => Promise<void>;
  onTapToken: (token: TokenSpan) => void;
}

const LANG_BADGE: Record<LangCode, { short: string; cls: string }> = {
  ta: { short: 'TA', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  en: { short: 'EN', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/40' },
  tr: { short: 'TR', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40' },
  ar: { short: 'AR', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
  hi: { short: 'HI', cls: 'bg-orange-500/15 text-orange-300 border-orange-500/40' },
  ml: { short: 'ML', cls: 'bg-teal-500/15 text-teal-300 border-teal-500/40' },
  si: { short: 'SI', cls: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/40' },
  fr: { short: 'FR', cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40' },
  es: { short: 'ES', cls: 'bg-red-500/15 text-red-300 border-red-500/40' },
  zh: { short: 'ZH', cls: 'bg-purple-500/15 text-purple-300 border-purple-500/40' }
};

const BLITZ_BEST_KEY = 'triad_blitz_best_v1';
const FAVORITES_KEY = 'triad_oxford_favorites_v1';
const RECENT_KEY = 'triad_oxford_recent_v1';

function readStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

interface BlitzQuestion {
  concept: ConceptNode;
  promptLang: LangCode;
  targetLang: LangCode;
  promptWord: string;
  promptPhonetic?: string;
  correctWord: string;
  options: string[];
}

function buildBlitzQuestion(
  pool: ConceptNode[],
  excludeId?: string
): BlitzQuestion | null {
  const valid = pool.filter((c) => Object.keys(c.entries).length >= 2);
  if (valid.length < 4) return null;

  const candidates =
    valid.length > 1 && excludeId
      ? valid.filter((c) => c.concept_id !== excludeId)
      : valid;
  const concept = candidates[Math.floor(Math.random() * candidates.length)];
  const langs = Object.keys(concept.entries) as LangCode[];
  const promptLang = langs[Math.floor(Math.random() * langs.length)];
  const otherLangs = langs.filter((l) => l !== promptLang);
  const targetLang = otherLangs[Math.floor(Math.random() * otherLangs.length)];

  const promptEntry = concept.entries[promptLang];
  const targetEntry = concept.entries[targetLang];
  if (!promptEntry || !targetEntry) return null;

  const sameLangDistractors = valid
    .filter((c) => c.concept_id !== concept.concept_id && c.entries[targetLang])
    .map((c) => c.entries[targetLang]!.headword);

  const uniqueDistractors = Array.from(
    new Set(sameLangDistractors.filter((w) => w !== targetEntry.headword))
  );

  for (let i = uniqueDistractors.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [uniqueDistractors[i], uniqueDistractors[j]] = [
      uniqueDistractors[j],
      uniqueDistractors[i]
    ];
  }

  const picked = uniqueDistractors.slice(0, 3);
  if (picked.length < 3) {
    for (const c of valid) {
      if (picked.length >= 3) break;
      if (c.concept_id === concept.concept_id) continue;
      const fallbackEntry = Object.values(c.entries)[0];
      if (
        fallbackEntry &&
        fallbackEntry.headword !== targetEntry.headword &&
        !picked.includes(fallbackEntry.headword)
      ) {
        picked.push(fallbackEntry.headword);
      }
    }
  }

  const options = [...picked, targetEntry.headword];
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  return {
    concept,
    promptLang,
    targetLang,
    promptWord: promptEntry.headword,
    promptPhonetic: promptEntry.phonetic_guide,
    correctWord: targetEntry.headword,
    options
  };
}

export const ExploreRoomsView: React.FC<ExploreRoomsViewProps> = ({
  concepts,
  fsrsCards,
  getPackBaseUrl,
  onPlayAudio,
  onTapToken
}) => {
  const [room, setRoom] = useState<RoomId>('hub');

  // Shared Oxford Favorites & Recently Viewed History
  const [favorites, setFavorites] = useState<Set<string>>(
    () => new Set(readStringArray(FAVORITES_KEY))
  );
  const [recentIds, setRecentIds] = useState<string[]>(() =>
    readStringArray(RECENT_KEY)
  );

  const toggleFavorite = useCallback((conceptId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(conceptId)) next.delete(conceptId);
      else next.add(conceptId);
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const recordViewed = useCallback((conceptId: string) => {
    setRecentIds((prev) => {
      const next = [conceptId, ...prev.filter((id) => id !== conceptId)].slice(
        0,
        12
      );
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Deterministic Oxford Word of the Day
  const wordOfTheDay = useMemo(() => {
    if (concepts.length === 0) return null;
    const today = new Date().toISOString().slice(0, 10);
    let hash = 0;
    for (let i = 0; i < today.length; i++) {
      hash = (hash * 31 + today.charCodeAt(i)) >>> 0;
    }
    return concepts[hash % concepts.length];
  }, [concepts]);

  // --- Vault State (Oxford Topics + Search + Favorites) ---
  const [vaultQuery, setVaultQuery] = useState('');
  const [vaultFilter, setVaultFilter] = useState<string>('all');
  const [selectedConcept, setSelectedConcept] = useState<ConceptNode | null>(
    null
  );

  const openVaultConcept = useCallback(
    (c: ConceptNode) => {
      sfx.playTap();
      recordViewed(c.concept_id);
      setSelectedConcept(c);
      setRoom('vault');
    },
    [recordViewed]
  );

  // Extract top Oxford Topic tags dynamically
  const topicTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of concepts) {
      for (const tag of c.domain_tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [concepts]);

  // --- Lounge State ---
  const [loungeWave, setLoungeWave] = useState<'all' | 1 | 2 | 3>('all');
  const [loungeIdx, setLoungeIdx] = useState(0);
  const [loungeLangIdx, setLoungeLangIdx] = useState(0);
  const [loungePlaying, setLoungePlaying] = useState(false);
  const [loungeRate, setLoungeRate] = useState<1.0 | 0.75>(1.0);
  const loungeRunIdRef = useRef(0);

  // --- Blitz State ---
  const [blitzActive, setBlitzActive] = useState(false);
  const [blitzFinished, setBlitzFinished] = useState(false);
  const [blitzTimeLeft, setBlitzTimeLeft] = useState(60);
  const [blitzScore, setBlitzScore] = useState(0);
  const [blitzCombo, setBlitzCombo] = useState(0);
  const [blitzCorrectCount, setBlitzCorrectCount] = useState(0);
  const [blitzWrongOption, setBlitzWrongOption] = useState<string | null>(null);
  const [blitzQuestion, setBlitzQuestion] = useState<BlitzQuestion | null>(null);
  const [blitzBest, setBlitzBest] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(BLITZ_BEST_KEY) || '0');
    } catch {
      return 0;
    }
  });

  const enterRoom = (next: RoomId) => {
    sfx.playTap();
    setLoungePlaying(false);
    setBlitzActive(false);
    setSelectedConcept(null);
    setRoom(next);
  };

  // Filtered concepts for Vault
  const vaultConcepts = useMemo(() => {
    const q = vaultQuery.trim().toLowerCase();
    return concepts.filter((c) => {
      if (vaultFilter === 'favorites' && !favorites.has(c.concept_id))
        return false;
      else if (vaultFilter === 'recent' && !recentIds.includes(c.concept_id))
        return false;
      else if (vaultFilter === 'w1' && c.wave !== 1) return false;
      else if (vaultFilter === 'w2' && c.wave !== 2) return false;
      else if (vaultFilter === 'w3' && c.wave !== 3) return false;
      else if (
        vaultFilter === 'false_friend' &&
        c.false_friend_warnings.length === 0
      )
        return false;
      else if (vaultFilter.startsWith('topic:')) {
        const tag = vaultFilter.slice(6);
        if (!c.domain_tags.includes(tag)) return false;
      }

      if (!q) return true;
      const hay = [
        c.concept_id,
        c.gap_type,
        ...c.domain_tags,
        ...Object.values(c.entries).flatMap((e) =>
          e
            ? [
                e.headword,
                e.phonetic_guide ?? '',
                e.definition_tokens.map((t) => t.display).join('')
              ]
            : []
        )
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [concepts, vaultQuery, vaultFilter, favorites, recentIds]);

  // Lounge playlist
  const loungeConcepts = useMemo(() => {
    if (loungeWave === 'all') return concepts;
    return concepts.filter((c) => c.wave === loungeWave);
  }, [concepts, loungeWave]);

  const currentLoungeConcept =
    loungeConcepts[loungeIdx % Math.max(1, loungeConcepts.length)] ?? null;
  const currentLoungeLangs = useMemo(
    () =>
      currentLoungeConcept
        ? (Object.keys(currentLoungeConcept.entries) as LangCode[])
        : [],
    [currentLoungeConcept]
  );
  const activeLoungeLang =
    currentLoungeLangs[loungeLangIdx % Math.max(1, currentLoungeLangs.length)] ??
    'en';

  // Hands-free Audio Lounge loop
  useEffect(() => {
    if (room !== 'lounge' || !loungePlaying || !currentLoungeConcept) return;
    const runId = ++loungeRunIdRef.current;
    let cancelled = false;

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => window.setTimeout(resolve, ms));

    void (async () => {
      const langs = Object.keys(currentLoungeConcept.entries) as LangCode[];
      const baseUrl = getPackBaseUrl(currentLoungeConcept.wave);

      for (let i = loungeLangIdx; i < langs.length; i++) {
        if (cancelled || loungeRunIdRef.current !== runId) return;
        setLoungeLangIdx(i);
        const entry = currentLoungeConcept.entries[langs[i]];
        if (entry?.audio) {
          try {
            await onPlayAudio(entry.audio, loungeRate, baseUrl);
          } catch {
            // Continue gracefully
          }
        }
        await sleep(1100);
      }

      if (!cancelled && loungeRunIdRef.current === runId) {
        setLoungeLangIdx(0);
        setLoungeIdx((prev) => (prev + 1) % Math.max(1, loungeConcepts.length));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    room,
    loungePlaying,
    loungeIdx,
    loungeRate,
    currentLoungeConcept,
    loungeConcepts.length,
    getPackBaseUrl,
    onPlayAudio
  ]);

  // Speed Blitz timer
  useEffect(() => {
    if (room !== 'blitz' || !blitzActive) return;
    if (blitzTimeLeft <= 0) {
      setBlitzActive(false);
      setBlitzFinished(true);
      sfx.playComplete();
      if (blitzScore > blitzBest) {
        setBlitzBest(blitzScore);
        try {
          localStorage.setItem(BLITZ_BEST_KEY, String(blitzScore));
        } catch {
          // Ignore storage errors
        }
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setBlitzTimeLeft((t) => Math.max(0, t - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [room, blitzActive, blitzTimeLeft, blitzScore, blitzBest]);

  const startBlitz = useCallback(() => {
    sfx.playTap();
    setBlitzScore(0);
    setBlitzCombo(0);
    setBlitzCorrectCount(0);
    setBlitzTimeLeft(60);
    setBlitzFinished(false);
    setBlitzWrongOption(null);
    setBlitzQuestion(buildBlitzQuestion(concepts));
    setBlitzActive(true);
  }, [concepts]);

  const handleBlitzAnswer = (choice: string) => {
    if (!blitzActive || !blitzQuestion) return;
    if (choice === blitzQuestion.correctWord) {
      const nextCombo = blitzCombo + 1;
      const mult = nextCombo >= 10 ? 5 : nextCombo >= 5 ? 3 : nextCombo >= 3 ? 2 : 1;
      setBlitzCombo(nextCombo);
      setBlitzCorrectCount((c) => c + 1);
      setBlitzScore((s) => s + 10 * mult);
      setBlitzWrongOption(null);
      sfx.playGood(nextCombo);
      setBlitzQuestion(buildBlitzQuestion(concepts, blitzQuestion.concept.concept_id));
    } else {
      setBlitzCombo(0);
      setBlitzWrongOption(choice);
      sfx.playAgain();
      window.setTimeout(() => setBlitzWrongOption(null), 320);
    }
  };

  // --- HUB SCREEN ---
  if (room === 'hub') {
    const falseFriendCount = concepts.filter(
      (c) => c.false_friend_warnings.length > 0
    ).length;
    const wotdLang = wordOfTheDay
      ? wordOfTheDay.entries.en
        ? 'en'
        : (Object.keys(wordOfTheDay.entries)[0] as LangCode)
      : 'en';
    const wotdEntry = wordOfTheDay?.entries[wotdLang];

    return (
      <div className="flex-1 overflow-y-auto px-3 py-3.5 animate-card-enter">
        {/* Oxford Word of the Day Hero Banner */}
        {wordOfTheDay && wotdEntry && (
          <div className="mb-4 rounded-3xl border border-amber-500/35 bg-gradient-to-br from-amber-500/15 via-slatecard to-slatecard p-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <Calendar className="h-3.5 w-3.5" /> Word of the Day •{' '}
                {wordOfTheDay.cefr}
              </span>
              <span className="rounded-md bg-obsidian/70 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                {wotdEntry.register}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-2xl font-black tracking-tight text-white">
                  {wotdEntry.headword}
                </h2>
                {wotdEntry.phonetic_guide && (
                  <p className="font-mono text-[11px] text-slate-400">
                    {wotdEntry.phonetic_guide}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  void onPlayAudio(
                    wotdEntry.audio,
                    1.0,
                    getPackBaseUrl(wordOfTheDay.wave)
                  )
                }
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-400/40 bg-amber-500/20 text-amber-200 active:scale-90"
                aria-label="Play Word of the Day"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-200">
              {wotdEntry.definition_tokens.map((t) => t.display).join('')}
            </p>

            <div className="mt-3 flex items-center justify-between">
              <div className="flex flex-wrap gap-1">
                {(Object.keys(wordOfTheDay.entries) as LangCode[])
                  .filter((l) => l !== wotdLang)
                  .slice(0, 2)
                  .map((l) => (
                    <span
                      key={l}
                      className={`rounded border px-1.5 py-0.5 text-[10px] ${LANG_BADGE[l].cls}`}
                    >
                      {LANG_BADGE[l].short}: {wordOfTheDay.entries[l]?.headword}
                    </span>
                  ))}
              </div>
              <button
                type="button"
                onClick={() => openVaultConcept(wordOfTheDay)}
                className="text-xs font-bold text-amber-300 underline underline-offset-2"
              >
                Oxford Entry →
              </button>
            </div>
          </div>
        )}

        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-white">
              Explore Rooms
            </h2>
            <p className="text-[11px] text-slate-400">
              Swipe, quiz, listen, and browse all {concepts.length} concepts.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 pb-2">
          {/* Room 1: 3D Swipe Flipcards */}
          <button
            type="button"
            onClick={() => enterRoom('flipcards')}
            className="flex items-start gap-3.5 rounded-2xl border border-sky-400/45 bg-gradient-to-br from-sky-500/20 via-slatecard to-slatecard p-4 text-left shadow-lg transition hover:border-sky-300 active:scale-[0.98]"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/25 text-sky-200">
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-white">
                  3D Swipe Flipcards
                </span>
                <span className="rounded-full bg-sky-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                  Swipe Deck
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Tap to 3D-flip for Oxford meanings &amp; parallel words. Swipe
                right for Got It, left to Study Again.
              </p>
            </div>
          </button>

          {/* Room 2: Oxford Context Studio */}
          <button
            type="button"
            onClick={() => enterRoom('context')}
            className="flex items-start gap-3.5 rounded-2xl border border-indigo-500/35 bg-gradient-to-br from-indigo-500/15 via-slatecard to-slatecard p-4 text-left shadow-lg transition hover:border-indigo-400 active:scale-[0.98]"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-400/35 bg-indigo-500/20 text-indigo-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">
                  Oxford Context Studio
                </span>
                <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-300">
                  Cloze + Register
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Fill the blank in real usage sentences using CEFR, Register
                Meter, and Oxford meaning clues.
              </p>
            </div>
          </button>

          {/* Room 3: Lexicon Vault & Topic Dictionaries */}
          <button
            type="button"
            onClick={() => enterRoom('vault')}
            className="flex items-start gap-3.5 rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/15 via-slatecard to-slatecard p-4 text-left shadow-lg transition hover:border-cyan-400 active:scale-[0.98]"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/20 text-cyan-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">
                  Oxford Vault &amp; Topics
                </span>
                <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                  ★ {favorites.size} • {concepts.length}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Full offline dictionary search, Topic Dictionaries, Favorites,
                and tap-any-word recursive definitions.
              </p>
            </div>
          </button>

          {/* Room 4: Audio Immersion Lounge */}
          <button
            type="button"
            onClick={() => enterRoom('lounge')}
            className="flex items-start gap-3.5 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 via-slatecard to-slatecard p-4 text-left shadow-lg transition hover:border-emerald-400 active:scale-[0.98]"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/20 text-emerald-300">
              <Headphones className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">
                  Audio Immersion Lounge
                </span>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  Hands-Free
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Pimsleur-style continuous neural audio player cycling through
                parallel legs while you commute.
              </p>
            </div>
          </button>

          {/* Room 5: 60-Second Speed Blitz */}
          <button
            type="button"
            onClick={() => enterRoom('blitz')}
            className="flex items-start gap-3.5 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-slatecard to-slatecard p-4 text-left shadow-lg transition hover:border-amber-400 active:scale-[0.98]"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-500/20 text-amber-300">
              <Zap className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">
                  60-Second Speed Blitz
                </span>
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  Best: {blitzBest}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Drops-style rapid cross-language matching with combo multipliers
                (x2 / x3 / x5) and tactile chimes.
              </p>
            </div>
          </button>

          {/* Room 6: Confusion Arena */}
          <button
            type="button"
            onClick={() => enterRoom('arena')}
            className="flex items-start gap-3.5 rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-500/15 via-slatecard to-slatecard p-4 text-left shadow-lg transition hover:border-rose-400 active:scale-[0.98]"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/20 text-rose-300">
              <Shuffle className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white">
                  Confusion Arena
                </span>
                <span className="rounded-full bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-300">
                  {falseFriendCount} traps
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Side-by-side nuance contrast drills for false friends and
                frequently confused pairs.
              </p>
            </div>
          </button>
        </div>
      </div>
    );
  }

  // Reusable Room Header
  const renderRoomHeader = (title: string, subtitle: string) => (
    <div className="flex items-center gap-2.5 border-b border-slateborder bg-obsidian/90 px-3 py-2.5">
      <button
        type="button"
        onClick={() => {
          if (room === 'vault' && selectedConcept) {
            sfx.playTap();
            setSelectedConcept(null);
          } else {
            enterRoom('hub');
          }
        }}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slateborder bg-slatecard text-slate-200 active:scale-90"
        aria-label="Back"
      >
        <ArrowLeft className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-bold text-white">{title}</h3>
        <p className="truncate text-[11px] text-slate-400">{subtitle}</p>
      </div>
    </div>
  );

  // --- ROOM 1: 3D SWIPE FLIPCARDS ---
  if (room === 'flipcards') {
    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        {renderRoomHeader(
          '3D Swipe Flipcards',
          'Tap to flip • Swipe right (Got It) or left (Study Again)'
        )}
        <FlipcardDeckRoom
          concepts={concepts}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          getPackBaseUrl={getPackBaseUrl}
          onPlayAudio={onPlayAudio}
          onTapToken={onTapToken}
        />
      </div>
    );
  }

  // --- ROOM 2: OXFORD CONTEXT STUDIO ---
  if (room === 'context') {
    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        {renderRoomHeader(
          'Oxford Context Studio',
          'Master word meanings & register in real sentences'
        )}
        <OxfordContextRoom
          concepts={concepts}
          getPackBaseUrl={getPackBaseUrl}
          onPlayAudio={onPlayAudio}
        />
      </div>
    );
  }

  // --- ROOM 3: OXFORD VAULT & TOPIC DICTIONARIES ---
  if (room === 'vault') {
    if (selectedConcept) {
      const langs = Object.keys(selectedConcept.entries) as LangCode[];
      const baseUrl = getPackBaseUrl(selectedConcept.wave);
      const isFav = favorites.has(selectedConcept.concept_id);

      return (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center gap-2.5 border-b border-slateborder bg-obsidian/90 px-3 py-2.5">
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                setSelectedConcept(null);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slateborder bg-slatecard text-slate-200 active:scale-90"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-bold text-white">
                Oxford Entry Inspector
              </h3>
              <p className="truncate text-[11px] text-slate-400">
                Wave {selectedConcept.wave} • {selectedConcept.cefr} •{' '}
                {selectedConcept.gap_type.replace('_', ' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                toggleFavorite(selectedConcept.concept_id);
              }}
              className={`flex h-8 w-8 items-center justify-center rounded-full border transition active:scale-90 ${
                isFav
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                  : 'border-slateborder bg-slatecard text-slate-400'
              }`}
              aria-label="Toggle favorite"
            >
              <Star className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3 animate-matrix-reveal">
            {/* Topic Tags */}
            {selectedConcept.domain_tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedConcept.domain_tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-slateborder bg-slatecard px-2.5 py-0.5 text-[10px] font-semibold text-slate-300"
                  >
                    #{tag.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            )}

            {selectedConcept.false_friend_warnings.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" /> False Friend Trap
                </div>
                {selectedConcept.false_friend_warnings.map((w, i) => (
                  <p key={i}>
                    {w.lang_a.toUpperCase()} ↔ {w.lang_b.toUpperCase()}: {w.note}
                  </p>
                ))}
              </div>
            )}

            {langs.map((lang) => {
              const entry = selectedConcept.entries[lang];
              if (!entry) return null;
              return (
                <div
                  key={lang}
                  className="rounded-2xl border border-slateborder bg-slatecard p-4"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold ${LANG_BADGE[lang].cls}`}
                    >
                      {LANG_BADGE[lang].short} • {entry.register}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          sfx.playTap();
                          void onPlayAudio(entry.audio, 1.0, baseUrl);
                        }}
                        className="flex items-center gap-1 rounded-lg border border-slateborder bg-obsidian px-2.5 py-1 text-xs text-sky-300 active:scale-95"
                      >
                        <Volume2 className="h-3.5 w-3.5" /> 1.0x
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sfx.playTap();
                          void onPlayAudio(entry.audio, 0.75, baseUrl);
                        }}
                        className="rounded-lg border border-slateborder bg-obsidian px-2 py-1 font-mono text-[11px] text-slate-300 active:scale-95"
                      >
                        0.75x
                      </button>
                    </div>
                  </div>

                  <h4 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white">
                    {entry.headword}
                  </h4>
                  {entry.phonetic_guide && (
                    <p className="mt-0.5 font-mono text-xs text-slate-400">
                      {entry.phonetic_guide}
                    </p>
                  )}

                  {entry.arabic_ext && (
                    <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border border-emerald-500/30 bg-emerald-950/25 p-2 text-xs">
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-emerald-300">
                          MSA
                        </span>
                        <span className="font-semibold text-white">
                          {entry.arabic_ext.script_msa}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-sky-300">
                          UAE Gulf
                        </span>
                        <span className="font-semibold text-white">
                          {entry.arabic_ext.spoken_gulf_uae}
                        </span>
                      </div>
                    </div>
                  )}

                  {entry.cognate_bridge && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
                      <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                      <span>
                        <strong className="uppercase">
                          {entry.cognate_bridge.source_primary_lang}:
                        </strong>{' '}
                        {entry.cognate_bridge.source_word} —{' '}
                        {entry.cognate_bridge.bridge_note}
                      </span>
                    </div>
                  )}

                  <div className="mt-2.5 text-sm text-slate-200">
                    <TokenText
                      tokens={entry.definition_tokens}
                      onTapToken={onTapToken}
                    />
                  </div>
                  <div className="mt-1.5 rounded-lg bg-obsidian/70 px-2.5 py-2 text-xs text-slate-300">
                    <TokenText
                      tokens={entry.example_tokens}
                      onTapToken={onTapToken}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        {renderRoomHeader(
          'Oxford Vault & Topics',
          `${vaultConcepts.length} of ${concepts.length} entries`
        )}
        <div className="space-y-2 border-b border-slateborder bg-obsidian/60 px-3 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={vaultQuery}
              onChange={(e) => setVaultQuery(e.target.value)}
              placeholder="Search headwords, meanings, or topics..."
              className="w-full rounded-xl border border-slateborder bg-slatecard py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                ['all', 'All'],
                ['favorites', `★ Favorites (${favorites.size})`],
                ['recent', `History (${recentIds.length})`],
                ['w1', 'Wave 1'],
                ['w2', 'Wave 2'],
                ['w3', 'Wave 3'],
                ['false_friend', 'False Friends'],
                ...topicTags.map(
                  (t) => [`topic:${t}`, `#${t.replace(/_/g, ' ')}`] as const
                )
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  sfx.playTap();
                  setVaultFilter(id);
                }}
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                  vaultFilter === id
                    ? 'border-sky-500/60 bg-sky-500/20 text-sky-300'
                    : 'border-slateborder bg-slatecard text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
          {vaultConcepts.map((c) => {
            const langs = Object.keys(c.entries) as LangCode[];
            const primary = c.entries.en ?? c.entries[langs[0]];
            const isFav = favorites.has(c.concept_id);
            return (
              <div
                key={c.concept_id}
                onClick={() => openVaultConcept(c)}
                className="cursor-pointer rounded-xl border border-slateborder bg-slatecard p-3 transition hover:border-sky-500/50 active:scale-[0.99]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-bold text-white">
                    {primary?.headword ?? c.concept_id}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                      W{c.wave} • {c.cefr}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        sfx.playTap();
                        toggleFavorite(c.concept_id);
                      }}
                      className={isFav ? 'text-amber-300' : 'text-slate-600'}
                      aria-label="Favorite"
                    >
                      <Star
                        className="h-3.5 w-3.5"
                        fill={isFav ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {langs.map((l) => (
                    <span
                      key={l}
                      className={`rounded-md border px-1.5 py-0.5 text-[11px] ${LANG_BADGE[l].cls}`}
                    >
                      <strong className="mr-1 font-mono text-[9px]">
                        {LANG_BADGE[l].short}
                      </strong>
                      {c.entries[l]?.headword}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
          {vaultConcepts.length === 0 && (
            <p className="py-10 text-center text-xs text-slate-400">
              No matching entries.
            </p>
          )}
        </div>
      </div>
    );
  }

  // --- ROOM 4: AUDIO IMMERSION LOUNGE ---
  if (room === 'lounge') {
    const activeEntry = currentLoungeConcept?.entries[activeLoungeLang];

    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        {renderRoomHeader(
          'Audio Immersion Lounge',
          'Hands-free continuous neural audio loop'
        )}
        <div className="flex flex-1 flex-col justify-between overflow-y-auto px-4 py-4">
          <div className="flex items-center justify-center gap-1.5">
            {(['all', 1, 2, 3] as const).map((w) => (
              <button
                key={String(w)}
                type="button"
                onClick={() => {
                  sfx.playTap();
                  setLoungePlaying(false);
                  setLoungeWave(w);
                  setLoungeIdx(0);
                  setLoungeLangIdx(0);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  loungeWave === w
                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                    : 'border-slateborder bg-slatecard text-slate-400'
                }`}
              >
                {w === 'all' ? 'All Waves' : `Wave ${w}`}
              </button>
            ))}
          </div>

          {currentLoungeConcept && activeEntry ? (
            <div className="my-4 flex flex-col items-center rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-emerald-500/10 via-slatecard to-slatecard px-5 py-8 text-center shadow-2xl animate-card-enter">
              <span
                className={`rounded-full border px-3 py-0.5 font-mono text-[11px] font-bold ${LANG_BADGE[activeLoungeLang].cls}`}
              >
                {LANG_BADGE[activeLoungeLang].short} • Concept{' '}
                {(loungeIdx % Math.max(1, loungeConcepts.length)) + 1}/
                {loungeConcepts.length}
              </span>

              <h2 className="mt-5 text-4xl font-black tracking-tight text-white">
                {activeEntry.headword}
              </h2>
              {activeEntry.phonetic_guide && (
                <p className="mt-2 font-mono text-xs text-slate-400">
                  {activeEntry.phonetic_guide}
                </p>
              )}

              <div className="mt-6 flex h-8 items-center justify-center gap-1.5">
                {[0, 120, 240, 360, 180, 90, 280].map((delay, i) => (
                  <span
                    key={i}
                    style={{
                      animationDelay: `${delay}ms`,
                      height: loungePlaying ? '26px' : '8px'
                    }}
                    className={`w-1.5 rounded-full bg-emerald-400 transition-all ${
                      loungePlaying ? 'animate-wave-bar' : 'opacity-30'
                    }`}
                  />
                ))}
              </div>

              <div className="mt-6 flex flex-wrap justify-center gap-1.5">
                {currentLoungeLangs.map((l, i) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      setLoungeLangIdx(i);
                      const e = currentLoungeConcept.entries[l];
                      if (e) {
                        void onPlayAudio(
                          e.audio,
                          loungeRate,
                          getPackBaseUrl(currentLoungeConcept.wave)
                        );
                      }
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs transition ${
                      i === loungeLangIdx
                        ? 'border-emerald-400 bg-emerald-500/20 font-bold text-white'
                        : 'border-slateborder bg-obsidian/70 text-slate-400'
                    }`}
                  >
                    {LANG_BADGE[l].short}: {currentLoungeConcept.entries[l]?.headword}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-center text-xs text-slate-400">
              No concepts in this wave.
            </p>
          )}

          <div className="flex items-center justify-center gap-4 pb-2">
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                setLoungeRate((r) => (r === 1.0 ? 0.75 : 1.0));
              }}
              className="rounded-xl border border-slateborder bg-slatecard px-3 py-2.5 font-mono text-xs font-bold text-slate-300 active:scale-95"
            >
              {loungeRate}x
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                setLoungeLangIdx(0);
                setLoungeIdx(
                  (i) =>
                    (i - 1 + Math.max(1, loungeConcepts.length)) %
                    Math.max(1, loungeConcepts.length)
                );
              }}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-slateborder bg-slatecard text-slate-200 active:scale-90"
            >
              <SkipBack className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                setLoungePlaying((p) => !p);
              }}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-xl shadow-emerald-500/25 active:scale-95"
            >
              {loungePlaying ? (
                <Pause className="h-7 w-7" />
              ) : (
                <Play className="ml-0.5 h-7 w-7" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                sfx.playTap();
                setLoungeLangIdx(0);
                setLoungeIdx((i) => (i + 1) % Math.max(1, loungeConcepts.length));
              }}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-slateborder bg-slatecard text-slate-200 active:scale-90"
            >
              <SkipForward className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- ROOM 5: 60-SECOND SPEED BLITZ ---
  if (room === 'blitz') {
    const mult =
      blitzCombo >= 10 ? 5 : blitzCombo >= 5 ? 3 : blitzCombo >= 3 ? 2 : 1;

    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        {renderRoomHeader(
          '60-Second Speed Blitz',
          'Drops-style rapid cross-language matching'
        )}

        {!blitzActive && !blitzFinished && (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center animate-card-enter">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-300 shadow-lg">
              <Zap className="h-8 w-8" />
            </div>
            <h2 className="mt-4 text-2xl font-black text-white">
              60-Second Blitz
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Match the hero word to its parallel language twin as fast as you
              can. Chain streaks to unlock x2, x3, and x5 multipliers.
            </p>
            <div className="mt-4 rounded-xl border border-slateborder bg-slatecard px-4 py-2 text-xs text-slate-300">
              Personal Best:{' '}
              <strong className="font-mono text-amber-300">{blitzBest}</strong>
            </div>
            <button
              type="button"
              onClick={startBlitz}
              className="mt-6 w-full max-w-xs rounded-2xl bg-amber-400 py-4 text-base font-black text-slate-950 shadow-xl shadow-amber-500/20 active:scale-95"
            >
              Start 60s Blitz
            </button>
          </div>
        )}

        {blitzActive && blitzQuestion && (
          <div className="flex flex-1 flex-col justify-between px-3 py-3">
            <div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="font-mono text-amber-300">
                  Score: {blitzScore}
                </span>
                {blitzCombo >= 2 && (
                  <span
                    key={blitzCombo}
                    className="animate-pop-combo rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300"
                  >
                    {blitzCombo} Streak • x{mult}
                  </span>
                )}
                <span
                  className={`font-mono ${
                    blitzTimeLeft <= 10 ? 'text-rose-400' : 'text-sky-300'
                  }`}
                >
                  {blitzTimeLeft}s
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-1000 linear ${
                    blitzTimeLeft <= 10 ? 'bg-rose-500' : 'bg-amber-400'
                  }`}
                  style={{ width: `${(blitzTimeLeft / 60) * 100}%` }}
                />
              </div>
            </div>

            <div
              key={blitzQuestion.concept.concept_id + blitzQuestion.promptLang}
              className="my-4 flex flex-col items-center rounded-3xl border border-slateborder bg-slatecard px-5 py-8 text-center shadow-xl animate-card-enter"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold ${LANG_BADGE[blitzQuestion.promptLang].cls}`}
                >
                  {LANG_BADGE[blitzQuestion.promptLang].short}
                </span>
                <span className="text-xs text-slate-500">→</span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold ${LANG_BADGE[blitzQuestion.targetLang].cls}`}
                >
                  Find {LANG_BADGE[blitzQuestion.targetLang].short}
                </span>
              </div>
              <h2 className="mt-4 text-4xl font-black tracking-tight text-white">
                {blitzQuestion.promptWord}
              </h2>
              {blitzQuestion.promptPhonetic && (
                <p className="mt-1.5 font-mono text-xs text-slate-400">
                  {blitzQuestion.promptPhonetic}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 pb-2">
              {blitzQuestion.options.map((opt) => {
                const isWrong = blitzWrongOption === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleBlitzAnswer(opt)}
                    className={`rounded-2xl border px-4 py-3.5 text-center text-base font-bold transition active:scale-[0.98] ${
                      isWrong
                        ? 'animate-shake-wrong border-rose-500 bg-rose-500/20 text-rose-200'
                        : 'border-slateborder bg-slatecard text-slate-100 hover:border-sky-500/50'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {blitzFinished && (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center animate-card-enter">
            <Trophy className="h-12 w-12 text-amber-400" />
            <h2 className="mt-3 text-2xl font-black text-white">Time Up!</h2>
            <p className="mt-1 font-mono text-3xl font-black text-amber-300">
              {blitzScore} pts
            </p>
            <p className="mt-2 text-xs text-slate-300">
              {blitzCorrectCount} correct matches • Best:{' '}
              <strong className="text-emerald-300">
                {Math.max(blitzBest, blitzScore)}
              </strong>
            </p>
            <button
              type="button"
              onClick={startBlitz}
              className="mt-6 flex items-center justify-center gap-2 rounded-2xl bg-amber-400 px-6 py-3.5 text-sm font-black text-slate-950 active:scale-95"
            >
              <RotateCcw className="h-4 w-4" /> Play Again
            </button>
          </div>
        )}
      </div>
    );
  }

  // --- ROOM 6: CONFUSION ARENA ---
  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {renderRoomHeader(
        'Confusion Arena',
        'Side-by-side false friend & nuance drills'
      )}
      <ConfusionDrillView concepts={concepts} fsrsCards={fsrsCards} />
    </div>
  );
};

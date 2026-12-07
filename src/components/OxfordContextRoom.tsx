import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  Volume2
} from 'lucide-react';
import type { AudioSpriteRef, ConceptNode, LangCode } from '../types/schema';
import { sfx } from '../engine/sfx';

interface OxfordContextRoomProps {
  concepts: ConceptNode[];
  getPackBaseUrl: (wave: 1 | 2 | 3) => string;
  onPlayAudio: (
    ref: AudioSpriteRef,
    rate: 1.0 | 0.75,
    baseUrl?: string
  ) => Promise<void>;
}

interface ClozeChallenge {
  concept: ConceptNode;
  lang: LangCode;
  headword: string;
  register: string;
  definition: string;
  maskedSentence: string;
  fullSentence: string;
  options: string[];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildClozeChallenges(concepts: ConceptNode[]): ClozeChallenge[] {
  const out: ClozeChallenge[] = [];
  const langsPriority: LangCode[] = ['en', 'tr', 'ta', 'ar', 'fr', 'es'];

  for (const c of concepts) {
    const lang = langsPriority.find((l) => c.entries[l]);
    if (!lang) continue;
    const entry = c.entries[lang]!;
    const fullSentence = entry.example_tokens.map((t) => t.display).join('');
    const definition = entry.definition_tokens.map((t) => t.display).join('');
    if (!fullSentence || !entry.headword) continue;

    // Mask the headword (or its first stem word) inside the example sentence
    const primaryWord = entry.headword.split(/\s+/)[0];
    const stem = primaryWord.length > 4 ? primaryWord.slice(0, -1) : primaryWord;
    const re = new RegExp(`(${escapeRegExp(entry.headword)}|${escapeRegExp(stem)}\\w*)`, 'i');
    const maskedSentence = re.test(fullSentence)
      ? fullSentence.replace(re, '______')
      : `${fullSentence} (______)`;

    // Pick 3 distractors from the same language
    const sameLangWords = concepts
      .filter((other) => other.concept_id !== c.concept_id && other.entries[lang])
      .map((other) => other.entries[lang]!.headword);

    const unique = Array.from(
      new Set(sameLangWords.filter((w) => w !== entry.headword))
    );
    // Deterministic-ish shuffle per concept
    let seed = c.concept_id.length * 37 + out.length * 13;
    for (let i = unique.length - 1; i > 0; i--) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const j = seed % (i + 1);
      [unique[i], unique[j]] = [unique[j], unique[i]];
    }

    const distractors = unique.slice(0, 3);
    if (distractors.length < 3) continue;

    const options = [...distractors, entry.headword];
    for (let i = options.length - 1; i > 0; i--) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const j = seed % (i + 1);
      [options[i], options[j]] = [options[j], options[i]];
    }

    out.push({
      concept: c,
      lang,
      headword: entry.headword,
      register: entry.register,
      definition,
      maskedSentence,
      fullSentence,
      options
    });
  }

  return out;
}

const REGISTER_SCALE = ['colloquial', 'neutral', 'formal', 'literary'] as const;

export const OxfordContextRoom: React.FC<OxfordContextRoomProps> = ({
  concepts,
  getPackBaseUrl,
  onPlayAudio
}) => {
  const challenges = useMemo(() => buildClozeChallenges(concepts), [concepts]);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [wrongAttempt, setWrongAttempt] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);

  const challenge =
    challenges.length > 0 ? challenges[idx % challenges.length] : null;

  if (!challenge) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-slate-400">
        Install at least one word pack to start Oxford Context Cloze drills.
      </div>
    );
  }

  const solved = selected === challenge.headword;
  const entry = challenge.concept.entries[challenge.lang]!;
  const baseUrl = getPackBaseUrl(challenge.concept.wave);
  const siblingLangs = (
    Object.keys(challenge.concept.entries) as LangCode[]
  ).filter((l) => l !== challenge.lang);

  const handlePick = (opt: string) => {
    if (solved) return;
    if (opt === challenge.headword) {
      setSelected(opt);
      setWrongAttempt(null);
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      sfx.playGood(nextStreak);
      void onPlayAudio(entry.audio, 1.0, baseUrl);
    } else {
      setWrongAttempt(opt);
      setStreak(0);
      sfx.playAgain();
      window.setTimeout(() => setWrongAttempt(null), 320);
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-3">
      <div className="space-y-3">
        {/* Progress & Streak */}
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono text-slate-400">
            Context {(idx % challenges.length) + 1} / {challenges.length}
          </span>
          <span className="rounded-full border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-300">
            Streak: {streak}
          </span>
        </div>

        {/* Oxford Learner Context Card */}
        <div
          key={challenge.concept.concept_id}
          className="animate-card-enter rounded-3xl border border-indigo-500/35 bg-gradient-to-b from-indigo-500/15 via-slatecard to-slatecard p-5 shadow-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1 rounded-full border border-indigo-400/40 bg-indigo-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-indigo-200">
              <Sparkles className="h-3 w-3" /> {challenge.lang.toUpperCase()} •{' '}
              {challenge.concept.cefr}
            </span>

            {/* Oxford Register Meter */}
            <div className="flex items-center gap-1">
              {REGISTER_SCALE.map((r) => (
                <span
                  key={r}
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                    r === challenge.register
                      ? 'bg-sky-500/25 text-sky-300 ring-1 ring-sky-400/50'
                      : 'bg-obsidian/60 text-slate-500'
                  }`}
                >
                  {r.slice(0, 4)}
                </span>
              ))}
            </div>
          </div>

          {/* Cloze Sentence */}
          <p className="mt-4 text-lg font-semibold leading-relaxed text-white">
            &ldquo;
            {solved ? challenge.fullSentence : challenge.maskedSentence}
            &rdquo;
          </p>

          {/* Oxford Definition Clue */}
          <div className="mt-4 rounded-xl border border-slateborder bg-obsidian/70 p-3">
            <span className="block font-mono text-[10px] font-bold uppercase text-amber-300">
              Oxford Meaning Clue
            </span>
            <p className="mt-1 text-xs leading-relaxed text-slate-200">
              {challenge.definition}
            </p>
          </div>
        </div>

        {/* 4 Choice Buttons */}
        <div className="grid grid-cols-2 gap-2">
          {challenge.options.map((opt) => {
            const isCorrect = solved && opt === challenge.headword;
            const isWrong = wrongAttempt === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handlePick(opt)}
                className={`rounded-2xl border px-3 py-3.5 text-center text-sm font-bold transition active:scale-95 ${
                  isCorrect
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 shadow-lg shadow-emerald-500/15'
                    : isWrong
                    ? 'animate-shake-wrong border-rose-500 bg-rose-500/20 text-rose-200'
                    : 'border-slateborder bg-slatecard text-slate-100 hover:border-indigo-400/50'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>

        {/* Post-Solve Oxford Nuance & Parallel Reveal */}
        {solved && (
          <div className="animate-matrix-reveal space-y-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" /> Exact Register Match
              </div>
              <button
                type="button"
                onClick={() => void onPlayAudio(entry.audio, 1.0, baseUrl)}
                className="flex items-center gap-1 rounded-full border border-emerald-500/40 bg-obsidian px-3 py-1 text-xs font-bold text-emerald-300 active:scale-95"
              >
                <Volume2 className="h-3.5 w-3.5" /> Replay
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {siblingLangs.map((l) => {
                const sib = challenge.concept.entries[l];
                if (!sib) return null;
                return (
                  <span
                    key={l}
                    className="rounded-lg border border-slateborder bg-obsidian/80 px-2.5 py-1 text-xs text-slate-200"
                  >
                    <strong className="mr-1 font-mono text-[10px] uppercase text-sky-300">
                      {l}
                    </strong>
                    {sib.headword}
                  </span>
                );
              })}
            </div>

            {challenge.concept.false_friend_warnings.length > 0 && (
              <div className="flex items-start gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>{challenge.concept.false_friend_warnings[0].note}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {solved && (
        <div className="sticky bottom-0 mt-3 border-t border-slateborder bg-obsidian/95 pt-2.5">
          <button
            type="button"
            onClick={() => {
              sfx.playTap();
              setSelected(null);
              setWrongAttempt(null);
              setIdx((n) => n + 1);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-500 py-3.5 text-sm font-extrabold text-white shadow-lg active:scale-[0.98]"
          >
            Next Context Challenge <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};

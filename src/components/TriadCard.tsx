import React, { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Headphones,
  Link2,
  MapPin,
  Mic,
  Volume2
} from 'lucide-react';
import type {
  ActiveReviewItem,
  AudioSpriteRef,
  LangCode,
  TokenSpan
} from '../types/schema';
import { TokenText } from './TokenText';

interface TriadCardProps {
  item: ActiveReviewItem;
  revealed: boolean;
  intervals: Record<1 | 2 | 3 | 4, string>;
  packBaseUrl: string;
  shadowStage: string | null;
  onReveal: () => void;
  onRate: (rating: 1 | 2 | 3 | 4) => void;
  onPlayAudio: (ref: AudioSpriteRef, rate: 1.0 | 0.75, baseUrl?: string) => void;
  onShadowRecord: (ref: AudioSpriteRef, baseUrl?: string) => void;
  onTapToken: (token: TokenSpan) => void;
  onSaveCustomNote: (conceptId: string, note: string) => void;
}

const REGION_LABELS: Record<string, string> = {
  sri_lanka: 'Sri Lanka Anchor',
  turkey: 'Turkey Anchor',
  uae: 'UAE Anchor'
};

const LANG_META: Record<
  LangCode,
  { label: string; badgeClass: string; heroGlow: string }
> = {
  ta: {
    label: 'TAMIL (TA)',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    heroGlow: 'from-amber-500/15 via-slatecard to-slatecard border-amber-500/35'
  },
  en: {
    label: 'ENGLISH (EN)',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    heroGlow: 'from-sky-500/15 via-slatecard to-slatecard border-sky-500/35'
  },
  tr: {
    label: 'TURKISH (TR)',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    heroGlow: 'from-rose-500/15 via-slatecard to-slatecard border-rose-500/35'
  },
  ar: {
    label: 'ARABIC (AR • UAE)',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    heroGlow: 'from-emerald-500/15 via-slatecard to-slatecard border-emerald-500/35'
  },
  hi: {
    label: 'HINDI (HI)',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    heroGlow: 'from-orange-500/15 via-slatecard to-slatecard border-orange-500/35'
  },
  ml: {
    label: 'MALAYALAM (ML)',
    badgeClass: 'bg-teal-500/15 text-teal-300 border-teal-500/40',
    heroGlow: 'from-teal-500/15 via-slatecard to-slatecard border-teal-500/35'
  },
  si: {
    label: 'SINHALA (SI)',
    badgeClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/40',
    heroGlow: 'from-yellow-500/15 via-slatecard to-slatecard border-yellow-500/35'
  },
  fr: {
    label: 'FRENCH (FR)',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
    heroGlow: 'from-indigo-500/15 via-slatecard to-slatecard border-indigo-500/35'
  },
  es: {
    label: 'SPANISH (ES)',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-500/40',
    heroGlow: 'from-red-500/15 via-slatecard to-slatecard border-red-500/35'
  },
  zh: {
    label: 'MANDARIN (ZH)',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    heroGlow: 'from-purple-500/15 via-slatecard to-slatecard border-purple-500/35'
  }
};

const TONE_COLORS: Record<number, string> = {
  1: 'border-sky-400/50 bg-sky-500/15 text-sky-300',
  2: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
  3: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
  4: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
  5: 'border-slate-500/50 bg-slate-700/30 text-slate-300'
};

const MODE_LABELS: Record<string, string> = {
  m1_ta_dual: 'MODE 1 • TA → EN + TR',
  m2_gap_fill: 'MODE 2 • GAP FILL',
  m3_mono_def: 'MODE 3 • MONOLINGUAL DEF',
  m4_audio_first: 'MODE 4 • AUDIO-FIRST'
};

export const TriadCard: React.FC<TriadCardProps> = ({
  item,
  revealed,
  intervals,
  packBaseUrl,
  shadowStage,
  onReveal,
  onRate,
  onPlayAudio,
  onShadowRecord,
  onTapToken,
  onSaveCustomNote
}) => {
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(item.customNote ?? '');

  // Quick-Capture Card UI
  if (item.fsrs.card_tier === 'quick_capture' && item.quickCapture) {
    const qc = item.quickCapture;
    return (
      <div className="flex flex-1 flex-col justify-between px-3 pb-3 pt-3">
        <div className="animate-card-enter rounded-3xl border border-purple-500/35 bg-gradient-to-b from-purple-500/15 via-slatecard to-slatecard p-6 text-center shadow-xl">
          <div className="mb-4 flex items-center justify-between">
            <span className="rounded-full border border-purple-500/40 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-purple-300">
              Quick-Capture • {qc.lang.toUpperCase()}
            </span>
            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
              #{qc.context_chip}
            </span>
          </div>
          <h2 className="my-4 text-4xl font-black tracking-tight text-white">
            {qc.raw_text}
          </h2>
          {qc.voice_memo_path && (
            <div className="mt-4">
              <audio controls src={qc.voice_memo_path} className="h-9 w-full" />
            </div>
          )}
          {revealed && (
            <div className="animate-matrix-reveal mt-5 space-y-2 border-t border-slateborder pt-4 text-left">
              <p className="text-sm text-slate-200">
                {qc.user_note || 'No custom note saved yet.'}
              </p>
              <p className="text-xs text-amber-400">
                Pending Gemini Quick-Capture Triad enrichment
              </p>
            </div>
          )}
        </div>

        <div className="mt-4">
          {!revealed ? (
            <button
              type="button"
              onClick={onReveal}
              className="w-full rounded-2xl bg-sky-500 py-4 text-base font-extrabold text-slate-950 shadow-lg shadow-sky-500/20 transition active:scale-[0.98]"
            >
              Show Capture Note
            </button>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {([1, 2, 3, 4] as const).map((rating) => {
                const labels = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };
                const styles = {
                  1: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
                  2: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
                  3: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
                  4: 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                };
                return (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => onRate(rating)}
                    className={`flex flex-col items-center rounded-xl border py-3 transition active:scale-95 ${styles[rating]}`}
                  >
                    <span className="text-sm font-bold">{labels[rating]}</span>
                    <span className="font-mono text-[11px] opacity-80">
                      {intervals[rating]}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  const concept = item.concept;
  if (!concept) return null;

  const mode = item.fsrs.recall_mode;
  const availableLangs = Object.keys(concept.entries) as LangCode[];
  const promptLang: LangCode =
    concept.entries[item.fsrs.target_lang]
      ? item.fsrs.target_lang
      : availableLangs[0] ?? 'en';
  const promptEntry = concept.entries[promptLang];
  const promptMeta = LANG_META[promptLang];

  return (
    <div className="flex flex-1 flex-col justify-between overflow-y-auto px-3 pb-3 pt-2.5">
      <div className="space-y-3 pb-4">
        {/* Compact Dimmed Metadata Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-80">
          <span className="rounded-md border border-slateborder bg-slatecard/80 px-2 py-0.5 font-mono text-slate-300">
            {MODE_LABELS[mode] ?? mode}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="rounded-md bg-slate-800/90 px-2 py-0.5 font-mono text-slate-300">
              W{concept.wave} • {concept.cefr}
            </span>
            {concept.life_anchor_context && (
              <span className="flex items-center gap-1 rounded-md border border-indigo-500/35 bg-indigo-500/10 px-2 py-0.5 text-indigo-300">
                <MapPin className="h-3 w-3" />
                {REGION_LABELS[concept.life_anchor_context.region]}
              </span>
            )}
          </div>
        </div>

        {/* Pre-Reveal Drops-Inspired Hero-Word Stage */}
        {!revealed && promptEntry && (
          <div
            onClick={onReveal}
            className={`animate-card-enter cursor-pointer rounded-3xl border bg-gradient-to-b p-5 shadow-2xl transition active:scale-[0.99] ${promptMeta.heroGlow}`}
          >
            {mode === 'm2_gap_fill' && concept.visual.webp_path && (
              <div className="mb-4 overflow-hidden rounded-2xl border border-slateborder/80 bg-obsidian/80">
                <img
                  src={`${packBaseUrl}/${concept.visual.webp_path}`}
                  alt={concept.visual.alt_text}
                  className="h-28 w-full object-cover opacity-90"
                />
              </div>
            )}

            <div className="flex flex-col items-center text-center">
              <span
                className={`rounded-full border px-3 py-0.5 text-[11px] font-bold tracking-wide ${promptMeta.badgeClass}`}
              >
                {promptMeta.label}
              </span>

              {mode === 'm4_audio_first' ? (
                <div className="my-6 flex w-full flex-col items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/10 py-8 text-center">
                  <Headphones className="h-12 w-12 text-sky-400" />
                  <p className="mt-3 text-base font-extrabold text-white">
                    Audio-First Blind Recall
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-slate-300">
                    Tap Play below, picture the spelling &amp; parallel Triad
                    before revealing.
                  </p>
                </div>
              ) : mode === 'm3_mono_def' ? (
                <div className="my-5 w-full space-y-2 text-left">
                  <p className="text-center text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                    Recall Headword from Definition
                  </p>
                  <div className="rounded-2xl border border-slateborder bg-obsidian/80 p-4 text-center text-lg font-medium leading-relaxed text-slate-100">
                    {promptEntry.definition_tokens.map((t) => t.display).join('')}
                  </div>
                </div>
              ) : (
                <div className="my-6 w-full">
                  <h2 className="break-words text-4xl font-black leading-tight tracking-tight text-white sm:text-5xl">
                    {promptEntry.headword}
                  </h2>
                  {promptEntry.phonetic_guide && (
                    <p className="mt-2 font-mono text-sm text-slate-300/80">
                      {promptEntry.phonetic_guide}
                    </p>
                  )}
                </div>
              )}

              {/* Centered Audio Pills */}
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayAudio(promptEntry.audio, 1.0, packBaseUrl);
                  }}
                  className="flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-obsidian/90 px-4 py-2 text-xs font-bold text-sky-300 shadow-md transition active:scale-95"
                >
                  <Volume2 className="h-4 w-4" /> Listen 1.0x
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayAudio(promptEntry.audio, 0.75, packBaseUrl);
                  }}
                  className="rounded-full border border-slateborder bg-obsidian/90 px-3.5 py-2 font-mono text-xs font-semibold text-slate-300 transition active:scale-95"
                >
                  0.75x
                </button>
              </div>

              <p className="mt-5 text-[11px] text-slate-400">
                {mode === 'm1_ta_dual'
                  ? 'Recall both English & Turkish equivalents, then tap to reveal.'
                  : mode === 'm3_mono_def'
                  ? 'Recall the exact headword and parallel legs.'
                  : mode === 'm4_audio_first'
                  ? 'Headword stays hidden until reveal.'
                  : 'Recall the missing parallel language legs, then tap anywhere.'}
              </p>
            </div>
          </div>
        )}

        {/* Post-Reveal Unified Matrix */}
        {revealed && (
          <div className="animate-matrix-reveal space-y-3">
            <div className="overflow-hidden rounded-2xl border border-slateborder bg-slatecard">
              <img
                src={`${packBaseUrl}/${concept.visual.webp_path}`}
                alt={concept.visual.alt_text}
                className="h-28 w-full object-cover"
              />
              {concept.life_anchor_context && (
                <div className="border-t border-slateborder bg-indigo-950/35 px-3.5 py-2 text-xs text-indigo-200">
                  <span className="font-semibold">Memory Palace: </span>
                  {concept.life_anchor_context.scene_cue}
                </div>
              )}
            </div>

            {concept.false_friend_warnings.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  False Friend / Nuance Trap
                </div>
                {concept.false_friend_warnings.map((w, i) => (
                  <p key={i}>
                    {w.lang_a.toUpperCase()} ↔ {w.lang_b.toUpperCase()}: {w.note}
                  </p>
                ))}
              </div>
            )}

            {availableLangs.map((lang) => {
              const entry = concept.entries[lang];
              if (!entry) return null;
              return (
                <div
                  key={lang}
                  className="rounded-2xl border border-slateborder bg-slatecard p-4 shadow-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${LANG_META[lang].badgeClass}`}
                    >
                      {LANG_META[lang].label} • {entry.register}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onPlayAudio(entry.audio, 1.0, packBaseUrl)}
                        className="rounded-lg border border-slateborder bg-obsidian px-2.5 py-1.5 text-xs text-sky-300 transition active:scale-95"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onPlayAudio(entry.audio, 0.75, packBaseUrl)}
                        className="rounded-lg border border-slateborder bg-obsidian px-2 py-1.5 font-mono text-[11px] text-slate-300 transition active:scale-95"
                      >
                        0.75x
                      </button>
                      <button
                        type="button"
                        onClick={() => onShadowRecord(entry.audio, packBaseUrl)}
                        className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2 py-1.5 text-[11px] text-emerald-300 transition active:scale-95"
                        title="1-Tap Shadow Record & Replay"
                      >
                        <Mic className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-baseline gap-2">
                    <h3 className="text-2xl font-extrabold tracking-tight text-white">
                      {entry.headword}
                    </h3>
                    {entry.phonetic_guide && (
                      <span className="font-mono text-xs text-slate-400">
                        {entry.phonetic_guide}
                      </span>
                    )}
                  </div>

                  {/* Wave 2 Arabic MSA vs UAE Gulf Split */}
                  {entry.arabic_ext && (
                    <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-2.5 text-xs">
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-emerald-300">
                          MSA (Formal)
                        </span>
                        <span className="text-sm font-semibold text-white">
                          {entry.arabic_ext.script_msa}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-sky-300">
                          UAE Gulf Spoken
                        </span>
                        <span className="text-sm font-semibold text-white">
                          {entry.arabic_ext.spoken_gulf_uae}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Wave 3 Mandarin Color-Coded Tone Pattern */}
                  {entry.chinese_ext && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[10px] text-slate-400">
                        {entry.chinese_ext.pinyin_numbered}
                      </span>
                      {entry.chinese_ext.tone_pattern.map((tone, tIdx) => (
                        <span
                          key={tIdx}
                          className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                            TONE_COLORS[tone] ?? TONE_COLORS[5]
                          }`}
                        >
                          T{tone}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Universal Reverse-Cognate Bridge */}
                  {entry.cognate_bridge && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] text-sky-200">
                      <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                      <div>
                        <span className="font-bold uppercase">
                          {entry.cognate_bridge.source_primary_lang} Bridge:
                        </span>{' '}
                        <span className="font-semibold text-white">
                          {entry.cognate_bridge.source_word}
                        </span>{' '}
                        — {entry.cognate_bridge.bridge_note}
                      </div>
                    </div>
                  )}

                  <div className="mt-2.5 text-sm leading-relaxed text-slate-200">
                    <TokenText
                      tokens={entry.definition_tokens}
                      onTapToken={onTapToken}
                    />
                  </div>
                  <div className="mt-2 rounded-xl bg-obsidian/70 px-3 py-2 text-xs leading-relaxed text-slate-300">
                    <TokenText
                      tokens={entry.example_tokens}
                      onTapToken={onTapToken}
                    />
                  </div>
                </div>
              );
            })}

            {/* User Override Personal Mnemonic Note */}
            <div className="rounded-xl border border-slateborder bg-slatecard p-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-1 font-semibold text-slate-300">
                  <Bookmark className="h-3.5 w-3.5 text-sky-400" /> Personal Note
                  (Survives Pack Upgrades)
                </span>
                {!editingNote && (
                  <button
                    type="button"
                    onClick={() => {
                      setNoteDraft(item.customNote ?? '');
                      setEditingNote(true);
                    }}
                    className="text-sky-400 underline"
                  >
                    {item.customNote ? 'Edit' : 'Add Note'}
                  </button>
                )}
              </div>
              {editingNote ? (
                <div className="mt-2 space-y-2">
                  <textarea
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    rows={2}
                    placeholder="Add your own mnemonic or UAE/Turkey context..."
                    className="w-full rounded-lg border border-slateborder bg-obsidian p-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingNote(false)}
                      className="rounded-md px-2.5 py-1 text-xs text-slate-400"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSaveCustomNote(concept.concept_id, noteDraft.trim());
                        setEditingNote(false);
                      }}
                      className="rounded-md bg-sky-500 px-3 py-1 text-xs font-bold text-slate-950"
                    >
                      Save Override
                    </button>
                  </div>
                </div>
              ) : (
                item.customNote && (
                  <p className="mt-1.5 text-xs text-slate-300">{item.customNote}</p>
                )
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Thumb Dock */}
      <div className="sticky bottom-0 z-10 -mx-3 border-t border-slateborder bg-obsidian/95 px-3 pb-2 pt-2.5 backdrop-blur">
        {shadowStage && (
          <div className="mb-2 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-center text-xs font-semibold text-emerald-300">
            {shadowStage === 'recording' && 'Recording your voice (3s max)...'}
            {shadowStage === 'replaying_native' && 'Playing Native Audio...'}
            {shadowStage === 'replaying_user' && 'Playing Your Voice...'}
          </div>
        )}

        {!revealed ? (
          <button
            type="button"
            onClick={onReveal}
            className="w-full rounded-2xl bg-sky-500 py-4 text-base font-extrabold text-slate-950 shadow-lg shadow-sky-500/20 transition active:scale-[0.98]"
          >
            Show Unified Matrix
          </button>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {([1, 2, 3, 4] as const).map((rating) => {
              const labels = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };
              const styles = {
                1: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
                2: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
                3: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
                4: 'border-sky-500/50 bg-sky-500/15 text-sky-300'
              };
              return (
                <button
                  key={rating}
                  type="button"
                  onClick={() => onRate(rating)}
                  className={`flex flex-col items-center rounded-xl border py-3 transition active:scale-95 ${styles[rating]}`}
                >
                  <span className="text-sm font-bold">{labels[rating]}</span>
                  <span className="font-mono text-[11px] opacity-80">
                    {intervals[rating]}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

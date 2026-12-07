import React, { useState } from 'react';
import { Download, Mic, Square, X } from 'lucide-react';
import type { ContextChip, LangCode, QuickCaptureRow } from '../types/schema';

interface QuickCaptureModalProps {
  open: boolean;
  captures: QuickCaptureRow[];
  onClose: () => void;
  onSaveCapture: (
    lang: LangCode,
    rawText: string,
    contextChip: ContextChip,
    note: string,
    voiceMemoDataUrl?: string | null
  ) => void;
  onExportWeeklyCaptures: () => void;
}

const CONTEXT_CHIPS: ContextChip[] = ['office', 'street', 'reading', 'conversation'];
const LANG_OPTIONS: Array<{ code: LangCode; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'tr', label: 'TR' },
  { code: 'ta', label: 'TA' },
  { code: 'ar', label: 'AR (UAE)' },
  { code: 'hi', label: 'HI' },
  { code: 'ml', label: 'ML' },
  { code: 'si', label: 'SI' },
  { code: 'fr', label: 'FR' },
  { code: 'es', label: 'ES' },
  { code: 'zh', label: 'ZH' }
];

export const QuickCaptureModal: React.FC<QuickCaptureModalProps> = ({
  open,
  captures,
  onClose,
  onSaveCapture,
  onExportWeeklyCaptures
}) => {
  const [lang, setLang] = useState<LangCode>('en');
  const [rawText, setRawText] = useState('');
  const [chip, setChip] = useState<ContextChip>('office');
  const [note, setNote] = useState('');
  const [recording, setRecording] = useState(false);
  const [voiceMemoDataUrl, setVoiceMemoDataUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  if (!open) return null;

  const handleRecordVoiceMemo = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Voice memo recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      setRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          setVoiceMemoDataUrl(typeof reader.result === 'string' ? reader.result : null);
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      window.setTimeout(() => {
        if (recorder.state === 'recording') recorder.stop();
      }, 3000);
    } catch {
      setRecording(false);
      setMicError('Microphone permission denied.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawText.trim()) return;
    onSaveCapture(lang, rawText.trim(), chip, note.trim(), voiceMemoDataUrl);
    setRawText('');
    setNote('');
    setVoiceMemoDataUrl(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl border-t border-slateborder bg-slatecard p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-white">60-Second Quick-Capture</h3>
            <p className="text-xs text-slate-400">
              Text + optional 3-second voice memo • Auto-queued to FSRS
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-obsidian p-1.5 text-slate-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLang(opt.code)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  lang === opt.code
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-slateborder bg-obsidian text-slate-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            required
            autoFocus
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Word or phrase you just heard/read..."
            className="w-full rounded-xl border border-slateborder bg-obsidian px-3.5 py-3 text-sm text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
          />

          <div className="flex gap-2">
            {CONTEXT_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChip(c)}
                className={`flex-1 rounded-lg border py-1.5 text-xs capitalize ${
                  chip === c
                    ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                    : 'border-slateborder bg-obsidian text-slate-400'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional 1-line meaning or context..."
            className="w-full rounded-xl border border-slateborder bg-obsidian px-3.5 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
          />

          {/* Milestone 2: 3-Second Voice Memo Capture */}
          <div className="rounded-xl border border-slateborder bg-obsidian p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">
                3s Voice Memo (Local Only)
              </span>
              <button
                type="button"
                disabled={recording}
                onClick={() => void handleRecordVoiceMemo()}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  recording
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {recording ? (
                  <>
                    <Square className="h-3 w-3" /> Recording (3s)...
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" /> Record 3s Clip
                  </>
                )}
              </button>
            </div>
            {micError && <p className="mt-1.5 text-[11px] text-rose-400">{micError}</p>}
            {voiceMemoDataUrl && (
              <audio controls src={voiceMemoDataUrl} className="mt-2 h-8 w-full" />
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={onExportWeeklyCaptures}
              className="flex items-center gap-1.5 rounded-xl border border-slateborder bg-obsidian px-3 py-2.5 text-xs font-medium text-slate-300"
            >
              <Download className="h-3.5 w-3.5" /> Export Weekly ({captures.length})
            </button>
            <button
              type="submit"
              className="rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-bold text-slate-950 active:scale-95"
            >
              Save &amp; Queue
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

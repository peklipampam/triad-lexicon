import React, { useRef, useState } from 'react';
import { CalendarClock, Download, Globe, Upload } from 'lucide-react';
import type { MergeReport, UserSettings } from '../types/schema';

interface SettingsBackupViewProps {
  settings: UserSettings;
  overdueCount: number;
  onUpdateSettings: (next: UserSettings) => void;
  onSpreadBacklog: (days: number) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => Promise<MergeReport>;
}

export const SettingsBackupView: React.FC<SettingsBackupViewProps> = ({
  settings,
  overdueCount,
  onUpdateSettings,
  onSpreadBacklog,
  onExportBackup,
  onImportBackup
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [workerUrlDraft, setWorkerUrlDraft] = useState(
    settings.online_fallback_worker_url ?? ''
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const report = await onImportBackup(text);
      setStatusMsg(
        `Merged: ${report.fsrs_updated} FSRS updated (${report.fsrs_skipped_older} older skipped), ${report.logs_added} logs added, ${report.captures_merged} captures merged.`
      );
    } catch (err) {
      setStatusMsg(
        `Import failed: ${err instanceof Error ? err.message : 'Unknown error'}`
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-3 pb-20 pt-3">
      <h2 className="text-base font-bold text-white">FSRS Guardrails &amp; Backup</h2>

      {/* FSRS Caps */}
      <div className="space-y-3 rounded-2xl border border-slateborder bg-slatecard p-4">
        <div className="flex items-center justify-between text-xs">
          <label className="text-slate-300">Daily New Concepts Cap</label>
          <input
            type="number"
            min={1}
            max={50}
            value={settings.daily_new_concepts_cap}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                daily_new_concepts_cap: Math.max(1, Number(e.target.value) || 5)
              })
            }
            className="w-16 rounded-lg border border-slateborder bg-obsidian px-2 py-1 text-right font-mono text-white"
          />
        </div>

        <div className="flex items-center justify-between text-xs">
          <label className="text-slate-300">Micro-Sprint Size (Cards)</label>
          <input
            type="number"
            min={3}
            max={30}
            value={settings.sprint_size}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                sprint_size: Math.max(3, Number(e.target.value) || 10)
              })
            }
            className="w-16 rounded-lg border border-slateborder bg-obsidian px-2 py-1 text-right font-mono text-white"
          />
        </div>

        <div className="flex items-center justify-between text-xs">
          <label className="text-slate-300">Recursive Drawer Depth Cap</label>
          <input
            type="number"
            min={1}
            max={6}
            value={settings.drawer_depth_cap}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                drawer_depth_cap: Math.max(1, Math.min(6, Number(e.target.value) || 4))
              })
            }
            className="w-16 rounded-lg border border-slateborder bg-obsidian px-2 py-1 text-right font-mono text-white"
          />
        </div>
      </div>

      {/* Milestone 2: Cloudflare Worker Online Dictionary Proxy */}
      <div className="space-y-2 rounded-2xl border border-slateborder bg-slatecard p-4">
        <div className="flex items-center gap-1.5 text-sm font-bold text-white">
          <Globe className="h-4 w-4 text-sky-400" /> Online Dictionary Fallback (200/day)
        </div>
        <p className="text-xs text-slate-400">
          Optional Cloudflare Worker proxy URL for words not found in offline packs.
        </p>
        <div className="flex gap-2">
          <input
            type="url"
            value={workerUrlDraft}
            onChange={(e) => setWorkerUrlDraft(e.target.value)}
            placeholder="https://triad-dict-proxy.your-account.workers.dev"
            className="flex-1 rounded-xl border border-slateborder bg-obsidian px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              onUpdateSettings({
                ...settings,
                online_fallback_worker_url: workerUrlDraft.trim() || undefined
              });
              setStatusMsg('Saved Cloudflare Worker proxy URL.');
            }}
            className="rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 active:scale-95"
          >
            Save
          </button>
        </div>
      </div>

      {/* 1-Tap Backlog Recovery */}
      <div className="space-y-2.5 rounded-2xl border border-slateborder bg-slatecard p-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-sm font-bold text-white">
            <CalendarClock className="h-4 w-4 text-amber-400" /> Backlog Recovery
          </span>
          <span className="font-mono text-xs text-amber-300">
            {overdueCount} overdue
          </span>
        </div>
        <p className="text-xs text-slate-400">
          Evenly spreads overdue review cards over the next{' '}
          {settings.backlog_spread_days} days without resetting stability or lapses.
        </p>
        <button
          type="button"
          disabled={overdueCount === 0}
          onClick={() => {
            onSpreadBacklog(settings.backlog_spread_days);
            setStatusMsg(
              `Spread ${overdueCount} overdue cards across ${settings.backlog_spread_days} days.`
            );
          }}
          className="w-full rounded-xl border border-amber-500/40 bg-amber-500/15 py-2.5 text-xs font-bold text-amber-300 disabled:opacity-40"
        >
          Spread Backlog Over {settings.backlog_spread_days} Days
        </button>
      </div>

      {/* BackupEnvelopeV1 Export / Import */}
      <div className="space-y-2.5 rounded-2xl border border-slateborder bg-slatecard p-4">
        <h3 className="text-sm font-bold text-white">
          Schema-Versioned Backup (v1 JSON)
        </h3>
        <p className="text-xs text-slate-400">
          Deterministic Last-Write-Wins merge on timestamps + append-only review log
          union. Excludes raw audio blobs.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-slate-950 active:scale-95"
          >
            <Download className="h-3.5 w-3.5" /> Export Backup
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-slateborder bg-obsidian py-2.5 text-xs font-bold text-slate-200 active:scale-95"
          >
            <Upload className="h-3.5 w-3.5" /> Import &amp; Merge
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
        {statusMsg && (
          <p className="rounded-lg bg-obsidian p-2.5 text-xs text-emerald-300">
            {statusMsg}
          </p>
        )}
      </div>
    </div>
  );
};

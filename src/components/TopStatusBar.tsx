import React from 'react';
import { Plus, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import type { PackBootstrapStatus } from '../engine/packLoader';

interface TopStatusBarProps {
  completedInSprint: number;
  sprintTotal: number;
  totalLoadedConcepts: number;
  packStatus: PackBootstrapStatus | null;
  silentMode: boolean;
  onToggleSilentMode: () => void;
  onOpenQuickCapture: () => void;
}

export const TopStatusBar: React.FC<TopStatusBarProps> = ({
  completedInSprint,
  sprintTotal,
  totalLoadedConcepts,
  packStatus,
  silentMode,
  onToggleSilentMode,
  onOpenQuickCapture
}) => {
  const isReady = Boolean(packStatus?.offlineReady);
  const loaded = totalLoadedConcepts || packStatus?.cachedConcepts || 0;
  const target = Math.max(loaded, packStatus?.totalConcepts ?? 0);
  const pct = Math.min(100, Math.round((completedInSprint / Math.max(1, sprintTotal)) * 100));

  return (
    <header className="sticky top-0 z-20 border-b border-slateborder bg-obsidian/95 backdrop-blur">
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="bg-gradient-to-r from-sky-300 via-white to-amber-300 bg-clip-text text-sm font-extrabold tracking-tight text-transparent">
            Triad Lexicon
          </span>
          <span className="rounded-md border border-slateborder bg-slatecard px-2 py-0.5 font-mono text-xs text-sky-400">
            {completedInSprint}/{sprintTotal}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSilentMode}
            title={
              silentMode
                ? 'Silent Mode ON — Audio-first cards & SFX muted'
                : 'Audio & SFX ON — All 4 recall modes active'
            }
            className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition active:scale-95 ${
              silentMode
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-slateborder bg-slatecard text-slate-300'
            }`}
          >
            {silentMode ? (
              <VolumeX className="h-3.5 w-3.5" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
            <span>{silentMode ? 'Silent' : 'Audio'}</span>
          </button>

          <div
            className={`flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-medium ${
              isReady
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
            title="Offline pack cache status"
          >
            {isReady ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            <span>{isReady ? `${loaded}/${target}` : 'Sync...'}</span>
          </div>

          <button
            type="button"
            onClick={onOpenQuickCapture}
            aria-label="Quick Capture"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-500 font-bold text-slate-950 shadow-lg shadow-sky-500/25 transition hover:bg-sky-400 active:scale-90"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Smooth Sprint Progress Hairline Bar */}
      <div className="h-0.5 w-full bg-slate-800/80">
        <div
          className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
    </header>
  );
};

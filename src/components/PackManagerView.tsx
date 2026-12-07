import React, { useState } from 'react';
import { CheckCircle2, CloudDownload, Database, HardDrive } from 'lucide-react';
import type { InstalledPackRow } from '../types/schema';
import { PACK_CATALOG, type PackCatalogEntry } from '../engine/packManager';

interface PackManagerViewProps {
  installedPacks: InstalledPackRow[];
  installingPackId: string | null;
  onInstallPack: (entry: PackCatalogEntry) => void;
}

export const PackManagerView: React.FC<PackManagerViewProps> = ({
  installedPacks,
  installingPackId,
  onInstallPack
}) => {
  const [selectedWave, setSelectedWave] = useState<'all' | 1 | 2 | 3>('all');
  const installedMap = new Map(installedPacks.map((p) => [p.pack_id, p]));

  const filtered =
    selectedWave === 'all'
      ? PACK_CATALOG
      : PACK_CATALOG.filter((p) => p.wave === selectedWave);

  return (
    <div className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
      <div className="rounded-2xl border border-slateborder bg-slatecard p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Offline Pack Manager</h2>
            <p className="text-xs text-slate-400">
              Install Wave 1–3 offline packs directly into your Android PWA cache.
            </p>
          </div>
          <HardDrive className="h-5 w-5 text-sky-400" />
        </div>

        <div className="mt-3 flex gap-1.5">
          {(['all', 1, 2, 3] as const).map((w) => (
            <button
              key={String(w)}
              type="button"
              onClick={() => setSelectedWave(w)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                selectedWave === w
                  ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                  : 'border-slateborder bg-obsidian text-slate-400'
              }`}
            >
              {w === 'all' ? 'All Waves' : `Wave ${w}`}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map((entry) => {
          const installed = installedMap.get(entry.pack_id);
          const isBusy = installingPackId === entry.pack_id;

          return (
            <div
              key={entry.pack_id}
              className="rounded-2xl border border-slateborder bg-slatecard p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                      WAVE {entry.wave}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {entry.estimatedSizeLabel}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-white">{entry.title}</h3>
                  <p className="mt-1 text-xs text-slate-300">{entry.description}</p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slateborder pt-3">
                <div className="flex items-center gap-1.5 text-xs">
                  {installed ? (
                    <span className="flex items-center gap-1 font-medium text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Installed (v{installed.content_version})
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-slate-400">
                      <Database className="h-3.5 w-3.5" />
                      Not installed
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onInstallPack(entry)}
                  className="flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-slate-950 active:scale-95 disabled:opacity-50"
                >
                  <CloudDownload className="h-3.5 w-3.5" />
                  {isBusy
                    ? 'Installing...'
                    : installed
                    ? 'Re-Sync Pack'
                    : 'Install Pack'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

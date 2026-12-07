import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, HardDrive, Layers, Settings, Shuffle } from 'lucide-react';
import { DEFAULT_USER_SETTINGS, WebStorageAdapter } from './db/WebStorageAdapter';
import { fetchOnlineDictionaryFallback, type OnlineLookupResult } from './engine/onlineFallback';
import type {
  ActiveReviewItem,
  AudioSpriteRef,
  BackupEnvelopeV1,
  ConceptNode,
  ContextChip,
  InstalledPackRow,
  LangCode,
  MergeReport,
  QuickCaptureRow,
  ReviewLogRow,
  TokenSpan,
  UserFsrsRow,
  UserSettings
} from './types/schema';
import {
  bootstrapDefaultPack,
  DEFAULT_PACK_BASE_URL,
  type PackBootstrapStatus
} from './engine/packLoader';
import {
  installCatalogPack,
  PACK_CATALOG,
  type PackCatalogEntry
} from './engine/packManager';
import {
  buildDueQueue,
  createInitialConceptCards,
  createInitialQuickCaptureFsrs,
  getBuryDate,
  getSiblingCardIdsToBury,
  gradeFsrsCard,
  previewIntervals,
  spreadBacklogOverDays
} from './engine/scheduler';
import { audioEngine } from './engine/audio';
import {
  popDrawerFrame,
  pushDrawerFrame,
  type DrawerFrame
} from './engine/drawer';
import { buildQuickCaptureCardId } from './utils/normalize';
import { TopStatusBar } from './components/TopStatusBar';
import { TriadCard } from './components/TriadCard';
import { DefinitionDrawer } from './components/DefinitionDrawer';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsBackupView } from './components/SettingsBackupView';
import { PackManagerView } from './components/PackManagerView';
import { ConfusionDrillView } from './components/ConfusionDrillView';

const APP_VERSION = '3.0.0-pwa';
type TabId = 'sprint' | 'drills' | 'packs' | 'analytics' | 'settings';

function getPackBaseUrlForWave(wave: 1 | 2 | 3): string {
  const match = PACK_CATALOG.find((p) => p.wave === wave);
  return match?.localBaseUrl ?? DEFAULT_PACK_BASE_URL;
}

export const App: React.FC = () => {
  const repo = useMemo(() => new WebStorageAdapter(), []);
  const bootstrappedRef = useRef(false);

  const [tab, setTab] = useState<TabId>('sprint');
  const [silentMode, setSilentMode] = useState(false);
  const [packStatus, setPackStatus] = useState<PackBootstrapStatus | null>(null);
  const [installedPacks, setInstalledPacks] = useState<InstalledPackRow[]>([]);
  const [installingPackId, setInstallingPackId] = useState<string | null>(null);

  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);
  const [concepts, setConcepts] = useState<ConceptNode[]>([]);
  const [fsrsCards, setFsrsCards] = useState<UserFsrsRow[]>([]);
  const [captures, setCaptures] = useState<QuickCaptureRow[]>([]);
  const [reviewLogs, setReviewLogs] = useState<ReviewLogRow[]>([]);
  const [overrideMap, setOverrideMap] = useState<Map<string, string>>(new Map());

  const [revealed, setRevealed] = useState(false);
  const [completedInSprint, setCompletedInSprint] = useState(0);
  const [cardStartedAt, setCardStartedAt] = useState<number>(Date.now());
  const [cardShadowReplays, setCardShadowReplays] = useState(0);
  const [cardMaxTapDepth, setCardMaxTapDepth] = useState(0);
  const [cardTappedLemmas, setCardTappedLemmas] = useState<string[]>([]);
  const [brokenTapCount, setBrokenTapCount] = useState(0);

  const [drawerStack, setDrawerStack] = useState<DrawerFrame[]>([]);
  const [onlineResult, setOnlineResult] = useState<OnlineLookupResult | null>(null);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [drawerCappedWarn, setDrawerCappedWarn] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [shadowStage, setShadowStage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  const refreshState = useCallback(async () => {
    const [
      allConcepts,
      allCards,
      allCaptures,
      allLogs,
      allOverrides,
      userSettings,
      packs
    ] = await Promise.all([
      repo.getAllConcepts(),
      repo.getAllFsrsCards(),
      repo.getQuickCaptures(),
      repo.getReviewLogs(),
      repo.getUserOverrides(),
      repo.getSettings(),
      repo.getInstalledPacks()
    ]);

    setConcepts(allConcepts);
    setFsrsCards(allCards);
    setCaptures(allCaptures);
    setReviewLogs(allLogs);
    setSettings(userSettings);
    setInstalledPacks(packs);

    const map = new Map<string, string>();
    for (const ov of allOverrides) {
      if (ov.field_key === 'custom_note') {
        map.set(ov.concept_id, ov.override_value);
      }
    }
    setOverrideMap(map);
  }, [repo]);

  useEffect(() => {
    if (bootstrappedRef.current) return;
    bootstrappedRef.current = true;
    let active = true;
    void (async () => {
      try {
        const status = await bootstrapDefaultPack(repo, DEFAULT_PACK_BASE_URL);
        // Ensure all 4 recall modes exist for installed concepts
        const [allConcepts, allCards] = await Promise.all([
          repo.getAllConcepts(),
          repo.getAllFsrsCards()
        ]);
        const existingIds = new Set(allCards.map((c) => c.card_id));
        const missingM2Cards: UserFsrsRow[] = [];
        for (const concept of allConcepts) {
          for (const card of createInitialConceptCards(concept, new Date(), true)) {
            if (!existingIds.has(card.card_id)) {
              missingM2Cards.push(card);
            }
          }
        }
        if (missingM2Cards.length > 0) {
          await repo.bulkUpsertFsrsCards(missingM2Cards);
        }

        if (active) {
          setPackStatus(status);
          await refreshState();
        }
      } catch (err) {
        if (active) {
          showToast(
            `Pack load failed: ${err instanceof Error ? err.message : 'Unknown'}`
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [repo, refreshState, showToast]);

  const conceptMap = useMemo(() => {
    const m = new Map<string, ConceptNode>();
    for (const c of concepts) m.set(c.concept_id, c);
    return m;
  }, [concepts]);

  const captureMap = useMemo(() => {
    const m = new Map<string, QuickCaptureRow>();
    for (const q of captures) m.set(q.qcard_id, q);
    return m;
  }, [captures]);

  const dueQueue: ActiveReviewItem[] = useMemo(() => {
    const raw = buildDueQueue(fsrsCards, {
      dailyNewConceptsCap: settings.daily_new_concepts_cap,
      sprintSize: settings.sprint_size,
      silentMode
    });
    return raw.map(({ card, retrievability }) => ({
      fsrs: card,
      concept: card.concept_id ? conceptMap.get(card.concept_id) : undefined,
      quickCapture:
        card.card_tier === 'quick_capture'
          ? captureMap.get(card.card_id)
          : undefined,
      customNote: card.concept_id ? overrideMap.get(card.concept_id) : undefined,
      retrievability
    }));
  }, [fsrsCards, settings, silentMode, conceptMap, captureMap, overrideMap]);

  const currentItem = dueQueue[0] ?? null;

  const intervals = useMemo(() => {
    if (!currentItem) {
      return { 1: '1m', 2: '10m', 3: '1d', 4: '4d' };
    }
    return previewIntervals(currentItem.fsrs, settings.target_retention_primary);
  }, [currentItem, settings.target_retention_primary]);

  const overdueCount = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return fsrsCards.filter(
      (c) =>
        c.state !== 0 && new Date(c.due_iso).getTime() < startOfToday.getTime()
    ).length;
  }, [fsrsCards]);

  const handlePlayAudio = useCallback(
    async (ref: AudioSpriteRef, rate: 1.0 | 0.75, baseUrl = DEFAULT_PACK_BASE_URL) => {
      try {
        await audioEngine.playSprite(baseUrl, ref, rate);
      } catch {
        showToast('Audio sprite playback unavailable on this device.');
      }
    },
    [showToast]
  );

  const handleShadowRecord = useCallback(
    async (ref: AudioSpriteRef, baseUrl = DEFAULT_PACK_BASE_URL) => {
      try {
        setCardShadowReplays((n) => n + 1);
        await audioEngine.shadowRecordAndCompare(
          baseUrl,
          ref,
          3000,
          (stage) => setShadowStage(stage === 'done' ? null : stage)
        );
      } catch (err) {
        setShadowStage(null);
        showToast(
          err instanceof Error ? err.message : 'Microphone unavailable.'
        );
      }
    },
    [showToast]
  );

  const openLemmaInDrawer = useCallback(
    async (lemmaId: string, senseId: string | undefined) => {
      const lookup = await repo.getLemmaWithSenses(lemmaId, senseId);
      if (!lookup) {
        setBrokenTapCount((n) => n + 1);
        showToast(`Lemma not found in offline pack: ${lemmaId}`);
        return;
      }
      setCardTappedLemmas((prev) => [...prev, lemmaId]);
      setDrawerStack((prev) => {
        const res = pushDrawerFrame(
          prev,
          {
            kind: 'lemma',
            title: lookup.lemma.headword_raw,
            lang: lookup.lemma.lang,
            lemmaResult: lookup
          },
          settings.drawer_depth_cap
        );
        setDrawerCappedWarn(res.capped);
        setCardMaxTapDepth((d) => Math.max(d, res.stack.length));
        return res.stack;
      });
    },
    [repo, settings.drawer_depth_cap, showToast]
  );

  const handleOnlineFallback = useCallback(
    async (word: string, lang: LangCode) => {
      if (!settings.online_fallback_worker_url) {
        showToast('Configure your Cloudflare Worker URL in Backup/Settings first.');
        return;
      }
      setOnlineLoading(true);
      try {
        const res = await fetchOnlineDictionaryFallback(
          settings.online_fallback_worker_url,
          word,
          lang
        );
        setOnlineResult(res);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Online lookup failed.');
      } finally {
        setOnlineLoading(false);
      }
    },
    [settings.online_fallback_worker_url, showToast]
  );

  const handleTapToken = useCallback(
    async (token: TokenSpan) => {
      if (token.phrase_id) {
        const phrase = await repo.getPhrase(token.phrase_id);
        if (phrase) {
          setDrawerStack((prev) => {
            const res = pushDrawerFrame(
              prev,
              {
                kind: 'phrase',
                title: phrase.phrase_text,
                lang: phrase.lang,
                phrase,
                literalFallback: token.lemma_id
                  ? {
                      lemma_id: token.lemma_id,
                      sense_id: token.sense_id,
                      display: token.display
                    }
                  : undefined
              },
              settings.drawer_depth_cap
            );
            setDrawerCappedWarn(res.capped);
            setCardMaxTapDepth((d) => Math.max(d, res.stack.length));
            return res.stack;
          });
          return;
        }
      }
      if (token.lemma_id) {
        await openLemmaInDrawer(token.lemma_id, token.sense_id);
      }
    },
    [repo, openLemmaInDrawer, settings.drawer_depth_cap]
  );

  const handleRate = useCallback(
    async (rating: 1 | 2 | 3 | 4) => {
      if (!currentItem) return;
      const now = new Date();
      const updated = gradeFsrsCard(
        currentItem.fsrs,
        rating,
        settings.target_retention_primary,
        now
      );
      const siblings = getSiblingCardIdsToBury(currentItem.fsrs, fsrsCards);
      const log: ReviewLogRow = {
        log_id: crypto.randomUUID(),
        card_id: currentItem.fsrs.card_id,
        rating,
        response_ms: Math.max(300, Date.now() - cardStartedAt),
        shadow_replays: cardShadowReplays,
        tap_recursion_depth: cardMaxTapDepth,
        tapped_lemma_ids: cardTappedLemmas,
        reviewed_at_iso: now.toISOString()
      };

      await repo.saveReviewTransaction(updated, log, siblings, getBuryDate(now));

      setRevealed(false);
      setCompletedInSprint((n) => n + 1);
      setCardStartedAt(Date.now());
      setCardShadowReplays(0);
      setCardMaxTapDepth(0);
      setCardTappedLemmas([]);
      setDrawerStack([]);
      await refreshState();
    },
    [
      currentItem,
      settings.target_retention_primary,
      fsrsCards,
      cardStartedAt,
      cardShadowReplays,
      cardMaxTapDepth,
      cardTappedLemmas,
      repo,
      refreshState
    ]
  );

  const handleInstallCatalogPack = useCallback(
    async (entry: PackCatalogEntry) => {
      setInstallingPackId(entry.pack_id);
      try {
        const res = await installCatalogPack(repo, entry, true);
        await refreshState();
        showToast(
          `Installed ${entry.pack_id} (${res.manifest.concept_count} concepts, +${res.newCardsCreated} cards)`
        );
      } catch (err) {
        showToast(
          `Install failed: ${err instanceof Error ? err.message : 'Unknown error'}`
        );
      } finally {
        setInstallingPackId(null);
      }
    },
    [repo, refreshState, showToast]
  );

  const handleSaveQuickCapture = useCallback(
    async (
      lang: LangCode,
      rawText: string,
      contextChip: ContextChip,
      note: string,
      voiceMemoDataUrl?: string | null
    ) => {
      const now = new Date();
      const nowIso = now.toISOString();
      const qcardId = buildQuickCaptureCardId(crypto.randomUUID());
      const captureRow: QuickCaptureRow = {
        qcard_id: qcardId,
        lang,
        raw_text: rawText,
        context_chip: contextChip,
        user_note: note || null,
        voice_memo_path: voiceMemoDataUrl ?? null,
        needs_triad_enrichment: 1,
        exported_at_iso: null,
        created_at_iso: nowIso,
        updated_at_iso: nowIso
      };
      const initialFsrs = createInitialQuickCaptureFsrs(qcardId, lang, now);
      await repo.upsertQuickCapture(captureRow, initialFsrs);
      await refreshState();
      showToast(`Queued "${rawText}" into FSRS`);
    },
    [repo, refreshState, showToast]
  );

  const handleExportWeeklyCaptures = useCallback(async () => {
    const payload = {
      exported_at_iso: new Date().toISOString(),
      captures: captures.filter((c) => c.needs_triad_enrichment === 1)
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `triad_quick_captures_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    await repo.markQuickCapturesExported(
      captures.map((c) => c.qcard_id),
      new Date().toISOString()
    );
    await refreshState();
    showToast('Exported weekly Quick-Capture JSON');
  }, [captures, repo, refreshState, showToast]);

  const handleSaveCustomNote = useCallback(
    async (conceptId: string, note: string) => {
      await repo.saveUserOverride({
        override_id: `${conceptId}::custom_note`,
        concept_id: conceptId,
        field_key: 'custom_note',
        override_value: note,
        updated_at_iso: new Date().toISOString()
      });
      await refreshState();
      showToast('Personal note override saved');
    },
    [repo, refreshState, showToast]
  );

  const handleSpreadBacklog = useCallback(
    async (days: number) => {
      const updated = spreadBacklogOverDays(fsrsCards, days);
      if (updated.length > 0) {
        await repo.bulkUpsertFsrsCards(updated);
        await refreshState();
      }
    },
    [fsrsCards, repo, refreshState]
  );

  const handleExportBackup = useCallback(async () => {
    const env = await repo.exportBackupV1(APP_VERSION);
    const blob = new Blob([JSON.stringify(env, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `triad_lexicon_backup_v1_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup v1 JSON downloaded');
  }, [repo, showToast]);

  const handleImportBackup = useCallback(
    async (jsonText: string): Promise<MergeReport> => {
      const parsed: BackupEnvelopeV1 = JSON.parse(jsonText);
      const report = await repo.importBackupV1(parsed);
      await refreshState();
      return report;
    },
    [repo, refreshState]
  );

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col bg-obsidian text-slate-100">
      <TopStatusBar
        completedInSprint={completedInSprint}
        sprintTotal={settings.sprint_size}
        packStatus={packStatus}
        silentMode={silentMode}
        onToggleSilentMode={() => {
          setSilentMode((s) => {
            const next = !s;
            showToast(
              next
                ? 'Silent Mode ON — Mode 4 audio cards deferred'
                : 'Silent Mode OFF — All 4 modes active'
            );
            return next;
          });
        }}
        onOpenQuickCapture={() => setQuickCaptureOpen(true)}
      />

      {toast && (
        <div className="fixed left-1/2 top-14 z-50 -translate-x-1/2 rounded-full border border-sky-500/40 bg-slatecard px-4 py-1.5 text-xs font-medium text-sky-200 shadow-xl">
          {toast}
        </div>
      )}

      {tab === 'sprint' && (
        <>
          {currentItem ? (
            <TriadCard
              key={currentItem.fsrs.card_id}
              item={currentItem}
              revealed={revealed}
              intervals={intervals}
              packBaseUrl={
                currentItem.concept
                  ? getPackBaseUrlForWave(currentItem.concept.wave)
                  : DEFAULT_PACK_BASE_URL
              }
              shadowStage={shadowStage}
              onReveal={() => setRevealed(true)}
              onRate={handleRate}
              onPlayAudio={handlePlayAudio}
              onShadowRecord={handleShadowRecord}
              onTapToken={handleTapToken}
              onSaveCustomNote={handleSaveCustomNote}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6">
                <h2 className="text-xl font-bold text-emerald-300">
                  Sprint Complete
                </h2>
                <p className="mt-2 text-xs text-slate-300">
                  All due cards and today&apos;s new-concept cap (
                  {settings.daily_new_concepts_cap}/day) are cleared.
                  {silentMode && ' Audio-First cards are deferred in Silent Mode.'}
                </p>
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'drills' && (
        <ConfusionDrillView concepts={concepts} fsrsCards={fsrsCards} />
      )}

      {tab === 'packs' && (
        <PackManagerView
          installedPacks={installedPacks}
          installingPackId={installingPackId}
          onInstallPack={(entry) => void handleInstallCatalogPack(entry)}
        />
      )}

      {tab === 'analytics' && (
        <AnalyticsView
          concepts={concepts}
          fsrsCards={fsrsCards}
          reviewLogs={reviewLogs}
          brokenTapCount={brokenTapCount}
        />
      )}

      {tab === 'settings' && (
        <SettingsBackupView
          settings={settings}
          overdueCount={overdueCount}
          onUpdateSettings={async (next) => {
            await repo.saveSettings(next);
            await refreshState();
          }}
          onSpreadBacklog={handleSpreadBacklog}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
        />
      )}

      {/* Bottom 5-Tab Navigation Bar */}
      <nav className="sticky bottom-0 z-20 grid grid-cols-5 border-t border-slateborder bg-slatecard/95 py-2 text-[10px] backdrop-blur">
        <button
          type="button"
          onClick={() => setTab('sprint')}
          className={`flex flex-col items-center gap-0.5 ${
            tab === 'sprint' ? 'font-bold text-sky-400' : 'text-slate-400'
          }`}
        >
          <Layers className="h-4 w-4" />
          Sprint ({dueQueue.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('drills')}
          className={`flex flex-col items-center gap-0.5 ${
            tab === 'drills' ? 'font-bold text-sky-400' : 'text-slate-400'
          }`}
        >
          <Shuffle className="h-4 w-4" />
          Drills
        </button>
        <button
          type="button"
          onClick={() => setTab('packs')}
          className={`flex flex-col items-center gap-0.5 ${
            tab === 'packs' ? 'font-bold text-sky-400' : 'text-slate-400'
          }`}
        >
          <HardDrive className="h-4 w-4" />
          Packs ({installedPacks.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('analytics')}
          className={`flex flex-col items-center gap-0.5 ${
            tab === 'analytics' ? 'font-bold text-sky-400' : 'text-slate-400'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          Telemetry
        </button>
        <button
          type="button"
          onClick={() => setTab('settings')}
          className={`flex flex-col items-center gap-0.5 ${
            tab === 'settings' ? 'font-bold text-sky-400' : 'text-slate-400'
          }`}
        >
          <Settings className="h-4 w-4" />
          Backup
        </button>
      </nav>

      <DefinitionDrawer
        stack={drawerStack}
        depthCap={settings.drawer_depth_cap}
        cappedWarning={drawerCappedWarn}
        onlineResult={onlineResult}
        onlineLoading={onlineLoading}
        hasOnlineProxy={Boolean(settings.online_fallback_worker_url)}
        onOnlineFallback={(word, lang) => void handleOnlineFallback(word, lang)}
        onBackStep={() => {
          setDrawerCappedWarn(false);
          setDrawerStack((prev) => popDrawerFrame(prev));
        }}
        onCloseAll={() => {
          setDrawerCappedWarn(false);
          setDrawerStack([]);
        }}
        onTapToken={handleTapToken}
        onInspectLiteral={(lemmaId, senseId) => {
          void openLemmaInDrawer(lemmaId, senseId);
        }}
        onPlayAudio={(ref, rate) => {
          const top = drawerStack[drawerStack.length - 1];
          const pid =
            top?.kind === 'phrase'
              ? top.phrase?.pack_id
              : top?.lemmaResult?.lemma.pack_id;
          const baseUrl = pid && pid !== 'online_cache' ? `/packs/${pid}` : DEFAULT_PACK_BASE_URL;
          void handlePlayAudio(ref, rate, baseUrl);
        }}
        onShadowRecord={(ref) => {
          const top = drawerStack[drawerStack.length - 1];
          const pid =
            top?.kind === 'phrase'
              ? top.phrase?.pack_id
              : top?.lemmaResult?.lemma.pack_id;
          const baseUrl = pid && pid !== 'online_cache' ? `/packs/${pid}` : DEFAULT_PACK_BASE_URL;
          void handleShadowRecord(ref, baseUrl);
        }}
        onAddToFsrsQueue={(word, lang, note) => {
          void handleSaveQuickCapture(lang, word, 'reading', note);
        }}
      />

      <QuickCaptureModal
        open={quickCaptureOpen}
        captures={captures}
        onClose={() => setQuickCaptureOpen(false)}
        onSaveCapture={(lang, text, chip, note, voiceMemo) => {
          void handleSaveQuickCapture(lang, text, chip, note, voiceMemo);
        }}
        onExportWeeklyCaptures={() => {
          void handleExportWeeklyCaptures();
        }}
      />
    </div>
  );
};

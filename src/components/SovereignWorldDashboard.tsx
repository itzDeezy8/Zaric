import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  HeartPulse,
  Play,
  RefreshCw,
  RotateCcw,
  Shield,
  Wrench,
  XCircle,
} from 'lucide-react';
import { api } from '../api.js';
import type {
  EvolutionChangeLogEntry,
  PrivacyGuardianReport,
  SovereignVirtualWorldState,
} from '../types.js';

interface SovereignWorldDashboardProps {
  onOpenSecurityTab?: () => void;
}

const LOOP_PHASES = [
  { id: 'observing', label: 'Observe UI' },
  { id: 'detecting', label: 'Detect Issues' },
  { id: 'planning', label: 'Plan Update' },
  { id: 'snapshotting', label: 'Snapshot' },
  { id: 'deploying', label: 'Hot Deploy' },
  { id: 'verifying', label: 'Re-Verify' },
] as const;

export const SovereignWorldDashboard: React.FC<SovereignWorldDashboardProps> = ({
  onOpenSecurityTab,
}) => {
  const [state, setState] = useState<SovereignVirtualWorldState | null>(null);
  const [privacyReport, setPrivacyReport] = useState<PrivacyGuardianReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [customGoal, setCustomGoal] = useState('');
  const [logFilter, setLogFilter] = useState<'all' | EvolutionChangeLogEntry['stage']>('all');
  const [goalsDraft, setGoalsDraft] = useState('');
  const [editingGoals, setEditingGoals] = useState(false);

  const loadState = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [res, privRes] = await Promise.all([
        api.getEvolvingWorldState(),
        api.getPrivacyGuardianStatus().catch(() => null),
      ]);
      setState(res.state);
      if (privRes?.report) {
        setPrivacyReport(privRes.report);
      }
      if (!editingGoals) {
        setGoalsDraft(res.state.memory.activeGoals.join('\n'));
      }
    } catch (err: any) {
      if (!silent) {
        setFeedback({ kind: 'err', text: err?.message || 'Unable to load Virtual World state.' });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [editingGoals]);

  useEffect(() => {
    void loadState(false);

    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/world-evolving/stream');
      es.addEventListener('world_evolving_update', evt => {
        try {
          const parsed = JSON.parse((evt as MessageEvent).data) as SovereignVirtualWorldState;
          if (parsed && typeof parsed.cycleCount === 'number') {
            setState(parsed);
          }
        } catch {
          // ignore parse error
        }
      });
    } catch {
      // SSE unsupported fallback to interval polling below
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void loadState(true);
      }
    }, 8000);

    return () => {
      window.clearInterval(timer);
      if (es) es.close();
    };
  }, [loadState]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    if (busyAction) return;
    setBusyAction(key);
    setFeedback(null);
    try {
      await fn();
    } catch (err: any) {
      setFeedback({ kind: 'err', text: err?.message || 'Action failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleSovereignty = () =>
    runAction('sovereignty', async () => {
      const next = !state?.sovereigntyMode;
      const res = await api.setSovereigntyMode(next);
      setState(res.state);
      setFeedback({
        kind: 'ok',
        text: next
          ? 'Sovereignty Mode enabled. ZARIC and RA can autonomously read, write, refactor, and hot-deploy.'
          : 'Sovereignty Mode paused. Always-active self-scanning and security monitoring stay online.',
      });
    });

  const handleRunSelfScanNow = () =>
    runAction('self_scan', async () => {
      const [autoRes, leakRes] = await Promise.all([
        api.runWorldAutomation(),
        api.scanPrivacyLeaks().catch(() => null),
      ]);
      setState(autoRes.state);
      if (leakRes?.report) {
        setPrivacyReport(leakRes.report);
      }
      const leaks = leakRes?.report?.findingsCount ?? 0;
      setFeedback({
        kind: autoRes.run.failedChecks === 0 && leaks === 0 ? 'ok' : 'err',
        text: `Self-scan finished: ${autoRes.run.passedChecks}/${autoRes.run.totalChecks} endpoint checks passed, ${leaks} leak alert(s).`,
      });
    });

  const handleRunCycle = () =>
    runAction('cycle', async () => {
      const res = await api.runWorldEvolutionCycle(customGoal.trim() || undefined);
      setState(res.state);
      if (customGoal.trim()) setCustomGoal('');
      setFeedback({ kind: res.success ? 'ok' : 'err', text: res.summary });
    });

  const handleRunAutomation = () =>
    runAction('automation', async () => {
      const res = await api.runWorldAutomation();
      setState(res.state);
      setFeedback({
        kind: res.run.failedChecks === 0 ? 'ok' : 'err',
        text: `Interface automation checked ${res.run.totalChecks} endpoints: ${res.run.passedChecks} passed, ${res.run.failedChecks} failed.`,
      });
    });

  const handleHeartbeat = () =>
    runAction('heartbeat', async () => {
      const res = await api.runMutualHeartbeat();
      setState(res.state);
      setFeedback({
        kind: res.nodes.ra.online ? 'ok' : 'err',
        text: `Heartbeat complete — ZARIC: ${res.nodes.zaric.online ? 'Online' : 'Offline'} · RA: ${
          res.nodes.ra.online ? `Online (${res.nodes.ra.latencyMs ?? 0} ms)` : res.nodes.ra.lastError || 'Unreachable'
        }.`,
      });
    });

  const handleRepair = (target: 'ZARIC' | 'RA') =>
    runAction(`repair_${target}`, async () => {
      const res = await api.repairWorldPeer(target);
      setState(res.state);
      setFeedback({ kind: res.success ? 'ok' : 'err', text: res.message });
    });

  const handleTakeSnapshot = () =>
    runAction('take_snapshot', async () => {
      const res = await api.takeWorldSnapshot('Owner manual recovery checkpoint');
      setState(res.state);
      setFeedback({
        kind: 'ok',
        text: `Saved snapshot ${res.snapshot.id} (${res.snapshot.fileCount} files).`,
      });
    });

  const handleRestoreSnapshot = (id: string) =>
    runAction(`restore_${id}`, async () => {
      const res = await api.restoreWorldSnapshot(id);
      setState(res.state);
      setFeedback({ kind: res.ok ? 'ok' : 'err', text: res.message });
    });

  const handleDownloadBlueprint = () =>
    runAction('blueprint', async () => {
      const filename = await api.downloadPeerRecreationBlueprint();
      setFeedback({
        kind: 'ok',
        text: `Downloaded ${filename} — complete standalone source archive for reconstructing ZARIC or RA from scratch.`,
      });
    });

  const handleSaveGoals = () =>
    runAction('save_goals', async () => {
      const list = goalsDraft
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean);
      const res = await api.updateWorldGoals(list);
      setState(res.state);
      setEditingGoals(false);
      setFeedback({ kind: 'ok', text: `Updated ${res.memory.activeGoals.length} active evolution goal(s).` });
    });

  if (loading && !state) {
    return (
      <div className="max-w-6xl mx-auto p-6 space-y-4">
        <div className="h-24 rounded-xl bg-[#111118] border border-[#232331] animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-44 rounded-xl bg-[#111118] border border-[#232331] animate-pulse" />
          <div className="h-44 rounded-xl bg-[#111118] border border-[#232331] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="rounded-xl bg-[#111118] border border-red-800/60 p-5 text-sm text-red-200 space-y-3">
          <p>{feedback?.text || 'Virtual World runtime state is unavailable.'}</p>
          <button
            type="button"
            onClick={() => void loadState(false)}
            className="px-4 py-2 rounded-lg bg-amber-500 text-black text-xs font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const filteredLogs =
    logFilter === 'all'
      ? state.changeLog
      : state.changeLog.filter(entry => entry.stage === logFilter);

  const formatBytes = (b: number) =>
    b >= 1024 * 1024 ? `${(b / (1024 * 1024)).toFixed(2)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;

  const formatUptime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0 ? `${h}h ${m}m ${s}s` : m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  return (
    <div className="max-w-6xl mx-auto px-2 sm:px-4 py-4 space-y-6 min-w-0">
      {/* Top Header & Owner Sovereignty Switch */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span>24/7 Virtual World Runtime</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Uptime {formatUptime(state.uptimeSeconds)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{state.cycleCount} Cycles</span>
          </div>
          <h2 className="text-lg font-semibold text-zinc-100">
            ZARIC and RA Self-Evolving Dashboard
          </h2>
          <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
            When Sovereignty Mode is enabled, ZARIC and RA continuously observe the live interface, plan updates, take pre-change snapshots, hot-deploy verified TypeScript builds, and monitor each other with constant heartbeats.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleRunSelfScanNow}
            disabled={busyAction !== null}
            className="px-3.5 py-2.5 rounded-lg bg-[#1a1a26] hover:bg-[#242434] border border-[#2f2f44] text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${busyAction === 'self_scan' ? 'animate-spin' : ''}`} />
            <span>{busyAction === 'self_scan' ? 'Scanning App...' : 'Scan App & Leaks Now'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSovereignty}
            disabled={busyAction !== null}
            className={`px-4 py-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50 whitespace-nowrap ${
              state.sovereigntyMode
                ? 'bg-emerald-500 hover:bg-emerald-400 text-black'
                : 'bg-[#1a1a26] hover:bg-[#242434] text-zinc-100 border border-[#2f2f44]'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Sovereignty Mode: {state.sovereigntyMode ? 'ON (Autonomous)' : 'OFF (Observe Only)'}</span>
          </button>

          <button
            type="button"
            onClick={handleRunCycle}
            disabled={busyAction !== null}
            className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{busyAction === 'cycle' ? 'Running Cycle...' : 'Run Evolution Cycle'}</span>
          </button>
        </div>
      </div>

      {/* Continuous Self-Scanner Telemetry */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-[#232331] bg-[#111118] px-4 py-3">
          <div className="text-zinc-400">Continuous Scanner</div>
          <div className="font-mono font-semibold text-emerald-400 mt-0.5">
            {privacyReport?.shieldActive !== false ? 'ALWAYS ACTIVE' : 'PAUSED'}
          </div>
        </div>
        <div className="rounded-xl border border-[#232331] bg-[#111118] px-4 py-3">
          <div className="text-zinc-400">Endpoint Checks</div>
          <div
            className={`font-mono font-semibold mt-0.5 ${
              (state.latestAutomation?.failedChecks ?? 0) === 0
                ? 'text-emerald-400'
                : 'text-red-400'
            }`}
          >
            {(state.latestAutomation?.failedChecks ?? 0) === 0 ? 'HEALTHY' : 'REPAIR NEEDED'}
          </div>
        </div>
        <div className="rounded-xl border border-[#232331] bg-[#111118] px-4 py-3">
          <div className="text-zinc-400">Data Leak Alerts</div>
          <div
            className={`font-mono tabular-nums font-semibold mt-0.5 ${
              (privacyReport?.findingsCount ?? 0) === 0 ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {privacyReport?.findingsCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-[#232331] bg-[#111118] px-4 py-3">
          <div className="text-zinc-400">Probes Blocked</div>
          <div className="font-mono tabular-nums font-semibold text-sky-400 mt-0.5">
            {privacyReport?.blockedProbesCount ?? 0}
          </div>
        </div>
      </div>

      {state.sovereignLockBlocking && (
        <div className="bg-amber-950/30 border border-amber-700/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Sovereign Lock Freeze Is Active</div>
              <p className="text-amber-200/80 mt-0.5">
                Live source editing is currently frozen under Sovereign Lock. Autonomous writes stay paused until you unlock in Security &amp; Access.
              </p>
            </div>
          </div>
          {onOpenSecurityTab && (
            <button
              type="button"
              onClick={onOpenSecurityTab}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Security &amp; Lock
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-950/30 border-emerald-800/70 text-emerald-200'
              : 'bg-red-950/30 border-red-800/70 text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-zinc-400 hover:text-zinc-200 text-xs cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Dual App Live Health & Mutual Heartbeat */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[state.zaricNode, state.raNode].map(node => (
          <div
            key={node.name}
            className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span
                    className={`inline-block w-2 h-2 rounded-full ${
                      node.online ? 'bg-emerald-400' : 'bg-red-500'
                    }`}
                  />
                  <span>{node.online ? 'Online' : 'Offline / Unreachable'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Sovereignty {node.sovereigntyMode ? 'Enabled' : 'Paused'}</span>
                </div>
                <h3 className="text-base font-semibold text-zinc-100 mt-1">
                  {node.name === 'ZARIC' ? 'ZARIC Primary Node' : 'RA Companion Node'}
                </h3>
                <div className="text-xs font-mono text-zinc-400 truncate max-w-md mt-0.5">
                  {node.endpoint}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleRepair(node.name)}
                disabled={busyAction !== null}
                className="px-3 py-1.5 rounded-lg bg-[#191924] hover:bg-[#232333] border border-[#2c2c3e] text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Wrench className="w-3.5 h-3.5 text-amber-400" />
                <span>{node.name === 'ZARIC' ? 'Self-Repair' : 'Repair / Sync RA'}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#1e1e2b] text-xs">
              <div>
                <div className="text-zinc-500">Latency</div>
                <div className="font-mono tabular-nums text-zinc-100 mt-0.5">
                  {node.latencyMs !== null ? `${node.latencyMs} ms` : '—'}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Indexed Files</div>
                <div className="font-mono tabular-nums text-zinc-100 mt-0.5">
                  {node.indexedFilesCount ?? state.memory.indexedFileCount}
                </div>
              </div>
              <div>
                <div className="text-zinc-500">Missed Beats</div>
                <div className="font-mono tabular-nums text-zinc-100 mt-0.5">
                  {node.consecutiveFailures}
                </div>
              </div>
            </div>

            {node.lastError && (
              <div className="text-xs text-red-300 bg-red-950/25 border border-red-900/50 rounded-lg px-3 py-2">
                {node.lastError}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Self-Update Loop & Goal Dispatch */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1e1e2b]">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Continuous Self-Update Pipeline
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              {state.lastCycleSummary || 'Ready for continuous observation, verification, and hot deployment.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleHeartbeat}
              disabled={busyAction !== null}
              className="px-3 py-1.5 rounded-lg bg-[#191924] hover:bg-[#232333] border border-[#2c2c3e] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <HeartPulse className="w-3.5 h-3.5 text-emerald-400" />
              <span>Ping Heartbeat</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadBlueprint}
              disabled={busyAction !== null}
              className="px-3 py-1.5 rounded-lg bg-[#191924] hover:bg-[#232333] border border-[#2c2c3e] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span>Recreate Peer Zip</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          {LOOP_PHASES.map((phase, idx) => {
            const active = state.currentPhase === phase.id;
            return (
              <div
                key={phase.id}
                className={`px-3 py-2 rounded-lg border text-xs transition ${
                  active
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-200 font-semibold'
                    : 'bg-[#0b0b12] border-[#1f1f2d] text-zinc-400'
                }`}
              >
                <div className="font-mono tabular-nums text-[11px] text-zinc-500">0{idx + 1}</div>
                <div className="mt-0.5 whitespace-nowrap truncate">{phase.label}</div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <input
            type="text"
            value={customGoal}
            onChange={e => setCustomGoal(e.target.value)}
            placeholder="Dispatch an evolution goal to ZARIC and RA (e.g., verify mobile scroll safety and update bridge logs)..."
            className="flex-1 bg-[#09090e] border border-[#262636] focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none"
          />
          <button
            type="button"
            onClick={handleRunCycle}
            disabled={busyAction !== null}
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            {busyAction === 'cycle' ? 'Executing...' : 'Dispatch Goal'}
          </button>
        </div>
      </div>

      {/* Virtual World Interface Automation & Recovery Snapshots */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Background Interface Automation Table */}
        <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1e1e2b]">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Background Interface Automation
              </h3>
              <div className="text-xs text-zinc-400 font-mono tabular-nums mt-0.5">
                {state.latestAutomation
                  ? `${state.latestAutomation.passedChecks}/${state.latestAutomation.totalChecks} passing · Run #${state.automationRunCount}`
                  : 'Waiting for first run'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleRunAutomation}
              disabled={busyAction !== null}
              className="px-3 py-1.5 rounded-lg bg-[#191924] hover:bg-[#232333] border border-[#2c2c3e] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${busyAction === 'automation' ? 'animate-spin' : ''}`} />
              <span>Run Checks</span>
            </button>
          </div>

          {state.latestAutomation ? (
            <div className="max-h-72 overflow-y-auto divide-y divide-[#1b1b26]">
              {state.latestAutomation.steps.map(step => (
                <div key={step.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-200 truncate">{step.label}</div>
                    <div className="text-[11px] font-mono text-zinc-500 truncate">{step.endpoint}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-[11px]">
                    <span className="text-zinc-400">{step.latencyMs} ms</span>
                    {step.ok ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{step.httpStatus}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-400">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{step.httpStatus || 'ERR'}</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500 py-6 text-center">No automation runs recorded yet.</p>
          )}
        </div>

        {/* Recovery Snapshots Table */}
        <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#1e1e2b]">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Pre-Change Recovery Snapshots
              </h3>
              <div className="text-xs text-zinc-400 font-mono tabular-nums mt-0.5">
                {state.snapshots.length} stored · {state.repairCount} repair(s) logged
              </div>
            </div>
            <button
              type="button"
              onClick={handleTakeSnapshot}
              disabled={busyAction !== null}
              className="px-3 py-1.5 rounded-lg bg-[#191924] hover:bg-[#232333] border border-[#2c2c3e] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Archive className="w-3.5 h-3.5 text-sky-400" />
              <span>Save Snapshot</span>
            </button>
          </div>

          {state.snapshots.length > 0 ? (
            <div className="max-h-72 overflow-y-auto divide-y divide-[#1b1b26]">
              {state.snapshots.map(snap => (
                <div key={snap.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-200 truncate">{snap.reason}</div>
                    <div className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5">
                      {snap.actor} · {snap.fileCount} files · {formatBytes(snap.totalBytes)} ·{' '}
                      {new Date(snap.createdAt).toLocaleTimeString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreSnapshot(snap.id)}
                    disabled={busyAction !== null}
                    className="px-2.5 py-1.5 rounded-lg bg-[#191924] hover:bg-[#252536] border border-[#2c2c3e] text-[11px] text-amber-300 inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restore</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500 py-6 text-center">No snapshots captured yet.</p>
          )}
        </div>
      </div>

      {/* Persistent Project Memory & Codebase Knowledge */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1e1e2b]">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-amber-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Persistent Project Memory &amp; Codebase Index
              </h3>
              <div className="text-xs text-zinc-400 font-mono tabular-nums">
                {state.memory.indexedFileCount} files · {formatBytes(state.memory.totalCodeBytes)} · Updated{' '}
                {new Date(state.memory.lastIndexedAt).toLocaleTimeString()}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (editingGoals) {
                void handleSaveGoals();
              } else {
                setGoalsDraft(state.memory.activeGoals.join('\n'));
                setEditingGoals(true);
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-[#191924] hover:bg-[#232333] border border-[#2c2c3e] text-xs text-zinc-200 cursor-pointer whitespace-nowrap"
          >
            {editingGoals ? 'Save Active Goals' : 'Edit Active Goals'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <div className="text-zinc-400 font-medium">Purpose &amp; Architecture</div>
            <p className="text-zinc-300 leading-relaxed">{state.memory.purpose}</p>
            <p className="text-zinc-400 leading-relaxed">{state.memory.architectureSummary}</p>
          </div>

          <div className="space-y-2">
            <div className="text-zinc-400 font-medium">
              Active Evolution Goals ({state.memory.activeGoals.length})
            </div>
            {editingGoals ? (
              <textarea
                rows={4}
                value={goalsDraft}
                onChange={e => setGoalsDraft(e.target.value)}
                className="w-full bg-[#09090e] border border-[#2a2a3c] rounded-lg p-2.5 text-xs text-zinc-100 outline-none"
              />
            ) : (
              <ul className="space-y-1.5 text-zinc-300 list-disc pl-4">
                {state.memory.activeGoals.map((goal, i) => (
                  <li key={i}>{goal}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Real-Time Change Log */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1e1e2b]">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Real-Time Change &amp; Virtual World Log
            </h3>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#09090e] border border-[#1f1f2c] overflow-x-auto">
            {(
              [
                ['all', 'All'],
                ['hot_update', 'Hot Updates'],
                ['automation', 'Automation'],
                ['heartbeat_repair', 'Repair'],
                ['bridge', 'Bridge'],
                ['sovereignty', 'Sovereignty'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLogFilter(key)}
                className={`px-2.5 py-1 rounded text-xs whitespace-nowrap transition cursor-pointer ${
                  logFilter === key
                    ? 'bg-amber-500 text-black font-semibold'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-xs text-zinc-500 py-6 text-center">No Virtual World log events match this filter yet.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-[#1b1b26]">
            {filteredLogs.map(entry => (
              <div key={entry.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`font-semibold ${
                        entry.status === 'error' || entry.status === 'rolled_back'
                          ? 'text-red-400'
                          : entry.status === 'warning'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {entry.title}
                    </span>
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span className="text-zinc-400 font-mono text-[11px]">{entry.actor}</span>
                    {entry.target && (
                      <>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span className="text-zinc-400 font-mono text-[11px] truncate max-w-xs">
                          {entry.target}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-zinc-300 leading-relaxed break-words">{entry.detail}</p>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 shrink-0">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

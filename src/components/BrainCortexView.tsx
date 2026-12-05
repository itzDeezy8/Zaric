import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  Brain,
  Check,
  Cpu,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react';
import { api } from '../api.js';
import {
  BrainConfig,
  BrainRegionId,
  BrainState,
  BrainStudyDomainId,
} from '../types.js';
import { BrainAnatomy3D } from './BrainAnatomy3D.js';
import { LatencyD3Chart } from './LatencyD3Chart.js';

interface BrainCortexViewProps {
  isAdmin?: boolean;
  onConfigSaved?: () => void;
}

const normPct = (v: number | undefined, fallback = 50): number => {
  const n = Number(v ?? fallback);
  if (!Number.isFinite(n)) return fallback;
  return n > 0 && n <= 1 ? Math.round(n * 100) : Math.max(0, Math.min(100, Math.round(n)));
};

export const BrainCortexView: React.FC<BrainCortexViewProps> = ({
  isAdmin = false,
  onConfigSaved,
}) => {
  const [brainState, setBrainState] = useState<BrainState | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<BrainRegionId>('prefrontal_cortex');
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Admin Thought Debugger console mirroring
  const [thoughtDebugger, setThoughtDebugger] = useState(false);
  const mirroredTraceIdsRef = useRef<Set<string>>(new Set());

  // Click-to-Probe state
  const [probeQuery, setProbeQuery] = useState('');
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<{
    regionName: string;
    answer: string;
    latencyMs?: number;
  } | null>(null);

  // Brain Study Lab & Self-Improve
  const [studyDomain, setStudyDomain] = useState<BrainStudyDomainId>('world_creation');
  const [studyTopic, setStudyTopic] = useState('');
  const [studying, setStudying] = useState(false);
  const [improving, setImproving] = useState(false);
  const [runningWorldBuilderPulse, setRunningWorldBuilderPulse] = useState(false);

  const loadBrainState = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.getBrainState();
      setBrainState(res.brain);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load computerized brain telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBrainState();
    const timer = setInterval(() => {
      void loadBrainState();
    }, 15000);
    return () => clearInterval(timer);
  }, [loadBrainState]);

  // Mirror Cognitive Stream thoughts into browser console when Admin Thought Debugger is enabled
  useEffect(() => {
    if (!isAdmin || !thoughtDebugger || !brainState) return;
    const latest = brainState.recentTraces.slice(0, 6);
    for (const trace of latest) {
      if (mirroredTraceIdsRef.current.has(trace.id)) continue;
      mirroredTraceIdsRef.current.add(trace.id);
      console.groupCollapsed(
        `[Zaric Thought Debugger] ${trace.intentDomain} · ${trace.topicAnchor} (${trace.coherenceScore}% · ${trace.latencyMs ?? 0}ms)`
      );
      console.debug('Active Brain Nodes:', trace.activeRegions.join(' -> '));
      console.debug('Prompt:', trace.userQueryPreview);
      if (trace.thoughtSnippets?.length) {
        trace.thoughtSnippets.forEach((snippet, i) => {
          console.debug(`Thought #${i + 1}:`, snippet);
        });
      }
      if (trace.notes?.length) {
        console.debug('Audit Notes:', trace.notes.join(' | '));
      }
      console.groupEnd();
    }
  }, [isAdmin, thoughtDebugger, brainState]);

  const handleUpdateConfig = async (patch: Partial<BrainConfig>) => {
    if (!brainState) return;
    setSavingConfig(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await api.updateBrainConfig(patch);
      setBrainState(res.brain);
      setFeedback('Cortex tuning saved.');
      onConfigSaved?.();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sign in to update cortex calibration.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleProbeNode = async (regionId: BrainRegionId, customQuery?: string) => {
    setSelectedRegionId(regionId);
    setProbing(true);
    setErrorMsg(null);
    try {
      const res = await api.probeBrainRegion({
        regionId,
        query: customQuery?.trim() || undefined,
      });
      setBrainState(res.brain);
      setProbeResult({
        regionName: res.region.name,
        answer: res.answer,
        latencyMs: res.trace.latencyMs,
      });
      setProbeQuery('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not probe brain region.');
    } finally {
      setProbing(false);
    }
  };

  const handleStudySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studyTopic.trim()) return;
    setStudying(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await api.studyBrainDomain({
        domainId: studyDomain,
        topic: studyTopic.trim(),
      });
      setBrainState(res.brain);
      setStudyTopic('');
      setFeedback(`Brain studied "${res.module.label}": ${res.newBehaviorRule}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sign in to run Brain Study Lab sessions.');
    } finally {
      setStudying(false);
    }
  };

  const handleSelfImprove = async () => {
    setImproving(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await api.runBrainSelfImprove();
      setBrainState(res.brain);
      setFeedback(`Self-improvement cycle complete: ${res.cycle.newBehaviorRule}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sign in to trigger self-improvement cycle.');
    } finally {
      setImproving(false);
    }
  };

  const handleWorldBuilderPulse = async (domainOverride?: BrainStudyDomainId) => {
    setRunningWorldBuilderPulse(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const targetDomain = domainOverride || studyDomain;
      const mod = brainState?.studyModules.find(m => m.id === targetDomain);
      const res = await api.studyBrainDomain({
        domainId: targetDomain,
        topic:
          mod?.description ||
          'Stylized anime 3D ecosystems, full-headed embodied NPCs, and living storytelling craft',
      });
      setBrainState(res.brain);
      setFeedback(`World-Builder daemon studied "${res.module.label}": ${res.newBehaviorRule}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sign in to run a World-Builder study cycle.');
    } finally {
      setRunningWorldBuilderPulse(false);
    }
  };

  const handleResetTraces = async () => {
    if (!isAdmin) return;
    setResetting(true);
    setErrorMsg(null);
    try {
      const res = await api.resetBrainTraces();
      setBrainState(res.brain);
      setFeedback('Cognitive traces reset.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Admin required to reset traces.');
    } finally {
      setResetting(false);
    }
  };

  const telemetrySummary = useMemo(() => {
    if (!brainState) {
      return {
        thoughtIntensity: 48,
        avgLatencyMs: 185,
        throughput: 72,
        activeModel: 'gemini-3.1-flash-lite',
        activeRegions: ['thalamus', 'prefrontal_cortex', 'cerebellum'] as BrainRegionId[],
      };
    }

    const avgSignal =
      brainState.regions.reduce((sum, r) => sum + normPct(r.lastSignalStrength), 0) /
      Math.max(1, brainState.regions.length);

    const latestTrace = brainState.recentTraces[0];
    const latestPoint = brainState.latencyHistory?.[brainState.latencyHistory.length - 1];

    const avgLatencyMs =
      latestTrace?.latencyMs ||
      latestPoint?.latencyMs ||
      Math.round(
        brainState.regions.reduce((s, r) => s + (r.latencyMs || 48), 0) /
          Math.max(1, brainState.regions.length)
      );

    const throughput = latestTrace?.tokenThroughput || latestPoint?.throughput || 68;
    const thoughtIntensity = Math.min(
      100,
      Math.max(
        18,
        Math.round(
          latestPoint?.cognitiveLoad ??
            avgSignal * 0.72 + Math.min(28, (throughput / 140) * 28)
        )
      )
    );

    return {
      thoughtIntensity,
      avgLatencyMs,
      throughput,
      activeModel: latestTrace?.modelUsed || 'gemini-3.1-flash-lite',
      activeRegions: (latestTrace?.activeRegions || [
        'thalamus',
        'prefrontal_cortex',
        'hippocampus',
      ]) as BrainRegionId[],
    };
  }, [brainState]);

  const cognitiveStreamItems = useMemo(() => {
    if (!brainState) return [];
    const items: Array<{
      id: string;
      time: string;
      domain: string;
      text: string;
      regions: BrainRegionId[];
    }> = [];

    for (const trace of brainState.recentTraces.slice(0, 10)) {
      const snippets =
        trace.thoughtSnippets && trace.thoughtSnippets.length > 0
          ? trace.thoughtSnippets
          : [
              `Routing "${trace.userQueryPreview}" -> ${trace.intentDomain} (${trace.speechRegister})`,
            ];
      snippets.forEach((snippet, idx) => {
        items.push({
          id: `${trace.id}-${idx}`,
          time: new Date(trace.timestamp).toLocaleTimeString(),
          domain: trace.intentDomain,
          text: snippet,
          regions: trace.activeRegions,
        });
      });
    }
    return items.slice(0, 18);
  }, [brainState]);

  if (loading && !brainState) {
    return (
      <div className="p-6 text-xs text-zinc-400 font-mono">
        Initializing Computerized Human Brain Cortex...
      </div>
    );
  }

  if (!brainState) {
    return (
      <div className="p-6 text-xs text-red-400">
        {errorMsg || 'Brain Cortex state unavailable.'}
      </div>
    );
  }

  const selectedRegion =
    brainState.regions.find(r => r.id === selectedRegionId) || brainState.regions[0];
  const empathyPct = normPct(brainState.config.empathyCalibration, 72);
  const concisenessPct = normPct(brainState.config.concisenessBias, 58);

  return (
    <div className="space-y-5">
      {/* Top KPI Strip & Siri Live Sync + Thought Debugger */}
      <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400 flex items-center gap-1.5">
              <Brain className="w-3.5 h-3.5" />
              <span>Computerized Human Brain Cortex</span>
            </div>
            <h2 className="text-lg font-semibold text-zinc-100 mt-0.5">
              Consciousness Orchestration, 3D Anatomy &amp; Telemetry
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Plain text Siri Sync indicator (zero status pill) */}
            <div className="text-[11px] font-mono text-zinc-300 inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                Siri Sync:{' '}
                <strong className="text-emerald-300">
                  {brainState.siriSyncStatus?.connected !== false ? 'Synced' : 'Standby'}
                </strong>
                {brainState.siriSyncStatus?.revision
                  ? ` · r${brainState.siriSyncStatus.revision}`
                  : ''}
              </span>
            </div>

            {/* Admin-Only Thought Debugger Console Mirror */}
            {isAdmin && (
              <button
                type="button"
                onClick={() => setThoughtDebugger(v => !v)}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-mono inline-flex items-center gap-1.5 transition cursor-pointer ${
                  thoughtDebugger
                    ? 'bg-amber-500 text-black font-semibold border-amber-400'
                    : 'bg-[#141422] border-[#28283e] text-zinc-300 hover:border-amber-500/40'
                }`}
                title="Mirror Cognitive Stream snippets to browser DevTools console (Admin only)"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Thought Debugger: {thoughtDebugger ? 'ON' : 'OFF'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadBrainState()}
              className="p-2 rounded-lg bg-[#151522] hover:bg-[#1e1e30] border border-[#28283e] text-zinc-300 cursor-pointer"
              title="Refresh brain telemetry"
            >
              <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
            </button>
          </div>
        </div>

        {/* 4 Telemetry Metrics with Cognitive Load Meter */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#131320] border border-[#232336] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 uppercase">
              <span>Thought Intensity</span>
              <span className="text-amber-400 font-semibold tabular-nums">
                {telemetrySummary.thoughtIntensity}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#1d1d2f] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-rose-400 transition-all duration-500"
                style={{ width: `${telemetrySummary.thoughtIntensity}%` }}
              />
            </div>
            <div className="text-[10px] text-zinc-500">Cognitive Load Meter</div>
          </div>

          <div className="rounded-xl bg-[#131320] border border-[#232336] p-3.5 space-y-1">
            <div className="text-[11px] font-mono text-zinc-400 uppercase">Avg Latency</div>
            <div className="text-xl font-semibold text-zinc-100 font-mono tabular-nums">
              {telemetrySummary.avgLatencyMs} ms
            </div>
            <div className="text-[10px] text-zinc-500">Synaptic roundtrip</div>
          </div>

          <div className="rounded-xl bg-[#131320] border border-[#232336] p-3.5 space-y-1">
            <div className="text-[11px] font-mono text-zinc-400 uppercase">Neural Throughput</div>
            <div className="text-xl font-semibold text-cyan-300 font-mono tabular-nums">
              {telemetrySummary.throughput} tok/s
            </div>
            <div className="h-1.5 rounded-full bg-[#1d1d2f] overflow-hidden">
              <div
                className="h-full rounded-full bg-cyan-400 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.round((telemetrySummary.throughput / 120) * 100))}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#131320] border border-[#232336] p-3.5 space-y-1">
            <div className="text-[11px] font-mono text-zinc-400 uppercase">Active Model</div>
            <div className="text-xs sm:text-sm font-semibold text-amber-300 font-mono truncate pt-1">
              {telemetrySummary.activeModel}
            </div>
            <div className="text-[10px] text-zinc-500 tabular-nums">
              {brainState.totalCycles} total cycles
            </div>
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl bg-emerald-950/35 border border-emerald-700/40 px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl bg-red-950/35 border border-red-700/40 px-3 py-2 text-xs text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      {/* Main 3D Brain + Click-to-Probe & Calibration */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 space-y-4">
          <BrainAnatomy3D
            regions={brainState.regions}
            activeRegions={telemetrySummary.activeRegions}
            selectedRegionId={selectedRegionId}
            thoughtIntensity={telemetrySummary.thoughtIntensity}
            worldBuilderMasteryPct={
              brainState.studyModules.length > 0
                ? Math.round(
                    brainState.studyModules.reduce((acc, m) => acc + (m.masteryLevel || 0), 0) /
                      brainState.studyModules.length
                  )
                : 82
            }
            backgroundSessionCount={brainState.studyModules.reduce(
              (acc, m) => acc + (m.studySessions || 0),
              0
            )}
            onSelectRegion={id => {
              setSelectedRegionId(id);
            }}
          />

          {/* Forced 24/7 World-Builder Background Learning & 3D Cortex Specs */}
          <div className="rounded-2xl border border-emerald-500/30 bg-[#0d1118] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                  Background Study Daemon ·{' '}
                  {brainState.config.autoSelfImprove !== false
                    ? 'Active (Adaptive cycle)'
                    : 'Standby'}
                </div>
                <div className="text-xs font-semibold text-zinc-100 mt-0.5">
                  Continuous World-Builder Learning &amp; 3D Cortex v4 Specs
                </div>
              </div>
              <button
                type="button"
                disabled={runningWorldBuilderPulse}
                onClick={() => void handleWorldBuilderPulse(studyDomain)}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {runningWorldBuilderPulse ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Zap className="w-3.5 h-3.5" />
                )}
                <span>{runningWorldBuilderPulse ? 'Studying...' : 'Run World-Builder Pulse'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-xl bg-[#101420] border border-[#22283c] p-2.5">
                <div className="text-[10px] font-mono text-zinc-400">WB Mastery</div>
                <div className="text-base font-mono font-semibold text-emerald-300 tabular-nums">
                  {brainState.studyModules.length > 0
                    ? Math.round(
                        brainState.studyModules.reduce((acc, m) => acc + (m.masteryLevel || 0), 0) /
                          brainState.studyModules.length
                      )
                    : 82}
                  %
                </div>
              </div>
              <div className="rounded-xl bg-[#101420] border border-[#22283c] p-2.5">
                <div className="text-[10px] font-mono text-zinc-400">Study Sessions</div>
                <div className="text-base font-mono font-semibold text-amber-300 tabular-nums">
                  {brainState.studyModules.reduce((acc, m) => acc + (m.studySessions || 0), 0)}
                </div>
              </div>
              <div className="rounded-xl bg-[#101420] border border-[#22283c] p-2.5">
                <div className="text-[10px] font-mono text-zinc-400">3D Neural Mesh</div>
                <div className="text-[11px] font-mono font-semibold text-cyan-300 mt-1">
                  11 Nodes · 24 Tracks
                </div>
              </div>
              <div className="rounded-xl bg-[#101420] border border-[#22283c] p-2.5">
                <div className="text-[10px] font-mono text-zinc-400">Canon Mode</div>
                <div className="text-[11px] font-mono font-semibold text-zinc-100 mt-1">
                  Non-Criminal Civic AI
                </div>
              </div>
            </div>

            <div className="text-[11px] text-zinc-300 leading-relaxed">
              <span className="font-mono text-amber-300">
                [{brainState.learnedHabits.lastTopicAnchor || 'World Building'}]
              </span>{' '}
              {brainState.config.selfImproveObjective ||
                'Stylized anime 3D ecosystems, full-headed embodied NPCs, and grounded human voice craft'}
            </div>

            {brainState.selfImprovementCycles?.length ? (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 pt-1 border-t border-[#1c2233]">
                {brainState.selfImprovementCycles.slice(0, 5).map(cycle => (
                  <div
                    key={cycle.id}
                    className="rounded-lg bg-[#0d1019] border border-[#1d2334] px-2.5 py-1.5 text-[11px] space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-400">
                      <span className="text-emerald-300 truncate">{cycle.focusDomain}</span>
                      <span className="tabular-nums shrink-0">
                        +{cycle.masteryDelta}% · {new Date(cycle.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="text-zinc-200 line-clamp-2">{cycle.insightSummary}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Interactive Click-to-Probe Knowledge Box */}
          <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2">
                <Cpu className="w-4 h-4 text-amber-400" />
                <span>Probe Node: {selectedRegion?.name}</span>
              </div>
              <span className="text-[11px] font-mono text-amber-400 tabular-nums">
                {normPct(selectedRegion?.lastSignalStrength)}% signal · {selectedRegion?.latencyMs ?? 45}ms
              </span>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              {selectedRegion?.computerizedRole} ({selectedRegion?.biologicalFunction})
            </p>

            <form
              onSubmit={e => {
                e.preventDefault();
                void handleProbeNode(selectedRegion.id, probeQuery);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={probeQuery}
                onChange={e => setProbeQuery(e.target.value)}
                placeholder={`Ask or probe ${selectedRegion?.name} directly...`}
                className="flex-1 rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/50"
              />
              <button
                type="submit"
                disabled={probing}
                className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                {probing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Probe Node</span>
              </button>
            </form>

            {probeResult && (
              <div className="rounded-xl bg-[#131322] border border-amber-500/35 p-3 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono text-amber-300">
                  <span>Probe Response · {probeResult.regionName}</span>
                  {typeof probeResult.latencyMs === 'number' && (
                    <span className="tabular-nums">{probeResult.latencyMs}ms</span>
                  )}
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap">
                  {probeResult.answer}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Cognitive Stream, Alerts Panel, Cortex Controls */}
        <div className="xl:col-span-5 space-y-4">
          {/* Cognitive Stream (Internal Thoughts) */}
          <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#1d1d2d] pb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>Cognitive Stream</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-400">
                Internal reasoning pre-reply
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {cognitiveStreamItems.length === 0 ? (
                <div className="text-xs text-zinc-500 py-4 text-center">
                  Send a message or probe a node to observe internal thought routing.
                </div>
              ) : (
                cognitiveStreamItems.map(item => (
                  <div
                    key={item.id}
                    className="rounded-lg bg-[#12121e] border border-[#222234] p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                      <span className="text-amber-300">{item.domain}</span>
                      <span className="tabular-nums">{item.time}</span>
                    </div>
                    <div className="text-zinc-200 leading-snug">{item.text}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Region Transition Alerts Panel */}
          <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#1d1d2d] pb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Bell className="w-4 h-4 text-sky-400" />
                <span>Consciousness Transition Alerts</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                {brainState.regionAlerts?.length || 0}
              </span>
            </div>

            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {!brainState.regionAlerts?.length ? (
                <div className="text-xs text-zinc-500 py-2 text-center">
                  No recent region handoffs logged.
                </div>
              ) : (
                brainState.regionAlerts.slice(0, 8).map(alert => (
                  <div
                    key={alert.id}
                    className="rounded-lg bg-[#12121e] border border-[#212132] px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-sky-300 truncate">
                        {alert.from} → {alert.to}
                      </div>
                      <div className="text-zinc-400 truncate">{alert.reason}</div>
                    </div>
                    <span className="font-mono text-zinc-400 tabular-nums shrink-0">
                      {alert.latencyMs}ms
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Executive Cortex Controls (Normalized 0..100%) */}
          <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#1d1d2d] pb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <Sliders className="w-4 h-4 text-amber-400" />
                <span>Executive Cortex Controls</span>
              </div>
              {savingConfig && <span className="text-[10px] font-mono text-amber-300">Saving...</span>}
            </div>

            <div className="space-y-2">
              <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#12121e] border border-[#222234] cursor-pointer text-xs">
                <span className="text-zinc-200">Prefrontal Strict Topic Lock</span>
                <input
                  type="checkbox"
                  checked={brainState.config.strictTopicLock}
                  onChange={e => void handleUpdateConfig({ strictTopicLock: e.target.checked })}
                  className="accent-amber-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#12121e] border border-[#222234] cursor-pointer text-xs">
                <span className="text-zinc-200">Series Bible Lore Isolation</span>
                <input
                  type="checkbox"
                  checked={brainState.config.loreIsolation}
                  onChange={e => void handleUpdateConfig({ loreIsolation: e.target.checked })}
                  className="accent-amber-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#12121e] border border-[#222234] cursor-pointer text-xs">
                <span className="text-zinc-200">Basal Ganglia Adaptive Learning</span>
                <input
                  type="checkbox"
                  checked={brainState.config.adaptiveLearning}
                  onChange={e => void handleUpdateConfig({ adaptiveLearning: e.target.checked })}
                  className="accent-amber-500 cursor-pointer"
                />
              </label>
            </div>

            <div className="space-y-2.5 pt-1">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-zinc-300">Amygdala Empathy Calibration</span>
                  <span className="font-mono tabular-nums text-cyan-300">{empathyPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={empathyPct}
                  onChange={e =>
                    void handleUpdateConfig({ empathyCalibration: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-zinc-300">Broca Conciseness Bias</span>
                  <span className="font-mono tabular-nums text-amber-300">{concisenessPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={concisenessPct}
                  onChange={e =>
                    void handleUpdateConfig({ concisenessBias: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 24-Hour D3.js Latency & Thought Intensity Chart */}
      <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
            <Activity className="w-4 h-4 text-amber-400" />
            <span>24-Hour AI Processing Latency &amp; Cognitive Load (D3.js)</span>
          </div>
          <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
            {brainState.latencyHistory?.length || 12} samples
          </span>
        </div>
        <LatencyD3Chart points={brainState.latencyHistory || []} />
      </div>

      {/* Brain Study Lab & Autonomous Self-Improvement */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <BookOpen className="w-4 h-4 text-amber-400" />
              <span>Brain Study Lab &amp; Mastery Modules</span>
            </div>
            <button
              type="button"
              onClick={() => void handleSelfImprove()}
              disabled={improving}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              {improving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              <span>{improving ? 'Refining...' : 'Run Self-Improve Cycle'}</span>
            </button>
          </div>

          <form onSubmit={handleStudySubmit} className="flex flex-wrap gap-2">
            <select
              value={studyDomain}
              onChange={e => setStudyDomain(e.target.value as BrainStudyDomainId)}
              className="rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-base sm:text-xs text-zinc-100 outline-none"
            >
              {brainState.studyModules.map(mod => (
                <option key={mod.id} value={mod.id}>
                  {mod.label} ({mod.masteryLevel}%)
                </option>
              ))}
            </select>
            <input
              type="text"
              value={studyTopic}
              onChange={e => setStudyTopic(e.target.value)}
              placeholder="Topic to research & absorb into Zaric's cortex..."
              className="flex-1 min-w-[180px] rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-base sm:text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/50"
            />
            <button
              type="submit"
              disabled={studying || !studyTopic.trim()}
              className="px-3.5 py-2 rounded-xl bg-[#171726] hover:bg-[#222236] border border-[#2e2e46] text-xs font-medium text-zinc-100 disabled:opacity-40 cursor-pointer"
            >
              {studying ? 'Studying...' : 'Study Topic'}
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {[
              {
                label: 'Study Poetry & Lyrics Flow',
                domain: 'poetry_lyrics_craft' as BrainStudyDomainId,
                topic: 'Natural breath cadence, slant rhyme, and concrete Southern sensory imagery in modern poetry and lyrics',
              },
              {
                label: 'Study Book Authorship',
                domain: 'book_authorship_craft' as BrainStudyDomainId,
                topic: 'Deep POV character voice, asymmetric sentence pacing, and lived-in subtext in literary fiction',
              },
              {
                label: 'Study Human Voice (Anti-Scanner)',
                domain: 'authentic_human_voice' as BrainStudyDomainId,
                topic: 'High sentence burstiness, breaking synthetic LLM symmetry, and writing human prose that avoids AI cliché detectors',
              },
            ].map(preset => (
              <button
                key={preset.label}
                type="button"
                disabled={studying}
                onClick={async () => {
                  setStudyDomain(preset.domain);
                  setStudyTopic(preset.topic);
                  setStudying(true);
                  setFeedback(null);
                  setErrorMsg(null);
                  try {
                    const res = await api.studyBrainDomain({
                      domainId: preset.domain,
                      topic: preset.topic,
                    });
                    setBrainState(res.brain);
                    setStudyTopic('');
                    setFeedback(
                      `Studied ${res.module.label} (+${res.cycle.masteryDelta}% mastery -> ${res.module.masteryLevel}%). Rule added: "${res.newBehaviorRule}"`
                    );
                  } catch (err: any) {
                    setErrorMsg(err?.message || 'Sign in to run Brain Study Lab sessions.');
                  } finally {
                    setStudying(false);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-[#141422] hover:bg-[#1e1e32] border border-[#28283e] text-[11px] text-amber-300 transition cursor-pointer disabled:opacity-40"
              >
                + {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {brainState.studyModules.map(mod => (
              <div
                key={mod.id}
                className="rounded-xl bg-[#12121e] border border-[#222234] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-100">{mod.label}</span>
                  <span className="font-mono text-amber-400 tabular-nums">
                    {mod.masteryLevel}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[#1d1d2f] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-500"
                    style={{ width: `${mod.masteryLevel}%` }}
                  />
                </div>
                <div className="text-[11px] text-zinc-400 line-clamp-2">{mod.description}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Traces Ledger */}
        <div className="lg:col-span-5 rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#1d1d2d] pb-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Cognitive Turn Execution Traces</span>
            </div>
            {isAdmin && (
              <button
                type="button"
                disabled={resetting || brainState.recentTraces.length === 0}
                onClick={() => void handleResetTraces()}
                className="px-2.5 py-1 rounded-lg bg-[#151521] hover:bg-[#1e1e2e] disabled:opacity-40 border border-[#28283a] text-[11px] font-mono text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{resetting ? 'Clearing...' : 'Reset'}</span>
              </button>
            )}
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {brainState.recentTraces.length === 0 ? (
              <div className="text-xs text-zinc-500 py-6 text-center">
                No recent traces yet.
              </div>
            ) : (
              brainState.recentTraces.slice(0, 6).map(trace => (
                <div
                  key={trace.id}
                  className="rounded-xl bg-[#12121e] border border-[#222234] p-3 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-cyan-300">{trace.intentDomain}</span>
                    <span className="text-emerald-300 tabular-nums">
                      {trace.coherenceScore}% · {trace.latencyMs ?? 120}ms
                    </span>
                  </div>
                  <div className="text-zinc-200 line-clamp-2">{trace.userQueryPreview}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

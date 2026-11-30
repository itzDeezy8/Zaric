import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Check,
  Cpu,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Zap,
} from 'lucide-react';
import { api } from '../api.js';
import {
  BrainConfig,
  BrainRegionId,
  BrainRegionTelemetry,
  BrainState,
} from '../types.js';

interface BrainCortexViewProps {
  onConfigSaved?: () => void;
}

const ZONE_META: Record<
  'forebrain' | 'limbic' | 'midbrain_hindbrain',
  { label: string; subtitle: string; accentBorder: string; accentText: string }
> = {
  forebrain: {
    label: 'Forebrain & Cortical Lobes',
    subtitle: 'Executive topic lock, language decoding, visual/spatial perception & syntax',
    accentBorder: 'border-cyan-500/30',
    accentText: 'text-cyan-300',
  },
  limbic: {
    label: 'Limbic System',
    subtitle: 'Episodic memory indexing, emotional salience & adaptive behavioral habits',
    accentBorder: 'border-amber-500/30',
    accentText: 'text-amber-300',
  },
  midbrain_hindbrain: {
    label: 'Hindbrain & Autonomic Core',
    subtitle: 'Post-reply coherence verification, lore-bleed correction & system homeostasis',
    accentBorder: 'border-emerald-500/30',
    accentText: 'text-emerald-300',
  },
};

export const BrainCortexView: React.FC<BrainCortexViewProps> = ({ onConfigSaved }) => {
  const [brainState, setBrainState] = useState<BrainState | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<BrainRegionId>('prefrontal_cortex');
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBrainState = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await api.getBrainState();
      setBrainState(res.brain);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load Brain Cortex telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBrainState();
  }, [loadBrainState]);

  const handleUpdateConfig = async (patch: Partial<BrainConfig>) => {
    if (!brainState) return;
    setSavingConfig(true);
    setErrorMsg(null);
    try {
      const res = await api.updateBrainConfig(patch);
      setBrainState(res.brain);
      setFeedback('Executive brain parameters saved.');
      setTimeout(() => setFeedback(null), 2500);
      onConfigSaved?.();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('zaric-cloud-sync-dirty'));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update brain configuration (Sign in required for changes).');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResetTraces = async () => {
    setResetting(true);
    setErrorMsg(null);
    try {
      const res = await api.resetBrainTraces();
      setBrainState(res.brain);
      setFeedback('Cognitive trace log cleared.');
      setTimeout(() => setFeedback(null), 2500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to clear cognitive traces.');
    } finally {
      setResetting(false);
    }
  };

  if (loading && !brainState) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8 text-xs font-mono text-zinc-400">
        Initializing Zaric Computerized Brain Cortex telemetry...
      </div>
    );
  }

  const regions = brainState?.regions || [];
  const selectedRegion: BrainRegionTelemetry | undefined =
    regions.find(r => r.id === selectedRegionId) || regions[0];
  const latestTrace = brainState?.recentTraces?.[0] || null;
  const recentTraces = brainState?.recentTraces || [];

  const groupedZones: Array<'forebrain' | 'limbic' | 'midbrain_hindbrain'> = [
    'forebrain',
    'limbic',
    'midbrain_hindbrain',
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-5 space-y-5 text-zinc-100">
      {/* Header Summary Strip */}
      <div className="bg-[#0d0d14] border border-[#1f1f2e] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 shrink-0">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-sm font-semibold tracking-wide text-white">
                Zaric Computerized Human Brain Cortex
              </h2>
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-[#151522] border border-[#2a2a3d] text-cyan-300">
                11 Neurocognitive Regions
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed max-w-2xl">
              Models every anatomical part of the human brain as a live software module: Wernicke decodes intent,
              Prefrontal Cortex locks the conversation topic and blocks unrequested Series Bible drift, Hippocampus gates memories,
              and Cerebellum audits coherence after every reply.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => void loadBrainState()}
            className="px-3 py-1.5 rounded-lg bg-[#151521] hover:bg-[#1d1d2d] border border-[#28283a] text-xs font-mono text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <RefreshCw className="w-3.5 h-3.5 text-cyan-300" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Key Metrics Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#0d0d14] border border-[#1f1f2e] rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Total Cognitive Cycles
          </div>
          <div className="text-xl font-mono tabular-nums font-semibold text-white mt-1">
            {brainState?.totalCycles ?? 0}
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5">
            Dominant: <span className="font-mono text-cyan-300">{brainState?.learnedHabits.dominantIntent || 'general_chat'}</span>
          </div>
        </div>

        <div className="bg-[#0d0d14] border border-[#1f1f2e] rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Last Coherence Score
          </div>
          <div className="text-xl font-mono tabular-nums font-semibold text-emerald-300 mt-1">
            {latestTrace ? `${latestTrace.coherenceScore}%` : '100%'}
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
            {latestTrace ? `Topic: ${latestTrace.topicAnchor}` : 'Cerebellum nominal'}
          </div>
        </div>

        <div className="bg-[#0d0d14] border border-[#1f1f2e] rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Prefrontal Topic Lock
          </div>
          <div className="text-xl font-mono tabular-nums font-semibold text-amber-300 mt-1">
            {brainState?.config.strictTopicLock ? 'LOCKED' : 'RELAXED'}
          </div>
          <div className="text-[11px] text-zinc-400 mt-0.5">
            Lore Isolation: <span className="font-mono text-zinc-200">{brainState?.config.loreIsolation ? 'ON' : 'OFF'}</span>
          </div>
        </div>

        <div className="bg-[#0d0d14] border border-[#1f1f2e] rounded-xl p-3.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Learned Register
          </div>
          <div className="text-sm font-mono font-semibold text-zinc-100 mt-1.5 truncate">
            {brainState?.learnedHabits.preferredRegister || 'direct_concise'}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1 font-mono tabular-nums">
            Avg words: {brainState?.learnedHabits.averagePromptWords ?? 0}
          </div>
        </div>
      </div>

      {feedback && (
        <div className="bg-emerald-950/30 border border-emerald-700/50 rounded-lg px-3.5 py-2 text-xs text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-950/40 border border-red-700/50 rounded-lg px-3.5 py-2 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Main Anatomical Cortex Grid + Region Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left 7 cols: 11 Anatomical Brain Regions */}
        <div className="xl:col-span-7 space-y-4">
          {groupedZones.map(zoneKey => {
            const zoneRegions = regions.filter(r => r.anatomyZone === zoneKey);
            const meta = ZONE_META[zoneKey];
            return (
              <div
                key={zoneKey}
                className="bg-[#0d0d14] border border-[#1f1f2e] rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b border-[#1b1b29] pb-2">
                  <h3 className={`text-xs font-mono uppercase tracking-wider font-semibold ${meta.accentText}`}>
                    {meta.label}
                  </h3>
                  <span className="text-[11px] text-zinc-500">{meta.subtitle}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {zoneRegions.map(region => {
                    const isSelected = selectedRegion?.id === region.id;
                    const strengthPct = Math.round((region.lastSignalStrength || 0) * 100);
                    return (
                      <button
                        key={region.id}
                        type="button"
                        onClick={() => setSelectedRegionId(region.id)}
                        className={`text-left p-3 rounded-lg border transition cursor-pointer ${
                          isSelected
                            ? 'bg-[#151726] border-cyan-400/60'
                            : 'bg-[#09090f] border-[#1c1c2a] hover:border-[#2e2e44]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white truncate">
                            {region.name}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-cyan-300 shrink-0">
                            {region.activationCount}x
                          </span>
                        </div>

                        <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2 leading-snug">
                          {region.computerizedRole}
                        </p>

                        <div className="mt-2.5 space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-zinc-500">
                            <span className="truncate">{region.neurotransmitterAnalog}</span>
                            <span className="text-zinc-300">{strengthPct}%</span>
                          </div>
                          <div className="h-1.5 w-full bg-[#151521] rounded overflow-hidden">
                            <div
                              className="h-full bg-cyan-400 transition-all"
                              style={{ width: `${Math.max(4, Math.min(100, strengthPct))}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right 5 cols: Active Region Anatomy Detail + Executive Calibration Controls */}
        <div className="xl:col-span-5 space-y-4">
          {selectedRegion && (
            <div className="bg-[#0d0d14] border border-[#1f1f2e] rounded-xl p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-[#1b1b29] pb-2.5">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-cyan-300" />
                  <h3 className="text-xs font-mono uppercase tracking-wider font-semibold text-white">
                    {selectedRegion.name}
                  </h3>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                  Cycles: {selectedRegion.activationCount}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-0.5">
                    Human Biological Function
                  </div>
                  <p className="text-zinc-300 leading-relaxed">
                    {selectedRegion.biologicalFunction}
                  </p>
                </div>

                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400/80 mb-0.5">
                    Zaric Computerized Engineering Role
                  </div>
                  <p className="text-zinc-200 leading-relaxed">
                    {selectedRegion.computerizedRole}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="bg-[#09090f] border border-[#1c1c2a] rounded-lg p-2.5">
                    <div className="text-[10px] font-mono uppercase text-zinc-500">
                      Signal Analog
                    </div>
                    <div className="text-[11px] font-mono text-amber-300 mt-0.5">
                      {selectedRegion.neurotransmitterAnalog}
                    </div>
                  </div>
                  <div className="bg-[#09090f] border border-[#1c1c2a] rounded-lg p-2.5">
                    <div className="text-[10px] font-mono uppercase text-zinc-500">
                      Signal Strength
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-emerald-300 mt-0.5">
                      {Math.round(selectedRegion.lastSignalStrength * 100)}%
                    </div>
                  </div>
                </div>

                <div className="bg-[#09090f] border border-[#1c1c2a] rounded-lg p-2.5">
                  <div className="text-[10px] font-mono uppercase text-zinc-500 mb-0.5">
                    Last Telemetry Signal Note
                  </div>
                  <div className="text-[11px] font-mono text-zinc-300 break-words">
                    {selectedRegion.lastSignalNote || 'Awaiting next cognitive cycle.'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Executive Cortex Controls */}
          {brainState && (
            <div className="bg-[#0d0d14] border border-[#1f1f2e] rounded-xl p-4 space-y-3.5">
              <div className="flex items-center justify-between border-b border-[#1b1b29] pb-2.5">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-amber-300" />
                  <h3 className="text-xs font-mono uppercase tracking-wider font-semibold text-white">
                    Executive Cortex Controls
                  </h3>
                </div>
                {savingConfig && (
                  <span className="text-[10px] font-mono text-amber-300">Saving...</span>
                )}
              </div>

              <div className="space-y-2.5">
                <label className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-[#09090f] border border-[#1c1c2a] cursor-pointer">
                  <div>
                    <div className="text-xs font-medium text-zinc-100">
                      Prefrontal Strict Topic Lock
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Forces Zaric to answer strictly what you asked and drop unrelated prior topics.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={brainState.config.strictTopicLock}
                    onChange={e => void handleUpdateConfig({ strictTopicLock: e.target.checked })}
                    className="mt-1 accent-amber-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-[#09090f] border border-[#1c1c2a] cursor-pointer">
                  <div>
                    <div className="text-xs font-medium text-zinc-100">
                      Series Bible Lore Isolation
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Hides fantasy canon &amp; pinned story memories on non-story questions to stop off-topic answers.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={brainState.config.loreIsolation}
                    onChange={e => void handleUpdateConfig({ loreIsolation: e.target.checked })}
                    className="mt-1 accent-amber-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-[#09090f] border border-[#1c1c2a] cursor-pointer">
                  <div>
                    <div className="text-xs font-medium text-zinc-100">
                      Basal Ganglia Adaptive Learning
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Continuously learns your prompt cadence and preferred register across sessions.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={brainState.config.adaptiveLearning}
                    onChange={e => void handleUpdateConfig({ adaptiveLearning: e.target.checked })}
                    className="mt-1 accent-amber-500 cursor-pointer"
                  />
                </label>
              </div>

              <div className="space-y-3 pt-1">
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-zinc-300">Amygdala Empathy Calibration</span>
                    <span className="font-mono tabular-nums text-cyan-300">
                      {Math.round(brainState.config.empathyCalibration * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(brainState.config.empathyCalibration * 100)}
                    onChange={e =>
                      void handleUpdateConfig({ empathyCalibration: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="text-zinc-300">Broca Conciseness Bias</span>
                    <span className="font-mono tabular-nums text-amber-300">
                      {Math.round(brainState.config.concisenessBias * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(brainState.config.concisenessBias * 100)}
                    onChange={e =>
                      void handleUpdateConfig({ concisenessBias: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Cognitive Execution Traces */}
      <div className="bg-[#0d0d14] border border-[#1f1f2e] rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1b1b29] pb-2.5">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-300" />
            <h3 className="text-xs font-mono uppercase tracking-wider font-semibold text-white">
              Cognitive Turn Execution Traces
            </h3>
          </div>
          <button
            type="button"
            disabled={resetting || recentTraces.length === 0}
            onClick={() => void handleResetTraces()}
            className="px-2.5 py-1 rounded-lg bg-[#151521] hover:bg-[#1e1e2e] disabled:opacity-40 border border-[#28283a] text-[11px] font-mono text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer transition self-start sm:self-auto"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{resetting ? 'Clearing...' : 'Reset Traces'}</span>
          </button>
        </div>

        {recentTraces.length === 0 ? (
          <div className="text-xs text-zinc-500 py-4 text-center font-mono">
            No cognitive traces logged yet. Send any message in Chat to inspect live brain routing.
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentTraces.slice(0, 8).map(trace => (
              <div
                key={trace.id}
                className="bg-[#09090f] border border-[#1c1c2a] rounded-lg p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-[#141724] border border-cyan-500/30 text-[10px] font-mono text-cyan-300">
                      {trace.intentDomain}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#14141e] border border-[#2a2a3d] text-[10px] font-mono text-zinc-300">
                      {trace.speechRegister}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono ${
                        trace.injectLoreBible
                          ? 'bg-purple-950/40 border-purple-500/40 text-purple-300'
                          : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                      }`}
                    >
                      {trace.injectLoreBible ? 'Story Lore Active' : 'Story Lore Isolated'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums">
                    <span className="text-emerald-300 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {trace.coherenceScore}% coherence
                    </span>
                    <span className="text-zinc-500">
                      {new Date(trace.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>

                <div className="text-xs text-zinc-200">
                  <span className="text-zinc-500 font-mono text-[11px] mr-1.5">Prompt:</span>
                  {trace.userQueryPreview}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400 font-mono">
                  <span>Anchor: {trace.topicAnchor}</span>
                  <span>Memories: {trace.memoriesSuppliedCount}</span>
                  <span>Tone: {trace.emotionalTone}</span>
                  {trace.webSearchTriggered && (
                    <span className="text-cyan-300 inline-flex items-center gap-1">
                      <Zap className="w-3 h-3" /> Parietal Web Grounding
                    </span>
                  )}
                </div>

                {trace.notes.length > 0 && (
                  <div className="text-[11px] text-zinc-500 border-t border-[#181826] pt-1.5">
                    {trace.notes.join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  History,
  Brain,
  Sparkles,
  RefreshCw,
  BookOpen,
  GitCommitHorizontal,
  Activity,
} from 'lucide-react';
import { api } from '../api.js';
import { BrainState } from '../types.js';

export const CognitiveHistoryView: React.FC = () => {
  const [brain, setBrain] = useState<BrainState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBrain = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getBrainState();
      setBrain(res.brain);
    } catch (err: any) {
      setError(err?.message || 'Could not load cognitive history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBrain();
  }, []);

  const intentDistribution = useMemo(() => {
    if (!brain) return [];
    const counts = new Map<string, number>();
    for (const t of brain.recentTraces) {
      counts.set(t.intentDomain, (counts.get(t.intentDomain) || 0) + 1);
    }
    const total = Math.max(1, brain.recentTraces.length);
    return Array.from(counts.entries())
      .map(([domain, count]) => ({
        domain,
        count,
        pct: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count);
  }, [brain]);

  const memoryIdentityTimeline = useMemo(() => {
    if (!brain) return [];
    const events: Array<{
      id: string;
      timestamp: string;
      kind: 'trace_delta' | 'study_cycle' | 'trace';
      title: string;
      detail: string;
      regions?: string[];
      coherence?: number;
    }> = [];

    for (const cycle of brain.selfImprovementCycles) {
      events.push({
        id: cycle.id,
        timestamp: cycle.timestamp,
        kind: 'study_cycle',
        title: `Consciousness Refinement · ${cycle.focusDomain} (+${cycle.masteryDelta}% mastery)`,
        detail: `${cycle.insightSummary} — Rule: ${cycle.newBehaviorRule}`,
      });
    }

    for (const trace of brain.recentTraces) {
      events.push({
        id: trace.id,
        timestamp: trace.timestamp,
        kind: trace.memoryOrIdentityDelta ? 'trace_delta' : 'trace',
        title: trace.memoryOrIdentityDelta
          ? `Memory / Identity Shift · ${trace.topicAnchor}`
          : `${trace.intentDomain.replace(/_/g, ' ')} · ${trace.topicAnchor}`,
        detail: trace.memoryOrIdentityDelta
          ? `${trace.memoryOrIdentityDelta} — Query: "${trace.userQueryPreview}"`
          : `"${trace.userQueryPreview}" (${trace.memoriesSuppliedCount} memories supplied)`,
        regions: trace.activeRegions,
        coherence: trace.coherenceScore,
      });
    }

    return events.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [brain]);

  if (loading && !brain) {
    return (
      <div className="p-6 text-xs text-zinc-400 font-mono">
        Loading Zaric Cognitive History...
      </div>
    );
  }

  if (!brain) {
    return (
      <div className="p-6 text-xs text-red-400">
        {error || 'Cognitive History unavailable.'}
      </div>
    );
  }

  const orderedTraces = [...brain.recentTraces].reverse();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#242436] bg-[#0e0e17] p-5">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" />
            <span>Cognitive History</span>
          </div>
          <h2 className="text-lg font-semibold text-zinc-100 mt-1">
            Consciousness Node Progression &amp; Memory/Identity Impact
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Tracks how memory vault updates, identity revisions, and study sessions reshaped internal model query routing across {brain.totalCycles} total cycles.
          </p>
        </div>
        <button
          onClick={() => void loadBrain()}
          className="px-3 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2b2b42] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Top Charts: Coherence Trajectory + Intent Pattern Shift */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2">
              <Activity className="w-4 h-4 text-amber-400" />
              <span>Coherence &amp; Node Progression Over Recent Turns</span>
            </div>
            <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
              {orderedTraces.length} turns
            </span>
          </div>

          {orderedTraces.length === 0 ? (
            <div className="text-xs text-zinc-400 py-8 text-center">
              Start chatting or probing Brain nodes to chart coherence progression.
            </div>
          ) : (
            <div className="flex items-end gap-1.5 h-36 pt-4">
              {orderedTraces.slice(-24).map(t => {
                const h = Math.max(12, Math.min(100, t.coherenceScore || 70));
                const hasDelta = Boolean(t.memoryOrIdentityDelta);
                return (
                  <div
                    key={t.id}
                    className="flex-1 flex flex-col items-center justify-end gap-1 h-full group relative"
                    title={`${t.topicAnchor}: ${h}% coherence (${t.intentDomain})`}
                  >
                    <div
                      className={`w-full rounded-t transition-all ${
                        hasDelta
                          ? 'bg-amber-400'
                          : 'bg-sky-500/75 group-hover:bg-sky-400'
                      }`}
                      style={{ height: `${h}%` }}
                    />
                  </div>
                );
              })}
            </div>
          )}
          <div className="flex items-center gap-4 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-500/80 inline-block" />
              Standard query coherence
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" />
              Memory / Identity update event
            </span>
          </div>
        </div>

        {/* Intent Query Patterns */}
        <div className="lg:col-span-5 rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2">
              <Brain className="w-4 h-4 text-amber-400" />
              <span>Internal Query Pattern Distribution</span>
            </div>
            <span className="text-[11px] font-mono text-amber-400">
              {brain.learnedHabits.dominantIntent}
            </span>
          </div>

          <div className="space-y-3">
            {intentDistribution.length === 0 ? (
              <div className="text-xs text-zinc-400">No query pattern distribution recorded yet.</div>
            ) : (
              intentDistribution.map(item => (
                <div key={item.domain} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-200 capitalize">{item.domain.replace(/_/g, ' ')}</span>
                    <span className="font-mono text-zinc-400 tabular-nums">
                      {item.count} ({item.pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#181828] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-2 border-t border-[#202032] grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#131320] p-2.5">
              <div className="text-[10px] font-mono text-zinc-400 uppercase">Coding</div>
              <div className="text-sm font-semibold text-zinc-100 tabular-nums">
                {brain.learnedHabits.codingTurns}
              </div>
            </div>
            <div className="rounded-xl bg-[#131320] p-2.5">
              <div className="text-[10px] font-mono text-zinc-400 uppercase">Story</div>
              <div className="text-sm font-semibold text-zinc-100 tabular-nums">
                {brain.learnedHabits.storyTurns}
              </div>
            </div>
            <div className="rounded-xl bg-[#131320] p-2.5">
              <div className="text-[10px] font-mono text-zinc-400 uppercase">General</div>
              <div className="text-sm font-semibold text-zinc-100 tabular-nums">
                {brain.learnedHabits.generalTurns}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Node Activation Totals */}
      <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-3">
        <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>Consciousness Node Activation Ledger</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {brain.regions.map(r => (
            <div
              key={r.id}
              className="rounded-xl border border-[#232336] bg-[#131320] p-3 space-y-1"
            >
              <div className="text-xs font-medium text-zinc-100 truncate">{r.name}</div>
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-sm font-semibold text-amber-400">{r.activationCount}×</span>
                <span className="text-[11px] text-zinc-400">{r.lastSignalStrength}%</span>
              </div>
              <div className="text-[10px] text-zinc-500 truncate">{r.lastSignalNote}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Memory, Identity & Self-Improvement Chronological Timeline */}
      <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-amber-400" />
            <span>Memory, Identity &amp; Consciousness Evolution Log</span>
          </div>
          <span className="text-[11px] font-mono text-zinc-400">
            {memoryIdentityTimeline.length} entries
          </span>
        </div>

        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {memoryIdentityTimeline.map(ev => (
            <div
              key={ev.id}
              className={`rounded-xl border p-3.5 space-y-1.5 ${
                ev.kind === 'trace_delta' || ev.kind === 'study_cycle'
                  ? 'bg-amber-500/10 border-amber-500/40'
                  : 'bg-[#12121e] border-[#222234]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                  <GitCommitHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{ev.title}</span>
                </div>
                <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                  {new Date(ev.timestamp).toLocaleString()}
                </span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">{ev.detail}</p>
              {ev.regions && ev.regions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {ev.regions.map(reg => (
                    <span
                      key={reg}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#0c0c14] border border-[#26263c] text-zinc-300"
                    >
                      {reg}
                    </span>
                  ))}
                  {typeof ev.coherence === 'number' && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/50 border border-emerald-700/40 text-emerald-300 tabular-nums">
                      {ev.coherence}% coherence
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Triangle,
  Send,
  Loader2,
  Compass,
  Landmark,
  ScrollText,
  Scale,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Plus,
  Pencil,
  Trash2,
  ExternalLink,
  Search,
  Lock,
} from 'lucide-react';
import { api } from '../api.js';
import type {
  RaPyramidAscentResult,
  RaPyramidClaimGrade,
  RaPyramidMemoryEntry,
  RaPyramidState,
} from '../types.js';

interface RaPyramidViewProps {
  isAdmin?: boolean;
}

const GRADE_STYLE: Record<RaPyramidClaimGrade, string> = {
  Established: 'bg-emerald-950/60 border-emerald-700/60 text-emerald-300',
  Probable: 'bg-amber-950/60 border-amber-700/60 text-amber-300',
  Speculative: 'bg-purple-950/60 border-purple-700/60 text-purple-300',
};

const CHAMBER_LABELS = ['Architect', 'Historian', 'Poet', 'Skeptic', 'Strategist'] as const;

export const RaPyramidView: React.FC<RaPyramidViewProps> = ({ isAdmin = false }) => {
  const [state, setState] = useState<RaPyramidState | null>(null);
  const [loading, setLoading] = useState(true);
  const [question, setQuestion] = useState('');
  const [verifyWithWeb, setVerifyWithWeb] = useState(true);
  const [ascending, setAscending] = useState(false);
  const [activeResult, setActiveResult] = useState<RaPyramidAscentResult | null>(null);
  const [activeChamber, setActiveChamber] = useState<(typeof CHAMBER_LABELS)[number]>('Architect');

  // Stone verification state
  const [verifyingStone, setVerifyingStone] = useState(false);
  const [stoneCheckMsg, setStoneCheckMsg] = useState<string | null>(null);

  // Memory management state
  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [savingMem, setSavingMem] = useState(false);
  const [editingMem, setEditingMem] = useState<RaPyramidMemoryEntry | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');

  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadState = async () => {
    try {
      const res = await api.getRaPyramidState();
      setState(res.state);
      if (res.state.lastAscent && !activeResult) {
        setActiveResult(res.state.lastAscent);
      }
    } catch (err: any) {
      setNotice({ kind: 'err', text: err?.message || 'Could not load RA Pyramid Mind state.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadState();
  }, []);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || ascending) return;
    setAscending(true);
    setNotice(null);
    try {
      const res = await api.askRaPyramid(question.trim(), verifyWithWeb);
      setActiveResult(res.result);
      setState(res.state);
      setQuestion('');
      const downgraded = res.result.claims.filter(c => c.downgraded).length;
      setNotice({
        kind: 'ok',
        text: `Pyramid ascent complete via ${res.result.leadFace} lead face (${res.result.claims.length} claims graded${
          downgraded > 0 ? `, ${downgraded} uncited Established downgraded to Probable` : ''
        }).`,
      });
    } catch (err: any) {
      setNotice({ kind: 'err', text: err?.message || 'RA Pyramid ascent failed.' });
    } finally {
      setAscending(false);
    }
  };

  const handleVerifyStone = async () => {
    setVerifyingStone(true);
    try {
      const res = await api.verifyRaPyramidStone();
      setStoneCheckMsg(
        res.valid
          ? `SHA-256 chain verified intact across ${res.stoneCount} recorded stone blocks.`
          : `Integrity warning detected in Stone hash chain!`
      );
    } catch (err: any) {
      setStoneCheckMsg(err?.message || 'Could not verify Stone log.');
    } finally {
      setVerifyingStone(false);
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim() || savingMem) return;
    setSavingMem(true);
    setNotice(null);
    try {
      const res = await api.addRaPyramidMemory(memTitle.trim(), memContent.trim());
      setState(res.state);
      setMemTitle('');
      setMemContent('');
      setNotice({ kind: 'ok', text: `Added "${res.entry.title}" to Foundation Memory.` });
    } catch (err: any) {
      setNotice({ kind: 'err', text: err?.message || 'Could not add Foundation Memory.' });
    } finally {
      setSavingMem(false);
    }
  };

  const handleSaveEditMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMem || savingMem) return;
    setSavingMem(true);
    setNotice(null);
    try {
      const res = await api.editRaPyramidMemory(editingMem.id, {
        title: editTitle.trim(),
        content: editContent.trim(),
      });
      setState(res.state);
      setEditingMem(null);
      setNotice({ kind: 'ok', text: `Updated Foundation Memory "${res.entry.title}".` });
    } catch (err: any) {
      setNotice({ kind: 'err', text: err?.message || 'Could not update Foundation Memory.' });
    } finally {
      setSavingMem(false);
    }
  };

  const handleEraseMemory = async (entry: RaPyramidMemoryEntry) => {
    setNotice(null);
    try {
      const res = await api.eraseRaPyramidMemory(entry.id);
      setState(res.state);
      setNotice({ kind: 'ok', text: `Erased "${entry.title}" from Foundation Memory.` });
    } catch (err: any) {
      setNotice({ kind: 'err', text: err?.message || 'Cannot erase locked or protected rule.' });
    }
  };

  if (loading && !state) {
    return (
      <div className="flex items-center justify-center py-14 text-xs font-mono text-zinc-400">
        <Loader2 className="w-4 h-4 animate-spin mr-2 text-amber-400" />
        Initializing RA 5-Layer Pyramid Mind...
      </div>
    );
  }

  if (!state) return null;

  const result = activeResult || state.lastAscent;
  const selectedChamberReport = result?.chambers.find(c => c.chamber === activeChamber) || result?.chambers[0];

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header & Ascent Composer */}
      <section className="rounded-2xl border border-[#262638] bg-[#0d0d16] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400 flex items-center gap-1.5">
              <Triangle className="w-3.5 h-3.5" />
              <span>RA 5-Layer Pyramid Mind · ra()</span>
            </div>
            <h2 className="text-lg font-semibold text-zinc-100 mt-1">
              Foundation → Alignment → Chambers → Ascent → Capstone
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 max-w-2xl leading-relaxed">
              Every query climbs all five tapering layers: grounded in locked Foundation rules and hash-chained Stone, aligned across four directional auditors, debated by five specialist chambers, and graded so uncited claims can never stay &ldquo;Established&rdquo;.
            </p>
          </div>
          <div className="text-xs font-mono text-zinc-400 border border-zinc-800 bg-[#090910] px-3 py-2 rounded-lg">
            Stone Integrity:{' '}
            <span className={state.stoneValid ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
              {state.stoneValid ? 'VERIFIED' : 'CHECK CHAIN'}
            </span>
          </div>
        </div>

        <form onSubmit={handleAsk} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={question}
              onChange={e => setQuestion(e.target.value)}
              maxLength={1200}
              placeholder="Ask RA Pyramid Mind anything to trace Alignment, Chambers, Claim Grading & Capstone..."
              className="flex-1 rounded-xl bg-[#090910] border border-[#2a2a3e] px-3.5 py-2.5 text-xs text-zinc-100 outline-none focus:border-amber-500/60"
            />
            <button
              type="submit"
              disabled={ascending || !question.trim()}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              {ascending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{ascending ? 'Climbing Pyramid...' : 'Run ra() Ascent'}</span>
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={verifyWithWeb}
              onChange={e => setVerifyWithWeb(e.target.checked)}
              className="rounded border-zinc-600 bg-zinc-900 text-amber-500 cursor-pointer"
            />
            <Search className="w-3.5 h-3.5 text-amber-400" />
            <span>Verify Claims with Web Search (required for Established grade)</span>
          </label>
        </form>

        {notice && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-center gap-2 ${
              notice.kind === 'ok'
                ? 'border-emerald-800/70 bg-emerald-950/35 text-emerald-200'
                : 'border-red-800/70 bg-red-950/35 text-red-200'
            }`}
          >
            {notice.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}
      </section>

      {/* Pyramid Layer Stack (Top Capstone Narrowest -> Bottom Foundation Widest) */}
      <div className="space-y-4 flex flex-col items-center">
        {/* Layer 5: CAPSTONE (Narrowest Apex) */}
        <section className="w-full lg:w-[68%] rounded-2xl border border-amber-500/40 bg-[#100e17] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-500/20">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-300 font-semibold">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>5. Capstone · Unified Voice</span>
            </div>
            {result && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400 tabular-nums">
                <span>Model: {result.modelUsed}</span>
                <span>·</span>
                <span>Retries: {result.retriesUsed}</span>
                <span>·</span>
                <span>{result.webGroundingUsed ? 'Web Grounded' : 'Internal Audit'}</span>
              </div>
            )}
          </div>

          {result ? (
            <div className="space-y-2">
              <div className="text-[11px] font-mono text-zinc-400">
                Query: <span className="text-zinc-200">{result.question}</span>
              </div>
              <div className="text-sm text-zinc-100 leading-relaxed whitespace-pre-wrap">
                {result.capstoneAnswer}
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-400">
              Ask a question above to watch RA climb from Foundation through Alignment, Chambers, and Ascent into one verified Capstone reply.
            </p>
          )}
        </section>

        {/* Layer 4: ASCENT (Claim Grading & Auto-Downgrade Guard) */}
        <section className="w-full lg:w-[78%] rounded-2xl border border-[#29293e] bg-[#0e0e18] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#222234]">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-emerald-300 font-semibold">
              <Scale className="w-4 h-4 text-emerald-400" />
              <span>4. Ascent · Epistemic Claim Grading</span>
            </div>
            {result && (
              <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                {result.claims.length} graded · {result.claims.filter(c => c.downgraded).length} auto-downgraded
              </span>
            )}
          </div>

          {result && result.claims.length > 0 ? (
            <div className="space-y-2.5">
              {result.claims.map((claim, idx) => (
                <div key={idx} className="rounded-xl border border-[#232336] bg-[#090910] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-xs text-zinc-100 leading-relaxed flex-1 min-w-0">{claim.statement}</p>
                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px] uppercase">
                      {claim.downgraded && (
                        <span className="px-2 py-0.5 rounded border border-red-700/60 bg-red-950/40 text-red-300 line-through">
                          {claim.requestedGrade}
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded border font-semibold ${GRADE_STYLE[claim.finalGrade]}`}>
                        {claim.finalGrade}
                      </span>
                    </div>
                  </div>

                  {claim.downgraded && claim.downgradeReason && (
                    <div className="text-[11px] text-amber-300 bg-amber-950/30 border border-amber-700/40 rounded-lg px-2.5 py-1.5">
                      {claim.downgradeReason}
                    </div>
                  )}

                  {claim.sources.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {claim.sources.map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span className="truncate max-w-[260px]">{src.title || src.url}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500">
              Ascent grades every factual claim as Established (cited), Probable, or Speculative and automatically downgrades uncited Established claims.
            </p>
          )}
        </section>

        {/* Layer 3: CHAMBERS (5 Specialist Deliberation Chambers) */}
        <section className="w-full lg:w-[86%] rounded-2xl border border-[#29293e] bg-[#0e0e18] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#222234]">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-purple-300 font-semibold">
              <Landmark className="w-4 h-4 text-purple-400" />
              <span>3. Chambers · Five Internal Councils</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {CHAMBER_LABELS.map(label => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setActiveChamber(label)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition ${
                    activeChamber === label
                      ? 'bg-purple-500 text-black font-semibold'
                      : 'bg-[#141422] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {selectedChamberReport ? (
            <div className="rounded-xl border border-[#232336] bg-[#090910] p-4 space-y-2">
              <div className="text-xs font-semibold text-purple-300">{selectedChamberReport.chamber} Chamber</div>
              <p className="text-xs text-zinc-200 leading-relaxed">{selectedChamberReport.perspective}</p>
              <div className="text-[11px] text-zinc-400 pt-1 border-t border-zinc-800/70">
                Key Claim: <span className="text-zinc-200">{selectedChamberReport.keyClaim}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">
              Architect, Historian, Poet, Skeptic, and Strategist each examine the question independently before Ascent merges their findings.
            </p>
          )}
        </section>

        {/* Layer 2: ALIGNMENT (Directional Lead Face + 3 Auditors) */}
        <section className="w-full lg:w-[93%] rounded-2xl border border-[#29293e] bg-[#0e0e18] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#222234]">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-sky-300 font-semibold">
              <Compass className="w-4 h-4 text-sky-400" />
              <span>2. Alignment · Directional Lead Face &amp; Auditors</span>
            </div>
            {result && (
              <span className="text-xs font-mono text-sky-300 font-semibold">
                Lead Face: {result.leadFace} · Auditors: {result.auditorFaces.join(', ')}
              </span>
            )}
          </div>

          {result ? (
            <p className="text-xs text-zinc-300 leading-relaxed">{result.alignmentReason}</p>
          ) : (
            <p className="text-xs text-zinc-500">
              Selects North (Structure &amp; Code), East (Lore &amp; History), South (Emotion &amp; Story), or West (Strategy &amp; Skepticism), turning the other three faces into auditors.
            </p>
          )}
        </section>

        {/* Layer 1: FOUNDATION (Widest Base — Identity, Locked Rules, Geometry, Memory, Stone) */}
        <section className="w-full rounded-2xl border border-[#29293e] bg-[#0e0e18] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#222234]">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-400 font-semibold">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>1. Foundation · Identity, Locked Rules, Memory &amp; Hash-Chained Stone</span>
            </div>
            <button
              type="button"
              onClick={() => void handleVerifyStone()}
              disabled={verifyingStone}
              className="px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {verifyingStone ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />}
              <span>Verify Stone Integrity</span>
            </button>
          </div>

          {stoneCheckMsg && (
            <div className="rounded-lg border border-emerald-800/60 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200 font-mono">
              {stoneCheckMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[#232336] bg-[#090910] p-4 space-y-2.5">
              <div className="text-xs font-semibold text-zinc-100">Core Identity &amp; Pyramid Geometry</div>
              <p className="text-xs text-zinc-300 leading-relaxed">{state.identity}</p>
              <div className="space-y-1 pt-2 border-t border-zinc-800/80">
                <div className="text-[11px] font-mono text-amber-400 uppercase">Locked Constitutional Rules</div>
                <ul className="space-y-1 text-xs text-zinc-300">
                  {state.lockedRules.map((rule, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Lock className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Editable Foundation Memory */}
            <div className="rounded-xl border border-[#232336] bg-[#090910] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-100">
                  Foundation Memory ({state.memories.length})
                </span>
                {!isAdmin && (
                  <span className="text-[10px] font-mono text-zinc-500">Admin required to edit/erase</span>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {state.memories.map(mem => (
                  <div key={mem.id} className="rounded-lg border border-zinc-800 bg-[#0d0d16] p-2.5 space-y-1">
                    {editingMem?.id === mem.id ? (
                      <form onSubmit={handleSaveEditMemory} className="space-y-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={e => setEditTitle(e.target.value)}
                          className="w-full rounded bg-[#090910] border border-zinc-700 px-2 py-1 text-xs text-zinc-100"
                        />
                        <textarea
                          rows={2}
                          value={editContent}
                          onChange={e => setEditContent(e.target.value)}
                          className="w-full rounded bg-[#090910] border border-zinc-700 px-2 py-1 text-xs text-zinc-100 resize-none"
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="submit"
                            disabled={savingMem}
                            className="px-2.5 py-1 rounded bg-amber-500 text-black text-[11px] font-semibold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMem(null)}
                            className="px-2.5 py-1 rounded bg-zinc-800 text-zinc-300 text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-amber-300">{mem.title}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            {mem.lockedRule && (
                              <span className="text-[10px] font-mono text-zinc-500 px-1.5 py-0.5 rounded bg-zinc-900">
                                Locked
                              </span>
                            )}
                            {isAdmin && !mem.lockedRule && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMem(mem);
                                    setEditTitle(mem.title);
                                    setEditContent(mem.content);
                                  }}
                                  className="p-1 text-zinc-400 hover:text-amber-300 cursor-pointer"
                                  title="Edit memory"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleEraseMemory(mem)}
                                  className="p-1 text-zinc-400 hover:text-red-400 cursor-pointer"
                                  title="Erase memory"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        <p className="text-[11px] text-zinc-300 leading-relaxed">{mem.content}</p>
                      </>
                    )}
                  </div>
                ))}
              </div>

              {isAdmin && (
                <form onSubmit={handleAddMemory} className="pt-2 border-t border-zinc-800 space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={memTitle}
                      onChange={e => setMemTitle(e.target.value)}
                      placeholder="Memory title..."
                      className="flex-1 rounded-lg bg-[#0d0d16] border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingMem || !memTitle.trim() || !memContent.trim()}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={memContent}
                    onChange={e => setMemContent(e.target.value)}
                    placeholder="Truth, premise, or invariant to keep in Foundation Memory..."
                    className="w-full rounded-lg bg-[#0d0d16] border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                  />
                </form>
              )}
            </div>
          </div>

          {/* Append-Only Hash-Chained Stone Log */}
          <div className="rounded-xl border border-[#232336] bg-[#090910] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <ScrollText className="w-4 h-4 text-amber-400" />
                <span>Append-Only Stone Log ({state.stoneLog.length} recent blocks)</span>
              </div>
              <span className="text-[11px] font-mono text-zinc-500">SHA-256 Hash-Chained</span>
            </div>

            {state.stoneLog.length === 0 ? (
              <p className="text-xs text-zinc-500">No stone blocks sealed yet. Run your first ra() ascent above.</p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {state.stoneLog.map(block => (
                  <div key={block.id} className="rounded-lg border border-zinc-800 bg-[#0d0d16] p-2.5 text-[11px] space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                      <span className="text-amber-300 font-semibold">
                        Stone #{block.index} · {block.leadFace} Lead
                      </span>
                      <span className="text-zinc-500 tabular-nums">
                        {new Date(block.timestamp).toLocaleTimeString()} · Est:{block.establishedCount} · Downgraded:{block.downgradedCount}
                      </span>
                    </div>
                    <div className="text-zinc-200">{block.question}</div>
                    <div className="font-mono text-[10px] text-zinc-500 truncate">
                      Hash: {block.hash} (prev: {block.prevHash.slice(0, 12)}…)
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

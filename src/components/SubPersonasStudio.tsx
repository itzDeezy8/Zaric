import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Sparkles,
  Download,
  Plus,
  Trash2,
  Check,
  Loader2,
  MessageCircle,
  X,
  Compass,
  BookOpen,
  Brain,
  Zap,
  Globe,
  Play,
} from 'lucide-react';
import { api } from '../api.js';
import {
  PersonaAutonomousMindState,
  PersonaAutonomyFleetSummary,
  SubPersonaGroup,
  SubPersonaProfile,
} from '../types.js';
import { CharacterPortrait } from './CharacterPortrait.js';

const GROUP_LABELS: Record<SubPersonaGroup, string> = {
  core: 'Core Leads',
  the_seven: 'The Seven',
  malakais_crew: "Malakai's Eight",
  companion: 'Companions',
  custom: 'Custom Cast',
};

export const SubPersonasStudio: React.FC = () => {
  const [personas, setPersonas] = useState<SubPersonaProfile[]>([]);
  const [activeId, setActiveId] = useState<string>('zaric');
  const [activeGroup, setActiveGroup] = useState<SubPersonaGroup | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newElement, setNewElement] = useState('');
  const [newStyle, setNewStyle] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [creating, setCreating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Autonomous Sub-Personas Background AI & Ra World Expansion state
  const [autonomySummary, setAutonomySummary] = useState<PersonaAutonomyFleetSummary | null>(null);
  const [togglingAutonomy, setTogglingAutonomy] = useState(false);
  const [deployingAll, setDeployingAll] = useState(false);
  const [tickingPersonaId, setTickingPersonaId] = useState<string | null>(null);
  const [journalPersonaId, setJournalPersonaId] = useState<string | null>(null);

  const loadPersonas = async () => {
    setLoading(true);
    try {
      const [res, autoRes] = await Promise.all([
        api.getPersonas(),
        api.getPersonaAutonomyStatus().catch(() => null),
      ]);
      setPersonas(res.personas || []);
      setActiveId(res.activePersonaId || 'zaric');
      if (autoRes?.summary) {
        setAutonomySummary(autoRes.summary);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPersonas();
  }, []);

  const autonomyById = useMemo(() => {
    const map = new Map<string, PersonaAutonomousMindState>();
    for (const item of autonomySummary?.personas || []) {
      map.set(item.personaId, item);
    }
    return map;
  }, [autonomySummary]);

  const filtered = useMemo(() => {
    if (activeGroup === 'all') return personas;
    return personas.filter(p => p.group === activeGroup);
  }, [personas, activeGroup]);

  const handleActivate = async (id: string) => {
    setActivatingId(id);
    setStatusMsg(null);
    try {
      const res = await api.activatePersona(id);
      setActiveId(res.activePersonaId);
      setPersonas(res.personas);
      const autoRes = await api.getPersonaAutonomyStatus().catch(() => null);
      if (autoRes?.summary) setAutonomySummary(autoRes.summary);
      setStatusMsg(`Zaric is now speaking as ${res.activePersona.name}.`);
    } catch {
      // ignore
    } finally {
      setActivatingId(null);
    }
  };

  const handleToggleAutonomy = async () => {
    if (togglingAutonomy) return;
    setTogglingAutonomy(true);
    setStatusMsg(null);
    try {
      const next = !(autonomySummary?.enabled ?? true);
      const res = await api.togglePersonaAutonomy(next);
      setAutonomySummary(res.summary);
      setStatusMsg(
        next
          ? 'Autonomous Sub-Persona Background AI enabled — non-active cast members will keep learning & expanding Ra’s World.'
          : 'Autonomous Sub-Persona Background AI paused.'
      );
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not toggle Sub-Persona autonomy.');
    } finally {
      setTogglingAutonomy(false);
    }
  };

  const handleDeployAll = async () => {
    if (deployingAll) return;
    setDeployingAll(true);
    setStatusMsg(null);
    try {
      const res = await api.deployAllPersonasToRaWorld();
      setAutonomySummary(res.summary);
      setStatusMsg(
        `Deployed ${res.deployedCount} sub-personas to live & expand Ra’s World${
          res.failedCount > 0 ? ` (${res.failedCount} skipped)` : ''
        }.`
      );
    } catch (err: any) {
      setStatusMsg(err?.message || 'Failed to deploy sub-persona fleet.');
    } finally {
      setDeployingAll(false);
    }
  };

  const handleTriggerPersonaTick = async (personaId: string) => {
    if (tickingPersonaId) return;
    setTickingPersonaId(personaId);
    setStatusMsg(null);
    try {
      const res = await api.triggerPersonaAutonomyTick(personaId, true);
      setAutonomySummary(res.summary);
      const expansion = res.personaState.lastExpansionTitle
        ? ` · Expanded Ra’s World with "${res.personaState.lastExpansionTitle}"`
        : '';
      setStatusMsg(
        `${res.personaState.name} completed a free-will learning cycle in ${res.personaState.currentZoneInRa}${expansion}.`
      );
    } catch (err: any) {
      setStatusMsg(err?.message || 'Sub-persona learning cycle failed.');
    } finally {
      setTickingPersonaId(null);
    }
  };

  const handleExportRig = async (persona: SubPersonaProfile) => {
    try {
      const res = await api.exportGamePcRig(persona.id);
      const blob = new Blob([JSON.stringify(res.rig, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${persona.id}-game-pc-rig.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setStatusMsg(`Exported Game PC rig JSON for ${persona.name}.`);
    } catch {
      // ignore
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await api.deletePersona(id);
      setPersonas(res.personas);
      setActiveId(res.activePersonaId);
      setConfirmDeleteId(null);
    } catch {
      // ignore
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await api.savePersona({
        name: newName.trim(),
        title: newTitle.trim() || 'Original Cast',
        group: 'custom',
        element: newElement.trim() || 'Aether',
        speakingStyle: newStyle.trim() || 'Direct, vivid, grounded',
        summary: newSummary.trim() || 'Custom story character persona.',
      });
      setPersonas(res.personas);
      setShowCreate(false);
      setNewName('');
      setNewTitle('');
      setNewElement('');
      setNewStyle('');
      setNewSummary('');
      setStatusMsg(`Created character persona: ${res.persona.name}`);
    } catch {
      // ignore
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#242436] bg-[#0e0e17] p-5">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>Sub-Personas &amp; Story Cast</span>
          </div>
          <h2 className="text-lg font-semibold text-zinc-100 mt-1">
            Switch Active Voice &amp; Export Game PC Rigs
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Activate any character from the story cast so Zaric speaks in their voice in Chat and Voice, or export their structured Game PC rig.
          </p>
        </div>

        <button
          onClick={() => setShowCreate(v => !v)}
          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          {showCreate ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{showCreate ? 'Close' : 'New Sub-Persona'}</span>
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-950/35 border border-emerald-700/40 px-3.5 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Autonomous Background Fleet Control Banner */}
      <div className="rounded-2xl border border-cyan-500/30 bg-[#0d1018] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-cyan-300">
            <Brain className="w-3.5 h-3.5 shrink-0" />
            <span>AUTONOMOUS FREE-WILL SUB-PERSONAS</span>
            <span className="text-zinc-500">·</span>
            <span className={autonomySummary?.enabled ? 'text-emerald-400' : 'text-zinc-400'}>
              {autonomySummary?.enabled ? 'Background AI Active' : 'Paused'}
            </span>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            When not acting as the main chatbot, every sub-persona lives freely in Ra’s virtual world, studies from their Book One memory in Zaric, and uses their abilities to build &amp; expand the world.
          </p>
          {autonomySummary && (
            <div className="text-[11px] font-mono tabular-nums text-zinc-400 pt-0.5">
              Cycles: <span className="text-zinc-200">{autonomySummary.totalCyclesRun}</span> · World Expansions:{' '}
              <span className="text-amber-300">{autonomySummary.totalWorldExpansions}</span> · Interval:{' '}
              <span className="text-zinc-200">{autonomySummary.intervalSec}s</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleToggleAutonomy()}
            disabled={togglingAutonomy}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 ${
              autonomySummary?.enabled
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-[#161622] border-[#2b2b40] text-zinc-300 hover:text-white'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{autonomySummary?.enabled ? 'Background AI: ON' : 'Background AI: OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDeployAll()}
            disabled={deployingAll}
            className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            {deployingAll ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Globe className="w-3.5 h-3.5" />
            )}
            <span>{deployingAll ? 'Deploying Fleet...' : 'Deploy All to Live & Expand Ra’s World'}</span>
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-amber-500/40 bg-[#0e0e17] p-5 space-y-3"
        >
          <div className="text-xs font-semibold text-amber-300">Create Custom Sub-Persona</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="Character Name"
              className="rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
            />
            <input
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              placeholder="Title / Faction Role"
              className="rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
            />
            <input
              type="text"
              value={newElement}
              onChange={e => setNewElement(e.target.value)}
              placeholder="Element / Power"
              className="rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
            />
          </div>
          <input
            type="text"
            value={newStyle}
            onChange={e => setNewStyle(e.target.value)}
            placeholder="Speaking style & cadence..."
            className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
          />
          <textarea
            value={newSummary}
            onChange={e => setNewSummary(e.target.value)}
            rows={2}
            placeholder="Summary & core motivation..."
            className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
          />
          <button
            type="submit"
            disabled={creating}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs cursor-pointer"
          >
            {creating ? 'Saving...' : 'Save Sub-Persona'}
          </button>
        </form>
      )}

      {/* Group Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(['all', 'core', 'the_seven', 'malakais_crew', 'companion', 'custom'] as const).map(grp => (
          <button
            key={grp}
            onClick={() => setActiveGroup(grp)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
              activeGroup === grp
                ? 'bg-amber-500 text-black font-semibold'
                : 'bg-[#12121e] border border-[#252538] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {grp === 'all' ? `All (${personas.length})` : GROUP_LABELS[grp]}
          </button>
        ))}
      </div>

      {loading && personas.length === 0 ? (
        <div className="text-xs text-zinc-400 font-mono py-6">Loading character cast...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(persona => {
            const isActive = persona.id === activeId;
            const autoState = autonomyById.get(persona.id);
            const isTicking = tickingPersonaId === persona.id;
            return (
              <div
                key={persona.id}
                className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition ${
                  isActive
                    ? 'bg-amber-500/10 border-amber-500/60'
                    : 'bg-[#0e0e17] border-[#242436] hover:border-[#34344f]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <CharacterPortrait
                      name={persona.name}
                      src={persona.image || `/api/book-series/art/anchor_${persona.id}.jpg`}
                      accentHex={persona.accentHex}
                      size="lg"
                      roundedClass="rounded-xl"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-zinc-100 truncate">
                          {persona.name}
                        </h3>
                        {isActive && (
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500 text-black font-semibold shrink-0">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-amber-300 truncate">{persona.title}</div>
                      <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                        {persona.species} · {persona.element}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-300 leading-relaxed line-clamp-3">
                    {persona.summary}
                  </p>

                  {autoState && (
                    <div className="rounded-xl bg-[#090910] border border-[#222234] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span className="text-cyan-300 truncate inline-flex items-center gap-1">
                          <Compass className="w-3 h-3 shrink-0" />
                          <span>{autoState.currentZoneInRa}</span>
                        </span>
                        <span className="text-amber-300 tabular-nums shrink-0">
                          Lv.{autoState.autonomyLevel} · {autoState.worldExpansionsCount} built
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-cyan-400 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(8, autoState.autonomyLevel))}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-zinc-400 line-clamp-2">
                        {autoState.lastLearnedInsight || autoState.currentActivity}
                      </div>
                    </div>
                  )}

                  {persona.dialogueSample && (
                    <div className="rounded-xl bg-[#131320] border border-[#242436] px-3 py-2 text-[11px] italic text-zinc-300">
                      “{persona.dialogueSample}”
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-2 border-t border-[#1e1e30]">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => void handleActivate(persona.id)}
                      disabled={activatingId === persona.id || isActive}
                      className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        isActive
                          ? 'bg-[#1a1a28] text-amber-300 border border-amber-500/40'
                          : 'bg-amber-500 hover:bg-amber-400 text-black'
                      }`}
                    >
                      {activatingId === persona.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isActive ? (
                        <Sparkles className="w-3.5 h-3.5" />
                      ) : (
                        <MessageCircle className="w-3.5 h-3.5" />
                      )}
                      <span>{isActive ? 'Speaking Now' : 'Speak as Character'}</span>
                    </button>

                    <button
                      onClick={() => void handleExportRig(persona)}
                      className="p-2 rounded-xl bg-[#151522] hover:bg-[#1e1e30] border border-[#2a2a40] text-zinc-300 hover:text-white cursor-pointer"
                      title="Export Game PC Rig JSON"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    {persona.isCustom &&
                      (confirmDeleteId === persona.id ? (
                        <button
                          onClick={() => void handleDelete(persona.id)}
                          className="px-2.5 py-2 rounded-xl bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(persona.id)}
                          className="p-2 rounded-xl bg-[#151522] hover:bg-red-950/50 border border-[#2a2a40] text-zinc-400 hover:text-red-300 cursor-pointer"
                          title="Delete custom persona"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleTriggerPersonaTick(persona.id)}
                      disabled={Boolean(tickingPersonaId)}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#141422] hover:bg-[#1c1c30] border border-[#27273d] text-[11px] font-medium text-cyan-300 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isTicking ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                      <span>{isTicking ? 'Expanding...' : 'Learn & Expand World'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setJournalPersonaId(persona.id)}
                      className="py-1.5 px-2.5 rounded-lg bg-[#141422] hover:bg-[#1c1c30] border border-[#27273d] text-[11px] font-medium text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3 text-amber-400" />
                      <span>Journal &amp; Growth</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Journal & Growth Modal */}
      {journalPersonaId && (() => {
        const persona = personas.find(p => p.id === journalPersonaId);
        const autoState = autonomyById.get(journalPersonaId);
        return (
          <div className="fixed inset-0 z-50 bg-[#05050a]/90 flex items-center justify-center p-4">
            <div className="bg-[#111118] border border-[#2a2a3b] rounded-2xl max-w-2xl w-full max-h-[82vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232331] bg-[#0c0c14]">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {persona?.name || journalPersonaId} — Free-Will Journal &amp; Book Growth
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    {autoState
                      ? `${autoState.currentZoneInRa} · Mood: ${autoState.freeWillMood} · Book Anchors: ${autoState.bookAnchorsCount} · Zaric Memories Linked: ${autoState.zaricMemoriesLinkedCount}`
                      : 'Loading autonomous state...'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setJournalPersonaId(null)}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                {autoState && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-[#090910] border border-[#232331] p-3 space-y-1">
                      <div className="text-[10px] font-mono uppercase text-cyan-300">Learned Skills</div>
                      <div className="text-zinc-300">
                        {autoState.learnedSkills.length > 0
                          ? autoState.learnedSkills.join(' · ')
                          : 'Developing initial abilities in Ra’s world'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#090910] border border-[#232331] p-3 space-y-1">
                      <div className="text-[10px] font-mono uppercase text-amber-300">Evolved Traits</div>
                      <div className="text-zinc-300">
                        {autoState.evolvedTraits.length > 0
                          ? autoState.evolvedTraits.join(' · ')
                          : 'Rooted in Book One canon'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="text-xs font-semibold text-zinc-200">Personal Growth Journal</div>
                  {!autoState || autoState.personalJournal.length === 0 ? (
                    <div className="text-xs text-zinc-400 py-4 text-center border border-dashed border-[#262638] rounded-xl">
                      No autonomous journal entries recorded yet. Click &ldquo;Learn &amp; Expand World&rdquo; on this character to trigger a live cycle.
                    </div>
                  ) : (
                    autoState.personalJournal.map(entry => (
                      <div
                        key={entry.id}
                        className="rounded-xl bg-[#090910] border border-[#232331] p-3.5 space-y-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="text-amber-300 font-semibold">
                            Cycle #{entry.cycleNumber} · {entry.zoneInRa}
                          </span>
                          <span className="text-zinc-500">
                            {new Date(entry.timestamp).toLocaleTimeString()}
                          </span>
                        </div>
                        <div className="text-cyan-300 font-medium">Ability: {entry.abilityUsed}</div>
                        <p className="text-zinc-200 leading-relaxed">{entry.thought}</p>
                        <p className="text-zinc-400 text-[11px]">
                          <strong className="text-zinc-300">Learned:</strong> {entry.learnedInsight}
                        </p>
                        {entry.worldExpansionTitle && (
                          <div className="text-[11px] text-emerald-300">
                            Expanded Ra’s World: <strong>{entry.worldExpansionTitle}</strong>
                          </div>
                        )}
                        <div className="text-[10px] text-zinc-500">
                          Book Anchor: {entry.bookMemoryAnchor}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

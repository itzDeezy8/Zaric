import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  Copy,
  Check,
  Feather,
  Flame,
  Layers,
  MessageSquare,
  Plus,
  Save,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  BOOK_ONE_PARTS,
  CORE_CHARACTERS,
  FERROTHYN_ABILITIES,
  FUTURE_BOOK_SEEDS,
  MALAKAIS_EIGHT,
  SAGA_BOOK_META,
  SAGA_REALMS,
  SAGA_SPECIES,
  SagaCharacterProfile,
  THE_SEVEN,
  ZARIC_FIVE_POINTS,
  ZARIC_POWER_PROGRESSION,
} from '../data/sagaBible.js';
import { api } from '../api.js';
import { CreativeDraft, CreativeGenre } from '../types.js';

export type SagaSubTab = 'codex' | 'factions' | 'drafter';

interface SagaStudioViewProps {
  subTab?: SagaSubTab;
  onSubTabChange?: (sub: SagaSubTab) => void;
  onDiscussInChat?: (prompt: string) => void;
}

type PovVoice = 'Zaric' | 'Marina' | 'Malakai Interlude';
type DraftStyleChoice = 'Lyrical Free Verse' | 'Action Beat' | 'Prose Scene';

const STYLE_TO_GENRE: Record<DraftStyleChoice, { genre: CreativeGenre; formatOption: string }> = {
  'Lyrical Free Verse': { genre: 'poetry', formatOption: 'Lyrical Free Verse' },
  'Action Beat': { genre: 'poetry', formatOption: 'Short Punchy Battle Beat' },
  'Prose Scene': { genre: 'book', formatOption: 'Novel Chapter Scene' },
};

const QUICK_SCENE_PROMPTS: Array<{
  label: string;
  part: string;
  pov: PovVoice;
  style: DraftStyleChoice;
  prompt: string;
}> = [
  {
    label: 'Porch Light & Red Clay (Part I)',
    part: 'Part I',
    pov: 'Zaric',
    style: 'Lyrical Free Verse',
    prompt:
      'Open on a humid Mississippi evening where church hymns carry across the yard and Zaric feels static under his knuckles before his speed first breaks loose.',
  },
  {
    label: 'Ferrothyn & Conductive Iron (Part II)',
    part: 'Part II',
    pov: 'Zaric',
    style: 'Action Beat',
    prompt:
      'Write the first sparring beat where Ferrothyn forges conductive iron rods from his own scales so Zaric can aim raw galaxy-purple lightning without tearing the field apart.',
  },
  {
    label: 'The River Elder’s Warning (Part I/II)',
    part: 'Part II',
    pov: 'Marina',
    style: 'Lyrical Free Verse',
    prompt:
      'Marina stands by the southern river reading a fresh tear between realms, remembering three centuries of exile and seeing the unscripted weight resting on Zaric.',
  },
  {
    label: 'Split Second in the Dark (Part II)',
    part: 'Part II',
    pov: 'Malakai Interlude',
    style: 'Prose Scene',
    prompt:
      'Malakai watches Zaric train from across the clearing, feeling Chronoveth flicker out of sync beside him as love curdled into resentment pushes him toward fear and power.',
  },
];

export const SagaStudioView: React.FC<SagaStudioViewProps> = ({
  subTab: controlledSubTab,
  onSubTabChange,
  onDiscussInChat,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<SagaSubTab>(controlledSubTab || 'codex');
  const activeSubTab = controlledSubTab || internalSubTab;

  const setSubTab = (next: SagaSubTab) => {
    setInternalSubTab(next);
    onSubTabChange?.(next);
  };

  const [selectedCharacter, setSelectedCharacter] = useState<SagaCharacterProfile | null>(null);

  // Scene & Free-Verse Drafter state
  const [selectedPart, setSelectedPart] = useState<string>('Part I');
  const [selectedPov, setSelectedPov] = useState<PovVoice>('Zaric');
  const [selectedStyle, setSelectedStyle] = useState<DraftStyleChoice>('Lyrical Free Verse');
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [scenePrompt, setScenePrompt] = useState<string>(QUICK_SCENE_PROMPTS[0].prompt);
  const [drafts, setDrafts] = useState<CreativeDraft[]>([]);
  const [activeDraft, setActiveDraft] = useState<CreativeDraft | null>(null);
  const [editorTitle, setEditorTitle] = useState<string>('');
  const [editorContent, setEditorContent] = useState<string>('');
  const [loadingDrafts, setLoadingDrafts] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [savingDraft, setSavingDraft] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [drafterNotice, setDrafterNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    void loadDrafts();
  }, []);

  const loadDrafts = async () => {
    setLoadingDrafts(true);
    try {
      const res = await api.getCreativeProfiles();
      const sorted = [...(res.drafts || [])].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      setDrafts(sorted);
      if (sorted.length > 0 && !activeDraft) {
        setActiveDraft(sorted[0]);
        setEditorTitle(sorted[0].title);
        setEditorContent(sorted[0].content);
      }
    } catch {
      // ignore initial offline fetch error
    } finally {
      setLoadingDrafts(false);
    }
  };

  const handleSelectDraft = (draft: CreativeDraft) => {
    setActiveDraft(draft);
    setEditorTitle(draft.title);
    setEditorContent(draft.content);
    setDrafterNotice(null);
  };

  const handleGenerateScene = async () => {
    if (!scenePrompt.trim() || generating) return;
    setGenerating(true);
    setDrafterNotice(null);
    try {
      const cfg = STYLE_TO_GENRE[selectedStyle];
      const partMeta = BOOK_ONE_PARTS.find(p => p.partLabel === selectedPart);
      const compiledPrompt = [
        `Book: "Where Lightning Learns to Stay" — Book One`,
        `Section: ${selectedPart}${partMeta ? ` ("${partMeta.title}")` : ''}`,
        `POV Voice: ${selectedPov}`,
        `Format & Cadence: ${selectedStyle} (honor the canon: lyrical free verse by default, short punchy lines in battle beats; keep Book Two/Three reveals unresolved).`,
        `Scene Direction: ${scenePrompt.trim()}`,
      ].join('\n');

      const res = await api.generateCreativeDraft({
        genre: cfg.genre,
        formatOption: cfg.formatOption,
        title:
          draftTitle.trim() ||
          `${selectedPart} — ${selectedPov} (${selectedStyle})`,
        prompt: compiledPrompt,
      });

      setDrafts(prev => [res.draft, ...prev.filter(d => d.id !== res.draft.id)]);
      setActiveDraft(res.draft);
      setEditorTitle(res.draft.title);
      setEditorContent(res.draft.content);
      setDrafterNotice({ kind: 'ok', text: 'Draft generated and saved to your Book One library.' });
    } catch (err: any) {
      setDrafterNotice({
        kind: 'err',
        text: err?.message || 'Could not generate scene draft right now.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEditedDraft = async () => {
    if (!activeDraft || savingDraft) return;
    setSavingDraft(true);
    setDrafterNotice(null);
    try {
      const res = await api.updateCreativeDraft(activeDraft.id, {
        title: editorTitle.trim() || activeDraft.title,
        content: editorContent,
        learnFromEdit: true,
      });
      setDrafts(prev => prev.map(d => (d.id === res.draft.id ? res.draft : d)));
      setActiveDraft(res.draft);
      setDrafterNotice({
        kind: 'ok',
        text: res.learnedSummary || 'Saved draft and updated Zaric’s writing cadence profile.',
      });
    } catch (err: any) {
      setDrafterNotice({
        kind: 'err',
        text: err?.message || 'Failed to save draft changes.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDeleteDraft = async (id: string) => {
    try {
      await api.deleteCreativeDraft(id);
      const next = drafts.filter(d => d.id !== id);
      setDrafts(next);
      if (activeDraft?.id === id) {
        if (next[0]) {
          handleSelectDraft(next[0]);
        } else {
          setActiveDraft(null);
          setEditorTitle('');
          setEditorContent('');
        }
      }
    } catch {
      // ignore
    }
  };

  const handleCopyDraft = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#08080c]">
      {/* Sub-navigation bar */}
      <div className="border-b border-[#1f1f2e] bg-[#0a0a10] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="inline-flex rounded-xl bg-[#07070b] border border-[#222232] p-1 gap-1">
          <button
            onClick={() => setSubTab('codex')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
              activeSubTab === 'codex'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Codex &amp; Characters</span>
          </button>

          <button
            onClick={() => setSubTab('factions')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
              activeSubTab === 'factions'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            <span>The Seven &amp; Eight</span>
          </button>

          <button
            onClick={() => setSubTab('drafter')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
              activeSubTab === 'drafter'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Feather className="w-3.5 h-3.5" />
            <span>Book One &amp; Drafter</span>
          </button>
        </div>

        <span className="hidden md:inline text-xs text-zinc-500">
          Series Bible · {SAGA_BOOK_META.title} · {SAGA_BOOK_META.bookNumber}
        </span>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-8">
          {/* TAB 1: CODEX & CHARACTERS */}
          {activeSubTab === 'codex' && (
            <>
              {/* Hero Showcase */}
              <section className="rounded-2xl overflow-hidden border border-[#252538] bg-[#0e0e18] grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                      Series Bible · Book One
                    </div>
                    <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-100 [text-wrap:balance]">
                      {SAGA_BOOK_META.title}
                    </h1>
                    <p className="text-sm text-zinc-300 leading-relaxed max-w-2xl">
                      {SAGA_BOOK_META.premise}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() => setSubTab('drafter')}
                      className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
                    >
                      <Feather className="w-3.5 h-3.5" />
                      <span>Open Scene Drafter</span>
                    </button>

                    {onDiscussInChat && (
                      <button
                        onClick={() =>
                          onDiscussInChat(
                            'Help me outline the opening chapter of Part I of Where Lightning Learns to Stay in Zaric’s voice.'
                          )
                        }
                        className="px-4 py-2.5 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                        <span>Co-Write in Chat</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-full bg-[#12101d] border-t lg:border-t-0 lg:border-l border-[#252538]">
                  <img
                    src={SAGA_BOOK_META.heroImage}
                    alt="Zaric channeling galaxy-purple lightning on a rural Mississippi road"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0e0e18] via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#0e0e18]/60 lg:via-transparent lg:to-transparent pointer-events-none" />
                </div>
              </section>

              {/* Prophecy Twist & Moral Code */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    <Sparkles className="w-4 h-4" />
                    <span>The Prophecy Twist</span>
                  </div>
                  <p className="text-sm text-zinc-300 leading-relaxed">
                    {SAGA_BOOK_META.prophecyTwist}
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#1e1e2d]">
                    <div className="rounded-xl bg-[#141421] border border-[#252538] p-3.5 space-y-1">
                      <div className="text-[11px] font-mono text-zinc-400 uppercase">
                        Public Scripture
                      </div>
                      <div className="text-sm font-semibold text-zinc-100">Solene · Light</div>
                      <div className="text-xs text-zinc-400">
                        Lineage-blessed; honored by statues.
                      </div>
                    </div>
                    <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-3.5 space-y-1">
                      <div className="text-[11px] font-mono text-amber-300 uppercase">
                        Unscripted Truth
                      </div>
                      <div className="text-sm font-semibold text-zinc-100">Zaric · Lightning</div>
                      <div className="text-xs text-zinc-300">
                        Blood-marked personally by Ra-Sekhem.
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                      <Shield className="w-4 h-4" />
                      <span>Zaric’s Five Points</span>
                    </div>
                    <span className="text-xs text-zinc-500">Moral code forged at home</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {ZARIC_FIVE_POINTS.map(point => (
                      <div
                        key={point.number}
                        className="rounded-xl bg-[#13131f] border border-[#232336] p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-zinc-100">{point.name}</span>
                          <span className="text-xs font-mono tabular-nums text-amber-400">
                            0{point.number}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{point.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Ferrothyn & Power Progression */}
              <section className="rounded-2xl border border-[#242436] bg-[#0e0e17] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-5 relative min-h-[220px] bg-[#12101d] border-b lg:border-b-0 lg:border-r border-[#242436]">
                  <img
                    src={SAGA_BOOK_META.ferrothynImage}
                    alt="Ferrothyn, iron-scaled dragon with pure light orbs and conductive spires"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="lg:col-span-7 p-6 space-y-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                        <Flame className="w-4 h-4" />
                        <span>Ferrothyn · Standing Iron Dragon</span>
                      </div>
                      <span className="text-xs text-zinc-500">Shrinks inside · Speaks over time</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {FERROTHYN_ABILITIES.map(ab => (
                        <div
                          key={ab.name}
                          className="rounded-xl bg-[#13131f] border border-[#232336] p-3.5 space-y-1"
                        >
                          <div className="text-xs font-semibold text-zinc-100">{ab.name}</div>
                          <p className="text-xs text-zinc-400 leading-relaxed">{ab.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#1e1e2e] space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                      <Zap className="w-4 h-4 text-amber-400" />
                      <span>Zaric’s Lightning Arc</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ZARIC_POWER_PROGRESSION.map(step => (
                        <div
                          key={step.stage}
                          className="rounded-xl bg-[#12121d] border border-[#222234] p-3 space-y-1"
                        >
                          <div className="text-[11px] font-mono text-amber-400">{step.stage}</div>
                          <div className="text-xs font-semibold text-zinc-100">{step.title}</div>
                          <p className="text-xs text-zinc-400 leading-relaxed">{step.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Core Character Profiles */}
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100">Core Character Profiles</h2>
                    <p className="text-xs text-zinc-400">
                      Select any character to inspect roots, combat mechanics, familiar bond, and arc.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {CORE_CHARACTERS.map(char => (
                    <button
                      key={char.id}
                      onClick={() => setSelectedCharacter(char)}
                      className="text-left rounded-2xl border border-[#242436] hover:border-amber-500/45 bg-[#0e0e17] hover:bg-[#131320] overflow-hidden flex flex-col transition cursor-pointer group"
                    >
                      {char.image && (
                        <div className="h-44 w-full bg-[#141222] overflow-hidden border-b border-[#222234]">
                          <img
                            src={char.image}
                            alt={char.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition duration-300"
                          />
                        </div>
                      )}
                      <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-base font-semibold text-zinc-100">{char.name}</h3>
                            <span className="text-[11px] font-mono text-amber-400">
                              {char.element.split(' ')[0]}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-400">
                            {char.role} · {char.species}
                          </div>
                          <p className="text-xs text-zinc-300 leading-relaxed">{char.summary}</p>
                        </div>
                        <div className="pt-3 border-t border-[#1e1e2e] flex items-center justify-between text-[11px] text-zinc-400">
                          <span>{char.sinArc}</span>
                          {char.familiar && (
                            <span className="text-amber-300">Familiar: {char.familiar.name}</span>
                          )}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Realms & Species */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    <Compass className="w-4 h-4" />
                    <span>The Three Realms</span>
                  </div>
                  <div className="space-y-3">
                    {SAGA_REALMS.map(realm => (
                      <div
                        key={realm.name}
                        className="rounded-xl bg-[#13131f] border border-[#232336] p-4 space-y-1.5"
                      >
                        <div className="text-sm font-semibold text-zinc-100">{realm.name}</div>
                        <div className="text-[11px] font-mono text-amber-400">{realm.ruler}</div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{realm.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    <Users className="w-4 h-4" />
                    <span>Species &amp; Demon Realm Ranks</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {SAGA_SPECIES.map(sp => (
                      <div
                        key={sp.name}
                        className="rounded-xl bg-[#13131f] border border-[#232336] p-3.5 space-y-1"
                      >
                        <div className="text-xs font-semibold text-zinc-100">{sp.name}</div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{sp.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </>
          )}

          {/* TAB 2: THE SEVEN VS MALAKAI'S EIGHT */}
          {activeSubTab === 'factions' && (
            <section className="space-y-6">
              <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                  Faction &amp; Familiar Architecture
                </div>
                <h2 className="text-xl sm:text-2xl font-semibold text-zinc-100">
                  The Seven vs. Malakai’s Eight
                </h2>
                <p className="text-sm text-zinc-400 max-w-3xl leading-relaxed">
                  Each villain inside Malakai’s Eight is structured to mirror and counter a member of
                  the Seven, turning every sin and element into a personal test—with Kael Nyros
                  crossing between both rosters.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* The Seven */}
                <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#1f1f2f] pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-zinc-100">The Seven</h3>
                      <p className="text-xs text-zinc-400">
                        Mentored by Marina · Elements &amp; Reclaimed Virtues
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-amber-400">07</span>
                  </div>

                  <div className="space-y-3">
                    {THE_SEVEN.map(member => (
                      <div
                        key={member.rank}
                        className="rounded-xl bg-[#13131f] border border-[#232336] p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-mono tabular-nums text-amber-400">
                              0{member.rank}
                            </span>
                            <span className="text-sm font-semibold text-zinc-100 truncate">
                              {member.name}
                            </span>
                            {member.speciesNote && (
                              <span className="text-[11px] text-zinc-400 truncate">
                                · {member.speciesNote}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-medium text-amber-300 shrink-0">
                            {member.element}
                          </span>
                        </div>
                        <div className="text-xs text-zinc-300">
                          Sin → Virtue: <span className="text-zinc-100">{member.sinReclaimed}</span>
                        </div>
                        <div className="text-xs text-zinc-400 pt-1 border-t border-[#1f1f30]">
                          <strong className="text-zinc-200">{member.familiarName}</strong> —{' '}
                          {member.familiarDesc}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Malakai's Eight */}
                <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#1f1f2f] pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-zinc-100">Malakai’s Eight</h3>
                      <p className="text-xs text-zinc-400">
                        Time Realm &amp; Corrupted Ranks · Direct Counters
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-red-400">08</span>
                  </div>

                  <div className="space-y-3">
                    {MALAKAIS_EIGHT.map(villain => (
                      <div
                        key={villain.rank}
                        className="rounded-xl bg-[#13131f] border border-[#232336] p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-mono tabular-nums text-red-400">
                              0{villain.rank}
                            </span>
                            <span className="text-sm font-semibold text-zinc-100 truncate">
                              {villain.name}
                            </span>
                          </div>
                          <span className="text-xs font-medium text-red-300 shrink-0">
                            {villain.power}
                          </span>
                        </div>
                        <div className="text-xs text-zinc-300">
                          {villain.sinCorrupted} ·{' '}
                          <span className="text-zinc-400">Counters {villain.counters}</span>
                        </div>
                        <div className="text-xs text-zinc-400 pt-1 border-t border-[#1f1f30]">
                          <strong className="text-zinc-200">{villain.familiarName}</strong> —{' '}
                          {villain.familiarDesc}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* TAB 3: BOOK ONE OUTLINE & SCENE DRAFTER */}
          {activeSubTab === 'drafter' && (
            <div className="space-y-8">
              {/* Three-Part Structure */}
              <section className="space-y-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                    Book One Narrative Arc
                  </div>
                  <h2 className="text-xl sm:text-2xl font-semibold text-zinc-100 mt-1">
                    Three-Part Story Structure
                  </h2>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {BOOK_ONE_PARTS.map(part => (
                    <div
                      key={part.id}
                      className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-amber-400 uppercase">
                            {part.partLabel}
                          </span>
                          <span className="text-zinc-400">{part.povFocus.join(' · ')}</span>
                        </div>
                        <h3 className="text-base font-semibold text-zinc-100">{part.title}</h3>
                        <p className="text-xs text-zinc-300 leading-relaxed">{part.summary}</p>
                        <ul className="space-y-1.5 pt-2 border-t border-[#1e1e2e]">
                          {part.keyBeats.map((beat, idx) => (
                            <li key={idx} className="text-xs text-zinc-400 leading-relaxed flex gap-2">
                              <span className="text-amber-400 font-mono shrink-0">•</span>
                              <span>{beat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        onClick={() => {
                          setSelectedPart(part.partLabel);
                          setScenePrompt(`Draft a pivotal scene from ${part.partLabel} ("${part.title}") highlighting: ${part.keyBeats[0]}`);
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-xs font-medium text-amber-300 transition cursor-pointer"
                      >
                        Load {part.partLabel} Into Drafter
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              {/* Scene & Free-Verse Drafter */}
              <section className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1f2f] pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                      <Feather className="w-4 h-4" />
                      <span>Scene &amp; Free-Verse Drafter</span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">
                      Lyrical free verse by default, shifting to short punchy lines in battle beats.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setActiveDraft(null);
                      setEditorTitle('');
                      setEditorContent('');
                      setDrafterNotice(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2c2c40] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-amber-400" />
                    <span>New Scene Prompt</span>
                  </button>
                </div>

                {/* Quick Preset Triggers */}
                <div className="flex flex-wrap gap-2">
                  {QUICK_SCENE_PROMPTS.map(preset => (
                    <button
                      key={preset.label}
                      onClick={() => {
                        setSelectedPart(preset.part);
                        setSelectedPov(preset.pov);
                        setSelectedStyle(preset.style);
                        setScenePrompt(preset.prompt);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#13131f] hover:bg-[#1b1b2d] border border-[#26263a] hover:border-amber-500/40 text-xs text-zinc-300 transition cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {/* Generator Controls */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">Part</label>
                        <select
                          value={selectedPart}
                          onChange={e => setSelectedPart(e.target.value)}
                          className="w-full rounded-xl bg-[#09090f] border border-[#262638] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
                        >
                          <option value="Part I">Part I</option>
                          <option value="Part II">Part II</option>
                          <option value="Part III">Part III</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">POV</label>
                        <select
                          value={selectedPov}
                          onChange={e => setSelectedPov(e.target.value as PovVoice)}
                          className="w-full rounded-xl bg-[#09090f] border border-[#262638] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
                        >
                          <option value="Zaric">Zaric</option>
                          <option value="Marina">Marina</option>
                          <option value="Malakai Interlude">Malakai Interlude</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">Style</label>
                        <select
                          value={selectedStyle}
                          onChange={e => setSelectedStyle(e.target.value as DraftStyleChoice)}
                          className="w-full rounded-xl bg-[#09090f] border border-[#262638] px-2.5 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
                        >
                          <option value="Lyrical Free Verse">Lyrical Free Verse</option>
                          <option value="Action Beat">Action Beat</option>
                          <option value="Prose Scene">Prose Scene</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        Scene Title (optional)
                      </label>
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={e => setDraftTitle(e.target.value)}
                        placeholder="e.g. Porch Static Before Dawn"
                        className="w-full rounded-xl bg-[#09090f] border border-[#262638] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 outline-none focus:border-amber-500/50"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-zinc-400 mb-1">
                        Scene Direction
                      </label>
                      <textarea
                        value={scenePrompt}
                        onChange={e => setScenePrompt(e.target.value)}
                        rows={5}
                        placeholder="Describe what happens in the scene, emotional tension, or battle rhythm..."
                        className="w-full rounded-xl bg-[#09090f] border border-[#262638] p-3 text-xs text-zinc-100 placeholder-zinc-600 outline-none focus:border-amber-500/50 resize-y"
                      />
                    </div>

                    <button
                      onClick={() => void handleGenerateScene()}
                      disabled={generating || !scenePrompt.trim()}
                      className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Zap className="w-4 h-4" />
                      <span>{generating ? 'Drafting in Zaric’s Voice...' : 'Generate Scene Draft'}</span>
                    </button>

                    {drafterNotice && (
                      <div
                        className={`rounded-xl px-3 py-2 text-xs border ${
                          drafterNotice.kind === 'ok'
                            ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-200'
                            : 'bg-red-950/40 border-red-700/50 text-red-200'
                        }`}
                      >
                        {drafterNotice.text}
                      </div>
                    )}

                    {/* Saved Drafts List */}
                    <div className="pt-2 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-zinc-400">
                        <span>Saved Book One Drafts</span>
                        <span className="font-mono tabular-nums">{drafts.length}</span>
                      </div>
                      <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                        {loadingDrafts && drafts.length === 0 ? (
                          <div className="text-xs text-zinc-500 py-3">Loading drafts...</div>
                        ) : drafts.length === 0 ? (
                          <div className="text-xs text-zinc-500 py-3">
                            No saved drafts yet. Generate your first scene above.
                          </div>
                        ) : (
                          drafts.map(d => (
                            <div
                              key={d.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition ${
                                activeDraft?.id === d.id
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                                  : 'bg-[#12121d] border-[#222234] text-zinc-300 hover:bg-[#171726]'
                              }`}
                            >
                              <button
                                onClick={() => handleSelectDraft(d)}
                                className="flex-1 min-w-0 text-left truncate cursor-pointer"
                              >
                                <div className="font-medium truncate">{d.title}</div>
                                <div className="text-[10px] text-zinc-500 truncate">
                                  {d.formatOption} · {new Date(d.updatedAt).toLocaleDateString()}
                                </div>
                              </button>
                              <button
                                onClick={() => void handleDeleteDraft(d.id)}
                                className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                                title="Delete draft"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Active Draft Workspace */}
                  <div className="lg:col-span-7 rounded-2xl bg-[#09090f] border border-[#242436] p-4 flex flex-col gap-3 min-h-[380px]">
                    {activeDraft ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1d1d2d]">
                          <input
                            type="text"
                            value={editorTitle}
                            onChange={e => setEditorTitle(e.target.value)}
                            className="flex-1 min-w-[180px] bg-transparent text-sm font-semibold text-zinc-100 outline-none"
                          />
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => void handleCopyDraft(activeDraft.id, editorContent)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#161624] hover:bg-[#1f1f32] border border-[#2b2b40] text-xs text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedId === activeDraft.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedId === activeDraft.id ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              onClick={() => void handleSaveEditedDraft()}
                              disabled={savingDraft}
                              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{savingDraft ? 'Saving...' : 'Save & Learn'}</span>
                            </button>
                          </div>
                        </div>
                        <textarea
                          value={editorContent}
                          onChange={e => setEditorContent(e.target.value)}
                          className="flex-1 w-full bg-transparent text-sm text-zinc-200 leading-relaxed outline-none resize-none font-sans min-h-[300px]"
                        />
                      </>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-2">
                        <Feather className="w-6 h-6 text-amber-400" />
                        <div className="text-sm font-medium text-zinc-200">
                          Ready for Book One Drafting
                        </div>
                        <p className="text-xs text-zinc-400 max-w-md">
                          Choose a Part, POV, and verse cadence on the left, then generate a scene
                          or pick a saved draft to edit directly.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Future Seeds (Kept Unresolved in Book One) */}
              <section className="space-y-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                    Unresolved in Book One
                  </div>
                  <h2 className="text-lg font-semibold text-zinc-100 mt-1">
                    Book Two &amp; Three Seeds
                  </h2>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {FUTURE_BOOK_SEEDS.map(seed => (
                    <div
                      key={seed.title}
                      className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-2"
                    >
                      <div className="text-[11px] font-mono text-amber-400 uppercase">
                        {seed.horizon}
                      </div>
                      <h3 className="text-sm font-semibold text-zinc-100">{seed.title}</h3>
                      <p className="text-xs text-zinc-400 leading-relaxed">{seed.detail}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>

      {/* Character Detail Modal */}
      {selectedCharacter && (
        <div
          onClick={() => setSelectedCharacter(null)}
          className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#0e0e18] border border-[#2b2b42] shadow-2xl"
          >
            {selectedCharacter.image && (
              <div className="h-56 w-full bg-[#12101d] border-b border-[#252538] relative">
                <img
                  src={selectedCharacter.image}
                  alt={selectedCharacter.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-center"
                />
                <button
                  onClick={() => setSelectedCharacter(null)}
                  className="absolute top-3 right-3 p-2 rounded-full bg-black/70 text-zinc-200 hover:text-white cursor-pointer"
                  aria-label="Close character modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400">
                    {selectedCharacter.faction} · {selectedCharacter.species}
                  </div>
                  <h3 className="text-2xl font-semibold text-zinc-100 mt-0.5">
                    {selectedCharacter.name}
                  </h3>
                  <div className="text-xs text-zinc-400 mt-1">
                    {selectedCharacter.role} · {selectedCharacter.element}
                  </div>
                </div>
                {!selectedCharacter.image && (
                  <button
                    onClick={() => setSelectedCharacter(null)}
                    className="p-2 rounded-lg bg-[#161624] text-zinc-300 hover:text-white cursor-pointer"
                    aria-label="Close character modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <p className="text-sm text-zinc-200 leading-relaxed">{selectedCharacter.summary}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {selectedCharacter.roots && (
                  <div className="rounded-xl bg-[#141421] border border-[#252538] p-3.5 space-y-1">
                    <div className="font-mono text-[10px] uppercase text-zinc-400">Roots</div>
                    <p className="text-zinc-300 leading-relaxed">{selectedCharacter.roots}</p>
                  </div>
                )}
                {selectedCharacter.appearance && (
                  <div className="rounded-xl bg-[#141421] border border-[#252538] p-3.5 space-y-1">
                    <div className="font-mono text-[10px] uppercase text-zinc-400">Appearance</div>
                    <p className="text-zinc-300 leading-relaxed">{selectedCharacter.appearance}</p>
                  </div>
                )}
                <div className="rounded-xl bg-[#141421] border border-[#252538] p-3.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase text-zinc-400">Personality</div>
                  <p className="text-zinc-300 leading-relaxed">{selectedCharacter.personality}</p>
                </div>
                <div className="rounded-xl bg-[#141421] border border-[#252538] p-3.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase text-zinc-400">
                    Sin Arc &amp; Trajectory
                  </div>
                  <p className="text-zinc-300 leading-relaxed">
                    {selectedCharacter.sinArc} — {selectedCharacter.storyArc}
                  </p>
                </div>
              </div>

              {selectedCharacter.familiar && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-4 space-y-1">
                  <div className="text-xs font-semibold text-amber-300">
                    Familiar: {selectedCharacter.familiar.name}
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    {selectedCharacter.familiar.description}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-[11px] font-mono uppercase text-zinc-400">
                  Signature Abilities
                </div>
                <ul className="space-y-1.5">
                  {selectedCharacter.abilities.map((ab, idx) => (
                    <li key={idx} className="text-xs text-zinc-300 flex gap-2">
                      <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{ab}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

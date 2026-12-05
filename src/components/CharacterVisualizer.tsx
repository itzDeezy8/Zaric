import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  Lock,
  Save,
  Loader2,
  Palette,
  Activity,
  Plus,
  X,
  RefreshCw,
  Check,
  Shield,
  Wand2,
} from 'lucide-react';
import {
  BookSeriesState,
  CharacterPoseId,
  CharacterVisualAnchor,
} from '../types.js';
import { api } from '../api.js';
import { CORE_CHARACTERS, MALAKAIS_EIGHT, THE_SEVEN } from '../data/sagaBible.js';
import { CharacterPortrait } from './CharacterPortrait.js';

interface CharacterVisualizerProps {
  anchors: CharacterVisualAnchor[];
  isAdmin: boolean;
  onBookSeriesChange: (next: BookSeriesState) => void;
  selectedCharacterId?: string | null;
  onSelectCharacterId?: (id: string) => void;
}

interface UnifiedCharacterOption {
  id: string;
  name: string;
  faction: string;
  accentHex: string;
  defaultImage: string;
  summary: string;
  appearance: string;
  abilities: string[];
  anchor?: CharacterVisualAnchor;
}

const POSE_OPTIONS: Array<{
  id: CharacterPoseId;
  label: string;
  subtitle: string;
}> = [
  { id: 'standing', label: 'Standing', subtitle: 'Canonical full-stance reference & poised silhouette' },
  { id: 'running', label: 'Running', subtitle: 'Dynamic sprint stride, billowing coat & windswept hair' },
  { id: 'combat', label: 'Combat', subtitle: 'Elemental signature strike & crackling battle aura' },
];

const PRESET_PALETTE_THEMES: Array<{
  name: string;
  colors: string[];
  moods: string[];
}> = [
  {
    name: 'Storm Sovereign',
    colors: ['#f59e0b', '#38bdf8', '#1e1b4b', '#f8fafc'],
    moods: ['electrified', 'commanding', 'nocturnal'],
  },
  {
    name: 'Tidal Sanctum',
    colors: ['#06b6d4', '#1d4ed8', '#e0f2fe', '#0f172a'],
    moods: ['serene', 'luminous', 'abyssal'],
  },
  {
    name: 'Solar Obsidian',
    colors: ['#fbbf24', '#ea580c', '#18181b', '#fef3c7'],
    moods: ['radiant', 'ancient', 'relentless'],
  },
  {
    name: 'Verdant Ember',
    colors: ['#10b981', '#84cc16', '#3f2e21', '#ecfdf5'],
    moods: ['untamed', 'grounded', 'vivid'],
  },
  {
    name: 'Ashen Eclipse',
    colors: ['#a855f7', '#e11d48', '#09090b', '#fae8ff'],
    moods: ['melancholic', 'mythic', 'shadowed'],
  },
];

const QUICK_MOOD_CHIPS = [
  'stoic',
  'electrified',
  'serene',
  'fierce',
  'melancholic',
  'radiant',
  'unyielding',
  'mysterious',
  'battle-ready',
  'ethereal',
];

function slugifyId(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const CharacterVisualizer: React.FC<CharacterVisualizerProps> = ({
  anchors,
  isAdmin,
  onBookSeriesChange,
  selectedCharacterId,
  onSelectCharacterId,
}) => {
  const catalog = useMemo<UnifiedCharacterOption[]>(() => {
    const anchorById = new Map<string, CharacterVisualAnchor>();
    for (const a of anchors) {
      anchorById.set(a.id.toLowerCase(), a);
      anchorById.set(slugifyId(a.characterName), a);
    }

    const items: UnifiedCharacterOption[] = [];
    const seen = new Set<string>();

    for (const c of CORE_CHARACTERS) {
      const anchor = anchorById.get(c.id.toLowerCase()) || anchorById.get(slugifyId(c.name));
      seen.add(c.id.toLowerCase());
      items.push({
        id: c.id,
        name: c.name,
        faction: c.faction,
        accentHex: c.accentHex || '#f59e0b',
        defaultImage: anchor?.canonicalImageUrl || c.image || `/api/book-series/art/anchor_${c.id}.jpg`,
        summary: c.summary,
        appearance: c.appearance || anchor?.faceAndBodyLock || '',
        abilities: c.abilities,
        anchor,
      });
    }

    for (const s of THE_SEVEN) {
      const id = s.id || slugifyId(s.name);
      if (seen.has(id)) continue;
      seen.add(id);
      const anchor = anchorById.get(id) || anchorById.get(slugifyId(s.name));
      items.push({
        id,
        name: s.name,
        faction: 'The Seven',
        accentHex: s.accentHex || '#38bdf8',
        defaultImage: anchor?.canonicalImageUrl || s.image || `/api/book-series/art/anchor_${id}.jpg`,
        summary: `${s.sinReclaimed} · ${s.element}. Familiar: ${s.familiarName} (${s.familiarDesc})`,
        appearance:
          anchor?.faceAndBodyLock ||
          [s.speciesNote, s.element, `Bonded with ${s.familiarName}`].filter(Boolean).join(' · '),
        abilities: [s.element, `Familiar: ${s.familiarName}`],
        anchor,
      });
    }

    for (const m of MALAKAIS_EIGHT) {
      const id = m.id || slugifyId(m.name);
      if (seen.has(id)) continue;
      seen.add(id);
      const anchor = anchorById.get(id) || anchorById.get(slugifyId(m.name));
      items.push({
        id,
        name: m.name,
        faction: "Malakai's Eight",
        accentHex: m.accentHex || '#ef4444',
        defaultImage: anchor?.canonicalImageUrl || m.image || `/api/book-series/art/anchor_${id}.jpg`,
        summary: `${m.sinCorrupted} · ${m.power}. Counters ${m.counters}`,
        appearance:
          anchor?.faceAndBodyLock ||
          `${m.power} wielder · Familiar: ${m.familiarName} (${m.familiarDesc})`,
        abilities: [m.power, `Familiar: ${m.familiarName}`],
        anchor,
      });
    }

    for (const a of anchors) {
      if (seen.has(a.id.toLowerCase())) continue;
      seen.add(a.id.toLowerCase());
      items.push({
        id: a.id,
        name: a.characterName,
        faction: 'Story Cast',
        accentHex: a.paletteColors?.[0] || '#f59e0b',
        defaultImage: a.canonicalImageUrl || `/api/book-series/art/anchor_${a.id}.jpg`,
        summary: a.faceAndBodyLock,
        appearance: a.faceAndBodyLock,
        abilities: [],
        anchor: a,
      });
    }

    return items;
  }, [anchors]);

  const stripRef = useRef<HTMLDivElement | null>(null);
  const [internalSelectedId, setInternalSelectedId] = useState<string>(
    () => selectedCharacterId || catalog[0]?.id || 'zaric'
  );

  useEffect(() => {
    if (selectedCharacterId) {
      setInternalSelectedId(selectedCharacterId);
    }
  }, [selectedCharacterId]);

  const activeRequestedId = (
    onSelectCharacterId && selectedCharacterId ? selectedCharacterId : internalSelectedId
  ).toLowerCase();

  const selected = useMemo(
    () =>
      catalog.find(
        c => c.id.toLowerCase() === activeRequestedId || slugifyId(c.name) === activeRequestedId
      ) || catalog[0],
    [catalog, activeRequestedId]
  );

  const handleSelectCharacter = (char: UnifiedCharacterOption) => {
    console.log('[CharacterVisualizer] Character list click:', {
      clickedId: char.id,
      clickedName: char.name,
      faction: char.faction,
      previousSelectedId: selected?.id,
    });
    setInternalSelectedId(char.id);
    onSelectCharacterId?.(char.id);
  };

  const [pose, setPose] = useState<CharacterPoseId>('standing');
  const [paletteTheme, setPaletteTheme] = useState('Storm Sovereign');
  const [paletteColors, setPaletteColors] = useState<string[]>(['#f59e0b', '#38bdf8', '#1e1b4b', '#f8fafc']);
  const [moodKeywords, setMoodKeywords] = useState<string[]>(['electrified', 'commanding']);
  const [newMoodInput, setNewMoodInput] = useState('');
  const [faceAndBodyLock, setFaceAndBodyLock] = useState('');
  const [defaultWardrobe, setDefaultWardrobe] = useState('');
  const [sceneryOverride, setSceneryOverride] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');

  const [isSavingSpec, setIsSavingSpec] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isBatchGenerating, setIsBatchGenerating] = useState(false);
  const [generatedPreviewByChar, setGeneratedPreviewByChar] = useState<
    Record<string, { url: string; pose: CharacterPoseId }>
  >({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!selected) return;
    console.log('[CharacterVisualizer] Selected character state updated:', {
      selectedId: selected.id,
      selectedName: selected.name,
      faction: selected.faction,
      activeRequestedId,
      preferredPose: selected.anchor?.preferredPose || 'standing',
      hasAnchor: Boolean(selected.anchor),
    });
    setSceneryOverride('');
    setCustomPrompt('');
    const activeBtn = stripRef.current?.querySelector<HTMLButtonElement>(
      `[data-character-id="${selected.id}"]`
    );
    activeBtn?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }, [selected?.id]);

  useEffect(() => {
    if (!selected) return;
    const a = selected.anchor;
    setPose(a?.preferredPose || 'standing');
    setPaletteTheme(a?.paletteTheme || 'Storm Sovereign');
    setPaletteColors(
      a?.paletteColors?.length
        ? a.paletteColors
        : [selected.accentHex, '#38bdf8', '#18181b', '#f8fafc']
    );
    setMoodKeywords(a?.moodKeywords?.length ? a.moodKeywords : ['focused', 'iconic']);
    setFaceAndBodyLock(a?.faceAndBodyLock || selected.appearance || '');
    setDefaultWardrobe(a?.defaultWardrobe || '');
    setStatusMsg(null);
    setErrorMsg(null);
  }, [selected?.id, selected?.anchor?.updatedAt]);

  if (!selected) {
    return null;
  }

  const handleSaveSpec = async (overridePose?: CharacterPoseId) => {
    setIsSavingSpec(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const targetPose = overridePose || pose;
      const res = await api.updateCharacterAnchorSpec(selected.id, {
        ...(isAdmin ? { characterName: selected.name, faceAndBodyLock, defaultWardrobe } : {}),
        preferredPose: targetPose,
        moodKeywords,
        paletteTheme,
        paletteColors,
      });
      onBookSeriesChange(res.bookSeries);
      setStatusMsg(`Saved ${selected.name} (${targetPose} pose, mood & palette).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update character visual settings.');
    } finally {
      setIsSavingSpec(false);
    }
  };

  const handlePoseClick = (nextPose: CharacterPoseId) => {
    setPose(nextPose);
    void handleSaveSpec(nextPose);
  };

  const handleAddMood = (keyword: string) => {
    const cleaned = keyword.trim().toLowerCase();
    if (!cleaned || moodKeywords.includes(cleaned)) return;
    setMoodKeywords(prev => [...prev, cleaned].slice(0, 8));
    setNewMoodInput('');
  };

  const handleRemoveMood = (keyword: string) => {
    setMoodKeywords(prev => prev.filter(k => k !== keyword));
  };

  const handleApplyPreset = (preset: (typeof PRESET_PALETTE_THEMES)[number]) => {
    setPaletteTheme(preset.name);
    setPaletteColors([...preset.colors]);
    setMoodKeywords(prev => {
      const merged = Array.from(new Set([...preset.moods, ...prev]));
      return merged.slice(0, 6);
    });
  };

  const handleGeneratePortrait = async () => {
    const targetId = selected.id;
    const targetName = selected.name;
    const targetPose = pose;
    setIsGenerating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.generateCharacterAnchorPortrait({
        anchorId: targetId,
        characterName: targetName,
        pose: targetPose,
        moodKeywords,
        paletteTheme,
        paletteColors,
        outfitOverride: defaultWardrobe || undefined,
        sceneryOverride: sceneryOverride.trim() || undefined,
        customPrompt: customPrompt.trim() || undefined,
        aspectRatio: '3:4',
        lockAsFirst: isAdmin && !selected.anchor?.canonicalImageUrl,
      });
      onBookSeriesChange(res.bookSeries);
      if (res.generatedImageUrl) {
        setGeneratedPreviewByChar(prev => ({
          ...prev,
          [targetId]: { url: res.generatedImageUrl, pose: targetPose },
        }));
      }
      setStatusMsg(
        `Generated new ${targetPose} concept art for ${targetName}${res.lockedAsCanonical ? ' and locked as canonical reference' : ''}.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Concept art generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateMissingCast = async () => {
    if (!isAdmin) return;
    setIsBatchGenerating(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.generateMissingCharacterPortraits(4);
      onBookSeriesChange(res.bookSeries);
      setStatusMsg(
        res.generatedIds.length > 0
          ? `Generated portraits for ${res.generatedIds.length} cast member(s): ${res.generatedIds.join(', ')}.`
          : 'All visible cast members already have canonical artwork.'
      );
      if (res.errors?.length) {
        setErrorMsg(res.errors[0]);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Batch cast generation failed.');
    } finally {
      setIsBatchGenerating(false);
    }
  };

  const generatedPreview = generatedPreviewByChar[selected.id];
  const activePortraitSrc =
    generatedPreview?.url ||
    selected.anchor?.canonicalImageUrl ||
    selected.defaultImage ||
    `/api/book-series/art/anchor_${selected.id}.jpg`;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 sm:p-5">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
            Character Visualizer &amp; Concept Rig
          </div>
          <h2 className="text-lg font-semibold text-zinc-100 mt-0.5">
            Persistent Physical Traits, Pose Library &amp; Mood Palette
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Select any cast member from Book One, The Seven, or Malakai&apos;s Eight to lock their silhouette, toggle combat/sprint/standing poses, and generate stylized anime concept art.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={handleGenerateMissingCast}
            disabled={isBatchGenerating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d45] text-xs font-medium text-zinc-200 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isBatchGenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span>{isBatchGenerating ? 'Rendering Cast...' : 'Generate Missing Cast'}</span>
          </button>
        )}
      </div>

      {/* Horizontal Character Selector Strip */}
      <div
        ref={stripRef}
        role="listbox"
        aria-label="Character list"
        className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1"
      >
        {catalog.map(char => {
          const active = char.id === selected.id;
          return (
            <button
              type="button"
              key={char.id}
              data-character-id={char.id}
              aria-pressed={active}
              onClick={() => handleSelectCharacter(char)}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border transition shrink-0 cursor-pointer ${
                active
                  ? 'bg-amber-500/15 border-amber-500/60 text-zinc-100'
                  : 'bg-[#0e0e17] border-[#232336] text-zinc-400 hover:text-zinc-200 hover:border-[#34344f]'
              }`}
            >
              <CharacterPortrait
                name={char.name}
                src={char.defaultImage}
                accentHex={char.accentHex}
                size="sm"
                roundedClass="rounded-lg"
                className="pointer-events-none"
              />
              <div className="text-left pointer-events-none">
                <div className="text-xs font-semibold leading-tight">{char.name}</div>
                <div className="text-[10px] text-zinc-400 leading-tight">{char.faction}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Portrait Preview + Pose Tag + Generate Action */}
        <div className="lg:col-span-5 rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 sm:p-5 flex flex-col gap-4">
          <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden border border-[#2b2b42] bg-[#090910]">
            <CharacterPortrait
              name={selected.name}
              src={activePortraitSrc}
              accentHex={paletteColors[0] || selected.accentHex}
              size="full"
              roundedClass="rounded-none"
            />
            {generatedPreview && (
              <button
                type="button"
                onClick={() =>
                  setGeneratedPreviewByChar(prev => {
                    const next = { ...prev };
                    delete next[selected.id];
                    return next;
                  })
                }
                className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-black/75 hover:bg-black border border-white/15 text-[11px] font-mono text-zinc-200 cursor-pointer"
              >
                Reset to Canonical
              </button>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-white">{selected.name}</span>
                <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded bg-black/70 border border-white/15 text-amber-300">
                  {generatedPreview ? `${generatedPreview.pose} render` : pose}
                </span>
              </div>
              <div className="text-[11px] text-zinc-300">{selected.faction} · {paletteTheme}</div>
              <div className="flex items-center gap-1.5 pt-1">
                {paletteColors.slice(0, 5).map((hex, i) => (
                  <span
                    key={`${hex}-${i}`}
                    className="w-4 h-4 rounded-full border border-white/25"
                    style={{ backgroundColor: hex }}
                    title={hex}
                  />
                ))}
              </div>
            </div>
          </div>

          <button
            onClick={handleGeneratePortrait}
            disabled={isGenerating}
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {isGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Wand2 className="w-4 h-4" />
            )}
            <span>
              {isGenerating
                ? `Generating ${selected.name} (${pose})...`
                : `Generate Portrait (${pose.toUpperCase()})`}
            </span>
          </button>

          {statusMsg && (
            <div className="rounded-xl bg-emerald-950/35 border border-emerald-700/40 px-3 py-2 text-xs text-emerald-300 flex items-center gap-2">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl bg-red-950/35 border border-red-700/40 px-3 py-2 text-xs text-red-300">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Right: Persistent Traits, Pose Library, Mood & Palette Controls */}
        <div className="lg:col-span-7 space-y-5">
          {/* Pose Library Selector */}
          <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100 uppercase tracking-wider font-mono">
                <Activity className="w-3.5 h-3.5 text-amber-400" />
                <span>Pose Library</span>
              </div>
              <span className="text-[11px] text-zinc-400">
                Maintains locked facial &amp; body traits
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {POSE_OPTIONS.map(option => {
                const isSelected = pose === option.id;
                return (
                  <button
                    key={option.id}
                    onClick={() => handlePoseClick(option.id)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-500/60 text-zinc-100'
                        : 'bg-[#131320] border-[#252538] text-zinc-400 hover:text-zinc-200 hover:border-[#34344f]'
                    }`}
                  >
                    <div className="text-xs font-semibold flex items-center justify-between">
                      <span>{option.label}</span>
                      {isSelected && <Sparkles className="w-3 h-3 text-amber-400" />}
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                      {option.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mood & Palette Section */}
          <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100 uppercase tracking-wider font-mono">
                <Palette className="w-3.5 h-3.5 text-amber-400" />
                <span>Mood &amp; Palette</span>
              </div>
              <button
                onClick={() => void handleSaveSpec()}
                disabled={isSavingSpec}
                className="px-3 py-1.5 rounded-lg bg-[#171726] hover:bg-[#202034] border border-[#2e2e46] text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isSavingSpec ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                ) : (
                  <Save className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>Save Style</span>
              </button>
            </div>

            {/* Preset Themes */}
            <div className="flex flex-wrap gap-2">
              {PRESET_PALETTE_THEMES.map(preset => (
                <button
                  key={preset.name}
                  onClick={() => handleApplyPreset(preset)}
                  className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] transition cursor-pointer ${
                    paletteTheme === preset.name
                      ? 'bg-amber-500/15 border-amber-500/50 text-zinc-100'
                      : 'bg-[#131320] border-[#252538] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <span className="flex items-center gap-0.5">
                    {preset.colors.slice(0, 3).map(hex => (
                      <span
                        key={hex}
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>

            {/* Theme Name & Interactive Color Pickers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  Color Theme Label
                </label>
                <input
                  type="text"
                  value={paletteTheme}
                  onChange={e => setPaletteTheme(e.target.value)}
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  Palette Swatches
                </label>
                <div className="flex items-center gap-2 pt-0.5">
                  {paletteColors.map((hex, idx) => (
                    <label
                      key={idx}
                      className="relative w-8 h-8 rounded-lg border border-[#32324d] overflow-hidden cursor-pointer"
                      style={{ backgroundColor: hex }}
                      title={`Edit swatch ${hex}`}
                    >
                      <input
                        type="color"
                        value={hex}
                        onChange={e => {
                          const next = [...paletteColors];
                          next[idx] = e.target.value;
                          setPaletteColors(next);
                        }}
                        className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Emotional Keywords */}
            <div className="space-y-2">
              <label className="text-[11px] font-mono uppercase text-zinc-400">
                Emotional &amp; Atmosphere Keywords
              </label>
              <div className="flex flex-wrap gap-1.5">
                {moodKeywords.map(kw => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200"
                  >
                    <span>{kw}</span>
                    <button
                      onClick={() => handleRemoveMood(kw)}
                      className="text-amber-300/70 hover:text-white cursor-pointer"
                      aria-label={`Remove mood ${kw}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newMoodInput}
                  onChange={e => setNewMoodInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddMood(newMoodInput);
                    }
                  }}
                  placeholder="Add mood keyword (e.g., storm-lit, stoic, ember-glow)..."
                  className="flex-1 rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/50"
                />
                <button
                  onClick={() => handleAddMood(newMoodInput)}
                  className="px-3 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d45] text-xs text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_MOOD_CHIPS.filter(c => !moodKeywords.includes(c))
                  .slice(0, 6)
                  .map(chip => (
                    <button
                      key={chip}
                      onClick={() => handleAddMood(chip)}
                      className="px-2 py-0.5 rounded bg-[#141422] hover:bg-[#1c1c2e] border border-[#252538] text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      + {chip}
                    </button>
                  ))}
              </div>
            </div>
          </div>

          {/* Persistent Physical Traits & Canon Lock */}
          <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100 uppercase tracking-wider font-mono">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span>Persistent Facial &amp; Body Traits</span>
              </div>
              {!isAdmin && (
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                  <Shield className="w-3 h-3 text-amber-400" />
                  Canon Locked
                </span>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-mono uppercase text-zinc-400">
                Physical Build, Face &amp; Silhouette
              </label>
              <textarea
                value={faceAndBodyLock}
                onChange={e => setFaceAndBodyLock(e.target.value)}
                readOnly={!isAdmin}
                rows={3}
                className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-200 leading-relaxed outline-none focus:border-amber-500/50 disabled:opacity-75"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  Default Wardrobe
                </label>
                <input
                  type="text"
                  value={defaultWardrobe}
                  onChange={e => setDefaultWardrobe(e.target.value)}
                  readOnly={!isAdmin}
                  placeholder="Signature outfit & armor..."
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-200 outline-none focus:border-amber-500/50"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase text-zinc-400">
                  Scene Backdrop Override (Optional)
                </label>
                <input
                  type="text"
                  value={sceneryOverride}
                  onChange={e => setSceneryOverride(e.target.value)}
                  placeholder="e.g. Thunderhead plateau at twilight..."
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-200 outline-none focus:border-amber-500/50"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono uppercase text-zinc-400">
                Extra Art Direction (Optional)
              </label>
              <input
                type="text"
                value={customPrompt}
                onChange={e => setCustomPrompt(e.target.value)}
                placeholder="Specific lighting, camera framing, or elemental trail..."
                className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-200 outline-none focus:border-amber-500/50"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

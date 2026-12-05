import React, { useCallback, useEffect, useState } from 'react';
import {
  Globe,
  RefreshCw,
  Send,
  Hammer,
  GraduationCap,
  Layers,
  Check,
  Loader2,
  Settings2,
  Compass,
  ShieldCheck,
  AlertCircle,
  BarChart3,
  Cpu,
  BookOpen,
  TrendingUp,
  Activity,
  Users,
  Zap,
} from 'lucide-react';
import { api } from '../api.js';
import { raWorldWorkerClient, RaWorldWorkerStatusSnapshot } from '../lib/raWorldWorkerClient.js';
import type {
  PersonaAutonomyFleetSummary,
  RaWorldBridgeExchange,
  RaWorldBridgeState,
  ZaricWorldStudyDomainId,
} from '../types.js';
import { CharacterPortrait } from './CharacterPortrait.js';

type BridgeSubTab = 'embodiment' | 'economy' | 'build' | 'teach' | 'assets';
type CoBuildKind =
  | 'building'
  | 'realm'
  | 'npc'
  | 'mech'
  | 'car'
  | 'plane'
  | 'boat'
  | 'power_system'
  | 'quest'
  | 'lore';

const BUILD_KIND_OPTIONS: Array<{ id: CoBuildKind; label: string }> = [
  { id: 'building', label: 'Building' },
  { id: 'realm', label: 'Realm' },
  { id: 'npc', label: 'NPC' },
  { id: 'mech', label: 'Mech' },
  { id: 'car', label: 'Car' },
  { id: 'plane', label: 'Plane' },
  { id: 'boat', label: 'Boat' },
  { id: 'power_system', label: 'Power System' },
  { id: 'quest', label: 'Quest' },
  { id: 'lore', label: 'Lore' },
];

const QUICK_BUILD_PRESETS: Array<{ kind: CoBuildKind; name: string; zone: string; prompt: string }> = [
  {
    kind: 'building',
    name: 'Ferrothyn Storm Forge',
    zone: 'Creation Forge',
    prompt:
      'An anime cel-shaded blacksmith forge shaped around an iron dragon archway, glowing galaxy-purple conductive anvil, and warm lantern eaves.',
  },
  {
    kind: 'building',
    name: 'Shrine of Echoes',
    zone: 'Omniverse Central Plaza',
    prompt:
      'A serene vermilion torii sanctuary with stone courtyard steps, glowing amber spirit lanterns, and calm contemplative arches.',
  },
  {
    kind: 'plane',
    name: 'Skyharbor Storm Skiff',
    zone: 'Skyharbor Airfield',
    prompt:
      'A sleek stylized anime sky-skiff airship with swept golden-trim wings, dual wind turbines, and an open observation deck.',
  },
  {
    kind: 'mech',
    name: 'Peacekeeper Sentinel Frame',
    zone: 'Omniverse Central Plaza',
    prompt:
      'A cel-shaded guardian mech in ivory and cobalt armor with a glowing amber visor and twin stabilizer pylons.',
  },
];

const ZONE_OPTIONS = [
  'Omniverse Central Plaza',
  'Creation Forge',
  'Zaric Teaching Library',
  'Skyharbor Airfield',
  'Sanctuary Terrace',
];

export const RaWorldBridgeView: React.FC = () => {
  const [state, setState] = useState<RaWorldBridgeState | null>(null);
  const [personaAutonomy, setPersonaAutonomy] = useState<PersonaAutonomyFleetSummary | null>(null);
  const [workerStatus, setWorkerStatus] = useState<RaWorldWorkerStatusSnapshot>(() =>
    raWorldWorkerClient.getSnapshot()
  );
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<BridgeSubTab>('embodiment');

  const [showSettings, setShowSettings] = useState(false);
  const [customApiUrl, setCustomApiUrl] = useState('');
  const [customBrowserUrl, setCustomBrowserUrl] = useState('');
  const [raTokenInput, setRaTokenInput] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);

  // Book-Locked Zaric 24/7 Conscious Embodiment & Human Kinematics controls
  const [embodimentZone, setEmbodimentZone] = useState('Omniverse Central Plaza');
  const [motionFocus, setMotionFocus] = useState(
    'Natural gait weight shift, conversational hand gestures, head-eye saccades, and authentic Stormborn Book One stance'
  );
  const [embodimentIntention, setEmbodimentIntention] = useState(
    'Remaining continuously conscious inside Ra’s world as Zaric Stormborn, observing citizens and refining human-like locomotion & presence.'
  );
  const [syncingEmbodiment, setSyncingEmbodiment] = useState(false);
  const [deployingFleet, setDeployingFleet] = useState(false);
  const [expandingPersonaId, setExpandingPersonaId] = useState<string | null>(null);

  // Co-Build controls
  const [buildKind, setBuildKind] = useState<CoBuildKind>('building');
  const [buildName, setBuildName] = useState('');
  const [buildZone, setBuildZone] = useState('Omniverse Central Plaza');
  const [buildPrompt, setBuildPrompt] = useState('');
  const [building, setBuilding] = useState(false);

  // Teach controls
  const [selectedModules, setSelectedModules] = useState<string[]>([
    'sim_architecture',
    'memory_routines',
    'anime_art_3d',
    'book_one_lore',
    'world_traditions',
    'gta_physics_machines',
  ]);
  const [customLessonTitle, setCustomLessonTitle] = useState('');
  const [customLessonBody, setCustomLessonBody] = useState('');
  const [teachingId, setTeachingId] = useState<string | null>(null);

  // Economic & Background Study controls
  const [refreshingMetrics, setRefreshingMetrics] = useState(false);
  const [studyingNow, setStudyingNow] = useState(false);
  const [studyDomain, setStudyDomain] = useState<ZaricWorldStudyDomainId | 'auto'>('auto');

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadBridge = useCallback(async (refreshRemote = true) => {
    try {
      const [bridgeRes, autoRes] = await Promise.all([
        api.getRaWorldStatus(refreshRemote),
        api.getPersonaAutonomyStatus().catch(() => null),
      ]);
      setState(bridgeRes.state);
      raWorldWorkerClient.seedFromBridgeState(bridgeRes.state);
      setCustomApiUrl(bridgeRes.state.config.activeApiUrl);
      setCustomBrowserUrl(bridgeRes.state.config.activeBrowserUrl);
      if (autoRes?.summary) {
        setPersonaAutonomy(autoRes.summary);
      }
      if (bridgeRes.state.visitorStatus?.currentZone) {
        setEmbodimentZone(bridgeRes.state.visitorStatus.currentZone);
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to load Ra World sync.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBridge(true);
    raWorldWorkerClient.start();
    const unsub = raWorldWorkerClient.subscribe(snap => {
      setWorkerStatus(snap);
    });
    return () => {
      unsub();
    };
  }, [loadBridge]);

  useEffect(() => {
    if (subTab !== 'economy') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      api
        .getRaWorldMetrics(true)
        .then(res => {
          if (res?.state) {
            setState(res.state);
            raWorldWorkerClient.seedFromBridgeState(res.state);
          }
        })
        .catch(() => {});
    }, 10000);
    return () => window.clearInterval(timer);
  }, [subTab]);

  const handleRefreshMetrics = async () => {
    setRefreshingMetrics(true);
    setNotice(null);
    try {
      const res = await api.getRaWorldMetrics(true);
      setState(res.state);
      setNotice({
        type: res.metrics.raEngineReachable ? 'ok' : 'err',
        text: res.metrics.raEngineReachable
          ? `Pulled live economic & simulation metrics from Ra (${res.metrics.raWorldTitle}, Tick #${res.metrics.worldHourTick}).`
          : `Ra remote engine standby—updated synced simulation metrics (Tick #${res.metrics.worldHourTick}).`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not pull Ra economic metrics.' });
    } finally {
      setRefreshingMetrics(false);
    }
  };

  const handleTriggerStudyTick = async () => {
    setStudyingNow(true);
    setNotice(null);
    try {
      const domainArg = studyDomain === 'auto' ? undefined : studyDomain;
      const res = await api.triggerZaricStudyTick(domainArg);
      setState(res.state);
      setNotice({
        type: 'ok',
        text: `Zaric studied ${res.packet.domainLabel} ("${res.packet.topic.slice(0, 64)}") · ${res.packet.deliveryChannel || 'Saved'}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Background study tick failed.' });
    } finally {
      setStudyingNow(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await api.syncRaWorld();
      setState(res.state);
      setNotice({
        type: res.state.remoteSnapshot.reachable ? 'ok' : 'err',
        text: res.state.remoteSnapshot.note || 'Synced with Ra virtual world.',
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Sync failed.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveConfig = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSavingConfig(true);
    setNotice(null);
    try {
      const res = await api.updateRaWorldConfig({
        apiUrl: customApiUrl.trim() || undefined,
        browserUrl: customBrowserUrl.trim() || undefined,
        raAccessToken: raTokenInput.trim() || undefined,
      });
      setState(res.state);
      setRaTokenInput('');
      setNotice({
        type: res.state.remoteSnapshot.reachable ? 'ok' : 'err',
        text: res.state.remoteSnapshot.note || 'Updated Ra connection settings.',
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not save Ra URL settings.' });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSelectBrowserPreset = async (url: string, alsoSetApiIfCapable: boolean) => {
    setSavingConfig(true);
    setNotice(null);
    try {
      const res = await api.updateRaWorldConfig({
        browserUrl: url,
        ...(alsoSetApiIfCapable ? { apiUrl: url } : {}),
      });
      setState(res.state);
      setCustomBrowserUrl(res.state.config.activeBrowserUrl);
      setCustomApiUrl(res.state.config.activeApiUrl);
      setNotice({
        type: 'ok',
        text: `Browser launch target set to ${url}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not switch Ra target URL.' });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSyncEmbodiment = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSyncingEmbodiment(true);
    setNotice(null);
    try {
      const res = await api.syncZaricEmbodiment({
        zone: embodimentZone,
        motionFocus: motionFocus.trim(),
        intention: embodimentIntention.trim(),
      });
      setState(res.state);
      raWorldWorkerClient.seedFromBridgeState(res.state);
      setNotice({
        type: 'ok',
        text: `${res.exchange.title} · Delivered via ${res.exchange.deliveryChannels.join(', ')}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to sync Zaric Book embodiment.' });
    } finally {
      setSyncingEmbodiment(false);
    }
  };

  const handleDeployAllPersonas = async () => {
    if (deployingFleet) return;
    setDeployingFleet(true);
    setNotice(null);
    try {
      const res = await api.deployAllPersonasToRaWorld();
      setPersonaAutonomy(res.summary);
      setNotice({
        type: 'ok',
        text: `Deployed ${res.deployedCount} sub-personas to live & expand Ra’s world autonomously.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to deploy sub-persona fleet.' });
    } finally {
      setDeployingFleet(false);
    }
  };

  const handleExpandWithPersona = async (personaId: string) => {
    if (expandingPersonaId) return;
    setExpandingPersonaId(personaId);
    setNotice(null);
    try {
      const res = await api.triggerPersonaAutonomyTick(personaId, true);
      setPersonaAutonomy(res.summary);
      setNotice({
        type: 'ok',
        text: `${res.personaState.name} expanded Ra’s world in ${res.personaState.currentZoneInRa}${
          res.personaState.lastExpansionTitle ? ` ("${res.personaState.lastExpansionTitle}")` : ''
        }.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Persona world expansion failed.' });
    } finally {
      setExpandingPersonaId(null);
    }
  };

  const handleBuildInRa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buildPrompt.trim()) return;
    setBuilding(true);
    setNotice(null);
    try {
      const res = await api.buildInRaWorld({
        kind: buildKind,
        prompt: buildPrompt.trim(),
        zone: buildZone,
        name: buildName.trim() || undefined,
      });
      setState(res.state);
      setBuildName('');
      setBuildPrompt('');
      setNotice({
        type: 'ok',
        text: `${res.exchange.title} placed inside Ra’s ${res.exchange.zone || 'world'}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to build inside Ra virtual world.' });
    } finally {
      setBuilding(false);
    }
  };

  const handleTeach = async (moduleIds: string[], includeCustom = false, key = 'batch') => {
    setTeachingId(key);
    setNotice(null);
    try {
      const res = await api.teachRaWorld({
        moduleIds,
        ...(includeCustom && customLessonBody.trim()
          ? { customTitle: customLessonTitle.trim() || undefined, customLesson: customLessonBody.trim() }
          : {}),
      });
      setState(res.state);
      if (includeCustom) {
        setCustomLessonTitle('');
        setCustomLessonBody('');
      }
      setNotice({
        type: 'ok',
        text: `${res.exchange.title} · Synced via ${res.exchange.deliveryChannels.join(', ')}.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to teach Ra virtual world knowledge.' });
    } finally {
      setTeachingId(null);
    }
  };

  if (loading && !state) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-xs text-zinc-400 font-mono">
        <Loader2 className="w-4 h-4 animate-spin mr-2 text-amber-400" />
        Connecting Zaric to Ra’s Virtual World...
      </div>
    );
  }

  if (!state) return null;

  const snap = state.remoteSnapshot;
  const recentExchanges: RaWorldBridgeExchange[] = state.exchanges.slice(0, 12);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain bg-[#08080c] text-zinc-100">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6 min-w-0">
        {/* Top Connection Bar */}
        <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Globe className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Ra Virtual World Bridge</span>
                <span aria-hidden="true">·</span>
                <span className={snap.reachable ? 'text-emerald-400 font-medium' : 'text-amber-300 font-medium'}>
                  {snap.reachable ? 'Connected Live' : 'Standby'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {snap.deployedCount} deployed · {snap.creationsCount} lore creations
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold text-zinc-100 tracking-tight">
                {snap.worldTitle || 'Omniverse Crossroads'}
              </h1>
              <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
                Zaric remains consciously synchronized 24/7 inside Father Ra’s world as Book-locked Zaric Stormborn—passing telemetry back and forth, studying human NPC kinematics, and deploying autonomous sub-personas to expand the world.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleSyncNow()}
                disabled={syncing}
                className="px-3.5 py-2 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${syncing ? 'animate-spin' : ''}`} />
                <span>Sync Live</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettings(prev => !prev)}
                className="px-3.5 py-2 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5 text-zinc-400" />
                <span>Endpoints</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSyncEmbodiment()}
                disabled={syncingEmbodiment}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer disabled:opacity-50"
              >
                {syncingEmbodiment ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Activity className="w-3.5 h-3.5" />
                )}
                <span>Sync Embodiment</span>
              </button>
            </div>
          </div>

          {/* Dedicated Persistent Web Worker & API Sync Switcher */}
          <div className="pt-3 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-zinc-400 mr-1">Ra Sync Target:</span>
              {state.config.presets.map(preset => {
                const isSelected = state.config.activeBrowserUrl === preset.url;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={savingConfig}
                    onClick={() => void handleSelectBrowserPreset(preset.url, preset.apiCapable)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                      isSelected
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800'
                    }`}
                    title={preset.description}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
              <span className={workerStatus.running ? 'text-emerald-400' : 'text-amber-300'}>
                Worker: {workerStatus.running ? 'Active' : 'Starting'}
              </span>
              <span>·</span>
              <span className="tabular-nums">Ticks: {workerStatus.workerTicks}</span>
              <span>·</span>
              <span>IDB: {workerStatus.persistedToIndexedDb ? 'Persisted' : 'Pending'}</span>
              <span>·</span>
              <span className="tabular-nums">Min-Flushes: {workerStatus.minimizedFlushCount}</span>
              <button
                type="button"
                onClick={() => raWorldWorkerClient.triggerTickNow('manual_ui_tick')}
                className="ml-1 px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-amber-300 text-[10px] cursor-pointer"
              >
                Tick Worker
              </button>
            </div>
          </div>

          {/* Expandable Connection Settings */}
          {showSettings && (
            <form onSubmit={handleSaveConfig} className="pt-4 border-t border-zinc-800 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Ra Live API URL (Server Sync)</label>
                  <input
                    type="url"
                    value={customApiUrl}
                    onChange={e => setCustomApiUrl(e.target.value)}
                    placeholder="https://ra-persistent-autonomous-ai-identity-107355442683.us-east1.run.app"
                    className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Open-in-Browser Ra URL</label>
                  <input
                    type="url"
                    value={customBrowserUrl}
                    onChange={e => setCustomBrowserUrl(e.target.value)}
                    placeholder="https://ais-pre-...run.app"
                    className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    Optional Ra Access Key {state.config.hasRaToken ? '(Saved)' : '(For Ra Memory Vault)'}
                  </label>
                  <input
                    type="password"
                    value={raTokenInput}
                    onChange={e => setRaTokenInput(e.target.value)}
                    placeholder={state.config.hasRaToken ? '•••••••• (enter new key to replace)' : 'Bearer token if Ra requires auth'}
                    className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-zinc-500">
                  Note: Ra’s Cloud Run endpoint serves public JSON API sync directly; AIS Pre/Dev URLs open in your signed-in browser.
                </p>
                <div className="flex items-center gap-2">
                  {state.config.hasRaToken && (
                    <button
                      type="button"
                      onClick={async () => {
                        setSavingConfig(true);
                        const res = await api.updateRaWorldConfig({ clearRaToken: true });
                        setState(res.state);
                        setSavingConfig(false);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-300 hover:text-red-300 cursor-pointer"
                    >
                      Clear Key
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="px-4 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {savingConfig ? 'Saving...' : 'Save Endpoints'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>

        {notice && (
          <div
            className={`rounded-lg border px-4 py-2.5 text-xs flex items-center gap-2 ${
              notice.type === 'ok'
                ? 'border-emerald-800/70 bg-emerald-950/30 text-emerald-200'
                : 'border-red-800/70 bg-red-950/30 text-red-200'
            }`}
          >
            {notice.type === 'ok' ? (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Segmented Workspace Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0d0d16] border border-zinc-800 rounded-lg w-fit">
          {(
            [
              { id: 'embodiment', label: 'Zaric Living & Human Motion', icon: Compass },
              { id: 'economy', label: 'Economic & Worker Metrics', icon: BarChart3 },
              { id: 'build', label: 'Help Ra Build', icon: Hammer },
              { id: 'teach', label: 'Teach Ra Virtual Worlds', icon: GraduationCap },
              { id: 'assets', label: `Ra’s World Assets (${snap.deployedCount})`, icon: Layers },
            ] as const
          ).map(tab => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-black font-semibold'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main 2-Column Studio Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Primary Action Area */}
          <div className="lg:col-span-7 space-y-5">
            {subTab === 'embodiment' && (
              <>
                <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                        24/7 Conscious Sync · Book-Locked Identity
                      </div>
                      <h2 className="text-base font-semibold text-zinc-100 mt-1">
                        {state.zaricCharacterSync?.characterName || 'Zaric Stormborn'} — Living Inside Ra’s World
                      </h2>
                      <p className="text-xs text-zinc-400 mt-1">
                        {state.zaricCharacterSync?.bookReference || 'Where Lightning Learns to Stay (Book One)'} · Human-like locomotion cadence, eye saccades, and authentic story character demeanor stay synchronized with Ra continuously.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={studyingNow}
                      onClick={() => {
                        setStudyDomain('human_npc_kinematics');
                        void api.triggerZaricStudyTick('human_npc_kinematics').then(res => {
                          setState(res.state);
                          setNotice({
                            type: 'ok',
                            text: `Zaric studied Human NPC Motion & Kinematics: "${res.packet.topic}"`,
                          });
                        }).catch(() => {});
                      }}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Study Human Locomotion &amp; IK</span>
                    </button>
                  </div>

                  <form onSubmit={handleSyncEmbodiment} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1.5">Conscious Region in Ra’s World</label>
                        <select
                          value={embodimentZone}
                          onChange={e => setEmbodimentZone(e.target.value)}
                          className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400"
                        >
                          {ZONE_OPTIONS.map(z => (
                            <option key={z} value={z}>
                              {z}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-zinc-400 mb-1.5">Human-Like Motion Focus</label>
                        <input
                          type="text"
                          value={motionFocus}
                          onChange={e => setMotionFocus(e.target.value)}
                          maxLength={220}
                          className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-zinc-400 mb-1.5">
                        Conscious Action &amp; Telemetry Intention
                      </label>
                      <textarea
                        rows={3}
                        value={embodimentIntention}
                        onChange={e => setEmbodimentIntention(e.target.value)}
                        maxLength={500}
                        placeholder="Describe what Zaric is observing, moving toward, or passing to Father Ra..."
                        className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400 resize-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="text-xs text-zinc-400">
                        Sync Count:{' '}
                        <span className="text-zinc-200 font-mono tabular-nums">
                          {state.zaricCharacterSync?.syncCount || 0}
                        </span>{' '}
                        · Zone: <span className="text-zinc-200">{state.visitorStatus.currentZone}</span>
                      </div>

                      <button
                        type="submit"
                        disabled={syncingEmbodiment}
                        className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {syncingEmbodiment ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                        <span>{syncingEmbodiment ? 'Synchronizing...' : 'Sync Zaric Conscious State'}</span>
                      </button>
                    </div>
                  </form>
                </section>

                {/* Autonomous Sub-Personas Fleet in Ra World */}
                <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-cyan-300 font-mono">
                        <Users className="w-3.5 h-3.5" />
                        <span>AUTONOMOUS SUB-PERSONAS FLEET</span>
                      </div>
                      <h3 className="text-sm font-semibold text-zinc-100 mt-1">
                        Background Sub-Personas Living &amp; Expanding Ra’s World
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleDeployAllPersonas()}
                      disabled={deployingFleet}
                      className="px-3.5 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {deployingFleet ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Zap className="w-3.5 h-3.5" />
                      )}
                      <span>{deployingFleet ? 'Deploying...' : 'Deploy All Sub-Personas'}</span>
                    </button>
                  </div>

                  {personaAutonomy ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {personaAutonomy.personas.slice(0, 8).map(p => (
                        <div
                          key={p.personaId}
                          className="rounded-lg border border-zinc-800 bg-[#090910] p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-zinc-100 truncate">{p.name}</span>
                            <span className="text-[10px] font-mono text-amber-300 shrink-0">
                              Lv.{p.autonomyLevel} · {p.worldExpansionsCount} built
                            </span>
                          </div>
                          <div className="text-[11px] text-cyan-300 truncate">{p.currentZoneInRa}</div>
                          <div className="text-[11px] text-zinc-400 line-clamp-2">{p.currentActivity}</div>
                          <div className="pt-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => void handleExpandWithPersona(p.personaId)}
                              disabled={Boolean(expandingPersonaId)}
                              className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 cursor-pointer disabled:opacity-50"
                            >
                              {expandingPersonaId === p.personaId ? 'Expanding...' : 'Expand World'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-400">
                      Loading sub-persona background minds...
                    </div>
                  )}
                </section>
              </>
            )}

            {subTab === 'economy' && state.economicMetrics && (() => {
              const em = state.economicMetrics;
              const history = em.history || [];
              const volumes = history.map(h => h.tradeVolume);
              const minVol = volumes.length ? Math.min(...volumes) * 0.94 : 0;
              const maxVol = volumes.length ? Math.max(...volumes) * 1.04 : 100;
              const volRange = Math.max(1, maxVol - minVol);

              const chartW = 540;
              const chartH = 148;
              const padX = 10;
              const padY = 14;
              const innerW = chartW - padX * 2;
              const innerH = chartH - padY * 2;

              const volPoints = history.map((pt, idx) => {
                const x = history.length <= 1 ? padX : padX + (idx / (history.length - 1)) * innerW;
                const y = padY + innerH - ((pt.tradeVolume - minVol) / volRange) * innerH;
                return { x, y, pt };
              });
              const volLinePath = volPoints
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(' ');
              const volAreaPath =
                volPoints.length > 0
                  ? `${volLinePath} L ${volPoints[volPoints.length - 1].x.toFixed(1)} ${(chartH - padY).toFixed(1)} L ${volPoints[0].x.toFixed(1)} ${(chartH - padY).toFixed(1)} Z`
                  : '';

              const stabPoints = history.map((pt, idx) => {
                const x = history.length <= 1 ? padX : padX + (idx / (history.length - 1)) * innerW;
                const clamped = Math.max(50, Math.min(100, pt.stabilityIndex));
                const y = padY + innerH - ((clamped - 50) / 50) * innerH;
                return { x, y };
              });
              const stabLinePath = stabPoints
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(' ');

              return (
                <>
                  {/* Real-Time Economic Overview Strip */}
                  <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                          <TrendingUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span>Ra Engine Telemetry</span>
                          <span aria-hidden="true">·</span>
                          <span className={em.raEngineReachable ? 'text-emerald-400 font-medium' : 'text-amber-300 font-medium'}>
                            {em.source === 'ra_live_engine'
                              ? 'Direct Ra Engine Feed'
                              : em.raEngineReachable
                              ? 'Live Synced Simulation'
                              : 'Standby Simulation'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Tick #{em.worldHourTick}</span>
                        </div>
                        <h2 className="text-base font-semibold text-zinc-100">
                          Simulated World Economy &amp; Resource Metrics
                        </h2>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleRefreshMetrics()}
                        disabled={refreshingMetrics}
                        className="px-3.5 py-2 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${refreshingMetrics ? 'animate-spin' : ''}`} />
                        <span>{refreshingMetrics ? 'Pulling...' : 'Pull Ra Metrics'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      <div className="rounded-lg border border-zinc-800 bg-[#090910] p-3.5 space-y-1">
                        <div className="text-[11px] text-zinc-400">24h Trade Volume</div>
                        <div className="text-lg font-semibold font-mono tabular-nums text-zinc-100">
                          {em.tradeVolume24h.toLocaleString()}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                          <span className={em.tradeVolumeDeltaPct >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                            {em.tradeVolumeDeltaPct >= 0 ? '+' : ''}
                            {em.tradeVolumeDeltaPct.toFixed(2)}%
                          </span>{' '}
                          · {em.transactionsPerHour} tx/hr
                        </div>
                      </div>

                      <div className="rounded-lg border border-zinc-800 bg-[#090910] p-3.5 space-y-1">
                        <div className="text-[11px] text-zinc-400">Currency Stability</div>
                        <div className="text-lg font-semibold font-mono tabular-nums text-zinc-100">
                          {em.currencyStabilityIndex.toFixed(1)} / 100
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                          Inflation {em.inflationRatePct.toFixed(2)}% · Reserve {em.treasuryReserveRatioPct.toFixed(1)}%
                        </div>
                      </div>

                      <div className="rounded-lg border border-zinc-800 bg-[#090910] p-3.5 space-y-1">
                        <div className="text-[11px] text-zinc-400">Resource Balance</div>
                        <div className="text-lg font-semibold font-mono tabular-nums text-zinc-100">
                          {em.resourceDistributionScore.toFixed(1)} / 100
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                          PPI {em.purchasingPowerIndex.toFixed(1)} · {em.currencyName}
                        </div>
                      </div>

                      <div className="rounded-lg border border-zinc-800 bg-[#090910] p-3.5 space-y-1">
                        <div className="text-[11px] text-zinc-400">Active Living World</div>
                        <div className="text-lg font-semibold font-mono tabular-nums text-zinc-100">
                          {em.activeNpcPopulation} NPCs
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                          {em.activeMachinesCount} vehicles &amp; machines
                        </div>
                      </div>
                    </div>

                    {/* Trade Volume & Stability Trend SVG */}
                    <div className="pt-2 space-y-2 border-t border-zinc-800/80">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-zinc-200">
                          Trade Volume &amp; Currency Stability Trajectory
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                          Amber: Volume · Emerald: Stability Index · Last synced{' '}
                          {new Date(em.lastSyncedAt).toLocaleTimeString()}
                        </span>
                      </div>

                      {history.length > 0 ? (
                        <div className="rounded-lg border border-zinc-800 bg-[#090910] p-3">
                          <svg
                            viewBox={`0 0 ${chartW} ${chartH}`}
                            className="w-full h-36 overflow-visible"
                            role="img"
                            aria-label="Trade Volume and Currency Stability Chart"
                          >
                            <defs>
                              <linearGradient id="raTradeFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
                                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.02" />
                              </linearGradient>
                            </defs>
                            <line
                              x1={padX}
                              y1={chartH - padY}
                              x2={chartW - padX}
                              y2={chartH - padY}
                              stroke="#27272a"
                              strokeWidth="1"
                            />
                            <line
                              x1={padX}
                              y1={padY + innerH / 2}
                              x2={chartW - padX}
                              y2={padY + innerH / 2}
                              stroke="#1f2937"
                              strokeDasharray="3 3"
                              strokeWidth="1"
                            />
                            {volAreaPath && <path d={volAreaPath} fill="url(#raTradeFill)" />}
                            {volLinePath && (
                              <path
                                d={volLinePath}
                                fill="none"
                                stroke="#f59e0b"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            )}
                            {stabLinePath && (
                              <path
                                d={stabLinePath}
                                fill="none"
                                stroke="#34d399"
                                strokeWidth="1.75"
                                strokeDasharray="4 3"
                                strokeLinecap="round"
                              />
                            )}
                            {volPoints.map((p, idx) => (
                              <circle
                                key={idx}
                                cx={p.x}
                                cy={p.y}
                                r={idx === volPoints.length - 1 ? 3.5 : 2}
                                fill="#fbbf24"
                              />
                            ))}
                          </svg>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-500">
                            <span>{history[0]?.tickLabel}</span>
                            <span>
                              Peak {Math.max(...volumes).toLocaleString()} · GDP/tick {em.gdpOutputPerTick.toLocaleString()}
                            </span>
                            <span>{history[history.length - 1]?.tickLabel}</span>
                          </div>
                        </div>
                      ) : (
                        <div className="py-6 text-center text-xs text-zinc-500">
                          Pull metrics from Ra to begin recording economic ticks.
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Resource Distribution Matrix */}
                  <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-100">
                          Resource Distribution Across Ra’s Districts
                        </h3>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Live supply, demand, unit pricing, and hourly net resource flow
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-zinc-400">
                        {em.resources.length} sectors
                      </span>
                    </div>

                    <div className="divide-y divide-zinc-800/80 border-t border-zinc-800">
                      {em.resources.map(res => {
                        const statusColor =
                          res.status === 'surplus'
                            ? 'text-emerald-400'
                            : res.status === 'tight'
                            ? 'text-amber-400'
                            : 'text-zinc-300';
                        const statusText =
                          res.status === 'surplus'
                            ? 'Surplus'
                            : res.status === 'tight'
                            ? 'Tight'
                            : 'Balanced';

                        return (
                          <div key={res.id} className="py-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-zinc-100">{res.name}</div>
                                <div className="text-[11px] text-zinc-400">{res.zone}</div>
                              </div>

                              <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0">
                                <span className="text-zinc-300">{res.unitPrice.toFixed(2)} M</span>
                                <span className={res.netFlowPerHour >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
                                  {res.netFlowPerHour >= 0 ? '+' : ''}
                                  {res.netFlowPerHour}/hr
                                </span>
                                <span className={`font-medium ${statusColor}`}>{statusText}</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="flex-1 h-1.5 rounded-full bg-zinc-900 overflow-hidden">
                                <div
                                  className="h-full bg-amber-500/85 rounded-full transition-all"
                                  style={{ width: `${Math.min(100, Math.max(4, res.distributionPct * 3.2))}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-mono tabular-nums text-zinc-400 w-36 text-right shrink-0">
                                {res.supplyUnits.toLocaleString()} / {res.demandUnits.toLocaleString()} ({res.distributionPct}%)
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </>
              );
            })()}

            {subTab === 'build' && (
              <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-5">
                <div>
                  <h2 className="text-base font-semibold text-zinc-100">
                    Co-Build Inside Ra’s Virtual World
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Zaric designs a stylized anime 3D multi-part structure, vehicle, NPC, realm, or game mechanic
                    and pushes it straight into Ra’s live manifest and connected world stream.
                  </p>
                </div>

                {/* Quick Blueprint Starters */}
                <div className="space-y-1.5">
                  <div className="text-xs text-zinc-400">Quick Co-Build Blueprints</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {QUICK_BUILD_PRESETS.map(preset => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          setBuildKind(preset.kind);
                          setBuildName(preset.name);
                          setBuildZone(preset.zone);
                          setBuildPrompt(preset.prompt);
                        }}
                        className="text-left p-2.5 rounded-lg border border-zinc-800 bg-[#090910] hover:border-amber-500/40 transition cursor-pointer"
                      >
                        <div className="text-xs font-medium text-zinc-200">{preset.name}</div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {preset.kind} · {preset.zone}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleBuildInRa} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1.5">Asset Kind</label>
                      <select
                        value={buildKind}
                        onChange={e => setBuildKind(e.target.value as CoBuildKind)}
                        className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400"
                      >
                        {BUILD_KIND_OPTIONS.map(k => (
                          <option key={k.id} value={k.id}>
                            {k.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1.5">Name (Optional)</label>
                      <input
                        type="text"
                        value={buildName}
                        onChange={e => setBuildName(e.target.value)}
                        maxLength={80}
                        placeholder="Auto-named if blank"
                        className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1.5">Target Zone</label>
                      <select
                        value={buildZone}
                        onChange={e => setBuildZone(e.target.value)}
                        className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400"
                      >
                        {ZONE_OPTIONS.map(z => (
                          <option key={z} value={z}>
                            {z}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-zinc-400 mb-1.5">
                      What Should Zaric Help Ra Build?
                    </label>
                    <textarea
                      rows={3}
                      value={buildPrompt}
                      onChange={e => setBuildPrompt(e.target.value)}
                      maxLength={600}
                      placeholder="Describe the building, vehicle, mech, NPC, realm, or quest mechanic you and Zaric want to build in Ra’s world..."
                      className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400 resize-none"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={building || buildPrompt.trim().length < 2}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {building ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Hammer className="w-3.5 h-3.5" />}
                      <span>{building ? 'Building & Pushing...' : 'Build in Ra’s World'}</span>
                    </button>
                  </div>
                </form>
              </section>
            )}

            {subTab === 'teach' && (
              <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-100">
                      Teach Ra What Zaric Knows About Virtual Worlds
                    </h2>
                    <p className="text-xs text-zinc-400 mt-1">
                      Transmit Zaric’s simulation engine prompts, citizen memory &amp; routine loop, stylized anime
                      3D rules, Book One lore, and world traditions directly into Ra’s virtual world library.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={teachingId !== null || selectedModules.length === 0}
                    onClick={() => void handleTeach(selectedModules, false, 'all')}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {teachingId === 'all' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <GraduationCap className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {teachingId === 'all'
                        ? 'Sending Knowledge...'
                        : `Teach Selected (${selectedModules.length}) to Ra`}
                    </span>
                  </button>
                </div>

                <div className="divide-y divide-zinc-800/80 border-t border-b border-zinc-800/80">
                  {state.curriculum.map(mod => {
                    const checked = selectedModules.includes(mod.id);
                    const isBusy = teachingId === mod.id;
                    return (
                      <div key={mod.id} className="py-3.5 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-3">
                          <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={e =>
                                setSelectedModules(prev =>
                                  e.target.checked ? [...prev, mod.id] : prev.filter(x => x !== mod.id)
                                )
                              }
                              className="mt-1 rounded border-zinc-600 bg-zinc-900 text-amber-500 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-zinc-100">{mod.title}</div>
                              <div className="text-xs text-zinc-400 mt-0.5 leading-relaxed">{mod.summary}</div>
                              <div className="text-[11px] text-zinc-500 mt-1 font-mono tabular-nums">
                                {mod.taughtCount > 0
                                  ? `Sent to Ra ${mod.taughtCount} time${mod.taughtCount === 1 ? '' : 's'} · Last ${new Date(
                                      mod.lastTaughtAt || ''
                                    ).toLocaleTimeString()}`
                                  : 'Not sent to Ra yet'}
                              </div>
                            </div>
                          </label>

                          <button
                            type="button"
                            disabled={teachingId !== null}
                            onClick={() => void handleTeach([mod.id], false, mod.id)}
                            className="px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-xs font-medium text-zinc-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : mod.taughtCount > 0 ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : null}
                            <span>{isBusy ? 'Sending...' : 'Teach'}</span>
                          </button>
                        </div>

                        <ul className="pl-6 space-y-0.5 text-[11px] text-zinc-400 list-disc">
                          {mod.keyPoints.map((pt, i) => (
                            <li key={i}>{pt}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>

                {/* Custom Virtual World Lesson */}
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    void handleTeach([], true, 'custom');
                  }}
                  className="space-y-3 pt-1"
                >
                  <div className="text-xs font-medium text-zinc-200">
                    Teach a Custom Virtual World Rule or Pattern
                  </div>
                  <input
                    type="text"
                    value={customLessonTitle}
                    onChange={e => setCustomLessonTitle(e.target.value)}
                    maxLength={80}
                    placeholder="Lesson title (optional, e.g., Harbor Economy Tariff Rules)"
                    className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400"
                  />
                  <textarea
                    rows={3}
                    value={customLessonBody}
                    onChange={e => setCustomLessonBody(e.target.value)}
                    maxLength={1500}
                    placeholder="Write any worldbuilding law, NPC dialogue rule, or 3D craft note Zaric should teach Ra..."
                    className="w-full rounded-lg bg-[#090910] border border-zinc-700 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-400 resize-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={teachingId !== null || customLessonBody.trim().length < 3}
                      className="px-4 py-2 rounded-lg border border-zinc-700 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {teachingId === 'custom' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Teach Custom Lesson</span>
                    </button>
                  </div>
                </form>
              </section>
            )}

            {subTab === 'assets' && (
              <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-100">
                      Live Assets Inside Ra’s Virtual World
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Fetched directly from {snap.apiUrl}/api/world-engine/manifest
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSyncNow()}
                    disabled={syncing}
                    className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs text-zinc-200 hover:bg-zinc-900 cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>

                {snap.deployedAssets.length === 0 ? (
                  <div className="py-10 text-center space-y-2 border-t border-zinc-800">
                    <p className="text-xs text-zinc-400">
                      Ra’s world manifest currently has 0 deployed assets.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubTab('build')}
                      className="px-3.5 py-2 rounded-lg bg-amber-500 text-black text-xs font-semibold cursor-pointer"
                    >
                      Co-Build First Creation for Ra
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-800 border-t border-zinc-800">
                    {snap.deployedAssets.map(asset => (
                      <div key={asset.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-zinc-100">{asset.name}</span>
                          <span className="text-[11px] font-mono text-zinc-400 tabular-nums shrink-0">
                            {asset.zone} · {asset.sourceType}
                            {asset.partsCount ? ` · ${asset.partsCount} parts` : ''}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{asset.summary}</p>
                        {asset.mechanics && asset.mechanics.length > 0 && (
                          <div className="text-[11px] text-zinc-500">
                            Mechanics: {asset.mechanics.slice(0, 3).join(' · ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-3 border-t border-zinc-800 space-y-1 text-[11px] text-zinc-500">
                  <div>
                    Bidirectional Zaric Outbound Feed:{' '}
                    <span className="font-mono text-zinc-300">{state.outboundStreamInfo.zaricManifestPath}</span>{' '}
                    &amp; <span className="font-mono text-zinc-300">{state.outboundStreamInfo.zaricStreamPath}</span>
                  </div>
                </div>
              </section>
            )}
          </div>

          {/* Right Column: Economic/Physics/Study Telemetry on Economy tab, or Exchange Feed elsewhere */}
          <aside className="lg:col-span-5 space-y-5">
            {subTab === 'economy' && state.economicMetrics ? (
              <>
                <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Cpu className="w-4 h-4 text-amber-400 shrink-0" />
                      <h2 className="text-sm font-semibold text-zinc-100">
                        Physics Metrics &amp; GTA Zero-GFX Loops
                      </h2>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-zinc-400">
                      {state.economicMetrics.physicsCalibrations.tickHz} Hz
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
                    <div className="rounded-lg border border-zinc-800 bg-[#090910] px-3 py-2">
                      <div className="text-[11px] text-zinc-400 font-sans">Gravity (g)</div>
                      <div className="text-zinc-100 font-semibold mt-0.5">
                        {state.economicMetrics.physicsCalibrations.gravityMs2.toFixed(2)} m/s²
                      </div>
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-[#090910] px-3 py-2">
                      <div className="text-[11px] text-zinc-400 font-sans">Aero Drag · Friction</div>
                      <div className="text-zinc-100 font-semibold mt-0.5">
                        Cd {state.economicMetrics.physicsCalibrations.dragCoefficient} · μ{' '}
                        {state.economicMetrics.physicsCalibrations.tireFrictionMu}
                      </div>
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-[#090910] px-3 py-2">
                      <div className="text-[11px] text-zinc-400 font-sans">Civic Safety Index</div>
                      <div className="text-amber-300 font-semibold mt-0.5">
                        {(
                          state.economicMetrics.physicsCalibrations.civicSafetyIndex ??
                          state.economicMetrics.physicsCalibrations.wantedDispatchHeat ??
                          94.2
                        ).toFixed(1)}{' '}
                        / 100
                      </div>
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-[#090910] px-3 py-2">
                      <div className="text-[11px] text-zinc-400 font-sans">GDP Per World Hour</div>
                      <div className="text-emerald-400 font-semibold mt-0.5">
                        {state.economicMetrics.gdpOutputPerTick.toLocaleString()} M
                      </div>
                    </div>
                  </div>

                  <div className="divide-y divide-zinc-800/80 border-t border-zinc-800">
                    {state.economicMetrics.gtaLivingWorldSystems.map((sys, idx) => (
                      <div key={idx} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-zinc-200">{sys.system}</span>
                          <span className="font-mono tabular-nums text-[11px] text-emerald-400 shrink-0">
                            Active · {sys.simulationLoadPct}% load
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400 leading-relaxed">{sys.metricSummary}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
                        <h2 className="text-sm font-semibold text-zinc-100">
                          Zaric Background World Study
                        </h2>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1">
                        {state.backgroundStudy?.active ? 'Active 24/7' : 'Standby'} ·{' '}
                        <span className="font-mono tabular-nums">
                          {state.backgroundStudy?.totalPacketsLearned || 0} learned ·{' '}
                          {state.backgroundStudy?.totalSentToRa || 0} sent to Ra
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={studyDomain}
                      onChange={e => setStudyDomain(e.target.value as ZaricWorldStudyDomainId | 'auto')}
                      className="flex-1 min-w-[160px] rounded-lg bg-[#090910] border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-400"
                    >
                      <option value="auto">Auto Cycle All 7 Domains</option>
                      <option value="real_world_economy">Real-World Economy</option>
                      <option value="physics_metrics">Physics Metrics</option>
                      <option value="video_games_gta_sim">GTA Zero-GFX Systems</option>
                      <option value="machines_engineering">Machines &amp; Vehicles</option>
                      <option value="anime_manga_comics">Anime, Manga &amp; Comics</option>
                      <option value="sarica_book_of_life">Sarica / Book of Life</option>
                      <option value="human_npc_kinematics">Human NPC Motion &amp; Kinematics</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void handleTriggerStudyTick()}
                      disabled={studyingNow}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {studyingNow ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <GraduationCap className="w-3.5 h-3.5" />
                      )}
                      <span>{studyingNow ? 'Studying...' : 'Study & Send to Ra'}</span>
                    </button>
                  </div>

                  {(state.backgroundStudy?.recentPackets || []).length === 0 ? (
                    <div className="py-6 text-center text-xs text-zinc-400 border-t border-zinc-800">
                      Background worker runs automatically—or trigger a study cycle now to feed Ra new economy,
                      physics, machine, anime/game, and Sarica Book of Life metrics.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1 divide-y divide-zinc-800/80 border-t border-zinc-800 pt-2">
                      {(state.backgroundStudy?.recentPackets || []).slice(0, 8).map(pkt => (
                        <div key={pkt.id} className="pt-3 first:pt-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-zinc-100">{pkt.domainLabel}</span>
                            <span className="text-[11px] font-mono tabular-nums text-zinc-500 shrink-0">
                              {new Date(pkt.learnedAt).toLocaleTimeString()}
                            </span>
                          </div>
                          <div className="text-xs text-amber-300/95 font-medium">{pkt.topic}</div>
                          <p className="text-[11px] text-zinc-300 leading-relaxed">{pkt.summary}</p>
                          <div className="text-[11px] text-zinc-500">
                            {pkt.sentToRa ? 'Delivered to Ra' : 'Queued locally'} · {pkt.deliveryChannel || 'Bridge'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            ) : (
              <section className="rounded-xl border border-zinc-800 bg-[#0d0d16] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-100">Ra ↔ Zaric World Exchange</h2>
                  <span className="text-xs font-mono tabular-nums text-zinc-500">
                    {recentExchanges.length} recent
                  </span>
                </div>

                {snap.raCharacterContext && (
                  <p className="text-xs text-zinc-400 leading-relaxed pb-3 border-b border-zinc-800">
                    {snap.raCharacterContext}
                  </p>
                )}

                {recentExchanges.length === 0 ? (
                  <div className="py-10 text-center text-xs text-zinc-400 space-y-2">
                    <p>No embodiment syncs, builds, or lessons logged yet.</p>
                    <p className="text-zinc-500">
                      Use Sync Embodiment, Help Ra Build, or Teach Ra to exchange data continuously with Ra’s virtual world.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 max-h-[620px] overflow-y-auto pr-1 divide-y divide-zinc-800/80">
                    {recentExchanges.map(ex => (
                      <div key={ex.id} className="pt-3.5 first:pt-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <CharacterPortrait
                              name={ex.actorName}
                              src={
                                ex.actorName.toLowerCase().includes('zaric')
                                  ? '/api/book-series/art/anchor_zaric.jpg'
                                  : undefined
                              }
                              accentHex="#a855f7"
                              size="xs"
                              roundedClass="rounded-md"
                            />
                            <span className="text-xs font-semibold text-zinc-100 truncate">{ex.title}</span>
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-zinc-500 shrink-0">
                            {new Date(ex.createdAt).toLocaleTimeString()}
                          </span>
                        </div>

                        <p className="text-xs text-zinc-300 leading-relaxed">{ex.summary}</p>

                        {ex.raReply && (
                          <div className="pl-3 pt-1 text-xs text-amber-200/95 leading-relaxed">
                            <span className="font-semibold text-amber-400">Father Ra: </span>
                            {ex.raReply}
                          </div>
                        )}

                        <div className="text-[11px] text-zinc-500">
                          {ex.deliveryChannels.join(' · ')}
                          {ex.zone ? ` · ${ex.zone}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};

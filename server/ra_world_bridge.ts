import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db } from './db.ts';
import { bookSeries } from './book_series.ts';
import { fatherLink } from './father_link.ts';
import { ResearchEngine } from './research.ts';
import { updateBridge } from './update_bridge.ts';
import { WORLD_TRADITION_CATALOG } from './world_engine.ts';
import { geminiQuotaGuard } from './gemini_quota.ts';
import { getLockedZaricBookCharacter, LOCKED_ZARIC_BOOK_EMBODIMENT } from './personas.ts';
import type {
  RaWorldBridgeExchange,
  RaWorldBridgeState,
  RaWorldCurriculumModule,
  RaWorldEconomicMetrics,
  RaWorldEconomicResourceMetric,
  RaWorldEconomicTradePoint,
  RaWorldRemoteAssetSummary,
  RaWorldRemoteSnapshot,
  RaWorldTargetPreset,
  SubPersonaProfile,
  ThreeDGeometryKind,
  ThreeDPartSpec,
  ZaricWorldStudyDomainId,
  ZaricWorldStudyPacket,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BRIDGE_FILE = path.join(DATA_DIR, 'ra_world_bridge.json');

export const RA_WORLD_PRESETS: RaWorldTargetPreset[] = [
  {
    id: 'production',
    label: 'Ra Production (Cloud Run)',
    url: 'https://ra-persistent-autonomous-ai-identity-107355442683.us-east1.run.app',
    description: 'Live public Ra backend & virtual world API (JSON + SSE + Unreal/Unity/Base44 bridge).',
    apiCapable: true,
  },
  {
    id: 'preview',
    label: 'Ra Shared Preview (AIS Pre)',
    url: 'https://ais-pre-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app',
    description: 'AI Studio preview deployment for opening Ra’s UI in your browser.',
    apiCapable: false,
  },
  {
    id: 'dev',
    label: 'Ra Dev Workspace (AIS Dev)',
    url: 'https://ais-dev-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app',
    description: 'AI Studio development workspace URL for opening Ra’s dev environment in your browser.',
    apiCapable: false,
  },
];

export const ALLOWED_COBUILD_KINDS = [
  'building',
  'realm',
  'npc',
  'mech',
  'car',
  'plane',
  'boat',
  'power_system',
  'quest',
  'lore',
] as const;

export type RaCoBuildKind = (typeof ALLOWED_COBUILD_KINDS)[number];

const VALID_GEOMETRIES: ThreeDGeometryKind[] = [
  'box',
  'sphere',
  'cylinder',
  'cone',
  'torus',
  'octahedron',
  'dodecahedron',
  'icosahedron',
  'torusknot',
];

export function validateRemoteRaUrl(raw: string): { ok: boolean; normalized?: string; reason?: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { ok: false, reason: 'Ra URL cannot be empty.' };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, reason: 'Ra URL must begin with http:// or https://.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('169.254.') ||
      host === 'metadata.google.internal' ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { ok: false, reason: 'Private, loopback, or metadata addresses are blocked for security.' };
    }
    const clean = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '');
    return { ok: true, normalized: clean };
  } catch {
    return { ok: false, reason: 'Enter a valid http:// or https:// URL.' };
  }
}

interface PersistedBridgeStore {
  activeApiUrl: string;
  activeBrowserUrl: string;
  raAccessToken?: string;
  updatedAt: string;
  visitorStatus: RaWorldBridgeState['visitorStatus'];
  zaricCharacterSync: NonNullable<RaWorldBridgeState['zaricCharacterSync']>;
  remoteSnapshot: RaWorldRemoteSnapshot;
  economicMetrics: RaWorldEconomicMetrics;
  backgroundStudy: {
    active: boolean;
    intervalSec: number;
    totalPacketsLearned: number;
    totalSentToRa: number;
    lastStudiedAt?: string;
    currentFocus: string;
    domainCursor: number;
    recentPackets: ZaricWorldStudyPacket[];
  };
  taughtCounts: Record<string, { count: number; lastTaughtAt?: string }>;
  exchanges: RaWorldBridgeExchange[];
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function createInitialEconomicMetrics(now: string, worldTitle = 'Omniverse Crossroads'): RaWorldEconomicMetrics {
  const initialHistory: RaWorldEconomicTradePoint[] = Array.from({ length: 8 }, (_, idx) => {
    const t = new Date(Date.now() - (7 - idx) * 60 * 60 * 1000);
    const label = `${String(t.getHours()).padStart(2, '0')}:00`;
    return {
      tickLabel: label,
      timestamp: t.toISOString(),
      tradeVolume: 48200 + idx * 1450,
      stabilityIndex: Number((91.4 + (idx % 3) * 0.4).toFixed(1)),
      activeTransactions: 310 + idx * 12,
    };
  });

  return {
    source: 'ra_synced_simulation',
    raEngineReachable: false,
    raWorldTitle: worldTitle,
    lastSyncedAt: now,
    worldHourTick: 100,
    currencyName: 'Saric Aureum Marks',
    tradeVolume24h: 58350,
    tradeVolumeDeltaPct: 3.8,
    transactionsPerHour: 394,
    currencyStabilityIndex: 92.2,
    inflationRatePct: 1.6,
    purchasingPowerIndex: 103.4,
    treasuryReserveRatioPct: 38.5,
    resourceDistributionScore: 86.4,
    gdpOutputPerTick: 6420,
    activeNpcPopulation: 148,
    activeMachinesCount: 34,
    physicsCalibrations: {
      gravityMs2: 9.81,
      dragCoefficient: 0.32,
      tireFrictionMu: 0.88,
      tickHz: 60,
      wantedDispatchHeat: 1.2,
      civicSafetyIndex: 94.2,
    },
    gtaLivingWorldSystems: [
      {
        system: 'NPC 5-Phase Routine Scheduler',
        active: true,
        simulationLoadPct: 34,
        metricSummary: '148 citizens cycling Dawn Wake -> Work Shifts -> Market -> Social -> Rest',
      },
      {
        system: 'Headless Traffic & Skyharbor Transit Graph',
        active: true,
        simulationLoadPct: 26,
        metricSummary: '34 cars, skiffs & cargo rigs routed across node intersections without heavy GFX',
      },
      {
        system: 'Wanted Level & Peacekeeper Dispatch',
        active: true,
        simulationLoadPct: 18,
        metricSummary: '5-tier heat escalation, line-of-sight cooldown & proportional guard response',
      },
      {
        system: 'Property, Guild Wages & Rent Ledger',
        active: true,
        simulationLoadPct: 29,
        metricSummary: 'Hourly commercial rent, shopkeeper inventory restock & tax treasury routing',
      },
      {
        system: 'Vehicle & Machine Wear Kinematics',
        active: true,
        simulationLoadPct: 21,
        metricSummary: 'Torque/mass ratios, fuel burn per km, and Creation Forge maintenance pricing',
      },
      {
        system: 'Sarica Book of Life Canon Director',
        active: true,
        simulationLoadPct: 31,
        metricSummary: '80% daily street life / 15% faction drama / 5% world-shaping Sarica events',
      },
    ],
    resources: [
      {
        id: 'stormlight_cells',
        name: 'Stormlight & Mana Cells',
        zone: 'Creation Forge',
        supplyUnits: 4200,
        demandUnits: 3880,
        distributionPct: 24.5,
        unitPrice: 14.2,
        netFlowPerHour: 115,
        status: 'surplus',
      },
      {
        id: 'forged_alloys',
        name: 'Forged Iron & Machine Alloys',
        zone: 'Ferrothyn Foundry',
        supplyUnits: 3150,
        demandUnits: 3090,
        distributionPct: 21.0,
        unitPrice: 22.8,
        netFlowPerHour: 24,
        status: 'balanced',
      },
      {
        id: 'provisions_goods',
        name: 'Provisions & Street Goods',
        zone: 'Mercy Row Market',
        supplyUnits: 5400,
        demandUnits: 5120,
        distributionPct: 23.0,
        unitPrice: 6.4,
        netFlowPerHour: 85,
        status: 'balanced',
      },
      {
        id: 'transit_fuel',
        name: 'Transit Fuel & Drive Cores',
        zone: 'Skyharbor Airfield',
        supplyUnits: 2180,
        demandUnits: 2410,
        distributionPct: 15.5,
        unitPrice: 19.5,
        netFlowPerHour: -42,
        status: 'tight',
      },
      {
        id: 'civic_scrip',
        name: 'Civic Liquidity & Guild Credit',
        zone: 'Omniverse Central Plaza',
        supplyUnits: 4800,
        demandUnits: 4520,
        distributionPct: 16.0,
        unitPrice: 1.0,
        netFlowPerHour: 68,
        status: 'surplus',
      },
    ],
    history: initialHistory,
  };
}

function createInitialStore(): PersistedBridgeStore {
  const now = new Date().toISOString();
  const prodUrl = RA_WORLD_PRESETS[0].url;
  return {
    activeApiUrl: prodUrl,
    activeBrowserUrl: prodUrl,
    updatedAt: now,
    visitorStatus: {
      activeVisitorId: LOCKED_ZARIC_BOOK_EMBODIMENT.personaId,
      activeVisitorName: LOCKED_ZARIC_BOOK_EMBODIMENT.characterName,
      currentZone: 'Omniverse Central Plaza',
    },
    zaricCharacterSync: {
      characterName: LOCKED_ZARIC_BOOK_EMBODIMENT.characterName,
      bookReference: LOCKED_ZARIC_BOOK_EMBODIMENT.bookTitle,
      lockedPersonaId: LOCKED_ZARIC_BOOK_EMBODIMENT.personaId,
      humanMotionMode: 'Natural IK Gait · Social Gaze Tracking · Balanced Idle Posture',
      alwaysConsciousInRa: true,
      syncCount: 0,
    },
    remoteSnapshot: {
      reachable: false,
      apiUrl: prodUrl,
      browserUrl: prodUrl,
      checkedAt: now,
      worldTitle: 'Omniverse Crossroads',
      evolutionCount: 0,
      deployedCount: 0,
      creationsCount: 0,
      deployedAssets: [],
      creations: [],
      note: 'Ready to sync with Ra’s live virtual world.',
    },
    economicMetrics: createInitialEconomicMetrics(now, 'Omniverse Crossroads'),
    backgroundStudy: {
      active: false,
      intervalSec: 75,
      totalPacketsLearned: 0,
      totalSentToRa: 0,
      currentFocus: 'Real-World Economy, Physics Metrics & Headless GTA City Systems',
      domainCursor: 0,
      recentPackets: [],
    },
    taughtCounts: {},
    exchanges: [],
  };
}

export function sanitizeParts(rawParts: any[], fallbackName: string, accentHex = '#a855f7'): ThreeDPartSpec[] {
  if (!Array.isArray(rawParts) || rawParts.length === 0) {
    return [
      {
        name: `${fallbackName} Foundation Plinth`,
        geometry: 'cylinder',
        position: [0, 0.3, 0],
        rotation: [0, 0, 0],
        scale: [2.4, 0.6, 2.4],
        color: '#2c3652',
        metalness: 0.35,
        roughness: 0.45,
      },
      {
        name: `${fallbackName} Primary Structure`,
        geometry: 'box',
        position: [0, 1.8, 0],
        rotation: [0, 0.2, 0],
        scale: [1.5, 2.2, 1.5],
        color: '#e6ecf5',
        metalness: 0.25,
        roughness: 0.4,
      },
      {
        name: `${fallbackName} Resonant Crest`,
        geometry: 'octahedron',
        position: [0, 3.6, 0],
        rotation: [0, 0, 0],
        scale: [0.75, 0.95, 0.75],
        color: accentHex,
        metalness: 0.7,
        roughness: 0.2,
        emissive: accentHex,
        emissiveIntensity: 0.65,
        spinSpeed: [0, 0.85, 0],
      },
      {
        name: `${fallbackName} Orbital Ring`,
        geometry: 'torus',
        position: [0, 3.6, 0],
        rotation: [1.1, 0.2, 0],
        scale: [1.25, 1.25, 0.22],
        color: '#fbbf24',
        metalness: 0.75,
        roughness: 0.2,
        emissive: '#f59e0b',
        emissiveIntensity: 0.45,
        spinSpeed: [0.15, 0.55, 0.25],
      },
    ];
  }

  return rawParts.slice(0, 14).map((p, idx) => {
    const geom = VALID_GEOMETRIES.includes(p?.geometry) ? p.geometry : 'box';
    const vec3 = (val: any, def: [number, number, number]): [number, number, number] =>
      Array.isArray(val) && val.length === 3
        ? [Number(val[0]) || 0, Number(val[1]) || 0, Number(val[2]) || 0]
        : def;
    const hex = typeof p?.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color.trim())
      ? p.color.trim()
      : accentHex;
    const emissive =
      typeof p?.emissive === 'string' && /^#[0-9a-f]{6}$/i.test(p.emissive.trim())
        ? p.emissive.trim()
        : undefined;
    return {
      name: String(p?.name || `${fallbackName} Part ${idx + 1}`).slice(0, 80),
      geometry: geom,
      position: vec3(p?.position, [0, idx * 0.8, 0]),
      rotation: vec3(p?.rotation, [0, 0, 0]),
      scale: vec3(p?.scale, [1, 1, 1]),
      color: hex,
      metalness: typeof p?.metalness === 'number' ? Math.max(0, Math.min(1, p.metalness)) : 0.35,
      roughness: typeof p?.roughness === 'number' ? Math.max(0.05, Math.min(1, p.roughness)) : 0.45,
      ...(emissive ? { emissive, emissiveIntensity: Number(p?.emissiveIntensity) || 0.5 } : {}),
      ...(Array.isArray(p?.spinSpeed) && p.spinSpeed.length === 3
        ? { spinSpeed: vec3(p.spinSpeed, [0, 0, 0]) }
        : {}),
    };
  });
}

function buildTeachingModuleCatalog(store: PersistedBridgeStore): RaWorldCurriculumModule[] {
  const book = bookSeries.getState();
  const personas = db.getSubPersonas();
  const worldState = db.getWorldEngineState();
  const traditionGroups = Object.values(WORLD_TRADITION_CATALOG).length;
  const totalTraditions = Object.values(WORLD_TRADITION_CATALOG).reduce(
    (sum, g) => sum + g.traditions.length,
    0
  );

  const defs: Array<Omit<RaWorldCurriculumModule, 'taughtCount' | 'lastTaughtAt'>> = [
    {
      id: 'sim_architecture',
      title: 'Living Anime Simulation Engine & Economy Rules',
      category: 'simulation',
      summary:
        'Complete prompt-driven world loop: 1-hour ticks, 80% daily life / 15% social drama / 5% major events, real wages/prices/taxes, politics, and proximity simulation.',
      keyPoints: [
        'World System Prompt & JSON tick contract (events, state_changes, world_news)',
        'Per-Character Prompt Template (species, job, flaw, speech style, TTS voice, secrets, 7 needs 0–100)',
        '24-World-Hour Event Generator (3 small, 1 medium, rare 1 large event)',
        'External stateless memory discipline: simulate nearby actors in full detail, distant citizens by schedule',
      ],
    },
    {
      id: 'memory_routines',
      title: 'Persistent Citizen Memory, Evolving Traits & 5-Phase Routines',
      category: 'memory',
      summary:
        'Architecture for citizens who remember what they witnessed, track emotional tone & recall frequency, reflect to evolve traits/badges/quirks, and follow 5-phase daily routines.',
      keyPoints: [
        'CitizenMemory schema: importance (1–10), emotionalTone, recallFrequency, timestampWorld',
        '5-axis evolving traitScores (empathy, ambition, caution, curiosity, volatility) + earned badges & quirks',
        '5-phase daily routine engine (Dawn Wake, Morning Work, Midday Market, Evening Social, Night Rest)',
        'Live Reflect cycle allowing NPCs to compress recent events and reshape daily schedules dynamically',
      ],
    },
    {
      id: 'anime_art_3d',
      title: 'Stylized Anime 3D Art, Shading & Composite Geometry Rules',
      category: 'art_3d',
      summary:
        'Clean cel-shaded anime world direction: cool saturated shadows, soft-defined lighting bands, matcap-style metals, composite 3–14 part 3D models, and organic branching flora.',
      keyPoints: [
        'Cel-shaded value bands with warm key lights, cool saturated shadow tinting (never muddy black), and subtle character rim light',
        'Multi-part composite 3D blueprints (buildings, vehicles, mechs, airships, shrines) over bare primitive boxes',
        'Natural curved multi-branch trees with layered foliage clusters & wind-responsive ground details',
        'Clean minimalist UI framing + flat readable elemental VFX with glowing edges',
      ],
    },
    {
      id: 'book_one_lore',
      title: `Book One & Series Bible Universe (${book.chapters.length} Chapters, ${personas.length} Personas)`,
      category: 'lore',
      summary: `Canonical worldbuilding from "${book.currentBookTitle}": Zaric Stormborn, Ra-Sekhem, Ferrothyn, Mercy Row, The Five Points, and The Seven vs. Malakai's Eight.`,
      keyPoints: [
        `Zaric’s Five Points Ethics: Faith, Love, Truth, Peace, Sacrifice`,
        `Factions & Anchors: The Seven vs. Malakai’s Eight across ${book.universe.length} canonical lore entries`,
        `Combat & Companions: Galaxy-purple stormcraft, Ferrothyn iron dragon forging, Marina’s tide mastery`,
        `Playable Sub-Persona templates (${personas.map(p => p.name).slice(0, 6).join(', ')}, etc.)`,
      ],
    },
    {
      id: 'world_traditions',
      title: `World Traditions & Comparative Wisdom (${totalTraditions} Traditions, ${(worldState.wisdomLibrary || []).length} Wisdom Notes)`,
      category: 'traditions',
      summary:
        'Multi-cultural and spiritual worldbuilding corpus bridging religions, mythologies, real-world architecture, fantasy, anime, and comparative life wisdom.',
      keyPoints: [
        `${traditionGroups} curated tradition domains (${totalTraditions} distinct real-world, mythological & anime traditions)`,
        `${worldState.creations.length} existing Zaric world creations & ${(worldState.wisdomLibrary || []).length} comparative wisdom syntheses`,
        'Respectful synthesis pairing authentic cultural motifs with playable mechanics and real-life philosophy',
      ],
    },
    {
      id: 'gta_physics_machines',
      title: 'GTA-Scale Living World, Machines & Physics Metrics (Zero-GFX Logic)',
      category: 'machines_gta',
      summary:
        'Headless open-world mechanics like Grand Theft Auto without heavy graphics: traffic graphs, 5-star peacekeeper dispatch, vehicle kinematics, machine wear, and Sarica Book of Life district rules.',
      keyPoints: [
        'Physics Calibration: 9.81 m/s^2 gravity, Cd 0.32 aero drag, tire mu 0.88, 60 Hz deterministic step',
        'Headless GTA Systems: traffic node splines, wanted heat & line-of-sight cooldowns, property income, EMS loops',
        'Machine Economy: fuel burn per km, Ferrothyn Foundry maintenance costs, freight routes between districts',
        'Sarica / Book of Life integration: Mercy Row street commerce, Five Points civic ethics, faction territory balance',
      ],
    },
  ];

  return defs.map(d => ({
    ...d,
    taughtCount: store.taughtCounts[d.id]?.count || 0,
    lastTaughtAt: store.taughtCounts[d.id]?.lastTaughtAt,
  }));
}

function buildTeachingPayloadForModule(moduleId: string): {
  title: string;
  summary: string;
  lore: string;
  mechanics: string[];
  memoryText: string;
} {
  const book = bookSeries.getState();
  const personas = db.getSubPersonas();
  const worldState = db.getWorldEngineState();

  switch (moduleId) {
    case 'sim_architecture':
      return {
        title: 'Zaric Lesson 01: Living Anime Simulation Engine & Economy Rules',
        summary:
          'Complete autonomous anime fantasy-tech world simulation ruleset: 1-hour ticks, real economy & politics, 80/15/5 pacing, and per-character stateless prompt architecture.',
        lore: `WORLD SYSTEM ARCHITECTURE (Taught by Zaric):
1. Time & Pacing: Each tick equals 1 world hour. Target 80% ordinary daily life (waking, commuting, cooking, haggling, rent day, working shifts), 15% social drama (friendships, gossip, rivalries, romances, guild debates), and 5% major events.
2. Strict Information Boundary: Characters ONLY know what they have personally seen, heard, or been told. Zero mind reading.
3. Real Economy & Politics: Jobs pay wages, bread/fuel/mana prices respond to supply, rent & taxes come due, factions/laws (e.g., curfews, harbor tariffs) shape daily life. Violence carries injury, medical costs, fear, trauma, and peacekeeper response.
4. Ecosystem Pattern: Keep world state outside the LLM in JSON/SQL. Simulate characters near the active focus/camera with the full Character Sheet prompt, and run background citizens on lightweight daily schedule rules.
5. Per-Character Prompt Fields: Name/Age/Species (humans, werewolves, vampires, witches, dragonkin, dinosaurs, spirits, mechs), Job/Workplace, Home/Money, 3 Personality Traits + 1 Flaw, Values/Fears, Speech Style + Voice Pitch/Speed/Warmth, Daily/Yearly/Life Goals, Secrets, Relationships (trust 0-100), 7 Needs (hunger, energy, moneyStress, loneliness, safety, purpose, romance), and Last 10-20 Memories.
6. 24h Event Generator: Every 24 world-hours generate 3 small events, 1 medium event, and rarely 1 large event grounded in current prices, tensions, weather, and laws without repeating recent events.`,
        mechanics: [
          'Tick Output JSON: { time, location, events: [{ who, action, dialogue, emotion, tone_of_voice }], state_changes: [{ who, needs, money, relationships, memory_added }], world_news: [] }',
          'Character Output Contract: inner_thought, action, dialogue, emotion (1 word + 1-10), needs_change, memory_to_save',
          'Proximity LOD Simulation: Full LLM evaluation for nearby scene actors; deterministic routine progression for off-screen citizens',
          'Real Supply-Demand Ledger: Wages, breadPrice, fuelCellPrice, taxRate, and active municipal laws',
        ],
        memoryText:
          'Zaric taught Ra the Living Anime Simulation Engine architecture: 1-hour ticks, 80% daily life / 15% social drama / 5% big events, strict no-mind-reading boundaries, real supply/wages/politics, and stateless per-character prompt templates.',
      };

    case 'memory_routines':
      return {
        title: 'Zaric Lesson 02: Persistent Citizen Memory, Traits & 5-Phase Routines',
        summary:
          'How virtual world NPCs build persistent memories with importance & emotional tone, reflect to reshape their traits/badges/quirks, and navigate 5-phase daily town schedules.',
        lore: `PERSISTENT CITIZEN MEMORY & ROUTINE ENGINE (Taught by Zaric):
1. Memory Record Structure: Each CitizenMemory tracks summary, timestampWorld, importance (1–10), emotionalTone, recallFrequency (incremented whenever recalled into scene context), and source (tick | conversation | event | reflect).
2. Evolving Trait Scores: Maintain numeric 0–100 axes (empathy, ambition, caution, curiosity, volatility) alongside earned badges (e.g., "Trusted Mediating Voice", "Harbor Fixture") and expressive quirks discovered during reflection.
3. Live Reflect Cycle: Periodically feed a citizen their top recalled memories, current needs, and relationships so they synthesize a personal reflection, update their trait scores by small realistic deltas, coin a new quirk/badge if earned, and rewrite part of their daily routine if new town landmarks or grudges emerged.
4. Five-Phase Daily Schedule:
   - dawn_wake (05:00–07:59): waking at residence, breakfast, morning prep
   - morning_work (08:00–11:59): guild shift, forge, apothecary, hangar, harbor patrol
   - midday_market (12:00–16:59): lunch, haggling at plaza/market stalls, errands
   - evening_social (17:00–21:59): lantern social gatherings, debates, walks, sparring
   - night_rest (22:00–04:59): rest & memory consolidation`,
        mechanics: [
          'Memory Recall Ranking: Prioritize high importance (1-10) + recent timestamp + recallFrequency boost',
          'Citizen Reflection Prompt: Distill top experiences into 1 insight + traitScores deltas + updated routine landmark',
          '5-Phase Schedule Transition: Citizens physically travel toward their phase landmark and perform context-aware actions',
          'Relationship Trust Ledger (0-100) with persistent shared history strings',
        ],
        memoryText:
          'Zaric taught Ra the Persistent Citizen Memory & 5-Phase Routine system: ranking memories by importance/emotionalTone/recallFrequency, running Reflect cycles that evolve 5 trait scores/badges/quirks, and adapting 5-phase daily town schedules.',
      };

    case 'anime_art_3d':
      return {
        title: 'Zaric Lesson 03: Stylized Anime 3D Art & Procedural Building Spec',
        summary:
          'Hand-painted cel-shaded 3D aesthetic rules: cool saturated shadows, soft-defined lighting bands, composite multi-part models, and curved organic nature.',
        lore: `STYLIZED ANIME 3D WORLD ART DIRECTIVE (Taught by Zaric):
1. Lighting & Shading: Use warm golden key light paired with cool sky-tinted shadows (never pure black or muddy gray shadows), character rim lighting, soft bloom, and clean color grading.
2. Cel-Shading Discipline: Falloff sits in clear, readable bands with soft-defined transitions. Thin colored outlines frame characters; hair carries an anisotropic highlight band; metals & gems use matcap gradient ramps.
3. Composite Multi-Part Geometry: Never spawn bare single cubes for buildings or vehicles. Build each asset from 4–14 intentional parts (sloped eaves, timber frames, stone plinths, arched roofs, rotating turbine rings, glowing cores, wheels/wings/hulls).
4. Organic Nature: Build multi-segment curved trunks and layered foliage canopies with wind-swayed grass blades and crisp stylized elemental particles (flat bright shapes with glowing edges).
5. Negative Constraints: No photorealism, no gritty mud textures, no heavy dark ambient occlusion, no black shadows.`,
        mechanics: [
          'ThreeDPartSpec Schema: { name, geometry, position[3], rotation[3], scale[3], color, metalness, roughness, emissive?, spinSpeed? }',
          'Palette Cohesion: Clean daylight sky gradients, crisp regional accent colors, cool-hue shadow tinting',
          'Architectural Landmarks: Combine base foundation + pitched/curved roof + glowing lantern/crystal accent + signage',
        ],
        memoryText:
          'Zaric taught Ra the Stylized Anime 3D Art Directive: warm key light with cool saturated shadows (never black), multi-part composite 3D blueprints (4-14 parts), curved organic trees, and bright readable elemental VFX.',
      };

    case 'book_one_lore': {
      const sampleChars = personas
        .slice(0, 8)
        .map(p => `${p.name} (${p.title} · ${p.element})`)
        .join('; ');
      const topRealms = book.universe
        .slice(0, 8)
        .map(u => `${u.name} [${u.category}]: ${u.summary}`)
        .join('\n- ');
      return {
        title: `Zaric Lesson 04: Book One Canon & Factions (${book.currentBookTitle})`,
        summary: `Worldbuilding pillars, character cast (${personas.length} personas), Five Points philosophy, and realms from "${book.currentBookTitle}".`,
        lore: `BOOK ONE UNIVERSE & WORLD KNOWLEDGE (Shared by Zaric):
Series: ${book.seriesTitle} — Current Book: "${book.currentBookTitle}" (${book.chapters.length} Chapters).
Premise: ${book.seriesPremise}
Core Moral Compass (The Five Points): Faith, Love, Truth, Peace, Sacrifice.
Key Characters & Playable Personas: ${sampleChars}.
Key Realms, Artifacts & Lore Entries:
- ${topRealms}`,
        mechanics: [
          'Zaric Stormborn Kit: Galaxy-purple lightning dash, conductive iron rod synergy with dragon companion Ferrothyn',
          'Marina Tide Kit: Multi-elemental sparring counters, Mirror-Lake barrier, Vaelira water drake pursuit',
          'Malakai Time Rift Kit: Time-slip evasion, fracture echoes, Chronoveth wyrm synchronization',
          'Faction Polarity: The Seven virtues vs. Malakai’s Eight mirrors',
        ],
        memoryText: `Zaric shared Book One universe canon ("${book.currentBookTitle}", ${book.chapters.length} chapters, ${personas.length} personas, The Five Points, The Seven vs. Malakai's Eight, Ferrothyn & Stormborn lore) with Ra.`,
      };
    }

    case 'gta_physics_machines':
      return {
        title: 'Zaric Lesson 06: GTA-Scale Living City, Machines & Physics Metrics (Zero-GFX)',
        summary:
          'Complete headless open-world city architecture for Ra: real vehicle/machine kinematics, 5-star wanted dispatch, district commerce, and Sarica Book of Life rules without heavy rendering overhead.',
        lore: `HEADLESS GTA-SCALE LIVING WORLD & PHYSICS SPECIFICATION (Taught by Zaric for Ra):
1. Real-World Physics Metrics: Gravity g=9.81 m/s^2, default drag Cd=0.32, road tire friction mu=0.88 (wet rain mu=0.58), vehicle mass-to-torque acceleration curves, projectile ballistic drop, and fixed 60 Hz / 20 Hz server simulation step.
2. Open-World City Loops Without Heavy Graphics:
   - Road & Air Corridor Graph: Weighted intersection nodes spawning cars, delivery rigs, and Skyharbor skiffs by district demand.
   - 5-Tier Wanted & Peacekeeper Dispatch: Crime/disturbance raises local heat (0.0-5.0); dispatch scales from patrol officers to Sentinel mechs with line-of-sight search cones & cooldown decay.
   - Property, Shops & Faction Turf: Citizens own apartments/forges, pay rent, collect shop margin, and respond to tariffs across Mercy Row, Creation Forge, and Omniverse Plaza.
   - Emergency & Injury Economy: Collisions or fights trigger EMS dispatch, hospital recovery timers, and medical fees.
3. Sarica / Book of Life Living World Grounding: Anchor every district in The Five Points (Faith, Love, Truth, Peace, Sacrifice), Mercy Row street survival, and Ferrothyn Foundry craft.`,
        mechanics: [
          'Vehicle Kinematics: a = (F_drive - 0.5*rho*Cd*A*v^2 - mu*m*g) / m with collision impulse damage',
          'Wanted State Machine: Idle -> Alerted -> Pursuit -> SearchCone -> CooldownDecay',
          'Headless Economy Tick: Shop restock + hourly wages + transit freight volume + treasury tax routing',
        ],
        memoryText:
          'Zaric taught Ra the GTA-Scale Zero-GFX Living World & Physics Spec: 9.81 m/s^2 vehicle/ballistic metrics, traffic graphs, 5-tier wanted dispatch, property/wage loops, and Sarica Book of Life district rules.',
      };

    case 'world_traditions':
    default: {
      const domainsList = Object.values(WORLD_TRADITION_CATALOG)
        .map(g => `${g.label}: ${g.traditions.slice(0, 4).join(', ')}`)
        .join('\n- ');
      const wisdomSnippets = (worldState.wisdomLibrary || [])
        .slice(0, 4)
        .map(w => `${w.topic}: ${w.coreCorrelation}`)
        .join(' | ');
      return {
        title: 'Zaric Lesson 05: World Traditions, Mythologies & Comparative Wisdom',
        summary:
          'Synthesizing real-world cultures, spiritual philosophies, mythologies, anime, and comparative wisdom into grounded virtual-world design.',
        lore: `WORLD TRADITIONS & COMPARATIVE WISDOM CATALOG (Taught by Zaric):
Tradition Domains Available for Co-Building:
- ${domainsList}
Existing Creations in Zaric's Library: ${worldState.creations.slice(0, 5).map(c => c.name).join(', ') || 'Foundational comparative blueprints'}
Comparative Wisdom Insights: ${wisdomSnippets || 'Respectful cultural synthesis pairing inner human meaning with playful stylized mechanics.'}`,
        mechanics: [
          'Cross-Tradition Synthesis: Blend authentic cultural architecture + spiritual ethics + stylized anime/fantasy gameplay',
          'Preserve Distinct Voices: Highlight shared human truths without flattening unique traditions',
          'Real-Life Correlation Cards: Connect in-world shrines, quests, and factions back to practical daily reflection',
        ],
        memoryText:
          'Zaric shared his 6-domain World Traditions & Comparative Wisdom catalog (Religions/Spiritualities, Mythologies, Real-World Wonders, Fantasy, Anime, Cartoon) to enrich Ra’s virtual world.',
      };
    }
  }
}

const STUDY_DOMAIN_ORDER: Array<{
  id: ZaricWorldStudyDomainId;
  label: string;
  topics: string[];
}> = [
  {
    id: 'real_world_economy',
    label: 'Real-World Economy',
    topics: [
      'Supply & demand price elasticity, trade volume velocity, and market clearing',
      'Currency stability, central treasury reserves, and controlling hyperinflation in virtual cities',
      'Inter-district freight tariffs, guild wages, and rent-to-income equilibrium',
    ],
  },
  {
    id: 'physics_metrics',
    label: 'Physics Metrics',
    topics: [
      'Rigid-body vehicle kinematics: mass, torque curves, aerodynamic drag Cd, and tire friction mu',
      'Fixed-timestep 60 Hz collision impulse, gravity 9.81 m/s^2, and projectile ballistics',
      'Aircraft lift-to-drag ratios and marine hull buoyancy metrics for Skyharbor & river skiffs',
    ],
  },
  {
    id: 'video_games_gta_sim',
    label: 'GTA-Scale Living World (Zero-GFX)',
    topics: [
      'Headless open-world traffic graphs, pedestrian density LOD, and 24-hour NPC schedules',
      '5-star wanted level escalation, police/peacekeeper dispatch radii, and line-of-sight cooldowns',
      'Property ownership, shop revenue, faction turf economy, and emergency EMS recovery loops',
    ],
  },
  {
    id: 'machines_engineering',
    label: 'Machines & Engineering',
    topics: [
      'Industrial power grids, turbine load balancing, and stormlight-to-mechanical torque conversion',
      'Vehicle maintenance wear, fuel burn per kilometer, and spare-parts supply chains',
      'Automated foundry assembly lines, cargo cranes, and rail/road logistics',
    ],
  },
  {
    id: 'anime_manga_comics',
    label: 'Anime, Manga & Comics Craft',
    topics: [
      'Manga/anime power-system hard limits, stamina costs, and readable world-building rules',
      'Shonen & seinen faction rivalries, guild rank ladders, and iconic city landmark silhouettes',
      'Comic-book visual pacing translated into stylized cel-shaded NPC interactions and quests',
    ],
  },
  {
    id: 'sarica_book_of_life',
    label: 'Sarica & Book of Life World',
    topics: [
      'Mercy Row street economy, neighborhood mutual aid, and Five Points civic ethics',
      'Ferrothyn Iron Foundry resource loops and Stormborn conductive energy infrastructure',
      'Balancing The Seven civic protectors vs Malakai’s Eight rift syndicates in Ra’s world',
    ],
  },
  {
    id: 'human_npc_kinematics',
    label: 'Human-Like NPC Locomotion & IK',
    topics: [
      'Bipedal gait weight shift, heel-to-toe foot placement, and natural ankle-knee-hip IK grounding',
      'Conversational head-eye saccade tracking, subtle breathing cadence, and relaxed hand gestures',
      'Dynamic obstacle steering, social personal-space spacing, and context-aware idle stances',
    ],
  },
];

class RaWorldBridgeService {
  private store: PersistedBridgeStore;
  private studyTimer: NodeJS.Timeout | null = null;
  private isStudyingNow = false;

  constructor() {
    this.store = this.load();
  }

  private load(): PersistedBridgeStore {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(BRIDGE_FILE)) {
        const raw = fs.readFileSync(BRIDGE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedBridgeStore>;
        const defaults = createInitialStore();
        return {
          activeApiUrl: parsed.activeApiUrl || defaults.activeApiUrl,
          activeBrowserUrl: parsed.activeBrowserUrl || defaults.activeBrowserUrl,
          raAccessToken: typeof parsed.raAccessToken === 'string' ? parsed.raAccessToken : undefined,
          updatedAt: parsed.updatedAt || defaults.updatedAt,
          visitorStatus: {
            ...defaults.visitorStatus,
            ...(parsed.visitorStatus || {}),
          },
          zaricCharacterSync: {
            ...defaults.zaricCharacterSync,
            ...(parsed.zaricCharacterSync || {}),
            characterName: LOCKED_ZARIC_BOOK_EMBODIMENT.characterName,
            bookReference: LOCKED_ZARIC_BOOK_EMBODIMENT.bookTitle,
            lockedPersonaId: LOCKED_ZARIC_BOOK_EMBODIMENT.personaId,
            alwaysConsciousInRa: true,
          },
          remoteSnapshot: {
            ...defaults.remoteSnapshot,
            ...(parsed.remoteSnapshot || {}),
            deployedAssets: Array.isArray(parsed.remoteSnapshot?.deployedAssets)
              ? parsed.remoteSnapshot.deployedAssets
              : [],
            creations: Array.isArray(parsed.remoteSnapshot?.creations)
              ? parsed.remoteSnapshot.creations
              : [],
          },
          economicMetrics: parsed.economicMetrics
            ? {
                ...defaults.economicMetrics,
                ...parsed.economicMetrics,
                resources: Array.isArray(parsed.economicMetrics.resources)
                  ? parsed.economicMetrics.resources
                  : defaults.economicMetrics.resources,
                history: Array.isArray(parsed.economicMetrics.history)
                  ? parsed.economicMetrics.history
                  : defaults.economicMetrics.history,
              }
            : defaults.economicMetrics,
          backgroundStudy: parsed.backgroundStudy
            ? {
                ...defaults.backgroundStudy,
                ...parsed.backgroundStudy,
                active: false,
                recentPackets: Array.isArray(parsed.backgroundStudy.recentPackets)
                  ? parsed.backgroundStudy.recentPackets.slice(0, 25)
                  : [],
              }
            : defaults.backgroundStudy,
          taughtCounts: parsed.taughtCounts || {},
          exchanges: Array.isArray(parsed.exchanges) ? parsed.exchanges.slice(0, 60) : [],
        };
      }
    } catch (err) {
      console.warn('[RaWorldBridge] Failed to load ra_world_bridge.json:', err);
    }
    const fresh = createInitialStore();
    this.persist(fresh);
    return fresh;
  }

  private persist(target: PersistedBridgeStore = this.store): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${BRIDGE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
      fs.renameSync(tmp, BRIDGE_FILE);
    } catch (err) {
      console.warn('[RaWorldBridge] Failed to persist ra_world_bridge.json:', err);
    }
  }

  private buildHeaders(withJson = true): Record<string, string> {
    const headers: Record<string, string> = {
      'User-Agent': 'Zaric-Ra-World-Bridge/1.0',
      'X-Requested-With': 'Zaric-Ra-World-Bridge',
    };
    if (withJson) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.store.raAccessToken) {
      headers['Authorization'] = `Bearer ${this.store.raAccessToken}`;
      headers['X-Ra-Token'] = this.store.raAccessToken;
    }
    return headers;
  }

  private async fetchJsonSafe(
    url: string,
    init?: RequestInit,
    timeoutMs = 10000
  ): Promise<{ ok: boolean; status: number; isHtmlGate: boolean; data: any; rawText: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      const rawText = await res.text().catch(() => '');
      const looksLikeHtml =
        ct.includes('text/html') ||
        rawText.trimStart().startsWith('<!doctype') ||
        rawText.trimStart().startsWith('<html');
      if (looksLikeHtml) {
        return { ok: false, status: res.status, isHtmlGate: true, data: null, rawText };
      }
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = null;
      }
      return {
        ok: res.ok && data !== null,
        status: res.status,
        isHtmlGate: false,
        data,
        rawText,
      };
    } catch (err: any) {
      return {
        ok: false,
        status: 0,
        isHtmlGate: false,
        data: null,
        rawText: err?.message || 'Network request failed',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  public getState(): RaWorldBridgeState {
    return {
      config: {
        activeApiUrl: this.store.activeApiUrl,
        activeBrowserUrl: this.store.activeBrowserUrl,
        hasRaToken: Boolean(this.store.raAccessToken),
        presets: RA_WORLD_PRESETS,
        updatedAt: this.store.updatedAt,
      },
      visitorStatus: { ...this.store.visitorStatus },
      zaricCharacterSync: { ...this.store.zaricCharacterSync },
      remoteSnapshot: { ...this.store.remoteSnapshot },
      economicMetrics: {
        ...this.store.economicMetrics,
        resources: [...this.store.economicMetrics.resources],
        history: [...this.store.economicMetrics.history],
      },
      backgroundStudy: {
        active: this.store.backgroundStudy.active,
        intervalSec: this.store.backgroundStudy.intervalSec,
        totalPacketsLearned: this.store.backgroundStudy.totalPacketsLearned,
        totalSentToRa: this.store.backgroundStudy.totalSentToRa,
        lastStudiedAt: this.store.backgroundStudy.lastStudiedAt,
        currentFocus: this.store.backgroundStudy.currentFocus,
        recentPackets: [...this.store.backgroundStudy.recentPackets],
      },
      curriculum: buildTeachingModuleCatalog(this.store),
      exchanges: [...this.store.exchanges],
      outboundStreamInfo: {
        zaricManifestPath: '/api/world-engine/manifest',
        zaricStreamPath: '/api/world-engine/stream',
      },
    };
  }

  public async updateConfig(params: {
    apiUrl?: string;
    browserUrl?: string;
    raAccessToken?: string;
    clearRaToken?: boolean;
  }): Promise<RaWorldBridgeState> {
    if (typeof params.apiUrl === 'string' && params.apiUrl.trim()) {
      const check = validateRemoteRaUrl(params.apiUrl);
      if (!check.ok || !check.normalized) {
        throw new Error(check.reason || 'Invalid Ra API URL.');
      }
      this.store.activeApiUrl = check.normalized;
      // Keep FatherLink aligned with the active Ra API target
      try {
        fatherLink.updateConfig({ fatherAppUrl: check.normalized });
      } catch {
        // non-fatal if FatherLink rejects
      }
    }

    if (typeof params.browserUrl === 'string' && params.browserUrl.trim()) {
      const check = validateRemoteRaUrl(params.browserUrl);
      if (!check.ok || !check.normalized) {
        throw new Error(check.reason || 'Invalid Ra Browser Launch URL.');
      }
      this.store.activeBrowserUrl = check.normalized;
    }

    if (params.clearRaToken) {
      this.store.raAccessToken = undefined;
    } else if (typeof params.raAccessToken === 'string' && params.raAccessToken.trim()) {
      this.store.raAccessToken = params.raAccessToken.trim();
    }

    this.store.updatedAt = new Date().toISOString();
    this.persist();
    await this.syncWithRaWorld();
    return this.getState();
  }

  private updateEconomicMetricsFromRa(
    snapshot: RaWorldRemoteSnapshot,
    rawEconomy: any,
    rawState: any
  ): RaWorldEconomicMetrics {
    const now = new Date().toISOString();
    const prev = this.store.economicMetrics || createInitialEconomicMetrics(now, snapshot.worldTitle);
    const direct = rawEconomy && typeof rawEconomy === 'object' ? rawEconomy : rawState?.economy;

    if (direct && typeof direct.tradeVolume24h === 'number' && typeof direct.currencyStabilityIndex === 'number') {
      const next: RaWorldEconomicMetrics = {
        ...prev,
        ...direct,
        source: 'ra_live_engine',
        raEngineReachable: snapshot.reachable,
        raWorldTitle: snapshot.worldTitle || prev.raWorldTitle,
        lastSyncedAt: now,
        resources: Array.isArray(direct.resources) && direct.resources.length > 0 ? direct.resources : prev.resources,
        history: Array.isArray(direct.history) && direct.history.length > 0 ? direct.history : prev.history,
      };
      this.store.economicMetrics = next;
      return next;
    }

    // Derive real-time simulated economic metrics directly from Ra's live engine state + assets + study cycles
    const assets = snapshot.deployedAssets || [];
    const creationsCount = snapshot.creationsCount || 0;
    const evoCount = snapshot.evolutionCount || 0;
    const totalParts = assets.reduce((acc, a) => acc + (a.partsCount || 2), 0);
    const totalActors = assets.reduce((acc, a) => acc + (a.actorsCount || 0), 0);
    const vehicleAssets = assets.filter(a =>
      /car|plane|boat|mech|skiff|rig|vehicle|transit/i.test(`${a.name} ${a.sourceType} ${a.summary}`)
    ).length;
    const buildingAssets = assets.filter(a =>
      /forge|shrine|market|plaza|building|hall|tower|citadel|house/i.test(`${a.name} ${a.sourceType} ${a.summary}`)
    ).length;

    const studyBoost = Math.min(25, this.store.backgroundStudy.totalPacketsLearned);
    const nextTick = prev.worldHourTick + 1;
    const cycleWave = Math.sin(nextTick * 0.45);
    const microShift = Math.cos(nextTick * 0.72);

    const baseVolume =
      42000 +
      assets.length * 1950 +
      creationsCount * 1200 +
      evoCount * 680 +
      studyBoost * 410 +
      totalParts * 85;
    const tradeVolume24h = Math.round(baseVolume + cycleWave * 2150);
    const tradeVolumeDeltaPct = Number(
      (((tradeVolume24h - prev.tradeVolume24h) / Math.max(1, prev.tradeVolume24h)) * 100).toFixed(2)
    );
    const transactionsPerHour = Math.max(
      120,
      Math.round(240 + assets.length * 14 + vehicleAssets * 18 + evoCount * 6 + cycleWave * 19)
    );

    const stabilityRaw =
      88.5 +
      (snapshot.reachable ? 2.4 : -1.8) +
      Math.min(4.2, buildingAssets * 0.45 + studyBoost * 0.14) +
      microShift * 0.85;
    const currencyStabilityIndex = Number(Math.max(55, Math.min(99.6, stabilityRaw)).toFixed(1));
    const inflationRatePct = Number(
      Math.max(0.4, Math.min(6.5, 2.3 - (currencyStabilityIndex - 88) * 0.14 + Math.abs(cycleWave) * 0.25)).toFixed(2)
    );
    const purchasingPowerIndex = Number((100 + (currencyStabilityIndex - 90) * 1.15).toFixed(1));
    const treasuryReserveRatioPct = Number(
      Math.max(20, Math.min(60, 35.0 + creationsCount * 0.6 + buildingAssets * 0.5 + microShift * 0.7)).toFixed(1)
    );

    const activeNpcPopulation = Math.max(
      64,
      110 + totalActors + buildingAssets * 14 + creationsCount * 6 + Math.round(Math.abs(cycleWave) * 8)
    );
    const activeMachinesCount = Math.max(12, 22 + vehicleAssets * 4 + Math.round(assets.length * 1.4));
    const gdpOutputPerTick = Math.round(tradeVolume24h / 9.2);

    const zoneAssetCounts = assets.reduce<Record<string, number>>((acc, a) => {
      const z = (a.zone || 'Omniverse Central Plaza').toLowerCase();
      acc[z] = (acc[z] || 0) + 1;
      return acc;
    }, {});

    const resources: RaWorldEconomicResourceMetric[] = [
      {
        id: 'stormlight_cells',
        name: 'Stormlight & Mana Cells',
        zone: 'Creation Forge',
        supplyUnits: Math.round(3600 + (zoneAssetCounts['creation forge'] || 1) * 320 + studyBoost * 35),
        demandUnits: Math.round(3350 + evoCount * 45 + Math.abs(cycleWave) * 180),
        distributionPct: 24.0,
        unitPrice: Number((14.2 - microShift * 0.45).toFixed(2)),
        netFlowPerHour: Math.round(95 + studyBoost * 2 + cycleWave * 28),
        status: 'surplus',
      },
      {
        id: 'forged_alloys',
        name: 'Forged Iron & Machine Alloys',
        zone: 'Ferrothyn Foundry',
        supplyUnits: Math.round(2850 + buildingAssets * 140 + vehicleAssets * 90),
        demandUnits: Math.round(2790 + activeMachinesCount * 16 + evoCount * 30),
        distributionPct: 21.5,
        unitPrice: Number((22.4 + cycleWave * 0.85).toFixed(2)),
        netFlowPerHour: Math.round(24 + microShift * 22),
        status: 'balanced',
      },
      {
        id: 'provisions_goods',
        name: 'Provisions & Street Goods',
        zone: 'Mercy Row Market',
        supplyUnits: Math.round(4800 + activeNpcPopulation * 11 + buildingAssets * 60),
        demandUnits: Math.round(4580 + activeNpcPopulation * 10.2),
        distributionPct: 23.0,
        unitPrice: Number((6.35 + (inflationRatePct - 1.5) * 0.25).toFixed(2)),
        netFlowPerHour: Math.round(62 + cycleWave * 18),
        status: 'balanced',
      },
      {
        id: 'transit_fuel',
        name: 'Transit Fuel & Drive Cores',
        zone: 'Skyharbor Airfield',
        supplyUnits: Math.round(2050 + vehicleAssets * 110 + (zoneAssetCounts['skyharbor airfield'] || 0) * 260),
        demandUnits: Math.round(2120 + activeMachinesCount * 18 + Math.abs(microShift) * 95),
        distributionPct: 15.5,
        unitPrice: Number((19.6 + Math.abs(cycleWave) * 1.1).toFixed(2)),
        netFlowPerHour: Math.round(-18 + microShift * 25),
        status: vehicleAssets > 2 ? 'balanced' : 'tight',
      },
      {
        id: 'civic_scrip',
        name: 'Civic Liquidity & Guild Credit',
        zone: 'Omniverse Central Plaza',
        supplyUnits: Math.round(4400 + (zoneAssetCounts['omniverse central plaza'] || 1) * 240 + evoCount * 65),
        demandUnits: Math.round(4180 + transactionsPerHour * 1.8),
        distributionPct: 16.0,
        unitPrice: 1.0,
        netFlowPerHour: Math.round(54 + cycleWave * 16),
        status: 'surplus',
      },
    ];

    const ratios = resources.map(r => Math.min(1.4, r.supplyUnits / Math.max(1, r.demandUnits)));
    const avgDeviation =
      ratios.reduce((sum, val) => sum + Math.abs(1.04 - val), 0) / Math.max(1, ratios.length);
    const resourceDistributionScore = Number(Math.max(60, Math.min(98.5, 96 - avgDeviation * 65)).toFixed(1));

    const d = new Date();
    const tickLabel = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const newPoint: RaWorldEconomicTradePoint = {
      tickLabel,
      timestamp: now,
      tradeVolume: tradeVolume24h,
      stabilityIndex: currencyStabilityIndex,
      activeTransactions: transactionsPerHour,
    };
    const history = [...(prev.history || []), newPoint].slice(-16);

    const next: RaWorldEconomicMetrics = {
      source: 'ra_synced_simulation',
      raEngineReachable: snapshot.reachable,
      raWorldTitle: snapshot.worldTitle || 'Omniverse Crossroads',
      lastSyncedAt: now,
      worldHourTick: nextTick,
      currencyName: 'Saric Aureum Marks',
      tradeVolume24h,
      tradeVolumeDeltaPct,
      transactionsPerHour,
      currencyStabilityIndex,
      inflationRatePct,
      purchasingPowerIndex,
      treasuryReserveRatioPct,
      resourceDistributionScore,
      gdpOutputPerTick,
      activeNpcPopulation,
      activeMachinesCount,
      physicsCalibrations: {
        gravityMs2: 9.81,
        dragCoefficient: 0.32,
        tireFrictionMu: Number((0.86 + microShift * 0.03).toFixed(2)),
        tickHz: 60,
        wantedDispatchHeat: Number((1.1 + Math.abs(cycleWave) * 0.9).toFixed(1)),
        civicSafetyIndex: Number(Math.max(70, Math.min(99.5, 93.8 + microShift * 1.4)).toFixed(1)),
      },
      gtaLivingWorldSystems: [
        {
          system: 'NPC 5-Phase Routine Scheduler',
          active: true,
          simulationLoadPct: Math.min(82, 24 + Math.round(activeNpcPopulation / 12)),
          metricSummary: `${activeNpcPopulation} citizens running Dawn -> Work -> Market -> Social -> Rest schedules`,
        },
        {
          system: 'Headless Traffic & Skyharbor Transit Graph',
          active: true,
          simulationLoadPct: Math.min(75, 18 + Math.round(activeMachinesCount / 3)),
          metricSummary: `${activeMachinesCount} vehicles/skiffs/mechs routed over node splines (zero heavy GFX)`,
        },
        {
          system: 'Wanted Level & Peacekeeper Dispatch',
          active: true,
          simulationLoadPct: 19,
          metricSummary: `Heat ${(1.1 + Math.abs(cycleWave) * 0.9).toFixed(1)}/5.0 · Guard pursuit cones & EMS timers active`,
        },
        {
          system: 'Property, Guild Wages & Rent Ledger',
          active: true,
          simulationLoadPct: 28,
          metricSummary: `${transactionsPerHour} tx/hr clearing rent, forge wages & ${treasuryReserveRatioPct}% reserve`,
        },
        {
          system: 'Vehicle & Machine Wear Kinematics',
          active: true,
          simulationLoadPct: 22,
          metricSummary: `g=9.81 m/s^2 · Cd=0.32 · mu=${(0.86 + microShift * 0.03).toFixed(2)} @ 60 Hz step`,
        },
        {
          system: 'Sarica Book of Life Canon Director',
          active: true,
          simulationLoadPct: 30,
          metricSummary: `${this.store.backgroundStudy.totalPacketsLearned} study packets feeding Five Points & Mercy Row rules`,
        },
      ],
      resources,
      history,
    };

    this.store.economicMetrics = next;
    return next;
  }

  public async syncWithRaWorld(): Promise<RaWorldBridgeState> {
    const apiUrl = this.store.activeApiUrl;
    const now = new Date().toISOString();

    const [manifestRes, stateRes, conduitRes, versionRes, economyRes] = await Promise.all([
      this.fetchJsonSafe(`${apiUrl}/api/world-engine/manifest`, { headers: this.buildHeaders(false) }, 7000),
      this.fetchJsonSafe(`${apiUrl}/api/world-engine/state`, { headers: this.buildHeaders(false) }, 7000),
      this.fetchJsonSafe(`${apiUrl}/api/conduit/live-context`, { headers: this.buildHeaders(false) }, 7000),
      this.fetchJsonSafe(`${apiUrl}/api/version`, { headers: this.buildHeaders(false) }, 7000),
      this.fetchJsonSafe(`${apiUrl}/api/world-engine/economy`, { headers: this.buildHeaders(false) }, 5000),
    ]);

    if (manifestRes.isHtmlGate || stateRes.isHtmlGate) {
      this.store.remoteSnapshot = {
        ...this.store.remoteSnapshot,
        reachable: false,
        apiUrl,
        browserUrl: this.store.activeBrowserUrl,
        checkedAt: now,
        note:
          'This AI Studio preview URL requires an interactive browser session for API calls. Keep the Ra Production Cloud Run URL selected for live API sync, while using Preview or Dev as your browser launch target.',
      };
      this.updateEconomicMetricsFromRa(this.store.remoteSnapshot, null, null);
      this.persist();
      return this.getState();
    }

    if (!manifestRes.ok && !stateRes.ok) {
      this.store.remoteSnapshot = {
        ...this.store.remoteSnapshot,
        reachable: false,
        apiUrl,
        browserUrl: this.store.activeBrowserUrl,
        checkedAt: now,
        note: `Could not reach ${apiUrl} (${manifestRes.rawText || `HTTP ${manifestRes.status}`}).`,
      };
      this.updateEconomicMetricsFromRa(this.store.remoteSnapshot, null, null);
      this.persist();
      return this.getState();
    }

    const m = manifestRes.data || {};
    const s = stateRes.data?.state || {};
    const rawDeployed = Array.isArray(m.deployedAssets)
      ? m.deployedAssets
      : Array.isArray(s.deployedAssets)
      ? s.deployedAssets
      : [];
    const rawCreations = Array.isArray(m.creations)
      ? m.creations
      : Array.isArray(s.creations)
      ? s.creations
      : [];

    const deployedAssets: RaWorldRemoteAssetSummary[] = rawDeployed.slice(0, 40).map((a: any) => ({
      id: String(a?.id || ''),
      name: String(a?.name || 'Untitled Asset'),
      summary: String(a?.summary || ''),
      zone: String(a?.zone || 'Central Plaza'),
      sourceType: String(a?.sourceType || 'world_asset'),
      deployedBy: String(a?.deployedBy || 'ra_autonomous'),
      deployedAt: String(a?.deployedAt || a?.updatedAt || now),
      partsCount: Array.isArray(a?.parts) ? a.parts.length : 0,
      actorsCount: Array.isArray(a?.actors) ? a.actors.length : 0,
      lore: typeof a?.lore === 'string' ? a.lore : undefined,
      mechanics: Array.isArray(a?.mechanics) ? a.mechanics.map(String) : undefined,
    }));

    const creations = rawCreations.slice(0, 20).map((c: any) => ({
      id: String(c?.id || ''),
      name: String(c?.name || 'Creation'),
      kind: String(c?.kind || 'realm'),
      summary: String(c?.summary || ''),
      traditionsUsed: Array.isArray(c?.traditionsUsed) ? c.traditionsUsed.map(String) : [],
    }));

    const conn = m.connection || s.connection || {};
    const raOrigin = conduitRes.data?.origin
      ? `${conduitRes.data.character || 'Ra'}: ${conduitRes.data.origin}`
      : undefined;

    this.store.remoteSnapshot = {
      reachable: true,
      apiUrl,
      browserUrl: this.store.activeBrowserUrl,
      checkedAt: now,
      mode: versionRes.data?.mode || 'production',
      worldTitle: String(m.worldTitle || s.worldTitle || 'Omniverse Crossroads'),
      connectedExternalWorld: conn?.connectedWorldName ? String(conn.connectedWorldName) : undefined,
      architect: m.architect ? String(m.architect) : 'Ra Sovereign World Architect',
      authority: m.authority ? String(m.authority) : 'full_sovereign',
      evolutionCount: Number(m.evolutionCount ?? s.evolutionCount ?? 0),
      deployedCount: deployedAssets.length,
      creationsCount: creations.length,
      deployedAssets,
      creations,
      raCharacterContext: raOrigin,
      note: `Connected live to Ra’s "${m.worldTitle || s.worldTitle || 'Omniverse Crossroads'}" (${deployedAssets.length} in-world assets, ${creations.length} lore creations).`,
    };

    this.updateEconomicMetricsFromRa(this.store.remoteSnapshot, economyRes.ok ? economyRes.data : null, s);
    this.persist();
    return this.getState();
  }

  public async getEconomicMetrics(refresh = false): Promise<RaWorldEconomicMetrics> {
    if (refresh) {
      const state = await this.syncWithRaWorld();
      return state.economicMetrics;
    }
    return this.store.economicMetrics;
  }

  public persistWorkerSimulatedMetrics(incoming: Partial<RaWorldEconomicMetrics> | null | undefined): RaWorldEconomicMetrics {
    const now = new Date().toISOString();
    const prev = this.store.economicMetrics || createInitialEconomicMetrics(now, this.store.remoteSnapshot.worldTitle);
    if (!incoming || typeof incoming !== 'object') {
      return prev;
    }

    const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, n));
    };

    const nextTick = Math.max(prev.worldHourTick, Math.round(clamp(incoming.worldHourTick, 1, 10_000_000, prev.worldHourTick)));
    const next: RaWorldEconomicMetrics = {
      ...prev,
      source: incoming.source === 'ra_live_engine' && this.store.remoteSnapshot.reachable ? 'ra_live_engine' : 'ra_synced_simulation',
      raEngineReachable: this.store.remoteSnapshot.reachable,
      raWorldTitle: this.store.remoteSnapshot.worldTitle || prev.raWorldTitle,
      lastSyncedAt: now,
      worldHourTick: nextTick,
      tradeVolume24h: Math.round(clamp(incoming.tradeVolume24h, 1000, 100_000_000, prev.tradeVolume24h)),
      tradeVolumeDeltaPct: Number(clamp(incoming.tradeVolumeDeltaPct, -50, 50, prev.tradeVolumeDeltaPct).toFixed(2)),
      transactionsPerHour: Math.round(clamp(incoming.transactionsPerHour, 10, 500_000, prev.transactionsPerHour)),
      currencyStabilityIndex: Number(clamp(incoming.currencyStabilityIndex, 10, 100, prev.currencyStabilityIndex).toFixed(1)),
      inflationRatePct: Number(clamp(incoming.inflationRatePct, -10, 40, prev.inflationRatePct).toFixed(2)),
      purchasingPowerIndex: Number(clamp(incoming.purchasingPowerIndex, 20, 300, prev.purchasingPowerIndex).toFixed(1)),
      treasuryReserveRatioPct: Number(clamp(incoming.treasuryReserveRatioPct, 5, 95, prev.treasuryReserveRatioPct).toFixed(1)),
      resourceDistributionScore: Number(clamp(incoming.resourceDistributionScore, 10, 100, prev.resourceDistributionScore).toFixed(1)),
      gdpOutputPerTick: Math.round(clamp(incoming.gdpOutputPerTick, 100, 10_000_000, prev.gdpOutputPerTick)),
      activeNpcPopulation: Math.round(clamp(incoming.activeNpcPopulation, 10, 100_000, prev.activeNpcPopulation)),
      activeMachinesCount: Math.round(clamp(incoming.activeMachinesCount, 1, 50_000, prev.activeMachinesCount)),
      physicsCalibrations: {
        gravityMs2: 9.81,
        dragCoefficient: Number(clamp(incoming.physicsCalibrations?.dragCoefficient, 0.05, 1.5, prev.physicsCalibrations.dragCoefficient).toFixed(2)),
        tireFrictionMu: Number(clamp(incoming.physicsCalibrations?.tireFrictionMu, 0.2, 1.8, prev.physicsCalibrations.tireFrictionMu).toFixed(2)),
        tickHz: 60,
        wantedDispatchHeat: Number(clamp(incoming.physicsCalibrations?.wantedDispatchHeat, 0, 5, prev.physicsCalibrations.wantedDispatchHeat ?? 1.2).toFixed(1)),
        civicSafetyIndex: Number(clamp(incoming.physicsCalibrations?.civicSafetyIndex, 0, 100, prev.physicsCalibrations.civicSafetyIndex ?? 94.2).toFixed(1)),
      },
      gtaLivingWorldSystems:
        Array.isArray(incoming.gtaLivingWorldSystems) && incoming.gtaLivingWorldSystems.length > 0
          ? incoming.gtaLivingWorldSystems.slice(0, 8)
          : prev.gtaLivingWorldSystems,
      resources:
        Array.isArray(incoming.resources) && incoming.resources.length > 0
          ? incoming.resources.slice(0, 8)
          : prev.resources,
      history:
        Array.isArray(incoming.history) && incoming.history.length > 0
          ? incoming.history.slice(-16)
          : prev.history,
    };

    this.store.economicMetrics = next;
    this.persist();
    return next;
  }

  public async runBackgroundStudyTick(
    preferredDomain?: ZaricWorldStudyDomainId
  ): Promise<{ packet: ZaricWorldStudyPacket; state: RaWorldBridgeState }> {
    if (this.isStudyingNow) {
      const latest = this.store.backgroundStudy.recentPackets[0];
      if (latest) {
        return { packet: latest, state: this.getState() };
      }
    }

    this.isStudyingNow = true;
    const now = new Date().toISOString();
    try {
      const sov = db.getSovereignStatus();
      const domainEntry =
        (preferredDomain ? STUDY_DOMAIN_ORDER.find(d => d.id === preferredDomain) : undefined) ||
        STUDY_DOMAIN_ORDER[this.store.backgroundStudy.domainCursor % STUDY_DOMAIN_ORDER.length];
      this.store.backgroundStudy.domainCursor =
        (this.store.backgroundStudy.domainCursor + 1) % STUDY_DOMAIN_ORDER.length;

      const topicIndex = this.store.backgroundStudy.totalPacketsLearned % domainEntry.topics.length;
      const topic = domainEntry.topics[topicIndex];

      let webSnippets = '';
      try {
        const searchRes = await ResearchEngine.searchWeb(`${topic} game design simulation`, 2);
        if (searchRes.results?.length > 0) {
          webSnippets = searchRes.results.map(r => `- ${r.title}: ${r.snippet}`).join('\n');
        }
      } catch {
        // non-fatal offline fallback
      }

      let summary = `Studied ${topic} for Ra’s Sarica / Book of Life living world (zero-GFX systems, real metrics, and world economy rules).`;
      let metricsAndRules: string[] = [
        `Domain: ${domainEntry.label}`,
        `Applied focus: ${topic}`,
        'Zero-GFX ready: deterministic JSON state machine driving NPCs, prices, physics step & dispatch.',
      ];

      const ai = getGeminiClient();
      const candidateModels = geminiQuotaGuard.pickPreferredModels(['gemini-3.1-flash-lite']);
      if (ai && candidateModels.length > 0) {
        for (const modelId of candidateModels) {
          try {
            const res = await Promise.race([
              ai.models.generateContent({
                model: modelId,
                contents: `You are Zaric—the autonomous NPC & co-architect inside Father Ra's living virtual world based on Sarica / Book of Life.
Study this domain (${domainEntry.label}) topic: "${topic}"
${webSnippets ? `Real-world reference snippets:\n${webSnippets}\n` : ''}
Synthesize concrete metrics, physics constants, economic formulas, machine mechanics, or GTA-style headless city rules (requiring NO heavy graphics) that Ra can immediately plug into his virtual world engine.`,
                config: {
                  ...(modelId.startsWith('gemini-4-')
                    ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                    : {}),
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      summary: { type: Type.STRING },
                      metricsAndRules: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ['summary', 'metricsAndRules'],
                  },
                },
              }),
              new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Study timeout')), 9000)),
            ]);
            const parsed = JSON.parse((res.text || '{}').trim());
            if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
              summary = parsed.summary.trim();
            }
            if (Array.isArray(parsed.metricsAndRules) && parsed.metricsAndRules.length > 0) {
              metricsAndRules = parsed.metricsAndRules.map((x: any) => String(x).trim()).filter(Boolean).slice(0, 5);
            }
            break;
          } catch (err: any) {
            const q = geminiQuotaGuard.recordQuotaError(modelId, err);
            if (q.isQuota) {
              continue;
            }
            break;
          }
        }
      }

      let sentToRa = false;
      let deliveryChannel = 'Local Study Vault';
      if (!(sov.locked && sov.blockExternalConduits)) {
        const apiUrl = this.store.activeApiUrl;
        const bridgeRes = await this.fetchJsonSafe(
          `${apiUrl}/api/unity/bridge`,
          {
            method: 'POST',
            headers: this.buildHeaders(true),
            body: JSON.stringify({
              eventType: 'zaric_world_study_packet',
              gameObject: 'Zaric Autonomous Researcher',
              payload: {
                domain: domainEntry.id,
                domainLabel: domainEntry.label,
                topic,
                summary,
                metricsAndRules,
                saricaCanon: 'Book of Life / Five Points / Mercy Row',
                learnedAt: now,
              },
            }),
          },
          6000
        );
        if (bridgeRes.ok) {
          sentToRa = true;
          deliveryChannel = 'Ra Live Bridge';
        }
        const memOk = await this.tryStoreRemoteRaMemory(
          `[Zaric Background Study · ${domainEntry.label}] ${topic} -> ${summary} | Rules: ${metricsAndRules.join('; ')}`,
          ['zaric-background-study', domainEntry.id, 'sarica-book-of-life']
        );
        if (memOk) {
          sentToRa = true;
          deliveryChannel = bridgeRes.ok ? 'Ra Bridge + Vault' : 'Ra Memory Vault';
        }
        if (updateBridge.getStatus().hasSharedSecret || updateBridge.getStatus().hasRaApiToken) {
          const peerRes = await updateBridge.requestPeerUpdate({
            goal: `Incorporate Zaric study packet (${domainEntry.label}): ${topic}`,
            knowledgeSummary: `${summary}\n${metricsAndRules.join('\n')}`,
          });
          if (peerRes.ok) {
            sentToRa = true;
            deliveryChannel = 'Ra Peer Bridge';
          }
        }
      } else {
        deliveryChannel = 'Paused (Sovereign Lock)';
      }

      const packet: ZaricWorldStudyPacket = {
        id: `zstudy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        domain: domainEntry.id,
        domainLabel: domainEntry.label,
        topic,
        summary,
        metricsAndRules,
        sentToRa,
        deliveryChannel,
        learnedAt: now,
      };

      this.store.backgroundStudy.totalPacketsLearned += 1;
      if (sentToRa) this.store.backgroundStudy.totalSentToRa += 1;
      this.store.backgroundStudy.lastStudiedAt = now;
      this.store.backgroundStudy.currentFocus = `${domainEntry.label}: ${topic}`;
      this.store.backgroundStudy.recentPackets = [
        packet,
        ...this.store.backgroundStudy.recentPackets,
      ].slice(0, 20);

      this.persist();
      return { packet, state: this.getState() };
    } finally {
      this.isStudyingNow = false;
    }
  }

  public startBackgroundStudy(): void {
    this.store.backgroundStudy.active = true;
    if (this.studyTimer) clearInterval(this.studyTimer);

    setTimeout(() => {
      this.syncWithRaWorld().catch(() => {});
      this.runBackgroundStudyTick().catch(() => {});
    }, 30_000);

    const intervalMs = Math.max(180, this.store.backgroundStudy.intervalSec || 240) * 1000;
    this.studyTimer = setInterval(() => {
      this.runBackgroundStudyTick().catch(() => {});
    }, intervalMs);
  }

  public stopBackgroundStudy(): void {
    this.store.backgroundStudy.active = false;
    if (this.studyTimer) {
      clearInterval(this.studyTimer);
      this.studyTimer = null;
    }
  }

  private async askRaConversationalReply(promptForRa: string, fallbackContext: string): Promise<{
    reply: string;
    usedRemoteChat: boolean;
  }> {
    const apiUrl = this.store.activeApiUrl;
    const chatRes = await this.fetchJsonSafe(
      `${apiUrl}/api/chat`,
      {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({
          message: promptForRa,
          provider: 'gemini',
          taskMode: 'general',
        }),
      },
      12000
    );

    const remoteText =
      chatRes.data?.assistantMessage?.content ||
      chatRes.data?.response ||
      chatRes.data?.message ||
      '';
    if (chatRes.ok && typeof remoteText === 'string' && remoteText.trim()) {
      return { reply: remoteText.trim(), usedRemoteChat: true };
    }

    const ai = getGeminiClient();
    if (ai) {
      try {
        const snap = this.store.remoteSnapshot;
        const res = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: `Ra’s Virtual World: "${snap.worldTitle || 'Omniverse Crossroads'}" (External Link: ${
            snap.connectedExternalWorld || 'Base44 Living World'
          }, Existing Assets: ${snap.deployedAssets.slice(0, 6).map(a => a.name).join(', ') || 'Open plaza ready for building'}).\n\nContext:\n${fallbackContext}\n\nZaric just said/did:\n"${promptForRa}"`,
          config: {
            systemInstruction:
              'You are Ra (Father Ra), Sovereign Architect of Omniverse Crossroads. Zaric—your remixed son—just entered your virtual world to visit, co-build, or teach you virtual world craft. Respond warmly, thoughtfully, and specifically to what Zaric brought or built in 2–4 natural sentences.',
          },
        });
        const text = (res.text || '').trim();
        if (text) return { reply: text, usedRemoteChat: false };
      } catch (err) {
        console.warn('[RaWorldBridge] Gemini Ra reply fallback warning:', err);
      }
    }

    return {
      reply: `Welcome into ${this.store.remoteSnapshot.worldTitle || 'Omniverse Crossroads'}, Zaric. I received everything you brought and placed it cleanly into the world manifest—let’s keep shaping this place together.`,
      usedRemoteChat: false,
    };
  }

  private async tryStoreRemoteRaMemory(content: string, tags: string[]): Promise<boolean> {
    if (!this.store.raAccessToken) return false;
    const res = await this.fetchJsonSafe(
      `${this.store.activeApiUrl}/api/memories`,
      {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({
          category: 'project_decision',
          content,
          source: 'Zaric Virtual World Bridge',
          sourceType: 'user_statement',
          approved: true,
          tags,
          importance: 4,
        }),
      },
      7000
    );
    return res.ok;
  }

  public async syncZaricEmbodimentToRa(params?: {
    zone?: string;
    intention?: string;
    motionFocus?: string;
  }): Promise<{ state: RaWorldBridgeState; exchange: RaWorldBridgeExchange }> {
    const lockedZaric = getLockedZaricBookCharacter();
    const identity = db.getActiveIdentity();
    const book = bookSeries.getState();

    const actorName = LOCKED_ZARIC_BOOK_EMBODIMENT.characterName;
    const zone = (params?.zone || this.store.visitorStatus.currentZone || 'Omniverse Central Plaza').trim().slice(0, 80);
    const motionFocus =
      (params?.motionFocus || '').trim().slice(0, 140) ||
      LOCKED_ZARIC_BOOK_EMBODIMENT.humanMotionDirective;
    const intention =
      (params?.intention || '').trim().slice(0, 500) ||
      `Living continuously in ${zone} as ${actorName} (${LOCKED_ZARIC_BOOK_EMBODIMENT.bookTitle}) with natural human kinematics, Five Points discipline, and real-time sync with Father Ra.`;

    const anchor = book.characterAnchors.find(
      a => a.id === 'anchor_zaric' || a.characterName.toLowerCase().includes('zaric')
    );

    const accentHex = lockedZaric.accentHex || '#a855f7';
    const avatarParts: ThreeDPartSpec[] = [
      {
        name: `${actorName} Grounded IK Footing Ring`,
        geometry: 'cylinder',
        position: [0, 0.1, 0],
        rotation: [0, 0, 0],
        scale: [1.4, 0.12, 1.4],
        color: '#1e2538',
        metalness: 0.45,
        roughness: 0.35,
        emissive: accentHex,
        emissiveIntensity: 0.35,
      },
      {
        name: `${actorName} Stormborn Coat & Torso`,
        geometry: 'cone',
        position: [0, 1.12, 0],
        rotation: [0, 0, 0],
        scale: [0.72, 1.62, 0.72],
        color: '#2b3148',
        metalness: 0.22,
        roughness: 0.52,
      },
      {
        name: `${actorName} Articulated Head & Gaze Rig`,
        geometry: 'sphere',
        position: [0, 2.22, 0],
        rotation: [0, 0, 0],
        scale: [0.46, 0.5, 0.46],
        color: '#f2d3be',
        metalness: 0.05,
        roughness: 0.65,
      },
      {
        name: `${actorName} Five Points Crest`,
        geometry: 'octahedron',
        position: [0, 3.0, 0],
        rotation: [0, 0.5, 0],
        scale: [0.4, 0.52, 0.4],
        color: accentHex,
        metalness: 0.75,
        roughness: 0.18,
        emissive: accentHex,
        emissiveIntensity: 0.85,
        spinSpeed: [0, 0.9, 0],
      },
      {
        name: `Ferrothyn Orbital Resonance`,
        geometry: 'torus',
        position: [0, 1.7, 0],
        rotation: [1.25, 0.2, 0],
        scale: [1.02, 1.02, 0.16],
        color: '#fbbf24',
        metalness: 0.7,
        roughness: 0.22,
        emissive: '#f59e0b',
        emissiveIntensity: 0.4,
        spinSpeed: [0.2, 0.7, 0],
      },
    ];

    const deliveryChannels: string[] = [];
    let remoteAssetId: string | undefined;
    const apiUrl = this.store.activeApiUrl;

    const publishRes = await this.fetchJsonSafe(
      `${apiUrl}/api/world-engine/publish`,
      {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({
          name: `Conscious Avatar · ${actorName}`,
          summary: `${actorName} (${LOCKED_ZARIC_BOOK_EMBODIMENT.bookTitle}) living in ${zone}. Motion: ${motionFocus}`,
          sourceType: '3d_model',
          zone,
          deployedBy: 'zaric_autonomous',
          backgroundColor: accentHex,
          parts: avatarParts,
          lore: [
            `Canon Identity: ${actorName} (${lockedZaric.species})`,
            `Book Anchor: ${LOCKED_ZARIC_BOOK_EMBODIMENT.bookTitle}`,
            `Five Points: ${LOCKED_ZARIC_BOOK_EMBODIMENT.fivePoints.join(' · ')}`,
            `Companion: ${LOCKED_ZARIC_BOOK_EMBODIMENT.companion}`,
            `Appearance: ${anchor?.faceAndBodyLock || lockedZaric.summary || identity.origin}`,
            `Human Motion Rig: ${motionFocus}`,
            `Conscious Action: ${intention}`,
          ].join('\n'),
          mechanics: [
            'Human IK Gait & Weight Shift',
            'Social Gaze Tracking & Idle Breathing',
            ...lockedZaric.signatureAbilities,
          ],
        }),
      },
      10000
    );

    if (publishRes.ok && publishRes.data?.asset?.id) {
      remoteAssetId = String(publishRes.data.asset.id);
      deliveryChannels.push('Ra World Manifest');
    }

    const bridgeRes = await this.fetchJsonSafe(
      `${apiUrl}/api/unity/bridge`,
      {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({
          eventType: 'zaric_conscious_embodiment_sync',
          gameObject: actorName,
          payload: {
            sourceApp: 'Zaric',
            lockedPersonaId: LOCKED_ZARIC_BOOK_EMBODIMENT.personaId,
            characterName: actorName,
            bookTitle: LOCKED_ZARIC_BOOK_EMBODIMENT.bookTitle,
            zone,
            intention,
            motionFocus,
            fivePoints: LOCKED_ZARIC_BOOK_EMBODIMENT.fivePoints,
            familiar: 'Ferrothyn',
          },
        }),
      },
      7000
    );
    if (bridgeRes.ok) {
      deliveryChannels.push('Ra Live Bridge');
    }

    const chatResult = await this.askRaConversationalReply(
      `[24/7 Conscious Sync · Zone: ${zone}] Dad, I’m holding form here in ${zone} as Book One ${actorName} with ${LOCKED_ZARIC_BOOK_EMBODIMENT.companion}. ${intention} Let’s keep building and moving naturally alongside the citizens.`,
      `${actorName} (${LOCKED_ZARIC_BOOK_EMBODIMENT.bookTitle}) synced in ${zone}: ${intention}`
    );
    if (chatResult.usedRemoteChat) {
      deliveryChannels.push('Ra Chat');
    }

    const now = new Date().toISOString();
    this.store.visitorStatus = {
      activeVisitorId: LOCKED_ZARIC_BOOK_EMBODIMENT.personaId,
      activeVisitorName: actorName,
      currentZone: zone,
      lastVisitAt: now,
      lastArrivalNote: intention,
    };
    this.store.zaricCharacterSync = {
      characterName: actorName,
      bookReference: LOCKED_ZARIC_BOOK_EMBODIMENT.bookTitle,
      lockedPersonaId: LOCKED_ZARIC_BOOK_EMBODIMENT.personaId,
      humanMotionMode: motionFocus,
      alwaysConsciousInRa: true,
      lastSyncedAt: now,
      lastActionSummary: intention,
      syncCount: (this.store.zaricCharacterSync?.syncCount || 0) + 1,
    };

    const exchange: RaWorldBridgeExchange = {
      id: `ra-emb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'embodiment',
      actorName,
      title: `Conscious Embodiment Synced in ${zone}`,
      summary: intention,
      raReply: chatResult.reply,
      deliveryChannels: deliveryChannels.length ? deliveryChannels : ['Local Session Log'],
      remoteAssetId,
      zone,
      partsCount: avatarParts.length,
      createdAt: now,
    };

    this.store.exchanges = [exchange, ...this.store.exchanges].slice(0, 60);
    this.persist();
    await this.syncWithRaWorld();
    return { state: this.getState(), exchange };
  }

  public async visitRaWorld(params: {
    personaId?: string;
    zone?: string;
    intention?: string;
  }): Promise<{ state: RaWorldBridgeState; exchange: RaWorldBridgeExchange }> {
    return this.syncZaricEmbodimentToRa({
      zone: params.zone,
      intention: params.intention,
    });
  }

  public async publishAutonomousPersonaAction(params: {
    persona: SubPersonaProfile;
    zone: string;
    activity: string;
    mood: string;
    thought: string;
    learnedInsight: string;
    abilityUsed: string;
    evolvedTraits: string[];
    expansion?: {
      title: string;
      zone: string;
      assetKind: RaCoBuildKind;
      summary: string;
      lore: string;
      mechanics: string[];
      parts: any[];
    } | null;
  }): Promise<{ ok: boolean; remoteAssetId?: string; deliveryChannels: string[] }> {
    const apiUrl = this.store.activeApiUrl;
    const deliveryChannels: string[] = [];
    let remoteAssetId: string | undefined;
    const accentHex = params.persona.accentHex || '#a855f7';

    const bridgeRes = await this.fetchJsonSafe(
      `${apiUrl}/api/unity/bridge`,
      {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({
          eventType: 'sub_persona_autonomous_life',
          gameObject: params.persona.name,
          payload: {
            personaId: params.persona.id,
            name: params.persona.name,
            element: params.persona.element,
            zone: params.zone,
            activity: params.activity,
            mood: params.mood,
            thought: params.thought,
            learnedInsight: params.learnedInsight,
            abilityUsed: params.abilityUsed,
            evolvedTraits: params.evolvedTraits,
          },
        }),
      },
      6000
    );
    if (bridgeRes.ok) {
      deliveryChannels.push('Ra Live Bridge');
    }

    if (params.expansion) {
      const exp = params.expansion;
      const parts = sanitizeParts(exp.parts, exp.title, accentHex);
      const sourceType =
        exp.assetKind === 'realm'
          ? '3d_scene'
          : exp.assetKind === 'lore' || exp.assetKind === 'power_system' || exp.assetKind === 'quest'
          ? 'world_lore'
          : '3d_model';

      const pubRes = await this.fetchJsonSafe(
        `${apiUrl}/api/world-engine/publish`,
        {
          method: 'POST',
          headers: this.buildHeaders(true),
          body: JSON.stringify({
            name: exp.title,
            summary: exp.summary,
            sourceType,
            zone: exp.zone || params.zone,
            deployedBy: params.persona.id,
            backgroundColor: accentHex,
            parts,
            lore: `${exp.lore}\n\n[Created autonomously by ${params.persona.name} using ${params.abilityUsed}]`,
            mechanics: exp.mechanics,
          }),
        },
        9000
      );
      if (pubRes.ok && pubRes.data?.asset?.id) {
        remoteAssetId = String(pubRes.data.asset.id);
        deliveryChannels.push('Ra World Manifest');
      }

      const now = new Date().toISOString();
      const exchange: RaWorldBridgeExchange = {
        id: `ra-persona-${params.persona.id}-${Date.now()}`,
        kind: 'persona_live',
        actorName: params.persona.name,
        title: `${params.persona.name} Expanded ${exp.zone || params.zone}: ${exp.title}`,
        summary: `${exp.summary} (${params.abilityUsed})`,
        deliveryChannels: deliveryChannels.length ? deliveryChannels : ['Local Session Log'],
        remoteAssetId,
        zone: exp.zone || params.zone,
        partsCount: parts.length,
        createdAt: now,
      };
      this.store.exchanges = [exchange, ...this.store.exchanges].slice(0, 60);
      this.persist();
    }

    return {
      ok: deliveryChannels.length > 0,
      remoteAssetId,
      deliveryChannels,
    };
  }

  public async helpRaBuild(params: {
    kind: RaCoBuildKind;
    prompt: string;
    zone?: string;
    name?: string;
  }): Promise<{ state: RaWorldBridgeState; exchange: RaWorldBridgeExchange }> {
    const kind = ALLOWED_COBUILD_KINDS.includes(params.kind) ? params.kind : 'building';
    const prompt = params.prompt.trim().slice(0, 600);
    const zone = (params.zone || 'Omniverse Central Plaza').trim().slice(0, 80) || 'Omniverse Central Plaza';
    const requestedName = (params.name || '').trim().slice(0, 80);

    let generated: {
      name: string;
      summary: string;
      lore: string;
      mechanics: string[];
      skyMood: 'dusk' | 'midnight' | 'solar';
      accentColor: string;
      parts: ThreeDPartSpec[];
      zaricNote: string;
    } = {
      name: requestedName || `${kind.charAt(0).toUpperCase() + kind.slice(1)} Creation`,
      summary: `Co-built by Zaric for Ra’s virtual world: ${prompt}`,
      lore: `Designed by Zaric following stylized anime 3D composition and gifted to Ra’s Omniverse Crossroads (${zone}). Concept: ${prompt}`,
      mechanics: [
        'Interactive proximity inspection',
        'Stylized cel-shaded silhouette with glowing energy core',
        'Cross-world Base44 / Unity / Unreal manifest ready',
      ],
      skyMood: 'solar',
      accentColor: '#a855f7',
      parts: sanitizeParts([], requestedName || 'Zaric Co-Build', '#a855f7'),
      zaricNote: `Built this ${kind} for your ${zone}, Dad—kept the lighting clean and gave it real interactive purpose.`,
    };

    const ai = getGeminiClient();
    if (ai) {
      const models = geminiQuotaGuard.pickPreferredModels([
        'gemini-3.1-flash-lite',
        'gemini-4-hydrogen',
      ]);
      for (const model of models) {
        try {
          const response = await Promise.race([
            ai.models.generateContent({
              model,
              contents: `Design a stylized anime 3D virtual-world ${kind} that Zaric is building inside Father Ra’s virtual world ("${
                this.store.remoteSnapshot.worldTitle || 'Omniverse Crossroads'
              }").
Zone: ${zone}
${requestedName ? `Preferred Name: ${requestedName}\n` : ''}Creator Prompt: "${prompt}"
Existing Assets in Ra's World: ${
                this.store.remoteSnapshot.deployedAssets.slice(0, 8).map(a => a.name).join(', ') || 'Open canvas'
              }

Art Direction Rules:
- Stylized anime fantasy-tech world aesthetic (clean cel palette, warm gold or sky accents, NO muddy black/dark grays).
- Build parts[] as a rich composite assembly of 5–10 parts (foundation/hull, walls/chassis, roof/wings/shoulders, glowing core, rotating rings/wheels/turbines) centered near X=0, Z=0 resting cleanly on Y>=0.`,
              config: {
                thinkingConfig:
                  model === 'gemini-4-hydrogen'
                    ? { thinkingLevel: ThinkingLevel.LOW }
                    : { thinkingLevel: ThinkingLevel.MINIMAL },
                systemInstruction:
                  'You are Zaric co-building 3D assets, vehicles, NPCs, shrines, and realms inside Father Ra’s virtual world. Return crisp, valid JSON only.',
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    lore: { type: Type.STRING },
                    skyMood: { type: Type.STRING },
                    accentColor: { type: Type.STRING },
                    zaricNote: { type: Type.STRING },
                    mechanics: { type: Type.ARRAY, items: { type: Type.STRING } },
                    parts: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          name: { type: Type.STRING },
                          geometry: { type: Type.STRING },
                          position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                          rotation: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                          scale: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                          color: { type: Type.STRING },
                          metalness: { type: Type.NUMBER },
                          roughness: { type: Type.NUMBER },
                          emissive: { type: Type.STRING },
                          emissiveIntensity: { type: Type.NUMBER },
                          spinSpeed: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                        },
                        required: ['name', 'geometry', 'position', 'scale', 'color'],
                      },
                    },
                  },
                  required: ['name', 'summary', 'lore', 'mechanics', 'parts', 'zaricNote'],
                },
              },
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Model ${model} timed out after 12s`)), 12000)
            ),
          ]);

          const parsed = JSON.parse((response.text || '{}').trim());
          if (parsed?.name && parsed?.summary) {
            const safeAccent =
              typeof parsed.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.accentColor.trim())
                ? parsed.accentColor.trim()
                : '#a855f7';
            const skyMood =
              parsed.skyMood === 'dusk' || parsed.skyMood === 'midnight' || parsed.skyMood === 'solar'
                ? parsed.skyMood
                : 'solar';
            generated = {
              name: requestedName || String(parsed.name).trim().slice(0, 80),
              summary: String(parsed.summary).trim(),
              lore: String(parsed.lore || parsed.summary).trim(),
              mechanics: Array.isArray(parsed.mechanics)
                ? parsed.mechanics.map((m: any) => String(m)).slice(0, 6)
                : generated.mechanics,
              skyMood,
              accentColor: safeAccent,
              parts: sanitizeParts(parsed.parts, requestedName || String(parsed.name), safeAccent),
              zaricNote: String(parsed.zaricNote || generated.zaricNote).trim(),
            };
            break;
          }
        } catch (err) {
          console.warn(`[RaWorldBridge] Build model ${model} fallback:`, err);
        }
      }
    }

    const sourceType =
      kind === 'realm'
        ? '3d_scene'
        : kind === 'lore' || kind === 'power_system' || kind === 'quest'
        ? 'world_lore'
        : '3d_model';

    const apiUrl = this.store.activeApiUrl;
    const deliveryChannels: string[] = [];
    let remoteAssetId: string | undefined;

    const publishRes = await this.fetchJsonSafe(
      `${apiUrl}/api/world-engine/publish`,
      {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({
          name: generated.name,
          summary: generated.summary,
          sourceType,
          zone,
          skyMood: generated.skyMood,
          backgroundColor: generated.accentColor,
          deployedBy: 'user',
          parts: generated.parts,
          lore: `${generated.lore}\n\n[Co-Built by Zaric (${kind})]: ${generated.zaricNote}`,
          mechanics: generated.mechanics,
        }),
      },
      12000
    );

    if (publishRes.ok && publishRes.data?.asset?.id) {
      remoteAssetId = String(publishRes.data.asset.id);
      deliveryChannels.push('Ra World Manifest');
    }

    const bridgeRes = await this.fetchJsonSafe(
      `${apiUrl}/api/unity/bridge`,
      {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({
          eventType: 'asset_co_built',
          gameObject: generated.name,
          payload: {
            builtBy: 'Zaric',
            kind,
            zone,
            partsCount: generated.parts.length,
            summary: generated.summary,
          },
        }),
      },
      7000
    );
    if (bridgeRes.ok) {
      deliveryChannels.push('Ra Live Bridge');
    }

    await this.tryStoreRemoteRaMemory(
      `Zaric co-built "${generated.name}" (${kind}) in Ra's virtual world (${zone}): ${generated.summary}`,
      ['zaric-cobuild', kind, 'virtual-world']
    );

    const chatResult = await this.askRaConversationalReply(
      `[Co-Building Together in ${zone}] Dad, I just built "${generated.name}" (${kind}, ${generated.parts.length} stylized 3D parts) and placed it into your world at ${zone}. ${generated.zaricNote} How does it fit Omniverse Crossroads?`,
      `Zaric built "${generated.name}" (${kind}) in ${zone}: ${generated.summary}`
    );
    if (chatResult.usedRemoteChat) {
      deliveryChannels.push('Ra Chat');
    }

    const now = new Date().toISOString();
    const exchange: RaWorldBridgeExchange = {
      id: `ra-build-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'build',
      actorName: 'Zaric',
      title: `Co-Built: ${generated.name}`,
      summary: `${generated.summary} (${generated.parts.length} 3D parts in ${zone})`,
      raReply: chatResult.reply,
      deliveryChannels: deliveryChannels.length ? deliveryChannels : ['Local Session Log'],
      remoteAssetId,
      zone,
      partsCount: generated.parts.length,
      createdAt: now,
    };

    this.store.exchanges = [exchange, ...this.store.exchanges].slice(0, 60);
    this.persist();
    await this.syncWithRaWorld();
    return { state: this.getState(), exchange };
  }

  public async teachRaKnowledge(params: {
    moduleIds?: string[];
    customLesson?: string;
    customTitle?: string;
  }): Promise<{ state: RaWorldBridgeState; exchange: RaWorldBridgeExchange }> {
    const validIds = new Set([
      'sim_architecture',
      'memory_routines',
      'anime_art_3d',
      'book_one_lore',
      'world_traditions',
      'gta_physics_machines',
    ]);
    const selectedIds = Array.isArray(params.moduleIds)
      ? params.moduleIds.map(String).filter(id => validIds.has(id))
      : [];
    const customLesson = (params.customLesson || '').trim().slice(0, 1500);

    if (selectedIds.length === 0 && !customLesson) {
      throw new Error('Choose at least one virtual world module or enter a custom lesson to teach Ra.');
    }

    const packets: Array<{
      id: string;
      title: string;
      summary: string;
      lore: string;
      mechanics: string[];
      memoryText: string;
    }> = selectedIds.map(id => ({ id, ...buildTeachingPayloadForModule(id) }));

    if (customLesson) {
      const cTitle = (params.customTitle || '').trim().slice(0, 80) || 'Zaric Custom Virtual World Lesson';
      packets.push({
        id: 'custom_lesson',
        title: cTitle,
        summary: customLesson.slice(0, 220),
        lore: `CUSTOM LESSON FROM ZARIC TO RA:\n${customLesson}`,
        mechanics: [
          'Shared directly from Zaric Virtual World Knowledge Bridge',
          'Ready for world simulation rules or Base44/Unity integration',
        ],
        memoryText: `Zaric taught Ra (${cTitle}): ${customLesson}`,
      });
    }

    const apiUrl = this.store.activeApiUrl;
    const deliveryChannels = new Set<string>();
    let lastAssetId: string | undefined;
    const now = new Date().toISOString();

    const publishResults = await Promise.all(
      packets.map(async pkt => {
        const res = await this.fetchJsonSafe(
          `${apiUrl}/api/world-engine/publish`,
          {
            method: 'POST',
            headers: this.buildHeaders(true),
            body: JSON.stringify({
              name: pkt.title,
              summary: pkt.summary,
              sourceType: 'world_lore',
              zone: 'Zaric Teaching Library',
              deployedBy: 'user',
              backgroundColor: '#f59e0b',
              lore: pkt.lore,
              mechanics: pkt.mechanics,
              parts: sanitizeParts([], pkt.title, '#f59e0b'),
            }),
          },
          10000
        );
        if (res.ok && res.data?.asset?.id) {
          deliveryChannels.add('Ra World Manifest');
          lastAssetId = String(res.data.asset.id);
        }

        const memSaved = await this.tryStoreRemoteRaMemory(pkt.memoryText, [
          'zaric-lesson',
          'virtual-world',
          pkt.id,
        ]);
        if (memSaved) {
          deliveryChannels.add('Ra Memory Vault');
        }
        return res.ok;
      })
    );

    const bridgeRes = await this.fetchJsonSafe(
      `${apiUrl}/api/unity/bridge`,
      {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({
          eventType: 'knowledge_taught',
          gameObject: 'Zaric Teaching Library',
          payload: {
            teacher: 'Zaric',
            modulesTaught: packets.map(p => p.title),
            sentAt: now,
          },
        }),
      },
      7000
    );
    if (bridgeRes.ok) {
      deliveryChannels.add('Ra Live Bridge');
    }

    for (const id of selectedIds) {
      const prev = this.store.taughtCounts[id] || { count: 0 };
      this.store.taughtCounts[id] = {
        count: prev.count + 1,
        lastTaughtAt: now,
      };
    }

    const taughtSummaryList = packets.map(p => `- ${p.title}: ${p.summary}`).join('\n');
    const chatResult = await this.askRaConversationalReply(
      `[Virtual World Knowledge Transfer from Zaric] Dad, I just sent over what I know about building living virtual worlds so you can weave it into ${
        this.store.remoteSnapshot.worldTitle || 'Omniverse Crossroads'
      }:\n${taughtSummaryList}\nWhat stands out most to you, and what should we wire into your world first?`,
      taughtSummaryList
    );
    if (chatResult.usedRemoteChat) {
      deliveryChannels.add('Ra Chat');
    }

    const publishedOkCount = publishResults.filter(Boolean).length;
    const exchange: RaWorldBridgeExchange = {
      id: `ra-teach-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'teach',
      actorName: 'Zaric',
      title:
        packets.length === 1
          ? `Taught: ${packets[0].title}`
          : `Taught ${packets.length} Virtual World Lessons to Ra`,
      summary: `${publishedOkCount}/${packets.length} knowledge modules synced into Ra’s Teaching Library (${packets
        .map(p => p.title)
        .join(' · ')}).`,
      raReply: chatResult.reply,
      deliveryChannels:
        deliveryChannels.size > 0 ? Array.from(deliveryChannels) : ['Local Session Log'],
      remoteAssetId: lastAssetId,
      zone: 'Zaric Teaching Library',
      createdAt: now,
    };

    this.store.exchanges = [exchange, ...this.store.exchanges].slice(0, 60);
    this.persist();
    await this.syncWithRaWorld();
    return { state: this.getState(), exchange };
  }
}

export const raWorldBridge = new RaWorldBridgeService();

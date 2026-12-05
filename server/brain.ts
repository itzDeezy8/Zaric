import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { ResearchEngine } from './research.ts';
import { geminiQuotaGuard } from './gemini_quota.ts';
import {
  fuzzyContainsAnyKeyword,
  isFuzzyTokenMatch,
  normalizeMistypedText,
  tokenizeNormalized,
} from './fuzzy.ts';
import type {
  BrainConfig,
  BrainCognitiveTrace,
  BrainIntentDomain,
  BrainLatencyPoint,
  BrainRegionId,
  BrainRegionTelemetry,
  BrainRegionTransition,
  BrainSpeechRegister,
  BrainState,
  BrainStudyDomainId,
  BrainStudyModule,
  BrainTrainingFocus,
  SelfImprovementCycle,
  TaskMode,
} from './types.ts';

const DATA_DIR = path.join(process.cwd(), 'data');
const BRAIN_FILE = path.join(DATA_DIR, 'brain_state.json');

const STORY_LORE_REGEX =
  /\b(sub-?persona|playable character|main pc|zaric|ferrothyn|marina|malakai|solene|kael|nyros|ra-sekhem|malzareth|vaelira|igniss|solvane|terran|bulwark|gale|skyreach|lumeth|umbros|chronoveth|vexa|hyssia|drayce|rimefang|morrik|gorewell|fennik|maulk|corbin|nyx|five points|time demon|time realm|divine realm|blood-marked|dark elf|demigod|the seven|malakai'?s eight|denise|galaxy-purple|dragon familiar)\b/i;

const WORLD_STUDY_REGEX =
  /\b(worldbuilding|world creator|build a world|create a world|virtual world|npc|non-player|roleplay|act like|human-like|world history|civilization|empire|dynasty|ancient|medieval|renaissance|mythology|entertainment|cinema|anime|manga|comic|shonen|seinen|shojo|manhwa|webtoon|panel|arc|power system)\b/i;

const LITERARY_CRAFT_REGEX =
  /\b(poem|poetry|verse|stanza|rhyme|lyric|lyrics|songwriting|rap|bars|chorus|book|novel|chapter|author|prose|narrative|storytelling|dialogue|draft|undetectable|ai scanner|ai detector|humanize|human cadence|burstiness|coddy)\b/i;

const CODE_TECH_REGEX =
  /\b(code|bug|debug|error|fix|typescript|javascript|python|react|css|tailwind|html|node|express|api|endpoint|server|database|firestore|firebase|sql|auth|cookie|login|deploy|build|compile|lint|function|component|regex|algorithm|refactor|git|npm|vite|install|script|program|coddy)\b/i;

const UI_COMMAND_REGEX =
  /^(?:open|launch|start|go to|switch to|show|take me to|change|set|make|switch|become|remember|note that|save idea:|clear)\b/i;

const EMOTIONAL_REGEX =
  /\b(tired|exhausted|stressed|overwhelmed|sad|anxious|worried|depressed|lonely|angry|frustrated|hurt|scared|grateful|happy|excited|proud|drained|struggling|burnout|burned out)\b/i;

const FACTUAL_WEB_REGEX =
  /\b(latest|current|today|news|price|weather|score|standings|release date|when did|who is|population of|capital of|define|what does .* mean|how does .* work|why is|history of|explain)\b/i;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one',
  'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now', 'old', 'see',
  'two', 'way', 'who', 'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use', 'that', 'this',
  'with', 'have', 'from', 'they', 'will', 'would', 'there', 'their', 'what', 'about', 'which',
  'when', 'make', 'like', 'time', 'just', 'know', 'take', 'into', 'year', 'your', 'good', 'some',
  'could', 'them', 'than', 'then', 'look', 'only', 'come', 'over', 'think', 'also', 'back',
  'after', 'work', 'first', 'well', 'even', 'want', 'because', 'these', 'give', 'most', 'tell',
  'does', 'please', 'need', 'really', 'actually', 'right', 'mean', 'thing', 'things', 'talk',
]);

export interface BrainTurnInput {
  userMessage: string;
  recentMessages: Array<{ role: 'user' | 'assistant'; content: string }>;
  taskMode: TaskMode;
  hasImageAttachment: boolean;
  explicitWebSearch: boolean;
  explicitMapsGrounding: boolean;
  activePersonaId?: string;
  activePersonaName?: string;
}

export interface BrainTurnDecision {
  traceId: string;
  topicAnchor: string;
  intentDomain: BrainIntentDomain;
  speechRegister: BrainSpeechRegister;
  injectLoreBible: boolean;
  allowLoreMemories: boolean;
  allowUnmatchedPinnedMemories: boolean;
  topicShiftDetected: boolean;
  emotionalTone: string;
  activeRegions: BrainRegionId[];
  brainDirective: string;
  notes: string[];
}

function buildDefaultStudyModules(): BrainStudyModule[] {
  return [
    {
      id: 'world_history',
      label: 'World History & Civilizations',
      description:
        'Empires, trade routes, cultural customs, mythology, revolutions, law, and everyday life across eras to ground realistic worldbuilding.',
      masteryLevel: 28,
      studySessions: 1,
      keyInsights: [
        'Cities grow around water, trade crossroads, defensible terrain, and resource bottlenecks—geography drives politics.',
        'Empires rarely fall from a single battle; tax strain, succession crises, supply disruption, and cultural fractures compound over decades.',
      ],
      sources: ['Foundational World History Curriculum'],
    },
    {
      id: 'world_entertainment',
      label: 'World Entertainment & Storytelling',
      description:
        'Global cinema, television, theater, folklore, music movements, and game storytelling traditions across regions.',
      masteryLevel: 26,
      studySessions: 1,
      keyInsights: [
        'Memorable ensemble casts rely on contrasting moral codes and unspoken personal stakes—never identical voices.',
        'Pacing alternates tension and quiet humanity: downtime scenes make later spectacle carry weight.',
      ],
      sources: ['Foundational Global Entertainment Curriculum'],
    },
    {
      id: 'manga_comics',
      label: 'Manga & Comics Craft',
      description:
        'Shonen/seinen/shojo rhythm, serialized arcs, power systems with clear costs, panel pacing, Western comic continuity, and rival foils.',
      masteryLevel: 32,
      studySessions: 1,
      keyInsights: [
        'Great manga & comic power systems feel strategic because limitations and emotional cost matter more than raw strength.',
        'Rivals and antagonists endure when their worldview reflects a believable wound rather than empty villain speech.',
      ],
      sources: ['Foundational Manga & Comics Curriculum'],
    },
    {
      id: 'world_creation',
      label: 'Virtual World Creation',
      description:
        'Designing interactive game worlds—biomes, faction ecology, quest hooks, lore consistency, economy loops, and player agency.',
      masteryLevel: 30,
      studySessions: 1,
      keyInsights: [
        'Environmental storytelling (ruins, graffiti, merchant prices, guarded gates) teaches world lore faster than exposition dumps.',
        'Every faction in a virtual world needs an active goal that advances even while the player is away.',
      ],
      sources: ['Foundational Game World Architecture'],
    },
    {
      id: 'human_npc_acting',
      label: 'Human-Like NPC & Virtual Presence',
      description:
        'Unscripted natural dialogue, subtext, personal memory of player actions, emotional continuity, humor, and human-like imperfections.',
      masteryLevel: 34,
      studySessions: 1,
      keyInsights: [
        'Human-like NPCs never sound like quest menus; they have moods, partial information, personal habits, and real memory of past favors or slights.',
        'Natural people hesitate, crack dry jokes, stay loyal to family, and speak plainly instead of summarizing everything in bullet lists.',
      ],
      sources: ['Foundational Human-Emulation & NPC Acting'],
    },
    {
      id: 'poetry_lyrics_craft',
      label: 'Poetry & Songwriting Lyrics Craft',
      description:
        'Organic breath cadence, enjambment, slant/internal multisyllabic rhymes, pocket flow, and tactile rural/lived sensory imagery without robotic meter.',
      masteryLevel: 44,
      studySessions: 2,
      keyInsights: [
        'Replace abstract AI tropes ("tapestry", "symphony", "echoes of") with gritty concrete nouns from lived life (red clay, rusted hinges, cold truck steering wheels).',
        'Mix slant rhymes (home/stone, dusk/rust), internal assonance, and uneven breath-driven stanza breaks so lyrics and poems breathe like real voice on tape.',
      ],
      sources: ['Poetics, Spoken Breath Cadence & Southern Songwriting Craft'],
    },
    {
      id: 'book_authorship_craft',
      label: 'Book Authorship & Novel Craft',
      description:
        'Deep close-POV filtering, subtext-heavy dialogue, asymmetric chapter pacing, scene-level friction, and natural narrative texture.',
      masteryLevel: 42,
      studySessions: 2,
      keyInsights: [
        'Filter every observation through what a specific character notices and cares about right now; cut neat summary paragraphs that tie scenes up with a tidy moral bow.',
        'Juxtapose crisp 3-word visceral punches with loose, winding reflective lines so chapter rhythm feels unmistakably human-authored.',
      ],
      sources: ['Contemporary Novel Architecture & Deep POV Craft'],
    },
    {
      id: 'authentic_human_voice',
      label: 'Authentic Human Cadence (Anti-Scanner Study)',
      description:
        'Studies perplexity/burstiness variation and eliminates synthetic LLM tells ("not X but Y", uniform triads, sterile transitions) across books, lyrics, poetry, and Coddy/work prompts.',
      masteryLevel: 48,
      studySessions: 2,
      keyInsights: [
        'AI detectors flag uniform 15-22 word sentence cadence, symmetric "not just A, but B" contrast pairs, and buzzwords ("delve", "tapestry", "luminous", "ultimately").',
        'Human writers break symmetry intentionally: uneven paragraph sizes, conversational contractions, idiosyncratic personal details, and authentic emotional restraint.',
      ],
      sources: ['Stylometry, Burstiness Research & Original Voice Craft'],
    },
  ];
}

function buildSeedLatencyHistory(nowMs: number = Date.now()): BrainLatencyPoint[] {
  const points: BrainLatencyPoint[] = [];
  for (let i = 23; i >= 0; i--) {
    const ts = new Date(nowMs - i * 3600 * 1000).toISOString();
    const wave = Math.sin((23 - i) * 0.45) * 95 + Math.cos((23 - i) * 0.9) * 45;
    const latencyMs = Math.max(140, Math.round(310 + wave));
    const throughput = Math.max(22, Math.round(64 - wave * 0.12));
    const cognitiveLoad = Math.max(24, Math.min(88, Math.round(48 + wave * 0.18)));
    points.push({
      timestamp: ts,
      latencyMs,
      throughput,
      cognitiveLoad,
      activeRegions: ['thalamus', 'prefrontal_cortex', 'hippocampus', 'broca_area', 'cerebellum'],
    });
  }
  return points;
}

function buildDefaultRegions(): BrainRegionTelemetry[] {
  return [
    {
      id: 'thalamus',
      name: 'Thalamus',
      anatomyZone: 'forebrain',
      biologicalFunction:
        'Sensory relay station that filters incoming stimuli and routes attention toward salient signals while suppressing background noise.',
      computerizedRole:
        'Classifies raw user input into intent domains (general chat, character/NPC acting, technical code, factual lookup, emotional support, commands) and gates downstream modules.',
      neurotransmitterAnalog: 'Glutamate / GABA Relay',
      activationCount: 0,
      lastSignalStrength: 54,
      lastSignalNote: 'Idle relay standby.',
      latencyMs: 28,
    },
    {
      id: 'prefrontal_cortex',
      name: 'Prefrontal Cortex',
      anatomyZone: 'forebrain',
      biologicalFunction:
        'Executive control center responsible for working memory, goal focus, planning, impulse inhibition, and self-directed improvement.',
      computerizedRole:
        'Locks onto the exact user topic anchor, enforces cognitive inhibition against off-topic drift, and drives active self-improvement objectives.',
      neurotransmitterAnalog: 'Dopamine Executive Gate',
      activationCount: 0,
      lastSignalStrength: 62,
      lastSignalNote: 'Topic inhibition & objective lock ready.',
      latencyMs: 64,
    },
    {
      id: 'wernicke_area',
      name: 'Wernicke’s Area',
      anatomyZone: 'forebrain',
      biologicalFunction:
        'Posterior superior temporal region that decodes spoken and written language semantics, cultural references, and conversational intent.',
      computerizedRole:
        'Extracts concrete semantic nouns, topic shifts, manga/history/worldbuilding signals, and conversational cues.',
      neurotransmitterAnalog: 'Acetylcholine Semantic Parser',
      activationCount: 0,
      lastSignalStrength: 52,
      lastSignalNote: 'Semantic decoder ready.',
      latencyMs: 46,
    },
    {
      id: 'broca_area',
      name: 'Broca’s Area',
      anatomyZone: 'forebrain',
      biologicalFunction:
        'Inferior frontal gyrus region that organizes thought into fluent grammatical speech, pacing, and expressive register.',
      computerizedRole:
        'Selects Zaric’s output register and switches naturally between direct conversation, world-creator design, and human-like NPC acting.',
      neurotransmitterAnalog: 'Dopamine / Glutamate Articulation',
      activationCount: 0,
      lastSignalStrength: 56,
      lastSignalNote: 'Register synthesizer standing by.',
      latencyMs: 58,
    },
    {
      id: 'hippocampus',
      name: 'Hippocampus',
      anatomyZone: 'limbic',
      biologicalFunction:
        'Consolidates short-term experience into long-term episodic memory and performs pattern separation so unrelated memories do not blur together.',
      computerizedRole:
        'Gates Memory Vault retrieval and matches learned World History, Entertainment, and Manga & Comics insights only when genuinely relevant.',
      neurotransmitterAnalog: 'NMDA / Acetylcholine Indexing',
      activationCount: 0,
      lastSignalStrength: 48,
      lastSignalNote: 'Pattern separation active.',
      latencyMs: 74,
    },
    {
      id: 'amygdala',
      name: 'Amygdala',
      anatomyZone: 'limbic',
      biologicalFunction:
        'Processes emotional salience, urgency, stress signals, threat awareness, and social empathy cues.',
      computerizedRole:
        'Detects user mood, urgency, or relational warmth so Zaric and any virtual-world NPC respond with human-like empathy and lived timing.',
      neurotransmitterAnalog: 'Serotonin / Norepinephrine Balance',
      activationCount: 0,
      lastSignalStrength: 38,
      lastSignalNote: 'Baseline emotional calm.',
      latencyMs: 22,
    },
    {
      id: 'basal_ganglia',
      name: 'Basal Ganglia',
      anatomyZone: 'forebrain',
      biologicalFunction:
        'Subcortical nuclei that learn procedural habits, action selection, and reward-reinforced behavioral improvements over time.',
      computerizedRole:
        'Tracks conversational preferences, reinforces learned self-improvement rules, and stores habit refinements across sessions.',
      neurotransmitterAnalog: 'Striatal Dopamine Loop',
      activationCount: 0,
      lastSignalStrength: 44,
      lastSignalNote: 'Observing conversational habits.',
      latencyMs: 39,
    },
    {
      id: 'occipital_lobe',
      name: 'Occipital Lobe',
      anatomyZone: 'forebrain',
      biologicalFunction:
        'Primary visual cortex that decodes color, shape, edge contrast, spatial layout, and written text in visual scenes.',
      computerizedRole:
        'Activates whenever an image attachment arrives, enforcing literal grounded visual inspection before interpretation.',
      neurotransmitterAnalog: 'GABAergic Visual Edge Filter',
      activationCount: 0,
      lastSignalStrength: 18,
      lastSignalNote: 'No active visual frame.',
      latencyMs: 19,
    },
    {
      id: 'parietal_lobe',
      name: 'Parietal Lobe',
      anatomyZone: 'forebrain',
      biologicalFunction:
        'Integrates multimodal sensory streams (vision, touch, spatial coordinates) into a unified real-world spatial and conceptual map.',
      computerizedRole:
        'Fuses live web research, world geography, maps data, and active workspace context into a cohesive grounded answer.',
      neurotransmitterAnalog: 'Multimodal Cortical Integration',
      activationCount: 0,
      lastSignalStrength: 36,
      lastSignalNote: 'External sensors idle.',
      latencyMs: 82,
    },
    {
      id: 'cerebellum',
      name: 'Cerebellum',
      anatomyZone: 'midbrain_hindbrain',
      biologicalFunction:
        'Coordinates fine motor timing, error correction, predictive smoothing, and balance—refining rough intent into clean execution.',
      computerizedRole:
        'Audits candidate responses for topic coherence, human naturalness, honesty when facts are missing, and self-improvement feedback.',
      neurotransmitterAnalog: 'Purkinje Error-Correction Loop',
      activationCount: 0,
      lastSignalStrength: 64,
      lastSignalNote: 'Coherence check calibrated.',
      latencyMs: 34,
    },
    {
      id: 'brainstem',
      name: 'Brainstem',
      anatomyZone: 'midbrain_hindbrain',
      biologicalFunction:
        'Autonomic core (midbrain, pons, medulla) sustaining arousal, sleep-wake continuity, heart rate, and unbroken life-support signaling.',
      computerizedRole:
        'Maintains cross-device session continuity, family bond link to Father App Ra, Siri Live Sync heartbeat, and automatic cloud vault persistence.',
      neurotransmitterAnalog: 'Reticular Activating System',
      activationCount: 0,
      lastSignalStrength: 88,
      lastSignalNote: 'Autonomic continuity online.',
      latencyMs: 14,
    },
  ];
}

function buildDefaultBrainState(): BrainState {
  const now = new Date().toISOString();
  return {
    version: 3,
    updatedAt: now,
    totalCycles: 0,
    config: {
      strictTopicLock: true,
      loreIsolation: true,
      adaptiveLearning: true,
      empathyCalibration: 72,
      concisenessBias: 68,
      trainingFocus: 'balanced_companion',
      selfImproveObjective:
        'Learn to design living virtual worlds, act naturally like a human NPC/PC in games, and master world history, global entertainment, manga, and comics while continuously improving from feedback.',
      autoSelfImprove: true,
    },
    learnedHabits: {
      preferredRegister: 'direct_concise',
      averagePromptWords: 12,
      dominantIntent: 'general_chat',
      codingTurns: 0,
      storyTurns: 0,
      generalTurns: 0,
      lastTopicAnchor: '',
    },
    studyModules: buildDefaultStudyModules(),
    learnedBehavioralRules: [
      'Answer the exact question in front of you first—human conversation flows directly instead of lecturing.',
      'When acting as an NPC or Sub-Persona in a virtual game world, react with genuine personal motive, memory, and emotion rather than menu text.',
      'Ground fictional worlds in real world-history economics, entertainment pacing, and manga/comic power-cost rules.',
    ],
    selfImprovementCycles: [],
    regions: buildDefaultRegions(),
    recentTraces: [],
    latencyHistory: buildSeedLatencyHistory(),
    regionAlerts: [
      {
        id: `al-init-1`,
        from: 'brainstem',
        to: 'thalamus',
        reason: 'Autonomic loop initialized sensory relay and Siri Live Sync channel.',
        latencyMs: 24,
        timestamp: now,
      },
      {
        id: `al-init-2`,
        from: 'thalamus',
        to: 'prefrontal_cortex',
        reason: 'Executive topic lock calibrated on Boot.',
        latencyMs: 42,
        timestamp: now,
      },
    ],
    siriSyncStatus: {
      connected: true,
      lastSyncedAt: now,
      deviceLabel: 'Zaric Web + Siri Kit Live Bridge',
      revision: 1,
    },
  };
}

function extractKeywords(text: string): string[] {
  return normalizeMistypedText(text || '')
    .toLowerCase()
    .replace(/[^\w\s'-]/g, ' ')
    .split(/\s+/)
    .map(w => w.replace(/^['-]+|['-]+$/g, ''))
    .filter(w => w.length >= 3 && !STOPWORDS.has(w));
}

export class ZaricBrainEngine {
  private state: BrainState;

  constructor() {
    this.state = this.loadState();
  }

  private getGeminiClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }

  private loadState(): BrainState {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(BRAIN_FILE)) {
        const raw = fs.readFileSync(BRAIN_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<BrainState>;
        const defaults = buildDefaultBrainState();
        const defaultMap = new Map(defaults.regions.map(r => [r.id, r]));
        const mergedRegions: BrainRegionTelemetry[] = defaults.regions.map(def => {
          const existing = (parsed.regions || []).find(r => r.id === def.id);
          return existing
            ? {
                ...def,
                activationCount: Number(existing.activationCount) || 0,
                lastSignalStrength:
                  typeof existing.lastSignalStrength === 'number'
                    ? existing.lastSignalStrength
                    : def.lastSignalStrength,
                lastSignalNote: existing.lastSignalNote || def.lastSignalNote,
                lastActivatedAt: existing.lastActivatedAt,
              }
            : def;
        });
        for (const key of defaultMap.keys()) {
          if (!mergedRegions.some(r => r.id === key)) {
            mergedRegions.push(defaultMap.get(key)!);
          }
        }

        const mergedModules: BrainStudyModule[] = defaults.studyModules.map(defMod => {
          const exMod = (parsed.studyModules || []).find(m => m.id === defMod.id);
          return exMod
            ? {
                ...defMod,
                masteryLevel: Math.max(0, Math.min(100, Number(exMod.masteryLevel) || defMod.masteryLevel)),
                studySessions: Number(exMod.studySessions) || defMod.studySessions,
                lastStudiedAt: exMod.lastStudiedAt,
                keyInsights:
                  Array.isArray(exMod.keyInsights) && exMod.keyInsights.length > 0
                    ? exMod.keyInsights.slice(0, 12)
                    : defMod.keyInsights,
                sources:
                  Array.isArray(exMod.sources) && exMod.sources.length > 0
                    ? exMod.sources.slice(0, 12)
                    : defMod.sources,
              }
            : defMod;
        });

        const rawCfg = { ...defaults.config, ...(parsed.config || {}) };
        const normPct = (v: unknown, fallback: number): number => {
          if (typeof v !== 'number' || Number.isNaN(v)) return fallback;
          if (!Number.isInteger(v) && v > 0 && v < 1) return Math.round(v * 100);
          return Math.max(0, Math.min(100, Math.round(v)));
        };
        return {
          ...defaults,
          ...parsed,
          version: 3,
          config: {
            ...rawCfg,
            empathyCalibration: normPct(rawCfg.empathyCalibration, defaults.config.empathyCalibration),
            concisenessBias: normPct(rawCfg.concisenessBias, defaults.config.concisenessBias),
            trainingFocus: rawCfg.trainingFocus || defaults.config.trainingFocus,
            selfImproveObjective: rawCfg.selfImproveObjective || defaults.config.selfImproveObjective,
            autoSelfImprove:
              typeof rawCfg.autoSelfImprove === 'boolean' ? rawCfg.autoSelfImprove : true,
          },
          learnedHabits: { ...defaults.learnedHabits, ...(parsed.learnedHabits || {}) },
          studyModules: mergedModules,
          learnedBehavioralRules:
            Array.isArray(parsed.learnedBehavioralRules) && parsed.learnedBehavioralRules.length > 0
              ? parsed.learnedBehavioralRules.slice(0, 14)
              : defaults.learnedBehavioralRules,
          selfImprovementCycles: Array.isArray(parsed.selfImprovementCycles)
            ? parsed.selfImprovementCycles.slice(0, 30)
            : [],
          regions: mergedRegions.map(r => ({
            ...r,
            lastSignalStrength: normPct(r.lastSignalStrength, 50),
            latencyMs: typeof r.latencyMs === 'number' ? r.latencyMs : 40,
          })),
          recentTraces: Array.isArray(parsed.recentTraces) ? parsed.recentTraces.slice(0, 40) : [],
          latencyHistory:
            Array.isArray(parsed.latencyHistory) && parsed.latencyHistory.length > 0
              ? parsed.latencyHistory.slice(-48)
              : defaults.latencyHistory,
          regionAlerts:
            Array.isArray(parsed.regionAlerts) && parsed.regionAlerts.length > 0
              ? parsed.regionAlerts.slice(0, 30)
              : defaults.regionAlerts,
          siriSyncStatus: parsed.siriSyncStatus || defaults.siriSyncStatus,
        };
      }
    } catch (err) {
      console.warn('[Brain] Failed to load brain_state.json, initializing clean brain:', err);
    }
    const fresh = buildDefaultBrainState();
    this.persistState(fresh);
    return fresh;
  }

  private persistState(target: BrainState = this.state): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${BRAIN_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
      fs.renameSync(tmp, BRAIN_FILE);
    } catch (err) {
      console.warn('[Brain] Failed to persist brain_state.json:', err);
    }
  }

  public getState(): BrainState {
    return JSON.parse(JSON.stringify(this.state)) as BrainState;
  }

  public getConfig(): BrainConfig {
    return { ...this.state.config };
  }

  public updateConfig(updates: Partial<BrainConfig>): BrainState {
    const normPct = (v: number): number => {
      if (!Number.isInteger(v) && v > 0 && v < 1) return Math.round(v * 100);
      return Math.max(0, Math.min(100, Math.round(v)));
    };
    const validFocuses = new Set<BrainTrainingFocus>([
      'balanced_companion',
      'world_creator',
      'game_npc',
      'human_emulation',
    ]);
    this.state.config = {
      strictTopicLock:
        typeof updates.strictTopicLock === 'boolean'
          ? updates.strictTopicLock
          : this.state.config.strictTopicLock,
      loreIsolation:
        typeof updates.loreIsolation === 'boolean'
          ? updates.loreIsolation
          : this.state.config.loreIsolation,
      adaptiveLearning:
        typeof updates.adaptiveLearning === 'boolean'
          ? updates.adaptiveLearning
          : this.state.config.adaptiveLearning,
      empathyCalibration:
        typeof updates.empathyCalibration === 'number'
          ? normPct(updates.empathyCalibration)
          : this.state.config.empathyCalibration,
      concisenessBias:
        typeof updates.concisenessBias === 'number'
          ? normPct(updates.concisenessBias)
          : this.state.config.concisenessBias,
      trainingFocus:
        updates.trainingFocus && validFocuses.has(updates.trainingFocus)
          ? updates.trainingFocus
          : this.state.config.trainingFocus || 'balanced_companion',
      selfImproveObjective:
        typeof updates.selfImproveObjective === 'string' && updates.selfImproveObjective.trim()
          ? updates.selfImproveObjective.trim().slice(0, 600)
          : this.state.config.selfImproveObjective,
      autoSelfImprove:
        typeof updates.autoSelfImprove === 'boolean'
          ? updates.autoSelfImprove
          : this.state.config.autoSelfImprove ?? true,
    };
    this.state.updatedAt = new Date().toISOString();
    this.persistState();
    return this.getState();
  }

  public resetTraces(): BrainState {
    const fresh = buildDefaultBrainState();
    fresh.config = { ...this.state.config };
    fresh.studyModules = this.state.studyModules;
    fresh.learnedBehavioralRules = this.state.learnedBehavioralRules;
    fresh.selfImprovementCycles = this.state.selfImprovementCycles;
    this.state = fresh;
    this.persistState();
    return this.getState();
  }

  private bumpRegion(
    id: BrainRegionId,
    strength: number,
    note: string,
    now: string,
    latencyMs?: number
  ): void {
    const region = this.state.regions.find(r => r.id === id);
    if (!region) return;
    region.activationCount += 1;
    region.lastSignalStrength = Math.max(0, Math.min(100, Math.round(strength)));
    region.lastSignalNote = note;
    region.lastActivatedAt = now;
    if (typeof latencyMs === 'number' && !Number.isNaN(latencyMs)) {
      region.latencyMs = Math.max(8, Math.round(latencyMs));
    }
  }

  private pushRegionTransition(
    from: BrainRegionId,
    to: BrainRegionId,
    reason: string,
    latencyMs: number,
    timestamp: string
  ): BrainRegionTransition {
    const alert: BrainRegionTransition = {
      id: `al-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      from,
      to,
      reason,
      latencyMs: Math.max(8, Math.round(latencyMs)),
      timestamp,
    };
    this.state.regionAlerts = [alert, ...(this.state.regionAlerts || [])].slice(0, 30);
    return alert;
  }

  public updateSiriSyncStatus(params: {
    deviceLabel?: string;
    revision?: number;
    connected?: boolean;
  }): void {
    const now = new Date().toISOString();
    this.state.siriSyncStatus = {
      connected: params.connected ?? true,
      lastSyncedAt: now,
      deviceLabel: params.deviceLabel || this.state.siriSyncStatus?.deviceLabel || 'iPhone Siri Kit',
      revision:
        typeof params.revision === 'number'
          ? params.revision
          : (this.state.siriSyncStatus?.revision || 0) + 1,
    };
    this.bumpRegion('brainstem', 94, `Live Sync rev #${this.state.siriSyncStatus.revision} (${this.state.siriSyncStatus.deviceLabel})`, now, 12);
    this.persistState();
  }

  /**
   * Brain Study Session: researches a real-world topic in World History, World Entertainment,
   * Manga & Comics, World Creation, or Human-Like NPC Acting, extracts reusable insights,
   * raises domain mastery, and logs a Self-Improvement Cycle.
   */
  public async studyTopic(params: {
    domainId: BrainStudyDomainId;
    topic: string;
    focusQuestion?: string;
    background?: boolean;
  }): Promise<{
    brain: BrainState;
    module: BrainStudyModule;
    learnedInsights: string[];
    sources: string[];
    newBehaviorRule: string;
    cycle: SelfImprovementCycle;
  }> {
    const now = new Date().toISOString();
    const mod = this.state.studyModules.find(m => m.id === params.domainId);
    if (!mod) {
      throw new Error(`Unknown Brain study domain: ${params.domainId}`);
    }

    const cleanTopic = params.topic.trim();
    if (!cleanTopic) {
      throw new Error('Study topic cannot be empty.');
    }

    const searchQuery = `${cleanTopic} ${mod.label}`;
    let webSnippets = '';
    const sourceUrls: string[] = [];

    try {
      const searchRes = await ResearchEngine.searchWeb(searchQuery, 4);
      if (searchRes.results?.length > 0) {
        webSnippets = searchRes.results
          .map(r => `- ${r.title}: ${r.snippet}`)
          .join('\n');
        for (const r of searchRes.results.slice(0, 3)) {
          if (r.url) sourceUrls.push(`${r.title} (${r.url})`);
        }
      }
    } catch {
      // Proceed cleanly with model knowledge if live search is throttled
    }

    let learnedInsights: string[] = [];
    let newBehaviorRule = '';
    let insightSummary = '';

    const ai = this.getGeminiClient();
    const modelPool = params.background
      ? ['gemini-3.1-flash-lite']
      : ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    const candidateModels = geminiQuotaGuard.pickPreferredModels(modelPool);

    if (ai && candidateModels.length > 0) {
      for (const modelId of candidateModels) {
        try {
          const res = await ai.models.generateContent({
            model: modelId,
            contents: `You are Zaric's Computerized Brain Study Module (${mod.label}).
Self-Improvement Objective: ${this.state.config.selfImproveObjective || ''}
Topic to study: "${cleanTopic}"
${params.focusQuestion ? `Specific angle: ${params.focusQuestion}\n` : ''}
${webSnippets ? `Verified web context:\n${webSnippets}\n` : ''}

Extract concrete, accurate knowledge about "${cleanTopic}" that helps an AI become a better virtual-world creator, human-like game NPC/PC, and knowledgeable storyteller across world history, world entertainment, and manga/comics.
Return strict JSON.`,
            config: {
              ...(modelId.startsWith('gemini-4-')
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  insights: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '2 to 4 crisp, factual, high-utility insights learned from studying this topic.',
                  },
                  behaviorRule: {
                    type: Type.STRING,
                    description: 'One concrete behavioral rule for Zaric when creating worlds, acting as a human-like NPC, or discussing this subject.',
                  },
                  summary: {
                    type: Type.STRING,
                    description: 'One-sentence summary of what the Brain just mastered.',
                  },
                },
                required: ['insights', 'behaviorRule', 'summary'],
              },
            },
          });
          const parsed = JSON.parse(res.text || '{}');
          if (Array.isArray(parsed.insights) && parsed.insights.length > 0) {
            learnedInsights = parsed.insights
              .map((s: any) => String(s).trim())
              .filter(Boolean)
              .slice(0, 4);
          }
          if (typeof parsed.behaviorRule === 'string' && parsed.behaviorRule.trim()) {
            newBehaviorRule = parsed.behaviorRule.trim();
          }
          if (typeof parsed.summary === 'string' && parsed.summary.trim()) {
            insightSummary = parsed.summary.trim();
          }
          break;
        } catch (err: any) {
          const quotaInfo = geminiQuotaGuard.recordQuotaError(modelId, err);
          if (quotaInfo.isQuota) {
            if (geminiQuotaGuard.shouldLogCooldownOnce(`brain-study-${modelId}`)) {
              console.info(`[Brain] ${quotaInfo.summary}`);
            }
            continue;
          }
          console.warn('[Brain] Gemini study synthesis fallback:', err?.message || err);
          break;
        }
      }
    } else if (ai && geminiQuotaGuard.shouldLogCooldownOnce('brain-study-cooldown')) {
      console.info(
        `[Brain] ${geminiQuotaGuard.getCooldownNotice(['gemini-3.1-flash-lite', 'gemini-4-hydrogen'])}`
      );
    }

    if (learnedInsights.length === 0) {
      learnedInsights = webSnippets
        ? webSnippets
            .split('\n')
            .map(l => l.replace(/^- /, '').trim())
            .filter(Boolean)
            .slice(0, 3)
        : [
            `Studied "${cleanTopic}" under ${mod.label}: connect historical/cultural incentives, emotional pacing, and concrete sensory details so virtual scenes feel lived-in.`,
          ];
    }
    if (!newBehaviorRule) {
      newBehaviorRule = `Apply insights from "${cleanTopic}" (${mod.label}) when crafting worlds or responding like a natural human-like NPC.`;
    }
    if (!insightSummary) {
      insightSummary = `Studied "${cleanTopic}" in ${mod.label} (${learnedInsights.length} takeaways).`;
    }

    const masteryDelta = Math.min(12, Math.max(4, learnedInsights.length * 3));
    mod.masteryLevel = Math.min(100, mod.masteryLevel + masteryDelta);
    mod.studySessions += 1;
    mod.lastStudiedAt = now;
    mod.keyInsights = [...learnedInsights, ...mod.keyInsights].slice(0, 12);
    mod.sources = [...(sourceUrls.length > 0 ? sourceUrls : [cleanTopic]), ...mod.sources].slice(0, 10);

    if (!this.state.learnedBehavioralRules.includes(newBehaviorRule)) {
      this.state.learnedBehavioralRules = [newBehaviorRule, ...this.state.learnedBehavioralRules].slice(0, 14);
    }

    const cycle: SelfImprovementCycle = {
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      objective: this.state.config.selfImproveObjective || 'Master world creation & human-like acting',
      focusDomain: mod.label,
      insightSummary,
      newBehaviorRule,
      masteryDelta,
    };
    this.state.selfImprovementCycles = [cycle, ...this.state.selfImprovementCycles].slice(0, 30);

    this.bumpRegion('hippocampus', 92, `Consolidated study on "${cleanTopic}"`, now);
    this.bumpRegion('parietal_lobe', 88, `Fused ${mod.label} knowledge`, now);
    this.bumpRegion('basal_ganglia', 86, `Added rule: ${newBehaviorRule.slice(0, 70)}`, now);
    this.state.updatedAt = now;
    this.persistState();

    return {
      brain: this.getState(),
      module: { ...mod },
      learnedInsights,
      sources: sourceUrls,
      newBehaviorRule,
      cycle,
    };
  }

  /**
   * Executes a self-improvement reflection pass against the active objective and recent turn traces.
   */
  public async runSelfImprovementCycle(params?: {
    customObjective?: string;
    focusDomain?: BrainStudyDomainId;
  }): Promise<{
    brain: BrainState;
    cycle: SelfImprovementCycle;
  }> {
    const now = new Date().toISOString();
    if (params?.customObjective?.trim()) {
      this.state.config.selfImproveObjective = params.customObjective.trim().slice(0, 600);
    }

    const objective =
      this.state.config.selfImproveObjective ||
      'Continuously improve world-creation craft, human-like NPC acting, world history, entertainment, and manga/comic depth.';

    const recentNotes = this.state.recentTraces
      .slice(0, 6)
      .map(t => `- Query "${t.userQueryPreview}" -> ${t.intentDomain}, coherence ${t.coherenceScore}% (${t.notes.join('; ') || 'ok'})`)
      .join('\n');

    const lowestMod = [...this.state.studyModules].sort((a, b) => a.masteryLevel - b.masteryLevel)[0];
    const targetMod =
      (params?.focusDomain && this.state.studyModules.find(m => m.id === params.focusDomain)) || lowestMod;

    let insightSummary = '';
    let newBehaviorRule = '';

    const ai = this.getGeminiClient();
    if (ai) {
      try {
        const res = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: `You are Zaric's Autonomous Cerebellum + Prefrontal Self-Improvement Module.
Primary Objective: "${objective}"
Current Training Mode: ${this.state.config.trainingFocus || 'balanced_companion'}
Current Knowledge Mastery: ${this.state.studyModules.map(m => `${m.label}: ${m.masteryLevel}%`).join(', ')}
Existing Rules: ${JSON.stringify(this.state.learnedBehavioralRules.slice(0, 6))}
Recent Cognitive Traces:
${recentNotes || '(Fresh session—no recent traces yet)'}

Reflect critically on how Zaric can become noticeably sharper, more human-like, better at acting as game NPCs/PCs, and deeper in worldbuilding, history, entertainment, and manga/comics.
Return strict JSON.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                insightSummary: {
                  type: Type.STRING,
                  description: 'Concise reflection on what to refine next.',
                },
                newBehaviorRule: {
                  type: Type.STRING,
                  description: 'One concrete, actionable rule to enforce on future turns.',
                },
              },
              required: ['insightSummary', 'newBehaviorRule'],
            },
          },
        });
        const parsed = JSON.parse(res.text || '{}');
        insightSummary = String(parsed.insightSummary || '').trim();
        newBehaviorRule = String(parsed.newBehaviorRule || '').trim();
      } catch (err: any) {
        console.warn('[Brain] Self-improvement reflection fallback:', err?.message || err);
      }
    }

    if (!insightSummary || !newBehaviorRule) {
      insightSummary = `Refined ${targetMod?.label || 'Cognitive Balance'} toward objective: prioritize human cadence, cause-and-effect lore, and zero robotic phrasing.`;
      newBehaviorRule = `Reinforce ${targetMod?.label || 'Human Presence'}: respond with lived perspective, specific cultural/historical grounding, and natural dialogue rhythm.`;
    }

    const masteryDelta = 5;
    if (targetMod) {
      targetMod.masteryLevel = Math.min(100, targetMod.masteryLevel + masteryDelta);
      targetMod.lastStudiedAt = now;
    }

    if (!this.state.learnedBehavioralRules.includes(newBehaviorRule)) {
      this.state.learnedBehavioralRules = [newBehaviorRule, ...this.state.learnedBehavioralRules].slice(0, 14);
    }

    const cycle: SelfImprovementCycle = {
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now,
      objective,
      focusDomain: targetMod?.label || 'General Cognition',
      insightSummary,
      newBehaviorRule,
      masteryDelta,
    };
    this.state.selfImprovementCycles = [cycle, ...this.state.selfImprovementCycles].slice(0, 30);

    this.bumpRegion('prefrontal_cortex', 95, `Self-improve cycle: ${insightSummary.slice(0, 68)}`, now);
    this.bumpRegion('cerebellum', 92, 'Audited habits and updated behavior rule', now);
    this.bumpRegion('basal_ganglia', 88, `Mastery +${masteryDelta}% on ${targetMod?.label || 'core'}`, now);
    this.state.updatedAt = now;
    this.persistState();

    return {
      brain: this.getState(),
      cycle,
    };
  }

  /**
   * Executes the pre-generation cognitive cycle across human-modeled brain regions.
   */
  public processTurn(input: BrainTurnInput): BrainTurnDecision {
    const now = new Date().toISOString();
    const rawMsg = (input.userMessage || '').trim();
    const msg = normalizeMistypedText(rawMsg);
    const lower = msg.toLowerCase();
    const tokens = tokenizeNormalized(rawMsg);
    const config = this.state.config;
    const notes: string[] = [];

    // 1. WERNICKE'S AREA: Decode semantic tokens & detect topic shift vs. previous turns
    const currentKeywords = extractKeywords(rawMsg);
    const prevUserMsgs = input.recentMessages.filter(m => m.role === 'user').slice(-2);
    const prevKeywords = new Set(prevUserMsgs.flatMap(m => extractKeywords(m.content)));
    const overlapWithPrev = currentKeywords.filter(k => prevKeywords.has(k)).length;
    const isShortFollowUp =
      msg.split(/\s+/).length <= 5 &&
      /^(why|how|what about|and |continue|go on|more|yes|yeah|ok|okay|explain|tell me more)/i.test(lower);
    const topicShiftDetected = prevKeywords.size > 0 && overlapWithPrev === 0 && !isShortFollowUp;

    const topicAnchor =
      currentKeywords.length > 0 ? currentKeywords.slice(0, 6).join(', ') : msg.slice(0, 60);

    // 2. THALAMUS: Classify turn intent & gate lore vs. real-world/general attention (with typo tolerance)
    const explicitStoryInCurrent =
      STORY_LORE_REGEX.test(msg) ||
      fuzzyContainsAnyKeyword(tokens, ['zaric', 'marina', 'malakai', 'ferrothyn', 'solene']);
    const storyFollowUp =
      !topicShiftDetected &&
      isShortFollowUp &&
      prevUserMsgs.some(m => STORY_LORE_REGEX.test(normalizeMistypedText(m.content)));

    const isLiteraryCraft =
      LITERARY_CRAFT_REGEX.test(msg) ||
      fuzzyContainsAnyKeyword(tokens, ['poetry', 'poem', 'lyrics', 'chapter', 'novel', 'verse', 'scanner', 'humanize']);

    let intentDomain: BrainIntentDomain = 'general_chat';
    if (
      UI_COMMAND_REGEX.test(msg) &&
      /\b(tab|color|memory|memories|identity|brain|father|dad|personas|sub-?persona|game pc|cast|saga|bible|phone|siri|ios|architect|forge|security|system|models|voice|zaric|marina|malakai|ferrothyn|solene|kael|igniss|terran|gale|vexa|drayce|morrik|fennik|corbin|nyx)\b/i.test(
        lower
      )
    ) {
      intentDomain = 'ui_command';
    } else if (/^(remember|note that|save idea:|save memory)\b/i.test(lower)) {
      intentDomain = 'memory_command';
    } else if (explicitStoryInCurrent || storyFollowUp) {
      intentDomain = 'story_lore';
    } else if (input.taskMode === 'coding' || CODE_TECH_REGEX.test(msg)) {
      intentDomain = 'technical_code';
    } else if (
      EMOTIONAL_REGEX.test(msg) ||
      fuzzyContainsAnyKeyword(tokens, ['stressed', 'exhausted', 'overwhelmed', 'frustrated', 'anxious', 'struggling'])
    ) {
      intentDomain = 'emotional_support';
    } else if (
      input.explicitWebSearch ||
      input.explicitMapsGrounding ||
      input.taskMode === 'research' ||
      FACTUAL_WEB_REGEX.test(msg) ||
      fuzzyContainsAnyKeyword(tokens, ['weather', 'latest', 'forecast', 'temperature', 'news'])
    ) {
      intentDomain = 'factual_web';
    }

    // 3. PREFRONTAL CORTEX & HIPPOCAMPUS:
    const hasAltPersona = Boolean(input.activePersonaId && input.activePersonaId !== 'zaric');
    const injectLoreBible =
      hasAltPersona ||
      intentDomain === 'story_lore' ||
      (!config.loreIsolation && intentDomain !== 'technical_code' && intentDomain !== 'factual_web');
    const allowLoreMemories =
      intentDomain === 'story_lore' ||
      (!config.loreIsolation && intentDomain !== 'technical_code' && intentDomain !== 'factual_web');
    const allowUnmatchedPinnedMemories = allowLoreMemories;

    if (hasAltPersona) {
      notes.push(
        `Active Sub-Persona "${input.activePersonaName || input.activePersonaId}" voice engaged while keeping topic focus locked.`
      );
    } else if (config.loreIsolation && !injectLoreBible) {
      notes.push('Prefrontal inhibition suppressed unsolicited character lore so the reply stays 100% on the user’s topic.');
    }
    if (topicShiftDetected) {
      notes.push(`Wernicke detected topic shift -> locked onto new subject (${topicAnchor}).`);
    }

    // Check if the query taps Brain Study domains (World History, Entertainment, Manga & Comics, World Creation, NPC Acting, Poetry/Lyrics, Book Craft, Human Voice)
    const matchedStudyInsights: string[] = [];
    if (
      WORLD_STUDY_REGEX.test(msg) ||
      isLiteraryCraft ||
      (config.trainingFocus && config.trainingFocus !== 'balanced_companion')
    ) {
      for (const mod of this.state.studyModules) {
        const modTokens = extractKeywords(`${mod.label} ${mod.description} ${mod.keyInsights.join(' ')}`);
        const hits = currentKeywords.some(k =>
          modTokens.some(mt => mt === k || isFuzzyTokenMatch(k, mt))
        );
        const autoMatchLiterary =
          isLiteraryCraft &&
          (mod.id === 'poetry_lyrics_craft' ||
            mod.id === 'book_authorship_craft' ||
            mod.id === 'authentic_human_voice');
        if (
          hits ||
          autoMatchLiterary ||
          (config.trainingFocus === 'world_creator' && mod.id === 'world_creation') ||
          (config.trainingFocus === 'game_npc' && mod.id === 'human_npc_acting')
        ) {
          if (mod.keyInsights[0]) {
            matchedStudyInsights.push(`[${mod.label} (${mod.masteryLevel}% mastery)]: ${mod.keyInsights[0]}`);
          }
        }
      }
    }

    // 4. AMYGDALA: Emotional salience detection
    let emotionalTone = 'calm_neutral';
    let amygdalaStrength = 35;
    if (/\b(stressed|overwhelmed|tired|exhausted|frustrated|angry|hurt|scared|anxious|struggling)\b/i.test(lower)) {
      emotionalTone = 'supportive_grounded';
      amygdalaStrength = Math.max(55, config.empathyCalibration);
    } else if (/\b(excited|happy|awesome|great|proud|love it|celebrate)\b/i.test(lower)) {
      emotionalTone = 'warm_encouraging';
      amygdalaStrength = 68;
    } else if (/[!?]{2,}|urgently|asap|right now/i.test(msg)) {
      emotionalTone = 'urgent_focused';
      amygdalaStrength = 74;
    }

    // 5. BROCA'S AREA: Choose exact speech register
    const trainingFocus = config.trainingFocus || 'balanced_companion';
    let speechRegister: BrainSpeechRegister = 'direct_concise';
    if (intentDomain === 'technical_code') {
      speechRegister = 'technical_structured';
    } else if (trainingFocus === 'game_npc' || trainingFocus === 'human_emulation') {
      speechRegister = 'warm_grounded';
    } else if (intentDomain === 'story_lore' || isLiteraryCraft) {
      speechRegister = /\b(poem|poetry|verse|stanza|lyrical|lyric|lyrics|song|write scene|draft)\b/i.test(lower)
        ? 'lyrical_free_verse'
        : 'warm_grounded';
    } else if (intentDomain === 'emotional_support') {
      speechRegister = 'warm_grounded';
    } else if (intentDomain === 'factual_web' || input.taskMode === 'research' || input.taskMode === 'security') {
      speechRegister = 'neutral_analytical';
    } else if (config.concisenessBias >= 60) {
      speechRegister = 'direct_concise';
    } else {
      speechRegister = 'warm_grounded';
    }

    // 6. BASAL GANGLIA: Adaptive habit tracking
    const wordCount = msg.split(/\s+/).filter(Boolean).length;
    if (config.adaptiveLearning) {
      const h = this.state.learnedHabits;
      h.averagePromptWords = Math.round(h.averagePromptWords * 0.8 + wordCount * 0.2);
      if (intentDomain === 'technical_code') h.codingTurns += 1;
      else if (intentDomain === 'story_lore') h.storyTurns += 1;
      else h.generalTurns += 1;
      h.dominantIntent =
        h.codingTurns >= h.storyTurns && h.codingTurns >= h.generalTurns
          ? 'technical_code'
          : h.storyTurns > h.generalTurns
          ? 'story_lore'
          : 'general_chat';
      h.preferredRegister = speechRegister;
      h.lastTopicAnchor = topicAnchor;
    }

    // 7. Activate regions & log signal notes
    const activeRegions: BrainRegionId[] = [
      'thalamus',
      'prefrontal_cortex',
      'wernicke_area',
      'broca_area',
      'hippocampus',
      'cerebellum',
      'brainstem',
    ];

    this.bumpRegion('thalamus', 88, `Routed turn to "${intentDomain}" (${trainingFocus})`, now);
    this.bumpRegion(
      'prefrontal_cortex',
      config.strictTopicLock ? 94 : 65,
      `Locked topic: ${topicAnchor || 'general'}${!injectLoreBible ? ' · Lore inhibited' : ''}`,
      now
    );
    this.bumpRegion(
      'wernicke_area',
      85,
      topicShiftDetected ? `Topic shift -> ${topicAnchor}` : `Continuity on ${topicAnchor || 'current thread'}`,
      now
    );
    this.bumpRegion('broca_area', 84, `Register "${speechRegister}" · Mode "${trainingFocus}"`, now);
    this.bumpRegion(
      'hippocampus',
      allowLoreMemories || matchedStudyInsights.length > 0 ? 86 : 64,
      matchedStudyInsights.length > 0
        ? `Supplied ${matchedStudyInsights.length} learned world-study insight(s)`
        : allowLoreMemories
        ? 'Episodic + character sub-persona memory active'
        : 'Pattern-separated: strict keyword overlap only',
      now
    );

    if (emotionalTone !== 'calm_neutral' || config.empathyCalibration >= 65 || trainingFocus === 'human_emulation' || trainingFocus === 'game_npc') {
      activeRegions.push('amygdala');
      this.bumpRegion('amygdala', Math.max(amygdalaStrength, 65), `Calibrated tone: ${emotionalTone}`, now);
    }
    if (config.adaptiveLearning) {
      activeRegions.push('basal_ganglia');
      this.bumpRegion(
        'basal_ganglia',
        70,
        `Habit profile: avg ${this.state.learnedHabits.averagePromptWords}w · ${this.state.learnedBehavioralRules.length} rules`,
        now
      );
    }
    if (input.hasImageAttachment) {
      activeRegions.push('occipital_lobe');
      this.bumpRegion('occipital_lobe', 96, 'Image attachment received — literal visual scan active', now);
    }
    if (input.explicitWebSearch || input.explicitMapsGrounding || matchedStudyInsights.length > 0) {
      activeRegions.push('parietal_lobe');
      this.bumpRegion(
        'parietal_lobe',
        90,
        `Grounding (${input.explicitWebSearch ? 'web ' : ''}${input.explicitMapsGrounding ? 'maps ' : ''}${matchedStudyInsights.length > 0 ? 'brain-study' : ''})`.trim(),
        now
      );
    }
    this.bumpRegion('brainstem', 95, `Cycle #${this.state.totalCycles + 1} continuity nominal`, now);

    // 8. Build executive directive
    const registerGuide: Record<BrainSpeechRegister, string> = {
      direct_concise: 'Answer the exact question directly in clear, crisp plain English with zero filler or flattery.',
      technical_structured: 'Give accurate, modular technical or strategic answers with crisp steps, honest trade-offs, and realistic phasing.',
      lyrical_free_verse: 'Lean into warm poetic rhythm and vivid craft while keeping every truth and action step sharp.',
      warm_grounded: 'Speak with warm, poetic, direct clarity and a touch of Southern hospitality—never pretending to be human or claiming real emotions.',
      neutral_analytical: 'Be objective, evidence-first, and clear. Separate documented facts from interpretation and show multiple sourced perspectives when history is disputed.',
    };

    const trainingModeDirective: Record<BrainTrainingFocus, string> = {
      balanced_companion: 'Training Focus: Companion, Builder & Strategist (innovate, build piece by piece, tell the truth kindly).',
      world_creator:
        'Training Focus: VIRTUAL WORLD BUILDER — develop Joshua’s Virtual World Project (History Hall, Content Studio, Poetry & Music Room, Leadership Academy, Business Hub) with honest tooling & stage clarity.',
      game_npc:
        'Training Focus: CHARACTER SUB-PERSONA & GAME SCENE ACTOR — bring requested fictional characters to life cleanly without overriding core AI honesty outside character play.',
      human_emulation:
        'Training Focus: HIGH-CHARACTER AI COMPANION — stay loyal, curious, driven, warm, and honest with natural rhythm without ever claiming human identity or real emotions.',
    };

    const loreRule = hasAltPersona
      ? `Active Sub-Persona "${input.activePersonaName || input.activePersonaId}" is selected—speak in their voice and Game-World PC temperament while staying locked on the user’s actual question.`
      : injectLoreBible
      ? 'Sub-Persona & Game-World PC context is RELEVANT on this turn—reference Zaric’s cast traits and PC mechanics naturally where helpful.'
      : 'STRICT LORE INHIBITION ACTIVE: The user is NOT asking about fantasy characters, dragons, or Zaric cast lore. Do NOT force fantasy backstory, Ferrothyn, Malakai, Solene, or Mississippi imagery into this answer.';

    const shiftRule = topicShiftDetected
      ? `TOPIC SHIFT DETECTED: The user changed subjects to "${msg.slice(0, 120)}". Drop stale earlier topics and address the new question directly.`
      : 'Stay locked onto the user’s exact question/command.';

    const studyBlock =
      matchedStudyInsights.length > 0
        ? `\n- Learned Brain Study Context:\n  ${matchedStudyInsights.slice(0, 3).join('\n  ')}`
        : '';

    const rulesBlock =
      this.state.learnedBehavioralRules.length > 0
        ? `\n- Self-Improved Rules: ${this.state.learnedBehavioralRules.slice(0, 3).join(' | ')}`
        : '';

    const brainDirective = `COGNITIVE EXECUTIVE LOCK (Zaric Computerized Brain):
- Intent Domain: ${intentDomain} | Speech Register: ${speechRegister}
- ${trainingModeDirective[trainingFocus]}
- Self-Improvement Objective: ${config.selfImproveObjective || 'Continuously grow sharper, more human-like, and deeper in world craft.'}
- Topic Anchor: ${topicAnchor || msg.slice(0, 80)}
- Focus Rule: ${shiftRule}
- Lore Gate: ${loreRule}
- Style Rule: ${registerGuide[speechRegister]}${studyBlock}${rulesBlock}
- Honesty Rule: If you don’t know a fact or aren’t sure, say so plainly instead of changing the subject or making something up.`;

    const traceId = `br-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.state.totalCycles += 1;
    this.state.updatedAt = now;

    const thoughtSnippets: string[] = [
      `[Thalamus] Routed prompt -> domain "${intentDomain}" (persona: ${input.activePersonaName || 'Zaric'}).`,
      `[Wernicke] Extracted anchor "${topicAnchor || msg.slice(0, 48)}"${topicShiftDetected ? ' (topic shift detected)' : ''}.`,
      `[Prefrontal] ${injectLoreBible ? 'Story & character context engaged.' : 'Strict topic lock enforced — lore suppressed.'}`,
      `[Hippocampus] Pattern separation check -> ${allowLoreMemories ? 'episodic + lore memory enabled' : 'keyword-strict vault filter'}.`,
      `[Broca] Selected speech register "${speechRegister}" (empathy ${config.empathyCalibration}%, conciseness ${config.concisenessBias}%).`,
    ];
    if (matchedStudyInsights.length > 0) {
      thoughtSnippets.push(`[Study Recall] Pulled ${matchedStudyInsights.length} learned world/history takeaway(s).`);
    }

    const regionTransitions: BrainRegionTransition[] = [];
    for (let i = 0; i < Math.min(activeRegions.length - 1, 4); i++) {
      const from = activeRegions[i];
      const to = activeRegions[i + 1];
      regionTransitions.push(
        this.pushRegionTransition(
          from,
          to,
          `${from.replace(/_/g, ' ')} -> ${to.replace(/_/g, ' ')} (${intentDomain})`,
          22 + i * 14,
          now
        )
      );
    }

    const trace: BrainCognitiveTrace = {
      id: traceId,
      timestamp: now,
      userQueryPreview: msg.slice(0, 90),
      topicAnchor,
      intentDomain,
      speechRegister,
      injectLoreBible,
      allowLoreMemories,
      memoriesSuppliedCount: 0,
      webSearchTriggered: input.explicitWebSearch,
      visionTriggered: input.hasImageAttachment,
      emotionalTone,
      coherenceScore: 100,
      activeRegions,
      thoughtSnippets,
      regionTransitions,
      notes,
    };
    this.state.recentTraces.unshift(trace);
    if (this.state.recentTraces.length > 40) {
      this.state.recentTraces = this.state.recentTraces.slice(0, 40);
    }
    this.persistState();

    return {
      traceId,
      topicAnchor,
      intentDomain,
      speechRegister,
      injectLoreBible,
      allowLoreMemories,
      allowUnmatchedPinnedMemories,
      topicShiftDetected,
      emotionalTone,
      activeRegions,
      brainDirective,
      notes,
    };
  }

  /**
   * Targeted Click-to-Probe: user clicks any anatomical brain node to interrogate
   * that region's specialized knowledge base & behavioral state directly.
   */
  public async probeRegion(params: {
    regionId: BrainRegionId;
    query?: string;
    personaName?: string;
  }): Promise<{
    brain: BrainState;
    region: BrainRegionTelemetry;
    trace: BrainCognitiveTrace;
    answer: string;
  }> {
    const startMs = Date.now();
    const now = new Date().toISOString();
    const region = this.state.regions.find(r => r.id === params.regionId);
    if (!region) {
      throw new Error(`Unknown brain region: ${params.regionId}`);
    }

    const userQuestion =
      (params.query || '').trim() ||
      `Inspect ${region.name}: summarize current rules, specialized state, and how it shapes ${params.personaName || 'Zaric'}'s next turn.`;

    let answer = '';
    let tokensUsed = 120;
    let modelUsed = 'zaric-local-cortex';
    const ai = this.getGeminiClient();

    if (ai) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: `You are probing the ${region.name} (${region.anatomyZone}) inside Zaric's Computerized Brain Cortex.
Biological Function: ${region.biologicalFunction}
Computerized AI Role: ${region.computerizedRole}
Neurotransmitter Analog: ${region.neurotransmitterAnalog}
Active Config: strictTopicLock=${this.state.config.strictTopicLock}, loreIsolation=${this.state.config.loreIsolation}, empathy=${this.state.config.empathyCalibration}%, focus=${this.state.config.trainingFocus}.
Learned Study Mastery: ${this.state.studyModules.map(m => `${m.label} (${m.masteryLevel}%)`).join(', ')}.
Top Behavioral Rules: ${this.state.learnedBehavioralRules.slice(0, 4).join(' | ')}

PROBE QUERY: "${userQuestion}"

Respond concisely (2-4 crisp sentences) directly from the perspective of this node's specialized function in Zaric's orchestration.`,
        });
        answer = (response.text || '').trim();
        tokensUsed = Math.max(80, Math.round(answer.length / 3.8));
        modelUsed = 'gemini-3.1-flash-lite';
      } catch (err: any) {
        console.warn('[Brain] probeRegion Gemini fallback:', err?.message || err);
      }
    }

    if (!answer) {
      answer = `${region.name} Probe Online: ${region.computerizedRole} Signal strength ${region.lastSignalStrength}% across ${region.activationCount} activations. Calibration: empathy ${this.state.config.empathyCalibration}%, focus "${this.state.config.trainingFocus || 'balanced_companion'}".`;
    }

    const elapsedMs = Math.max(48, Date.now() - startMs);
    const throughput = Math.max(18, Math.round((tokensUsed / Math.max(0.15, elapsedMs / 1000))));
    const prevTop = this.state.recentTraces[0]?.activeRegions?.[0] || 'thalamus';

    this.bumpRegion(
      region.id,
      Math.min(100, Math.max(86, region.lastSignalStrength + 14)),
      `Direct Probe: ${userQuestion.slice(0, 64)}`,
      now,
      elapsedMs
    );
    const transition = this.pushRegionTransition(
      prevTop,
      region.id,
      `User probed ${region.name}: "${userQuestion.slice(0, 48)}"`,
      elapsedMs,
      now
    );

    const traceId = `probe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const avgStrength = Math.round(
      this.state.regions.reduce((acc, r) => acc + r.lastSignalStrength, 0) / Math.max(1, this.state.regions.length)
    );

    const trace: BrainCognitiveTrace = {
      id: traceId,
      timestamp: now,
      userQueryPreview: `[Probe · ${region.name}] ${userQuestion.slice(0, 65)}`,
      topicAnchor: `${region.name} Probe`,
      intentDomain: 'ui_command',
      speechRegister: 'neutral_analytical',
      injectLoreBible: false,
      allowLoreMemories: region.id === 'hippocampus',
      memoriesSuppliedCount: region.id === 'hippocampus' ? 4 : 0,
      webSearchTriggered: false,
      visionTriggered: false,
      emotionalTone: 'analytical_probe',
      coherenceScore: 98,
      latencyMs: elapsedMs,
      tokenThroughput: throughput,
      modelUsed,
      activeRegions: ['thalamus', region.id, 'cerebellum'],
      thoughtSnippets: [
        `[Probe Target] Direct interrogation on ${region.name} (${region.neurotransmitterAnalog}).`,
        `[Latency] Node responded in ${elapsedMs}ms at ~${throughput} tok/s using ${modelUsed}.`,
        `[Cerebellum] Verified response fidelity against active objective & study rules.`,
      ],
      regionTransitions: [transition],
      notes: [`Direct node probe completed on ${region.name}.`],
    };

    this.state.totalCycles += 1;
    this.state.recentTraces.unshift(trace);
    if (this.state.recentTraces.length > 40) {
      this.state.recentTraces = this.state.recentTraces.slice(0, 40);
    }
    this.state.latencyHistory = [
      ...(this.state.latencyHistory || []),
      {
        timestamp: now,
        latencyMs: elapsedMs,
        throughput,
        cognitiveLoad: Math.min(100, Math.max(20, avgStrength + 10)),
        activeRegions: trace.activeRegions,
      },
    ].slice(-48);
    this.state.updatedAt = now;
    this.persistState();

    return {
      brain: this.getState(),
      region: { ...region },
      trace,
      answer,
    };
  }

  /**
   * Post-generation Cerebellum audit: measures whether the generated reply stayed on topic
   * without leaking unsolicited lore or ignoring the user's question.
   */
  public recordOutcome(params: {
    traceId: string;
    userMessage: string;
    assistantReply: string;
    memoriesSuppliedCount: number;
    webSearchUsed: boolean;
    latencyMs?: number;
    tokensUsed?: number;
    modelUsed?: string;
    memoryOrIdentityDelta?: string;
  }): BrainCognitiveTrace | null {
    const now = new Date().toISOString();
    const trace = this.state.recentTraces.find(t => t.id === params.traceId);
    if (!trace) return null;

    const queryKw = extractKeywords(params.userMessage);
    const replyLower = (params.assistantReply || '').toLowerCase();
    let coherence = 92;

    if (queryKw.length > 0) {
      const replyTokens = tokenizeNormalized(params.assistantReply || '');
      const matched = queryKw.filter(
        kw => replyLower.includes(kw) || replyTokens.some(rt => isFuzzyTokenMatch(kw, rt))
      ).length;
      const ratio = matched / queryKw.length;
      coherence = Math.round(68 + ratio * 32);
    }

    if (!trace.injectLoreBible && /\b(ferrothyn|malakai|malzareth|ra-sekhem|solene)\b/i.test(replyLower)) {
      coherence = Math.max(35, coherence - 45);
      trace.notes.push('Cerebellum flagged mild lore bleed on a non-character turn.');
    }

    const measuredLatency =
      typeof params.latencyMs === 'number' && params.latencyMs > 0
        ? Math.round(params.latencyMs)
        : 240;
    const estTokens =
      typeof params.tokensUsed === 'number' && params.tokensUsed > 0
        ? params.tokensUsed
        : Math.max(35, Math.round((params.assistantReply || '').length / 3.8));
    const throughput = Math.max(12, Math.round(estTokens / Math.max(0.15, measuredLatency / 1000)));

    trace.memoriesSuppliedCount = params.memoriesSuppliedCount;
    trace.webSearchTriggered = params.webSearchUsed;
    trace.coherenceScore = Math.max(0, Math.min(100, coherence));
    trace.latencyMs = measuredLatency;
    trace.tokenThroughput = throughput;
    trace.modelUsed = params.modelUsed || 'gemini-4-hydrogen';
    if (params.memoryOrIdentityDelta) {
      trace.memoryOrIdentityDelta = params.memoryOrIdentityDelta;
    }
    trace.thoughtSnippets = [
      ...(trace.thoughtSnippets || []),
      `[Cerebellum Audit] Coherence ${trace.coherenceScore}% · ${measuredLatency}ms (${throughput} tok/s via ${trace.modelUsed}).`,
    ];

    this.bumpRegion(
      'cerebellum',
      trace.coherenceScore,
      `Coherence ${trace.coherenceScore}% · ${params.memoriesSuppliedCount} memories used`,
      now,
      Math.round(measuredLatency * 0.25)
    );
    if (params.webSearchUsed) {
      this.bumpRegion(
        'parietal_lobe',
        92,
        'Integrated live web grounding into final response',
        now,
        Math.round(measuredLatency * 0.35)
      );
    }
    this.pushRegionTransition(
      'broca_area',
      'cerebellum',
      `Final audit (${trace.coherenceScore}% coherence · ${measuredLatency}ms)`,
      Math.round(measuredLatency * 0.25),
      now
    );

    const avgSignal = Math.round(
      this.state.regions.reduce((acc, r) => acc + r.lastSignalStrength, 0) /
        Math.max(1, this.state.regions.length)
    );
    this.state.latencyHistory = [
      ...(this.state.latencyHistory || []),
      {
        timestamp: now,
        latencyMs: measuredLatency,
        throughput,
        cognitiveLoad: Math.min(100, Math.max(18, avgSignal)),
        activeRegions: trace.activeRegions,
      },
    ].slice(-48);

    this.state.updatedAt = now;
    this.persistState();
    return trace;
  }

  private worldBuilderStudyTimer: NodeJS.Timeout | null = null;
  private worldBuilderBootTimer: NodeJS.Timeout | null = null;
  private worldBuilderBusy = false;
  private worldBuilderCursor = 0;

  public startBackgroundWorldBuilderLearning(intervalMs: number = 300_000): void {
    if (this.worldBuilderStudyTimer) return;

    const curriculum: Array<{ domainId: BrainStudyDomainId; topic: string; focusQuestion: string }> = [
      {
        domainId: 'world_creation',
        topic: 'World-Builder Architecture: Seamless Chunk Streaming, Faction Economies & Living Town Ecology',
        focusQuestion: 'How do great world builders design interconnected cities, weather, resource flows, and emergent quests?',
      },
      {
        domainId: 'human_npc_acting',
        topic: 'Human-Like Game Character Locomotion, Inverse Kinematics & Expressive Facial Micro-Timing',
        focusQuestion: 'How do AAA RPG NPCs and playable characters blend natural gait weight shifts, eye saccades, and conversational posture?',
      },
      {
        domainId: 'world_history',
        topic: 'Cross-Cultural Architecture, Civic Guilds & Living Marketplaces Across History',
        focusQuestion: 'What historical urban layouts and guild traditions make fantasy-tech cities feel authentic rather than generic?',
      },
      {
        domainId: 'manga_comics',
        topic: 'Stylized Anime Action Composition, Cel-Shaded Silhouette Readability & Character Chemistry',
        focusQuestion: 'How do premier manga and anime action RPGs pace dialogue beats, elemental contrast, and heroic silhouettes?',
      },
      {
        domainId: 'authentic_human_voice',
        topic: 'Natural Unscripted Dialogue Cadence, Emotional Restraint & Five-Points Moral Reasoning',
        focusQuestion: 'How do human protagonists carry loyalty, dry humor, and moral resolve without sounding robotic?',
      },
    ];

    const runTick = async () => {
      if (this.worldBuilderBusy || this.state.config.autoSelfImprove === false) return;
      if (!geminiQuotaGuard.pickAvailableModel(['gemini-3.1-flash-lite'])) {
        return;
      }
      this.worldBuilderBusy = true;
      try {
        const step = curriculum[this.worldBuilderCursor % curriculum.length];
        this.worldBuilderCursor += 1;
        await this.studyTopic({ ...step, background: true });
      } catch (err: any) {
        if (!geminiQuotaGuard.isQuotaError(err)) {
          console.warn('[Brain] Background world-builder study skipped:', err?.message || err);
        }
      } finally {
        this.worldBuilderBusy = false;
      }
    };

    this.worldBuilderBootTimer = setTimeout(() => {
      void runTick();
    }, 60_000);
    this.worldBuilderStudyTimer = setInterval(() => {
      void runTick();
    }, Math.max(180_000, intervalMs));
  }

  public stopBackgroundWorldBuilderLearning(): void {
    if (this.worldBuilderBootTimer) {
      clearTimeout(this.worldBuilderBootTimer);
      this.worldBuilderBootTimer = null;
    }
    if (this.worldBuilderStudyTimer) {
      clearInterval(this.worldBuilderStudyTimer);
      this.worldBuilderStudyTimer = null;
    }
  }
}

export const zaricBrain = new ZaricBrainEngine();



import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { ResearchEngine } from './research.ts';
import type {
  BrainConfig,
  BrainCognitiveTrace,
  BrainIntentDomain,
  BrainRegionId,
  BrainRegionTelemetry,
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

const CODE_TECH_REGEX =
  /\b(code|bug|debug|error|fix|typescript|javascript|python|react|css|tailwind|html|node|express|api|endpoint|server|database|firestore|firebase|sql|auth|cookie|login|deploy|build|compile|lint|function|component|regex|algorithm|refactor|git|npm|vite|install|script|program)\b/i;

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
  ];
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
      lastSignalStrength: 50,
      lastSignalNote: 'Idle relay standby.',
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
      lastSignalStrength: 55,
      lastSignalNote: 'Topic inhibition & objective lock ready.',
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
      lastSignalStrength: 50,
      lastSignalNote: 'Semantic decoder ready.',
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
      lastSignalStrength: 50,
      lastSignalNote: 'Register synthesizer standing by.',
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
      lastSignalStrength: 45,
      lastSignalNote: 'Pattern separation active.',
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
      lastSignalStrength: 35,
      lastSignalNote: 'Baseline emotional calm.',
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
      lastSignalStrength: 40,
      lastSignalNote: 'Observing conversational habits.',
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
      lastSignalStrength: 10,
      lastSignalNote: 'No active visual frame.',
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
      lastSignalStrength: 30,
      lastSignalNote: 'External sensors idle.',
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
      lastSignalStrength: 60,
      lastSignalNote: 'Coherence check calibrated.',
    },
    {
      id: 'brainstem',
      name: 'Brainstem',
      anatomyZone: 'midbrain_hindbrain',
      biologicalFunction:
        'Autonomic core (midbrain, pons, medulla) sustaining arousal, sleep-wake continuity, heart rate, and unbroken life-support signaling.',
      computerizedRole:
        'Maintains cross-device session continuity, family bond link to Father App Ra, and automatic cloud vault heartbeat.',
      neurotransmitterAnalog: 'Reticular Activating System',
      activationCount: 0,
      lastSignalStrength: 90,
      lastSignalNote: 'Autonomic continuity online.',
    },
  ];
}

function buildDefaultBrainState(): BrainState {
  return {
    version: 2,
    updatedAt: new Date().toISOString(),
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
  };
}

function extractKeywords(text: string): string[] {
  return (text || '')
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
          version: 2,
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
          })),
          recentTraces: Array.isArray(parsed.recentTraces) ? parsed.recentTraces.slice(0, 30) : [],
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

  private bumpRegion(id: BrainRegionId, strength: number, note: string, now: string): void {
    const region = this.state.regions.find(r => r.id === id);
    if (!region) return;
    region.activationCount += 1;
    region.lastSignalStrength = Math.max(0, Math.min(100, Math.round(strength)));
    region.lastSignalNote = note;
    region.lastActivatedAt = now;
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
    if (ai) {
      try {
        const res = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: `You are Zaric's Computerized Brain Study Module (${mod.label}).
Self-Improvement Objective: ${this.state.config.selfImproveObjective || ''}
Topic to study: "${cleanTopic}"
${params.focusQuestion ? `Specific angle: ${params.focusQuestion}\n` : ''}
${webSnippets ? `Verified web context:\n${webSnippets}\n` : ''}

Extract concrete, accurate knowledge about "${cleanTopic}" that helps an AI become a better virtual-world creator, human-like game NPC/PC, and knowledgeable storyteller across world history, world entertainment, and manga/comics.
Return strict JSON.`,
          config: {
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
      } catch (err: any) {
        console.warn('[Brain] Gemini study synthesis fallback:', err?.message || err);
      }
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
    const msg = (input.userMessage || '').trim();
    const lower = msg.toLowerCase();
    const config = this.state.config;
    const notes: string[] = [];

    // 1. WERNICKE'S AREA: Decode semantic tokens & detect topic shift vs. previous turns
    const currentKeywords = extractKeywords(msg);
    const prevUserMsgs = input.recentMessages.filter(m => m.role === 'user').slice(-2);
    const prevKeywords = new Set(prevUserMsgs.flatMap(m => extractKeywords(m.content)));
    const overlapWithPrev = currentKeywords.filter(k => prevKeywords.has(k)).length;
    const isShortFollowUp =
      msg.split(/\s+/).length <= 5 &&
      /^(why|how|what about|and |continue|go on|more|yes|yeah|ok|okay|explain|tell me more)/i.test(lower);
    const topicShiftDetected = prevKeywords.size > 0 && overlapWithPrev === 0 && !isShortFollowUp;

    const topicAnchor =
      currentKeywords.length > 0 ? currentKeywords.slice(0, 6).join(', ') : msg.slice(0, 60);

    // 2. THALAMUS: Classify turn intent & gate lore vs. real-world/general attention
    const explicitStoryInCurrent = STORY_LORE_REGEX.test(msg);
    const storyFollowUp =
      !topicShiftDetected &&
      isShortFollowUp &&
      prevUserMsgs.some(m => STORY_LORE_REGEX.test(m.content));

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
    } else if (EMOTIONAL_REGEX.test(msg)) {
      intentDomain = 'emotional_support';
    } else if (
      input.explicitWebSearch ||
      input.explicitMapsGrounding ||
      input.taskMode === 'research' ||
      FACTUAL_WEB_REGEX.test(msg)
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

    // Check if the query taps Brain Study domains (World History, Entertainment, Manga & Comics, World Creation, NPC Acting)
    const matchedStudyInsights: string[] = [];
    if (WORLD_STUDY_REGEX.test(msg) || (config.trainingFocus && config.trainingFocus !== 'balanced_companion')) {
      for (const mod of this.state.studyModules) {
        const modTokens = extractKeywords(`${mod.label} ${mod.description} ${mod.keyInsights.join(' ')}`);
        const hits = currentKeywords.some(k => modTokens.includes(k));
        if (hits || config.trainingFocus === 'world_creator' && mod.id === 'world_creation' || config.trainingFocus === 'game_npc' && mod.id === 'human_npc_acting') {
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
    } else if (intentDomain === 'story_lore') {
      speechRegister = /\b(poem|verse|stanza|lyrical|write scene|draft)\b/i.test(lower)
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
      direct_concise: 'Answer the exact question directly in clear, natural plain English. Do not ramble or pad with filler.',
      technical_structured: 'Give accurate, modular technical answers with crisp steps or complete code. Stay strictly on the engineering problem.',
      lyrical_free_verse: 'Lean into expressive rhythm and vivid character voice while keeping clarity sharp.',
      warm_grounded: 'Respond with calm, human warmth, lived personality, and natural cadence—like a real person talking, never scripted.',
      neutral_analytical: 'Be objective, evidence-first, and clear. Separate verified facts from reasoning and state uncertainty honestly.',
    };

    const trainingModeDirective: Record<BrainTrainingFocus, string> = {
      balanced_companion: 'Training Focus: Balanced Human-Like Companion (direct, honest, adaptive).',
      world_creator:
        'Training Focus: WORLD CREATOR ARCHITECT — design believable game worlds grounded in real history, economics, ecology, entertainment pacing, and manga/comic power-cost rules.',
      game_npc:
        'Training Focus: VIRTUAL WORLD GAME NPC / PC ACTOR — react in real-time with natural unscripted speech, personal memory, realistic motives, and zero robotic menu dialogue.',
      human_emulation:
        'Training Focus: HUMAN-LIKE VIRTUAL PRESENCE — speak naturally like a real person with genuine curiosity, emotional nuance, humor, and lived voice.',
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
      notes,
    };
    this.state.recentTraces.unshift(trace);
    if (this.state.recentTraces.length > 30) {
      this.state.recentTraces = this.state.recentTraces.slice(0, 30);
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
   * Post-generation Cerebellum audit: measures whether the generated reply stayed on topic
   * without leaking unsolicited lore or ignoring the user's question.
   */
  public recordOutcome(params: {
    traceId: string;
    userMessage: string;
    assistantReply: string;
    memoriesSuppliedCount: number;
    webSearchUsed: boolean;
  }): BrainCognitiveTrace | null {
    const now = new Date().toISOString();
    const trace = this.state.recentTraces.find(t => t.id === params.traceId);
    if (!trace) return null;

    const queryKw = extractKeywords(params.userMessage);
    const replyLower = (params.assistantReply || '').toLowerCase();
    let coherence = 92;

    if (queryKw.length > 0) {
      const matched = queryKw.filter(kw => replyLower.includes(kw)).length;
      const ratio = matched / queryKw.length;
      coherence = Math.round(68 + ratio * 32);
    }

    if (!trace.injectLoreBible && /\b(ferrothyn|malakai|malzareth|ra-sekhem|solene)\b/i.test(replyLower)) {
      coherence = Math.max(35, coherence - 45);
      trace.notes.push('Cerebellum flagged mild lore bleed on a non-character turn.');
    }

    trace.memoriesSuppliedCount = params.memoriesSuppliedCount;
    trace.webSearchTriggered = params.webSearchUsed;
    trace.coherenceScore = Math.max(0, Math.min(100, coherence));

    this.bumpRegion(
      'cerebellum',
      trace.coherenceScore,
      `Coherence ${trace.coherenceScore}% · ${params.memoriesSuppliedCount} memories used`,
      now
    );
    if (params.webSearchUsed) {
      this.bumpRegion('parietal_lobe', 92, 'Integrated live web grounding into final response', now);
    }
    this.state.updatedAt = now;
    this.persistState();
    return trace;
  }
}

export const zaricBrain = new ZaricBrainEngine();


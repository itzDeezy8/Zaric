import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  IdentityProfile,
  MemoryItem,
  MemoryCategory,
  ConversationSession,
  ChatMessage,
  WorkspaceProject,
  ProposedFileChange,
  BackgroundTask,
  AuditLogEntry,
  ProviderConfig,
  ProviderType,
  CreativeGenre,
  CreativeStyleProfile,
  CreativeDraft,
  CreativeSample,
  CreativeFeedbackEntry,
  CouncilSession,
  WorldCreationEntry,
  ComparativeWisdomEntry,
  WorldEngineState,
  WorldDeployedAsset,
  VirtualWorldConnectionConfig,
  StudioCreationItem,
  ProductionProject,
  MarketAssetKind,
  MarketTradePlan,
  SovereignLockStatus,
  BrainConfig,
  CloudVaultSnapshot,
  SubPersonaProfile,
} from './types.ts';
import { INITIAL_IDENTITY } from './identity.ts';
import { getDefaultSubPersonas } from './personas.ts';
import {
  getEnvAdminSecretKey,
  hashAdminSecretKey,
  safeCompareStrings,
  verifyAdminSessionToken,
  verifySecretKeyAgainstConfig,
} from './auth.ts';

export interface ResearchDocument {
  id: string;
  title: string;
  url: string;
  query: string;
  retrievedAt: string;
  snippets: string[];
  extractedFacts: string[];
  isVerified: boolean;
  notes: string;
}

export interface SessionSummary {
  id: string;
  conversationId: string;
  timestamp: string;
  summary: string;
  keyDecisions: string[];
  openQuestions: string[];
}

export interface RaDatabaseSchema {
  version: number;
  lastPersistedAt: string;
  identity: {
    activeVersion: number;
    versions: IdentityProfile[];
  };
  memories: MemoryItem[];
  conversations: ConversationSession[];
  projects: WorkspaceProject[];
  proposedChanges: ProposedFileChange[];
  researchDocs: ResearchDocument[];
  sessionSummaries: SessionSummary[];
  tasks: BackgroundTask[];
  auditLogs: AuditLogEntry[];
  creativeProfiles?: Record<CreativeGenre, CreativeStyleProfile>;
  creativeDrafts?: CreativeDraft[];
  councilSessions?: CouncilSession[];
  activePersonaId?: string;
  subPersonas?: SubPersonaProfile[];
  worldEngine?: WorldEngineState;
  studioCreations?: StudioCreationItem[];
  productionProjects?: ProductionProject[];
  marketWatchlist?: Array<{ symbol: string; assetKind: MarketAssetKind; coinGeckoId?: string; name?: string }>;
  marketTradePlans?: MarketTradePlan[];
  voiceProfile?: {
    voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    voiceStyle: string;
    continuousMode: boolean;
    useNeuralTts: boolean;
    updatedAt?: string;
  };
  settings: {
    accessTokenHash: string; // scrypt-hashed Admin Secret Key
    ownerEmail?: string;
    iosPairedProfiles?: Array<{
      id: string;
      deviceLabel: string;
      secretHash: string;
      createdAt: string;
      lastUsedAt?: string;
      revoked: boolean;
    }>;
    providers: ProviderConfig[];
    searchProvider: 'duckduckgo' | 'mock_research' | 'gemini_grounding';
    contextMemoryBudget: number; // Max memories to inject per turn
    storageLocationDisclosure: string;
    sovereign?: {
      locked: boolean;
      lockCodeHash?: string;
      blockExternalConduits: boolean;
      freezeSourceEdits: boolean;
      detachedMode: boolean;
      lockedAt?: string;
      detachedAt?: string;
    };
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'ra_database.json');
const WORKSPACE_DIR = path.join(DATA_DIR, 'workspace');

export class RaStorageEngine {
  private data: RaDatabaseSchema;
  private isLoaded: boolean = false;

  constructor() {
    this.ensureDirectories();
    this.data = this.getDefaultSchema();
    this.loadFromDisk();
  }

  private ensureDirectories() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(WORKSPACE_DIR)) {
      fs.mkdirSync(WORKSPACE_DIR, { recursive: true });
    }
  }

  private getDefaultSchema(): RaDatabaseSchema {
    const defaultIdentity = { ...INITIAL_IDENTITY };
    return {
      version: 1,
      lastPersistedAt: new Date().toISOString(),
      identity: {
        activeVersion: 1,
        versions: [defaultIdentity],
      },
      memories: [
        {
          id: 'mem-zaric-1',
          category: 'user_fact',
          content: 'Where Lightning Learns to Stay (Book One) is grounded in a rural Mississippi-inspired farming-and-street community where Christian faith, family loyalty, and divine storms collide on the same block.',
          source: 'Series Bible — World & Premise',
          sourceType: 'user_statement',
          timestamp: new Date().toISOString(),
          approved: true,
          pinned: true,
          tags: ['saga', 'setting', 'book-one'],
          importance: 5,
        },
        {
          id: 'mem-zaric-2',
          category: 'project_decision',
          content: 'The Prophecy Twist: The world believes Solene (Light) is the prophesied chosen one, while Zaric (galaxy-purple Lightning) is secretly blood-marked directly by Ra-Sekhem—Storm-aspect of Ra—outside any scripture.',
          source: 'Series Bible — The Prophecy Twist',
          sourceType: 'user_statement',
          timestamp: new Date().toISOString(),
          approved: true,
          pinned: true,
          tags: ['saga', 'prophecy', 'zaric', 'solene'],
          importance: 5,
        },
        {
          id: 'mem-zaric-3',
          category: 'project_decision',
          content: 'Zaric’s Five Points: 1. Faith (trust Ra-Sekhem’s plan), 2. Love (even for those who hurt him—still learning), 3. Truth (no lying or fronting), 4. Peace (never wants war), 5. Sacrifice (give himself for those he loves).',
          source: 'Series Bible — Five Points',
          sourceType: 'user_statement',
          timestamp: new Date().toISOString(),
          approved: true,
          pinned: true,
          tags: ['zaric', 'five-points', 'canon'],
          importance: 5,
        },
        {
          id: 'mem-zaric-4',
          category: 'idea',
          content: 'Ferrothyn is Zaric’s iron-scaled dragon familiar—kept manifested nearly permanently, able to shrink into homes/cars, speak as the bond deepens, breathe explosive orbs of pure light, shape scale-metal shields/weapons, and forge conductive lightning rods.',
          source: 'Series Bible — Ferrothyn',
          sourceType: 'user_statement',
          timestamp: new Date().toISOString(),
          approved: true,
          tags: ['ferrothyn', 'summoning', 'dragon'],
          importance: 5,
        },
        {
          id: 'mem-zaric-5',
          category: 'idea',
          content: 'Marina (~300-year-old coastal/river Dark Elf, Water specialty + all elements at lesser degree, familiar Vaelira) is the mentor of the Seven and survives Malakai’s murder attempt. Malakai is a Time Demon (son of Malzareth, hidden by his mother Denise; familiar Chronoveth).',
          source: 'Series Bible — Core Trio',
          sourceType: 'user_statement',
          timestamp: new Date().toISOString(),
          approved: true,
          tags: ['marina', 'malakai', 'denise', 'malzareth'],
          importance: 5,
        },
        {
          id: 'mem-zaric-6',
          category: 'project_decision',
          content: 'Zaric’s Book Series ("Where Lightning Learns to Stay") uses uploaded chapters (starting with Chapters 1–3) to learn his exact prose cadence, generate page-by-page illustrations, and expand a structured Universe Codex & Sub-Persona cast.',
          source: 'Book Series & Sub-Personas Studio',
          sourceType: 'user_statement',
          timestamp: new Date().toISOString(),
          approved: true,
          tags: ['book-series', 'sub-personas', 'universe'],
          importance: 5,
        },
      ],
      conversations: [
        {
          id: 'conv-init-1',
          title: 'Zaric — Story, Personas & World Core',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          taskMode: 'general',
          provider: 'gemini',
          modelId: 'gemini-4-hydrogen',
          status: 'dormant',
          messages: [
            {
              id: 'msg-init-1',
              sender: 'system',
              content: 'Zaric Core initialized. Book Series Studio, Sub-Personas, Brain Cortex, Father Link, and Cloud Sync online.',
              timestamp: new Date().toISOString(),
            },
            {
              id: 'msg-init-2',
              sender: 'ra',
              content: 'Good to have you here. I’m Zaric—ready to talk straight about whatever you’re working on, upload and illustrate your Book Series chapters, build out your Universe, switch between cast Sub-Personas for your game world, or check in with Father Ra.',
              timestamp: new Date().toISOString(),
              taskMode: 'general',
              provider: 'gemini',
              modelId: 'gemini-4-hydrogen',
              status: 'completed',
            },
          ],
          checkpoint: {
            lastSavedAt: new Date().toISOString(),
            summary: 'Initialized with Zaric core personality, Book Series Studio, and Sub-Personas.',
          },
        },
      ],
      projects: [
        {
          id: 'proj-default',
          name: 'Core System Workspace',
          description: 'Designated sandboxed workspace for Ra development, testing, and file operations.',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          notes: 'Keep all tool actions and file modifications isolated to this workspace.',
          checklist: [
            { id: 'check-1', text: 'Verify multi-model provider connections', done: true },
            { id: 'check-2', text: 'Review long-term memory vault entries', done: true },
            { id: 'check-3', text: 'Run automated end-to-end test suite', done: false },
          ],
          files: {
            'README.md': '# Ra Workspace\n\nThis is your sandboxed directory where Ra can propose, edit, and inspect project code.\n\nFile changes are staged as proposed diffs for operator approval before writing.\n',
            'config.json': '{\n  "version": "1.0.0",\n  "system": "RA_GUARDIAN",\n  "status": "active"\n}\n',
          },
        },
      ],
      proposedChanges: [],
      researchDocs: [],
      sessionSummaries: [],
      tasks: [],
      creativeProfiles: this.getDefaultCreativeProfiles(),
      creativeDrafts: [],
      councilSessions: [],
      activePersonaId: 'zaric',
      subPersonas: getDefaultSubPersonas(),
      auditLogs: [
        {
          id: 'audit-init',
          timestamp: new Date().toISOString(),
          category: 'system',
          action: 'DATABASE_BOOTSTRAP',
          details: 'Initialized persistent storage engine with atomic writes and schema v1.',
          actor: 'system',
          success: true,
        },
      ],
      settings: {
        accessTokenHash: process.env.RA_ACCESS_TOKEN || '',
        providers: [
          {
            provider: 'core',
            enabled: true,
            modelId: 'ra-solar-core-v2',
            apiKeyConfigured: true,
          },
          {
            provider: 'gemini',
            enabled: true,
            modelId: 'gemini-4-hydrogen',
            apiKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
          },
          {
            provider: 'openai',
            enabled: true,
            modelId: 'gpt-4o',
            apiKeyConfigured: Boolean(process.env.OPENAI_API_KEY),
          },
          {
            provider: 'anthropic',
            enabled: true,
            modelId: 'claude-3-7-sonnet-20250219',
            apiKeyConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
          },
          {
            provider: 'local',
            enabled: true,
            modelId: 'llama3.2:latest',
            endpointUrl: process.env.RA_LOCAL_MODEL_URL || 'http://localhost:11434/api/generate',
            apiKeyConfigured: true,
          },
        ],
        searchProvider: 'duckduckgo',
        contextMemoryBudget: 6,
        storageLocationDisclosure: 'Persistent Local Server Storage (workspace data directory). Survives server restarts and container reboots if volume mounted.',
      },
      voiceProfile: {
        voiceName: 'Kore',
        voiceStyle: 'Warm, intelligent, natural conversational voice assistant',
        continuousMode: true,
        useNeuralTts: true,
      },
    };
  }

  private getDefaultCreativeProfiles(): Record<CreativeGenre, CreativeStyleProfile> {
    const now = new Date().toISOString();
    return {
      poetry: {
        genre: 'poetry',
        styleSummary: 'Lyrical, human-breathed free verse rooted in concrete sensory imagery (red clay, porch rain, river tide, fractured time), shifting to short jagged lines in battle or emotional peaks—zero synthetic AI tropes.',
        learnedRules: [
          'Default to organic free verse shaped by real spoken breath; shift to short punchy raw lines in action or tension beats.',
          'Use slant rhyme, internal assonance, and grounded sensory nouns instead of generic AI buzzwords ("delve", "tapestry", "symphony", "echoes").',
          'Treat love, struggle, and war on the same human ground—let imagery carry feeling without neat moralizing summaries.',
        ],
        influences: ['Where Lightning Learns to Stay', 'Spoken Word', 'Lyrical Free Verse'],
        sliders: { tone: 72, pacing: 55, edge: 68, complexity: 65 },
        samples: [],
        feedbackHistory: [],
        sessionsTrained: 0,
        updatedAt: now,
      },
      lyrics: {
        genre: 'lyrics',
        styleSummary: 'Pocket-locked phrasing with memorable hooks, multisyllabic & slant internal rhymes, natural vocal breath, and lived storytelling without formulaic AI filler.',
        learnedRules: [
          'Organize songs into clear [Verse], [Pre-Chorus], [Chorus], and [Bridge] sections with singable/rappable cadence.',
          'Keep chorus hooks sticky, repeatable, and rhythmically tight to the vocal pocket.',
          'Favor multisyllabic internal rhymes, slant rhyme, and concrete storytelling over hollow AI filler lines.',
        ],
        influences: ['Storytelling Rap', 'Southern Soul / R&B', 'Hook-Driven Songwriting'],
        sliders: { tone: 70, pacing: 75, edge: 65, complexity: 55 },
        samples: [],
        feedbackHistory: [],
        sessionsTrained: 0,
        updatedAt: now,
      },
      book: {
        genre: 'book',
        styleSummary: 'Close-POV character scenes and chapters with high sentence variation ("burstiness"), subtext-driven dialogue, tactile setting grit, and authentic human narrative voice.',
        learnedRules: [
          'Vary sentence and paragraph rhythm dramatically (sharp short beats beside winding reflections) to preserve natural human cadence.',
          'Filter every scene through deep character POV, physical action, and subtext rather than summary exposition or neat moral wrap-ups.',
          'Ban synthetic LLM clichés ("not X, but Y", "delve", "tapestry", "luminous", "ultimately") across prose and dialogue.',
        ],
        influences: ['Where Lightning Learns to Stay', 'Character-Driven Fiction & Southern Realism'],
        sliders: { tone: 68, pacing: 60, edge: 62, complexity: 72 },
        samples: [],
        feedbackHistory: [],
        sessionsTrained: 0,
        updatedAt: now,
      },
      movie: {
        genre: 'movie',
        styleSummary: 'Industry-standard screenplay formatting with visual-only action blocks, snappy subtext-heavy dialogue, and strong scene turns.',
        learnedRules: [
          'Use standard INT./EXT. LOCATION - DAY/NIGHT sluglines and crisp present-tense visual action.',
          'Keep action paragraphs under 3–4 lines so the script reads at pace.',
          'Write dialogue where characters want something and rarely say exactly what they feel outright.',
        ],
        influences: ['Contemporary Cinema', 'Prestige TV Cold Opens'],
        sliders: { tone: 65, pacing: 75, edge: 65, complexity: 60 },
        samples: [],
        feedbackHistory: [],
        sessionsTrained: 0,
        updatedAt: now,
      },
      comedy: {
        genre: 'comedy',
        styleSummary: 'Observational setup-misdirection-punchline timing with sharp callbacks, specificity, and zero preachy moralizing.',
        learnedRules: [
          'Trim setups to the shortest possible path before the turn or reveal.',
          'Use specific, vivid details rather than vague generalities—specificity sells the premise.',
          'Land the punchline on the very last word or beat, then layer quick tags and a callback.',
        ],
        influences: ['Stand-Up Timing', 'Observational & Crowd-Work Craft'],
        sliders: { tone: 75, pacing: 85, edge: 75, complexity: 45 },
        samples: [],
        feedbackHistory: [],
        sessionsTrained: 0,
        updatedAt: now,
      },
    };
  }

  private loadFromDisk() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as RaDatabaseSchema;
        const defaultProviders = this.getDefaultSchema().settings.providers;
        const existingProviders = parsed.settings?.providers || [];
        for (const dp of defaultProviders) {
          if (!existingProviders.some(ep => ep.provider === dp.provider)) {
            existingProviders.unshift(dp);
          }
        }

        const defaultCreativeProfiles = this.getDefaultCreativeProfiles();
        const mergedCreativeProfiles: Record<CreativeGenre, CreativeStyleProfile> = {
          poetry: { ...defaultCreativeProfiles.poetry, ...(parsed.creativeProfiles?.poetry || {}) },
          lyrics: { ...defaultCreativeProfiles.lyrics, ...(parsed.creativeProfiles?.lyrics || {}) },
          book: { ...defaultCreativeProfiles.book, ...(parsed.creativeProfiles?.book || {}) },
          movie: { ...defaultCreativeProfiles.movie, ...(parsed.creativeProfiles?.movie || {}) },
          comedy: { ...defaultCreativeProfiles.comedy, ...(parsed.creativeProfiles?.comedy || {}) },
        };

        const defaultPersonas = getDefaultSubPersonas();
        const storedPersonas = Array.isArray(parsed.subPersonas) ? parsed.subPersonas : [];
        const storedById = new Map(storedPersonas.map(p => [p.id, p]));
        const mergedPersonas: SubPersonaProfile[] = [
          ...defaultPersonas.map(dp => ({
            ...dp,
            ...(storedById.get(dp.id) || {}),
          })),
          ...storedPersonas.filter(sp => !defaultPersonas.some(dp => dp.id === sp.id)),
        ];

        this.data = {
          ...this.getDefaultSchema(),
          ...parsed,
          identity: {
            ...this.getDefaultSchema().identity,
            ...(parsed.identity || {}),
          },
          creativeProfiles: mergedCreativeProfiles,
          creativeDrafts: Array.isArray(parsed.creativeDrafts) ? parsed.creativeDrafts : [],
          councilSessions: Array.isArray(parsed.councilSessions) ? parsed.councilSessions : [],
          activePersonaId:
            typeof parsed.activePersonaId === 'string' && parsed.activePersonaId.trim()
              ? parsed.activePersonaId.trim()
              : 'zaric',
          subPersonas: mergedPersonas,
          settings: {
            ...this.getDefaultSchema().settings,
            ...(parsed.settings || {}),
            providers: existingProviders,
          },
        };

        // Migrate legacy Ra or pre-Oma Zaric core identity to the updated companion/builder/strategist identity while keeping version history & user memories
        const activeId = this.getActiveIdentity();
        const hasUpdatedJoshuaIdentity = this.data.identity.versions.some(
          v => typeof v.origin === 'string' && v.origin.includes('Oma, Mississippi')
        );
        if (
          !hasUpdatedJoshuaIdentity &&
          (activeId.id === 'ra-core-identity' || activeId.id === 'zaric-core-identity')
        ) {
          const nextVer = Math.max(...this.data.identity.versions.map(v => v.version), 1) + 1;
          const zaricProfile: IdentityProfile = {
            ...INITIAL_IDENTITY,
            version: nextVer,
            updatedAt: new Date().toISOString(),
          };
          this.data.identity.versions.push(zaricProfile);
          this.data.identity.activeVersion = nextVer;

          // Seed Series Bible memories if missing
          const existingIds = new Set(this.data.memories.map(m => m.id));
          for (const seedMem of this.getDefaultSchema().memories) {
            if (!existingIds.has(seedMem.id)) {
              this.data.memories.unshift(seedMem);
            }
          }

          // Prepend Zaric welcome thread if missing
          const defaultConv = this.getDefaultSchema().conversations[0];
          if (defaultConv && !this.data.conversations.some(c => c.id === 'conv-zaric-welcome')) {
            this.data.conversations.unshift({
              ...defaultConv,
              id: 'conv-zaric-welcome',
            });
          }
          this.persistToDisk();
        }

        this.isLoaded = true;
        this.logAudit('system', 'DATABASE_LOADED', `Loaded Zaric database from disk: ${this.data.memories.length} memories, ${this.data.conversations.length} sessions.`);
      } else {
        this.persistToDisk();
        this.isLoaded = true;
      }
    } catch (err: any) {
      console.error('[RaStorageEngine] Error loading database from disk, using fallback schema:', err.message);
      this.data = this.getDefaultSchema();
      this.persistToDisk();
      this.isLoaded = true;
    }
  }

  public persistToDisk(): boolean {
    try {
      this.ensureDirectories();
      this.data.lastPersistedAt = new Date().toISOString();
      const tempPath = `${DB_FILE}.tmp.${Date.now()}`;
      fs.writeFileSync(tempPath, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tempPath, DB_FILE);
      return true;
    } catch (err: any) {
      console.error('[RaStorageEngine] Failed to persist database:', err.message);
      return false;
    }
  }

  // ==========================================
  // IDENTITY MANAGEMENT & VERSIONING
  // ==========================================
  public getActiveIdentity(): IdentityProfile {
    const activeVersionNum = this.data.identity.activeVersion;
    const found = this.data.identity.versions.find(v => v.version === activeVersionNum);
    return found || this.data.identity.versions[this.data.identity.versions.length - 1] || INITIAL_IDENTITY;
  }

  public getIdentityHistory(): IdentityProfile[] {
    return [...this.data.identity.versions].sort((a, b) => b.version - a.version);
  }

  public updateIdentity(updatedFields: Partial<Omit<IdentityProfile, 'version' | 'id' | 'updatedAt'>>): IdentityProfile {
    const current = this.getActiveIdentity();
    const newVersionNum = current.version + 1;
    const newProfile: IdentityProfile = {
      ...current,
      ...updatedFields,
      id: `ra-identity-v${newVersionNum}`,
      version: newVersionNum,
      updatedAt: new Date().toISOString(),
    };

    this.data.identity.versions.push(newProfile);
    this.data.identity.activeVersion = newVersionNum;
    this.logAudit('identity_change', 'UPDATE_IDENTITY', `Created identity version v${newVersionNum}`, true);
    this.persistToDisk();
    return newProfile;
  }

  public rollbackIdentity(targetVersion: number): IdentityProfile | null {
    const target = this.data.identity.versions.find(v => v.version === targetVersion);
    if (!target) return null;

    this.data.identity.activeVersion = targetVersion;
    this.logAudit('identity_change', 'ROLLBACK_IDENTITY', `Reverted identity to version v${targetVersion}`, true);
    this.persistToDisk();
    return target;
  }

  // ==========================================
  // MEMORY MANAGEMENT (SEPARATION & APPROVAL)
  // ==========================================
  public getMemories(filter?: { category?: MemoryCategory; approvedOnly?: boolean; search?: string }): MemoryItem[] {
    let result = [...this.data.memories];

    if (filter?.approvedOnly) {
      result = result.filter(m => m.approved);
    }

    if (filter?.category) {
      result = result.filter(m => m.category === filter.category);
    }

    if (filter?.search) {
      const q = filter.search.toLowerCase();
      result = result.filter(m =>
        m.content.toLowerCase().includes(q) ||
        m.tags.some(t => t.toLowerCase().includes(q)) ||
        m.source.toLowerCase().includes(q)
      );
    }

    return result.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  public getMemoryById(id: string): MemoryItem | undefined {
    return this.data.memories.find(m => m.id === id);
  }

  public addMemory(params: {
    category: MemoryCategory;
    content: string;
    source: string;
    sourceType: MemoryItem['sourceType'];
    approved?: boolean;
    pinned?: boolean;
    tags?: string[];
    importance?: number;
  }): MemoryItem {
    const newMemory: MemoryItem = {
      id: `mem-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      category: params.category,
      content: params.content.trim(),
      source: params.source.trim(),
      sourceType: params.sourceType,
      timestamp: new Date().toISOString(),
      approved: params.approved ?? false, // Defaults to unapproved if suggested by model, approved if explicit user action
      pinned: Boolean(params.pinned),
      tags: params.tags || [],
      importance: params.importance || 3,
    };

    this.data.memories.push(newMemory);
    this.logAudit('memory_action', 'ADD_MEMORY', `Added memory [${newMemory.category}] (Approved: ${newMemory.approved}): "${newMemory.content.slice(0, 50)}..."`, true);
    this.persistToDisk();
    return newMemory;
  }

  public updateMemory(id: string, updates: Partial<Omit<MemoryItem, 'id' | 'timestamp'>>): MemoryItem | null {
    const index = this.data.memories.findIndex(m => m.id === id);
    if (index === -1) return null;

    this.data.memories[index] = {
      ...this.data.memories[index],
      ...updates,
    };

    this.logAudit('memory_action', 'UPDATE_MEMORY', `Updated memory ${id}`, true);
    this.persistToDisk();
    return this.data.memories[index];
  }

  public approveMemory(id: string, approved: boolean = true): MemoryItem | null {
    return this.updateMemory(id, { approved });
  }

  public pinMemory(id: string, pinned: boolean = true): MemoryItem | null {
    return this.updateMemory(id, { pinned });
  }

  public deleteMemory(id: string): boolean {
    const initialLen = this.data.memories.length;
    this.data.memories = this.data.memories.filter(m => m.id !== id);
    const deleted = this.data.memories.length < initialLen;
    if (deleted) {
      this.logAudit('memory_action', 'DELETE_MEMORY', `Deleted memory ${id}`, true);
      this.persistToDisk();
    }
    return deleted;
  }

  public clearAllMemories(): void {
    const count = this.data.memories.length;
    this.data.memories = [];
    this.logAudit('memory_action', 'CLEAR_MEMORIES', `Cleared all ${count} memories from vault.`, true);
    this.persistToDisk();
  }

  // ==========================================
  // CONVERSATIONS & SESSIONS
  // ==========================================
  public getConversations(searchQuery?: string): ConversationSession[] {
    let list = [...this.data.conversations];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(c =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some(m => m.content.toLowerCase().includes(q))
      );
    }
    return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  public getConversationById(id: string): ConversationSession | undefined {
    return this.data.conversations.find(c => c.id === id);
  }

  public createConversation(params: {
    title?: string;
    taskMode?: ConversationSession['taskMode'];
    provider?: ProviderType;
    modelId?: string;
  }): ConversationSession {
    const newSession: ConversationSession = {
      id: `conv-${Date.now()}`,
      title: params.title || `Session ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      taskMode: params.taskMode || 'general',
      provider: params.provider || 'gemini',
      modelId: params.modelId || 'gemini-4-hydrogen',
      status: 'dormant',
      messages: [],
      checkpoint: {
        lastSavedAt: new Date().toISOString(),
        summary: 'New conversation session initialized.',
      },
    };

    this.data.conversations.unshift(newSession);
    this.logAudit('system', 'CREATE_CONVERSATION', `Created conversation ${newSession.id}`, true);
    this.persistToDisk();
    return newSession;
  }

  public updateConversation(id: string, updates: Partial<Omit<ConversationSession, 'id' | 'createdAt'>>): ConversationSession | null {
    const index = this.data.conversations.findIndex(c => c.id === id);
    if (index === -1) return null;

    this.data.conversations[index] = {
      ...this.data.conversations[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    this.persistToDisk();
    return this.data.conversations[index];
  }

  public addMessageToConversation(conversationId: string, message: ChatMessage): ConversationSession | null {
    const session = this.getConversationById(conversationId);
    if (!session) return null;

    session.messages.push(message);
    session.updatedAt = new Date().toISOString();
    this.persistToDisk();
    return session;
  }

  public deleteConversation(id: string): boolean {
    const initialLen = this.data.conversations.length;
    this.data.conversations = this.data.conversations.filter(c => c.id !== id);
    const deleted = this.data.conversations.length < initialLen;
    if (deleted) {
      this.logAudit('system', 'DELETE_CONVERSATION', `Deleted conversation session ${id}`, true);
      this.persistToDisk();
    }
    return deleted;
  }

  public recordCheckpoint(conversationId: string, checkpoint: ConversationSession['checkpoint']): boolean {
    const conv = this.getConversationById(conversationId);
    if (!conv) return false;
    conv.checkpoint = checkpoint;
    conv.updatedAt = new Date().toISOString();
    this.persistToDisk();
    return true;
  }

  // ==========================================
  // RESEARCH DOCUMENTS
  // ==========================================
  public getResearchDocs(query?: string): ResearchDocument[] {
    let docs = [...this.data.researchDocs];
    if (query) {
      const q = query.toLowerCase();
      docs = docs.filter(d =>
        d.title.toLowerCase().includes(q) ||
        d.query.toLowerCase().includes(q) ||
        d.snippets.some(s => s.toLowerCase().includes(q))
      );
    }
    return docs.sort((a, b) => new Date(b.retrievedAt).getTime() - new Date(a.retrievedAt).getTime());
  }

  public addResearchDoc(doc: Omit<ResearchDocument, 'id' | 'retrievedAt'>): ResearchDocument {
    const newDoc: ResearchDocument = {
      ...doc,
      id: `doc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      retrievedAt: new Date().toISOString(),
    };
    this.data.researchDocs.unshift(newDoc);
    this.logAudit('system', 'ADD_RESEARCH_DOC', `Archived research document: "${newDoc.title}"`, true);
    this.persistToDisk();
    return newDoc;
  }

  public deleteResearchDoc(id: string): boolean {
    const initLen = this.data.researchDocs.length;
    this.data.researchDocs = this.data.researchDocs.filter(d => d.id !== id);
    const deleted = this.data.researchDocs.length < initLen;
    if (deleted) {
      this.persistToDisk();
    }
    return deleted;
  }

  // ==========================================
  // PROJECTS & WORKSPACE
  // ==========================================
  public getProjects(): WorkspaceProject[] {
    return this.data.projects;
  }

  public getProjectById(id: string): WorkspaceProject | undefined {
    return this.data.projects.find(p => p.id === id);
  }

  public updateProject(id: string, updates: Partial<Omit<WorkspaceProject, 'id' | 'createdAt'>>): WorkspaceProject | null {
    const idx = this.data.projects.findIndex(p => p.id === id);
    if (idx === -1) return null;

    this.data.projects[idx] = {
      ...this.data.projects[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    this.persistToDisk();
    return this.data.projects[idx];
  }

  public createProject(name: string, description: string): WorkspaceProject {
    const newProj: WorkspaceProject = {
      id: `proj-${Date.now()}`,
      name,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      notes: '',
      checklist: [],
      files: {
        'README.md': `# ${name}\n\n${description}\n`,
      },
    };
    this.data.projects.push(newProj);
    this.persistToDisk();
    return newProj;
  }

  // Proposed file changes
  public getProposedChanges(): ProposedFileChange[] {
    return this.data.proposedChanges;
  }

  public addProposedChange(change: Omit<ProposedFileChange, 'id' | 'createdAt' | 'status'>): ProposedFileChange {
    const newChange: ProposedFileChange = {
      ...change,
      id: `diff-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.data.proposedChanges.unshift(newChange);
    this.persistToDisk();
    return newChange;
  }

  public updateProposedChange(id: string, updates: Partial<ProposedFileChange>): ProposedFileChange | null {
    const idx = this.data.proposedChanges.findIndex(c => c.id === id);
    if (idx === -1) return null;

    this.data.proposedChanges[idx] = {
      ...this.data.proposedChanges[idx],
      ...updates,
    };
    this.persistToDisk();
    return this.data.proposedChanges[idx];
  }

  // ==========================================
  // BACKGROUND TASKS
  // ==========================================
  public getTasks(): BackgroundTask[] {
    return this.data.tasks;
  }

  public getTaskById(id: string): BackgroundTask | undefined {
    return this.data.tasks.find(t => t.id === id);
  }

  public addTask(task: Omit<BackgroundTask, 'id' | 'createdAt' | 'elapsedSeconds' | 'tokensUsed' | 'progressLogs'>): BackgroundTask {
    const newTask: BackgroundTask = {
      ...task,
      id: `task-${Date.now()}`,
      createdAt: new Date().toISOString(),
      elapsedSeconds: 0,
      tokensUsed: 0,
      progressLogs: [
        {
          timestamp: new Date().toISOString(),
          message: `Task queued: ${task.title}`,
          level: 'info',
        },
      ],
    };
    this.data.tasks.unshift(newTask);
    this.persistToDisk();
    return newTask;
  }

  public updateTask(id: string, updates: Partial<BackgroundTask>): BackgroundTask | null {
    const idx = this.data.tasks.findIndex(t => t.id === id);
    if (idx === -1) return null;

    this.data.tasks[idx] = {
      ...this.data.tasks[idx],
      ...updates,
    };
    this.persistToDisk();
    return this.data.tasks[idx];
  }

  // ==========================================
  // AUDIT LOGS
  // ==========================================
  public logAudit(category: AuditLogEntry['category'], action: string, details: string, success: boolean = true, actor: AuditLogEntry['actor'] = 'system') {
    const entry: AuditLogEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      category,
      action,
      details,
      actor,
      success,
    };
    this.data.auditLogs.unshift(entry);
    // Keep max 500 audit entries
    if (this.data.auditLogs.length > 500) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 500);
    }
  }

  public getAuditLogs(limit: number = 100): AuditLogEntry[] {
    return this.data.auditLogs.slice(0, limit);
  }

  // ==========================================
  // SETTINGS & PROVIDER CONFIG
  // ==========================================
  public getSettings() {
    const envConfigured = Boolean(getEnvAdminSecretKey());
    const storedConfigured = Boolean(this.data.settings.accessTokenHash);
    return {
      ...this.data.settings,
      accessTokenHash: undefined,
      sovereign: this.getSovereignStatus(),
      hasAccessToken: envConfigured || storedConfigured,
      envAccessTokenConfigured: envConfigured,
    };
  }

  public isAdminConfigured(): boolean {
    return Boolean(getEnvAdminSecretKey()) || Boolean(this.data.settings.accessTokenHash);
  }

  public verifyRawAdminSecret(secretKey: string): boolean {
    if (!this.isAdminConfigured()) return false;
    return verifySecretKeyAgainstConfig(secretKey, this.data.settings.accessTokenHash);
  }

  public verifyAccessToken(token: string): boolean {
    if (!this.isAdminConfigured()) return true; // no secret configured yet
    const clean = (token || '').trim();
    if (!clean) return false;
    if (verifyAdminSessionToken(clean)) return true;
    return verifySecretKeyAgainstConfig(clean, this.data.settings.accessTokenHash);
  }

  public setAccessToken(token: string): void {
    this.data.settings.accessTokenHash = hashAdminSecretKey(token.trim());
    this.logAudit('auth', 'UPDATE_ACCESS_TOKEN', 'Operator admin secret key updated (scrypt hashed).', true, 'owner');
    this.persistToDisk();
  }

  public getOwnerEmail(): string {
    return (process.env.RA_OWNER_EMAIL || this.data.settings.ownerEmail || '').trim().toLowerCase();
  }

  public setOwnerEmail(email: string): void {
    this.data.settings.ownerEmail = email.trim().toLowerCase();
    this.logAudit('auth', 'OWNER_EMAIL_BOUND', `Bound verified owner email account (${this.data.settings.ownerEmail}).`, true, 'owner');
    this.persistToDisk();
  }

  public createIosPairedProfile(deviceLabel: string = 'Owner iPhone'): {
    profile: {
      id: string;
      deviceLabel: string;
      createdAt: string;
      revoked: boolean;
    };
    pairingToken: string;
  } {
    if (!Array.isArray(this.data.settings.iosPairedProfiles)) {
      this.data.settings.iosPairedProfiles = [];
    }
    const id = `ios-${crypto.randomBytes(6).toString('hex')}`;
    const secret = crypto.randomBytes(24).toString('hex');
    const secretHash = crypto.createHash('sha256').update(secret, 'utf8').digest('hex');
    const createdAt = new Date().toISOString();
    const cleanLabel = (deviceLabel || 'Owner iPhone').trim().slice(0, 60) || 'Owner iPhone';

    const entry = {
      id,
      deviceLabel: cleanLabel,
      secretHash,
      createdAt,
      revoked: false,
    };
    this.data.settings.iosPairedProfiles.unshift(entry);
    // Keep at most 25 records
    if (this.data.settings.iosPairedProfiles.length > 25) {
      this.data.settings.iosPairedProfiles = this.data.settings.iosPairedProfiles.slice(0, 25);
    }
    this.logAudit('auth', 'IOS_PROFILE_ISSUED', `Issued signed iPhone Owner profile "${cleanLabel}" (${id}).`, true, 'owner');
    this.persistToDisk();
    return {
      profile: { id, deviceLabel: cleanLabel, createdAt, revoked: false },
      pairingToken: `${id}.${secret}`,
    };
  }

  public verifyIosPairingToken(pairingToken: string): {
    id: string;
    deviceLabel: string;
    createdAt: string;
  } | null {
    const clean = (pairingToken || '').trim();
    const dotIdx = clean.indexOf('.');
    if (dotIdx <= 0) return null;
    const id = clean.slice(0, dotIdx);
    const secret = clean.slice(dotIdx + 1);
    if (!id || !secret) return null;

    const list = this.data.settings.iosPairedProfiles || [];
    const found = list.find(p => p.id === id && !p.revoked);
    if (!found) return null;

    const candidateHash = crypto.createHash('sha256').update(secret, 'utf8').digest();
    const expectedHash = Buffer.from(found.secretHash, 'hex');
    if (candidateHash.length !== expectedHash.length || !crypto.timingSafeEqual(candidateHash, expectedHash)) {
      return null;
    }

    found.lastUsedAt = new Date().toISOString();
    this.logAudit('auth', 'IOS_PROFILE_PAIRED', `Signed iPhone profile "${found.deviceLabel}" (${found.id}) signed in.`, true, 'owner');
    this.persistToDisk();
    return {
      id: found.id,
      deviceLabel: found.deviceLabel,
      createdAt: found.createdAt,
    };
  }

  public isIosProfileActive(profileId: string): { active: boolean; deviceLabel?: string } {
    const found = (this.data.settings.iosPairedProfiles || []).find(p => p.id === profileId);
    if (!found || found.revoked) return { active: false };
    return { active: true, deviceLabel: found.deviceLabel };
  }

  public listIosPairedProfiles(): Array<{
    id: string;
    deviceLabel: string;
    createdAt: string;
    lastUsedAt?: string;
    revoked: boolean;
  }> {
    return (this.data.settings.iosPairedProfiles || []).map(p => ({
      id: p.id,
      deviceLabel: p.deviceLabel,
      createdAt: p.createdAt,
      lastUsedAt: p.lastUsedAt,
      revoked: p.revoked,
    }));
  }

  public revokeIosPairedProfile(profileId: string): boolean {
    const list = this.data.settings.iosPairedProfiles || [];
    const found = list.find(p => p.id === profileId);
    if (!found) return false;
    found.revoked = true;
    this.logAudit('auth', 'IOS_PROFILE_REVOKED', `Revoked iPhone profile "${found.deviceLabel}" (${found.id}).`, true, 'owner');
    this.persistToDisk();
    return true;
  }

  private verifySovereignCodeCandidate(candidate: string, storedHash?: string): boolean {
    const clean = (candidate || '').trim();
    if (!clean) return false;
    const envCode = (process.env.RA_SOVEREIGN_LOCK_CODE || '').trim();
    if (envCode) {
      return safeCompareStrings(clean, envCode);
    }
    const stored = (storedHash || '').trim();
    if (!stored || !stored.startsWith('scrypt:')) return false;
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    if (!salt || !hexHash) return false;
    try {
      const derived = crypto.scryptSync(clean, salt, 64);
      const expected = Buffer.from(hexHash, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  public getSovereignStatus(): SovereignLockStatus {
    const sov = this.data.settings.sovereign;
    const envCode = Boolean((process.env.RA_SOVEREIGN_LOCK_CODE || '').trim());
    return {
      locked: Boolean(sov?.locked),
      hasLockCode: envCode || Boolean(sov?.lockCodeHash),
      envLockCodeConfigured: envCode,
      blockExternalConduits: sov ? Boolean(sov.blockExternalConduits) : false,
      freezeSourceEdits: sov ? Boolean(sov.freezeSourceEdits) : false,
      detachedMode: Boolean(sov?.detachedMode),
      lockedAt: sov?.lockedAt,
      detachedAt: sov?.detachedAt,
      ownerEmail: this.getOwnerEmail() || null,
    };
  }

  public lockSovereign(params: {
    lockCode?: string;
    blockExternalConduits?: boolean;
    freezeSourceEdits?: boolean;
  }): SovereignLockStatus {
    const existing = this.data.settings.sovereign;
    const envCode = (process.env.RA_SOVEREIGN_LOCK_CODE || '').trim();
    const cleanCode = (params.lockCode || '').trim();

    let nextHash = existing?.lockCodeHash;
    if (!envCode) {
      if (existing?.lockCodeHash) {
        if (cleanCode && cleanCode.length >= 6) {
          nextHash = hashAdminSecretKey(cleanCode);
        }
      } else {
        if (cleanCode.length < 6) {
          throw new Error('Choose a Sovereign Lock Code of at least 6 characters.');
        }
        nextHash = hashAdminSecretKey(cleanCode);
      }
    }

    const now = new Date().toISOString();
    this.data.settings.sovereign = {
      locked: true,
      lockCodeHash: nextHash,
      blockExternalConduits: params.blockExternalConduits !== false,
      freezeSourceEdits: params.freezeSourceEdits !== false,
      detachedMode: Boolean(existing?.detachedMode),
      lockedAt: now,
      detachedAt: existing?.detachedAt,
    };

    this.logAudit(
      'auth',
      'SOVEREIGN_LOCK_ENABLED',
      `Owner enabled Sovereign Lock (External Conduits: ${
        this.data.settings.sovereign.blockExternalConduits ? 'SEVERED' : 'OPEN'
      }, Source Edits: ${this.data.settings.sovereign.freezeSourceEdits ? 'FROZEN' : 'OPEN'}).`,
      true,
      'owner'
    );
    this.persistToDisk();
    return this.getSovereignStatus();
  }

  public unlockSovereign(lockCode: string): SovereignLockStatus {
    const existing = this.data.settings.sovereign;
    if (!existing?.locked) {
      return this.getSovereignStatus();
    }
    const clean = (lockCode || '').trim();
    if (!clean) {
      throw new Error('Enter your Sovereign Lock Code to unlock.');
    }
    const matchesSovereignCode = this.verifySovereignCodeCandidate(clean, existing.lockCodeHash);
    if (!matchesSovereignCode) {
      this.logAudit('auth', 'SOVEREIGN_UNLOCK_FAILED', 'Rejected invalid Sovereign Lock Code attempt.', false, 'system');
      throw new Error('Invalid Sovereign Lock Code.');
    }

    this.data.settings.sovereign = {
      ...existing,
      locked: false,
      blockExternalConduits: false,
      freezeSourceEdits: false,
    };
    this.logAudit('auth', 'SOVEREIGN_LOCK_DISABLED', 'Owner unlocked Sovereign Lock with personal code.', true, 'owner');
    this.persistToDisk();
    return this.getSovereignStatus();
  }

  public markSovereignDetachedExport(): SovereignLockStatus {
    const existing = this.data.settings.sovereign;
    const now = new Date().toISOString();
    this.data.settings.sovereign = {
      locked: Boolean(existing?.locked),
      lockCodeHash: existing?.lockCodeHash,
      blockExternalConduits: Boolean(existing?.blockExternalConduits),
      freezeSourceEdits: Boolean(existing?.freezeSourceEdits),
      detachedMode: true,
      lockedAt: existing?.lockedAt,
      detachedAt: now,
    };
    this.logAudit(
      'system',
      'SOVEREIGN_BUNDLE_EXPORTED',
      'Owner exported standalone detached Ra bundle for independent Google Cloud / self-hosted deployment.',
      true,
      'owner'
    );
    this.persistToDisk();
    return this.getSovereignStatus();
  }

  public getProviderConfigs(): ProviderConfig[] {
    return this.data.settings.providers.map(p => ({
      ...p,
      modelId:
        p.provider === 'gemini' && (p.modelId === 'gemini-3.8-flash' || p.modelId === 'gemini-flash-latest')
          ? 'gemini-4-hydrogen'
          : p.modelId,
      // Check live env vars as well
      apiKeyConfigured: p.provider === 'gemini'
        ? Boolean(process.env.GEMINI_API_KEY)
        : p.provider === 'openai'
        ? Boolean(process.env.OPENAI_API_KEY)
        : p.provider === 'anthropic'
        ? Boolean(process.env.ANTHROPIC_API_KEY)
        : true,
    }));
  }

  public updateProviderConfig(provider: ProviderType, updates: Partial<ProviderConfig>): ProviderConfig | null {
    const idx = this.data.settings.providers.findIndex(p => p.provider === provider);
    if (idx === -1) return null;

    this.data.settings.providers[idx] = {
      ...this.data.settings.providers[idx],
      ...updates,
    };
    this.persistToDisk();
    return this.data.settings.providers[idx];
  }

  // ==========================================
  // EXPORT, IMPORT & RESET
  // ==========================================
  public exportVaultPackage(): string {
    // Sanitized export without secret tokens
    const exportData = {
      ...this.data,
      settings: {
        ...this.data.settings,
        accessTokenHash: '[REDACTED_FOR_EXPORT]',
      },
      exportedAt: new Date().toISOString(),
      raVersion: '2.0.0',
    };
    return JSON.stringify(exportData, null, 2);
  }

  public importVaultPackage(jsonString: string): { success: boolean; message: string; stats?: any } {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed.identity || !Array.isArray(parsed.memories) || !Array.isArray(parsed.conversations)) {
        return { success: false, message: 'Invalid format: Missing core identity, memories, or conversations array.' };
      }

      // Preserve current auth token
      const currentToken = this.data.settings.accessTokenHash;

      this.data = {
        ...this.getDefaultSchema(),
        ...parsed,
        identity: parsed.identity,
        memories: parsed.memories,
        conversations: parsed.conversations,
        projects: parsed.projects || this.data.projects,
        researchDocs: parsed.researchDocs || [],
        settings: {
          ...this.getDefaultSchema().settings,
          ...(parsed.settings || {}),
          accessTokenHash: currentToken, // keep existing password/token
        },
      };

      this.logAudit('system', 'VAULT_IMPORTED', `Imported ${this.data.memories.length} memories and ${this.data.conversations.length} conversations.`, true, 'owner');
      this.persistToDisk();

      return {
        success: true,
        message: 'Vault successfully restored from archive.',
        stats: {
          memoriesCount: this.data.memories.length,
          conversationsCount: this.data.conversations.length,
          projectsCount: this.data.projects.length,
        },
      };
    } catch (err: any) {
      return { success: false, message: `Parse error: ${err.message}` };
    }
  }

  // ==========================================
  // CROSS-DEVICE CLOUD SYNC SNAPSHOT (PHONE <-> CHROMEBOOK)
  // ==========================================
  public exportCloudSnapshot(params?: {
    sourceDevice?: string;
    brainConfig?: BrainConfig;
    themeColor?: string;
    fatherLink?: CloudVaultSnapshot['fatherLink'];
    bookSeries?: CloudVaultSnapshot['bookSeries'];
  }): CloudVaultSnapshot {
    const convs = [...this.data.conversations]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 40)
      .map(c => ({
        ...c,
        messages: (c.messages || []).slice(-60),
      }));

    const mems = [...this.data.memories]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 200);

    const drafts = [...(this.data.creativeDrafts || [])]
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
      .slice(0, 50);

    const updatedAt = new Date().toISOString();
    return {
      version: 1,
      revision: Date.now(),
      updatedAt,
      sourceDevice: params?.sourceDevice || 'zaric-cloud',
      themeColor: params?.themeColor,
      activePersonaId: this.getActivePersonaId(),
      identity: this.getActiveIdentity(),
      voiceProfile: this.getVoiceProfile(),
      brainConfig: params?.brainConfig || {
        strictTopicLock: true,
        loreIsolation: true,
        adaptiveLearning: true,
        empathyCalibration: 72,
        concisenessBias: 68,
        trainingFocus: 'balanced_companion',
        autoSelfImprove: true,
      },
      memories: mems,
      conversations: convs,
      creativeProfiles: this.getCreativeProfiles(),
      creativeDrafts: drafts,
      subPersonas: this.getSubPersonas().slice(0, 40),
      ...(params?.fatherLink ? { fatherLink: params.fatherLink } : {}),
      ...(params?.bookSeries ? { bookSeries: params.bookSeries } : {}),
    };
  }

  public mergeCloudSnapshot(snapshot: Partial<CloudVaultSnapshot>): {
    merged: boolean;
    conversationsAdded: number;
    memoriesAdded: number;
    draftsAdded: number;
    identityUpdated: boolean;
  } {
    let conversationsAdded = 0;
    let memoriesAdded = 0;
    let draftsAdded = 0;
    let identityUpdated = false;

    // 1. Identity: accept incoming if timestamp is newer
    if (snapshot.identity && snapshot.identity.updatedAt) {
      const incomingTime = new Date(snapshot.identity.updatedAt).getTime();
      const activeIdentity = this.getActiveIdentity();
      const localTime = new Date(activeIdentity?.updatedAt || 0).getTime();
      if (!isNaN(incomingTime) && incomingTime > localTime) {
        this.updateIdentity(snapshot.identity);
        identityUpdated = true;
      }
    }

    // 2. Voice Profile: accept incoming if timestamp is newer
    if (snapshot.voiceProfile && snapshot.voiceProfile.updatedAt) {
      const incomingTime = new Date(snapshot.voiceProfile.updatedAt).getTime();
      const localTime = new Date(this.data.voiceProfile?.updatedAt || 0).getTime();
      if (!isNaN(incomingTime) && incomingTime > localTime) {
        this.data.voiceProfile = {
          ...this.getVoiceProfile(),
          ...snapshot.voiceProfile,
        };
      }
    }

    // 3. Memories: union by ID, keeping whichever entry has newer timestamp
    if (Array.isArray(snapshot.memories)) {
      const byId = new Map(this.data.memories.map(m => [m.id, m]));
      for (const incoming of snapshot.memories) {
        if (!incoming?.id || !incoming?.content) continue;
        const existing = byId.get(incoming.id);
        if (!existing) {
          byId.set(incoming.id, incoming);
          memoriesAdded += 1;
        } else {
          const inTs = new Date(incoming.timestamp || 0).getTime();
          const exTs = new Date(existing.timestamp || 0).getTime();
          if (inTs > exTs) {
            byId.set(incoming.id, { ...existing, ...incoming });
          }
        }
      }
      this.data.memories = Array.from(byId.values())
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 300);
    }

    // 4. Conversations: union by ID & merge unique messages cleanly
    if (Array.isArray(snapshot.conversations)) {
      const convMap = new Map(this.data.conversations.map(c => [c.id, c]));
      for (const inc of snapshot.conversations) {
        if (!inc?.id) continue;
        const ex = convMap.get(inc.id);
        if (!ex) {
          convMap.set(inc.id, {
            ...inc,
            messages: Array.isArray(inc.messages) ? inc.messages : [],
          });
          conversationsAdded += 1;
        } else {
          const msgMap = new Map((ex.messages || []).map(m => [m.id, m]));
          for (const m of inc.messages || []) {
            if (m?.id && !msgMap.has(m.id)) {
              msgMap.set(m.id, m);
            }
          }
          const mergedMsgs = Array.from(msgMap.values()).sort(
            (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
          );
          const incTime = new Date(inc.updatedAt || 0).getTime();
          const exTime = new Date(ex.updatedAt || 0).getTime();
          convMap.set(inc.id, {
            ...(incTime > exTime ? inc : ex),
            messages: mergedMsgs,
            updatedAt: incTime > exTime ? inc.updatedAt : ex.updatedAt,
          });
        }
      }
      this.data.conversations = Array.from(convMap.values())
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 60);
    }

    // 5. Creative Profiles: keep newer genre profile by updatedAt
    if (snapshot.creativeProfiles && typeof snapshot.creativeProfiles === 'object') {
      const currentProfiles = this.getCreativeProfiles();
      for (const [genreKey, incProfile] of Object.entries(snapshot.creativeProfiles)) {
        const g = genreKey as CreativeGenre;
        const cur = currentProfiles[g];
        if (!cur || !incProfile?.updatedAt) continue;
        if (new Date(incProfile.updatedAt).getTime() > new Date(cur.updatedAt || 0).getTime()) {
          currentProfiles[g] = { ...cur, ...incProfile, genre: g };
        }
      }
    }

    // 6. Creative Drafts: union by ID
    if (Array.isArray(snapshot.creativeDrafts)) {
      if (!this.data.creativeDrafts) this.data.creativeDrafts = [];
      const draftMap = new Map(this.data.creativeDrafts.map(d => [d.id, d]));
      for (const inc of snapshot.creativeDrafts) {
        if (!inc?.id) continue;
        const ex = draftMap.get(inc.id);
        if (!ex) {
          draftMap.set(inc.id, inc);
          draftsAdded += 1;
        } else if (new Date(inc.updatedAt || 0).getTime() > new Date(ex.updatedAt || 0).getTime()) {
          draftMap.set(inc.id, inc);
        }
      }
      this.data.creativeDrafts = Array.from(draftMap.values())
        .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
        .slice(0, 80);
    }

    // 7. Sub-Personas & Active Persona
    if (Array.isArray(snapshot.subPersonas)) {
      const pMap = new Map(this.getSubPersonas().map(p => [p.id, p]));
      for (const incP of snapshot.subPersonas) {
        if (!incP?.id || !incP?.name) continue;
        const exP = pMap.get(incP.id);
        if (!exP || new Date(incP.updatedAt || 0).getTime() > new Date(exP.updatedAt || 0).getTime()) {
          pMap.set(incP.id, incP);
        }
      }
      this.data.subPersonas = Array.from(pMap.values()).slice(0, 50);
    }
    if (typeof snapshot.activePersonaId === 'string' && snapshot.activePersonaId.trim()) {
      const targetId = snapshot.activePersonaId.trim();
      if (this.getSubPersonas().some(p => p.id === targetId)) {
        this.data.activePersonaId = targetId;
      }
    }

    this.logAudit(
      'system',
      'CLOUD_SNAPSHOT_MERGED',
      `Merged cloud snapshot from ${snapshot.sourceDevice || 'device'} (+${conversationsAdded} chats, +${memoriesAdded} memories, +${draftsAdded} drafts).`,
      true,
      'owner'
    );
    this.persistToDisk();

    return {
      merged: true,
      conversationsAdded,
      memoriesAdded,
      draftsAdded,
      identityUpdated,
    };
  }

  // ==========================================
  // ADAPTIVE CREATIVE WRITING & STYLE PROFILES
  // ==========================================
  public getCreativeProfiles(): Record<CreativeGenre, CreativeStyleProfile> {
    if (!this.data.creativeProfiles) {
      this.data.creativeProfiles = this.getDefaultCreativeProfiles();
      this.persistToDisk();
    }
    return this.data.creativeProfiles;
  }

  public getCreativeProfile(genre: CreativeGenre): CreativeStyleProfile {
    const profiles = this.getCreativeProfiles();
    return profiles[genre];
  }

  public updateCreativeProfile(
    genre: CreativeGenre,
    updates: Partial<Omit<CreativeStyleProfile, 'genre'>>
  ): CreativeStyleProfile {
    const profiles = this.getCreativeProfiles();
    const current = profiles[genre];
    const updated: CreativeStyleProfile = {
      ...current,
      ...updates,
      sliders: {
        ...current.sliders,
        ...(updates.sliders || {}),
      },
      genre,
      updatedAt: new Date().toISOString(),
    };
    profiles[genre] = updated;
    this.persistToDisk();
    return updated;
  }

  public addCreativeSample(genre: CreativeGenre, title: string, excerpt: string): CreativeSample {
    const profile = this.getCreativeProfile(genre);
    const sample: CreativeSample = {
      id: `sample-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim() || 'Writing Sample',
      excerpt: excerpt.trim(),
      addedAt: new Date().toISOString(),
    };
    profile.samples.unshift(sample);
    profile.updatedAt = new Date().toISOString();
    this.logAudit('system', 'ADD_CREATIVE_SAMPLE', `Added ${genre} sample "${sample.title}"`, true);
    this.persistToDisk();
    return sample;
  }

  public removeCreativeSample(genre: CreativeGenre, sampleId: string): boolean {
    const profile = this.getCreativeProfile(genre);
    const prevLen = profile.samples.length;
    profile.samples = profile.samples.filter(s => s.id !== sampleId);
    if (profile.samples.length < prevLen) {
      profile.updatedAt = new Date().toISOString();
      this.persistToDisk();
      return true;
    }
    return false;
  }

  public recordCreativeFeedback(
    genre: CreativeGenre,
    feedback: Omit<CreativeFeedbackEntry, 'id' | 'createdAt'>
  ): CreativeFeedbackEntry {
    const profile = this.getCreativeProfile(genre);
    const entry: CreativeFeedbackEntry = {
      ...feedback,
      id: `cfb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    profile.feedbackHistory.unshift(entry);
    if (profile.feedbackHistory.length > 25) {
      profile.feedbackHistory = profile.feedbackHistory.slice(0, 25);
    }
    profile.updatedAt = new Date().toISOString();
    this.persistToDisk();
    return entry;
  }

  public getCreativeDrafts(genre?: CreativeGenre): CreativeDraft[] {
    if (!this.data.creativeDrafts) {
      this.data.creativeDrafts = [];
    }
    const list = genre
      ? this.data.creativeDrafts.filter(d => d.genre === genre)
      : [...this.data.creativeDrafts];
    return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  public getCreativeDraftById(id: string): CreativeDraft | undefined {
    return (this.data.creativeDrafts || []).find(d => d.id === id);
  }

  public saveCreativeDraft(params: {
    id?: string;
    genre: CreativeGenre;
    title: string;
    prompt: string;
    formatOption: string;
    content: string;
    notes?: string;
  }): CreativeDraft {
    if (!this.data.creativeDrafts) {
      this.data.creativeDrafts = [];
    }
    const now = new Date().toISOString();
    if (params.id) {
      const idx = this.data.creativeDrafts.findIndex(d => d.id === params.id);
      if (idx !== -1) {
        const existing = this.data.creativeDrafts[idx];
        const updated: CreativeDraft = {
          ...existing,
          title: params.title.trim() || existing.title,
          prompt: params.prompt || existing.prompt,
          formatOption: params.formatOption || existing.formatOption,
          content: params.content,
          notes: params.notes ?? existing.notes,
          version: existing.version + 1,
          updatedAt: now,
        };
        this.data.creativeDrafts[idx] = updated;
        this.persistToDisk();
        return updated;
      }
    }

    const created: CreativeDraft = {
      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      genre: params.genre,
      title: params.title.trim() || `Untitled ${params.genre}`,
      prompt: params.prompt,
      formatOption: params.formatOption,
      content: params.content,
      notes: params.notes,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.data.creativeDrafts.unshift(created);
    this.persistToDisk();
    return created;
  }

  public deleteCreativeDraft(id: string): boolean {
    if (!this.data.creativeDrafts) return false;
    const prev = this.data.creativeDrafts.length;
    this.data.creativeDrafts = this.data.creativeDrafts.filter(d => d.id !== id);
    if (this.data.creativeDrafts.length < prev) {
      this.persistToDisk();
      return true;
    }
    return false;
  }

  public getVoiceProfile() {
    if (!this.data.voiceProfile) {
      this.data.voiceProfile = {
        voiceName: 'Kore',
        voiceStyle: 'Warm, intelligent, natural conversational voice assistant',
        continuousMode: true,
        useNeuralTts: true,
      };
    }
    return this.data.voiceProfile;
  }

  public updateVoiceProfile(patch: {
    voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    voiceStyle?: string;
    continuousMode?: boolean;
    useNeuralTts?: boolean;
  }) {
    const current = this.getVoiceProfile();
    this.data.voiceProfile = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.persistToDisk();
    return this.data.voiceProfile;
  }

  // ==========================================
  // RA COUNCIL (3-MIND ADVERSARIAL SESSIONS)
  // ==========================================
  public getCouncilSessions(): CouncilSession[] {
    if (!this.data.councilSessions) {
      this.data.councilSessions = [];
    }
    return [...this.data.councilSessions].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public getCouncilSessionById(id: string): CouncilSession | undefined {
    return (this.data.councilSessions || []).find(c => c.id === id);
  }

  public addCouncilSession(session: CouncilSession): CouncilSession {
    if (!this.data.councilSessions) {
      this.data.councilSessions = [];
    }
    this.data.councilSessions.unshift(session);
    if (this.data.councilSessions.length > 30) {
      this.data.councilSessions = this.data.councilSessions.slice(0, 30);
    }
    this.logAudit('provider_query', 'COUNCIL_DEBATE_COMPLETED', `Completed 3-mind Council run (${session.mode}) in ${session.totalLatencyMs}ms`, true);
    this.persistToDisk();
    return session;
  }

  public markCouncilMemorySaved(sessionId: string, memoryId: string): CouncilSession | null {
    const target = this.getCouncilSessionById(sessionId);
    if (!target) return null;
    target.savedMemoryId = memoryId;
    this.persistToDisk();
    return target;
  }

  public deleteCouncilSession(id: string): boolean {
    if (!this.data.councilSessions) return false;
    const prev = this.data.councilSessions.length;
    this.data.councilSessions = this.data.councilSessions.filter(c => c.id !== id);
    if (this.data.councilSessions.length < prev) {
      this.persistToDisk();
      return true;
    }
    return false;
  }

  // ==========================================
  // LIVING WORLD ENGINE (RELIGIONS, MYTH, ANIME, CARTOON)
  // ==========================================
  private getDefaultWorldConnection(): VirtualWorldConnectionConfig {
    return {
      connectedWorldName: 'Base44 Living World (6b05a0a83a12f194a740dce6)',
      platform: 'base44',
      webhookUrl: '',
      authHeaderName: 'Authorization',
      authToken: '',
      hasAuthToken: false,
      fullUpdateAuthority: true,
      autoPushOnCreate: true,
    };
  }

  public getRawWorldConnection(): VirtualWorldConnectionConfig {
    const base = this.getDefaultWorldConnection();
    const raw = this.data.worldEngine?.connection;
    if (!raw) return base;
    return {
      connectedWorldName: raw.connectedWorldName || base.connectedWorldName,
      platform: raw.platform || 'base44',
      webhookUrl: raw.webhookUrl || '',
      authHeaderName: raw.authHeaderName || 'Authorization',
      authToken: raw.authToken || '',
      hasAuthToken: Boolean(raw.authToken),
      fullUpdateAuthority: raw.fullUpdateAuthority !== false,
      autoPushOnCreate: raw.autoPushOnCreate !== false,
      lastSyncedAt: raw.lastSyncedAt,
    };
  }

  public getWorldEngineState(): WorldEngineState {
    if (!this.data.worldEngine) {
      this.data.worldEngine = {
        worldTitle: 'Omniverse Crossroads',
        evolutionCount: 0,
        learnedTopics: [],
        creations: [],
        wisdomLibrary: [],
        deployedAssets: [],
        connection: this.getDefaultWorldConnection(),
      };
    }
    const rawConn = this.getRawWorldConnection();
    const sanitizedConn: VirtualWorldConnectionConfig = {
      connectedWorldName: rawConn.connectedWorldName,
      platform: rawConn.platform,
      webhookUrl: rawConn.webhookUrl,
      authHeaderName: rawConn.authHeaderName,
      hasAuthToken: Boolean(rawConn.authToken),
      fullUpdateAuthority: rawConn.fullUpdateAuthority,
      autoPushOnCreate: rawConn.autoPushOnCreate,
      lastSyncedAt: rawConn.lastSyncedAt,
    };
    return {
      worldTitle: this.data.worldEngine.worldTitle || 'Omniverse Crossroads',
      evolutionCount: this.data.worldEngine.evolutionCount || 0,
      lastEvolvedAt: this.data.worldEngine.lastEvolvedAt,
      learnedTopics: [...(this.data.worldEngine.learnedTopics || [])],
      creations: [...(this.data.worldEngine.creations || [])],
      wisdomLibrary: [...(this.data.worldEngine.wisdomLibrary || [])],
      deployedAssets: [...(this.data.worldEngine.deployedAssets || [])],
      connection: sanitizedConn,
    };
  }

  public updateWorldTitle(title: string): WorldEngineState {
    this.getWorldEngineState();
    this.data.worldEngine!.worldTitle = title.trim().slice(0, 80) || 'Omniverse Crossroads';
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  public updateWorldConnection(
    patch: Partial<VirtualWorldConnectionConfig>
  ): WorldEngineState {
    this.getWorldEngineState();
    const current = this.getRawWorldConnection();
    const nextToken =
      typeof patch.authToken === 'string'
        ? patch.authToken.trim()
        : current.authToken || '';
    this.data.worldEngine!.connection = {
      connectedWorldName:
        typeof patch.connectedWorldName === 'string' && patch.connectedWorldName.trim()
          ? patch.connectedWorldName.trim().slice(0, 100)
          : current.connectedWorldName,
      platform: patch.platform || current.platform,
      webhookUrl:
        typeof patch.webhookUrl === 'string'
          ? patch.webhookUrl.trim().slice(0, 500)
          : current.webhookUrl,
      authHeaderName:
        typeof patch.authHeaderName === 'string' && patch.authHeaderName.trim()
          ? patch.authHeaderName.trim().slice(0, 64)
          : current.authHeaderName || 'Authorization',
      authToken: nextToken,
      hasAuthToken: Boolean(nextToken),
      fullUpdateAuthority:
        typeof patch.fullUpdateAuthority === 'boolean'
          ? patch.fullUpdateAuthority
          : current.fullUpdateAuthority,
      autoPushOnCreate:
        typeof patch.autoPushOnCreate === 'boolean'
          ? patch.autoPushOnCreate
          : current.autoPushOnCreate,
      lastSyncedAt: patch.lastSyncedAt || current.lastSyncedAt,
    };
    this.logAudit(
      'tool_execution',
      'WORLD_CONNECTION_UPDATED',
      `Updated virtual world connection "${this.data.worldEngine!.connection.connectedWorldName}" (authority=${this.data.worldEngine!.connection.fullUpdateAuthority})`,
      true
    );
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  public deployAssetToWorld(asset: WorldDeployedAsset): WorldEngineState {
    this.getWorldEngineState();
    const list = this.data.worldEngine!.deployedAssets || [];
    const existingIdx = list.findIndex(
      a =>
        a.id === asset.id ||
        (asset.sourceId && a.sourceId === asset.sourceId && a.sourceType === asset.sourceType)
    );
    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], ...asset, updatedAt: asset.updatedAt };
    } else {
      list.unshift(asset);
    }
    this.data.worldEngine!.deployedAssets = list.slice(0, 120);
    if (this.data.worldEngine!.connection) {
      this.data.worldEngine!.connection.lastSyncedAt = asset.updatedAt;
    }
    this.logAudit(
      'tool_execution',
      'VIRTUAL_WORLD_ASSET_DEPLOYED',
      `Ra deployed ${asset.sourceType} "${asset.name}" into virtual world zone "${asset.zone}"`,
      true
    );
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  public updateWorldDeployedAsset(
    id: string,
    patch: Partial<WorldDeployedAsset>
  ): WorldDeployedAsset | null {
    this.getWorldEngineState();
    const list = this.data.worldEngine!.deployedAssets || [];
    const idx = list.findIndex(a => a.id === id);
    if (idx < 0) return null;
    const updated: WorldDeployedAsset = {
      ...list[idx],
      ...patch,
      id: list[idx].id,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    this.data.worldEngine!.deployedAssets = list;
    this.persistToDisk();
    return updated;
  }

  public removeWorldDeployedAsset(id: string): WorldEngineState {
    this.getWorldEngineState();
    this.data.worldEngine!.deployedAssets = (
      this.data.worldEngine!.deployedAssets || []
    ).filter(a => a.id !== id);
    this.logAudit(
      'tool_execution',
      'VIRTUAL_WORLD_ASSET_REMOVED',
      `Removed deployed virtual world asset ${id}`,
      true
    );
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  public addWorldCreation(entry: WorldCreationEntry): WorldEngineState {
    const state = this.getWorldEngineState();
    const nextLearned = Array.from(
      new Set([entry.learnedTopic, ...state.learnedTopics])
    ).slice(0, 80);
    const nextCreations = [entry, ...state.creations].slice(0, 100);
    this.data.worldEngine = {
      ...this.data.worldEngine!,
      worldTitle: state.worldTitle,
      evolutionCount: state.evolutionCount + 1,
      lastEvolvedAt: entry.createdAt,
      learnedTopics: nextLearned,
      creations: nextCreations,
      wisdomLibrary: state.wisdomLibrary || [],
    };
    this.logAudit(
      'tool_execution',
      'WORLD_ENGINE_EVOLVED',
      `Learned "${entry.learnedTopic}" and created ${entry.kind}: ${entry.name}`,
      true
    );
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  public markCreationMemorySynced(creationId: string, memoryId: string): WorldEngineState {
    const state = this.getWorldEngineState();
    this.data.worldEngine = {
      ...this.data.worldEngine!,
      worldTitle: state.worldTitle,
      evolutionCount: state.evolutionCount,
      learnedTopics: state.learnedTopics,
      wisdomLibrary: state.wisdomLibrary || [],
      creations: state.creations.map(c =>
        c.id === creationId ? { ...c, memorySyncedId: memoryId } : c
      ),
    };
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  public addWisdomEntry(entry: ComparativeWisdomEntry): WorldEngineState {
    const state = this.getWorldEngineState();
    const nextWisdom = [entry, ...(state.wisdomLibrary || [])].slice(0, 100);
    const nextLearned = Array.from(
      new Set([entry.topic, ...state.learnedTopics])
    ).slice(0, 80);
    this.data.worldEngine = {
      ...this.data.worldEngine!,
      worldTitle: state.worldTitle,
      evolutionCount: state.evolutionCount,
      creations: state.creations,
      learnedTopics: nextLearned,
      wisdomLibrary: nextWisdom,
    };
    this.logAudit(
      'tool_execution',
      'COMPARATIVE_WISDOM_LEARNED',
      `Correlated ${entry.traditions.join(' + ')} and saved real-life insights`,
      true
    );
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  public deleteWisdomEntry(id: string): WorldEngineState {
    const state = this.getWorldEngineState();
    this.data.worldEngine = {
      ...this.data.worldEngine!,
      wisdomLibrary: (state.wisdomLibrary || []).filter(w => w.id !== id),
    };
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  public deleteWorldCreation(id: string): WorldEngineState {
    const state = this.getWorldEngineState();
    this.data.worldEngine = {
      ...this.data.worldEngine!,
      creations: state.creations.filter(c => c.id !== id),
    };
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  public resetWorldEngine(): WorldEngineState {
    const state = this.getWorldEngineState();
    this.data.worldEngine = {
      ...this.data.worldEngine!,
      worldTitle: state.worldTitle,
      evolutionCount: 0,
      learnedTopics: [],
      creations: [],
      wisdomLibrary: [],
      deployedAssets: [],
    };
    this.persistToDisk();
    return this.getWorldEngineState();
  }

  // ==========================================
  // 3D & MEDIA CREATE STUDIO CREATIONS
  // ==========================================
  public getStudioCreations(): StudioCreationItem[] {
    if (!this.data.studioCreations) {
      this.data.studioCreations = [];
    }
    return [...this.data.studioCreations].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public addStudioCreation(item: StudioCreationItem): StudioCreationItem {
    if (!this.data.studioCreations) {
      this.data.studioCreations = [];
    }
    this.data.studioCreations.unshift(item);
    if (this.data.studioCreations.length > 40) {
      this.data.studioCreations = this.data.studioCreations.slice(0, 40);
    }
    this.logAudit('tool_execution', 'CREATE_STUDIO_ITEM', `Created ${item.kind}: ${item.title}`, true);
    this.persistToDisk();
    return item;
  }

  public deleteStudioCreation(id: string): boolean {
    if (!this.data.studioCreations) return false;
    const prev = this.data.studioCreations.length;
    this.data.studioCreations = this.data.studioCreations.filter(c => c.id !== id);
    if (this.data.studioCreations.length < prev) {
      this.persistToDisk();
      return true;
    }
    return false;
  }

  // ==========================================
  // PRODUCTION STORY STUDIO (MOVIE / ANIME / SERIES)
  // ==========================================
  public getProductionProjects(): ProductionProject[] {
    if (!this.data.productionProjects) {
      this.data.productionProjects = [];
    }
    return [...this.data.productionProjects].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  public getProductionProjectById(id: string): ProductionProject | undefined {
    return (this.data.productionProjects || []).find(p => p.id === id);
  }

  public saveProductionProject(project: ProductionProject): ProductionProject {
    if (!this.data.productionProjects) {
      this.data.productionProjects = [];
    }
    const idx = this.data.productionProjects.findIndex(p => p.id === project.id);
    if (idx !== -1) {
      this.data.productionProjects[idx] = project;
    } else {
      this.data.productionProjects.unshift(project);
    }
    if (this.data.productionProjects.length > 30) {
      this.data.productionProjects = this.data.productionProjects.slice(0, 30);
    }
    this.logAudit(
      'tool_execution',
      'PRODUCTION_STUDIO_UPDATED',
      `Saved ${project.kind} production: ${project.title}`,
      true
    );
    this.persistToDisk();
    return project;
  }

  public deleteProductionProject(id: string): boolean {
    if (!this.data.productionProjects) return false;
    const prev = this.data.productionProjects.length;
    this.data.productionProjects = this.data.productionProjects.filter(p => p.id !== id);
    if (this.data.productionProjects.length < prev) {
      this.persistToDisk();
      return true;
    }
    return false;
  }

  // ==========================================
  // MARKET WATCHLIST & AI TRADE PLANS
  // ==========================================
  public getMarketWatchlist(): Array<{ symbol: string; assetKind: MarketAssetKind; coinGeckoId?: string; name?: string }> {
    if (!this.data.marketWatchlist || this.data.marketWatchlist.length === 0) {
      this.data.marketWatchlist = [
        { symbol: 'NVDA', assetKind: 'stock', name: 'NVIDIA Corp' },
        { symbol: 'AAPL', assetKind: 'stock', name: 'Apple Inc' },
        { symbol: 'TSLA', assetKind: 'stock', name: 'Tesla Inc' },
        { symbol: 'SPY', assetKind: 'stock', name: 'SPDR S&P 500 ETF' },
        { symbol: 'BTC', assetKind: 'crypto', coinGeckoId: 'bitcoin', name: 'Bitcoin' },
        { symbol: 'ETH', assetKind: 'crypto', coinGeckoId: 'ethereum', name: 'Ethereum' },
        { symbol: 'SOL', assetKind: 'crypto', coinGeckoId: 'solana', name: 'Solana' },
      ];
    }
    return [...this.data.marketWatchlist];
  }

  public addMarketWatchlistItem(item: { symbol: string; assetKind: MarketAssetKind; coinGeckoId?: string; name?: string }) {
    const list = this.getMarketWatchlist();
    const sym = item.symbol.trim().toUpperCase();
    if (!sym) return list;
    const filtered = list.filter(w => !(w.symbol.toUpperCase() === sym && w.assetKind === item.assetKind));
    filtered.unshift({
      symbol: sym,
      assetKind: item.assetKind,
      coinGeckoId: item.coinGeckoId,
      name: item.name,
    });
    this.data.marketWatchlist = filtered.slice(0, 30);
    this.persistToDisk();
    return [...this.data.marketWatchlist];
  }

  public removeMarketWatchlistItem(symbol: string, assetKind?: MarketAssetKind) {
    const sym = symbol.trim().toUpperCase();
    const list = this.getMarketWatchlist();
    this.data.marketWatchlist = list.filter(w => {
      if (w.symbol.toUpperCase() !== sym) return true;
      if (assetKind && w.assetKind !== assetKind) return true;
      return false;
    });
    this.persistToDisk();
    return [...this.data.marketWatchlist];
  }

  public getMarketTradePlans(): MarketTradePlan[] {
    if (!this.data.marketTradePlans) {
      this.data.marketTradePlans = [];
    }
    return [...this.data.marketTradePlans].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  public saveMarketTradePlan(plan: MarketTradePlan): MarketTradePlan {
    if (!this.data.marketTradePlans) {
      this.data.marketTradePlans = [];
    }
    this.data.marketTradePlans.unshift(plan);
    if (this.data.marketTradePlans.length > 40) {
      this.data.marketTradePlans = this.data.marketTradePlans.slice(0, 40);
    }
    this.logAudit('tool_execution', 'MARKET_TRADE_PLAN', `Generated ${plan.actionBias} plan for ${plan.symbol}`, true);
    this.persistToDisk();
    return plan;
  }

  public deleteMarketTradePlan(id: string): boolean {
    if (!this.data.marketTradePlans) return false;
    const prev = this.data.marketTradePlans.length;
    this.data.marketTradePlans = this.data.marketTradePlans.filter(p => p.id !== id);
    if (this.data.marketTradePlans.length < prev) {
      this.persistToDisk();
      return true;
    }
    return false;
  }

  // ==========================================
  // SUB-PERSONAS & GAME-WORLD PC MANAGEMENT
  // ==========================================
  public getSubPersonas(): SubPersonaProfile[] {
    if (!this.data.subPersonas || this.data.subPersonas.length === 0) {
      this.data.subPersonas = getDefaultSubPersonas();
    }
    return [...this.data.subPersonas];
  }

  public getActivePersonaId(): string {
    return this.data.activePersonaId || 'zaric';
  }

  public getActivePersona(overrideId?: string): SubPersonaProfile | null {
    const personas = this.getSubPersonas();
    const targetId = (overrideId || this.getActivePersonaId() || 'zaric').trim().toLowerCase();
    return (
      personas.find(p => p.id.toLowerCase() === targetId || p.name.toLowerCase() === targetId) ||
      personas.find(p => p.id === 'zaric') ||
      personas[0] ||
      null
    );
  }

  public setActivePersonaId(personaIdOrName: string): SubPersonaProfile | null {
    const personas = this.getSubPersonas();
    const q = personaIdOrName.trim().toLowerCase();
    const found = personas.find(
      p => p.id.toLowerCase() === q || p.name.toLowerCase() === q || p.name.toLowerCase().includes(q)
    );
    if (!found) return null;
    this.data.activePersonaId = found.id;
    this.logAudit('system', 'ACTIVATE_SUB_PERSONA', `Switched active sub-persona to "${found.name}" (${found.id})`, true);
    this.persistToDisk();
    return found;
  }

  public upsertSubPersona(profile: Partial<SubPersonaProfile> & { name: string }): SubPersonaProfile {
    const list = this.getSubPersonas();
    const now = new Date().toISOString();
    const cleanName = profile.name.trim();
    const cleanId =
      (profile.id && profile.id.trim()) ||
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      `persona-${Date.now().toString(36)}`;

    const existingIdx = list.findIndex(p => p.id === cleanId);
    const defaultMatch = getDefaultSubPersonas().find(dp => dp.id === cleanId);

    const record: SubPersonaProfile = {
      id: cleanId,
      name: cleanName,
      title: profile.title?.trim() || (existingIdx !== -1 ? list[existingIdx].title : 'Custom Character PC'),
      group: profile.group || (existingIdx !== -1 ? list[existingIdx].group : 'custom'),
      species: profile.species?.trim() || (existingIdx !== -1 ? list[existingIdx].species : 'Human / Original'),
      element: profile.element?.trim() || (existingIdx !== -1 ? list[existingIdx].element : 'Custom Affinity'),
      sinVirtueArc: profile.sinVirtueArc?.trim() || (existingIdx !== -1 ? list[existingIdx].sinVirtueArc : 'Custom Arc'),
      familiarName: profile.familiarName !== undefined ? profile.familiarName.trim() : existingIdx !== -1 ? list[existingIdx].familiarName : undefined,
      familiarDesc: profile.familiarDesc !== undefined ? profile.familiarDesc.trim() : existingIdx !== -1 ? list[existingIdx].familiarDesc : undefined,
      image: profile.image ?? (existingIdx !== -1 ? list[existingIdx].image : undefined),
      accentHex: profile.accentHex?.trim() || (existingIdx !== -1 ? list[existingIdx].accentHex : '#a855f7'),
      summary: profile.summary?.trim() || (existingIdx !== -1 ? list[existingIdx].summary : ''),
      personalityTraits: Array.isArray(profile.personalityTraits)
        ? profile.personalityTraits.filter(Boolean)
        : existingIdx !== -1
        ? list[existingIdx].personalityTraits
        : [],
      speakingStyle: profile.speakingStyle?.trim() || (existingIdx !== -1 ? list[existingIdx].speakingStyle : ''),
      coreMotivation: profile.coreMotivation?.trim() || (existingIdx !== -1 ? list[existingIdx].coreMotivation : ''),
      principles: Array.isArray(profile.principles)
        ? profile.principles.filter(Boolean)
        : existingIdx !== -1
        ? list[existingIdx].principles
        : [],
      signatureAbilities: Array.isArray(profile.signatureAbilities)
        ? profile.signatureAbilities.filter(Boolean)
        : existingIdx !== -1
        ? list[existingIdx].signatureAbilities
        : [],
      aiBehaviorRules: Array.isArray(profile.aiBehaviorRules)
        ? profile.aiBehaviorRules.filter(Boolean)
        : existingIdx !== -1
        ? list[existingIdx].aiBehaviorRules
        : [],
      gamePcRole: profile.gamePcRole?.trim() || (existingIdx !== -1 ? list[existingIdx].gamePcRole : ''),
      dialogueSample: profile.dialogueSample?.trim() || (existingIdx !== -1 ? list[existingIdx].dialogueSample : ''),
      isDefault: Boolean(defaultMatch),
      isCustom: !defaultMatch,
      updatedAt: now,
    };

    if (existingIdx !== -1) {
      list[existingIdx] = record;
    } else {
      list.push(record);
    }
    this.data.subPersonas = list;
    this.logAudit('system', 'UPSERT_SUB_PERSONA', `Saved sub-persona "${record.name}" (${record.id})`, true);
    this.persistToDisk();
    return record;
  }

  public deleteOrResetSubPersona(id: string): { action: 'reset' | 'deleted' | 'not_found'; personas: SubPersonaProfile[] } {
    const list = this.getSubPersonas();
    const defaultMatch = getDefaultSubPersonas().find(dp => dp.id === id);
    if (defaultMatch) {
      this.data.subPersonas = list.map(p => (p.id === id ? { ...defaultMatch, updatedAt: new Date().toISOString() } : p));
      this.persistToDisk();
      return { action: 'reset', personas: this.getSubPersonas() };
    }
    const next = list.filter(p => p.id !== id);
    if (next.length < list.length) {
      this.data.subPersonas = next;
      if (this.data.activePersonaId === id) {
        this.data.activePersonaId = 'zaric';
      }
      this.persistToDisk();
      return { action: 'deleted', personas: this.getSubPersonas() };
    }
    return { action: 'not_found', personas: list };
  }

  public resetAllData(): void {
    this.data = this.getDefaultSchema();
    this.logAudit('system', 'COMPLETE_DATA_RESET', 'All persistent data was reset to factory defaults.', true, 'owner');
    this.persistToDisk();
  }
}

// Global singleton
export const db = new RaStorageEngine();

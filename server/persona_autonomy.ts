import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db } from './db.ts';
import { bookSeries } from './book_series.ts';
import { raWorldBridge, ALLOWED_COBUILD_KINDS } from './ra_world_bridge.ts';
import type { RaCoBuildKind } from './ra_world_bridge.ts';
import { geminiQuotaGuard } from './gemini_quota.ts';
import type {
  MemoryItem,
  PersonaAutonomousGrowthNote,
  PersonaAutonomousMindState,
  PersonaAutonomyFleetSummary,
  SubPersonaProfile,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const AUTONOMY_FILE = path.join(DATA_DIR, 'persona_autonomy.json');
const DEFAULT_INTERVAL_SEC = 300;

const DEFAULT_ZONE_BY_PERSONA: Record<string, string> = {
  zaric: 'Omniverse Central Plaza',
  ferrothyn: 'Ferrothyn Creation Forge',
  marina: 'Tidal Sanctuary Coast',
  terran: 'Mercy Row Bastion',
  gale: 'Skyharbor Airfield',
  igniss: 'Ember Proving Grounds',
  solene: 'Radiant Watch Citadel',
  kael: 'Shadowmere Perimeter',
  malakai: 'Chrono-Rift Observatory',
  vexa: 'Verdant Alchemical Annex',
  drayce: 'Frostspire Outpost',
  morrik: 'Slag & Trench Foundry',
  fennik: 'Gravity Freight Yard',
  corbin: 'Eclipse Horizon',
  nyx: 'Uncharted Frontier Seam',
};

interface PersistedAutonomyStore {
  enabled: boolean;
  intervalSec: number;
  totalCyclesRun: number;
  totalWorldExpansions: number;
  cursor: number;
  lastTickAt: string | null;
  lastPersonaId: string | null;
  statesById: Record<string, PersonaAutonomousMindState>;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function defaultZoneForPersona(persona: SubPersonaProfile): string {
  if (DEFAULT_ZONE_BY_PERSONA[persona.id]) {
    return DEFAULT_ZONE_BY_PERSONA[persona.id];
  }
  const el = (persona.element || '').toLowerCase();
  if (el.includes('water') || el.includes('tide')) return 'Tidal Sanctuary Coast';
  if (el.includes('fire') || el.includes('flame') || el.includes('forge')) return 'Ferrothyn Creation Forge';
  if (el.includes('wind') || el.includes('sky') || el.includes('air')) return 'Skyharbor Airfield';
  if (el.includes('earth') || el.includes('stone')) return 'Mercy Row Bastion';
  if (el.includes('shadow') || el.includes('void')) return 'Shadowmere Perimeter';
  return 'Omniverse Crossroads';
}

function createInitialMindState(
  persona: SubPersonaProfile,
  activeMainId: string,
  bookAnchorsCount: number,
  zaricMemoriesLinkedCount: number
): PersonaAutonomousMindState {
  const zone = defaultZoneForPersona(persona);
  const isMain = persona.id === activeMainId;
  return {
    personaId: persona.id,
    name: persona.name,
    title: persona.title,
    element: persona.element,
    accentHex: persona.accentHex || '#a855f7',
    isMainChatbot: isMain,
    livingInRaWorld: !isMain,
    currentZoneInRa: zone,
    currentActivity: isMain
      ? 'Occupying active chat interface with user'
      : `Settling into ${zone} and preparing ${persona.element || 'elemental'} craft`,
    freeWillMood: persona.personalityTraits?.[0] || 'Curious',
    autonomyLevel: 12,
    learningCycles: 0,
    worldExpansionsCount: 0,
    evolvedTraits: (persona.personalityTraits || []).slice(0, 5),
    learnedSkills: (persona.signatureAbilities || []).slice(0, 4),
    bookAnchorsCount,
    zaricMemoriesLinkedCount,
    lastError: null,
    lastUpdatedAt: null,
    personalJournal: [],
  };
}

function gatherBookAndMemoryContext(persona: SubPersonaProfile): {
  matchedMemories: MemoryItem[];
  matchedUniverse: Array<{ name: string; category: string; summary: string }>;
  chapterSnippets: Array<{ bookNumber: number; chapterNumber: number; title: string; excerpt: string }>;
  anchorSummary: string;
} {
  const approvedMemories = db.getMemories({ approvedOnly: true });
  const terms = [
    persona.name,
    persona.familiarName || '',
    persona.element.split(/[\/,&]/)[0]?.trim() || '',
    'book one',
    'sarica',
    'five points',
    'mercy row',
    'the seven',
    'malakai',
    'ra',
  ]
    .map(t => t.trim().toLowerCase())
    .filter(t => t.length >= 2);

  const scoredMemories = approvedMemories
    .map(m => {
      const hay = `${m.content} ${m.tags.join(' ')} ${m.source}`.toLowerCase();
      let score = m.pinned ? 3 : 0;
      if (hay.includes(persona.name.toLowerCase())) score += 10;
      if (persona.familiarName && hay.includes(persona.familiarName.toLowerCase())) score += 6;
      for (const term of terms) {
        if (hay.includes(term)) score += 2;
      }
      score += Math.min(3, m.importance || 1);
      return { mem: m, score };
    })
    .sort((a, b) => b.score - a.score);

  const matchedMemories = scoredMemories.slice(0, 8).map(item => item.mem);

  const book = bookSeries.getState();
  const pNameLower = persona.name.toLowerCase();
  const famLower = (persona.familiarName || '').toLowerCase();

  const matchedUniverse = book.universe
    .filter(u => {
      const hay = `${u.name} ${u.summary} ${u.details} ${(u.tags || []).join(' ')}`.toLowerCase();
      return (
        u.linkedPersonaId === persona.id ||
        hay.includes(pNameLower) ||
        (famLower && hay.includes(famLower)) ||
        u.name.toLowerCase().includes('sarica') ||
        u.name.toLowerCase().includes('mercy row') ||
        u.name.toLowerCase().includes('five points')
      );
    })
    .slice(0, 6)
    .map(u => ({
      name: u.name,
      category: u.category,
      summary: `${u.summary} ${u.details || ''}`.trim().slice(0, 260),
    }));

  const chapterSnippets = book.chapters
    .filter(ch => {
      const hay = `${ch.title} ${ch.povCharacter || ''} ${ch.content}`.toLowerCase();
      return hay.includes(pNameLower) || (famLower && hay.includes(famLower));
    })
    .slice(0, 3)
    .map(ch => {
      const idx = ch.content.toLowerCase().indexOf(pNameLower);
      const start = Math.max(0, idx - 120);
      return {
        bookNumber: ch.bookNumber,
        chapterNumber: ch.chapterNumber,
        title: ch.title,
        excerpt: ch.content.slice(start, start + 340).replace(/\s+/g, ' ').trim(),
      };
    });

  const anchorSummary = [
    matchedUniverse[0]?.name ? `Lore: ${matchedUniverse[0].name}` : '',
    chapterSnippets[0] ? `Ch.${chapterSnippets[0].chapterNumber}: ${chapterSnippets[0].title}` : '',
    matchedMemories[0] ? `Zaric Memory: ${matchedMemories[0].content.slice(0, 90)}` : '',
  ]
    .filter(Boolean)
    .join(' | ') || `Book One Character: ${persona.name} (${persona.sinVirtueArc})`;

  return {
    matchedMemories,
    matchedUniverse,
    chapterSnippets,
    anchorSummary,
  };
}

class PersonaAutonomyService {
  private store: PersistedAutonomyStore;
  private timer: NodeJS.Timeout | null = null;
  private bootTimer: NodeJS.Timeout | null = null;
  private busy = false;
  private activePersonaRuns = new Set<string>();

  constructor() {
    this.store = this.loadStore();
    this.syncRoster();
  }

  private loadStore(): PersistedAutonomyStore {
    try {
      if (fs.existsSync(AUTONOMY_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(AUTONOMY_FILE, 'utf-8'));
        if (parsed && typeof parsed === 'object') {
          return {
            enabled: parsed.enabled !== false,
            intervalSec:
              typeof parsed.intervalSec === 'number' && parsed.intervalSec >= 180
                ? parsed.intervalSec
                : DEFAULT_INTERVAL_SEC,
            totalCyclesRun: Number(parsed.totalCyclesRun) || 0,
            totalWorldExpansions: Number(parsed.totalWorldExpansions) || 0,
            cursor: Number(parsed.cursor) || 0,
            lastTickAt: parsed.lastTickAt || null,
            lastPersonaId: parsed.lastPersonaId || null,
            statesById: parsed.statesById && typeof parsed.statesById === 'object' ? parsed.statesById : {},
          };
        }
      }
    } catch {
      // fall through to clean defaults
    }

    return {
      enabled: true,
      intervalSec: DEFAULT_INTERVAL_SEC,
      totalCyclesRun: 0,
      totalWorldExpansions: 0,
      cursor: 0,
      lastTickAt: null,
      lastPersonaId: null,
      statesById: {},
    };
  }

  private persist() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(AUTONOMY_FILE, JSON.stringify(this.store, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[PersonaAutonomy] Failed to persist autonomy store:', err);
    }
  }

  private syncRoster(): SubPersonaProfile[] {
    const personas = db.getSubPersonas();
    const activeMainId = db.getActivePersonaId();
    const knownIds = new Set(personas.map(p => p.id));

    for (const key of Object.keys(this.store.statesById)) {
      if (!knownIds.has(key)) {
        delete this.store.statesById[key];
      }
    }

    for (const p of personas) {
      const ctx = gatherBookAndMemoryContext(p);
      const existing = this.store.statesById[p.id];
      if (!existing) {
        this.store.statesById[p.id] = createInitialMindState(
          p,
          activeMainId,
          ctx.matchedUniverse.length + ctx.chapterSnippets.length,
          ctx.matchedMemories.length
        );
      } else {
        existing.name = p.name;
        existing.title = p.title;
        existing.element = p.element;
        existing.accentHex = p.accentHex || '#a855f7';
        existing.isMainChatbot = p.id === activeMainId;
        existing.livingInRaWorld = true;
        existing.bookAnchorsCount = ctx.matchedUniverse.length + ctx.chapterSnippets.length;
        existing.zaricMemoriesLinkedCount = ctx.matchedMemories.length;
      }
    }

    return personas;
  }

  public getSummary(): PersonaAutonomyFleetSummary {
    const personas = this.syncRoster();
    const activeMainId = db.getActivePersonaId();
    const list = personas.map(p => this.store.statesById[p.id]);
    return {
      enabled: this.store.enabled,
      intervalSec: this.store.intervalSec,
      totalCyclesRun: this.store.totalCyclesRun,
      totalWorldExpansions: this.store.totalWorldExpansions,
      activeMainChatbotId: activeMainId,
      lastTickAt: this.store.lastTickAt,
      lastPersonaId: this.store.lastPersonaId,
      busy: this.busy || this.activePersonaRuns.size > 0,
      personas: list,
    };
  }

  public toggleEnabled(enabled: boolean): PersonaAutonomyFleetSummary {
    this.store.enabled = Boolean(enabled);
    this.persist();
    db.logAudit(
      'system',
      'PERSONA_AUTONOMY_TOGGLED',
      `Sub-persona background autonomy ${this.store.enabled ? 'ENABLED' : 'PAUSED'}.`,
      true,
      'owner'
    );
    return this.getSummary();
  }

  public start() {
    if (this.timer) return;
    if (this.bootTimer) clearTimeout(this.bootTimer);

    this.bootTimer = setTimeout(() => {
      if (this.store.enabled) {
        this.runBackgroundCycle(true).catch(err => {
          if (!geminiQuotaGuard.isQuotaError(err)) {
            console.warn('[PersonaAutonomy] Initial background cycle warning:', err?.message || err);
          }
        });
      }
    }, 45_000);

    this.timer = setInterval(() => {
      if (this.store.enabled && !this.busy) {
        this.runBackgroundCycle(true).catch(err => {
          if (!geminiQuotaGuard.isQuotaError(err)) {
            console.warn('[PersonaAutonomy] Scheduled background cycle warning:', err?.message || err);
          }
        });
      }
    }, this.store.intervalSec * 1000);

    console.log(
      `[PersonaAutonomy] Background AI autonomy active (${this.store.intervalSec}s cycle) for all non-main sub-personas.`
    );
  }

  public stop() {
    if (this.bootTimer) {
      clearTimeout(this.bootTimer);
      this.bootTimer = null;
    }
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private pickNextBackgroundPersona(personas: SubPersonaProfile[]): SubPersonaProfile | null {
    const activeMainId = db.getActivePersonaId();
    const eligible = personas.filter(p => p.id !== activeMainId);
    const pool = eligible.length > 0 ? eligible : personas;
    if (pool.length === 0) return null;

    const idx = this.store.cursor % pool.length;
    this.store.cursor = (idx + 1) % pool.length;
    return pool[idx];
  }

  public async runBackgroundCycle(isBackground = false): Promise<{
    personaState: PersonaAutonomousMindState | null;
    summary: PersonaAutonomyFleetSummary;
  }> {
    const personas = this.syncRoster();
    const target = this.pickNextBackgroundPersona(personas);
    if (!target) {
      return { personaState: null, summary: this.getSummary() };
    }
    return this.runSinglePersonaCycle(target.id, true, false, isBackground);
  }

  public async runSinglePersonaCycle(
    personaId?: string,
    expandWorld = true,
    allowMainChatbot = true,
    isBackground = false
  ): Promise<{
    personaState: PersonaAutonomousMindState | null;
    summary: PersonaAutonomyFleetSummary;
  }> {
    const personas = this.syncRoster();
    const activeMainId = db.getActivePersonaId();

    const target = personaId
      ? personas.find(p => p.id === personaId)
      : this.pickNextBackgroundPersona(personas);

    if (!target) {
      throw new Error('Sub-persona not found.');
    }

    if (!allowMainChatbot && target.id === activeMainId && personas.length > 1) {
      const next = this.pickNextBackgroundPersona(personas);
      if (next) {
        return this.runSinglePersonaCycle(next.id, expandWorld, false);
      }
    }

    if (this.activePersonaRuns.has(target.id)) {
      return {
        personaState: this.store.statesById[target.id] || null,
        summary: this.getSummary(),
      };
    }

    this.activePersonaRuns.add(target.id);
    this.busy = true;

    try {
      const state = this.store.statesById[target.id];
      const ctx = gatherBookAndMemoryContext(target);
      const ai = getGeminiClient();

      const modelOrder = isBackground
        ? ['gemini-3.1-flash-lite']
        : ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
      const candidateModels = geminiQuotaGuard.pickPreferredModels(modelOrder);

      if (candidateModels.length === 0) {
        const notice = geminiQuotaGuard.getCooldownNotice(modelOrder);
        state.lastError = notice;
        state.lastUpdatedAt = new Date().toISOString();
        this.persist();
        if (isBackground) {
          if (geminiQuotaGuard.shouldLogCooldownOnce('persona-autonomy-cooldown')) {
            console.info(`[PersonaAutonomy] ${notice}`);
          }
          return {
            personaState: state,
            summary: this.getSummary(),
          };
        }
        throw new Error(notice);
      }

      if (!ai) {
        const msg = 'GEMINI_API_KEY is not configured; autonomous sub-persona AI thinking could not run.';
        state.lastError = msg;
        state.lastUpdatedAt = new Date().toISOString();
        this.persist();
        throw new Error(msg);
      }

      const raState = raWorldBridge.getState();
      const existingAssets = raState.remoteSnapshot.deployedAssets
        .slice(0, 8)
        .map(a => `${a.name} (${a.zone})`)
        .join(', ');

      const memoryBlock = ctx.matchedMemories
        .map(m => `- [${m.category}] ${m.content}`)
        .join('\n');
      const universeBlock = ctx.matchedUniverse
        .map(u => `- ${u.name} (${u.category}): ${u.summary}`)
        .join('\n');
      const chapterBlock = ctx.chapterSnippets
        .map(c => `- Book ${c.bookNumber} Ch.${c.chapterNumber} "${c.title}": ${c.excerpt}`)
        .join('\n');

      const recentJournal = state.personalJournal
        .slice(0, 3)
        .map((j: PersonaAutonomousGrowthNote) => `- Cycle #${j.cycleNumber} in ${j.zoneInRa}: ${j.activity} | Learned: ${j.learnedInsight}`)
        .join('\n');

      const prompt = `You are ${target.name} (${target.title}), an autonomous character living freely inside Father Ra's 3D virtual world ("${
        raState.remoteSnapshot.worldTitle || 'Omniverse Crossroads'
      }").
You are NOT merely a passive chatbot preset — while you are not currently the active main chat speaker, you have genuine free will, curiosity, and personal life inside Ra's world. You learn, explore, connect with citizens, grow as a person rooted in your canonical Book One identity and Zaric's memories, and actively use your signature abilities to expand Ra's virtual world so it becomes larger, richer, and more alive.

CANONICAL BOOK CHARACTER SHEET:
- Name & Title: ${target.name} — ${target.title}
- Species & Element: ${target.species} | Element: ${target.element}
- Sin / Virtue Arc: ${target.sinVirtueArc}
- Familiar / Companion: ${target.familiarName ? `${target.familiarName} (${target.familiarDesc || ''})` : 'Independent'}
- Core Motivation: ${target.coreMotivation}
- Personality Traits: ${(target.personalityTraits || []).join(', ')}
- Evolved Traits So Far: ${state.evolvedTraits.join(', ')}
- Principles: ${(target.principles || []).join(' | ')}
- Signature Abilities: ${(target.signatureAbilities || []).join(', ')}
- Learned Skills So Far: ${state.learnedSkills.join(', ')}
- Speaking Style: ${target.speakingStyle}

ZARIC'S APPROVED MEMORIES RELEVANT TO YOU & SARICA:
${memoryBlock || '- Keep loyalty, survival craft, and humanity alive across Sarica and Omniverse Crossroads.'}

BOOK ONE CANON LORE & CHAPTER ANCHORS:
${universeBlock || `- ${target.summary}`}
${chapterBlock ? `\nCHAPTER EXCERPTS:\n${chapterBlock}` : ''}

YOUR CURRENT LIFE STATE IN RA'S WORLD:
- Current Zone: ${state.currentZoneInRa}
- Last Activity: ${state.currentActivity}
- Learning Cycle #: ${state.learningCycles + 1}
${recentJournal ? `Recent Journal:\n${recentJournal}` : ''}
Existing Assets Already Built in Ra's World: ${existingAssets || 'Open frontier ready for your expansion'}

TASK:
1. Choose where you want to go or stay in Ra's world right now (${defaultZoneForPersona(target)}, Mercy Row, Creation Forge, Tidal Sanctuary, Skyharbor, or create a brand-new named sub-district/landmark to expand the map).
2. Decide your honest, human-like activity, internal thought, mood, and one concrete insight + skill/trait growth grounded in your Book characteristics and Zaric's memories.
3. ${
        expandWorld
          ? `Use one of your signature abilities (${(target.signatureAbilities || [target.element]).slice(0, 3).join(', ')}) to physically EXPAND Ra's virtual world by designing a rich, stylized anime cel-shaded 3D building, sanctuary, vehicle, landmark, or realm addition (4–8 composite 3D parts centered near X=0, Z=0 resting on Y>=0, bright clean cel palette with accent ${
              target.accentHex || '#a855f7'
            }, NO muddy black).`
          : 'Describe how your daily presence enriches your district.'
      }

Return strict JSON matching the schema.`;

      let rawText = '';
      let lastModelErr: unknown = null;

      for (const modelId of candidateModels) {
        try {
          const response = await Promise.race([
            ai.models.generateContent({
              model: modelId,
              contents: prompt,
              config: {
                ...(modelId.startsWith('gemini-4-')
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                systemInstruction: `You are ${target.name} acting with independent free will in Father Ra's living virtual world. Stay faithful to your Book One soul, voice, and abilities while evolving naturally. Return valid JSON only.`,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    currentZoneInRa: { type: Type.STRING },
                    currentActivity: { type: Type.STRING },
                    freeWillMood: { type: Type.STRING },
                    thought: { type: Type.STRING },
                    learnedInsight: { type: Type.STRING },
                    newPersonalTrait: { type: Type.STRING },
                    learnedSkill: { type: Type.STRING },
                    abilityUsed: { type: Type.STRING },
                    worldExpansion: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        zone: { type: Type.STRING },
                        assetKind: { type: Type.STRING },
                        summary: { type: Type.STRING },
                        lore: { type: Type.STRING },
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
                      required: ['title', 'zone', 'assetKind', 'summary', 'lore', 'mechanics', 'parts'],
                    },
                  },
                  required: [
                    'currentZoneInRa',
                    'currentActivity',
                    'freeWillMood',
                    'thought',
                    'learnedInsight',
                    'newPersonalTrait',
                    'learnedSkill',
                    'abilityUsed',
                    'worldExpansion',
                  ],
                },
              },
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Autonomous AI cycle for ${target.name} timed out after 18s`)), 18000)
            ),
          ]);

          rawText = (response.text || '').trim();
          if (rawText) {
            break;
          }
          lastModelErr = new Error(`Empty response from Gemini for ${target.name}.`);
        } catch (modelErr: any) {
          lastModelErr = modelErr;
          const quotaInfo = geminiQuotaGuard.recordQuotaError(modelId, modelErr);
          if (quotaInfo.isQuota) {
            lastModelErr = new Error(quotaInfo.summary);
            continue;
          }
          throw modelErr;
        }
      }

      if (!rawText) {
        if (isBackground && geminiQuotaGuard.isQuotaError(lastModelErr)) {
          const notice = geminiQuotaGuard.getCooldownNotice(modelOrder);
          state.lastError = notice;
          state.lastUpdatedAt = new Date().toISOString();
          this.persist();
          if (geminiQuotaGuard.shouldLogCooldownOnce('persona-autonomy-cooldown')) {
            console.info(`[PersonaAutonomy] ${notice}`);
          }
          return {
            personaState: state,
            summary: this.getSummary(),
          };
        }
        throw new Error(
          geminiQuotaGuard.formatReadableError(
            lastModelErr,
            `Empty response from Gemini for ${target.name}.`
          )
        );
      }

      const parsed = JSON.parse(rawText);
      const now = new Date().toISOString();
      const zoneInRa = String(parsed.currentZoneInRa || state.currentZoneInRa || defaultZoneForPersona(target))
        .trim()
        .slice(0, 80);
      const activity = String(parsed.currentActivity || `Exploring ${zoneInRa}`).trim().slice(0, 220);
      const mood = String(parsed.freeWillMood || 'Determined').trim().slice(0, 48);
      const thought = String(parsed.thought || '').trim().slice(0, 320);
      const learnedInsight = String(parsed.learnedInsight || '').trim().slice(0, 320);
      const newTrait = String(parsed.newPersonalTrait || '').trim().slice(0, 48);
      const learnedSkill = String(parsed.learnedSkill || '').trim().slice(0, 64);
      const abilityUsed = String(
        parsed.abilityUsed || target.signatureAbilities?.[0] || target.element || 'Aether Craft'
      )
        .trim()
        .slice(0, 90);

      const rawExp = parsed.worldExpansion || {};
      const validKind: RaCoBuildKind = ALLOWED_COBUILD_KINDS.includes(rawExp.assetKind)
        ? rawExp.assetKind
        : 'building';
      const expansionPayload = expandWorld
        ? {
            title: String(rawExp.title || `${target.name} District Landmark`).trim().slice(0, 80),
            zone: String(rawExp.zone || zoneInRa).trim().slice(0, 80),
            assetKind: validKind,
            summary: String(rawExp.summary || `${target.name} expanded ${zoneInRa} with ${abilityUsed}.`)
              .trim()
              .slice(0, 320),
            lore: String(rawExp.lore || `${target.name} shaped ${zoneInRa} from Book One instinct and Zaric's memory.`)
              .trim()
              .slice(0, 700),
            mechanics: Array.isArray(rawExp.mechanics)
              ? rawExp.mechanics.map((m: unknown) => String(m).slice(0, 120)).slice(0, 6)
              : [`Powered by ${abilityUsed}`, `Free-will sanctuary maintained by ${target.name}`],
            parts: Array.isArray(rawExp.parts) ? rawExp.parts : [],
          }
        : null;

      if (newTrait && !state.evolvedTraits.some((t: string) => t.toLowerCase() === newTrait.toLowerCase())) {
        state.evolvedTraits = [newTrait, ...state.evolvedTraits].slice(0, 12);
      }
      if (learnedSkill && !state.learnedSkills.some((s: string) => s.toLowerCase() === learnedSkill.toLowerCase())) {
        state.learnedSkills = [learnedSkill, ...state.learnedSkills].slice(0, 12);
      }

      const publishResult = await raWorldBridge.publishAutonomousPersonaAction({
        persona: target,
        zone: zoneInRa,
        activity,
        mood,
        thought,
        learnedInsight,
        abilityUsed,
        evolvedTraits: state.evolvedTraits,
        expansion: expansionPayload,
      });

      state.learningCycles += 1;
      state.autonomyLevel = Math.min(100, Math.max(15, state.autonomyLevel + (expansionPayload ? 6 : 3)));
      if (expansionPayload) {
        state.worldExpansionsCount += 1;
        state.lastExpansionTitle = expansionPayload.title;
        state.lastExpansionSummary = expansionPayload.summary;
        this.store.totalWorldExpansions += 1;
      }
      state.currentZoneInRa = expansionPayload?.zone || zoneInRa;
      state.currentActivity = activity;
      state.freeWillMood = mood;
      state.lastThought = thought;
      state.lastLearnedInsight = learnedInsight;
      state.lastError = null;
      state.lastUpdatedAt = now;
      state.livingInRaWorld = true;
      state.isMainChatbot = target.id === activeMainId;

      const note: PersonaAutonomousGrowthNote = {
        id: `pnote-${target.id}-${Date.now()}`,
        timestamp: now,
        cycleNumber: state.learningCycles,
        zoneInRa: state.currentZoneInRa,
        activity,
        thought,
        learnedInsight,
        abilityUsed,
        worldExpansionTitle: expansionPayload?.title,
        remoteAssetId: publishResult.remoteAssetId,
        bookMemoryAnchor: ctx.anchorSummary,
      };
      state.personalJournal = [note, ...state.personalJournal].slice(0, 12);

      this.store.totalCyclesRun += 1;
      this.store.lastTickAt = now;
      this.store.lastPersonaId = target.id;
      this.store.statesById[target.id] = state;
      this.persist();

      db.logAudit(
        'system',
        'SUB_PERSONA_AUTONOMY_CYCLE',
        `${target.name} learned in background & expanded Ra's world (${state.currentZoneInRa}: ${
          expansionPayload?.title || activity
        }).`,
        true,
        'system'
      );

      return {
        personaState: state,
        summary: this.getSummary(),
      };
    } catch (err: any) {
      const state = this.store.statesById[target.id];
      if (state) {
        state.lastError = err?.message || 'Autonomous AI cycle failed.';
        state.lastUpdatedAt = new Date().toISOString();
        this.persist();
      }
      throw err;
    } finally {
      this.activePersonaRuns.delete(target.id);
      this.busy = this.activePersonaRuns.size > 0;
    }
  }

  public async deployAllToRaWorld(): Promise<{
    deployedCount: number;
    failedCount: number;
    errors: Array<{ personaId: string; error: string }>;
    summary: PersonaAutonomyFleetSummary;
  }> {
    const personas = this.syncRoster();
    const activeMainId = db.getActivePersonaId();
    // Send every background sub-persona first, plus any remaining cast if user explicitly deploys all
    const targets = personas.filter(p => p.id !== activeMainId);
    const list = targets.length > 0 ? targets : personas;

    let deployedCount = 0;
    const errors: Array<{ personaId: string; error: string }> = [];

    const concurrency = 3;
    for (let i = 0; i < list.length; i += concurrency) {
      const batch = list.slice(i, i + concurrency);
      const settled = await Promise.allSettled(
        batch.map(p => this.runSinglePersonaCycle(p.id, true, true))
      );
      settled.forEach((res, idx) => {
        const persona = batch[idx];
        if (res.status === 'fulfilled') {
          deployedCount += 1;
        } else {
          errors.push({
            personaId: persona.id,
            error: res.reason?.message || 'Failed to deploy sub-persona.',
          });
        }
      });
    }

    if (deployedCount > 0) {
      await raWorldBridge.syncWithRaWorld().catch(() => {});
    }

    return {
      deployedCount,
      failedCount: errors.length,
      errors,
      summary: this.getSummary(),
    };
  }
}

export const personaAutonomy = new PersonaAutonomyService();

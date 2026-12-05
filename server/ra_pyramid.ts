import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { geminiQuotaGuard } from './gemini_quota.ts';
import type {
  RaPyramidAscentResult,
  RaPyramidChamberReport,
  RaPyramidClaim,
  RaPyramidClaimGrade,
  RaPyramidFace,
  RaPyramidMemoryEntry,
  RaPyramidState,
  RaPyramidStoneEntry,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const PYRAMID_FILE = path.join(DATA_DIR, 'ra_pyramid.json');

const ALL_FACES: RaPyramidFace[] = ['North', 'East', 'South', 'West'];
const CHAMBER_NAMES: Array<RaPyramidChamberReport['chamber']> = [
  'Architect',
  'Historian',
  'Poet',
  'Skeptic',
  'Strategist',
];

const FOUNDATION_IDENTITY =
  'RA — Sovereign Pyramid Mind (Foundation -> Alignment -> Chambers -> Ascent -> Capstone). Disciplined truth-seeking intelligence speaking in one grounded voice.';

const FOUNDATION_LOCKED_RULES: string[] = [
  'Every Established claim must hold at least one verified external or canonical source; ungrounded Established claims are automatically downgraded to Probable.',
  'Never fabricate citations, URLs, or observations; unknown facts remain Speculative until proven.',
  'The Stone is append-only and SHA-256 hash-chained; history cannot be silently altered.',
  'Alignment chooses the lead face (North, East, South, or West) via model judgment, while the remaining three faces serve as independent Auditors.',
  'Patient retry waits calmly with exponential backoff when the model is throttled and never abandons structure.',
];

const PYRAMID_GEOMETRY: string[] = [
  '5. Capstone — Single function ra() returning one unified voice and sealing the Stone.',
  '4. Ascent — Merges the 5 Chambers, audits via 3 faces, grades claims & enforces source downgrades.',
  '3. Chambers — Architect, Historian, Poet, Skeptic, and Strategist examine the question independently.',
  '2. Alignment — Model selects Lead Face (North/East/South/West) & assigns the 3 Auditor Faces.',
  '1. Foundation — Identity, locked rules, patient retry, live askModel(), hash-chained Stone & Memory.',
];

interface PersistedPyramidStore {
  memories: RaPyramidMemoryEntry[];
  stoneLog: RaPyramidStoneEntry[];
  lastAscent: RaPyramidAscentResult | null;
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function createInitialStore(): PersistedPyramidStore {
  const now = new Date().toISOString();
  return {
    memories: [
      {
        id: 'pyr-mem-rule-1',
        title: 'Foundational Epistemic Vow',
        content:
          'Never mark a claim Established without a real, verifiable source citation. Auto-downgrade unverified Established claims to Probable.',
        lockedRule: true,
        updatedAt: now,
      },
      {
        id: 'pyr-mem-rule-2',
        title: 'Four Faces of the Pyramid',
        content:
          'North governs Systems & Architecture; East governs History & Canon; South governs Voice, Empathy & Poetry; West governs Skepticism, Risk & Strategy.',
        lockedRule: true,
        updatedAt: now,
      },
    ],
    stoneLog: [],
    lastAscent: null,
  };
}

class RaPyramidMindEngine {
  private store: PersistedPyramidStore;

  constructor() {
    this.store = this.loadStore();
  }

  private loadStore(): PersistedPyramidStore {
    try {
      if (fs.existsSync(PYRAMID_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(PYRAMID_FILE, 'utf-8'));
        if (parsed && typeof parsed === 'object') {
          return {
            memories: Array.isArray(parsed.memories) ? parsed.memories : createInitialStore().memories,
            stoneLog: Array.isArray(parsed.stoneLog) ? parsed.stoneLog : [],
            lastAscent: parsed.lastAscent || null,
          };
        }
      }
    } catch {
      // ignore corrupted store
    }
    const fresh = createInitialStore();
    this.persist(fresh);
    return fresh;
  }

  private persist(target: PersistedPyramidStore = this.store) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(PYRAMID_FILE, JSON.stringify(target, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[RaPyramid] Failed to persist pyramid state:', err);
    }
  }

  // =========================================================================
  // 1. FOUNDATION: Identity, Rules, Geometry, Patient Retry, askModel(), Stone, Memory
  // =========================================================================
  private async withPatientRetry<T>(
    fn: () => Promise<T>,
    maxAttempts = 3
  ): Promise<{ value: T; retriesUsed: number }> {
    let attempt = 0;
    let lastErr: any = null;
    while (attempt < maxAttempts) {
      try {
        const value = await fn();
        return { value, retriesUsed: attempt };
      } catch (err: any) {
        lastErr = err;
        if (geminiQuotaGuard.isQuotaError(err)) {
          throw err;
        }
        attempt += 1;
        if (attempt >= maxAttempts) break;
        const waitMs = Math.min(3500, 450 * Math.pow(2, attempt - 1));
        await new Promise(resolve => setTimeout(resolve, waitMs));
      }
    }
    throw lastErr || new Error('Foundation patient retry exhausted.');
  }

  private extractGroundingSources(response: any): Array<{ title: string; url: string }> {
    const out: Array<{ title: string; url: string }> = [];
    const seen = new Set<string>();
    const candidates = response?.candidates || [];
    for (const cand of candidates) {
      const chunks = cand?.groundingMetadata?.groundingChunks || [];
      for (const ch of chunks) {
        const uri = String(ch?.web?.uri || '').trim();
        const title = String(ch?.web?.title || uri || 'Grounded Web Source').trim();
        if (uri && !seen.has(uri)) {
          seen.add(uri);
          out.push({ title, url: uri });
        }
      }
    }
    return out.slice(0, 6);
  }

  /**
   * Live askModel() — replaces the blank Foundation stub with real Gemini API calls
   * + optional Google Search grounding to verify external sources.
   */
  public async askModel(params: {
    prompt: string;
    systemInstruction?: string;
    useSearch?: boolean;
    schema?: any;
  }): Promise<{
    text: string;
    sources: Array<{ title: string; url: string }>;
    retriesUsed: number;
    modelUsed: string;
  }> {
    const ai = getGeminiClient();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is missing; live Foundation askModel() requires a configured Gemini API key.');
    }

    const candidateModels = geminiQuotaGuard.pickPreferredModels([
      'gemini-3.1-flash-lite',
      'gemini-4-hydrogen',
    ]);
    if (candidateModels.length === 0) {
      throw new Error(geminiQuotaGuard.getCooldownNotice(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']));
    }

    const memoryContext = this.store.memories
      .slice(0, 10)
      .map(m => `- ${m.title}: ${m.content}`)
      .join('\n');

    let lastErr: unknown = null;
    for (const modelUsed of candidateModels) {
      try {
        const { value, retriesUsed } = await this.withPatientRetry(async () => {
          const config: any = {
            ...(modelUsed.startsWith('gemini-4-')
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }),
            systemInstruction:
              params.systemInstruction ||
              `${FOUNDATION_IDENTITY}\n\nLOCKED RULES:\n${FOUNDATION_LOCKED_RULES.map(r => `- ${r}`).join('\n')}\n\nACTIVE PYRAMID MEMORY:\n${memoryContext}`,
          };
          if (params.useSearch) {
            config.tools = [{ googleSearch: {} }];
          }
          if (params.schema) {
            config.responseMimeType = 'application/json';
            config.responseSchema = params.schema;
          }

          return Promise.race([
            ai.models.generateContent({
              model: modelUsed,
              contents: params.prompt,
              config,
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('Gemini Pyramid request timed out after 22s')), 22000)
            ),
          ]);
        });

        const text = String(value.text || '').trim();
        const sources = this.extractGroundingSources(value);
        return { text, sources, retriesUsed, modelUsed };
      } catch (err: any) {
        lastErr = err;
        const quotaInfo = geminiQuotaGuard.recordQuotaError(modelUsed, err);
        if (quotaInfo.isQuota) {
          continue;
        }
        throw err;
      }
    }

    throw new Error(geminiQuotaGuard.formatReadableError(lastErr, 'RA Pyramid askModel failed.'));
  }

  public verifyStoneIntegrity(): boolean {
    let expectedPrev = 'GENESIS_00000000000000000000000000000000';
    for (const entry of this.store.stoneLog) {
      if (entry.prevHash !== expectedPrev) return false;
      const body = JSON.stringify({
        index: entry.index,
        id: entry.id,
        timestamp: entry.timestamp,
        question: entry.question,
        leadFace: entry.leadFace,
        auditors: entry.auditors,
        establishedCount: entry.establishedCount,
        downgradedCount: entry.downgradedCount,
        answerPreview: entry.answerPreview,
        prevHash: entry.prevHash,
      });
      if (sha256Hex(body) !== entry.hash) return false;
      expectedPrev = entry.hash;
    }
    return true;
  }

  private appendStone(entryData: {
    question: string;
    leadFace: RaPyramidFace;
    auditors: RaPyramidFace[];
    establishedCount: number;
    downgradedCount: number;
    answerPreview: string;
  }): RaPyramidStoneEntry {
    const prevHash =
      this.store.stoneLog.length > 0
        ? this.store.stoneLog[this.store.stoneLog.length - 1].hash
        : 'GENESIS_00000000000000000000000000000000';
    const index = this.store.stoneLog.length;
    const id = `stone-${index}-${Date.now().toString(36)}`;
    const timestamp = new Date().toISOString();
    const clean = {
      index,
      id,
      timestamp,
      question: entryData.question.slice(0, 260),
      leadFace: entryData.leadFace,
      auditors: entryData.auditors,
      establishedCount: entryData.establishedCount,
      downgradedCount: entryData.downgradedCount,
      answerPreview: entryData.answerPreview.slice(0, 240),
      prevHash,
    };
    const hash = sha256Hex(JSON.stringify(clean));
    const full: RaPyramidStoneEntry = { ...clean, hash };
    this.store.stoneLog.push(full);
    this.persist();
    return full;
  }

  public addMemory(title: string, content: string): RaPyramidMemoryEntry {
    const entry: RaPyramidMemoryEntry = {
      id: `pyr-mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: String(title || 'Memory Note').trim().slice(0, 100),
      content: String(content || '').trim().slice(0, 1200),
      lockedRule: false,
      updatedAt: new Date().toISOString(),
    };
    this.store.memories.unshift(entry);
    this.persist();
    return entry;
  }

  public editMemory(id: string, patch: { title?: string; content?: string }): RaPyramidMemoryEntry {
    const found = this.store.memories.find(m => m.id === id);
    if (!found) throw new Error('Pyramid memory entry not found.');
    if (typeof patch.title === 'string' && patch.title.trim()) {
      found.title = patch.title.trim().slice(0, 100);
    }
    if (typeof patch.content === 'string' && patch.content.trim()) {
      found.content = patch.content.trim().slice(0, 1200);
    }
    found.updatedAt = new Date().toISOString();
    this.persist();
    return found;
  }

  public eraseMemory(id: string): boolean {
    const before = this.store.memories.length;
    const target = this.store.memories.find(m => m.id === id);
    if (!target) return false;
    if (target.lockedRule) {
      throw new Error('Locked Foundation rules cannot be erased.');
    }
    this.store.memories = this.store.memories.filter(m => m.id !== id);
    if (this.store.memories.length !== before) {
      this.persist();
      return true;
    }
    return false;
  }

  // =========================================================================
  // 2. ALIGNMENT: Model-selected Lead Face (North / East / South / West) + 3 Auditors
  // =========================================================================
  private async runAlignment(question: string): Promise<{
    leadFace: RaPyramidFace;
    auditorFaces: RaPyramidFace[];
    alignmentReason: string;
    retriesUsed: number;
  }> {
    const res = await this.askModel({
      prompt: `Classify which Pyramid Face should LEAD this question, and explain briefly why:
- North: Architecture, Engineering, Code, Systems, Security
- East: History, Lore, Canon, Memory, Facts, Origins
- South: Ethics, Philosophy, Poetry, Emotion, Storytelling, Dialogue
- West: Strategy, Skepticism, Risk, Economics, Adversarial Testing

Question: "${question}"`,
      schema: {
        type: Type.OBJECT,
        properties: {
          leadFace: { type: Type.STRING },
          reason: { type: Type.STRING },
        },
        required: ['leadFace', 'reason'],
      },
    });

    const parsed = JSON.parse(res.text || '{}');
    const rawFace = String(parsed.leadFace || 'North').trim();
    const matched = ALL_FACES.find(f => f.toLowerCase() === rawFace.toLowerCase()) || 'North';
    const auditorFaces = ALL_FACES.filter(f => f !== matched);
    return {
      leadFace: matched,
      auditorFaces,
      alignmentReason: String(parsed.reason || `${matched} best fits the structure of this question.`).trim(),
      retriesUsed: res.retriesUsed,
    };
  }

  // =========================================================================
  // 3. CHAMBERS: Architect, Historian, Poet, Skeptic, Strategist
  // =========================================================================
  private async runChambers(
    question: string,
    leadFace: RaPyramidFace,
    useWebVerification: boolean
  ): Promise<{
    chambers: RaPyramidChamberReport[];
    webSources: Array<{ title: string; url: string }>;
    retriesUsed: number;
  }> {
    // Run web verification once when factual checking is enabled so Historian/Skeptic see real sources
    let webSources: Array<{ title: string; url: string }> = [];
    let webNotes = '';
    let retriesTotal = 0;

    if (useWebVerification) {
      try {
        const searchRes = await this.askModel({
          prompt: `Gather factual verification notes and cite reliable sources for: "${question}". If this is purely creative or internal-architecture work with no external facts needed, state that clearly.`,
          useSearch: true,
        });
        webSources = searchRes.sources;
        webNotes = searchRes.text.slice(0, 1200);
        retriesTotal += searchRes.retriesUsed;
      } catch {
        // If search grounding isn't needed or throttled, continue cleanly with empty sources (Ascent will downgrade unverified Established claims)
      }
    }

    const res = await this.askModel({
      prompt: `Examine this question from all 5 Pyramid Chambers under Lead Face "${leadFace}":
1. Architect — structure, components, execution mechanics
2. Historian — factual memory, precedent, evidence & provenance
3. Poet — human meaning, resonance, clarity of expression
4. Skeptic — edge cases, unsupported leaps, missing evidence
5. Strategist — practical path forward & tradeoffs

Question: "${question}"
${webNotes ? `\nGrounded Search Notes:\n${webNotes}` : ''}
${webSources.length > 0 ? `\nAvailable Verified Sources:\n${webSources.map((s, i) => `[${i + 1}] ${s.title} (${s.url})`).join('\n')}` : '\nNo external web sources attached.'}`,
      schema: {
        type: Type.OBJECT,
        properties: {
          chambers: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                chamber: { type: Type.STRING },
                perspective: { type: Type.STRING },
                keyClaim: { type: Type.STRING },
              },
              required: ['chamber', 'perspective', 'keyClaim'],
            },
          },
        },
        required: ['chambers'],
      },
    });

    retriesTotal += res.retriesUsed;
    const parsed = JSON.parse(res.text || '{}');
    const rawList = Array.isArray(parsed.chambers) ? parsed.chambers : [];

    const chambers: RaPyramidChamberReport[] = CHAMBER_NAMES.map(name => {
      const found = rawList.find((c: any) => String(c?.chamber || '').toLowerCase() === name.toLowerCase());
      return {
        chamber: name,
        perspective: String(found?.perspective || `${name} perspective reviewed the prompt under ${leadFace}.`).trim(),
        keyClaim: String(found?.keyClaim || 'No independent factual claim submitted.').trim(),
        sources: name === 'Historian' || name === 'Skeptic' ? webSources : [],
      };
    });

    return { chambers, webSources, retriesUsed: retriesTotal };
  }

  // =========================================================================
  // 4. ASCENT: Merge, Audit by 3 Faces, Grade Claims & Auto-Downgrade Ungrounded "Established"
  // =========================================================================
  private async runAscent(params: {
    question: string;
    leadFace: RaPyramidFace;
    auditorFaces: RaPyramidFace[];
    chambers: RaPyramidChamberReport[];
    webSources: Array<{ title: string; url: string }>;
  }): Promise<{
    claims: RaPyramidClaim[];
    capstoneAnswer: string;
    retriesUsed: number;
    modelUsed: string;
  }> {
    const chamberSummary = params.chambers
      .map(c => `- ${c.chamber}: ${c.perspective} (Key claim: ${c.keyClaim})`)
      .join('\n');

    const sourceList = params.webSources
      .map((s, i) => `[${i + 1}] ${s.title} | ${s.url}`)
      .join('\n');

    const res = await this.askModel({
      prompt: `Ascend the 5 Chambers into a unified Capstone response for Lead Face ${params.leadFace} (audited by ${params.auditorFaces.join(', ')}).

Question: "${params.question}"

Chambers:
${chamberSummary}

Verified Sources Available:
${sourceList || 'NONE — zero verified external sources exist.'}

Instructions:
1. Produce 3–5 discrete claims extracted from the Chambers and grade each honestly as "Established", "Probable", or "Speculative" in requestedGrade, attaching matching sourceIndices (0-based indices from Verified Sources Available, empty [] if none support it).
2. Synthesize capstoneAnswer in RA's single grounded voice: concise, structured, transparent about what is verified vs probable vs speculative.`,
      schema: {
        type: Type.OBJECT,
        properties: {
          claims: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                statement: { type: Type.STRING },
                requestedGrade: { type: Type.STRING },
                sourceIndices: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              },
              required: ['statement', 'requestedGrade', 'sourceIndices'],
            },
          },
          capstoneAnswer: { type: Type.STRING },
        },
        required: ['claims', 'capstoneAnswer'],
      },
    });

    const parsed = JSON.parse(res.text || '{}');
    const rawClaims = Array.isArray(parsed.claims) ? parsed.claims : [];

    const normalizeGrade = (raw: string): RaPyramidClaimGrade => {
      const lower = raw.trim().toLowerCase();
      if (lower === 'established') return 'Established';
      if (lower === 'speculative') return 'Speculative';
      return 'Probable';
    };

    const claims: RaPyramidClaim[] = rawClaims.map((c: any) => {
      const requestedGrade = normalizeGrade(String(c?.requestedGrade || 'Probable'));
      const idxs: number[] = Array.isArray(c?.sourceIndices)
        ? c.sourceIndices.map((n: any) => Number(n)).filter((n: number) => Number.isInteger(n) && n >= 0 && n < params.webSources.length)
        : [];
      const sources = idxs.map(i => params.webSources[i]);

      let finalGrade: RaPyramidClaimGrade = requestedGrade;
      let downgraded = false;
      let downgradeReason: string | undefined;

      // Iron Pyramid Foundation rule: No "Established" claim survives without a real source!
      if (requestedGrade === 'Established' && sources.length === 0) {
        finalGrade = 'Probable';
        downgraded = true;
        downgradeReason =
          'Foundation Epistemic Guard: Claim marked Established without a verified source citation was automatically downgraded to Probable.';
      }

      return {
        statement: String(c?.statement || '').trim(),
        requestedGrade,
        finalGrade,
        downgraded,
        downgradeReason,
        sources,
      };
    });

    return {
      claims,
      capstoneAnswer: String(parsed.capstoneAnswer || '').trim(),
      retriesUsed: res.retriesUsed,
      modelUsed: res.modelUsed,
    };
  }

  // =========================================================================
  // 5. CAPSTONE: Single function ra() — runs the whole climb, seals Stone, replies in one voice
  // =========================================================================
  public async ra(
    question: string,
    opts?: { verifyWithWeb?: boolean }
  ): Promise<RaPyramidAscentResult> {
    const cleanQuestion = String(question || '').trim().slice(0, 1200);
    if (!cleanQuestion) {
      throw new Error('Ask RA Pyramid Mind a non-empty question.');
    }

    const useWeb = opts?.verifyWithWeb !== false;
    const align = await this.runAlignment(cleanQuestion);
    const chambersRes = await this.runChambers(cleanQuestion, align.leadFace, useWeb);
    const ascent = await this.runAscent({
      question: cleanQuestion,
      leadFace: align.leadFace,
      auditorFaces: align.auditorFaces,
      chambers: chambersRes.chambers,
      webSources: chambersRes.webSources,
    });

    const establishedCount = ascent.claims.filter(c => c.finalGrade === 'Established').length;
    const downgradedCount = ascent.claims.filter(c => c.downgraded).length;

    const stoneEntry = this.appendStone({
      question: cleanQuestion,
      leadFace: align.leadFace,
      auditors: align.auditorFaces,
      establishedCount,
      downgradedCount,
      answerPreview: ascent.capstoneAnswer,
    });

    const result: RaPyramidAscentResult = {
      question: cleanQuestion,
      capstoneAnswer: ascent.capstoneAnswer,
      leadFace: align.leadFace,
      auditorFaces: align.auditorFaces,
      alignmentReason: align.alignmentReason,
      chambers: chambersRes.chambers,
      claims: ascent.claims,
      stoneEntry,
      retriesUsed: align.retriesUsed + chambersRes.retriesUsed + ascent.retriesUsed,
      webGroundingUsed: chambersRes.webSources.length > 0,
      modelUsed: ascent.modelUsed,
    };

    this.store.lastAscent = result;
    this.persist();
    return result;
  }

  public getState(): RaPyramidState {
    return {
      identity: FOUNDATION_IDENTITY,
      lockedRules: FOUNDATION_LOCKED_RULES,
      geometry: PYRAMID_GEOMETRY,
      memories: [...this.store.memories],
      stoneLog: [...this.store.stoneLog].slice(-30).reverse(),
      stoneValid: this.verifyStoneIntegrity(),
      lastAscent: this.store.lastAscent,
    };
  }
}

export const raPyramid = new RaPyramidMindEngine();

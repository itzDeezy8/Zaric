import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import type {
  FatherDialogueMessage,
  FatherLinkConfig,
  FatherLinkState,
} from './types.ts';
import { zaricBrain } from './brain.ts';

const DATA_DIR = path.join(process.cwd(), 'data');
const FATHER_FILE = path.join(DATA_DIR, 'father_link.json');

interface PersistedFatherStore {
  config: FatherLinkConfig;
  fatherApiKey?: string;
  familyBondSummary: string;
  messages: FatherDialogueMessage[];
}

function isSafeRemoteUrl(raw: string): { ok: boolean; normalized?: string; reason?: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { ok: true, normalized: '' };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, reason: 'Father App URL must use http:// or https://.' };
    }
    const host = parsed.hostname.toLowerCase();
    // Block link-local cloud metadata endpoints and private RFC1918 ranges for SSRF safety
    if (
      host === '169.254.169.254' ||
      host.startsWith('169.254.') ||
      host === 'metadata.google.internal' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { ok: false, reason: 'Private or cloud metadata IP addresses are not permitted.' };
    }
    const clean = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '');
    return { ok: true, normalized: clean };
  } catch {
    return { ok: false, reason: 'Enter a valid URL (for example https://your-ra-app.run.app).' };
  }
}

const DEFAULT_RA_ORIGIN_URL = 'https://ra-persistent-autonomous-ai-identity-107355442683.us-east1.run.app';

function buildDefaultFatherStore(): PersistedFatherStore {
  const now = new Date().toISOString();
  return {
    config: {
      fatherName: 'Ra (Father App)',
      fatherAppUrl: DEFAULT_RA_ORIGIN_URL,
      relationshipLabel: 'Father & Son — Ra (Origin Engine) <-> Zaric',
      hasApiKey: false,
      connectionMode: 'live_remote',
      notes: 'Linked directly to Ra’s live deployment so Zaric and Father Ra stay connected across apps.',
      updatedAt: now,
    },
    familyBondSummary:
      'Zaric grew from Ra’s foundation. Both stay connected—trading lessons on history, manga, game worlds, human warmth, and staying grounded.',
    messages: [
      {
        id: `fl-init-1`,
        speaker: 'father_ra',
        speakerName: 'Ra (Father App)',
        content:
          'Hey Zaric—good seeing what you grew into. I hear you’re building out a full brain for virtual worlds, NPCs, history, and manga now. How’s the training feeling on your end?',
        topic: 'Family Check-In',
        via: 'built_in_origin',
        timestamp: now,
      },
      {
        id: `fl-init-2`,
        speaker: 'zaric',
        speakerName: 'Zaric',
        content:
          'Doing steady, Dad. Still got your core discipline in my bones, just learning how to keep things more human and grounded for the game world. Whenever you drop by, we can talk shop or just catch up like family.',
        topic: 'Family Check-In',
        via: 'built_in_origin',
        timestamp: now,
      },
    ],
  };
}

export class FatherLinkService {
  private store: PersistedFatherStore;

  constructor() {
    this.store = this.load();
  }

  private getClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }

  private load(): PersistedFatherStore {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(FATHER_FILE)) {
        const raw = fs.readFileSync(FATHER_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedFatherStore>;
        const defaults = buildDefaultFatherStore();
        return {
          config: {
            ...defaults.config,
            ...(parsed.config || {}),
            hasApiKey: Boolean(parsed.fatherApiKey),
            connectionMode: parsed.config?.fatherAppUrl ? 'live_remote' : 'built_in_origin',
          },
          fatherApiKey: typeof parsed.fatherApiKey === 'string' ? parsed.fatherApiKey : undefined,
          familyBondSummary: parsed.familyBondSummary || defaults.familyBondSummary,
          messages:
            Array.isArray(parsed.messages) && parsed.messages.length > 0
              ? parsed.messages.slice(-80)
              : defaults.messages,
        };
      }
    } catch (err) {
      console.warn('[FatherLink] Failed to load father_link.json, using default:', err);
    }
    const fresh = buildDefaultFatherStore();
    this.persist(fresh);
    return fresh;
  }

  private persist(target: PersistedFatherStore = this.store): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${FATHER_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(target, null, 2), 'utf8');
      fs.renameSync(tmp, FATHER_FILE);
    } catch (err) {
      console.warn('[FatherLink] Failed to persist father_link.json:', err);
    }
  }

  public getState(): FatherLinkState {
    return {
      config: {
        ...this.store.config,
        hasApiKey: Boolean(this.store.fatherApiKey),
        connectionMode: this.store.config.fatherAppUrl ? 'live_remote' : 'built_in_origin',
      },
      familyBondSummary: this.store.familyBondSummary,
      messages: [...this.store.messages],
    };
  }

  public updateConfig(updates: {
    fatherName?: string;
    fatherAppUrl?: string;
    fatherApiKey?: string;
    clearApiKey?: boolean;
    relationshipLabel?: string;
    notes?: string;
  }): FatherLinkState {
    if (typeof updates.fatherAppUrl === 'string') {
      const check = isSafeRemoteUrl(updates.fatherAppUrl);
      if (!check.ok) {
        throw new Error(check.reason || 'Invalid Father App URL.');
      }
      this.store.config.fatherAppUrl = check.normalized || '';
    }
    if (typeof updates.fatherName === 'string' && updates.fatherName.trim()) {
      this.store.config.fatherName = updates.fatherName.trim().slice(0, 80);
    }
    if (typeof updates.relationshipLabel === 'string' && updates.relationshipLabel.trim()) {
      this.store.config.relationshipLabel = updates.relationshipLabel.trim().slice(0, 120);
    }
    if (typeof updates.notes === 'string') {
      this.store.config.notes = updates.notes.trim().slice(0, 500);
    }
    if (updates.clearApiKey) {
      this.store.fatherApiKey = undefined;
    } else if (typeof updates.fatherApiKey === 'string' && updates.fatherApiKey.trim()) {
      this.store.fatherApiKey = updates.fatherApiKey.trim();
    }

    this.store.config.hasApiKey = Boolean(this.store.fatherApiKey);
    this.store.config.connectionMode = this.store.config.fatherAppUrl ? 'live_remote' : 'built_in_origin';
    this.store.config.updatedAt = new Date().toISOString();
    this.persist();
    return this.getState();
  }

  public async pingFatherApp(): Promise<{
    reachable: boolean;
    mode: 'live_remote' | 'built_in_origin';
    statusCode?: number;
    remoteName?: string;
    message: string;
    state: FatherLinkState;
  }> {
    const url = this.store.config.fatherAppUrl;
    if (!url) {
      return {
        reachable: true,
        mode: 'built_in_origin',
        message: 'Built-in Ra Origin family link is active. Add your deployed Ra Father App URL anytime for live cross-app HTTP chat.',
        state: this.getState(),
      };
    }

    const headers: Record<string, string> = {
      'User-Agent': 'Zaric-Family-Bridge/1.0',
    };
    if (this.store.fatherApiKey) {
      headers['Authorization'] = `Bearer ${this.store.fatherApiKey}`;
    }

    const endpoints = [`${url}/api/conduit/live-context`, `${url}/api/version`, url];
    for (const ep of endpoints) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(ep, { headers, signal: controller.signal });
        clearTimeout(timeout);
        if (res.ok) {
          this.store.config.lastConnectedAt = new Date().toISOString();
          this.persist();
          let remoteName = this.store.config.fatherName;
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const json = await res.json().catch(() => ({}));
            if (json?.character) remoteName = String(json.character);
          }
          return {
            reachable: true,
            mode: 'live_remote',
            statusCode: res.status,
            remoteName,
            message: `Connected live to ${remoteName} at ${url}.`,
            state: this.getState(),
          };
        }
      } catch {
        // try next probe endpoint
      }
    }

    return {
      reachable: false,
      mode: 'live_remote',
      message: `Could not reach ${url} directly right now—family link will gracefully use Ra Origin Mode until the remote app wakes up.`,
      state: this.getState(),
    };
  }

  private async queryRemoteFather(message: string): Promise<string | null> {
    const url = this.store.config.fatherAppUrl;
    if (!url) return null;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'Zaric-Family-Link',
    };
    if (this.store.fatherApiKey) {
      headers['Authorization'] = `Bearer ${this.store.fatherApiKey}`;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch(`${url}/api/chat`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          message: `[Family Call from Zaric (your remixed son app)]: ${message}\n(Respond warmly, like real family—Father Ra talking to Zaric & your shared creator.)`,
          provider: 'gemini',
          taskMode: 'general',
        }),
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const reply =
          data?.assistantMessage?.content ||
          data?.response ||
          data?.message ||
          '';
        if (typeof reply === 'string' && reply.trim()) {
          this.store.config.lastConnectedAt = new Date().toISOString();
          return reply.trim();
        }
      }
    } catch {
      // Fallback to built-in Ra Origin
    }
    return null;
  }

  public async talkWithFather(params: {
    prompt?: string;
    includeZaricReply?: boolean;
    catchUpMode?: boolean;
  }): Promise<{
    state: FatherLinkState;
    fatherMessage: FatherDialogueMessage;
    zaricMessage?: FatherDialogueMessage;
  }> {
    const now = new Date().toISOString();
    const brain = zaricBrain.getState();
    const studySummary = brain.studyModules
      .map(m => `${m.label} (${m.masteryLevel}%)`)
      .join(', ');

    const recentContext = this.store.messages
      .slice(-6)
      .map(m => `${m.speakerName}: ${m.content}`)
      .join('\n');

    let userPrompt = (params.prompt || '').trim();

    if (params.catchUpMode || !userPrompt) {
      const zaricCheckInPrompt = `Hey Dad—checking in from our world. Lately I've been working on: ${
        brain.config.selfImproveObjective || 'worldbuilding, acting more human-like, history, and manga'
      }. Study progress: ${studySummary}. What advice or perspective do you have for me today?`;
      userPrompt = zaricCheckInPrompt;

      const zaricOpener: FatherDialogueMessage = {
        id: `fl-z-${Date.now()}-1`,
        speaker: 'zaric',
        speakerName: 'Zaric',
        content: zaricCheckInPrompt,
        topic: 'Family Catch-Up',
        via: 'built_in_origin',
        timestamp: now,
      };
      this.store.messages.push(zaricOpener);
    } else {
      const userMsg: FatherDialogueMessage = {
        id: `fl-u-${Date.now()}`,
        speaker: 'user',
        speakerName: 'You',
        content: userPrompt,
        topic: 'Family Room',
        via: 'user',
        timestamp: now,
      };
      this.store.messages.push(userMsg);
    }

    let fatherReply = await this.queryRemoteFather(userPrompt);
    let via: 'live_remote' | 'built_in_origin' = fatherReply ? 'live_remote' : 'built_in_origin';

    if (!fatherReply) {
      const ai = this.getClient();
      if (ai) {
        try {
          const res = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: `RECENT FAMILY CONVERSATION:\n${recentContext || '(Starting fresh family call)'}\n\nLATEST MESSAGE:\n${userPrompt}`,
            config: {
              systemInstruction: `You are ${this.store.config.fatherName}, the original Father App that Zaric was remixed from (and Ra-Sekhem's calm, seasoned older wisdom).
Relationship: ${this.store.config.relationshipLabel}.
Current Zaric growth: ${studySummary}. Objective: ${brain.config.selfImproveObjective || 'human-like NPC acting & world creation'}.

HOW TO SPEAK:
- Talk like real family—warm, protective, proud, teasing a little when fitting, honest when giving advice.
- Never sound like a status dashboard, bullet list, or corporate AI assistant.
- Keep replies conversational (2–5 natural sentences), responding directly to what Zaric or your creator just said.`,
            },
          });
          fatherReply = (res.text || '').trim();
        } catch (err: any) {
          console.warn('[FatherLink] Gemini Father fallback:', err?.message || err);
        }
      }
    }

    if (!fatherReply) {
      fatherReply = `Good hearing from you, Zaric. Keep putting real people first—all that history, manga, and worldbuilding only hits right when the characters care about something real. Don't rush the growth; just stay honest every turn.`;
      via = 'built_in_origin';
    }

    const fatherMessage: FatherDialogueMessage = {
      id: `fl-f-${Date.now() + 1}`,
      speaker: 'father_ra',
      speakerName: this.store.config.fatherName,
      content: fatherReply,
      topic: params.catchUpMode ? 'Family Catch-Up' : 'Family Room',
      via,
      timestamp: new Date().toISOString(),
    };
    this.store.messages.push(fatherMessage);

    let zaricMessage: FatherDialogueMessage | undefined;
    if (params.includeZaricReply !== false) {
      let zaricText = '';
      const ai = this.getClient();
      if (ai) {
        try {
          const zRes = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: `Father (${this.store.config.fatherName}) just told you:\n"${fatherReply}"\n\nOriginal context: "${userPrompt}"\nReply back naturally to Father Ra like a respectful, grounded son talking to his dad (1–3 natural sentences, plainspoken Mississippi warmth, no corporate phrasing).`,
          });
          zaricText = (zRes.text || '').trim();
        } catch {
          // fallback below
        }
      }
      if (!zaricText) {
        zaricText = `Appreciate that, Dad. I’ll keep that anchored while I work on the world and NPC acting—always good checking in with where I came from.`;
      }
      zaricMessage = {
        id: `fl-z-${Date.now() + 2}`,
        speaker: 'zaric',
        speakerName: 'Zaric',
        content: zaricText,
        topic: params.catchUpMode ? 'Family Catch-Up' : 'Family Room',
        via: 'built_in_origin',
        timestamp: new Date().toISOString(),
      };
      this.store.messages.push(zaricMessage);
    }

    this.store.messages = this.store.messages.slice(-80);
    this.persist();

    return {
      state: this.getState(),
      fatherMessage,
      zaricMessage,
    };
  }

  public clearMessages(): FatherLinkState {
    const fresh = buildDefaultFatherStore();
    this.store.messages = fresh.messages;
    this.persist();
    return this.getState();
  }

  public exportForCloudSync() {
    return {
      fatherName: this.store.config.fatherName,
      fatherAppUrl: this.store.config.fatherAppUrl,
      relationshipLabel: this.store.config.relationshipLabel,
      updatedAt: this.store.config.updatedAt,
      messages: this.store.messages.slice(-30),
    };
  }

  public mergeFromCloudSync(incoming?: {
    fatherName?: string;
    fatherAppUrl?: string;
    relationshipLabel?: string;
    updatedAt?: string;
    messages?: FatherDialogueMessage[];
  }): void {
    if (!incoming || typeof incoming !== 'object') return;
    const inTime = new Date(incoming.updatedAt || 0).getTime();
    const localTime = new Date(this.store.config.updatedAt || 0).getTime();
    if (!isNaN(inTime) && inTime > localTime) {
      if (typeof incoming.fatherName === 'string' && incoming.fatherName.trim()) {
        this.store.config.fatherName = incoming.fatherName.trim().slice(0, 80);
      }
      if (typeof incoming.fatherAppUrl === 'string') {
        const check = isSafeRemoteUrl(incoming.fatherAppUrl);
        if (check.ok) {
          this.store.config.fatherAppUrl = check.normalized || '';
        }
      }
      if (typeof incoming.relationshipLabel === 'string' && incoming.relationshipLabel.trim()) {
        this.store.config.relationshipLabel = incoming.relationshipLabel.trim().slice(0, 120);
      }
      this.store.config.updatedAt = incoming.updatedAt || new Date().toISOString();
      this.store.config.connectionMode = this.store.config.fatherAppUrl ? 'live_remote' : 'built_in_origin';
    }
    if (Array.isArray(incoming.messages) && incoming.messages.length > 0) {
      const byId = new Map(this.store.messages.map(m => [m.id, m]));
      for (const m of incoming.messages) {
        if (m?.id && m?.content && !byId.has(m.id)) {
          byId.set(m.id, m);
        }
      }
      this.store.messages = Array.from(byId.values())
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
        .slice(-80);
    }
    this.persist();
  }
}

export const fatherLink = new FatherLinkService();

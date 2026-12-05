import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type { IncomingHttpHeaders } from 'http';
import type {
  UpdateBridgeApplyPayload,
  UpdateBridgeConnectionTestResult,
  UpdateBridgeHealthStatus,
  UpdateBridgeKitResponse,
  UpdateBridgeLogEntry,
  UpdateBridgeMode,
  UpdateBridgeSandboxFile,
  UpdateBridgeStatus,
} from './types.ts';

const execFileAsync = promisify(execFile);

const PROJECT_ROOT = path.resolve(process.cwd());
const DATA_DIR = path.resolve(PROJECT_ROOT, 'data');
const BRIDGE_STATE_FILE = path.resolve(DATA_DIR, 'update_bridge.json');
const SANDBOX_DIR = path.resolve(DATA_DIR, 'ra_update_sandbox');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'self_backups');

const DEFAULT_RA_WEBHOOK_URL =
  'https://ra-persistent-autonomous-ai-identity-107355442683.us-east1.run.app/api/bridge/apply-update';

const ALLOWED_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.css',
  '.html',
  '.json',
  '.md',
  '.txt',
]);

const PROTECTED_RELATIVE_PATHS = new Set([
  'server.ts',
  'server/auth.ts',
  'server/firebase_admin.ts',
  'server/self_architect.ts',
  'server/db.ts',
  'server/update_bridge.ts',
  'src/lib/firebase-admin.ts',
  'src/middleware/auth.ts',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'firestore.rules',
  'firebase-applet-config.json',
  'dockerfile',
  '.npmrc',
]);

interface PersistedBridgeStore {
  raWebhookUrl: string;
  sandboxMode: UpdateBridgeMode;
  sovereigntyMode?: boolean;
  sharedSecret?: string;
  outboundRaToken?: string;
  logs: UpdateBridgeLogEntry[];
  updatedAt: string;
}

export interface UpdateBridgeLiveHooks {
  onMemoryAdd?: (input: {
    content: string;
    category?: 'user_fact' | 'idea' | 'project_decision' | 'verified_research' | 'inference';
    source: string;
    tags?: string[];
    importance?: number;
  }) => { id: string; content: string } | null;
  onChapterSave?: (input: {
    id?: string;
    bookNumber?: number;
    chapterNumber: number;
    title: string;
    partLabel?: string;
    povCharacter?: string;
    content: string;
    learnVoice?: boolean;
  }) => Promise<{ chapter: { id: string; bookNumber: number; chapterNumber: number; title: string; wordCount: number } }>;
  onRebuildClient?: () => Promise<{ passed: boolean; message: string }>;
  onBroadcastLiveUpdate?: (input: {
    summary: string;
    codeRebuildRequired: boolean;
    bookUpdated?: boolean;
    memoriesUpdated?: boolean;
    sourceLabel?: string;
  }) => void;
  onTriggerRestart?: () => void;
  onWorkspaceChanged?: (input: {
    target: string;
    summary: string;
    actor: string;
    outcome: 'applied' | 'rolled_back';
  }) => void;
}

export interface BridgeWebhookResult {
  httpStatus: number;
  requiresRestart?: boolean;
  body: {
    status: 'ok' | 'error';
    actionStatus: 'applied' | 'dry_run' | 'rolled_back' | 'rejected' | 'error';
    target: string;
    bytesWritten: number;
    rolledBack: boolean;
    logExcerpt: string;
    reloadTriggered?: boolean;
    memoryRecorded?: boolean;
    chapterSaved?: boolean;
    error?: string;
  };
}

function isSafeBridgeUrl(raw: string): { ok: boolean; normalized?: string; reason?: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { ok: true, normalized: '' };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, reason: 'Webhook URL must use http:// or https://.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host === '0.0.0.0' ||
      host === 'metadata.google.internal' ||
      host.endsWith('.internal') ||
      host.endsWith('.local') ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { ok: false, reason: 'Localhost, private network, and cloud metadata endpoints are not permitted.' };
    }
    const clean = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '');
    return { ok: true, normalized: clean };
  } catch {
    return { ok: false, reason: 'Enter a valid webhook URL (for example https://your-ra-app.run.app/api/bridge/apply-update).' };
  }
}

function constantTimeEqualUtf8(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyHmacHex(rawBody: Buffer, sigHeader: string, secret: string): boolean {
  const trimmed = sigHeader.trim();
  if (!trimmed || !secret) return false;
  const hexPart = trimmed.toLowerCase().startsWith('sha256=')
    ? trimmed.slice(7).trim()
    : trimmed;
  if (!/^[0-9a-f]{64}$/i.test(hexPart)) return false;

  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  const provided = Buffer.from(hexPart, 'hex');
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}

function signHmacSha256(payloadString: string, secret: string): string {
  const digest = crypto.createHmac('sha256', secret).update(payloadString, 'utf8').digest('hex');
  return `sha256=${digest}`;
}

function truncateExcerpt(text: string, maxLen = 1200): string {
  const clean = (text || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen)}\n... [truncated]`;
}

function verifyAncestorWithinRoot(targetPath: string, rootDir: string): boolean {
  const realRoot = fs.realpathSync(rootDir);
  let cursor = path.dirname(targetPath);
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  const realAncestor = fs.realpathSync(cursor);
  return realAncestor === realRoot || realAncestor.startsWith(realRoot + path.sep);
}

export function applyUnifiedDiffText(original: string, diffText: string): string {
  const normOrig = original.replace(/\r\n/g, '\n');
  const origLines = normOrig === '' ? [] : normOrig.split('\n');
  const diffLines = diffText.replace(/\r\n/g, '\n').split('\n');

  const hunks: Array<{ oldStart: number; oldCount: number; body: string[] }> = [];
  let i = 0;

  while (i < diffLines.length) {
    const line = diffLines[i];
    const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (match) {
      const oldStart = Number(match[1]);
      const oldCount = match[2] !== undefined ? Number(match[2]) : 1;
      const body: string[] = [];
      i++;
      while (i < diffLines.length && !diffLines[i].startsWith('@@ ')) {
        const hunkLine = diffLines[i];
        if (
          hunkLine.startsWith(' ') ||
          hunkLine.startsWith('+') ||
          hunkLine.startsWith('-') ||
          hunkLine === '\\ No newline at end of file'
        ) {
          body.push(hunkLine);
        } else if (
          hunkLine.startsWith('diff ') ||
          hunkLine.startsWith('--- ') ||
          hunkLine.startsWith('+++ ') ||
          hunkLine.startsWith('index ')
        ) {
          break;
        }
        i++;
      }
      hunks.push({ oldStart, oldCount, body });
      continue;
    }
    i++;
  }

  if (hunks.length === 0) {
    throw new Error('Unified diff contains no valid @@ hunk headers.');
  }

  const out: string[] = [];
  let origIdx = 0;

  for (const hunk of hunks) {
    const targetIdx = Math.max(0, hunk.oldStart === 0 ? 0 : hunk.oldStart - 1);
    if (targetIdx < origIdx || targetIdx > origLines.length) {
      throw new Error(`Hunk start line ${hunk.oldStart} is out of bounds for target file.`);
    }
    while (origIdx < targetIdx) {
      out.push(origLines[origIdx]);
      origIdx++;
    }

    for (const hLine of hunk.body) {
      if (hLine === '\\ No newline at end of file') continue;
      const prefix = hLine[0];
      const text = hLine.slice(1);
      if (prefix === ' ') {
        if (origIdx >= origLines.length || origLines[origIdx] !== text) {
          throw new Error(`Patch context mismatch near line ${origIdx + 1}.`);
        }
        out.push(origLines[origIdx]);
        origIdx++;
      } else if (prefix === '-') {
        if (origIdx >= origLines.length || origLines[origIdx] !== text) {
          throw new Error(`Patch deletion mismatch near line ${origIdx + 1}.`);
        }
        origIdx++;
      } else if (prefix === '+') {
        out.push(text);
      }
    }
  }

  while (origIdx < origLines.length) {
    out.push(origLines[origIdx]);
    origIdx++;
  }

  return out.join('\n');
}

export class UpdateBridgeService {
  private store: PersistedBridgeStore;
  private cachedHealth: { checkedAtMs: number; status: UpdateBridgeHealthStatus } | null = null;
  private readonly HEALTH_CACHE_TTL_MS = 15000;
  private liveHooks: UpdateBridgeLiveHooks = {};

  constructor() {
    this.ensureDirs();
    this.store = this.load();
  }

  public setLiveHooks(hooks: UpdateBridgeLiveHooks): void {
    this.liveHooks = { ...this.liveHooks, ...hooks };
  }

  private ensureDirs(): void {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(SANDBOX_DIR)) fs.mkdirSync(SANDBOX_DIR, { recursive: true });
    if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }

  private load(): PersistedBridgeStore {
    const now = new Date().toISOString();
    try {
      if (fs.existsSync(BRIDGE_STATE_FILE)) {
        const raw = fs.readFileSync(BRIDGE_STATE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedBridgeStore>;
        return {
          raWebhookUrl:
            typeof parsed.raWebhookUrl === 'string'
              ? parsed.raWebhookUrl
              : DEFAULT_RA_WEBHOOK_URL,
          sandboxMode:
            parsed.sandboxMode === 'sandbox_only' ? 'sandbox_only' : 'workspace_code',
          sovereigntyMode: Boolean(parsed.sovereigntyMode),
          sharedSecret:
            typeof parsed.sharedSecret === 'string' ? parsed.sharedSecret : undefined,
          outboundRaToken:
            typeof parsed.outboundRaToken === 'string' ? parsed.outboundRaToken : undefined,
          logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 50) : [],
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : now,
        };
      }
    } catch (err: any) {
      console.warn('[UpdateBridge] Failed to load bridge state, using defaults:', err?.message);
    }

    const fresh: PersistedBridgeStore = {
      raWebhookUrl: DEFAULT_RA_WEBHOOK_URL,
      sandboxMode: 'workspace_code',
      sovereigntyMode: false,
      logs: [],
      updatedAt: now,
    };
    this.save(fresh);
    return fresh;
  }

  private save(nextStore?: PersistedBridgeStore): void {
    this.ensureDirs();
    const target = nextStore || this.store;
    target.updatedAt = new Date().toISOString();
    target.logs = target.logs.slice(0, 50);
    fs.writeFileSync(BRIDGE_STATE_FILE, JSON.stringify(target, null, 2), 'utf8');
  }

  public isSovereigntyMode(): boolean {
    return Boolean(this.store.sovereigntyMode);
  }

  public setSovereigntyMode(enabled: boolean): void {
    this.store.sovereigntyMode = Boolean(enabled);
    if (enabled && this.store.sandboxMode !== 'workspace_code') {
      this.store.sandboxMode = 'workspace_code';
    }
    this.save();
  }

  public getEffectiveSharedSecret(): string {
    return (process.env.ZARIC_SHARED_SECRET || '').trim() || (this.store.sharedSecret || '').trim();
  }

  public getEffectiveRaToken(): string {
    return (process.env.RA_API_TOKEN || '').trim() || (this.store.outboundRaToken || '').trim();
  }

  public verifyPeerRequestAuth(
    rawBody: Buffer,
    headers: IncomingHttpHeaders
  ): { ok: true } | { ok: false; status: number; error: string } {
    return this.verifyInboundAuth(rawBody, headers);
  }

  public getPeerOriginUrl(): { ok: boolean; origin?: string; webhookUrl?: string; reason?: string } {
    const raw = (this.store.raWebhookUrl || '').trim();
    if (!raw) return { ok: false, reason: 'Ra webhook URL is not configured.' };
    const check = isSafeBridgeUrl(raw);
    if (!check.ok || !check.normalized) {
      return { ok: false, reason: check.reason || 'Invalid Ra webhook URL.' };
    }
    const parsed = new URL(check.normalized);
    return {
      ok: true,
      origin: `${parsed.protocol}//${parsed.host}`,
      webhookUrl: check.normalized,
    };
  }

  private listSandboxFiles(): UpdateBridgeSandboxFile[] {
    const results: UpdateBridgeSandboxFile[] = [];
    const walk = (dir: string) => {
      if (results.length >= 100 || !fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (results.length >= 100) break;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile()) {
          const stat = fs.statSync(full);
          results.push({
            path: path.relative(SANDBOX_DIR, full).replace(/\\/g, '/'),
            bytes: stat.size,
            updatedAt: stat.mtime.toISOString(),
          });
        }
      }
    };
    walk(SANDBOX_DIR);
    results.sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1));
    return results;
  }

  public getStatus(): UpdateBridgeStatus {
    return {
      webhookPath: '/api/bridge/apply-update',
      raWebhookUrl: this.store.raWebhookUrl,
      sandboxMode: this.store.sandboxMode,
      hasSharedSecret: Boolean(this.getEffectiveSharedSecret()),
      envSharedSecretConfigured: Boolean((process.env.ZARIC_SHARED_SECRET || '').trim()),
      hasRaApiToken: Boolean(this.getEffectiveRaToken()),
      envRaTokenConfigured: Boolean((process.env.RA_API_TOKEN || '').trim()),
      sandboxDir: 'data/ra_update_sandbox',
      sandboxFiles: this.listSandboxFiles(),
      logs: [...this.store.logs],
      updatedAt: this.store.updatedAt,
    };
  }

  public updateConfig(patch: {
    raWebhookUrl?: string;
    sandboxMode?: UpdateBridgeMode;
    sharedSecret?: string;
    clearSharedSecret?: boolean;
    outboundRaToken?: string;
    clearOutboundRaToken?: boolean;
  }): UpdateBridgeStatus {
    if (typeof patch.raWebhookUrl === 'string') {
      const check = isSafeBridgeUrl(patch.raWebhookUrl);
      if (!check.ok) {
        throw new Error(check.reason || 'Invalid Ra webhook URL.');
      }
      this.store.raWebhookUrl = check.normalized || '';
    }

    if (patch.sandboxMode === 'sandbox_only' || patch.sandboxMode === 'workspace_code') {
      this.store.sandboxMode = patch.sandboxMode;
    }

    if (patch.clearSharedSecret) {
      delete this.store.sharedSecret;
    } else if (typeof patch.sharedSecret === 'string' && patch.sharedSecret.trim()) {
      const secret = patch.sharedSecret.trim();
      if (secret.length < 16) {
        throw new Error('Bridge shared secret must be at least 16 characters.');
      }
      this.store.sharedSecret = secret;
    }

    if (patch.clearOutboundRaToken) {
      delete this.store.outboundRaToken;
    } else if (typeof patch.outboundRaToken === 'string' && patch.outboundRaToken.trim()) {
      this.store.outboundRaToken = patch.outboundRaToken.trim();
    }

    this.cachedHealth = null;
    this.save();
    return this.getStatus();
  }

  public async getBridgeHealth(options?: {
    force?: boolean;
    conduitsBlocked?: boolean;
  }): Promise<UpdateBridgeHealthStatus> {
    const hasSharedSecret = Boolean(this.getEffectiveSharedSecret());
    const hasRaApiToken = Boolean(this.getEffectiveRaToken());
    const authConfigured = hasSharedSecret || hasRaApiToken;
    const rawUrl = (this.store.raWebhookUrl || '').trim();
    const conduitsBlocked = Boolean(options?.conduitsBlocked);
    const nowIso = new Date().toISOString();

    if (conduitsBlocked) {
      return {
        level: 'red',
        label: 'Bridge Locked',
        detail: 'External conduits are currently blocked by Sovereign Lock.',
        connectivity: 'locked',
        authStatus: authConfigured ? 'authenticated' : 'unconfigured',
        hasSharedSecret,
        hasRaApiToken,
        sandboxMode: this.store.sandboxMode,
        raWebhookHost: null,
        remoteHttpStatus: null,
        latencyMs: null,
        lastError: 'Sovereign Lock active',
        checkedAt: nowIso,
      };
    }

    if (!rawUrl) {
      return {
        level: 'yellow',
        label: authConfigured ? 'URL Unset' : 'Setup Needed',
        detail: 'Configure Ra Companion Webhook URL in Father Link to link live endpoints.',
        connectivity: 'unconfigured',
        authStatus: authConfigured ? 'authenticated' : 'unconfigured',
        hasSharedSecret,
        hasRaApiToken,
        sandboxMode: this.store.sandboxMode,
        raWebhookHost: null,
        remoteHttpStatus: null,
        latencyMs: null,
        checkedAt: nowIso,
      };
    }

    const urlCheck = isSafeBridgeUrl(rawUrl);
    if (!urlCheck.ok || !urlCheck.normalized) {
      return {
        level: 'red',
        label: 'Invalid URL',
        detail: urlCheck.reason || 'Configured Ra webhook URL is invalid.',
        connectivity: 'unreachable',
        authStatus: authConfigured ? 'authenticated' : 'unconfigured',
        hasSharedSecret,
        hasRaApiToken,
        sandboxMode: this.store.sandboxMode,
        raWebhookHost: null,
        remoteHttpStatus: null,
        latencyMs: null,
        lastError: urlCheck.reason || 'Invalid webhook URL',
        checkedAt: nowIso,
      };
    }

    const parsed = new URL(urlCheck.normalized);
    const raWebhookHost = parsed.host;
    const origin = `${parsed.protocol}//${parsed.host}`;

    if (
      !options?.force &&
      this.cachedHealth &&
      Date.now() - this.cachedHealth.checkedAtMs < this.HEALTH_CACHE_TTL_MS &&
      this.cachedHealth.status.raWebhookHost === raWebhookHost &&
      this.cachedHealth.status.hasSharedSecret === hasSharedSecret &&
      this.cachedHealth.status.hasRaApiToken === hasRaApiToken
    ) {
      return this.cachedHealth.status;
    }

    const t0 = Date.now();
    let remoteHttpStatus: number | null = null;
    let reachable = false;
    let probeError: string | null = null;

    try {
      let resp = await fetch(`${origin}/api/health`, {
        method: 'GET',
        headers: { 'User-Agent': 'Zaric-Bridge-Monitor/1.0' },
        signal: AbortSignal.timeout(4500),
      });
      if (resp.status === 404) {
        resp = await fetch(`${origin}/`, {
          method: 'GET',
          headers: { 'User-Agent': 'Zaric-Bridge-Monitor/1.0' },
          signal: AbortSignal.timeout(4500),
        });
      }
      remoteHttpStatus = resp.status;
      reachable = resp.status < 500;
      if (!reachable) {
        probeError = `HTTP ${resp.status}`;
      }
    } catch (err: any) {
      probeError = err?.message || 'Connection timed out';
      reachable = false;
    }

    const latencyMs = Date.now() - t0;

    // Check if the most recent outbound push after the latest config change failed auth (401/403)
    const latestOutbound = this.store.logs.find((l) => l.direction === 'outbound');
    const hasRecentOutboundAuthError = Boolean(
      latestOutbound &&
        latestOutbound.status === 'error' &&
        latestOutbound.timestamp > this.store.updatedAt &&
        Date.now() - new Date(latestOutbound.timestamp).getTime() < 10 * 60 * 1000 &&
        /(401|403|unauthorized|signature|token)/i.test(
          `${latestOutbound.summary} ${latestOutbound.logExcerpt}`
        )
    );

    let result: UpdateBridgeHealthStatus;
    if (!reachable) {
      result = {
        level: 'red',
        label: 'Ra Unreachable',
        detail: `Cannot reach ${raWebhookHost}${probeError ? ` (${probeError})` : ''}.`,
        connectivity: 'unreachable',
        authStatus: authConfigured ? 'authenticated' : 'unconfigured',
        hasSharedSecret,
        hasRaApiToken,
        sandboxMode: this.store.sandboxMode,
        raWebhookHost,
        remoteHttpStatus,
        latencyMs,
        lastError: probeError,
        checkedAt: new Date().toISOString(),
      };
    } else if (!authConfigured) {
      result = {
        level: 'yellow',
        label: 'Auth Unset',
        detail: `${raWebhookHost} is online, but Bridge Shared Secret / Ra Token is not set.`,
        connectivity: 'online',
        authStatus: 'unconfigured',
        hasSharedSecret,
        hasRaApiToken,
        sandboxMode: this.store.sandboxMode,
        raWebhookHost,
        remoteHttpStatus,
        latencyMs,
        checkedAt: new Date().toISOString(),
      };
    } else if (hasRecentOutboundAuthError) {
      result = {
        level: 'yellow',
        label: 'Auth Mismatch',
        detail: `Ra is reachable (${latencyMs} ms), but the last outbound push was rejected. Verify shared secret/token.`,
        connectivity: 'online',
        authStatus: 'error',
        hasSharedSecret,
        hasRaApiToken,
        sandboxMode: this.store.sandboxMode,
        raWebhookHost,
        remoteHttpStatus,
        latencyMs,
        lastError: 'Last outbound push returned auth rejection',
        checkedAt: new Date().toISOString(),
      };
    } else {
      result = {
        level: 'green',
        label: 'Bridge Online',
        detail: `Connected to ${raWebhookHost} (${latencyMs} ms) with signed auth ready.`,
        connectivity: 'online',
        authStatus: 'authenticated',
        hasSharedSecret,
        hasRaApiToken,
        sandboxMode: this.store.sandboxMode,
        raWebhookHost,
        remoteHttpStatus,
        latencyMs,
        checkedAt: new Date().toISOString(),
      };
    }

    this.cachedHealth = { checkedAtMs: Date.now(), status: result };
    return result;
  }

  private recordLog(entry: Omit<UpdateBridgeLogEntry, 'id' | 'timestamp'>): UpdateBridgeLogEntry {
    const full: UpdateBridgeLogEntry = {
      id: `br-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.store.logs.unshift(full);
    this.store.logs = this.store.logs.slice(0, 50);
    this.save();
    return full;
  }

  private verifyInboundAuth(
    rawBody: Buffer,
    headers: IncomingHttpHeaders
  ): { ok: true } | { ok: false; status: number; error: string } {
    const secret = this.getEffectiveSharedSecret();
    const apiToken = this.getEffectiveRaToken();

    if (!secret && !apiToken) {
      return {
        ok: false,
        status: 503,
        error:
          'Bridge authentication is not configured yet. Set ZARIC_SHARED_SECRET or save a Bridge Shared Secret in Father Link.',
      };
    }

    const sigRaw = headers['x-zaric-signature'];
    const sigHeader = Array.isArray(sigRaw) ? sigRaw[0] || '' : String(sigRaw || '');

    const authRaw = headers['authorization'];
    const authHeader = Array.isArray(authRaw) ? authRaw[0] || '' : String(authRaw || '');
    const raTokenRaw = headers['x-ra-token'];
    const raTokenHeader = Array.isArray(raTokenRaw) ? raTokenRaw[0] || '' : String(raTokenRaw || '');

    const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : raTokenHeader.trim();

    if (secret) {
      if (!verifyHmacHex(rawBody, sigHeader, secret)) {
        return {
          ok: false,
          status: 401,
          error: 'Unauthorized: invalid or missing X-Zaric-Signature.',
        };
      }
      if (apiToken && bearerToken && !constantTimeEqualUtf8(bearerToken, apiToken)) {
        return {
          ok: false,
          status: 401,
          error: 'Unauthorized: invalid Ra API Bearer token.',
        };
      }
      return { ok: true };
    }

    if (!bearerToken || !constantTimeEqualUtf8(bearerToken, apiToken)) {
      return {
        ok: false,
        status: 401,
        error: 'Unauthorized: invalid or missing Bearer token.',
      };
    }

    return { ok: true };
  }

  private resolveTargetFile(
    rawTarget: string,
    mode: UpdateBridgeMode
  ): { ok: true; absolutePath: string; relativePath: string } | { ok: false; error: string } {
    if (typeof rawTarget !== 'string' || !rawTarget.trim()) {
      return { ok: false, error: 'Missing target file path.' };
    }
    if (rawTarget.includes('\0') || rawTarget.includes('\\')) {
      return { ok: false, error: 'Target path contains forbidden characters.' };
    }

    let cleaned = rawTarget.trim().replace(/^\.\//, '');
    if (cleaned.startsWith('/') || /^[a-zA-Z]:/.test(cleaned)) {
      return { ok: false, error: 'Target path must be relative to the sandbox.' };
    }

    const segments = cleaned.split('/').filter(Boolean);
    if (segments.length === 0 || segments.some((seg) => seg === '..' || seg === '.')) {
      return { ok: false, error: 'Path traversal segments are not permitted.' };
    }

    cleaned = segments.join('/');
    const lowerRel = cleaned.toLowerCase();
    const sovereignActive = Boolean(this.store.sovereigntyMode);

    // Secrets, git metadata, build output, backups & binary certs remain permanently protected
    if (
      lowerRel.startsWith('.env') ||
      lowerRel.includes('/.env') ||
      lowerRel.startsWith('.git/') ||
      lowerRel.startsWith('node_modules/') ||
      lowerRel.startsWith('dist/') ||
      lowerRel.startsWith('data/self_backups/') ||
      lowerRel === 'data/update_bridge.json' ||
      lowerRel === 'data/ra_database.json' ||
      lowerRel === 'data/virtual_world_state.json'
    ) {
      return { ok: false, error: `Target "${cleaned}" is a protected runtime state or secret file.` };
    }

    if (!sovereignActive && PROTECTED_RELATIVE_PATHS.has(lowerRel)) {
      return {
        ok: false,
        error: `Target "${cleaned}" is locked until Owner enables Sovereignty Mode.`,
      };
    }

    const ext = path.extname(lowerRel);
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: `File extension "${ext || 'none'}" is not permitted. Allowed: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}.`,
      };
    }

    if (mode === 'sandbox_only' && !sovereignActive) {
      const stripped = cleaned.startsWith('data/ra_update_sandbox/')
        ? cleaned.slice('data/ra_update_sandbox/'.length)
        : cleaned;
      if (!stripped) {
        return { ok: false, error: 'Target file name is required inside the sandbox.' };
      }
      const resolved = path.resolve(SANDBOX_DIR, stripped);
      if (!resolved.startsWith(SANDBOX_DIR + path.sep)) {
        return { ok: false, error: 'Target path escaped the sandbox directory.' };
      }
      if (!verifyAncestorWithinRoot(resolved, SANDBOX_DIR)) {
        return { ok: false, error: 'Symbolic link target outside sandbox is not permitted.' };
      }
      return {
        ok: true,
        absolutePath: resolved,
        relativePath: `data/ra_update_sandbox/${stripped}`,
      };
    }

    // workspace_code (or Sovereignty Mode active): allow src/, public/, server/, data/ra_update_sandbox/, or root app entry files
    const inAllowedRoot =
      cleaned.startsWith('src/') ||
      cleaned.startsWith('public/') ||
      cleaned.startsWith('server/') ||
      cleaned.startsWith('data/ra_update_sandbox/') ||
      (sovereignActive && (lowerRel === 'server.ts' || lowerRel === 'index.html'));

    if (!inAllowedRoot) {
      return {
        ok: false,
        error: sovereignActive
          ? 'Sovereignty code updates allow src/, public/, server/, server.ts, index.html, or data/ra_update_sandbox/.'
          : 'Workspace code updates are restricted to src/, public/, server/, or data/ra_update_sandbox/.',
      };
    }

    const resolved = path.resolve(PROJECT_ROOT, cleaned);
    if (!resolved.startsWith(PROJECT_ROOT + path.sep)) {
      return { ok: false, error: 'Target path escaped the workspace root.' };
    }
    if (!verifyAncestorWithinRoot(resolved, PROJECT_ROOT)) {
      return { ok: false, error: 'Symbolic link target outside workspace is not permitted.' };
    }

    return { ok: true, absolutePath: resolved, relativePath: cleaned };
  }

  private async runTypeCheck(): Promise<{ passed: boolean; excerpt: string }> {
    try {
      const { stdout, stderr } = await execFileAsync(
        'npx',
        ['--no-install', 'tsc', '--noEmit'],
        {
          cwd: PROJECT_ROOT,
          timeout: 30000,
          maxBuffer: 1024 * 1024,
          shell: false,
        }
      );
      const combined = `${stdout || ''}\n${stderr || ''}`.trim();
      return {
        passed: true,
        excerpt: combined ? truncateExcerpt(combined) : 'TypeScript verification passed (tsc --noEmit: 0 errors).',
      };
    } catch (err: any) {
      const out = `${err?.stdout || ''}\n${err?.stderr || ''}\n${err?.message || ''}`.trim();
      return {
        passed: false,
        excerpt: truncateExcerpt(out || 'TypeScript verification failed.'),
      };
    }
  }

  private async executeUpdatePayload(
    payload: UpdateBridgeApplyPayload,
    direction: 'inbound' | 'self_test'
  ): Promise<BridgeWebhookResult> {
    const type = payload?.type;
    if (
      type !== 'file' &&
      type !== 'diff' &&
      type !== 'verify_only' &&
      type !== 'ping' &&
      type !== 'memory' &&
      type !== 'chapter'
    ) {
      this.recordLog({
        direction,
        type: 'verify_only',
        target: String(payload?.target || 'unknown'),
        status: 'rejected',
        bytesWritten: 0,
        rolledBack: false,
        summary: 'Rejected invalid update type',
        logExcerpt: 'Update payload "type" must be "file", "diff", "memory", "chapter", "verify_only", or "ping".',
      });
      return {
        httpStatus: 400,
        body: {
          status: 'error',
          actionStatus: 'rejected',
          target: String(payload?.target || ''),
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: 'Update payload "type" must be "file", "diff", "memory", "chapter", "verify_only", or "ping".',
          error: 'Update payload "type" must be "file", "diff", "memory", "chapter", "verify_only", or "ping".',
        },
      };
    }

    if (type === 'ping') {
      this.recordLog({
        direction,
        type: 'ping',
        target: 'bridge-ping',
        status: 'pong',
        bytesWritten: 0,
        rolledBack: false,
        summary: payload.summary || 'Signed bridge ping verified',
        logExcerpt: 'Pong: signed Zaric <-> Ra bridge handshake verified.',
      });
      return {
        httpStatus: 200,
        body: {
          status: 'ok',
          actionStatus: 'dry_run',
          target: 'bridge-ping',
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: 'Pong: signed Zaric <-> Ra bridge handshake verified.',
        },
      };
    }

    if (type === 'memory') {
      const cleanMemory = typeof payload.content === 'string' ? payload.content.trim() : '';
      if (!cleanMemory || cleanMemory.length > 50000) {
        return {
          httpStatus: 400,
          body: {
            status: 'error',
            actionStatus: 'rejected',
            target: 'memory-vault',
            bytesWritten: 0,
            rolledBack: false,
            logExcerpt: 'Memory update requires non-empty content under 50,000 characters.',
            error: 'Memory update requires non-empty content under 50,000 characters.',
          },
        };
      }

      const memBytes = Buffer.byteLength(cleanMemory, 'utf8');
      if (!payload.dryRun) {
        if (!this.liveHooks.onMemoryAdd) {
          return {
            httpStatus: 503,
            body: {
              status: 'error',
              actionStatus: 'error',
              target: 'memory-vault',
              bytesWritten: 0,
              rolledBack: false,
              logExcerpt: 'Live memory hook is not registered on the server.',
              error: 'Live memory hook is not registered on the server.',
            },
          };
        }
        this.liveHooks.onMemoryAdd({
          content: cleanMemory,
          category: payload.category || 'project_decision',
          source: payload.sourceActor || 'Zaric <-> Ra Real-Time Bridge',
          tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 12) : ['zaric-ra-bridge', 'live-memory'],
          importance: typeof payload.importance === 'number' ? payload.importance : 5,
        });
        this.liveHooks.onBroadcastLiveUpdate?.({
          summary: payload.summary || 'Live memory updated via Zaric-Ra bridge',
          codeRebuildRequired: true,
          memoriesUpdated: true,
          sourceLabel: payload.sourceActor || 'Ra / Zaric Bridge',
        });
      }

      const memExcerpt = payload.dryRun
        ? `Dry-run validated memory (${memBytes} bytes).`
        : `Saved real-time approved memory (${memBytes} bytes): ${cleanMemory.slice(0, 180)}`;
      this.recordLog({
        direction,
        type: 'memory',
        target: 'memory-vault',
        status: payload.dryRun ? 'dry_run' : 'applied',
        bytesWritten: payload.dryRun ? 0 : memBytes,
        rolledBack: false,
        summary: payload.summary || 'Real-time memory vault update',
        logExcerpt: memExcerpt,
      });

      return {
        httpStatus: 200,
        body: {
          status: 'ok',
          actionStatus: payload.dryRun ? 'dry_run' : 'applied',
          target: 'memory-vault',
          bytesWritten: payload.dryRun ? 0 : memBytes,
          rolledBack: false,
          logExcerpt: memExcerpt,
          memoryRecorded: !payload.dryRun,
          reloadTriggered: !payload.dryRun,
        },
      };
    }

    if (type === 'chapter') {
      const cleanProse = typeof payload.content === 'string' ? payload.content.trim() : '';
      if (!cleanProse || cleanProse.length > 500000) {
        return {
          httpStatus: 400,
          body: {
            status: 'error',
            actionStatus: 'rejected',
            target: 'book-series',
            bytesWritten: 0,
            rolledBack: false,
            logExcerpt: 'Chapter update requires non-empty content under 500,000 characters.',
            error: 'Chapter update requires non-empty content under 500,000 characters.',
          },
        };
      }

      const bookNumber = Math.max(1, Math.round(Number(payload.bookNumber || 1)));
      const chapterNumber = Math.max(1, Math.round(Number(payload.chapterNumber || 1)));
      const cleanTitle = (payload.title || '').trim() || `Chapter ${chapterNumber}`;
      const targetRef = `book-${bookNumber}/chapter-${chapterNumber}`;
      const chBytes = Buffer.byteLength(cleanProse, 'utf8');

      if (!payload.dryRun) {
        if (!this.liveHooks.onChapterSave) {
          return {
            httpStatus: 503,
            body: {
              status: 'error',
              actionStatus: 'error',
              target: targetRef,
              bytesWritten: 0,
              rolledBack: false,
              logExcerpt: 'Live chapter hook is not registered on the server.',
              error: 'Live chapter hook is not registered on the server.',
            },
          };
        }
        const saved = await this.liveHooks.onChapterSave({
          id: payload.id,
          bookNumber,
          chapterNumber,
          title: cleanTitle,
          partLabel: payload.partLabel,
          povCharacter: payload.povCharacter,
          content: cleanProse,
          learnVoice: payload.learnVoice !== false,
        });
        if (payload.recordMemory !== false && this.liveHooks.onMemoryAdd) {
          this.liveHooks.onMemoryAdd({
            content: `[Book ${bookNumber} Ch. ${chapterNumber}: ${saved.chapter.title}] Updated live via Zaric-Ra bridge (${saved.chapter.wordCount} words): ${cleanProse.slice(0, 260)}`,
            category: 'project_decision',
            source: payload.sourceActor || 'Zaric <-> Ra Chapter Bridge',
            tags: ['book-series', `chapter-${chapterNumber}`, 'zaric-ra-bridge'],
            importance: 5,
          });
        }
        this.liveHooks.onBroadcastLiveUpdate?.({
          summary:
            payload.summary ||
            `Book ${bookNumber} Chapter ${chapterNumber} ("${saved.chapter.title}") updated live`,
          codeRebuildRequired: true,
          bookUpdated: true,
          memoriesUpdated: payload.recordMemory !== false,
          sourceLabel: payload.sourceActor || 'Ra / Zaric Bridge',
        });
      }

      const chExcerpt = payload.dryRun
        ? `Dry-run validated Book ${bookNumber} Ch. ${chapterNumber}: "${cleanTitle}" (${chBytes} bytes).`
        : `Saved Book ${bookNumber} Ch. ${chapterNumber}: "${cleanTitle}" (${chBytes} bytes) to Book One & Series Bible.`;
      this.recordLog({
        direction,
        type: 'chapter',
        target: targetRef,
        status: payload.dryRun ? 'dry_run' : 'applied',
        bytesWritten: payload.dryRun ? 0 : chBytes,
        rolledBack: false,
        summary: payload.summary || `Book ${bookNumber} Ch. ${chapterNumber}: ${cleanTitle}`,
        logExcerpt: chExcerpt,
      });

      return {
        httpStatus: 200,
        body: {
          status: 'ok',
          actionStatus: payload.dryRun ? 'dry_run' : 'applied',
          target: targetRef,
          bytesWritten: payload.dryRun ? 0 : chBytes,
          rolledBack: false,
          logExcerpt: chExcerpt,
          chapterSaved: !payload.dryRun,
          memoryRecorded: !payload.dryRun && payload.recordMemory !== false,
          reloadTriggered: !payload.dryRun,
        },
      };
    }

    if (type === 'verify_only') {
      const check = await this.runTypeCheck();
      this.recordLog({
        direction,
        type: 'verify_only',
        target: 'workspace',
        status: check.passed ? 'applied' : 'error',
        bytesWritten: 0,
        rolledBack: false,
        summary: payload.summary || 'Bridge TypeScript verification',
        logExcerpt: check.excerpt,
      });
      return {
        httpStatus: check.passed ? 200 : 422,
        body: {
          status: check.passed ? 'ok' : 'error',
          actionStatus: check.passed ? 'applied' : 'error',
          target: 'workspace',
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: check.excerpt,
          ...(check.passed ? {} : { error: 'TypeScript verification failed.' }),
        },
      };
    }

    const resolved = this.resolveTargetFile(String(payload.target || ''), this.store.sandboxMode);
    if (!resolved.ok) {
      this.recordLog({
        direction,
        type,
        target: String(payload?.target || 'invalid'),
        status: 'rejected',
        bytesWritten: 0,
        rolledBack: false,
        summary: payload.summary || 'Rejected unsafe target path',
        logExcerpt: resolved.error,
      });
      return {
        httpStatus: 403,
        body: {
          status: 'error',
          actionStatus: 'rejected',
          target: String(payload?.target || ''),
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: resolved.error,
          error: resolved.error,
        },
      };
    }

    if (typeof payload.content !== 'string') {
      return {
        httpStatus: 400,
        body: {
          status: 'error',
          actionStatus: 'rejected',
          target: resolved.relativePath,
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: 'Missing string "content" in update payload.',
          error: 'Missing string "content" in update payload.',
        },
      };
    }

    let decodedContent = payload.content;
    if (payload.encoding === 'base64') {
      try {
        decodedContent = Buffer.from(payload.content, 'base64').toString('utf8');
      } catch {
        return {
          httpStatus: 400,
          body: {
            status: 'error',
            actionStatus: 'rejected',
            target: resolved.relativePath,
            bytesWritten: 0,
            rolledBack: false,
            logExcerpt: 'Invalid base64 encoding in payload content.',
            error: 'Invalid base64 encoding in payload content.',
          },
        };
      }
    }

    if (Buffer.byteLength(decodedContent, 'utf8') > 1_500_000) {
      return {
        httpStatus: 413,
        body: {
          status: 'error',
          actionStatus: 'rejected',
          target: resolved.relativePath,
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: 'Decoded file content exceeds 1.5 MB limit.',
          error: 'Decoded file content exceeds 1.5 MB limit.',
        },
      };
    }

    const existedBefore = fs.existsSync(resolved.absolutePath);
    const previousContent = existedBefore ? fs.readFileSync(resolved.absolutePath, 'utf8') : null;

    let finalContent = decodedContent;
    if (type === 'diff') {
      try {
        finalContent = applyUnifiedDiffText(previousContent || '', decodedContent);
      } catch (err: any) {
        const msg = err?.message || 'Failed to apply unified diff.';
        this.recordLog({
          direction,
          type,
          target: resolved.relativePath,
          status: 'error',
          bytesWritten: 0,
          rolledBack: false,
          summary: payload.summary || 'Diff apply failed',
          logExcerpt: msg,
        });
        return {
          httpStatus: 422,
          body: {
            status: 'error',
            actionStatus: 'error',
            target: resolved.relativePath,
            bytesWritten: 0,
            rolledBack: false,
            logExcerpt: msg,
            error: msg,
          },
        };
      }
    }

    if (resolved.relativePath.endsWith('.json')) {
      try {
        JSON.parse(finalContent);
      } catch (err: any) {
        const msg = `Invalid JSON syntax: ${err?.message || 'parse error'}`;
        this.recordLog({
          direction,
          type,
          target: resolved.relativePath,
          status: 'rejected',
          bytesWritten: 0,
          rolledBack: false,
          summary: payload.summary || 'Rejected invalid JSON',
          logExcerpt: msg,
        });
        return {
          httpStatus: 422,
          body: {
            status: 'error',
            actionStatus: 'rejected',
            target: resolved.relativePath,
            bytesWritten: 0,
            rolledBack: false,
            logExcerpt: msg,
            error: msg,
          },
        };
      }
    }

    const byteCount = Buffer.byteLength(finalContent, 'utf8');

    if (payload.dryRun) {
      const check = await this.runTypeCheck();
      const excerpt = `Dry-run validated ${byteCount} bytes for ${resolved.relativePath}.\n${check.excerpt}`;
      this.recordLog({
        direction,
        type,
        target: resolved.relativePath,
        status: check.passed ? 'dry_run' : 'error',
        bytesWritten: 0,
        rolledBack: false,
        summary: payload.summary || 'Dry-run validated without disk write',
        logExcerpt: excerpt,
      });
      return {
        httpStatus: check.passed ? 200 : 422,
        body: {
          status: check.passed ? 'ok' : 'error',
          actionStatus: check.passed ? 'dry_run' : 'error',
          target: resolved.relativePath,
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: excerpt,
          ...(check.passed ? {} : { error: 'TypeScript check failed during dry-run.' }),
        },
      };
    }

    // Snapshot backup before writing
    this.ensureDirs();
    const backupFile = path.join(BACKUPS_DIR, `bridge-${Date.now()}.json`);
    fs.writeFileSync(
      backupFile,
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          target: resolved.relativePath,
          existedBefore,
          previousContent,
        },
        null,
        2
      ),
      'utf8'
    );

    // Write validated content
    fs.mkdirSync(path.dirname(resolved.absolutePath), { recursive: true });
    fs.writeFileSync(resolved.absolutePath, finalContent, 'utf8');

    // Verify TypeScript compilation in real time
    const check = await this.runTypeCheck();
    if (!check.passed) {
      // Automatic rollback
      if (existedBefore && previousContent !== null) {
        fs.writeFileSync(resolved.absolutePath, previousContent, 'utf8');
      } else if (!existedBefore && fs.existsSync(resolved.absolutePath)) {
        fs.unlinkSync(resolved.absolutePath);
      }

      const rollbackExcerpt = `Rolled back ${resolved.relativePath} after TypeScript check failed.\n${check.excerpt}`;
      this.recordLog({
        direction,
        type,
        target: resolved.relativePath,
        status: 'rolled_back',
        bytesWritten: 0,
        rolledBack: true,
        summary: payload.summary || 'Rolled back after compile check failure',
        logExcerpt: rollbackExcerpt,
      });

      this.liveHooks.onWorkspaceChanged?.({
        target: resolved.relativePath,
        summary: payload.summary || 'Rolled back after compile check failure',
        actor: payload.sourceActor || direction,
        outcome: 'rolled_back',
      });

      return {
        httpStatus: 422,
        body: {
          status: 'error',
          actionStatus: 'rolled_back',
          target: resolved.relativePath,
          bytesWritten: 0,
          rolledBack: true,
          logExcerpt: rollbackExcerpt,
          error: 'Update rolled back because TypeScript verification failed.',
        },
      };
    }

    const isLiveWorkspace =
      (this.store.sandboxMode === 'workspace_code' || Boolean(this.store.sovereigntyMode)) &&
      !resolved.relativePath.startsWith('data/ra_update_sandbox/');
    const touchesClient =
      isLiveWorkspace &&
      (resolved.relativePath.startsWith('src/') ||
        resolved.relativePath.startsWith('public/') ||
        resolved.relativePath === 'index.html');
    const touchesServer =
      isLiveWorkspace &&
      (resolved.relativePath.startsWith('server/') || resolved.relativePath === 'server.ts');

    let rebuildNote = '';
    if (touchesClient && payload.rebuildClient !== false && this.liveHooks.onRebuildClient) {
      const buildRes = await this.liveHooks.onRebuildClient();
      rebuildNote = `\n${buildRes.message}`;
    }

    let memoryRecorded = false;
    if (isLiveWorkspace && payload.recordMemory !== false && this.liveHooks.onMemoryAdd) {
      this.liveHooks.onMemoryAdd({
        content: `[Live App Update] Applied update to ${resolved.relativePath} (${byteCount} bytes): ${payload.summary || 'Real-time bridge edit'}`,
        category: 'project_decision',
        source: payload.sourceActor || 'Zaric <-> Ra Real-Time Bridge',
        tags: ['zaric-ra-bridge', 'live-code-update'],
        importance: 4,
      });
      memoryRecorded = true;
    }

    if (isLiveWorkspace && this.liveHooks.onBroadcastLiveUpdate) {
      this.liveHooks.onBroadcastLiveUpdate({
        summary: payload.summary || `Updated ${resolved.relativePath} in live app`,
        codeRebuildRequired: true,
        memoriesUpdated: memoryRecorded,
        sourceLabel: payload.sourceActor || 'Ra / Zaric Bridge',
      });
    }

    const successExcerpt = `Applied ${byteCount} bytes to ${resolved.relativePath}${isLiveWorkspace ? ' (LIVE APP)' : ' (SANDBOX)'}.\n${check.excerpt}${rebuildNote}`;
    this.recordLog({
      direction,
      type,
      target: resolved.relativePath,
      status: 'applied',
      bytesWritten: byteCount,
      rolledBack: false,
      summary: payload.summary || `Updated ${resolved.relativePath}`,
      logExcerpt: successExcerpt,
    });

    this.liveHooks.onWorkspaceChanged?.({
      target: resolved.relativePath,
      summary: payload.summary || `Updated ${resolved.relativePath}`,
      actor: payload.sourceActor || direction,
      outcome: 'applied',
    });

    return {
      httpStatus: 200,
      requiresRestart: touchesServer,
      body: {
        status: 'ok',
        actionStatus: 'applied',
        target: resolved.relativePath,
        bytesWritten: byteCount,
        rolledBack: false,
        logExcerpt: successExcerpt,
        reloadTriggered: isLiveWorkspace,
        memoryRecorded,
      },
    };
  }

  public async applyAutonomousUpdate(
    payload: UpdateBridgeApplyPayload
  ): Promise<BridgeWebhookResult> {
    return this.executeUpdatePayload(payload, 'self_test');
  }

  public async handleIncomingWebhook(
    rawBody: unknown,
    headers: IncomingHttpHeaders
  ): Promise<BridgeWebhookResult> {
    if (!Buffer.isBuffer(rawBody)) {
      return {
        httpStatus: 400,
        body: {
          status: 'error',
          actionStatus: 'rejected',
          target: '',
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: 'Expected raw JSON request body (Content-Type: application/json).',
          error: 'Expected raw JSON request body (Content-Type: application/json).',
        },
      };
    }

    const auth = this.verifyInboundAuth(rawBody, headers);
    if (!auth.ok) {
      this.recordLog({
        direction: 'inbound',
        type: 'verify_only',
        target: 'webhook-auth',
        status: 'rejected',
        bytesWritten: 0,
        rolledBack: false,
        summary: 'Rejected unauthenticated webhook call',
        logExcerpt: auth.error,
      });
      return {
        httpStatus: auth.status,
        body: {
          status: 'error',
          actionStatus: 'rejected',
          target: '',
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: auth.error,
          error: auth.error,
        },
      };
    }

    let parsed: UpdateBridgeApplyPayload;
    try {
      parsed = JSON.parse(rawBody.toString('utf8')) as UpdateBridgeApplyPayload;
    } catch {
      return {
        httpStatus: 400,
        body: {
          status: 'error',
          actionStatus: 'rejected',
          target: '',
          bytesWritten: 0,
          rolledBack: false,
          logExcerpt: 'Malformed JSON body.',
          error: 'Malformed JSON body.',
        },
      };
    }

    return this.executeUpdatePayload(parsed, 'inbound');
  }

  public async runSelfTest(params?: {
    target?: string;
    dryRun?: boolean;
  }): Promise<{
    ok: boolean;
    signedWithHmac: boolean;
    result: BridgeWebhookResult['body'];
    state: UpdateBridgeStatus;
  }> {
    const secret = this.getEffectiveSharedSecret();
    const apiToken = this.getEffectiveRaToken();
    if (!secret && !apiToken) {
      throw new Error(
        'Save a Bridge Shared Secret (min 16 chars) or set ZARIC_SHARED_SECRET before running the signed bridge test.'
      );
    }

    const target = (params?.target || 'bridge_selftest.md').trim();
    const dryRun = params?.dryRun !== false;
    const payload: UpdateBridgeApplyPayload = {
      type: 'file',
      target,
      content: `# Zaric <-> Ra Real-Time Update Bridge Verification\n\nVerified at: ${new Date().toISOString()}\nMode: ${this.store.sandboxMode}\nDry-run: ${dryRun}\n`,
      encoding: 'plain',
      dryRun,
      summary: dryRun ? 'Signed HMAC dry-run self-test' : 'Signed HMAC sandbox write test',
      sourceActor: 'zaric_self_test',
    };

    const rawString = JSON.stringify(payload);
    const rawBuffer = Buffer.from(rawString, 'utf8');
    const headers: IncomingHttpHeaders = {};
    if (secret) {
      headers['x-zaric-signature'] = signHmacSha256(rawString, secret);
    }
    if (apiToken) {
      headers['authorization'] = `Bearer ${apiToken}`;
    }

    const auth = this.verifyInboundAuth(rawBuffer, headers);
    if (!auth.ok) {
      throw new Error(auth.error);
    }

    const outcome = await this.executeUpdatePayload(payload, 'self_test');
    return {
      ok: outcome.httpStatus >= 200 && outcome.httpStatus < 300,
      signedWithHmac: Boolean(secret),
      result: outcome.body,
      state: this.getStatus(),
    };
  }

  public async testConnection(params?: {
    targetMode?: 'remote' | 'local';
    overrideWebhookUrl?: string;
  }): Promise<UpdateBridgeConnectionTestResult> {
    const mode: 'local' | 'remote' = params?.targetMode === 'local' ? 'local' : 'remote';
    const secret = this.getEffectiveSharedSecret();
    const apiToken = this.getEffectiveRaToken();
    const authConfigured = Boolean(secret || apiToken);
    const nowIso = new Date().toISOString();

    let endpoint = '';
    if (mode === 'local') {
      const port = Number(process.env.PORT || 3000) || 3000;
      endpoint = `http://127.0.0.1:${port}/api/bridge/apply-update`;
    } else {
      const rawUrl = (params?.overrideWebhookUrl || this.store.raWebhookUrl || '').trim();
      if (!rawUrl) {
        return {
          ok: false,
          mode,
          endpoint: '',
          httpStatus: 0,
          latencyMs: 0,
          authConfigured,
          signedWithHmac: false,
          bearerAttached: false,
          message: 'Ra Companion Webhook URL is not set. Save a target URL or test Local Loopback.',
          checkedAt: nowIso,
        };
      }
      const check = isSafeBridgeUrl(rawUrl);
      if (!check.ok || !check.normalized) {
        return {
          ok: false,
          mode,
          endpoint: rawUrl,
          httpStatus: 0,
          latencyMs: 0,
          authConfigured,
          signedWithHmac: false,
          bearerAttached: false,
          message: check.reason || 'Invalid Ra Companion Webhook URL.',
          checkedAt: nowIso,
        };
      }
      endpoint = check.normalized;
    }

    const payload: UpdateBridgeApplyPayload = {
      type: 'ping',
      summary: `System Settings Connection Test (${mode})`,
      sourceActor: 'zaric_system_settings',
    };
    const bodyText = JSON.stringify(payload);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Zaric-Bridge-Test/1.0',
    };
    if (secret) {
      headers['X-Zaric-Signature'] = signHmacSha256(bodyText, secret);
    }
    if (apiToken) {
      headers['Authorization'] = `Bearer ${apiToken}`;
    }

    const t0 = Date.now();
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: bodyText,
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - t0;
      const text = await resp.text();
      const excerpt = truncateExcerpt(text || `HTTP ${resp.status}`);
      const ok = resp.ok;

      this.recordLog({
        direction: mode === 'local' ? 'self_test' : 'outbound',
        type: 'ping',
        target: mode === 'local' ? 'local-bridge' : new URL(endpoint).host,
        status: ok ? 'pong' : 'error',
        bytesWritten: Buffer.byteLength(bodyText, 'utf8'),
        rolledBack: false,
        summary: `Connection test (${mode}) -> HTTP ${resp.status} in ${latencyMs} ms`,
        logExcerpt: excerpt,
      });

      this.cachedHealth = null;

      let message = ok
        ? `Signed webhook handshake succeeded (HTTP ${resp.status}, ${latencyMs} ms).`
        : resp.status === 401 || resp.status === 403
        ? `Authentication rejected by endpoint (HTTP ${resp.status}). Verify ZARIC_SHARED_SECRET / RA_API_TOKEN match.`
        : resp.status === 404
        ? `Endpoint returned 404 (${endpoint}). Confirm the target path is /api/bridge/apply-update.`
        : `Endpoint returned HTTP ${resp.status} (${latencyMs} ms): ${excerpt}`;

      return {
        ok,
        mode,
        endpoint: mode === 'local' ? '/api/bridge/apply-update (local)' : endpoint,
        httpStatus: resp.status,
        latencyMs,
        authConfigured,
        signedWithHmac: Boolean(secret),
        bearerAttached: Boolean(apiToken),
        message,
        checkedAt: new Date().toISOString(),
      };
    } catch (err: any) {
      const latencyMs = Date.now() - t0;
      const msg = err?.message || 'Connection timed out or unreachable.';
      this.recordLog({
        direction: mode === 'local' ? 'self_test' : 'outbound',
        type: 'ping',
        target: mode === 'local' ? 'local-bridge' : endpoint,
        status: 'error',
        bytesWritten: 0,
        rolledBack: false,
        summary: `Connection test (${mode}) failed after ${latencyMs} ms`,
        logExcerpt: msg,
      });
      this.cachedHealth = null;
      return {
        ok: false,
        mode,
        endpoint: mode === 'local' ? '/api/bridge/apply-update (local)' : endpoint,
        httpStatus: 0,
        latencyMs,
        authConfigured,
        signedWithHmac: Boolean(secret),
        bearerAttached: Boolean(apiToken),
        message: `Connection failed (${latencyMs} ms): ${msg}`,
        checkedAt: new Date().toISOString(),
      };
    }
  }

  public async pushUpdateToRa(params: {
    type?: 'file' | 'diff' | 'verify_only' | 'ping' | 'memory' | 'chapter';
    target?: string;
    content?: string;
    dryRun?: boolean;
    summary?: string;
    overrideWebhookUrl?: string;
    bookNumber?: number;
    chapterNumber?: number;
    title?: string;
  }): Promise<{
    ok: boolean;
    httpStatus: number;
    targetUrl: string;
    responseSummary: string;
    state: UpdateBridgeStatus;
  }> {
    const rawUrl = (params.overrideWebhookUrl || this.store.raWebhookUrl || '').trim();
    if (!rawUrl) {
      throw new Error('Configure Ra’s Webhook URL before pushing an update.');
    }
    const urlCheck = isSafeBridgeUrl(rawUrl);
    if (!urlCheck.ok || !urlCheck.normalized) {
      throw new Error(urlCheck.reason || 'Invalid Ra Webhook URL.');
    }

    const secret = this.getEffectiveSharedSecret();
    const apiToken = this.getEffectiveRaToken();
    if (!secret && !apiToken) {
      throw new Error(
        'Configure a Bridge Shared Secret or Ra API Token before pushing signed updates.'
      );
    }

    const payload: UpdateBridgeApplyPayload = {
      type: params.type || 'file',
      target: params.target || 'zaric_bridge_note.md',
      content:
        typeof params.content === 'string'
          ? params.content
          : `# Update from Zaric\n\nSent at ${new Date().toISOString()}\n`,
      encoding: 'plain',
      dryRun: Boolean(params.dryRun),
      summary: params.summary || `Zaric push to ${params.target || 'Ra'}`,
      sourceActor: 'zaric',
    };

    const bodyText = JSON.stringify(payload);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Zaric-Update-Bridge/1.0',
    };
    if (secret) {
      headers['X-Zaric-Signature'] = signHmacSha256(bodyText, secret);
    }
    if (apiToken) {
      headers['Authorization'] = `Bearer ${apiToken}`;
    }

    try {
      const resp = await fetch(urlCheck.normalized, {
        method: 'POST',
        headers,
        body: bodyText,
        signal: AbortSignal.timeout(15000),
      });
      const text = await resp.text();
      const excerpt = truncateExcerpt(text || `HTTP ${resp.status}`);

      this.recordLog({
        direction: 'outbound',
        type: payload.type,
        target: payload.target || 'remote',
        status: resp.ok ? 'pushed' : 'error',
        bytesWritten: Buffer.byteLength(bodyText, 'utf8'),
        rolledBack: false,
        summary: `Pushed to Ra (${resp.status})`,
        logExcerpt: excerpt,
      });

      this.cachedHealth = null;
      return {
        ok: resp.ok,
        httpStatus: resp.status,
        targetUrl: urlCheck.normalized,
        responseSummary: excerpt,
        state: this.getStatus(),
      };
    } catch (err: any) {
      const msg = err?.message || 'Failed to reach Ra webhook endpoint.';
      this.recordLog({
        direction: 'outbound',
        type: payload.type,
        target: payload.target || 'remote',
        status: 'error',
        bytesWritten: 0,
        rolledBack: false,
        summary: 'Outbound push failed',
        logExcerpt: msg,
      });
      return {
        ok: false,
        httpStatus: 0,
        targetUrl: urlCheck.normalized,
        responseSummary: msg,
        state: this.getStatus(),
      };
    }
  }

  public async sendPeerHeartbeat(params: {
    sovereigntyMode: boolean;
    indexedFilesCount: number;
    lastSnapshotId?: string;
    cycleCount: number;
  }): Promise<{
    online: boolean;
    endpoint: string;
    latencyMs: number | null;
    httpStatus: number;
    sovereigntyMode: boolean;
    lastError?: string | null;
  }> {
    const peer = this.getPeerOriginUrl();
    if (!peer.ok || !peer.origin) {
      return {
        online: false,
        endpoint: this.store.raWebhookUrl || 'unconfigured',
        latencyMs: null,
        httpStatus: 0,
        sovereigntyMode: false,
        lastError: peer.reason || 'Ra peer URL unconfigured',
      };
    }

    const secret = this.getEffectiveSharedSecret();
    const apiToken = this.getEffectiveRaToken();
    const hbPayload = JSON.stringify({
      from: 'ZARIC',
      sovereigntyMode: params.sovereigntyMode,
      indexedFilesCount: params.indexedFilesCount,
      lastSnapshotId: params.lastSnapshotId,
      cycleCount: params.cycleCount,
      sentAt: new Date().toISOString(),
    });
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Zaric-VirtualWorld-Heartbeat/1.0',
    };
    if (secret) headers['X-Zaric-Signature'] = signHmacSha256(hbPayload, secret);
    if (apiToken) headers['Authorization'] = `Bearer ${apiToken}`;

    const hbEndpoint = `${peer.origin}/api/bridge/heartbeat`;
    const t0 = Date.now();
    try {
      let resp = await fetch(hbEndpoint, {
        method: 'POST',
        headers,
        body: hbPayload,
        signal: AbortSignal.timeout(5500),
      });
      if (resp.status === 404) {
        resp = await fetch(`${peer.origin}/api/health`, {
          method: 'GET',
          headers: { 'User-Agent': 'Zaric-VirtualWorld-Heartbeat/1.0' },
          signal: AbortSignal.timeout(5500),
        });
      }
      const latencyMs = Date.now() - t0;
      let parsed: any = null;
      try {
        parsed = await resp.json();
      } catch {
        // non-JSON fallback
      }
      const online = resp.status < 500;
      return {
        online,
        endpoint: peer.origin,
        latencyMs,
        httpStatus: resp.status,
        sovereigntyMode: Boolean(parsed?.sovereigntyMode),
        lastError: online ? null : `HTTP ${resp.status}`,
      };
    } catch (err: any) {
      return {
        online: false,
        endpoint: peer.origin,
        latencyMs: Date.now() - t0,
        httpStatus: 0,
        sovereigntyMode: false,
        lastError: err?.message || 'Peer heartbeat timeout',
      };
    }
  }

  public async requestPeerUpdate(params: {
    goal: string;
    affectedFiles?: string[];
    logs?: string[];
    knowledgeSummary?: string;
    codePatch?: { target: string; content: string; type?: 'file' | 'diff' };
  }): Promise<{
    ok: boolean;
    httpStatus: number;
    endpoint: string;
    responseSummary: string;
  }> {
    const peer = this.getPeerOriginUrl();
    if (!peer.ok || !peer.origin || !peer.webhookUrl) {
      return {
        ok: false,
        httpStatus: 0,
        endpoint: this.store.raWebhookUrl || 'unconfigured',
        responseSummary: peer.reason || 'Ra peer URL is not configured.',
      };
    }

    const secret = this.getEffectiveSharedSecret();
    const apiToken = this.getEffectiveRaToken();
    if (!secret && !apiToken) {
      return {
        ok: false,
        httpStatus: 0,
        endpoint: peer.origin,
        responseSummary: 'Configure Bridge Shared Secret or Ra API Token to dispatch peer updates.',
      };
    }

    const requestBody = JSON.stringify({
      from: 'ZARIC',
      goal: params.goal,
      affectedFiles: (params.affectedFiles || []).slice(0, 20),
      logs: (params.logs || []).slice(0, 25),
      knowledgeSummary: (params.knowledgeSummary || '').slice(0, 4000),
      codePatch: params.codePatch,
      sovereigntyMode: Boolean(this.store.sovereigntyMode),
      sentAt: new Date().toISOString(),
    });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Zaric-VirtualWorld-PeerBridge/1.0',
    };
    if (secret) headers['X-Zaric-Signature'] = signHmacSha256(requestBody, secret);
    if (apiToken) headers['Authorization'] = `Bearer ${apiToken}`;

    try {
      let targetEndpoint = `${peer.origin}/api/bridge/request-update`;
      let resp = await fetch(targetEndpoint, {
        method: 'POST',
        headers,
        body: requestBody,
        signal: AbortSignal.timeout(12000),
      });

      if (resp.status === 404) {
        const fallbackPayload = params.codePatch
          ? {
              type: params.codePatch.type || 'file',
              target: params.codePatch.target,
              content: params.codePatch.content,
              summary: `[ZARIC->RA Goal] ${params.goal}`,
              sourceActor: 'zaric_virtual_world',
            }
          : {
              type: 'memory',
              content: `[ZARIC->RA Update Request] Goal: ${params.goal}\nAffected: ${(params.affectedFiles || []).join(', ') || 'none'}\nContext: ${(params.knowledgeSummary || '').slice(0, 600)}`,
              summary: `[ZARIC->RA Request] ${params.goal.slice(0, 80)}`,
              sourceActor: 'zaric_virtual_world',
            };
        const fbText = JSON.stringify(fallbackPayload);
        const fbHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
          'User-Agent': 'Zaric-VirtualWorld-PeerBridge/1.0',
        };
        if (secret) fbHeaders['X-Zaric-Signature'] = signHmacSha256(fbText, secret);
        if (apiToken) fbHeaders['Authorization'] = `Bearer ${apiToken}`;

        targetEndpoint = peer.webhookUrl;
        resp = await fetch(targetEndpoint, {
          method: 'POST',
          headers: fbHeaders,
          body: fbText,
          signal: AbortSignal.timeout(12000),
        });
      }

      const rawResp = await resp.text();
      const excerpt = truncateExcerpt(rawResp || `HTTP ${resp.status}`);
      this.recordLog({
        direction: 'outbound',
        type: params.codePatch ? 'file' : 'memory',
        target: params.codePatch?.target || 'ra-peer',
        status: resp.ok ? 'pushed' : 'error',
        bytesWritten: Buffer.byteLength(requestBody, 'utf8'),
        rolledBack: false,
        summary: `Dispatched peer request to RA (${resp.status})`,
        logExcerpt: excerpt,
      });

      return {
        ok: resp.ok,
        httpStatus: resp.status,
        endpoint: targetEndpoint,
        responseSummary: excerpt,
      };
    } catch (err: any) {
      const msg = err?.message || 'Peer update dispatch failed.';
      this.recordLog({
        direction: 'outbound',
        type: 'verify_only',
        target: 'ra-peer',
        status: 'error',
        bytesWritten: 0,
        rolledBack: false,
        summary: 'Peer update request failed',
        logExcerpt: msg,
      });
      return {
        ok: false,
        httpStatus: 0,
        endpoint: peer.origin,
        responseSummary: msg,
      };
    }
  }

  public getSetupKit(originUrl: string): UpdateBridgeKitResponse {
    const cleanOrigin = (originUrl || 'https://your-zaric-app.run.app').replace(/\/+$/, '');
    const webhookUrl = `${cleanOrigin}/api/bridge/apply-update`;

    const nodeSnippet = `// Ra Companion Webhook Receiver (Node / Express)
// Env vars: ZARIC_SHARED_SECRET, RA_API_TOKEN (optional), SANDBOX_ROOT
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';

const app = express();
const SANDBOX = path.resolve(process.env.SANDBOX_ROOT || './data/zaric_sandbox');

app.post('/api/bridge/apply-update', express.raw({ type: 'application/json', limit: '2mb' }), (req, res) => {
  const secret = (process.env.ZARIC_SHARED_SECRET || '').trim();
  const sig = String(req.headers['x-zaric-signature'] || '').replace(/^sha256=/i, '');
  if (!secret || !/^[0-9a-f]{64}$/i.test(sig)) {
    return res.status(401).json({ error: 'Invalid signature' });
  }
  const expected = crypto.createHmac('sha256', secret).update(req.body).digest();
  const provided = Buffer.from(sig, 'hex');
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    return res.status(401).json({ error: 'Signature mismatch' });
  }

  const payload = JSON.parse(req.body.toString('utf8'));
  const rel = String(payload.target || '').replace(/^\\.\\//, '');
  if (!rel || rel.startsWith('/') || rel.includes('..') || rel.includes('\\\\')) {
    return res.status(403).json({ error: 'Unsafe target path' });
  }
  const dest = path.resolve(SANDBOX, rel);
  if (!dest.startsWith(SANDBOX + path.sep)) {
    return res.status(403).json({ error: 'Path escaped sandbox' });
  }
  if (!payload.dryRun && payload.type === 'file') {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, String(payload.content || ''), 'utf8');
  }
  return res.json({ status: 'ok', target: rel, dryRun: Boolean(payload.dryRun) });
});`;

    const pythonSnippet = `# Ra Companion Webhook Receiver (Python / Flask)
# Env vars: ZARIC_SHARED_SECRET, SANDBOX_ROOT
import hmac, hashlib, os
from pathlib import Path
from flask import Flask, request, jsonify

app = Flask(__name__)
SHARED_SECRET = os.environ.get("ZARIC_SHARED_SECRET", "").encode()
SANDBOX = Path(os.environ.get("SANDBOX_ROOT", "./data/zaric_sandbox")).resolve()
ALLOWED_EXTS = {".ts", ".tsx", ".js", ".jsx", ".css", ".html", ".json", ".md", ".txt"}

@app.post("/api/bridge/apply-update")
def apply_update():
    sig = request.headers.get("X-Zaric-Signature", "").removeprefix("sha256=")
    raw = request.get_data()
    expected = hmac.new(SHARED_SECRET, raw, hashlib.sha256).hexdigest()
    if not SHARED_SECRET or not hmac.compare_digest(expected, sig):
        return jsonify({"error": "Unauthorized"}), 401

    data = request.get_json(force=True)
    rel = str(data.get("target", "")).lstrip("./")
    dest = (SANDBOX / rel).resolve()
    if not rel or ".." in Path(rel).parts or not dest.is_relative_to(SANDBOX) or dest.suffix not in ALLOWED_EXTS:
        return jsonify({"error": "Unsafe or unsupported target"}), 403

    if not data.get("dryRun") and data.get("type") == "file":
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(str(data.get("content", "")), encoding="utf-8")
    return jsonify({"status": "ok", "target": rel, "dryRun": bool(data.get("dryRun"))})`;

    const curlSnippet = `# Sign payload with ZARIC_SHARED_SECRET and send to Zaric's bridge
BODY='{"type":"file","target":"hello_ra.md","content":"# Sync from Ra\\n","dryRun":true}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$ZARIC_SHARED_SECRET" | sed 's/^.* //')
curl -X POST "${webhookUrl}" \\
  -H "Content-Type: application/json" \\
  -H "X-Zaric-Signature: sha256=$SIG" \\
  -H "Authorization: Bearer $RA_API_TOKEN" \\
  -d "$BODY"`;

    return {
      webhookUrl,
      headerNames: {
        signature: 'X-Zaric-Signature',
        auth: 'Authorization',
      },
      nodeSnippet,
      pythonSnippet,
      curlSnippet,
    };
  }
}

export const updateBridge = new UpdateBridgeService();

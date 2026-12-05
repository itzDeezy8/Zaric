import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const QUOTA_FILE = path.join(DATA_DIR, 'gemini_quota_state.json');

interface PersistedQuotaState {
  cooldownUntilByModel: Record<string, number>;
  lastQuotaReasonByModel: Record<string, string>;
  updatedAt: string;
}

function formatDurationHuman(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m`;
  }
  return `${totalSec}s`;
}

function extractRetryDelayMs(message: string): number {
  const retryMatch = message.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (retryMatch?.[1]) {
    const sec = Math.ceil(Number(retryMatch[1]));
    if (Number.isFinite(sec) && sec > 0) {
      // Clamp cooldown at 24h max so stale clocks never lock forever
      return Math.min(24 * 60 * 60 * 1000, sec * 1000);
    }
  }
  const humanMatch = message.match(/Please retry in\s+(?:(\d+)h)?(?:(\d+)m)?(\d+(?:\.\d+)?)s/i);
  if (humanMatch) {
    const h = Number(humanMatch[1] || 0);
    const m = Number(humanMatch[2] || 0);
    const s = Math.ceil(Number(humanMatch[3] || 0));
    const totalMs = (h * 3600 + m * 60 + s) * 1000;
    if (totalMs > 0) {
      return Math.min(24 * 60 * 60 * 1000, totalMs);
    }
  }
  if (/per\s*day|PerDay|quotaValue":"20"/i.test(message)) {
    return 60 * 60 * 1000;
  }
  return 10 * 60 * 1000;
}

class GeminiQuotaGuard {
  private state: PersistedQuotaState;
  private loggedOnceWindows = new Map<string, number>();

  constructor() {
    this.state = this.load();
  }

  private load(): PersistedQuotaState {
    try {
      if (fs.existsSync(QUOTA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(QUOTA_FILE, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return {
            cooldownUntilByModel:
              parsed.cooldownUntilByModel && typeof parsed.cooldownUntilByModel === 'object'
                ? parsed.cooldownUntilByModel
                : {},
            lastQuotaReasonByModel:
              parsed.lastQuotaReasonByModel && typeof parsed.lastQuotaReasonByModel === 'object'
                ? parsed.lastQuotaReasonByModel
                : {},
            updatedAt: String(parsed.updatedAt || new Date().toISOString()),
          };
        }
      }
    } catch {
      // ignore corrupted file
    }
    return {
      cooldownUntilByModel: {},
      lastQuotaReasonByModel: {},
      updatedAt: new Date().toISOString(),
    };
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      this.state.updatedAt = new Date().toISOString();
      fs.writeFileSync(QUOTA_FILE, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // non-fatal
    }
  }

  public isQuotaError(err: unknown): boolean {
    const msg = err instanceof Error ? err.message : String(err || '');
    const status = (err as { status?: number } | null)?.status;
    return (
      status === 429 ||
      /\b429\b/.test(msg) ||
      msg.includes('RESOURCE_EXHAUSTED') ||
      /exceeded your current quota/i.test(msg) ||
      /rate-limit|rate limit/i.test(msg)
    );
  }

  public isModelInCooldown(modelId: string): boolean {
    const until = this.state.cooldownUntilByModel[modelId] || 0;
    if (until <= Date.now()) {
      if (until > 0) {
        delete this.state.cooldownUntilByModel[modelId];
        delete this.state.lastQuotaReasonByModel[modelId];
        this.persist();
      }
      return false;
    }
    return true;
  }

  public getCooldownRemainingMs(modelId: string): number {
    const until = this.state.cooldownUntilByModel[modelId] || 0;
    return Math.max(0, until - Date.now());
  }

  public recordQuotaError(
    modelId: string,
    err: unknown
  ): { isQuota: boolean; cooldownUntil: number; summary: string } {
    if (!this.isQuotaError(err)) {
      return {
        isQuota: false,
        cooldownUntil: 0,
        summary: err instanceof Error ? err.message : String(err || 'Unknown Gemini error'),
      };
    }

    const msg = err instanceof Error ? err.message : String(err || '');
    const delayMs = extractRetryDelayMs(msg);
    const cooldownUntil = Date.now() + delayMs;
    const human = formatDurationHuman(delayMs);
    const summary = `Gemini Free Tier daily/rate quota reached for ${modelId} (resets in ~${human}). Falling back to Gemini Lite / Zaric Core until quota resets.`;

    this.state.cooldownUntilByModel[modelId] = cooldownUntil;
    this.state.lastQuotaReasonByModel[modelId] = summary;
    this.persist();

    return {
      isQuota: true,
      cooldownUntil,
      summary,
    };
  }

  public pickAvailableModel(
    preferredOrder: string[] = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']
  ): string | null {
    for (const modelId of preferredOrder) {
      if (!this.isModelInCooldown(modelId)) {
        return modelId;
      }
    }
    return null;
  }

  public pickPreferredModels(
    preferredOrder: string[] = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']
  ): string[] {
    return Array.from(new Set(preferredOrder)).filter(m => !this.isModelInCooldown(m));
  }

  public formatReadableError(
    err: unknown,
    fallback: string = 'Gemini API request could not complete.'
  ): string {
    const raw = err instanceof Error ? err.message : String(err || '');
    if (!raw.trim()) return fallback;

    let extractedMsg = raw.trim();
    let parsedModel = '';
    try {
      const parsed = JSON.parse(extractedMsg);
      if (parsed?.error?.message) {
        extractedMsg = String(parsed.error.message);
      }
      const details = parsed?.error?.details;
      if (Array.isArray(details)) {
        for (const d of details) {
          const violations = d?.violations;
          if (Array.isArray(violations)) {
            for (const v of violations) {
              if (v?.quotaDimensions?.model) {
                parsedModel = String(v.quotaDimensions.model);
                break;
              }
            }
          }
        }
      }
    } catch {
      // plain string
    }

    if (this.isQuotaError(err) || this.isQuotaError(extractedMsg)) {
      const delayMs = extractRetryDelayMs(raw);
      const human = formatDurationHuman(delayMs);
      const modelMatch = extractedMsg.match(/model:\s*([a-z0-9._-]+)/i);
      const modelLabel = parsedModel || modelMatch?.[1] || 'Gemini model';
      return `Free Tier quota reached for ${modelLabel} (resets in ~${human}). The app automatically falls back to Gemini Lite and Zaric Core while quota resets.`;
    }

    return extractedMsg;
  }

  public getCooldownNotice(
    models: string[] = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']
  ): string {
    let shortestRemaining = Number.POSITIVE_INFINITY;
    let earliestModel = models[0] || 'gemini-4-hydrogen';
    for (const m of models) {
      const rem = this.getCooldownRemainingMs(m);
      if (rem > 0 && rem < shortestRemaining) {
        shortestRemaining = rem;
        earliestModel = m;
      }
    }
    if (Number.isFinite(shortestRemaining) && shortestRemaining > 0) {
      return `Free Tier quota reached for ${earliestModel} (resets in ~${formatDurationHuman(
        shortestRemaining
      )}). Automatically routing through Gemini 3.1 Flash Lite and Zaric Core until reset.`;
    }
    return 'Gemini API quota temporarily reached; waiting for reset.';
  }

  public shouldLogCooldownOnce(scopeKey: string, ttlMs: number = 30 * 60 * 1000): boolean {
    const now = Date.now();
    const nextAllowed = this.loggedOnceWindows.get(scopeKey) || 0;
    if (now < nextAllowed) return false;
    this.loggedOnceWindows.set(scopeKey, now + ttlMs);
    return true;
  }
}

export const geminiQuotaGuard = new GeminiQuotaGuard();

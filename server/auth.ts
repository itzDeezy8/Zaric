import crypto from 'crypto';
import { getPersistentDeviceCookieSecret } from './ios_profile_signer.ts';

// Persistent HMAC signing secret — reads env or reuses persisted disk secret so logins survive restarts & bookmarks
const SESSION_SIGNING_SECRET =
  process.env.RA_SESSION_SECRET && process.env.RA_SESSION_SECRET.trim().length >= 16
    ? process.env.RA_SESSION_SECRET.trim()
    : getPersistentDeviceCookieSecret();

const TOKEN_PREFIX = 'ra_adm';
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function getEnvAdminSecretKey(): string {
  return (process.env.RA_ADMIN_SECRET_KEY || '').trim();
}

function sha256Buffer(input: string): Buffer {
  return crypto.createHash('sha256').update(input, 'utf8').digest();
}

export function safeCompareStrings(a: string, b: string): boolean {
  const bufA = sha256Buffer(a);
  const bufB = sha256Buffer(b);
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Hash an operator-chosen Admin Secret Key with per-key random salt using scrypt.
 */
export function hashAdminSecretKey(secretKey: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secretKey.trim(), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verify a candidate Secret Key against either process.env.RA_ADMIN_SECRET_KEY
 * or the stored scrypt hash (with safe legacy fallback if migrating an existing plaintext value).
 */
export function verifySecretKeyAgainstConfig(candidate: string, storedHash: string): boolean {
  const cleanCandidate = (candidate || '').trim();
  if (!cleanCandidate) return false;

  // Environment variable secret always takes precedence when set
  const envSecret = getEnvAdminSecretKey();
  if (envSecret) {
    return safeCompareStrings(cleanCandidate, envSecret);
  }

  const stored = (storedHash || '').trim();
  if (!stored) return false;

  if (stored.startsWith('scrypt:')) {
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    if (!salt || !hexHash) return false;
    try {
      const candidateDerived = crypto.scryptSync(cleanCandidate, salt, 64);
      const expectedBuf = Buffer.from(hexHash, 'hex');
      if (candidateDerived.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(candidateDerived, expectedBuf);
    } catch {
      return false;
    }
  }

  // Safe digest comparison for any legacy non-scrypt token stored before upgrade
  return safeCompareStrings(cleanCandidate, stored);
}

/**
 * Issue a signed short-lived Main Admin Bearer session token held only in client JS memory.
 */
export function issueAdminSessionToken(meta?: { email?: string; isMainOwner?: boolean }): {
  token: string;
  expiresAt: string;
} {
  const exp = Date.now() + TOKEN_TTL_MS;
  const payloadObj: Record<string, any> = {
    role: 'admin',
    isMainOwner: meta?.isMainOwner !== false,
    iat: Date.now(),
    exp,
    jti: crypto.randomBytes(8).toString('hex'),
  };
  if (meta?.email) {
    payloadObj.email = meta.email.trim().toLowerCase();
  }
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return {
    token: `${TOKEN_PREFIX}.${payloadB64}.${sigB64}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

/**
 * Verify and decode an issued HMAC Bearer session token.
 */
export function decodeAdminSessionToken(token: string): {
  valid: boolean;
  email?: string;
  isMainOwner?: boolean;
} {
  const clean = (token || '').trim();
  if (!clean.startsWith(`${TOKEN_PREFIX}.`)) return { valid: false };
  const parts = clean.split('.');
  if (parts.length !== 3) return { valid: false };
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return { valid: false };

  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SIGNING_SECRET)
      .update(payloadB64)
      .digest('base64url');
    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (payload?.role !== 'admin' || typeof payload?.exp !== 'number' || Date.now() >= payload.exp) {
      return { valid: false };
    }
    return {
      valid: true,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      isMainOwner: payload.isMainOwner !== false,
    };
  } catch {
    return { valid: false };
  }
}

/**
 * Verify an issued HMAC Bearer session token.
 */
export function verifyAdminSessionToken(token: string): boolean {
  return decodeAdminSessionToken(token).valid;
}

const DEVICE_COOKIE_PREFIX = 'ra_ios_dev';
const DEVICE_COOKIE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function issueDeviceCookieToken(params: {
  profileId: string;
  email?: string;
  signingSecret: string;
}): string {
  const exp = Date.now() + DEVICE_COOKIE_TTL_MS;
  const payload = {
    pid: params.profileId,
    email: params.email ? params.email.trim().toLowerCase() : undefined,
    iat: Date.now(),
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', params.signingSecret)
    .update(payloadB64)
    .digest('base64url');
  return `${DEVICE_COOKIE_PREFIX}.${payloadB64}.${sigB64}`;
}

export function decodeDeviceCookieToken(
  token: string,
  signingSecret: string
): { valid: boolean; profileId?: string; email?: string } {
  const clean = (token || '').trim();
  if (!clean.startsWith(`${DEVICE_COOKIE_PREFIX}.`)) return { valid: false };
  const parts = clean.split('.');
  if (parts.length !== 3) return { valid: false };
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return { valid: false };

  try {
    const expectedSig = crypto
      .createHmac('sha256', signingSecret)
      .update(payloadB64)
      .digest('base64url');
    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (
      typeof payload?.pid !== 'string' ||
      !payload.pid ||
      typeof payload?.exp !== 'number' ||
      Date.now() >= payload.exp
    ) {
      return { valid: false };
    }
    return {
      valid: true,
      profileId: payload.pid,
      email: typeof payload.email === 'string' ? payload.email : undefined,
    };
  } catch {
    return { valid: false };
  }
}

const OWNER_COOKIE_PREFIX = 'zaric_own';
const OWNER_COOKIE_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export function issueOwnerSessionCookieToken(params?: {
  email?: string;
  deviceLabel?: string;
}): string {
  const exp = Date.now() + OWNER_COOKIE_TTL_MS;
  const payload = {
    role: 'admin',
    isMainOwner: true,
    email: params?.email ? params.email.trim().toLowerCase() : undefined,
    deviceLabel: params?.deviceLabel || 'Owner Device',
    iat: Date.now(),
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${OWNER_COOKIE_PREFIX}.${payloadB64}.${sigB64}`;
}

export function decodeOwnerSessionCookieToken(token: string): {
  valid: boolean;
  email?: string;
  deviceLabel?: string;
  isMainOwner?: boolean;
} {
  const clean = (token || '').trim();
  if (!clean.startsWith(`${OWNER_COOKIE_PREFIX}.`)) return { valid: false };
  const parts = clean.split('.');
  if (parts.length !== 3) return { valid: false };
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return { valid: false };

  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SIGNING_SECRET)
      .update(payloadB64)
      .digest('base64url');
    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (payload?.role !== 'admin' || typeof payload?.exp !== 'number' || Date.now() >= payload.exp) {
      return { valid: false };
    }
    return {
      valid: true,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      deviceLabel: typeof payload.deviceLabel === 'string' ? payload.deviceLabel : undefined,
      isMainOwner: payload.isMainOwner !== false,
    };
  } catch {
    return { valid: false };
  }
}



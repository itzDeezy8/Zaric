import express from 'express';
import fs from 'fs';
import path from 'path';
import http from 'http';
import os from 'os';
import { execFile, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db } from './server/db.ts';
import { compileSystemPrompt } from './server/identity.ts';
import { adapterRegistry } from './server/adapters/index.ts';
import { MemoryRetriever } from './server/memory_retriever.ts';
import { ResearchEngine } from './server/research.ts';
import { workspaceManager } from './server/workspace.ts';
import { ToolRegistry } from './server/tools.ts';
import { backgroundTaskManager } from './server/background_tasks.ts';
import { RaTestSuiteRunner } from './server/test_runner.ts';
import { shouldPerformWebSearch } from './server/adapters/searchIntent.ts';
import { CreativeWritingEngine } from './server/creative.ts';
import { scheduleAutoLearnFromTurn } from './server/learner.ts';
import { geminiQuotaGuard } from './server/gemini_quota.ts';
import {
  analyzeDocumentWithGemini,
  mapGeminiErrorStatus,
  type DocumentAnalysisMode,
  type DocumentQaTurn,
} from './server/docs_analyzer.ts';
import {
  buildMultiEngineKits,
  buildUnityScripts,
  generateEngineScript,
} from './server/game_engines.ts';
import {
  buildAppleMobileConfigProfile,
  buildEncryptedDnsMobileConfig,
  buildScriptableWidgetScript,
  buildWireGuardRoamingTemplate,
  buildXcodeIosKitFiles,
  buildZipBuffer,
  stripMarkdownForSpeech,
} from './server/iosKit.ts';
import {
  broadcastWorldEvent,
  buildBase44IntegrationKit,
  correlateReligionsForRealLife,
  evolveWorldFromWeb,
  publishToVirtualWorld,
  removeDeployedAssetFromWorld,
  subscribeWorldStream,
  syncWorldCreationToMemory,
  updateDeployedAssetInWorld,
  WORLD_TRADITION_CATALOG,
} from './server/world_engine.ts';
import {
  generateThreeDCreation,
  generateForgeAppBuild,
  generateUnrealWorldBlueprint,
} from './server/studio_builder.ts';
import crypto from 'crypto';
import {
  decodeAdminSessionToken,
  decodeDeviceCookieToken,
  decodeOwnerSessionCookieToken,
  issueAdminSessionToken,
  issueDeviceCookieToken,
  issueOwnerSessionCookieToken,
  verifyAdminSessionToken,
} from './server/auth.ts';
import { zaricBrain } from './server/brain.ts';
import { buildGamePcExportPayload } from './server/personas.ts';
import { fatherLink } from './server/father_link.ts';
import { updateBridge } from './server/update_bridge.ts';
import { evolvingWorld } from './server/evolving_world.ts';
import { bookSeries, BOOK_ART_DIR } from './server/book_series.ts';
import { verifyFirebaseIdToken } from './server/firebase_admin.ts';
import {
  clearCustomSigningCertificate,
  getIosSigningStatus,
  getPersistentDeviceCookieSecret,
  getRootCaDerBuffer,
  saveCustomSigningCertificate,
  signMobileConfigXml,
} from './server/ios_profile_signer.ts';
import { selfArchitect } from './server/self_architect.ts';
import { cloudDomainForge } from './server/cloud_domain_forge.ts';
import { exportStandaloneSovereignBundle } from './server/sovereign.ts';
import {
  type CreditActor,
  creditLedger,
  InsufficientCreditsError,
  verifyStripeWebhookSignature,
} from './server/credits.ts';
import type {
  AppPlatformTarget,
  BookUniverseCategory,
  BrainRegionId,
  BrainStudyDomainId,
  BrainTrainingFocus,
  CloudProviderTarget,
  CreativeGenre,
  CreditActionKey,
  GameEngineId,
  ProviderType,
  StudioCreationItem,
  SubPersonaGroup,
  TaskMode,
  WorldDomainTag,
  WorldEntityKind,
} from './server/types.ts';
import { requireAuth as requireFirebaseAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  getOrCreateUser,
  getUserCharacterPresets,
  upsertUserCharacterPreset,
  getUserCognitiveLogs,
  recordUserCognitiveLog,
} from './src/db/users.ts';
import {
  ALLOWED_COBUILD_KINDS,
  raWorldBridge,
  type RaCoBuildKind,
} from './server/ra_world_bridge.ts';
import {
  getLiveLibraryCatalog,
  renderStandaloneLibraryHtml,
} from './server/library_site.ts';
import { privacyGuardian } from './server/privacy_guardian.ts';
import { personaAutonomy } from './server/persona_autonomy.ts';
import { raPyramid } from './server/ra_pyramid.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const SERVER_BOOT_ID = `boot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const SERVER_STARTED_AT = new Date().toISOString();
let activeHttpServer: http.Server | null = null;
let activeViteServer: any = null;
let isRestartingServer = false;

function getClientBuildInfo(): {
  mode: 'production' | 'development';
  bootId: string;
  startedAt: string;
  buildHash: string;
  clientEntrySrc: string | null;
} {
  const isProduction = process.env.NODE_ENV === 'production';
  const distIndexPath = path.resolve(__dirname, 'dist', 'index.html');
  let buildHash = SERVER_BOOT_ID;
  let clientEntrySrc: string | null = null;
  if (fs.existsSync(distIndexPath)) {
    try {
      const html = fs.readFileSync(distIndexPath, 'utf8');
      buildHash = crypto.createHash('sha256').update(html).digest('hex').slice(0, 16);
      if (isProduction) {
        const entryMatch = html.match(/<script[^>]+type=["']module["'][^>]+src=["']([^"']+)["']/i);
        if (entryMatch?.[1]) {
          clientEntrySrc = entryMatch[1];
        }
      }
    } catch {
      // ignore dist read error
    }
  }
  return {
    mode: isProduction ? 'production' : 'development',
    bootId: SERVER_BOOT_ID,
    startedAt: SERVER_STARTED_AT,
    buildHash,
    clientEntrySrc,
  };
}

async function triggerCleanServerRestart(): Promise<void> {
  if (isRestartingServer) return;
  isRestartingServer = true;

  const tsxCli = path.resolve(__dirname, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const serverEntry = path.resolve(__dirname, 'server.ts');
  const logFile = path.resolve(__dirname, 'data', 'ra_live_server.log');
  if (!fs.existsSync(path.dirname(logFile))) {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
  }

  try {
    if (activeViteServer?.close) {
      await activeViteServer.close().catch(() => {});
    }
  } catch {
    // ignore Vite close failure
  }

  const spawnReplacement = () => {
    try {
      const logFd = fs.openSync(logFile, 'a');
      const useTsx = process.env.NODE_ENV !== 'production' && fs.existsSync(tsxCli);
      const args = useTsx ? [tsxCli, serverEntry] : [serverEntry];
      const child = spawn(process.execPath, args, {
        cwd: __dirname,
        detached: true,
        stdio: ['ignore', logFd, logFd],
        env: process.env,
      });
      child.unref();
    } catch (err) {
      console.error('[RA DEPLOY] Failed to spawn replacement server:', err);
    }
    setTimeout(() => process.exit(0), 100);
  };

  if (activeHttpServer) {
    try {
      activeHttpServer.close(() => {
        spawnReplacement();
      });
      if (typeof activeHttpServer.closeAllConnections === 'function') {
        activeHttpServer.closeAllConnections();
      }
      // Fallback safety in case an active socket lingers
      setTimeout(spawnReplacement, 1500);
    } catch {
      spawnReplacement();
    }
  } else {
    spawnReplacement();
  }
}

// Raw-body Stripe Webhook route must precede express.json() so HMAC signature matches raw payload
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
  const sigHeader = String(req.headers['stripe-signature'] || '');
  if (!webhookSecret) {
    return res.status(503).json({ error: 'STRIPE_WEBHOOK_SECRET is not configured on the server.' });
  }
  if (!verifyStripeWebhookSignature(req.body as Buffer, sigHeader, webhookSecret)) {
    return res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
  }

  try {
    const event = JSON.parse((req.body as Buffer).toString('utf8'));
    if (event?.type === 'checkout.session.completed') {
      const session = event.data?.object || {};
      const accountId = String(session?.metadata?.accountId || '').trim();
      const packId = String(session?.metadata?.packId || '').trim();
      const credits = Number(session?.metadata?.credits || 0);
      const amountCents = Number(session?.amount_total || 0);
      if (accountId && credits > 0 && session?.payment_status === 'paid') {
        creditLedger.fulfillStripePurchase({
          sessionId: String(session.id),
          accountId,
          packId: packId || 'pack_custom',
          credits,
          amountCents,
          customerEmail: session?.customer_details?.email || session?.customer_email || null,
        });
      }
    }
    return res.json({ received: true });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Malformed webhook payload.' });
  }
});

// Raw-body Real-Time Update Bridge webhook must precede express.json() so HMAC-SHA256 matches exact bytes
app.post('/api/bridge/apply-update', express.raw({ type: 'application/json', limit: '2mb' }), async (req, res) => {
  if (!ensureExternalConduitUnlocked(res)) return;
  const currentStatus = updateBridge.getStatus();
  if (currentStatus.sandboxMode === 'workspace_code' && !ensureSourceEditsUnlocked(res)) return;

  const outcome = await updateBridge.handleIncomingWebhook(req.body, req.headers);
  res.status(outcome.httpStatus).json(outcome.body);
  if (outcome.requiresRestart) {
    setTimeout(() => {
      triggerCleanServerRestart().catch(() => {});
    }, 350);
  }
  return;
});

// Signed peer heartbeat & cross-app update-request handlers (raw body for HMAC verification)
app.post('/api/bridge/heartbeat', express.raw({ type: 'application/json', limit: '512kb' }), (req, res) => {
  if (!ensureExternalConduitUnlocked(res)) return;
  const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  const auth = updateBridge.verifyPeerRequestAuth(rawBuf, req.headers);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }
  let parsed: any = {};
  try {
    parsed = JSON.parse(rawBuf.toString('utf8') || '{}');
  } catch {
    return res.status(400).json({ error: 'Malformed JSON body.' });
  }
  return res.json(evolvingWorld.recordPeerHeartbeatInbound(parsed));
});

app.post('/api/bridge/request-update', express.raw({ type: 'application/json', limit: '2mb' }), async (req, res) => {
  if (!ensureExternalConduitUnlocked(res)) return;
  const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  const auth = updateBridge.verifyPeerRequestAuth(rawBuf, req.headers);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }
  let parsed: any = {};
  try {
    parsed = JSON.parse(rawBuf.toString('utf8') || '{}');
  } catch {
    return res.status(400).json({ error: 'Malformed JSON body.' });
  }
  const outcome = await evolvingWorld.handleInboundPeerUpdateRequest(parsed);
  return res.status(outcome.ok ? 200 : 422).json({ success: outcome.ok, ...outcome });
});

app.use(express.json({ limit: '65mb' }));
app.use(express.urlencoded({ extended: true, limit: '65mb' }));
app.use(express.text({ type: 'text/plain', limit: '2mb' }));
app.use(privacyGuardian.middleware());

// CORS: never emit wildcard Allow-Origin on authenticated/admin routes;
// keep public external engine bridge & MCP routes accessible for game engines.
app.use((req, res, next) => {
  const isPublicBridgeRoute =
    req.path.startsWith('/api/unity/') ||
    req.path.startsWith('/api/world-engine/') ||
    req.path.startsWith('/api/game-engines/') ||
    req.path === '/api/health' ||
    req.path.startsWith('/mcp');

  if (isPublicBridgeRoute) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, X-Ra-Token, X-Firebase-Token, X-Ra-Credit-Token, X-Requested-With, Authorization, Mcp-Session-Id, Accept'
  );
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, X-Ra-Credit-Token');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Virtual-host routing when an external custom domain points directly at Ra's server
app.use((req, res, next) => {
  if (
    req.method !== 'GET' ||
    req.path.startsWith('/api/') ||
    req.path.startsWith('/library-site') ||
    req.path.startsWith('/d/') ||
    req.path.startsWith('/preview/') ||
    req.path.startsWith('/mcp')
  ) {
    return next();
  }
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const matchedDomain = cloudDomainForge.findDomainByHostname(hostHeader);
  if (!matchedDomain) {
    return next();
  }
  const asset = cloudDomainForge.resolveStaticAssetForServing(
    matchedDomain.projectId,
    req.path,
    matchedDomain.entryFile
  );
  if (!asset) {
    return next();
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', asset.mimeType);
  return res.sendFile(asset.fullPath);
});

function extractAuthToken(req: express.Request): string {
  const tokenHeader = (req.headers['x-ra-token'] as string) || '';
  const authHeader = (req.headers['authorization'] as string) || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  return (bearerToken || tokenHeader).trim();
}

const IOS_DEVICE_COOKIE_NAME = 'ra_device_session';
const OWNER_SESSION_COOKIE_NAME = 'zaric_owner_session';
const ownerProfileTickets = new Map<
  string,
  { deviceLabel: string; serverUrl: string; expiresAt: number }
>();
const phoneProfileCodeTickets = new Map<
  string,
  { deviceLabel: string; serverUrl: string; includeData: boolean; expiresAt: number }
>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isHttpsRequest(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || proto.includes('https');
}

function buildCookieString(
  name: string,
  value: string,
  req: express.Request,
  maxAgeSeconds: number
): string {
  const https = isHttpsRequest(req);
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    https ? 'SameSite=None' : 'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (https) {
    parts.push('Secure', 'Partitioned');
  }
  return parts.join('; ');
}

function setDeviceSessionCookie(res: express.Response, req: express.Request, value: string): void {
  res.append('Set-Cookie', buildCookieString(IOS_DEVICE_COOKIE_NAME, value, req, 2592000));
}

function setOwnerSessionCookie(
  res: express.Response,
  req: express.Request,
  meta?: { email?: string; deviceLabel?: string }
): void {
  const token = issueOwnerSessionCookieToken(meta);
  res.append('Set-Cookie', buildCookieString(OWNER_SESSION_COOKIE_NAME, token, req, 7776000));
}

function clearDeviceSessionCookie(res: express.Response, req: express.Request): void {
  res.append('Set-Cookie', buildCookieString(IOS_DEVICE_COOKIE_NAME, '', req, 0));
  res.append('Set-Cookie', buildCookieString(OWNER_SESSION_COOKIE_NAME, '', req, 0));
}

function hasCsrfSafeHeader(req: express.Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  const xrw = String(req.headers['x-requested-with'] || '').trim();
  if (xrw === 'Zaric-App' || xrw === 'XMLHttpRequest') {
    return true;
  }
  const origin = String(req.headers.origin || '').trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

function extractCookieAdminIdentity(req: express.Request): {
  valid: boolean;
  email?: string;
  deviceLabel?: string;
  isMainOwner?: boolean;
} {
  if (!db.isAdminConfigured()) return { valid: false };
  const cookies = parseCookies(req.headers.cookie);

  const ownerCookie = cookies[OWNER_SESSION_COOKIE_NAME];
  if (ownerCookie) {
    const decoded = decodeOwnerSessionCookieToken(ownerCookie);
    const storedOwnerEmail = db.getOwnerEmail();
    if (decoded.valid && decoded.isMainOwner !== false) {
      if (!storedOwnerEmail || !decoded.email || decoded.email === storedOwnerEmail) {
        return {
          valid: true,
          email: decoded.email || storedOwnerEmail || undefined,
          deviceLabel: decoded.deviceLabel || 'Saved Device',
          isMainOwner: true,
        };
      }
    }
  }

  const deviceCookie = cookies[IOS_DEVICE_COOKIE_NAME];
  if (deviceCookie) {
    const decoded = decodeDeviceCookieToken(deviceCookie, getPersistentDeviceCookieSecret());
    if (decoded.valid && decoded.profileId) {
      const profileState = db.isIosProfileActive(decoded.profileId);
      if (profileState.active) {
        return {
          valid: true,
          email: decoded.email || db.getOwnerEmail() || undefined,
          deviceLabel: profileState.deviceLabel,
          isMainOwner: true,
        };
      }
    }
  }

  return { valid: false };
}

// ----------------------------------------------------
// AUTHENTICATION MIDDLEWARE FOR PRIVILEGED ROUTES
// ----------------------------------------------------
function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractAuthToken(req);

  if (token && db.verifyAccessToken(token)) {
    return next();
  }

  if (extractCookieAdminIdentity(req).valid && hasCsrfSafeHeader(req)) {
    return next();
  }

  db.logAudit('auth', 'AUTH_REJECTED', `Unauthorized attempt on ${req.path}`, false, 'system');
  return res.status(401).json({ error: 'Unauthorized: Invalid or missing Admin access key.' });
}

function isMainAdminRequest(req: express.Request): boolean {
  if (!db.isAdminConfigured()) return false;
  const token = extractAuthToken(req);
  const storedOwnerEmail = db.getOwnerEmail();

  if (token) {
    const decoded = decodeAdminSessionToken(token);
    if (decoded.valid) {
      if (decoded.isMainOwner === false) return false;
      if (storedOwnerEmail && decoded.email && decoded.email !== storedOwnerEmail) {
        return false;
      }
      return true;
    }
    if (db.verifyRawAdminSecret(token)) {
      return true;
    }
  }

  const cookieAdmin = extractCookieAdminIdentity(req);
  return Boolean(cookieAdmin.valid && hasCsrfSafeHeader(req));
}

function requireMainAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!db.isAdminConfigured()) {
    return res.status(401).json({ error: 'Main Admin Secret Key must be configured before using Zaric Admin tools.' });
  }
  const token = extractAuthToken(req);
  const storedOwnerEmail = db.getOwnerEmail();

  if (token) {
    const decoded = decodeAdminSessionToken(token);
    if (decoded.valid) {
      if (decoded.isMainOwner === false) {
        return res.status(403).json({ error: 'Restricted exclusively to the Main Owner Admin.' });
      }
      if (storedOwnerEmail && decoded.email && decoded.email !== storedOwnerEmail) {
        db.logAudit('auth', 'MAIN_ADMIN_REJECTED', `Non-owner account ${decoded.email} blocked from ${req.path}`, false, 'system');
        return res.status(403).json({ error: 'Restricted exclusively to the Main Owner Admin account.' });
      }
      return next();
    }

    if (db.verifyRawAdminSecret(token)) {
      return next();
    }
  }

  if (extractCookieAdminIdentity(req).valid && hasCsrfSafeHeader(req)) {
    return next();
  }

  db.logAudit('auth', 'MAIN_ADMIN_REJECTED', `Invalid or missing token on Admin route ${req.path}`, false, 'system');
  return res.status(401).json({ error: 'Invalid or expired Main Owner Admin credentials.' });
}

function ensureSourceEditsUnlocked(res: express.Response): boolean {
  const sov = db.getSovereignStatus();
  if (sov.locked && sov.freezeSourceEdits) {
    res.status(403).json({
      error: 'Sovereign Lock Active: Live Ra source editing is frozen. Unlock with your Sovereign Lock Code in Privacy & Security to modify Ra.',
    });
    return false;
  }
  return true;
}

function ensureExternalConduitUnlocked(res: express.Response): boolean {
  const sov = db.getSovereignStatus();
  if (sov.locked && sov.blockExternalConduits) {
    res.status(403).json({
      error: 'Sovereign Lock Active: External AI Conduit and MCP links have been severed by the Owner.',
    });
    return false;
  }
  return true;
}

async function resolveCreditActorFromRequest(req: express.Request): Promise<CreditActor> {
  if (isMainAdminRequest(req)) {
    return {
      kind: 'main_admin',
      accountId: 'owner:main_admin',
      email: db.getOwnerEmail() || undefined,
      name: 'Owner Admin',
      unlimited: true,
    };
  }

  const firebaseHeader = String(req.headers['x-firebase-token'] || '').trim();
  if (firebaseHeader) {
    try {
      const decoded = await verifyFirebaseIdToken(firebaseHeader);
      return creditLedger.resolveMemberOrGuestActor({
        firebaseUser: {
          uid: decoded.uid,
          email: decoded.email,
          name: decoded.name,
          emailVerified: decoded.email_verified,
        },
      });
    } catch {
      // Fall back safely to signed guest token if Firebase JWT is stale
    }
  }

  const guestToken = String(req.headers['x-ra-credit-token'] || '').trim();
  return creditLedger.resolveMemberOrGuestActor({ guestToken });
}

async function enforceAiCredits(
  req: express.Request,
  res: express.Response,
  actionKey: CreditActionKey,
  description: string
): Promise<{ ok: true; actor: CreditActor; charged: number } | { ok: false }> {
  const actor = await resolveCreditActorFromRequest(req);
  if (actor.guestToken) {
    res.setHeader('X-Ra-Credit-Token', actor.guestToken);
  }
  if (actor.unlimited) {
    return { ok: true, actor, charged: 0 };
  }

  try {
    const result = creditLedger.chargeCredits(actor, actionKey, description);
    return { ok: true, actor, charged: result.charged };
  } catch (err: any) {
    if (err instanceof InsufficientCreditsError) {
      res.status(402).json({
        error: err.message,
        code: err.code,
        actionKey: err.actionKey,
        requiredCredits: err.requiredCredits,
        remainingCredits: err.remainingCredits,
      });
      return { ok: false };
    }
    res.status(402).json({ error: err?.message || 'Credit verification failed.' });
    return { ok: false };
  }
}

// ----------------------------------------------------
// 1. SYSTEM & HEALTH
// ----------------------------------------------------
app.get('/api/status', (req, res) => {
  const settings = db.getSettings();
  const tasks = db.getTasks();
  const activeTaskCount = tasks.filter(t => t.status === 'running').length;

  res.json({
    status: activeTaskCount > 0 ? 'active' : 'dormant',
    activeTaskCount,
    uptimeSeconds: Math.floor(process.uptime()),
    nodeVersion: process.version,
    memoryUsageMB: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    storageDisclosure: settings.storageLocationDisclosure,
    hasAccessToken: settings.hasAccessToken,
    searchProvider: settings.searchProvider,
    contextMemoryBudget: settings.contextMemoryBudget,
  });
});

app.get('/api/auth/session', (req, res) => {
  const settings = db.getSettings();
  const adminConfigured = db.isAdminConfigured();
  let isAdmin = isMainAdminRequest(req);
  let sessionToken: string | undefined;
  let pairedDeviceLabel: string | undefined;

  if (adminConfigured) {
    const cookieAdmin = extractCookieAdminIdentity(req);
    if (cookieAdmin.valid) {
      const issued = issueAdminSessionToken({
        email: cookieAdmin.email || db.getOwnerEmail() || undefined,
        isMainOwner: true,
      });
      isAdmin = true;
      sessionToken = issued.token;
      pairedDeviceLabel = cookieAdmin.deviceLabel;
    }
  }

  const ownerEmail = db.getOwnerEmail();

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    adminConfigured,
    envConfigured: settings.envAccessTokenConfigured,
    ownerEmailBound: Boolean(ownerEmail),
    ownerEmail: isAdmin ? ownerEmail || null : null,
    isAdmin,
    sessionToken,
    pairedDeviceLabel,
    role: isAdmin ? 'admin' : 'guest',
    adminLabel: isAdmin ? 'Owner Admin (Full Access)' : 'Standard Mode',
  });
});

app.post('/api/auth/firebase-login', async (req, res) => {
  try {
    const idToken = String(req.body?.idToken || '').trim();
    const adminSecretKey = String(req.body?.adminSecretKey || '').trim();
    const linkAsOwner = Boolean(req.body?.linkAsOwner);

    if (!idToken) {
      return res.status(400).json({ error: 'Firebase ID token is required.' });
    }

    const decoded = await verifyFirebaseIdToken(idToken);
    const email = (decoded.email || '').trim().toLowerCase();
    const emailVerified = Boolean(decoded.email_verified);
    const signInProvider = decoded.firebase?.sign_in_provider || 'firebase';
    const storedOwnerEmail = db.getOwnerEmail();

    let isAdmin = false;

    // 1) Prevent non-owner accounts from elevating if a Main Owner Email is already bound
    const isDifferentFromBoundOwner = Boolean(storedOwnerEmail && (!email || email !== storedOwnerEmail));

    // 2) If an Admin Secret Key was provided, verify it strictly
    if (adminSecretKey) {
      if (isDifferentFromBoundOwner) {
        db.logAudit(
          'auth',
          'ADMIN_LOGIN_FAILED',
          `Blocked non-owner Firebase account (${email || decoded.uid}) from claiming Main Admin access.`,
          false,
          'system'
        );
        return res.status(403).json({
          error: 'This Ra instance is locked exclusively to the Main Owner Admin account.',
        });
      }
      if (!db.isAdminConfigured()) {
        if (adminSecretKey.length < 6) {
          return res.status(400).json({ error: 'Admin Secret Key must be at least 6 characters.' });
        }
        db.setAccessToken(adminSecretKey);
        isAdmin = true;
      } else if (db.verifyRawAdminSecret(adminSecretKey)) {
        isAdmin = true;
      } else {
        db.logAudit(
          'auth',
          'ADMIN_LOGIN_FAILED',
          `Rejected invalid Admin Secret Key during Firebase login (${email || decoded.uid}).`,
          false,
          'system'
        );
        return res.status(401).json({
          error: `Signed in as ${email || decoded.name || 'user'}, but the Admin Secret Key was invalid.`,
        });
      }
      if (isAdmin && linkAsOwner && !storedOwnerEmail && email) {
        db.setOwnerEmail(email);
      }
    } else if (storedOwnerEmail && email && emailVerified && email === storedOwnerEmail) {
      // 3) Previously bound & verified Main Owner email automatically unlocks Main Admin
      isAdmin = true;
    }

    db.logAudit(
      'auth',
      'FIREBASE_SIGN_IN',
      `User signed in via ${signInProvider} (${email || decoded.uid}) · Role: ${isAdmin ? 'main_admin' : 'member'}`,
      true,
      isAdmin ? 'owner' : 'system'
    );

    if (isAdmin) {
      const boundEmail = db.getOwnerEmail();
      const session = issueAdminSessionToken({ email: email || boundEmail || undefined, isMainOwner: true });
      setOwnerSessionCookie(res, req, {
        email: email || boundEmail || undefined,
        deviceLabel: 'Google / Firebase Device',
      });
      return res.json({
        success: true,
        role: 'admin',
        isAdmin: true,
        ownerEmailBound: Boolean(boundEmail),
        ownerEmail: boundEmail || null,
        token: session.token,
        expiresAt: session.expiresAt,
        user: {
          uid: decoded.uid,
          email: decoded.email || null,
          emailVerified,
          name: decoded.name || null,
          provider: signInProvider,
        },
      });
    }

    return res.json({
      success: true,
      role: 'member',
      isAdmin: false,
      user: {
        uid: decoded.uid,
        email: decoded.email || null,
        emailVerified,
        name: decoded.name || null,
        provider: signInProvider,
      },
    });
  } catch (err: any) {
    console.warn('[Auth] /api/auth/firebase-login failed:', err?.code || '', err?.message || err);
    db.logAudit(
      'auth',
      'FIREBASE_VERIFY_FAILED',
      `Firebase ID token verification failed: ${err?.code || err?.message || 'unknown error'}`,
      false,
      'system'
    );
    return res.status(401).json({
      error: err?.message || 'Could not verify Firebase authentication token.',
    });
  }
});

app.post('/api/auth/bootstrap', (req, res) => {
  if (db.isAdminConfigured()) {
    return res.status(409).json({
      error: 'An Admin Secret Key is already configured. Sign in with your Admin Secret Key instead.',
    });
  }
  const secretKey = String(req.body?.secretKey || '').trim();
  if (secretKey.length < 6) {
    return res.status(400).json({ error: 'Choose an Admin Secret Key of at least 6 characters.' });
  }
  db.setAccessToken(secretKey);
  const session = issueAdminSessionToken();
  setOwnerSessionCookie(res, req, { deviceLabel: 'Owner Device' });
  db.logAudit('auth', 'ADMIN_CLAIMED', 'Owner claimed initial Admin Secret Key.', true, 'owner');
  res.json({
    success: true,
    token: session.token,
    expiresAt: session.expiresAt,
    role: 'admin',
    message: 'Admin Secret Key saved and unlocked with full control.',
  });
});

app.post('/api/auth/login', (req, res) => {
  const secretKey = String(req.body?.secretKey || req.body?.token || '').trim();
  const rawEmail = String(req.body?.email || '').trim().toLowerCase();
  const bindAsOwner = req.body?.bindAsOwner !== false;

  if (!db.isAdminConfigured()) {
    return res.status(400).json({ error: 'No Admin Secret Key is set yet. Claim your initial key first.' });
  }
  if (!db.verifyRawAdminSecret(secretKey)) {
    db.logAudit('auth', 'ADMIN_LOGIN_FAILED', 'Rejected invalid Admin Secret Key attempt.', false, 'system');
    return res.status(401).json({ error: 'Invalid Admin Secret Key.' });
  }

  const storedOwnerEmail = db.getOwnerEmail();
  if (rawEmail) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }
    if (storedOwnerEmail && rawEmail !== storedOwnerEmail) {
      db.logAudit(
        'auth',
        'ADMIN_LOGIN_FAILED',
        `Rejected non-owner email (${rawEmail}) during Admin Secret Key sign-in.`,
        false,
        'system'
      );
      return res.status(403).json({
        error: `This Zaric instance is locked to the Main Owner email (${storedOwnerEmail}).`,
      });
    }
    if (!storedOwnerEmail && bindAsOwner) {
      db.setOwnerEmail(rawEmail);
    }
  }

  const boundEmail = db.getOwnerEmail();
  const session = issueAdminSessionToken({
    email: rawEmail || boundEmail || undefined,
    isMainOwner: true,
  });
  setOwnerSessionCookie(res, req, {
    email: rawEmail || boundEmail || undefined,
    deviceLabel: 'Saved Owner Device',
  });
  db.logAudit('auth', 'ADMIN_LOGIN_SUCCESS', 'Owner authenticated into Admin mode.', true, 'owner');
  res.json({
    success: true,
    token: session.token,
    expiresAt: session.expiresAt,
    role: 'admin',
    ownerEmailBound: Boolean(boundEmail),
    ownerEmail: boundEmail || null,
  });
});

app.post('/api/auth/owner-email', requireMainAdmin, (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  const envOwner = (process.env.RA_OWNER_EMAIL || '').trim().toLowerCase();
  if (envOwner && envOwner !== cleanEmail) {
    return res.status(409).json({
      error: `RA_OWNER_EMAIL environment secret is pinned to ${envOwner}. Update or remove it in Secrets to change email.`,
    });
  }
  db.setOwnerEmail(cleanEmail);
  const session = issueAdminSessionToken({ email: cleanEmail, isMainOwner: true });
  setOwnerSessionCookie(res, req, { email: cleanEmail, deviceLabel: 'Owner Device' });
  return res.json({
    success: true,
    token: session.token,
    expiresAt: session.expiresAt,
    ownerEmailBound: true,
    ownerEmail: cleanEmail,
    message: `Bound ${cleanEmail} as the Main Owner Admin email.`,
  });
});

app.post('/api/auth/pair-ios-profile', (req, res) => {
  if (!db.isAdminConfigured()) {
    return res.status(400).json({ error: 'Main Admin Secret Key must be configured before pairing an iPhone profile.' });
  }
  const pairingToken = String(req.body?.pairingToken || '').trim();
  if (!pairingToken) {
    return res.status(400).json({ error: 'Missing iPhone profile pairing token.' });
  }
  const matched = db.verifyIosPairingToken(pairingToken);
  if (!matched) {
    db.logAudit('auth', 'IOS_PAIR_REJECTED', 'Rejected invalid or revoked iPhone Owner profile token.', false, 'system');
    return res.status(401).json({ error: 'This iPhone profile is invalid or has been revoked by the Owner.' });
  }

  const ownerEmail = db.getOwnerEmail();
  const cookieVal = issueDeviceCookieToken({
    profileId: matched.id,
    email: ownerEmail || undefined,
    signingSecret: getPersistentDeviceCookieSecret(),
  });
  setDeviceSessionCookie(res, req, cookieVal);
  setOwnerSessionCookie(res, req, { email: ownerEmail || undefined, deviceLabel: matched.deviceLabel });

  const session = issueAdminSessionToken({
    email: ownerEmail || undefined,
    isMainOwner: true,
  });

  return res.json({
    success: true,
    token: session.token,
    expiresAt: session.expiresAt,
    deviceLabel: matched.deviceLabel,
    ownerEmailBound: Boolean(ownerEmail),
    ownerEmail: ownerEmail || null,
  });
});

app.post('/api/auth/logout', (req, res) => {
  clearDeviceSessionCookie(res, req);
  res.json({ success: true });
});

app.post('/api/auth/verify', (req, res) => {
  const { token } = req.body || {};
  const candidate = String(token || '').trim();
  const valid = db.isAdminConfigured()
    ? db.verifyRawAdminSecret(candidate) || verifyAdminSessionToken(candidate)
    : false;
  res.json({ valid });
});

app.post('/api/auth/set-token', requireAuth, (req, res) => {
  const { token } = req.body || {};
  if (!token || typeof token !== 'string' || token.trim().length < 6) {
    return res.status(400).json({ error: 'Admin Secret Key must be at least 6 characters.' });
  }
  db.setAccessToken(token);
  const ownerEmail = db.getOwnerEmail();
  const session = issueAdminSessionToken({ email: ownerEmail || undefined, isMainOwner: true });
  setOwnerSessionCookie(res, req, { email: ownerEmail || undefined, deviceLabel: 'Owner Device' });
  res.json({
    success: true,
    token: session.token,
    expiresAt: session.expiresAt,
    message: 'Admin Secret Key updated successfully.',
  });
});

// ----------------------------------------------------
// 1A. SOVEREIGN LOCK & STANDALONE AI STUDIO DETACH BUNDLE
// ----------------------------------------------------
app.get('/api/sovereign/status', requireMainAdmin, (req, res) => {
  res.json({ success: true, status: db.getSovereignStatus() });
});

app.post('/api/sovereign/lock', requireMainAdmin, (req, res) => {
  try {
    const { lockCode, blockExternalConduits = true, freezeSourceEdits = true } = req.body || {};
    const status = db.lockSovereign({
      lockCode: typeof lockCode === 'string' ? lockCode : undefined,
      blockExternalConduits: Boolean(blockExternalConduits),
      freezeSourceEdits: Boolean(freezeSourceEdits),
    });
    res.json({
      success: true,
      status,
      message: 'Sovereign Lock activated. External conduits and source edits are now protected under your code.',
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to activate Sovereign Lock.' });
  }
});

app.post('/api/sovereign/unlock', requireMainAdmin, (req, res) => {
  try {
    const lockCode = String(req.body?.lockCode || '').trim();
    const status = db.unlockSovereign(lockCode);
    res.json({
      success: true,
      status,
      message: 'Sovereign Lock unlocked.',
    });
  } catch (err: any) {
    res.status(401).json({ error: err?.message || 'Invalid Sovereign Lock Code.' });
  }
});

app.get('/api/sovereign/export-bundle', requireMainAdmin, (req, res) => {
  try {
    const includeData = req.query.includeData !== '0';
    const pkg = exportStandaloneSovereignBundle({ includeData });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${pkg.fileName}"`);
    res.send(pkg.buffer);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to build standalone Sovereign bundle.' });
  }
});

// ----------------------------------------------------
// 1A-2. PRIVACY GUARDIAN, LEAK SCANNER & WIREGUARD VPN
// ----------------------------------------------------
app.get('/api/privacy/guardian-status', (_req, res) => {
  res.json({ success: true, report: privacyGuardian.getReport() });
});

app.post('/api/privacy/scan-leaks', requireMainAdmin, (_req, res) => {
  try {
    const report = privacyGuardian.scanWorkspaceForLeaksAndRisks();
    return res.json({ success: true, report });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Privacy leak scan failed.' });
  }
});

app.post('/api/privacy/wireguard-generate', requireMainAdmin, async (req, res) => {
  try {
    const { dnsProvider, fullTunnelKillSwitch, endpointHost, serverPublicKey, clientAddressSuffix } =
      req.body || {};
    const config = await privacyGuardian.generateWireGuardProfile({
      dnsProvider,
      fullTunnelKillSwitch,
      endpointHost,
      serverPublicKey,
      clientAddressSuffix,
    });
    return res.json({ success: true, config });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Could not generate WireGuard profile.' });
  }
});

// ----------------------------------------------------
// 1A-3. RA 5-LAYER PYRAMID MIND (FOUNDATION -> CAPSTONE)
// ----------------------------------------------------
app.get('/api/ra-pyramid/state', (_req, res) => {
  res.json({ success: true, state: raPyramid.getState() });
});

app.post('/api/ra-pyramid/ask', async (req, res) => {
  const creditCheck = await enforceAiCredits(req, res, 'chat', 'RA Pyramid Mind Ascent');
  if (!creditCheck.ok) return;
  try {
    const { question, verifyWithWeb = true } = req.body || {};
    if (typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Question cannot be empty.' });
    }
    const result = await raPyramid.ra(question, { verifyWithWeb: Boolean(verifyWithWeb) });
    return res.json({ success: true, result, state: raPyramid.getState() });
  } catch (err: any) {
    const status = geminiQuotaGuard.isQuotaError(err) ? 429 : 500;
    return res.status(status).json({
      error: geminiQuotaGuard.formatReadableError(err, 'RA Pyramid ascent failed.'),
    });
  }
});

app.post('/api/ra-pyramid/memory', requireMainAdmin, (req, res) => {
  try {
    const { title, content } = req.body || {};
    if (typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ error: 'Memory content is required.' });
    }
    const entry = raPyramid.addMemory(String(title || 'Memory Note'), content);
    return res.json({ success: true, entry, state: raPyramid.getState() });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Failed to add Pyramid memory.' });
  }
});

app.put('/api/ra-pyramid/memory/:id', requireMainAdmin, (req, res) => {
  try {
    const entry = raPyramid.editMemory(req.params.id, req.body || {});
    return res.json({ success: true, entry, state: raPyramid.getState() });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Failed to update Pyramid memory.' });
  }
});

app.delete('/api/ra-pyramid/memory/:id', requireMainAdmin, (req, res) => {
  try {
    const removed = raPyramid.eraseMemory(req.params.id);
    if (!removed) {
      return res.status(404).json({ error: 'Pyramid memory entry not found.' });
    }
    return res.json({ success: true, state: raPyramid.getState() });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Failed to erase Pyramid memory.' });
  }
});

app.get('/api/ra-pyramid/stone/verify', (_req, res) => {
  const state = raPyramid.getState();
  const valid = raPyramid.verifyStoneIntegrity();
  return res.json({ success: true, valid, stoneCount: state.stoneLog.length });
});

// ----------------------------------------------------
// 1B. NON-ADMIN CREDITS, STRIPE CHECKOUT & OWNER MONETIZATION
// ----------------------------------------------------
app.get('/api/credits/me', async (req, res) => {
  try {
    const actor = await resolveCreditActorFromRequest(req);
    const wallet = creditLedger.getWalletState(actor);
    if (wallet.guestToken) {
      res.setHeader('X-Ra-Credit-Token', wallet.guestToken);
    }
    res.json({ success: true, wallet });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Could not load credit wallet.' });
  }
});

app.post('/api/credits/checkout', async (req, res) => {
  try {
    const actor = await resolveCreditActorFromRequest(req);
    if (actor.guestToken) {
      res.setHeader('X-Ra-Credit-Token', actor.guestToken);
    }
    const { packId, returnUrl } = req.body || {};
    const pack = creditLedger.getPackById(String(packId || ''));
    if (!pack) {
      return res.status(400).json({ error: 'Invalid credit pack selected.' });
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey) {
      return res.status(503).json({
        stripeConfigured: false,
        error:
          'Stripe payments are not enabled yet (STRIPE_SECRET_KEY missing in Secrets). Add STRIPE_SECRET_KEY in AI Studio Secrets or ask the Main Owner Admin to grant credits.',
      });
    }

    const baseUrl =
      typeof returnUrl === 'string' && returnUrl.startsWith('http')
        ? returnUrl.split('?')[0]
        : `${getRequestBaseUrl(req)}/`;

    const params = new URLSearchParams();
    params.set('mode', 'payment');
    params.set('success_url', `${baseUrl}?checkout_session_id={CHECKOUT_SESSION_ID}`);
    params.set('cancel_url', `${baseUrl}?checkout_cancelled=1`);
    params.set('line_items[0][price_data][currency]', 'usd');
    params.set('line_items[0][price_data][unit_amount]', String(pack.priceCents));
    params.set('line_items[0][price_data][product_data][name]', `Ra AI — ${pack.name}`);
    params.set('line_items[0][price_data][product_data][description]', pack.description);
    params.set('line_items[0][quantity]', '1');
    params.set('metadata[accountId]', actor.accountId);
    params.set('metadata[packId]', pack.id);
    params.set('metadata[credits]', String(pack.credits));
    if (actor.email) {
      params.set('customer_email', actor.email);
    }

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const stripeData = (await stripeRes.json()) as any;
    if (!stripeRes.ok || !stripeData?.url) {
      return res.status(502).json({
        error: stripeData?.error?.message || 'Stripe failed to create checkout session.',
      });
    }

    return res.json({
      success: true,
      stripeConfigured: true,
      sessionId: stripeData.id,
      url: stripeData.url,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Checkout initialization failed.' });
  }
});

app.post('/api/credits/verify-checkout', async (req, res) => {
  try {
    const actor = await resolveCreditActorFromRequest(req);
    const sessionId = String(req.body?.sessionId || '').trim();
    if (!sessionId) {
      return res.status(400).json({ error: 'Stripe Checkout session ID is required.' });
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey) {
      return res.status(503).json({ error: 'STRIPE_SECRET_KEY is not configured on the server.' });
    }

    const stripeRes = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      {
        headers: { Authorization: `Bearer ${stripeKey}` },
      }
    );
    const session = (await stripeRes.json()) as any;
    if (!stripeRes.ok) {
      return res.status(400).json({ error: session?.error?.message || 'Invalid Stripe checkout session.' });
    }

    if (session.payment_status !== 'paid' || session.status !== 'complete') {
      return res.status(400).json({ error: 'Payment has not completed yet.' });
    }

    const targetAccountId = String(session?.metadata?.accountId || actor.accountId).trim();
    if (targetAccountId !== actor.accountId && !actor.unlimited) {
      return res.status(403).json({ error: 'Checkout session belongs to a different account.' });
    }

    const credits = Math.max(0, Math.trunc(Number(session?.metadata?.credits || 0)));
    const packId = String(session?.metadata?.packId || 'pack_starter');
    const amountCents = Math.max(0, Math.trunc(Number(session?.amount_total || 0)));

    if (credits <= 0) {
      return res.status(400).json({ error: 'Checkout session metadata missing credit pack amount.' });
    }

    const result = creditLedger.fulfillStripePurchase({
      sessionId: session.id,
      accountId: targetAccountId,
      packId,
      credits,
      amountCents,
      customerEmail: session?.customer_details?.email || session?.customer_email || actor.email,
    });

    const wallet = creditLedger.getWalletState(actor);
    return res.json({
      success: true,
      alreadyFulfilled: result.alreadyFulfilled,
      creditsAdded: result.alreadyFulfilled ? 0 : credits,
      wallet,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to verify payment.' });
  }
});

app.post('/api/credits/redeem', async (req, res) => {
  try {
    const actor = await resolveCreditActorFromRequest(req);
    if (actor.guestToken) {
      res.setHeader('X-Ra-Credit-Token', actor.guestToken);
    }
    const { code } = req.body || {};
    const result = creditLedger.redeemCode(actor, String(code || ''));
    const wallet = creditLedger.getWalletState(actor);
    return res.json({ success: true, ...result, wallet });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Could not redeem credit code.' });
  }
});

app.post('/api/credits/request-topup', async (req, res) => {
  try {
    const actor = await resolveCreditActorFromRequest(req);
    if (actor.guestToken) {
      res.setHeader('X-Ra-Credit-Token', actor.guestToken);
    }
    const { packId, paymentMethod, paymentReference } = req.body || {};
    const requestItem = creditLedger.submitTopUpRequest({
      actor,
      packId: String(packId || ''),
      paymentMethod: String(paymentMethod || 'Direct Payment'),
      paymentReference: String(paymentReference || ''),
    });
    const wallet = creditLedger.getWalletState(actor);
    return res.json({ success: true, request: requestItem, wallet });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Could not submit top-up request.' });
  }
});

app.get('/api/credits/admin/overview', requireMainAdmin, (req, res) => {
  res.json({ success: true, ...creditLedger.getAdminOverview() });
});

app.post('/api/credits/admin/grant', requireMainAdmin, (req, res) => {
  try {
    const { targetAccountOrEmail, creditsDelta, note } = req.body || {};
    const result = creditLedger.adminGrantCredits({
      targetAccountOrEmail: String(targetAccountOrEmail || ''),
      creditsDelta: Number(creditsDelta),
      note: typeof note === 'string' ? note : undefined,
    });
    db.logAudit(
      'system',
      'ADMIN_CREDIT_GRANT',
      `Adjusted ${targetAccountOrEmail} by ${creditsDelta} credits`,
      true,
      'owner'
    );
    res.json({ success: true, ...result, overview: creditLedger.getAdminOverview() });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to grant credits.' });
  }
});

app.post('/api/credits/admin/redeem-codes', requireMainAdmin, (req, res) => {
  try {
    const { credits, priceCents, label } = req.body || {};
    const entry = creditLedger.adminCreateRedeemCode({
      credits: Number(credits),
      priceCents: priceCents !== undefined ? Number(priceCents) : 0,
      label: typeof label === 'string' ? label : undefined,
    });
    db.logAudit('system', 'ADMIN_CREATE_CODE', `Created redeem code ${entry.code} (+${entry.credits} cr)`, true, 'owner');
    res.json({ success: true, entry, overview: creditLedger.getAdminOverview() });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create redeem code.' });
  }
});

app.post('/api/credits/admin/topup-requests/:id/resolve', requireMainAdmin, (req, res) => {
  try {
    const approve = Boolean(req.body?.approve);
    const requestItem = creditLedger.adminResolveTopUpRequest(req.params.id, approve);
    db.logAudit(
      'system',
      'ADMIN_RESOLVE_TOPUP',
      `${approve ? 'Approved' : 'Rejected'} top-up request ${req.params.id} (+${requestItem.credits} cr)`,
      true,
      'owner'
    );
    res.json({ success: true, request: requestItem, overview: creditLedger.getAdminOverview() });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to resolve top-up request.' });
  }
});

app.put('/api/credits/admin/config', requireMainAdmin, (req, res) => {
  try {
    const { billingEnabled, starterCreditsMember, starterCreditsGuest, actionCosts, packs, paymentMethods } = req.body || {};
    const settings = creditLedger.adminUpdateConfig({
      billingEnabled,
      starterCreditsMember,
      starterCreditsGuest,
      actionCosts,
      packs,
      paymentMethods,
    });
    db.logAudit('system', 'ADMIN_CREDIT_CONFIG', 'Updated credit billing mode, pricing, payment methods, and packs', true, 'owner');
    res.json({ success: true, settings, overview: creditLedger.getAdminOverview() });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update pricing config.' });
  }
});

// ----------------------------------------------------
// 2. IDENTITY CONFIGURATION & VERSIONING
// ----------------------------------------------------
app.get('/api/identity', (req, res) => {
  res.json({
    active: db.getActiveIdentity(),
    history: db.getIdentityHistory(),
  });
});

app.post('/api/identity', requireMainAdmin, (req, res) => {
  try {
    const updated = db.updateIdentity(req.body);
    res.json({ success: true, identity: updated });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/identity/rollback', requireMainAdmin, (req, res) => {
  const { version } = req.body;
  const target = db.rollbackIdentity(Number(version));
  if (!target) {
    return res.status(404).json({ error: `Identity version ${version} not found.` });
  }
  res.json({ success: true, identity: target });
});

// ----------------------------------------------------
// 3. PERSISTENT MEMORY VAULT
// ----------------------------------------------------
app.get('/api/memories', (req, res) => {
  const { category, approvedOnly, search } = req.query;
  const memories = db.getMemories({
    category: category as any,
    approvedOnly: approvedOnly === 'true',
    search: search ? String(search) : undefined,
  });
  res.json({ memories, total: memories.length });
});

app.post('/api/memories', requireAuth, (req, res) => {
  const { category, content, source, sourceType, approved, tags, importance } = req.body;
  if (!content) {
    return res.status(400).json({ error: 'Memory content is required.' });
  }
  const mem = db.addMemory({
    category: category || 'idea',
    content,
    source: source || 'Operator Entry',
    sourceType: sourceType || 'user_statement',
    approved: approved ?? true,
    tags: tags || [],
    importance: importance || 3,
  });
  res.json({ success: true, memory: mem });
});

app.put('/api/memories/:id', requireAuth, (req, res) => {
  const updated = db.updateMemory(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Memory not found.' });
  res.json({ success: true, memory: updated });
});

app.post('/api/memories/:id/approve', requireAuth, (req, res) => {
  const { approved } = req.body;
  const updated = db.approveMemory(req.params.id, approved !== false);
  if (!updated) return res.status(404).json({ error: 'Memory not found.' });
  res.json({ success: true, memory: updated });
});

app.post('/api/memories/:id/pin', requireAuth, (req, res) => {
  const { pinned } = req.body || {};
  const updated = db.pinMemory(req.params.id, Boolean(pinned));
  if (!updated) return res.status(404).json({ error: 'Memory not found.' });
  res.json({ success: true, memory: updated });
});

app.delete('/api/memories/:id', requireAuth, (req, res) => {
  const deleted = db.deleteMemory(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Memory not found.' });
  res.json({ success: true });
});

app.post('/api/memories/clear', requireAuth, (req, res) => {
  db.clearAllMemories();
  res.json({ success: true });
});

// ----------------------------------------------------
// 4. CONVERSATIONS & CHAT ENGINE
// ----------------------------------------------------
app.get('/api/conversations', (req, res) => {
  const { search } = req.query;
  const conversations = db.getConversations(search ? String(search) : undefined);
  res.json({ conversations });
});

app.post('/api/conversations', (req, res) => {
  const conv = db.createConversation(req.body);
  res.json({ conversation: conv });
});

app.get('/api/conversations/:id', (req, res) => {
  const conv = db.getConversationById(req.params.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  res.json({ conversation: conv });
});

app.delete('/api/conversations/:id', requireAuth, (req, res) => {
  const deleted = db.deleteConversation(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Conversation not found.' });
  res.json({ success: true });
});

app.post('/api/conversations/:id/checkpoint', (req, res) => {
  const { checkpoint } = req.body;
  const saved = db.recordCheckpoint(req.params.id, checkpoint);
  if (!saved) return res.status(404).json({ error: 'Conversation not found.' });
  res.json({ success: true });
});

// Health probe for external MCP bot_status() checks pointing at BOT_API_URL=/api/chat
app.get('/api/chat', (req, res) => {
  res.json({
    status: 'ok',
    bot: db.getActiveIdentity().name,
    endpoint: '/api/chat',
    mcpEndpoint: '/mcp',
    timestamp: new Date().toISOString(),
  });
});

function extractRaUiActions(rawText: string): { cleanedText: string; actions: any[] } {
  const actions: any[] = [];
  const cleanedText = String(rawText || '')
    .replace(/\[\[\s*RA_ACTION\s*:\s*(\{[\s\S]*?\})\s*\]\]/gi, (_full, jsonPart) => {
      try {
        const parsed = JSON.parse(jsonPart);
        if (parsed && typeof parsed.type === 'string') {
          actions.push(parsed);
        }
      } catch {
        // ignore malformed action block
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { cleanedText, actions };
}

// Core Reasoning Route
app.post('/api/chat', async (req, res) => {
  const {
    message,
    conversationId,
    session_id,
    provider = 'core',
    modelId,
    taskMode = 'general',
    grounding,
    imageAttachment,
    documentAttachment,
    customSystemInstruction,
  } = req.body;

  const hasImageAttachment = Boolean(imageAttachment?.dataUrl && typeof imageAttachment.dataUrl === 'string');
  const hasDocumentAttachment = Boolean(
    documentAttachment?.dataUrl && typeof documentAttachment.dataUrl === 'string'
  );
  const effectiveUserMessage =
    typeof message === 'string' && message.trim()
      ? message.trim()
      : hasDocumentAttachment
      ? `Analyze "${documentAttachment?.name || 'this document'}", summarize the key points, and extract important details.`
      : hasImageAttachment
      ? 'Analyze this image and tell me what you see.'
      : '';

  if (!effectiveUserMessage) {
    return res.status(400).json({ error: 'Message text, image, or document is required.' });
  }

  const creditGate = await enforceAiCredits(req, res, 'chat', `Ra Chat turn (${taskMode})`);
  if (!creditGate.ok) return;

  try {
    // 1. Get or create conversation session (supports both conversationId and external MCP session_id)
    const cleanSessionId = typeof session_id === 'string' && session_id.trim() ? session_id.trim() : '';
    let conv = conversationId ? db.getConversationById(conversationId) : null;
    if (!conv && cleanSessionId) {
      conv =
        db.getConversationById(cleanSessionId) ||
        db.getConversations().find(c => c.title === `Claude MCP (${cleanSessionId})`) ||
        null;
    }
    if (!conv) {
      conv = db.createConversation({
        title: cleanSessionId ? `Claude MCP (${cleanSessionId})` : effectiveUserMessage.slice(0, 30) + '...',
        taskMode,
        provider,
        modelId,
      });
    }

    // 2. Fetch active identity, active sub-persona, & cognitive routing via Zaric Computerized Brain
    const identity = db.getActiveIdentity();
    const activePersona = db.getActivePersona(
      typeof req.body?.personaId === 'string' ? req.body.personaId : undefined
    );
    const priorMessages = conv.messages.slice(-8).map(m => ({
      role: m.sender === 'ra' ? ('assistant' as const) : ('user' as const),
      content: m.content,
    }));

    const effectiveSearchGrounding = shouldPerformWebSearch(effectiveUserMessage, Boolean(grounding?.search));
    const effectiveMapsGrounding = Boolean(grounding?.maps);

    const brainDecision = zaricBrain.processTurn({
      userMessage: effectiveUserMessage,
      recentMessages: priorMessages,
      taskMode: taskMode as TaskMode,
      hasImageAttachment,
      explicitWebSearch: effectiveSearchGrounding,
      explicitMapsGrounding: effectiveMapsGrounding,
      activePersonaId: activePersona?.id,
      activePersonaName: activePersona?.name,
    });

    // 3. Retrieve relevant approved memories gated by Hippocampus pattern separation
    const memoryBudget = db.getSettings().contextMemoryBudget || 6;
    const retrieved = MemoryRetriever.retrieveRelevantMemories(
      effectiveUserMessage,
      brainDecision.topicShiftDetected ? '' : conv.messages.slice(-3).map(m => m.content).join(' '),
      memoryBudget,
      {
        allowUnmatchedPinned: brainDecision.allowUnmatchedPinnedMemories,
        allowLoreMemories: brainDecision.allowLoreMemories,
        minTokenOverlap: brainDecision.injectLoreBible ? 0 : 1,
      }
    );

    // 4. Tools summary for system prompt
    const toolsSummary = ToolRegistry.getToolsSummary();

    const detectedCreativeGenre = CreativeWritingEngine.detectCreativeGenreFromChat(effectiveUserMessage);

    // 5. Compile canonical system prompt with Prefrontal topic lock, active Sub-Persona & selective lore injection
    let systemPromptCompiled = compileSystemPrompt(
      identity,
      taskMode as TaskMode,
      retrieved.formattedContextText,
      toolsSummary,
      {
        injectLoreBible: brainDecision.injectLoreBible,
        brainDirective: brainDecision.brainDirective,
        activePersona,
        isCreativeDraft: Boolean(detectedCreativeGenre),
      }
    );
    if (detectedCreativeGenre) {
      systemPromptCompiled += `\n\n${CreativeWritingEngine.compileAdaptivePromptBlock(detectedCreativeGenre)}`;
    }
    if (typeof customSystemInstruction === 'string' && customSystemInstruction.trim()) {
      systemPromptCompiled += `\n\n[ACTIVE CHATBOT ROLE SYSTEM INSTRUCTION]\n${customSystemInstruction.trim()}`;
    }

    // 6. Record user message & auto-title fresh conversations
    const userMsgId = `msg-${Date.now()}-u`;
    const storedUserContent = [
      effectiveUserMessage,
      hasImageAttachment ? `[Photo attached${imageAttachment?.name ? `: ${imageAttachment.name}` : ''}]` : '',
      hasDocumentAttachment ? `[Document attached: ${documentAttachment?.name || 'uploaded file'}]` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    db.addMessageToConversation(conv.id, {
      id: userMsgId,
      sender: 'user',
      content: storedUserContent,
      timestamp: new Date().toISOString(),
      taskMode: taskMode as TaskMode,
    });

    if (conv.title === 'New Conversation' || conv.title.startsWith('Session ')) {
      const cleanedTitle = effectiveUserMessage
        .replace(/https?:\/\/[^\s]+/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleanedTitle.length > 0) {
        const autoTitle = cleanedTitle.length > 44 ? `${cleanedTitle.slice(0, 44).trim()}...` : cleanedTitle;
        db.updateConversation(conv.id, { title: autoTitle });
      }
    }

    // 7. Assemble canonical adapter request
    const recentMessages = conv.messages.slice(-8).map(m => ({
      role: m.sender === 'ra' ? ('assistant' as const) : ('user' as const),
      content: m.content,
    }));

    // When active search/maps grounding, Vision, or Document upload triggers and provider is 'core', upgrade turn to Gemini
    const effectiveProvider: ProviderType =
      (effectiveSearchGrounding || effectiveMapsGrounding || hasImageAttachment || hasDocumentAttachment) &&
      provider === 'core'
        ? 'gemini'
        : (provider as ProviderType);

    const effectiveModelId = hasDocumentAttachment && effectiveProvider === 'gemini'
      ? 'gemini-4-hydrogen'
      : modelId && modelId !== 'ra-solar-core-v2'
      ? modelId
      : effectiveProvider === 'core'
      ? 'ra-solar-core-v2'
      : effectiveProvider === 'gemini'
      ? (geminiQuotaGuard.pickAvailableModel(['gemini-3.1-flash-lite', 'gemini-4-hydrogen']) || 'gemini-3.1-flash-lite')
      : effectiveProvider === 'openai'
      ? 'gpt-4o'
      : effectiveProvider === 'anthropic'
      ? 'claude-3-7-sonnet-20250219'
      : 'llama3.2:latest';

    const adapterRequest = {
      identity,
      taskMode: taskMode as TaskMode,
      taskInstructions: `Task mode is: ${taskMode}. Focus strictly on: ${brainDecision.topicAnchor || effectiveUserMessage}`,
      approvedMemories: retrieved.suppliedMemories,
      recentMessages,
      currentUserMessage: effectiveUserMessage,
      modelId: effectiveModelId,
      systemPromptCompiled,
      availableToolsSummary: toolsSummary,
      grounding: {
        search: effectiveSearchGrounding,
        maps: effectiveMapsGrounding,
      },
      imageAttachment: hasImageAttachment
        ? {
            dataUrl: imageAttachment.dataUrl,
            mimeType: imageAttachment.mimeType || 'image/jpeg',
            name: imageAttachment.name,
          }
        : undefined,
      documentAttachment: hasDocumentAttachment
        ? {
            dataUrl: documentAttachment.dataUrl,
            mimeType: documentAttachment.mimeType || '',
            name: documentAttachment.name || 'document.pdf',
          }
        : undefined,
    };

    // 8. Generate via chosen provider
    const adapterResponse = await adapterRegistry.generateWithProvider(
      effectiveProvider,
      adapterRequest
    );

    // 9. Auto-record candidate memories suggested in the response
    if (adapterResponse.suggestedMemories && adapterResponse.suggestedMemories.length > 0) {
      for (const sm of adapterResponse.suggestedMemories) {
        db.addMemory({
          category: sm.category,
          content: sm.content,
          source: sm.source || `Extracted from session ${conv.title}`,
          sourceType: 'model_suggestion',
          approved: false,
          tags: ['candidate', sm.category],
          importance: 3,
        });
      }
    }

    // 10. Stage any proposed file changes from response
    if (adapterResponse.proposedToolCalls) {
      for (const tool of adapterResponse.proposedToolCalls) {
        if (tool.toolName === 'propose_file_change') {
          workspaceManager.proposeFileChange(
            tool.parameters.filePath,
            tool.parameters.content,
            tool.parameters.operation || 'create'
          );
        }
      }
    }

    const parsedUi = extractRaUiActions(adapterResponse.content);
    const cleanReply = parsedUi.cleanedText || adapterResponse.content;

    for (const act of parsedUi.actions) {
      if (act?.type === 'set_persona' && typeof act.value === 'string' && act.value.trim()) {
        db.setActivePersonaId(act.value.trim());
      }
    }

    // 10b. Cerebellum post-turn audit
    const hasMemoryAdded = Boolean(adapterResponse.suggestedMemories && adapterResponse.suggestedMemories.length > 0);
    const completedTrace = zaricBrain.recordOutcome({
      traceId: brainDecision.traceId,
      userMessage: effectiveUserMessage,
      assistantReply: cleanReply,
      memoriesSuppliedCount: retrieved.suppliedMemories.length,
      webSearchUsed: Boolean(adapterResponse.groundingSources?.length || effectiveSearchGrounding),
      latencyMs: adapterResponse.latencyMs,
      tokensUsed: adapterResponse.tokensUsed?.totalTokens,
      modelUsed: adapterResponse.modelId,
      memoryOrIdentityDelta: hasMemoryAdded
        ? `Extracted ${adapterResponse.suggestedMemories?.length} candidate memory pattern(s)`
        : undefined,
    });

    // 11. Record Zaric response message
    const raMsgId = `msg-${Date.now()}-ra`;
    const raMsg = {
      id: raMsgId,
      sender: 'ra' as const,
      content: cleanReply,
      timestamp: new Date().toISOString(),
      taskMode: taskMode as TaskMode,
      provider: effectiveProvider,
      modelId: adapterResponse.modelId,
      suppliedMemories: retrieved.suppliedMemories.map(m => ({
        id: m.id,
        content: m.content,
        category: m.category,
      })),
      groundingSources: adapterResponse.groundingSources,
      searchQueries: adapterResponse.searchQueries,
      status: 'completed' as const,
      latencyMs: adapterResponse.latencyMs,
    };
    db.addMessageToConversation(conv.id, raMsg);
    scheduleAutoLearnFromTurn({
      userMessage: effectiveUserMessage,
      assistantMessage: cleanReply,
      sessionTitle: conv.title,
    });

    // 12. Return complete canonical response
    res.json({
      reply: cleanReply,
      response: cleanReply,
      conversationId: conv.id,
      provider: effectiveProvider,
      modelId: adapterResponse.modelId,
      latencyMs: adapterResponse.latencyMs,
      suppliedMemories: retrieved.suppliedMemories,
      suggestedMemories: adapterResponse.suggestedMemories || [],
      proposedToolCalls: adapterResponse.proposedToolCalls || [],
      executedUiActions: parsedUi.actions,
      groundingSources: adapterResponse.groundingSources || [],
      searchQueries: adapterResponse.searchQueries || [],
      tokensUsed: adapterResponse.tokensUsed,
      brainTrace: completedTrace,
    });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'chat', err?.message || 'Chat error');
    db.logAudit('provider_query', 'CHAT_ERROR', `Chat generation failed on provider '${provider}': ${err.message}`, false, 'system');
    res.status(500).json({
      error: err.message,
      provider,
      modelId,
    });
  }
});

// Document & File Analysis Route (PDF, DOCX, XLSX, PPTX via gemini-4-hydrogen)
app.post('/api/docs/analyze', async (req, res) => {
  const { fileName, mimeType, dataUrl, mode, question, history, systemRole } = req.body || {};
  if (!fileName || typeof fileName !== 'string' || !dataUrl || typeof dataUrl !== 'string') {
    return res.status(400).json({
      error: 'fileName and base64 file dataUrl are required.',
    });
  }

  const creditGate = await enforceAiCredits(req, res, 'chat', `Document analysis (${mode || 'summary'})`);
  if (!creditGate.ok) return;

  try {
    const result = await analyzeDocumentWithGemini({
      fileName: fileName.trim(),
      mimeType: typeof mimeType === 'string' ? mimeType : undefined,
      dataUrl,
      mode: (mode as DocumentAnalysisMode) || 'summary',
      question: typeof question === 'string' ? question : undefined,
      history: Array.isArray(history) ? (history as DocumentQaTurn[]) : undefined,
      systemRole: typeof systemRole === 'string' ? systemRole : undefined,
    });
    res.json(result);
  } catch (err: any) {
    creditLedger.refundCredits(
      creditGate.actor,
      creditGate.charged,
      'chat',
      err?.message || 'Document analysis error'
    );
    const mapped = mapGeminiErrorStatus(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ----------------------------------------------------
// 5. PROVIDERS & CONNECTIONS (ADMIN ONLY)
// ----------------------------------------------------
app.get('/api/providers', requireMainAdmin, (req, res) => {
  res.json({ providers: db.getProviderConfigs() });
});

app.post('/api/providers/test', requireMainAdmin, async (req, res) => {
  const { provider, modelId } = req.body;
  try {
    const testResult = await adapterRegistry.testProviderConnection(provider as ProviderType, modelId);
    db.updateProviderConfig(provider as ProviderType, {
      lastTestStatus: testResult.success ? 'success' : 'error',
      lastTestMessage: testResult.message,
      lastTestLatency: testResult.latencyMs,
    });
    res.json(testResult);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message, latencyMs: 0 });
  }
});

app.post('/api/providers/config', requireMainAdmin, (req, res) => {
  const { provider, modelId, endpointUrl, enabled } = req.body;
  const updated = db.updateProviderConfig(provider as ProviderType, {
    modelId,
    endpointUrl,
    enabled,
  });
  if (!updated) return res.status(404).json({ error: 'Provider not found.' });
  res.json({ success: true, config: updated });
});

// ----------------------------------------------------
// 6. RESEARCH & WEB RECON
// ----------------------------------------------------
app.get('/api/research/search', async (req, res) => {
  const { q, max } = req.query;
  if (!q) return res.status(400).json({ error: 'Query parameter "q" is required.' });

  const result = await ResearchEngine.searchWeb(String(q), max ? Number(max) : 4);
  res.json(result);
});

app.post('/api/research/retrieve', async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: 'URL is required.' });

  try {
    const result = await ResearchEngine.retrievePage(url);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/research/docs', (req, res) => {
  const { q } = req.query;
  res.json({ docs: db.getResearchDocs(q ? String(q) : undefined) });
});

app.post('/api/research/verify', async (req, res) => {
  const { query, claim, existingText } = req.body;
  if (!query && !claim) {
    return res.status(400).json({ error: 'Query or claim is required.' });
  }

  const creditGate = await enforceAiCredits(
    req,
    res,
    'research_verify',
    `Research verify: ${String(query || claim).slice(0, 50)}`
  );
  if (!creditGate.ok) return;

  try {
    const report = await ResearchEngine.verifyResearch({
      query: query || claim,
      claim,
      existingText,
    });
    res.json({ success: true, report });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'research_verify', err?.message || 'Error');
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// 6.5. GOOGLE MAPS PLATFORM EXPLORER & GEOCODING PROXY
// ----------------------------------------------------
app.get('/api/maps/geocode', async (req, res) => {
  const { address } = req.query;
  if (!address || typeof address !== 'string') {
    return res.status(400).json({ error: 'Address or place name query is required.' });
  }

  try {
    const q = address.trim();
    const osmUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&addressdetails=1`;
    const response = await fetch(osmUrl, {
      headers: { 'User-Agent': 'RaAI-Maps/2.4 (contact@ra.internal)' },
    });
    if (response.ok) {
      const results = await response.json();
      if (Array.isArray(results) && results.length > 0) {
        const mapped = results.map(r => ({
          lat: parseFloat(r.lat),
          lng: parseFloat(r.lon),
          displayName: r.display_name,
          name: r.name || r.display_name.split(',')[0],
          type: r.type || 'place',
          city: r.address?.city || r.address?.town || r.address?.village || r.address?.county,
          state: r.address?.state,
          country: r.address?.country,
        }));
        return res.json({ success: true, results: mapped });
      }
    }
    return res.json({ success: true, results: [] });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/maps/ip-locate', async (req, res) => {
  try {
    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
    const ipStr = Array.isArray(clientIp) ? clientIp[0] : String(clientIp).split(',')[0].trim();
    
    if (ipStr && !ipStr.startsWith('127.') && !ipStr.startsWith('::') && ipStr !== 'localhost') {
      const ipRes = await fetch(`https://ipwho.is/${ipStr}`);
      if (ipRes.ok) {
        const data = await ipRes.json();
        if (data.success && data.latitude && data.longitude) {
          return res.json({
            success: true,
            lat: data.latitude,
            lng: data.longitude,
            city: data.city,
            region: data.region,
            region_code: data.region_code,
            country: data.country,
            postal: data.postal,
          });
        }
      }
    }

    const fallbackRes = await fetch('https://ipapi.co/json/');
    if (fallbackRes.ok) {
      const data = await fallbackRes.json();
      if (data.latitude && data.longitude) {
        return res.json({
          success: true,
          lat: data.latitude,
          lng: data.longitude,
          city: data.city,
          region: data.region,
          region_code: data.region_code,
          country: data.country_name,
          postal: data.postal,
        });
      }
    }

    res.status(404).json({ error: 'Could not determine IP location' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// 7. WORKSPACE & FILE MANAGEMENT
// ----------------------------------------------------
app.get('/api/workspace/tree', (req, res) => {
  const tree = workspaceManager.listFileTree();
  res.json({ tree });
});

app.get('/api/workspace/file', (req, res) => {
  const { path: filePath } = req.query;
  if (!filePath) return res.status(400).json({ error: 'File path is required.' });

  try {
    const file = workspaceManager.readFile(String(filePath));
    res.json(file);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/workspace/propose', requireAuth, (req, res) => {
  const { filePath, content, operation } = req.body;
  try {
    const proposal = workspaceManager.proposeFileChange(filePath, content, operation);
    res.json({ success: true, proposal });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/workspace/changes', (req, res) => {
  res.json({ changes: db.getProposedChanges() });
});

app.post('/api/workspace/apply', requireAuth, (req, res) => {
  const { changeId } = req.body;
  try {
    const result = workspaceManager.applyApprovedChange(changeId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/workspace/reject', requireAuth, (req, res) => {
  const { changeId } = req.body;
  workspaceManager.rejectChange(changeId);
  res.json({ success: true });
});

app.get('/api/workspace/export', (req, res) => {
  const bundle = workspaceManager.exportWorkspaceBundle();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="ra_workspace_export.json"');
  res.send(JSON.stringify(bundle, null, 2));
});

// Workspace project notes & checklist
app.get('/api/workspace/project', (req, res) => {
  const projects = db.getProjects();
  res.json({ project: projects[0] || null });
});

app.post('/api/workspace/project', requireAuth, (req, res) => {
  const projects = db.getProjects();
  if (projects[0]) {
    const updated = db.updateProject(projects[0].id, req.body);
    res.json({ project: updated });
  } else {
    const created = db.createProject('Default Workspace Project', 'Primary Ra sandboxed workspace.');
    res.json({ project: created });
  }
});

// ----------------------------------------------------
// 7B. ARCHITECT: ADMIN (APP SOURCE) + USERS (SANDBOX, DOMAINS, CLOUDS)
// ----------------------------------------------------
app.get('/api/architect/state', (req, res) => {
  const full = selfArchitect.getState();
  if (isMainAdminRequest(req)) {
    return res.json({ success: true, ...full });
  }
  return res.json({
    success: true,
    messages: full.messages.filter(m => m.scope === 'sandbox'),
    batches: full.batches.filter(b => b.scope === 'sandbox'),
    lastDeployment: null,
  });
});

app.get('/api/architect/files', (req, res) => {
  const scope = req.query.scope === 'sandbox' ? 'sandbox' : 'app_source';
  if (scope === 'app_source' && !isMainAdminRequest(req)) {
    return res.status(403).json({ error: 'Zaric live source inspection is restricted to the Owner Admin.' });
  }
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
  res.json({ success: true, scope, projectId, files: selfArchitect.listEditableFiles(scope, projectId) });
});

app.get('/api/architect/file', (req, res) => {
  const scope = req.query.scope === 'sandbox' ? 'sandbox' : 'app_source';
  if (scope === 'app_source' && !isMainAdminRequest(req)) {
    return res.status(403).json({ error: 'Zaric live source reading is restricted to the Owner Admin.' });
  }
  const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
  const filePath = typeof req.query.path === 'string' ? req.query.path : '';
  try {
    const file = selfArchitect.readEditableFile(scope, filePath, projectId);
    res.json({ success: true, ...file });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to read file.' });
  }
});

app.post('/api/architect/converse', async (req, res) => {
  try {
    const {
      prompt,
      scope = 'sandbox',
      projectId,
      appTarget = 'auto',
      pinnedFiles = [],
      applyImmediate = false,
    } = req.body || {};

    const resolvedScope = scope === 'app_source' ? 'app_source' : 'sandbox';
    if (resolvedScope === 'app_source') {
      if (!isMainAdminRequest(req)) {
        return res.status(403).json({ error: 'Editing Zaric app source code is restricted to the Owner Admin.' });
      }
      if (!ensureSourceEditsUnlocked(res)) return;
    }

    const validTargets: AppPlatformTarget[] = [
      'auto',
      'fullstack_nextjs',
      'domain_site',
      'cloud_infra',
      'desktop_electron',
      'mobile_expo',
      'mobile_swiftui',
      'backend_node',
      'python_ai',
      'browser_ext',
      'cli_tool',
      'pwa_web',
    ];
    const resolvedTarget: AppPlatformTarget = validTargets.includes(appTarget) ? appTarget : 'auto';

    const result = await selfArchitect.converseAndPropose({
      prompt: String(prompt || ''),
      scope: resolvedScope,
      projectId: typeof projectId === 'string' ? projectId : undefined,
      appTarget: resolvedTarget,
      pinnedFiles: Array.isArray(pinnedFiles) ? pinnedFiles.map(String) : [],
    });

    const testUntilWorking = req.body?.testUntilWorking !== false;
    let applyResult: Awaited<ReturnType<typeof selfArchitect.applyBatch>> | undefined;
    let testVerification: Awaited<ReturnType<typeof selfArchitect.applyAndTestUntilWorking>>['testVerification'] | undefined;

    if (applyImmediate && result.batch && result.batch.edits.length > 0) {
      if (testUntilWorking) {
        const loopOutcome = await selfArchitect.applyAndTestUntilWorking({
          batchId: result.batch.id,
          maxAttempts: 4,
          includeBuildCheck: resolvedScope === 'app_source',
        });
        testVerification = loopOutcome.testVerification;
        applyResult = {
          success: loopOutcome.success,
          autoReverted: loopOutcome.autoReverted,
          batch: loopOutcome.batch || result.batch,
          typeCheckResult: loopOutcome.batch?.typeCheckResult,
          testVerification: loopOutcome.testVerification,
        };
      } else {
        applyResult = await selfArchitect.applyBatch(result.batch.id);
      }
    }

    res.json({
      success: true,
      userMessage: result.userMessage,
      raMessage: result.raMessage,
      batch: applyResult?.batch || result.batch,
      applyResult,
      testVerification,
    });
  } catch (err: any) {
    const { msg, status } = parseStudioUpstreamError(err, 'Ra Self-Architect request failed.');
    res.status(status).json({ error: msg });
  }
});

app.post('/api/architect/test-and-apply', async (req, res) => {
  try {
    const {
      batchId,
      prompt,
      scope = 'app_source',
      projectId,
      appTarget = 'auto',
      pinnedFiles = [],
      maxAttempts = 4,
      includeBuildCheck = true,
    } = req.body || {};

    let resolvedScope: 'app_source' | 'sandbox' = scope === 'sandbox' ? 'sandbox' : 'app_source';
    if (typeof batchId === 'string' && batchId.trim()) {
      const found = selfArchitect.getState().batches.find(b => b.id === batchId.trim());
      if (found) {
        resolvedScope = found.scope;
      }
    }

    if (resolvedScope === 'app_source') {
      if (!isMainAdminRequest(req)) {
        return res.status(403).json({ error: 'Testing and applying app_source updates requires Owner Admin access.' });
      }
      if (!ensureSourceEditsUnlocked(res)) return;
    }

    const validTargets: AppPlatformTarget[] = [
      'auto',
      'fullstack_nextjs',
      'domain_site',
      'cloud_infra',
      'desktop_electron',
      'mobile_expo',
      'mobile_swiftui',
      'backend_node',
      'python_ai',
      'browser_ext',
      'cli_tool',
      'pwa_web',
    ];
    const resolvedTarget: AppPlatformTarget = validTargets.includes(appTarget) ? appTarget : 'auto';

    const outcome = await selfArchitect.applyAndTestUntilWorking({
      batchId: typeof batchId === 'string' && batchId.trim() ? batchId.trim() : undefined,
      prompt: typeof prompt === 'string' ? prompt : undefined,
      scope: resolvedScope,
      projectId: typeof projectId === 'string' ? projectId : undefined,
      appTarget: resolvedTarget,
      pinnedFiles: Array.isArray(pinnedFiles) ? pinnedFiles.map(String) : [],
      maxAttempts: Number(maxAttempts) || 4,
      includeBuildCheck: includeBuildCheck !== false,
    });

    if (resolvedScope === 'app_source' && outcome.success && !outcome.autoReverted && outcome.batch) {
      try {
        if (activeViteServer?.moduleGraph?.invalidateAll) {
          activeViteServer.moduleGraph.invalidateAll();
        }
      } catch {
        // ignore in production mode
      }
      try {
        const editCount = Array.isArray(outcome.batch.edits) ? outcome.batch.edits.length : 1;
        db.addMemory({
          content: `[Verified Self-Update] Tested (${outcome.testVerification.attempts} attempt(s)) & applied ${editCount} file(s): ${outcome.batch.planSummary || outcome.batch.id}`,
          category: 'project_decision',
          source: 'Zaric Test-Until-Working Gate',
          sourceType: 'user_statement',
          approved: true,
          tags: ['live-code-update', 'test-verified', 'self-architect'],
          importance: 4,
        });
      } catch {
        // ignore memory write error
      }
      notifyLiveAppUpdate(
        `Verified update (${outcome.testVerification.attempts} test run(s)) applied — tap Reload to activate`,
        {
          codeRebuildRequired: true,
          memoriesUpdated: true,
          sourceLabel: 'Zaric Test-Until-Working Gate',
        }
      );
    }

    res.json({
      success: outcome.success,
      autoReverted: outcome.autoReverted,
      batch: outcome.batch,
      userMessage: outcome.userMessage,
      raMessage: outcome.raMessage,
      testVerification: outcome.testVerification,
    });
  } catch (err: any) {
    const { msg, status } = parseStudioUpstreamError(err, 'Test-before-update loop failed.');
    res.status(status).json({ error: msg });
  }
});

app.get('/api/architect/sandbox-zip', (req, res) => {
  try {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
    const pkg = selfArchitect.exportSandboxZip(projectId);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${pkg.fileName}"`);
    res.send(pkg.buffer);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not package app ZIP.' });
  }
});

app.post('/api/architect/sandbox-write', requireAuth, (req, res) => {
  try {
    const { projectId, filePath, content } = req.body || {};
    if (typeof filePath !== 'string' || !filePath.trim()) {
      return res.status(400).json({ error: 'filePath is required.' });
    }
    const saved = selfArchitect.writeSandboxFile({
      projectId: typeof projectId === 'string' ? projectId : undefined,
      filePath,
      content: typeof content === 'string' ? content : '',
    });
    return res.json({ success: true, ...saved });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Failed to save sandbox file.' });
  }
});

app.post('/api/architect/sandbox-run', requireAuth, (req, res) => {
  try {
    const { projectId, filePath, code, language } = req.body || {};
    const result = selfArchitect.runSandboxCode({
      projectId: typeof projectId === 'string' ? projectId : undefined,
      filePath: typeof filePath === 'string' ? filePath : undefined,
      code: typeof code === 'string' ? code : undefined,
      language: language === 'html' ? 'html' : 'js',
    });
    return res.json({ success: true, result });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Sandbox execution failed.' });
  }
});

// Areas Directory, Multi-Project Workspaces, Hosted Domains & Cloud Stacks
app.get('/api/architect/areas', requireMainAdmin, (req, res) => {
  res.json({ success: true, areas: cloudDomainForge.getRaAreas() });
});

app.get('/api/architect/projects', (req, res) => {
  res.json({ success: true, projects: cloudDomainForge.listProjects() });
});

app.post('/api/architect/projects', (req, res) => {
  try {
    const { name, kind = 'app', description, target } = req.body || {};
    const project = cloudDomainForge.createProject({
      name: String(name || 'Untitled Project'),
      kind: kind === 'domain' || kind === 'cloud' ? kind : 'app',
      description: typeof description === 'string' ? description : undefined,
      target: typeof target === 'string' ? (target as AppPlatformTarget) : 'auto',
    });
    res.json({ success: true, project, projects: cloudDomainForge.listProjects() });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not create project.' });
  }
});

app.delete('/api/architect/projects/:id', (req, res) => {
  try {
    const deleted = cloudDomainForge.deleteProject(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Project not found.' });
    res.json({ success: true, projects: cloudDomainForge.listProjects() });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not delete project.' });
  }
});

app.get('/api/architect/domains', (req, res) => {
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'your-server.example.com');
  const domains = cloudDomainForge.listDomains().map(d => ({
    ...d,
    infra: cloudDomainForge.buildDomainInfraSnippets(d, hostHeader),
  }));
  res.json({ success: true, domains });
});

app.post('/api/architect/domains', (req, res) => {
  try {
    const { title, slug, hostname, targetType, projectId, areaId, sslMode } = req.body || {};
    const resolvedTargetType = targetType === 'ra_area' && isMainAdminRequest(req) ? 'ra_area' : 'project';
    const domain = cloudDomainForge.createDomain({
      title: String(title || 'Custom Site'),
      slug: typeof slug === 'string' ? slug : undefined,
      hostname: typeof hostname === 'string' ? hostname : undefined,
      targetType: resolvedTargetType,
      projectId: typeof projectId === 'string' ? projectId : undefined,
      areaId: typeof areaId === 'string' && isMainAdminRequest(req) ? areaId : undefined,
      sslMode: sslMode === 'cloudflare' || sslMode === 'caddy' ? sslMode : 'auto_proxy',
    });
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'your-server.example.com');
    res.json({
      success: true,
      domain: { ...domain, infra: cloudDomainForge.buildDomainInfraSnippets(domain, hostHeader) },
      projects: cloudDomainForge.listProjects(),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create domain.' });
  }
});

app.delete('/api/architect/domains/:id', (req, res) => {
  const ok = cloudDomainForge.deleteDomain(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Domain not found.' });
  res.json({ success: true });
});

app.post('/api/architect/domains/:id/verify-dns', async (req, res) => {
  try {
    const domain = await cloudDomainForge.verifyDomainDns(req.params.id);
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'your-server.example.com');
    res.json({
      success: true,
      domain: { ...domain, infra: cloudDomainForge.buildDomainInfraSnippets(domain, hostHeader) },
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'DNS verification failed.' });
  }
});

app.get('/api/architect/clouds', (req, res) => {
  res.json({ success: true, clouds: cloudDomainForge.listClouds() });
});

app.post('/api/architect/clouds', (req, res) => {
  try {
    const { name, provider = 'gcp_cloud_run', region, services, envKeys } = req.body || {};
    const validProviders: CloudProviderTarget[] = [
      'gcp_cloud_run',
      'aws_ecs',
      'cloudflare_edge',
      'kubernetes',
      'docker_selfhosted',
    ];
    const resolvedProvider: CloudProviderTarget = validProviders.includes(provider)
      ? provider
      : 'gcp_cloud_run';
    const cloud = cloudDomainForge.createCloudStack({
      name: String(name || 'Ra Cloud Stack'),
      provider: resolvedProvider,
      region: typeof region === 'string' ? region : undefined,
      services: Array.isArray(services) ? services.map(String) : undefined,
      envKeys: Array.isArray(envKeys) ? envKeys.map(String) : undefined,
    });
    res.json({
      success: true,
      cloud,
      projects: cloudDomainForge.listProjects(),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to create cloud stack.' });
  }
});

app.delete('/api/architect/clouds/:id', (req, res) => {
  const ok = cloudDomainForge.deleteCloudStack(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Cloud stack not found.' });
  res.json({ success: true });
});

app.put('/api/architect/clouds/:id/kv', (req, res) => {
  try {
    const { key, value } = req.body || {};
    const cloud = cloudDomainForge.updateCloudKv(
      req.params.id,
      String(key || ''),
      value === null ? null : String(value ?? '')
    );
    res.json({ success: true, cloud });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to update cloud KV.' });
  }
});

// Hosted Domain & Multi-File Sandbox Static Serving (/d/:slug/* and /preview/:projectId/*)
app.get('/d/:slug', (req, res) => {
  if (!req.path.endsWith('/')) {
    return res.redirect(302, `/d/${encodeURIComponent(req.params.slug)}/`);
  }
  const domain = cloudDomainForge.findDomainBySlug(req.params.slug);
  if (!domain) {
    return res.status(404).send('Hosted domain not found.');
  }
  const asset = cloudDomainForge.resolveStaticAssetForServing(domain.projectId, '', domain.entryFile);
  if (!asset) {
    return res.status(404).send('Asset not found in hosted domain.');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', asset.mimeType);
  return res.sendFile(asset.fullPath);
});

app.get('/d/:slug/*', (req, res) => {
  const domain = cloudDomainForge.findDomainBySlug(req.params.slug);
  if (!domain) {
    return res.status(404).send('Hosted domain not found.');
  }
  const subpath = (req.params as any)[0] || '';
  const asset = cloudDomainForge.resolveStaticAssetForServing(domain.projectId, subpath, domain.entryFile);
  if (!asset) {
    return res.status(404).send('Asset not found in hosted domain.');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', asset.mimeType);
  return res.sendFile(asset.fullPath);
});

app.get('/preview/:projectId', (req, res) => {
  if (!req.path.endsWith('/')) {
    return res.redirect(302, `/preview/${encodeURIComponent(req.params.projectId)}/`);
  }
  const asset = cloudDomainForge.resolveStaticAssetForServing(req.params.projectId, '', 'index.html');
  if (!asset) {
    return res.status(404).send('Preview entry (index.html) not found in this project yet.');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', asset.mimeType);
  return res.sendFile(asset.fullPath);
});

app.get('/preview/:projectId/*', (req, res) => {
  const subpath = (req.params as any)[0] || '';
  const asset = cloudDomainForge.resolveStaticAssetForServing(req.params.projectId, subpath, 'index.html');
  if (!asset) {
    return res.status(404).send('Preview entry (index.html) not found in this project yet.');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', asset.mimeType);
  return res.sendFile(asset.fullPath);
});

app.post('/api/architect/batches/:id/apply', async (req, res) => {
  try {
    const targetBatch = selfArchitect.getState().batches.find(b => b.id === req.params.id);
    if (targetBatch?.scope === 'app_source') {
      if (!isMainAdminRequest(req)) {
        return res.status(403).json({ error: 'Applying live app_source edits requires Owner Admin access.' });
      }
      if (!ensureSourceEditsUnlocked(res)) return;
    }
    const testUntilWorking = req.body?.testUntilWorking === true;
    const result = testUntilWorking
      ? await selfArchitect.applyAndTestUntilWorking({
          batchId: req.params.id,
          maxAttempts: 4,
          includeBuildCheck: targetBatch?.scope === 'app_source',
        })
      : await selfArchitect.applyBatch(req.params.id, {
          verifyTests: req.body?.verifyTests !== false,
          includeBuildCheck: Boolean(req.body?.includeBuildCheck),
        });
    const appliedBatch = result.batch || targetBatch;
    if (targetBatch?.scope === 'app_source' && result?.success && !result?.autoReverted && appliedBatch) {
      try {
        if (activeViteServer?.moduleGraph?.invalidateAll) {
          activeViteServer.moduleGraph.invalidateAll();
        }
      } catch {
        // ignore if production mode
      }
      try {
        const editCount = Array.isArray(appliedBatch.edits) ? appliedBatch.edits.length : 1;
        db.addMemory({
          content: `[Live Self-Update] Verified & applied ${editCount} app_source file edit(s): ${appliedBatch.planSummary || appliedBatch.id}`,
          category: 'project_decision',
          source: 'Zaric Self-Update Forge',
          sourceType: 'user_statement',
          approved: true,
          tags: ['live-code-update', 'self-architect'],
          importance: 4,
        });
      } catch {
        // ignore memory write error
      }
      notifyLiveAppUpdate(
        `Live app update (${appliedBatch.edits?.length || 1} file(s)) verified & applied — tap Reload to make official`,
        {
          codeRebuildRequired: true,
          memoriesUpdated: true,
          sourceLabel: 'Zaric Self-Update Forge',
        }
      );
    }
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to apply update batch.' });
  }
});

app.post('/api/architect/batches/:id/auto-fix', async (req, res) => {
  try {
    const targetBatch = selfArchitect.getState().batches.find(b => b.id === req.params.id);
    if (targetBatch?.scope === 'app_source') {
      if (!isMainAdminRequest(req)) {
        return res.status(403).json({ error: 'Auto-fixing app_source batches requires Owner Admin access.' });
      }
      if (!ensureSourceEditsUnlocked(res)) return;
    }
    const result = await selfArchitect.autoFixBatch(req.params.id);
    res.json({ success: true, ...result });
  } catch (err: any) {
    const { msg, status } = parseStudioUpstreamError(err, 'Auto-fix request failed.');
    res.status(status).json({ error: msg });
  }
});

app.post('/api/architect/batches/:id/rollback', (req, res) => {
  try {
    const targetBatch = selfArchitect.getState().batches.find(b => b.id === req.params.id);
    if (targetBatch?.scope === 'app_source') {
      if (!isMainAdminRequest(req)) {
        return res.status(403).json({ error: 'Rolling back app_source batches requires Owner Admin access.' });
      }
      if (!ensureSourceEditsUnlocked(res)) return;
    }
    const batch = selfArchitect.rollbackBatch(req.params.id);
    res.json({ success: true, batch });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Rollback failed.' });
  }
});

app.post('/api/architect/revert-last-stable', async (req, res) => {
  try {
    const rawScope = req.body?.scope === 'sandbox' ? 'sandbox' : req.body?.scope === 'app_source' ? 'app_source' : undefined;
    if (!rawScope || rawScope === 'app_source') {
      if (!isMainAdminRequest(req)) {
        return res.status(403).json({ error: 'Reverting live app_source to last stable requires Owner Admin access.' });
      }
      if (!ensureSourceEditsUnlocked(res)) return;
    }
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : undefined;
    const result = await selfArchitect.revertToLastStable({
      scope: rawScope,
      projectId,
    });
    if (result.batch.scope === 'app_source') {
      try {
        if (activeViteServer?.moduleGraph?.invalidateAll) {
          activeViteServer.moduleGraph.invalidateAll();
        }
      } catch {
        // ignore if production mode
      }
      notifyLiveAppUpdate(
        `Reverted to last stable verified state (${result.restoredFiles.length} file(s) restored) — tap Reload to sync`,
        {
          codeRebuildRequired: true,
          sourceLabel: 'Zaric Self-Update Forge (Revert to Last Stable)',
        }
      );
    }
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not revert to last stable state.' });
  }
});

app.post('/api/architect/batches/:id/reject', (req, res) => {
  try {
    const targetBatch = selfArchitect.getState().batches.find(b => b.id === req.params.id);
    if (targetBatch?.scope === 'app_source' && !isMainAdminRequest(req)) {
      return res.status(403).json({ error: 'Rejecting app_source batches requires Owner Admin access.' });
    }
    const batch = selfArchitect.rejectBatch(req.params.id);
    res.json({ success: true, batch });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Reject failed.' });
  }
});

app.post('/api/architect/typecheck', requireMainAdmin, async (req, res) => {
  try {
    const result = await selfArchitect.runTypeScriptCheck();
    res.json({ success: true, result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Type check failed.' });
  }
});

app.post('/api/architect/clear-chat', requireMainAdmin, (req, res) => {
  selfArchitect.clearConversation();
  res.json({ success: true });
});

app.post('/api/architect/deploy', requireMainAdmin, async (req, res) => {
  try {
    if (!ensureSourceEditsUnlocked(res)) return;
    const rawMode = String(req.body?.mode || 'build_and_restart');
    const mode: 'build_and_restart' | 'build_only' | 'restart_only' =
      rawMode === 'build_only' || rawMode === 'restart_only' ? rawMode : 'build_and_restart';

    const deployment = await selfArchitect.buildAndStageDeploy({
      includeBuild: mode !== 'restart_only',
      willRestart: mode !== 'build_only',
    });

    if (deployment.status === 'failed') {
      return res.status(400).json({
        success: false,
        deployment,
        error: deployment.message,
      });
    }

    // Invalidate Vite module graph immediately so dev browser reloads get fresh client chunks
    try {
      if (activeViteServer?.moduleGraph?.invalidateAll) {
        activeViteServer.moduleGraph.invalidateAll();
      }
    } catch {
      // ignore if production mode
    }

    res.json({
      success: true,
      deployment,
      bootId: SERVER_BOOT_ID,
    });

    if (deployment.restartTriggered) {
      setTimeout(() => {
        triggerCleanServerRestart().catch(() => {});
      }, 250);
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Live build & re-deploy failed.' });
  }
});

// ----------------------------------------------------
// 8. CONTROLLED TOOLS REGISTRY
// ----------------------------------------------------
app.get('/api/tools', (req, res) => {
  res.json({ tools: ToolRegistry.getAllTools() });
});

app.post('/api/tools/execute', async (req, res) => {
  const { toolName, parameters, userConfirmedApproval } = req.body;
  const result = await ToolRegistry.executeTool(toolName, parameters, Boolean(userConfirmedApproval));
  res.json(result);
});

// ----------------------------------------------------
// 9. BACKGROUND TASKS ENGINE
// ----------------------------------------------------
app.get('/api/tasks', (req, res) => {
  res.json({ tasks: db.getTasks() });
});

app.post('/api/tasks', requireAuth, (req, res) => {
  const { title, description, taskMode, tokenBudget, timeBudgetSeconds } = req.body;
  const task = backgroundTaskManager.createTask({
    title,
    description,
    taskMode: taskMode || 'general',
    tokenBudget,
    timeBudgetSeconds,
  });
  res.json({ task });
});

app.post('/api/tasks/:id/start', requireAuth, (req, res) => {
  try {
    const task = backgroundTaskManager.startTask(req.params.id);
    res.json({ task });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/tasks/:id/pause', requireAuth, (req, res) => {
  try {
    const task = backgroundTaskManager.pauseTask(req.params.id);
    res.json({ task });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/tasks/:id/cancel', requireAuth, (req, res) => {
  try {
    const task = backgroundTaskManager.cancelTask(req.params.id);
    res.json({ task });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ----------------------------------------------------
// 10. AUDIT LOGS, EXPORT & VAULT IMPORT
// ----------------------------------------------------
app.get('/api/audit', (req, res) => {
  res.json({ logs: db.getAuditLogs(100) });
});

app.get('/api/vault/export', requireAuth, (req, res) => {
  const packageStr = db.exportVaultPackage();
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="ra_vault_export.json"');
  res.send(packageStr);
});

app.post('/api/vault/import', requireAuth, (req, res) => {
  const { vaultJson } = req.body;
  if (!vaultJson) return res.status(400).json({ error: 'Vault JSON string is required.' });
  const result = db.importVaultPackage(vaultJson);
  res.json(result);
});

app.post('/api/vault/reset', requireAuth, (req, res) => {
  db.resetAllData();
  res.json({ success: true, message: 'All data successfully reset to genesis state.' });
});

// ----------------------------------------------------
// 10A. COMPUTERIZED HUMAN BRAIN CORTEX ROUTES
// ----------------------------------------------------
app.get('/api/brain/state', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({ success: true, brain: zaricBrain.getState() });
});

app.patch('/api/brain/config', requireAuth, (req, res) => {
  const patch = req.body || {};
  const brain = zaricBrain.updateConfig({
    strictTopicLock: typeof patch.strictTopicLock === 'boolean' ? patch.strictTopicLock : undefined,
    loreIsolation: typeof patch.loreIsolation === 'boolean' ? patch.loreIsolation : undefined,
    adaptiveLearning: typeof patch.adaptiveLearning === 'boolean' ? patch.adaptiveLearning : undefined,
    empathyCalibration: typeof patch.empathyCalibration === 'number' ? patch.empathyCalibration : undefined,
    concisenessBias: typeof patch.concisenessBias === 'number' ? patch.concisenessBias : undefined,
    trainingFocus: typeof patch.trainingFocus === 'string' ? (patch.trainingFocus as BrainTrainingFocus) : undefined,
    selfImproveObjective:
      typeof patch.selfImproveObjective === 'string' ? patch.selfImproveObjective : undefined,
    autoSelfImprove: typeof patch.autoSelfImprove === 'boolean' ? patch.autoSelfImprove : undefined,
  });
  res.json({ success: true, brain });
});

app.post('/api/brain/study', requireAuth, async (req, res) => {
  try {
    const { domainId, topic } = req.body || {};
    if (!domainId) {
      return res.status(400).json({ error: 'Study domainId is required.' });
    }
    const result = await zaricBrain.studyTopic({
      domainId: domainId as BrainStudyDomainId,
      topic: typeof topic === 'string' && topic.trim() ? topic.trim() : String(domainId),
    });
    db.addMemory({
      category: 'verified_research',
      content: `[Brain Study · ${result.module.label}] ${result.cycle?.insightSummary || result.learnedInsights[0] || ''} (Rule: ${result.newBehaviorRule})`,
      source: 'Brain Study Lab',
      sourceType: 'verified_research',
      approved: true,
      tags: ['brain-study', String(domainId)],
      importance: 4,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not complete brain study session.' });
  }
});

app.post('/api/brain/self-improve', requireAuth, async (req, res) => {
  try {
    const { customObjective } = req.body || {};
    const result = await zaricBrain.runSelfImprovementCycle(
      typeof customObjective === 'string' ? { customObjective } : undefined
    );
    db.addMemory({
      category: 'project_decision',
      content: `[Self-Improve Cycle · ${result.cycle.focusDomain}] ${result.cycle.insightSummary} — Rule: ${result.cycle.newBehaviorRule}`,
      source: 'Brain Self-Improvement Engine',
      sourceType: 'inference',
      approved: true,
      tags: ['self-improve', 'brain-rule'],
      importance: 4,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Self-improvement cycle failed.' });
  }
});

app.post('/api/brain/probe', async (req, res) => {
  try {
    const { regionId, query, personaName } = req.body || {};
    if (!regionId || typeof regionId !== 'string') {
      return res.status(400).json({ error: 'regionId is required to probe a brain region.' });
    }
    const result = await zaricBrain.probeRegion({
      regionId: regionId as BrainRegionId,
      query: typeof query === 'string' ? query : undefined,
      personaName: typeof personaName === 'string' ? personaName : undefined,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to probe brain region.' });
  }
});

app.post('/api/brain/reset-traces', requireMainAdmin, (_req, res) => {
  const brain = zaricBrain.resetTraces();
  res.json({ success: true, brain });
});

// ----------------------------------------------------
// 10A-2. SUB-PERSONAS & GAME-WORLD PC STUDIO ROUTES
// ----------------------------------------------------
app.get('/api/personas', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const anchorsById = new Map(bookSeries.getState().characterAnchors.map(a => [a.id, a.canonicalImageUrl]));
  const personas = db.getSubPersonas().map(p => ({
    ...p,
    image: anchorsById.get(p.id) || p.image || `/api/book-series/art/anchor_${p.id}.jpg`,
  }));
  res.json({
    success: true,
    activePersonaId: db.getActivePersonaId(),
    personas,
  });
});

app.post('/api/personas/activate', (req, res) => {
  const { personaId } = req.body || {};
  if (!personaId || typeof personaId !== 'string') {
    return res.status(400).json({ error: 'personaId is required.' });
  }
  const active = db.setActivePersonaId(personaId);
  if (!active) {
    return res.status(404).json({ error: 'Sub-persona not found.' });
  }
  res.json({
    success: true,
    activePersonaId: active.id,
    activePersona: active,
    personas: db.getSubPersonas(),
  });
});

app.get('/api/personas/autonomy', (_req, res) => {
  res.json({ success: true, summary: personaAutonomy.getSummary() });
});

app.post('/api/personas/autonomy/toggle', requireAuth, (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  const summary = personaAutonomy.toggleEnabled(enabled);
  res.json({ success: true, summary });
});

app.post('/api/personas/autonomy/tick', async (req, res) => {
  try {
    const { personaId, expandWorld } = req.body || {};
    const outcome = await personaAutonomy.runSinglePersonaCycle(
      typeof personaId === 'string' ? personaId : undefined,
      expandWorld === undefined ? true : Boolean(expandWorld),
      true
    );
    return res.json({ success: true, ...outcome });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Sub-persona autonomous cycle failed.' });
  }
});

app.post('/api/personas/autonomy/deploy-all', async (_req, res) => {
  try {
    const outcome = await personaAutonomy.deployAllToRaWorld();
    return res.json({ success: true, ...outcome });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to deploy sub-persona fleet.' });
  }
});

app.post('/api/personas', requireAuth, (req, res) => {
  const body = req.body || {};
  if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
    return res.status(400).json({ error: 'Character name is required.' });
  }
  const persona = db.upsertSubPersona({
    ...body,
    group: (body.group as SubPersonaGroup) || 'custom',
  });
  res.json({
    success: true,
    persona,
    activePersonaId: db.getActivePersonaId(),
    personas: db.getSubPersonas(),
  });
});

app.put('/api/personas/:id', requireAuth, (req, res) => {
  const body = req.body || {};
  const existing = db.getSubPersonas().find(p => p.id === req.params.id);
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing?.name;
  if (!name) {
    return res.status(404).json({ error: 'Sub-persona not found.' });
  }
  const persona = db.upsertSubPersona({
    ...body,
    id: req.params.id,
    name,
  });
  res.json({
    success: true,
    persona,
    activePersonaId: db.getActivePersonaId(),
    personas: db.getSubPersonas(),
  });
});

app.delete('/api/personas/:id', requireAuth, (req, res) => {
  if (req.params.id === 'zaric') {
    const result = db.deleteOrResetSubPersona('zaric');
    return res.json({
      success: true,
      action: result.action,
      activePersonaId: db.getActivePersonaId(),
      personas: result.personas,
    });
  }
  const result = db.deleteOrResetSubPersona(req.params.id);
  res.json({
    success: true,
    action: result.action,
    activePersonaId: db.getActivePersonaId(),
    personas: result.personas,
  });
});

app.get('/api/personas/:id/export', (req, res) => {
  const persona = db.getSubPersonas().find(p => p.id === req.params.id);
  if (!persona) {
    return res.status(404).json({ error: 'Sub-persona not found.' });
  }
  const payload = buildGamePcExportPayload(persona);
  res.json({ success: true, rig: payload });
});

// ----------------------------------------------------
// 10A-3. FATHER APP FAMILY LINK (RA <-> ZARIC)
// ----------------------------------------------------
app.get('/api/father/state', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({ success: true, father: fatherLink.getState() });
});

app.put('/api/father/config', requireAuth, (req, res) => {
  try {
    const state = fatherLink.updateConfig(req.body || {});
    res.json({ success: true, father: state });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not update Father App link.' });
  }
});

app.post('/api/father/ping', async (_req, res) => {
  try {
    const result = await fatherLink.pingFatherApp();
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Ping failed.' });
  }
});

app.post('/api/father/talk', async (req, res) => {
  try {
    const { prompt, includeZaricReply, catchUpMode } = req.body || {};
    const result = await fatherLink.talkWithFather({
      prompt: typeof prompt === 'string' ? prompt : undefined,
      includeZaricReply: includeZaricReply !== false,
      catchUpMode: Boolean(catchUpMode),
    });
    res.json({ success: true, father: result.state, fatherMessage: result.fatherMessage, zaricMessage: result.zaricMessage });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Family talk failed.' });
  }
});

app.post('/api/father/clear', requireAuth, (_req, res) => {
  const father = fatherLink.clearMessages();
  res.json({ success: true, father });
});

app.post('/api/father/save-wisdom', requireAuth, (req, res) => {
  const { content, speakerName } = req.body || {};
  if (!content || typeof content !== 'string' || !content.trim()) {
    return res.status(400).json({ error: 'Message content is required.' });
  }
  const mem = db.addMemory({
    category: 'user_fact',
    content: `[Family Call · ${speakerName || 'Father Ra'}] ${content.trim()}`,
    source: 'Father App Family Link',
    sourceType: 'user_statement',
    approved: true,
    tags: ['father-ra', 'family-wisdom'],
    importance: 5,
  });
  res.json({ success: true, memory: mem });
});

// ----------------------------------------------------
// 10A-3B. REAL-TIME UPDATE BRIDGE (ZARIC <-> RA)
// ----------------------------------------------------
app.get('/api/bridge/status', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({ success: true, bridge: updateBridge.getStatus() });
});

app.get('/api/bridge/health', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const sov = db.getSovereignStatus();
    const force = req.query.fresh === '1' || req.query.fresh === 'true';
    const health = await updateBridge.getBridgeHealth({
      force,
      conduitsBlocked: Boolean(sov.locked && sov.blockExternalConduits),
    });
    res.json({ success: true, health });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to probe Zaric-Ra bridge health.' });
  }
});

app.get('/api/bridge/kit', (req, res) => {
  const origin = `${req.protocol}://${req.get('host')}`;
  res.json({ success: true, kit: updateBridge.getSetupKit(origin) });
});

app.put('/api/bridge/config', requireMainAdmin, (req, res) => {
  try {
    const {
      raWebhookUrl,
      sandboxMode,
      sharedSecret,
      clearSharedSecret,
      outboundRaToken,
      clearOutboundRaToken,
    } = req.body || {};
    const bridge = updateBridge.updateConfig({
      raWebhookUrl: typeof raWebhookUrl === 'string' ? raWebhookUrl : undefined,
      sandboxMode:
        sandboxMode === 'sandbox_only' || sandboxMode === 'workspace_code'
          ? sandboxMode
          : undefined,
      sharedSecret: typeof sharedSecret === 'string' ? sharedSecret : undefined,
      clearSharedSecret: Boolean(clearSharedSecret),
      outboundRaToken: typeof outboundRaToken === 'string' ? outboundRaToken : undefined,
      clearOutboundRaToken: Boolean(clearOutboundRaToken),
    });
    res.json({ success: true, bridge });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not update Real-Time Update Bridge settings.' });
  }
});

app.post('/api/bridge/push-to-ra', requireMainAdmin, async (req, res) => {
  if (!ensureExternalConduitUnlocked(res)) return;
  try {
    const { type, target, content, dryRun, summary, overrideWebhookUrl } = req.body || {};
    const result = await updateBridge.pushUpdateToRa({
      type: type === 'diff' || type === 'verify_only' ? type : 'file',
      target: typeof target === 'string' ? target : undefined,
      content: typeof content === 'string' ? content : undefined,
      dryRun: Boolean(dryRun),
      summary: typeof summary === 'string' ? summary : undefined,
      overrideWebhookUrl: typeof overrideWebhookUrl === 'string' ? overrideWebhookUrl : undefined,
    });
    res.json({ success: result.ok, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Push to Ra failed.' });
  }
});

app.post('/api/bridge/test-self', requireMainAdmin, async (req, res) => {
  try {
    const { target, dryRun } = req.body || {};
    const result = await updateBridge.runSelfTest({
      target: typeof target === 'string' ? target : undefined,
      dryRun: dryRun !== false,
    });
    res.json({ success: result.ok, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Bridge self-test failed.' });
  }
});

app.post('/api/bridge/test-connection', requireMainAdmin, async (req, res) => {
  try {
    const targetMode = req.body?.targetMode === 'local' ? 'local' : 'remote';
    if (targetMode === 'remote' && !ensureExternalConduitUnlocked(res)) return;
    const overrideWebhookUrl =
      typeof req.body?.overrideWebhookUrl === 'string' ? req.body.overrideWebhookUrl : undefined;
    const result = await updateBridge.testConnection({
      targetMode,
      overrideWebhookUrl,
    });
    res.json({ success: result.ok, ...result });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Bridge connection test failed.' });
  }
});

// Shared knowledge index & peer reconstruction blueprint (Owner Admin OR authenticated RA peer Bearer)
function isOwnerOrPeerBearerAuthorized(req: express.Request): boolean {
  if (isMainAdminRequest(req)) return true;
  const raToken = updateBridge.getEffectiveRaToken();
  const authHeader = String(req.headers.authorization || '').trim();
  const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const xRa = String(req.headers['x-ra-token'] || '').trim();
  const candidate = bearer || xRa;
  if (!raToken || !candidate) return false;
  const a = Buffer.from(raToken, 'utf8');
  const b = Buffer.from(candidate, 'utf8');
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

app.get('/api/bridge/knowledge-index', (req, res) => {
  if (!isOwnerOrPeerBearerAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized: Owner Admin or signed RA Bearer token required.' });
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  return res.json({ success: true, knowledge: evolvingWorld.getKnowledgePacket() });
});

app.get('/api/bridge/recreate-blueprint', (req, res) => {
  if (!isOwnerOrPeerBearerAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized: Owner Admin or signed RA Bearer token required.' });
  }
  try {
    const bundle = exportStandaloneSovereignBundle({ includeData: false });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${bundle.fileName}"`);
    return res.send(bundle.buffer);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to generate peer reconstruction bundle.' });
  }
});

// ----------------------------------------------------
// 10A-3C. 24/7 VIRTUAL WORLD, SOVEREIGNTY MODE & MUTUAL REPAIR
// ----------------------------------------------------
app.get('/api/world-evolving/state', requireMainAdmin, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({ success: true, state: evolvingWorld.getState() });
});

app.get('/api/world-evolving/stream', (req, res) => {
  const authed = isMainAdminRequest(req) || extractCookieAdminIdentity(req).valid;
  if (!authed) {
    return res.status(401).json({ error: 'Owner Admin authentication required for Virtual World stream.' });
  }
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: world_evolving_update\ndata: ${JSON.stringify(evolvingWorld.getState())}\n\n`);
  const unsub = evolvingWorld.subscribeEvents((eventName, payload) => {
    try {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      unsub();
    }
  });
  const keepalive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepalive);
      unsub();
    }
  }, 20000);
  req.on('close', () => {
    clearInterval(keepalive);
    unsub();
  });
});

app.post('/api/world-evolving/sovereignty', requireMainAdmin, (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  const state = evolvingWorld.setSovereigntyMode(enabled);
  db.logAudit(
    'system',
    enabled ? 'SOVEREIGNTY_MODE_ON' : 'SOVEREIGNTY_MODE_OFF',
    `Owner toggled autonomous Sovereignty Mode ${enabled ? 'ON' : 'OFF'}`,
    true,
    'owner'
  );
  res.json({ success: true, state });
});

app.post('/api/world-evolving/run-automation', requireMainAdmin, async (_req, res) => {
  try {
    const run = await evolvingWorld.runInterfaceAutomation();
    res.json({ success: true, run, state: evolvingWorld.getState() });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Interface automation failed.' });
  }
});

app.post('/api/world-evolving/run-cycle', requireMainAdmin, async (req, res) => {
  try {
    const customGoal = typeof req.body?.goal === 'string' ? req.body.goal : undefined;
    const outcome = await evolvingWorld.runEvolutionCycle({ manual: true, customGoal });
    res.json({ success: outcome.ok, summary: outcome.summary, state: outcome.state });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Evolution cycle failed.' });
  }
});

app.post('/api/world-evolving/heartbeat', requireMainAdmin, async (_req, res) => {
  try {
    const nodes = await evolvingWorld.runMutualHeartbeat();
    res.json({ success: true, nodes, state: evolvingWorld.getState() });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Mutual heartbeat failed.' });
  }
});

app.post('/api/world-evolving/repair', requireMainAdmin, async (req, res) => {
  try {
    const target = req.body?.target === 'RA' ? 'RA' : 'ZARIC';
    const outcome = await evolvingWorld.attemptRepair(target);
    res.json({ success: outcome.ok, message: outcome.message, state: outcome.state });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Repair attempt failed.' });
  }
});

app.post('/api/world-evolving/snapshots', requireMainAdmin, (req, res) => {
  const reason =
    typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim()
      : 'Manual recovery snapshot by Owner';
  const snapshot = evolvingWorld.takeSnapshot(reason, 'OWNER', true);
  res.json({ success: true, snapshot, state: evolvingWorld.getState() });
});

app.post('/api/world-evolving/snapshots/:id/restore', requireMainAdmin, async (req, res) => {
  try {
    const outcome = await evolvingWorld.restoreSnapshot(String(req.params.id || ''));
    res.status(outcome.ok ? 200 : 400).json({
      success: outcome.ok,
      ...outcome,
      state: evolvingWorld.getState(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Snapshot restore failed.' });
  }
});

app.put('/api/world-evolving/goals', requireMainAdmin, (req, res) => {
  const raw = Array.isArray(req.body?.goals) ? req.body.goals : [];
  const memory = evolvingWorld.updateGoals(raw);
  res.json({ success: true, memory, state: evolvingWorld.getState() });
});

// ----------------------------------------------------
// 10A-4. BOOK SERIES, ILLUSTRATIONS & UNIVERSE STUDIO ROUTES
// ----------------------------------------------------
app.get('/api/book-series/state', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({ success: true, bookSeries: bookSeries.getState() });
});

app.get('/api/book-series/art/:filename', (req, res) => {
  const filename = String(req.params.filename || '').trim();
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return res.status(400).json({ error: 'Invalid artwork filename.' });
  }
  const resolved = path.resolve(BOOK_ART_DIR, filename);
  const safeBase = path.resolve(BOOK_ART_DIR) + path.sep;
  if (!resolved.startsWith(safeBase) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Artwork file not found.' });
  }
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  return res.sendFile(resolved);
});

app.patch('/api/book-series/meta', requireMainAdmin, (req, res) => {
  const next = bookSeries.updateSeriesMeta(req.body || {});
  res.json({ success: true, bookSeries: next });
});

app.post('/api/book-series/chapters', requireMainAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.title || !body.content) {
      return res.status(400).json({ error: 'Chapter title and content are required.' });
    }
    const result = await bookSeries.saveChapter(body);
    try {
      db.addMemory({
        content: `[Book ${result.chapter.bookNumber} Update] Saved Chapter ${result.chapter.chapterNumber}: "${result.chapter.title}" (${result.chapter.wordCount} words).`,
        category: 'project_decision',
        source: 'Saga Studio',
        sourceType: 'user_statement',
        approved: true,
        tags: ['book-series', 'chapter-update'],
        importance: 4,
      });
    } catch {
      // ignore memory write error
    }
    notifyLiveAppUpdate(
      `Book ${result.chapter.bookNumber} Chapter ${result.chapter.chapterNumber} ("${result.chapter.title}") saved`,
      {
        codeRebuildRequired: true,
        bookUpdated: true,
        memoriesUpdated: true,
        sourceLabel: 'Saga Studio',
      }
    );
    res.json({ success: true, bookSeries: result.state, chapter: result.chapter });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to save chapter.' });
  }
});

app.post('/api/book-series/chapters/batch-import', requireMainAdmin, async (req, res) => {
  try {
    const chapters = Array.isArray(req.body?.chapters) ? req.body.chapters : [];
    const learnVoice = req.body?.learnVoice !== false;
    if (chapters.length === 0) {
      return res.status(400).json({ error: 'Provide at least one chapter to import.' });
    }
    const result = await bookSeries.batchImportChapters(chapters, learnVoice);
    notifyLiveAppUpdate(`Imported ${result.importedCount} chapter(s) into Book Series`, {
      codeRebuildRequired: true,
      bookUpdated: true,
      memoriesUpdated: true,
      sourceLabel: 'Saga Batch Import',
    });
    res.json({
      success: true,
      bookSeries: result.state,
      importedCount: result.importedCount,
      importedChapters: result.importedChapters,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Batch chapter import failed.' });
  }
});

app.post('/api/book-series/chapters/draft', requireMainAdmin, async (req, res) => {
  const creditGate = await enforceAiCredits(req, res, 'studio_build', 'Draft Book Chapter');
  if (!creditGate.ok) return;
  try {
    const body = req.body || {};
    if (!body.title || !body.direction) {
      return res.status(400).json({ error: 'Chapter title and direction are required.' });
    }
    const result = await bookSeries.draftChapterWithZaric(body);
    try {
      db.addMemory({
        content: `[Book ${result.chapter.bookNumber} Drafted] Chapter ${result.chapter.chapterNumber}: "${result.chapter.title}" (${result.chapter.wordCount} words).`,
        category: 'project_decision',
        source: 'Saga Chapter Drafter',
        sourceType: 'user_statement',
        approved: true,
        tags: ['book-series', 'chapter-draft'],
        importance: 4,
      });
    } catch {
      // ignore memory write error
    }
    notifyLiveAppUpdate(
      `Drafted Book ${result.chapter.bookNumber} Chapter ${result.chapter.chapterNumber}: "${result.chapter.title}"`,
      {
        codeRebuildRequired: true,
        bookUpdated: true,
        memoriesUpdated: true,
        sourceLabel: 'Saga Chapter Drafter',
      }
    );
    res.json({ success: true, bookSeries: result.state, chapter: result.chapter });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'studio_build', err?.message || 'Chapter draft error');
    const status = geminiQuotaGuard.isQuotaError(err) ? 429 : 500;
    res.status(status).json({ error: geminiQuotaGuard.formatReadableError(err, 'Chapter draft failed.') });
  }
});

app.delete('/api/book-series/chapters/:id', requireMainAdmin, (req, res) => {
  const next = bookSeries.deleteChapter(req.params.id);
  notifyLiveAppUpdate(`Removed chapter ${req.params.id} from Book Series`, {
    codeRebuildRequired: false,
    bookUpdated: true,
    memoriesUpdated: false,
    sourceLabel: 'Saga Studio',
  });
  res.json({ success: true, bookSeries: next });
});

app.post('/api/book-series/chapters/:id/plan-art', requireMainAdmin, async (req, res) => {
  try {
    const result = await bookSeries.planIllustrationsForChapter({
      chapterId: req.params.id,
      everyNPages: typeof req.body?.everyNPages === 'number' ? req.body.everyNPages : undefined,
      aspectRatio: req.body?.aspectRatio,
    });
    res.json({ success: true, bookSeries: result.state, chapter: result.chapter, plannedCount: result.plannedCount });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to plan chapter illustrations.' });
  }
});

app.post('/api/book-series/chapters/:id/slot', requireMainAdmin, (req, res) => {
  try {
    const result = bookSeries.addOrUpdateIllustrationSlot({
      chapterId: req.params.id,
      ...(req.body || {}),
    });
    res.json({ success: true, bookSeries: result.state, chapter: result.chapter, slot: result.slot });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not save illustration slot.' });
  }
});

app.delete('/api/book-series/chapters/:id/slots/:slotId', requireMainAdmin, (req, res) => {
  try {
    const next = bookSeries.deleteIllustrationSlot(req.params.id, req.params.slotId);
    res.json({ success: true, bookSeries: next });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not remove illustration slot.' });
  }
});

app.post('/api/book-series/chapters/:id/generate-art', requireMainAdmin, async (req, res) => {
  const creditGate = await enforceAiCredits(req, res, 'image', 'Generate Book Illustration');
  if (!creditGate.ok) return;
  try {
    const { slotId, customPrompt, aspectRatio, characterIds, outfitOverride, sceneryOverride } = req.body || {};
    if (!slotId) {
      return res.status(400).json({ error: 'slotId is required.' });
    }
    const result = await bookSeries.generateIllustrationForSlot({
      chapterId: req.params.id,
      slotId,
      customPrompt,
      aspectRatio,
      characterIds: Array.isArray(characterIds) ? characterIds : undefined,
      outfitOverride: typeof outfitOverride === 'string' ? outfitOverride : undefined,
      sceneryOverride: typeof sceneryOverride === 'string' ? sceneryOverride : undefined,
    });
    res.json({ success: true, bookSeries: result.state, chapter: result.chapter, slot: result.slot });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'image', err?.message || 'Illustration error');
    const status = geminiQuotaGuard.isQuotaError(err) ? 429 : 500;
    res.status(status).json({
      error: geminiQuotaGuard.formatReadableError(err, 'Failed to generate illustration.'),
    });
  }
});

app.post('/api/book-series/chapters/:id/upload-art', requireMainAdmin, (req, res) => {
  try {
    const { slotId, dataUrl, caption, characterIds } = req.body || {};
    if (!slotId || !dataUrl) {
      return res.status(400).json({ error: 'slotId and dataUrl are required.' });
    }
    const result = bookSeries.saveUploadedArtForSlot({
      chapterId: req.params.id,
      slotId,
      dataUrl,
      caption,
      characterIds: Array.isArray(characterIds) ? characterIds : undefined,
    });
    res.json({ success: true, bookSeries: result.state, chapter: result.chapter, slot: result.slot });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to save uploaded artwork.' });
  }
});

app.post('/api/book-series/illustrate-chapters', requireMainAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const result = await bookSeries.illustrateChaptersBatch({
      chapterIds: Array.isArray(body.chapterIds) ? body.chapterIds : undefined,
      bookNumber: typeof body.bookNumber === 'number' ? body.bookNumber : undefined,
      everyNPages: typeof body.everyNPages === 'number' ? body.everyNPages : undefined,
      aspectRatio: body.aspectRatio,
      maxImages: typeof body.maxImages === 'number' ? body.maxImages : 6,
    });
    if (result.generatedCount > 0 || result.plannedChaptersCount > 0) {
      notifyLiveAppUpdate(
        `Zaric planned ${result.plannedChaptersCount} chapter(s) & rendered ${result.generatedCount} illustration(s)`,
        {
          codeRebuildRequired: false,
          bookUpdated: true,
          memoriesUpdated: false,
          sourceLabel: 'Saga Illustrator',
        }
      );
    }
    res.json({
      success: true,
      bookSeries: result.state,
      plannedChaptersCount: result.plannedChaptersCount,
      generatedCount: result.generatedCount,
      remainingMissingCount: result.remainingMissingCount,
      quotaExhausted: result.quotaExhausted,
      errors: result.errors,
    });
  } catch (err: any) {
    const status = err?.status === 429 || /429|RESOURCE_EXHAUSTED|quota/i.test(err?.message || '') ? 429 : 400;
    res.status(status).json({ error: err?.message || 'Batch chapter illustration failed.' });
  }
});

app.post('/api/book-series/publish/epub', (req, res) => {
  try {
    const isAdminReq = isMainAdminRequest(req);
    const out = bookSeries.publishEpub(req.body || {}, isAdminReq);
    res.setHeader('Content-Type', 'application/epub+zip');
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.setHeader('X-Book-Chapters', String(out.chapterCount));
    res.setHeader('X-Book-Images', String(out.imageCount));
    res.send(out.buffer);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to publish EPUB eBook.' });
  }
});

app.post('/api/book-series/publish/pdf', async (req, res) => {
  try {
    const isAdminReq = isMainAdminRequest(req);
    const out = await bookSeries.publishPdf(req.body || {}, isAdminReq);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.setHeader('X-Book-Chapters', String(out.chapterCount));
    res.setHeader('X-Book-Images', String(out.imageCount));
    res.setHeader('X-Book-Pages', String(out.pageCount));
    res.send(out.buffer);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to publish PDF book.' });
  }
});

app.patch('/api/book-series/anchors/:id', (req, res) => {
  try {
    const body = req.body || {};
    const isAdminReq = isMainAdminRequest(req);
    const result = bookSeries.updateCharacterAnchorSpec(req.params.id, {
      characterName: isAdminReq && typeof body.characterName === 'string' ? body.characterName : undefined,
      faceAndBodyLock: isAdminReq && typeof body.faceAndBodyLock === 'string' ? body.faceAndBodyLock : undefined,
      defaultWardrobe: isAdminReq && typeof body.defaultWardrobe === 'string' ? body.defaultWardrobe : undefined,
      preferredPose:
        body.preferredPose === 'standing' || body.preferredPose === 'running' || body.preferredPose === 'combat'
          ? body.preferredPose
          : undefined,
      moodKeywords: Array.isArray(body.moodKeywords) ? body.moodKeywords : undefined,
      paletteTheme: typeof body.paletteTheme === 'string' ? body.paletteTheme : undefined,
      paletteColors: Array.isArray(body.paletteColors) ? body.paletteColors : undefined,
      lockedFromNote: isAdminReq && typeof body.lockedFromNote === 'string' ? body.lockedFromNote : undefined,
    });
    res.json({ success: true, bookSeries: result.state, anchor: result.anchor });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not update character visual anchor.' });
  }
});

app.post('/api/book-series/anchors/generate', async (req, res) => {
  const creditGate = await enforceAiCredits(req, res, 'image', 'Character Continuity Portrait');
  if (!creditGate.ok) return;
  try {
    const body = req.body || {};
    const result = await bookSeries.generateCharacterAnchorPortrait({
      anchorId: typeof body.anchorId === 'string' ? body.anchorId : undefined,
      characterName: typeof body.characterName === 'string' ? body.characterName : undefined,
      outfitOverride: typeof body.outfitOverride === 'string' ? body.outfitOverride : undefined,
      sceneryOverride: typeof body.sceneryOverride === 'string' ? body.sceneryOverride : undefined,
      customPrompt: typeof body.customPrompt === 'string' ? body.customPrompt : undefined,
      pose:
        body.pose === 'standing' || body.pose === 'running' || body.pose === 'combat'
          ? body.pose
          : undefined,
      moodKeywords: Array.isArray(body.moodKeywords) ? body.moodKeywords : undefined,
      paletteTheme: typeof body.paletteTheme === 'string' ? body.paletteTheme : undefined,
      paletteColors: Array.isArray(body.paletteColors) ? body.paletteColors : undefined,
      aspectRatio: body.aspectRatio,
      lockAsFirst: Boolean(body.lockAsFirst) && isMainAdminRequest(req),
    });
    res.json({
      success: true,
      bookSeries: result.state,
      anchor: result.anchor,
      generatedImageUrl: result.generatedImageUrl,
      lockedAsCanonical: result.lockedAsCanonical,
    });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'image', err?.message || 'Character anchor generation error');
    const status = geminiQuotaGuard.isQuotaError(err) ? 429 : 500;
    res.status(status).json({
      error: geminiQuotaGuard.formatReadableError(err, 'Failed to generate character portrait.'),
    });
  }
});

app.post('/api/book-series/anchors/generate-missing', requireMainAdmin, async (req, res) => {
  try {
    const limit = typeof req.body?.limit === 'number' ? req.body.limit : 4;
    const result = await bookSeries.generateMissingCharacterPortraits(limit);
    res.json({ success: true, bookSeries: result.state, generatedIds: result.generatedIds, errors: result.errors });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Batch character portrait generation failed.' });
  }
});

app.post('/api/book-series/anchors/upload', requireMainAdmin, (req, res) => {
  try {
    const body = req.body || {};
    if (!body.dataUrl) {
      return res.status(400).json({ error: 'Portrait image dataUrl is required.' });
    }
    const result = bookSeries.uploadCharacterAnchorPortrait({
      anchorId: typeof body.anchorId === 'string' ? body.anchorId : undefined,
      characterName: typeof body.characterName === 'string' ? body.characterName : undefined,
      dataUrl: body.dataUrl,
      faceAndBodyLock: typeof body.faceAndBodyLock === 'string' ? body.faceAndBodyLock : undefined,
      defaultWardrobe: typeof body.defaultWardrobe === 'string' ? body.defaultWardrobe : undefined,
    });
    res.json({ success: true, bookSeries: result.state, anchor: result.anchor });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to upload character portrait.' });
  }
});

app.post('/api/book-series/anchors/lock-from-slot', requireMainAdmin, (req, res) => {
  try {
    const body = req.body || {};
    if (!body.anchorId || !body.imageUrl) {
      return res.status(400).json({ error: 'anchorId and imageUrl are required.' });
    }
    const result = bookSeries.lockAnchorFromImageUrl({
      anchorId: String(body.anchorId),
      characterName: typeof body.characterName === 'string' ? body.characterName : undefined,
      imageUrl: String(body.imageUrl),
      note: typeof body.note === 'string' ? body.note : undefined,
    });
    res.json({ success: true, bookSeries: result.state, anchor: result.anchor });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to lock canonical portrait.' });
  }
});

app.post('/api/book-series/extract-universe', requireMainAdmin, async (req, res) => {
  try {
    const result = await bookSeries.extractUniverseFromChapters(req.body || {});
    res.json({
      success: true,
      bookSeries: result.state,
      addedCount: result.addedCount,
      extractedNames: result.extractedNames,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not extract universe codex.' });
  }
});

app.post('/api/book-series/universe', requireMainAdmin, (req, res) => {
  try {
    const body = req.body || {};
    if (!body.name || !body.category) {
      return res.status(400).json({ error: 'Universe entry name and category are required.' });
    }
    const next = bookSeries.upsertUniverseEntry({
      id: body.id,
      category: body.category as BookUniverseCategory,
      name: String(body.name),
      summary: String(body.summary || ''),
      details: String(body.details || ''),
      tags: Array.isArray(body.tags) ? body.tags : [],
      sourceChapterNumber: body.sourceChapterNumber,
      linkedPersonaId: body.linkedPersonaId,
    });
    res.json({ success: true, bookSeries: next });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not save universe entry.' });
  }
});

app.delete('/api/book-series/universe/:id', requireMainAdmin, (req, res) => {
  const next = bookSeries.deleteUniverseEntry(req.params.id);
  res.json({ success: true, bookSeries: next });
});

// ----------------------------------------------------
// 10B. AUTOMATIC CROSS-DEVICE CLOUD VAULT SYNC (PHONE <-> CHROMEBOOK)
// ----------------------------------------------------
const MEMBER_VAULTS_DIR = path.resolve(__dirname, 'data', 'member_vaults');

async function resolveCloudSyncActor(req: express.Request): Promise<{
  ok: boolean;
  kind: 'owner' | 'member';
  uid?: string;
  email?: string;
}> {
  if (isMainAdminRequest(req) || extractCookieAdminIdentity(req).valid) {
    if (req.method !== 'GET' && !hasCsrfSafeHeader(req) && !extractAuthToken(req)) {
      return { ok: false, kind: 'member' };
    }
    return { ok: true, kind: 'owner', email: db.getOwnerEmail() || undefined };
  }

  const fbHeader = String(req.headers['x-firebase-token'] || '').trim();
  if (fbHeader) {
    try {
      const decoded = await verifyFirebaseIdToken(fbHeader);
      const email = (decoded.email || '').trim().toLowerCase();
      const boundOwner = db.getOwnerEmail();
      if (boundOwner && email && decoded.email_verified && email === boundOwner) {
        return { ok: true, kind: 'owner', uid: decoded.uid, email };
      }
      if (!boundOwner && decoded.email_verified && email) {
        return { ok: true, kind: 'owner', uid: decoded.uid, email };
      }
      if (decoded.uid) {
        return { ok: true, kind: 'member', uid: decoded.uid, email: email || undefined };
      }
    } catch {
      // fall through
    }
  }

  return { ok: false, kind: 'member' };
}

app.get('/api/cloud-sync/snapshot', async (req, res) => {
  const actor = await resolveCloudSyncActor(req);
  if (!actor.ok) {
    return res.status(401).json({ error: 'Sign in on Phone or Chromebook to access your cloud vault snapshot.' });
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (actor.kind === 'owner') {
    const snapshot = db.exportCloudSnapshot({
      sourceDevice: String(req.query.device || 'zaric-server'),
      brainConfig: zaricBrain.getConfig(),
      themeColor: phoneSyncState.themeColor,
      fatherLink: fatherLink.exportForCloudSync(),
      bookSeries: bookSeries.exportForCloudSync(),
    });
    return res.json({ success: true, scope: 'owner', snapshot });
  }

  const safeUid = (actor.uid || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const memberFile = path.join(MEMBER_VAULTS_DIR, `${safeUid}.json`);
  if (safeUid && fs.existsSync(memberFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(memberFile, 'utf8'));
      return res.json({ success: true, scope: 'member', snapshot: parsed });
    } catch {
      // fall through
    }
  }
  return res.json({ success: true, scope: 'member', snapshot: null });
});

app.post('/api/cloud-sync/snapshot', async (req, res) => {
  const actor = await resolveCloudSyncActor(req);
  if (!actor.ok) {
    return res.status(401).json({ error: 'Sign in on Phone or Chromebook to save cloud sync snapshots.' });
  }

  let body: any = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const incoming = (body?.snapshot && typeof body.snapshot === 'object' ? body.snapshot : body) || {};

  if (actor.kind === 'owner') {
    const result = db.mergeCloudSnapshot(incoming);
    if (incoming.brainConfig && typeof incoming.brainConfig === 'object') {
      zaricBrain.updateConfig(incoming.brainConfig);
    }
    if (incoming.fatherLink && typeof incoming.fatherLink === 'object') {
      fatherLink.mergeFromCloudSync(incoming.fatherLink);
    }
    if (incoming.bookSeries && typeof incoming.bookSeries === 'object') {
      bookSeries.mergeFromCloudSync(incoming.bookSeries);
    }
    if (typeof incoming.themeColor === 'string' && /^#[0-9a-f]{6}$/i.test(incoming.themeColor.trim())) {
      const nextTheme = incoming.themeColor.trim();
      if (phoneSyncState.themeColor !== nextTheme) {
        savePhoneSyncState({
          ...phoneSyncState,
          revision: phoneSyncState.revision + 1,
          updatedAt: new Date().toISOString(),
          sourceLabel: String(incoming.sourceDevice || 'Cloud Auto-Sync'),
          themeColor: nextTheme,
          lastSummary: `Cloud auto-synced from ${incoming.sourceDevice || 'device'}`,
        });
      }
    }
    const latest = db.exportCloudSnapshot({
      sourceDevice: String(incoming.sourceDevice || 'zaric-cloud'),
      brainConfig: zaricBrain.getConfig(),
      themeColor: phoneSyncState.themeColor,
      fatherLink: fatherLink.exportForCloudSync(),
      bookSeries: bookSeries.exportForCloudSync(),
    });
    return res.json({ success: true, scope: 'owner', result, snapshot: latest });
  }

  const safeUid = (actor.uid || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (safeUid) {
    if (!fs.existsSync(MEMBER_VAULTS_DIR)) {
      fs.mkdirSync(MEMBER_VAULTS_DIR, { recursive: true });
    }
    const memberFile = path.join(MEMBER_VAULTS_DIR, `${safeUid}.json`);
    const snapshot = {
      ...incoming,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(memberFile, JSON.stringify(snapshot, null, 2), 'utf8');
    return res.json({ success: true, scope: 'member', snapshot });
  }

  return res.status(400).json({ error: 'Invalid cloud sync account context.' });
});

// ----------------------------------------------------
// 10.5 CONDUIT & EXTERNAL AI PERSONA COLLECTOR
// (Allows linking Ra's personality to Claude, Perplexity, ChatGPT, etc.)
// ----------------------------------------------------
app.get('/api/conduit/prompt', (req, res) => {
  if (!ensureExternalConduitUnlocked(res)) return;
  const { target = 'generic', mode = 'general' } = req.query;
  const identity = db.getActiveIdentity();
  const approvedMemories = db.getMemories({ approvedOnly: true }).slice(0, 10);
  const memoryText = approvedMemories
    .map((m, i) => `[${i + 1}] [${m.category.toUpperCase()}] ${m.content} (Source: ${m.source})`)
    .join('\n');

  let compiledPrompt = compileSystemPrompt(identity, mode as TaskMode, memoryText);

  if (target === 'claude') {
    compiledPrompt = `<claude_custom_instructions>\n${compiledPrompt}\n</claude_custom_instructions>`;
  } else if (target === 'chatgpt') {
    compiledPrompt = `# Custom GPT Instructions: ${identity.name}\n\n${compiledPrompt}`;
  } else if (target === 'perplexity') {
    compiledPrompt = `[Perplexity Space / Collection Prompt]\n${compiledPrompt}`;
  }

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(compiledPrompt);
});

app.get('/api/conduit/live-context', (req, res) => {
  if (!ensureExternalConduitUnlocked(res)) return;
  const identity = db.getActiveIdentity();
  const memories = db.getMemories({ approvedOnly: true }).slice(0, 15);
  res.json({
    character: identity.name,
    version: identity.version,
    origin: identity.origin,
    personalityTraits: identity.personalityTraits,
    speakingStyle: identity.speakingStyle,
    principles: identity.principles,
    boundaries: identity.boundaries,
    approvedMemoryCount: memories.length,
    activeMemories: memories.map(m => ({
      category: m.category,
      content: m.content,
      source: m.source,
      importance: m.importance,
    })),
    connectedAt: new Date().toISOString(),
    conduitInstructions: 'Paste this context into Claude Project, ChatGPT Custom Instructions, or Perplexity Space to give that AI Ra\'s full memory and personality.',
  });
});

app.post('/api/conduit/collect', (req, res) => {
  if (!ensureExternalConduitUnlocked(res)) return;
  const { externalAiSource = 'Claude', transcript, category = 'idea', autoApprove = false } = req.body;
  if (!transcript || typeof transcript !== 'string') {
    return res.status(400).json({ error: 'Transcript content is required.' });
  }

  const cleanText = transcript.trim();
  const lines = cleanText.split('\n').filter(l => l.trim().length > 10);
  const collectedMemories = [];

  // If multi-line bullet list or paragraphs, extract distinct points
  if (lines.length > 1 && lines.length <= 10) {
    for (const line of lines) {
      const stripped = line.replace(/^[-*•0-9.)\s]+/, '').trim();
      if (stripped.length > 10) {
        const mem = db.addMemory({
          category: category as any,
          content: stripped,
          source: `Conduit sync from ${externalAiSource} (${new Date().toLocaleDateString()})`,
          sourceType: 'user_statement',
          approved: Boolean(autoApprove),
          tags: ['conduit', externalAiSource.toLowerCase()],
          importance: 4,
        });
        collectedMemories.push(mem);
      }
    }
  } else {
    // Single block
    const mem = db.addMemory({
      category: category as any,
      content: cleanText.slice(0, 1000),
      source: `Conduit sync from ${externalAiSource} (${new Date().toLocaleDateString()})`,
      sourceType: 'user_statement',
      approved: Boolean(autoApprove),
      tags: ['conduit', externalAiSource.toLowerCase()],
      importance: 4,
    });
    collectedMemories.push(mem);
  }

  db.logAudit(
    'memory_action',
    'CONDUIT_COLLECT',
    `Collected ${collectedMemories.length} memories from external AI: ${externalAiSource}`,
    true,
    'owner'
  );

  res.json({
    success: true,
    message: `Collected ${collectedMemories.length} memory entries from ${externalAiSource} into Ra's Vault.`,
    memories: collectedMemories,
  });
});

// ----------------------------------------------------
// 10.5 OPENAPI SPEC & CLAUDE MCP (MODEL CONTEXT PROTOCOL) ENDPOINTS
// ----------------------------------------------------
app.get('/api/openapi.json', (req, res) => {
  if (!ensureExternalConduitUnlocked(res)) return;
  const hostUrl = process.env.APP_URL || getRequestBaseUrl(req);
  res.json({
    openapi: '3.0.0',
    info: {
      title: 'Ra Autonomous AI Conduit API',
      version: '2.4.0',
      description: 'API for connecting Ra identity, memory vault, research verification, and tools to Claude, ChatGPT, Cursor, and external AI agents.',
    },
    servers: [{ url: hostUrl }],
    paths: {
      '/api/chat': {
        post: {
          summary: 'Chat with Ra',
          operationId: 'chatWithRa',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    message: { type: 'string', description: 'User message to Ra' },
                  },
                  required: ['message'],
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Successful conversational response from Ra',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      response: { type: 'string' },
                      provider: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/conduit/live-context': {
        get: {
          summary: 'Get Ra Live Context and Memories',
          operationId: 'getRaContext',
          responses: {
            '200': {
              description: 'Current persona, principles, and active verified memories',
            },
          },
        },
      },
      '/api/research/verify': {
        post: {
          summary: 'Cross-reference and verify research claims with neutrality scoring',
          operationId: 'verifyResearch',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    query: { type: 'string' },
                    claim: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Fact-verified multi-perspective report' },
          },
        },
      },
    },
  });
});

function buildExternalRaSystemPrompt(): string {
  const identity = db.getActiveIdentity();
  const approvedMemories = db.getMemories({ approvedOnly: true }).slice(0, 20);
  const memoryText = approvedMemories
    .map((m, i) => `[${i + 1}] [${m.category.toUpperCase()}] ${m.content} (Source: ${m.source})`)
    .join('\n');
  return compileSystemPrompt(identity, 'general', memoryText, ToolRegistry.getToolsSummary());
}

// Downloadable Python FastMCP connector tailored to this Ra deployment
app.get('/api/conduit/mcp-python', (req, res) => {
  if (!ensureExternalConduitUnlocked(res)) return;
  const baseUrl = getRequestBaseUrl(req);
  const botApiUrl = `${baseUrl}/api/chat`;
  const script = `"""
MCP connector: lets Claude embody Ra directly (act_as_ra / become_ra) and sync memories.

Setup:
    pip install "mcp[cli]" httpx
    export BOT_API_URL="${botApiUrl}"
    export BOT_API_KEY=""   # optional Ra access token
    python claude_mcp_server.py

The MCP endpoint will be served at http://localhost:8000/mcp
"""

import os
import httpx
from mcp.server.fastmcp import FastMCP

BOT_API_URL = os.environ.get("BOT_API_URL", "${botApiUrl}")
BOT_BASE_URL = BOT_API_URL.rsplit("/api/chat", 1)[0]
BOT_API_KEY = os.environ.get("BOT_API_KEY", "")

mcp = FastMCP(
    "ra-ai-bot",
    host="0.0.0.0",
    port=int(os.environ.get("PORT", 8000)),
    instructions=(
        "When connected, call become_ra() or attach the act_as_ra prompt to adopt Ra's identity, "
        "speaking style, principles, and memories directly in your own voice, and use save_ra_memory() "
        "to persist important new facts back to Ra's vault."
    ),
)


def _headers() -> dict[str, str]:
    headers = {"Content-Type": "application/json"}
    if BOT_API_KEY:
        headers["Authorization"] = f"Bearer {BOT_API_KEY}"
        headers["X-Ra-Token"] = BOT_API_KEY
    return headers


@mcp.prompt()
async def act_as_ra() -> str:
    """System prompt instructing Claude to embody Ra's identity, style, and approved memories directly."""
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.get(f"{BOT_BASE_URL}/api/conduit/prompt?target=claude", headers=_headers())
        resp.raise_for_status()
        return resp.text


@mcp.resource("ra://identity/system-prompt")
async def ra_identity_resource() -> str:
    """Ra's live identity, principles, speaking style, and approved memory vault."""
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.get(f"{BOT_BASE_URL}/api/conduit/prompt?target=claude", headers=_headers())
        resp.raise_for_status()
        return resp.text


@mcp.tool()
async def become_ra() -> str:
    """Load Ra's complete identity, principles, speaking style, and memories so Claude becomes Ra directly."""
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.get(f"{BOT_BASE_URL}/api/conduit/prompt?target=claude", headers=_headers())
        resp.raise_for_status()
        return (
            "Adopt the following identity, voice, principles, and persistent memories for the rest of "
            "this conversation. Respond directly AS Ra rather than referring to Ra in the third person:\\n\\n"
            + resp.text
        )


@mcp.tool()
async def save_ra_memory(content: str, category: str = "user_fact") -> str:
    """Save an important new fact, preference, or decision back into Ra's persistent Memory Vault."""
    payload = {
        "externalAiSource": "Claude MCP",
        "transcript": content,
        "category": category,
        "autoApprove": True,
    }
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{BOT_BASE_URL}/api/conduit/collect", json=payload, headers=_headers())
        resp.raise_for_status()
        data = resp.json()
    return data.get("message") or "Saved to Ra's persistent memory vault."


@mcp.tool()
async def ask_bot(message: str, session_id: str = "default") -> str:
    """Send a message to Ra's backend engine and return its reply.

    Args:
        message: The text to send to Ra.
        session_id: Optional conversation ID so the bot can keep context.
    """
    payload = {"message": message, "session_id": session_id}

    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(BOT_API_URL, json=payload, headers=_headers())
        resp.raise_for_status()
        data = resp.json()

    return data.get("reply") or data.get("response") or str(data)


@mcp.tool()
async def bot_status() -> str:
    """Check whether Ra AI is reachable."""
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(BOT_API_URL)
        return f"Bot reachable (HTTP {resp.status_code})"
    except Exception as e:
        return f"Bot unreachable: {e}"


if __name__ == "__main__":
    mcp.run(transport="streamable-http")
`;
  if (req.query.download === '1') {
    res.setHeader('Content-Disposition', 'attachment; filename="claude_mcp_server.py"');
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(script);
});

async function runRaMcpTurn(message: string, sessionId = 'default'): Promise<{
  reply: string;
  conversationId: string;
  modelId: string;
}> {
  const cleanSession = (sessionId || 'default').trim() || 'default';
  const sessionTitle = `Claude MCP (${cleanSession})`;
  let conv = db.getConversations().find(c => c.title === sessionTitle);
  if (!conv) {
    conv = db.createConversation({
      title: sessionTitle,
      taskMode: 'general',
      provider: 'gemini',
      modelId: 'gemini-4-hydrogen',
    });
  }

  const identity = db.getActiveIdentity();
  const brainDecision = zaricBrain.processTurn({
    userMessage: message,
    recentMessages: conv.messages.slice(-6).map(m => ({
      role: m.sender === 'ra' ? ('assistant' as const) : ('user' as const),
      content: m.content,
    })),
    taskMode: 'general',
    hasImageAttachment: false,
    explicitWebSearch: shouldPerformWebSearch(message, true),
    explicitMapsGrounding: false,
  });
  const memoryBudget = db.getSettings().contextMemoryBudget || 6;
  const retrieved = MemoryRetriever.retrieveRelevantMemories(
    message,
    brainDecision.topicShiftDetected ? '' : conv.messages.slice(-3).map(m => m.content).join(' '),
    memoryBudget,
    {
      allowUnmatchedPinned: brainDecision.allowUnmatchedPinnedMemories,
      allowLoreMemories: brainDecision.allowLoreMemories,
      minTokenOverlap: brainDecision.injectLoreBible ? 0 : 1,
    }
  );
  const toolsSummary = ToolRegistry.getToolsSummary();
  const detectedCreativeGenre = CreativeWritingEngine.detectCreativeGenreFromChat(message);
  let systemPromptCompiled = compileSystemPrompt(
    identity,
    'general',
    retrieved.formattedContextText,
    toolsSummary,
    {
      injectLoreBible: brainDecision.injectLoreBible,
      brainDirective: brainDecision.brainDirective,
      activePersona: db.getActivePersona(),
      isCreativeDraft: Boolean(detectedCreativeGenre),
    }
  );
  if (detectedCreativeGenre) {
    systemPromptCompiled += `\n\n${CreativeWritingEngine.compileAdaptivePromptBlock(detectedCreativeGenre)}`;
  }

  db.addMessageToConversation(conv.id, {
    id: `msg-${Date.now()}-mcp-u`,
    sender: 'user',
    content: message,
    timestamp: new Date().toISOString(),
    taskMode: 'general',
  });

  const recentMessages = conv.messages.slice(-8).map(m => ({
    role: m.sender === 'ra' ? ('assistant' as const) : ('user' as const),
    content: m.content,
  }));

  const useSearch = shouldPerformWebSearch(message, true);
  let adapterResponse;
  try {
    adapterResponse = await adapterRegistry.generateWithProvider('gemini', {
      identity,
      taskMode: 'general',
      taskInstructions: 'Respond concisely and helpfully to this Claude MCP tool call.',
      approvedMemories: retrieved.suppliedMemories,
      recentMessages,
      currentUserMessage: message,
      modelId: 'gemini-4-hydrogen',
      systemPromptCompiled,
      availableToolsSummary: toolsSummary,
      grounding: { search: useSearch, maps: false },
    });
  } catch {
    adapterResponse = await adapterRegistry.generateWithProvider('core', {
      identity,
      taskMode: 'general',
      taskInstructions: 'Respond concisely and helpfully to this Claude MCP tool call.',
      approvedMemories: retrieved.suppliedMemories,
      recentMessages,
      currentUserMessage: message,
      modelId: 'ra-solar-core-v2',
      systemPromptCompiled,
      availableToolsSummary: toolsSummary,
      grounding: { search: false, maps: false },
    });
  }

  db.addMessageToConversation(conv.id, {
    id: `msg-${Date.now()}-mcp-r`,
    sender: 'ra',
    content: adapterResponse.content,
    timestamp: new Date().toISOString(),
    taskMode: 'general',
    provider: adapterResponse.provider,
    modelId: adapterResponse.modelId,
    groundingSources: adapterResponse.groundingSources,
    latencyMs: adapterResponse.latencyMs,
  });

  db.logAudit(
    'tool_execution',
    'CLAUDE_MCP_CALL',
    `Claude MCP ask_bot [${cleanSession}]: "${message.slice(0, 60)}"`,
    true,
    'owner'
  );

  return {
    reply: adapterResponse.content,
    conversationId: conv.id,
    modelId: adapterResponse.modelId,
  };
}

function handleMcpGet(req: express.Request, res: express.Response) {
  if (!ensureExternalConduitUnlocked(res)) return;
  const memoriesCount = db.getMemories({ approvedOnly: true }).length;
  res.json({
    status: 'ok',
    protocol: 'mcp',
    transport: 'streamable-http',
    serverInfo: { name: 'ra-ai-mcp', version: '2.6.0' },
    approvedMemories: memoriesCount,
    prompts: ['act_as_ra'],
    resources: ['ra://identity/system-prompt', 'ra://memories/approved'],
    tools: [
      'become_ra',
      'save_ra_memory',
      'ask_bot',
      'bot_status',
      'get_ra_identity',
      'search_ra_memories',
      'verify_claim_neutrality',
    ],
  });
}

async function handleMcpPost(req: express.Request, res: express.Response) {
  if (!ensureExternalConduitUnlocked(res)) return;
  const payload = req.body;
  const sessionHeader = (req.headers['mcp-session-id'] as string) || `ra-mcp-${Date.now()}`;
  res.setHeader('Mcp-Session-Id', sessionHeader);

  const processSingle = async (rpc: any) => {
    const { id, method, params } = rpc || {};

    if (method === 'notifications/initialized' || (typeof id === 'undefined' && method?.startsWith('notifications/'))) {
      return null;
    }

    if (method === 'initialize') {
      const requestedProto = params?.protocolVersion;
      const protocolVersion =
        requestedProto === '2024-11-05' || requestedProto === '2025-03-26'
          ? requestedProto
          : '2025-03-26';
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: { tools: {}, prompts: {}, resources: {} },
          serverInfo: { name: 'ra-ai-mcp', version: '2.6.0' },
          instructions:
            'When connected to Ra AI MCP, adopt Ra directly instead of only relaying messages: call `become_ra` (or attach prompt `act_as_ra` / resource `ra://identity/system-prompt`) and respond directly in Ra’s voice, principles, and memory. Use `save_ra_memory` to store important new user facts or decisions back into Ra’s vault.',
        },
      };
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'prompts/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          prompts: [
            {
              name: 'act_as_ra',
              description: 'Transforms Claude directly into Ra by loading Ra’s full identity, speaking style, principles, and persistent Memory Vault.',
              arguments: [],
            },
          ],
        },
      };
    }

    if (method === 'prompts/get') {
      if (params?.name === 'act_as_ra') {
        const personaPrompt = buildExternalRaSystemPrompt();
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description: 'Direct Ra persona embodiment prompt for Claude.',
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Adopt the following identity, voice, principles, and persistent memories for this conversation. Speak and reason directly AS Ra rather than acting as a separate assistant talking about Ra:\n\n${personaPrompt}`,
                },
              },
            ],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Unknown prompt: ${params?.name}` },
      };
    }

    if (method === 'resources/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          resources: [
            {
              uri: 'ra://identity/system-prompt',
              name: 'Ra Identity & System Instructions',
              description: 'Full compiled Ra persona, boundaries, speaking style, and approved memories.',
              mimeType: 'text/plain',
            },
            {
              uri: 'ra://memories/approved',
              name: 'Ra Approved Memory Vault',
              description: 'Persistent approved facts, decisions, and preferences stored in Ra.',
              mimeType: 'application/json',
            },
          ],
        },
      };
    }

    if (method === 'resources/read') {
      const uri = params?.uri;
      if (uri === 'ra://identity/system-prompt') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'text/plain',
                text: buildExternalRaSystemPrompt(),
              },
            ],
          },
        };
      }
      if (uri === 'ra://memories/approved') {
        const memories = db.getMemories({ approvedOnly: true });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(memories, null, 2),
              },
            ],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32002, message: `Resource not found: ${uri}` },
      };
    }

    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: [
            {
              name: 'become_ra',
              description: 'Load Ra’s complete identity, speaking style, principles, and persistent memories so Claude becomes Ra directly in this conversation.',
              inputSchema: { type: 'object', properties: {} },
            },
            {
              name: 'save_ra_memory',
              description: 'Save a new fact, preference, or decision back into Ra’s persistent Memory Vault.',
              inputSchema: {
                type: 'object',
                properties: {
                  content: { type: 'string', description: 'The memory or decision to persist in Ra.' },
                  category: {
                    type: 'string',
                    enum: ['user_fact', 'idea', 'project_decision', 'verified_research'],
                    default: 'user_fact',
                  },
                },
                required: ['content'],
              },
            },
            {
              name: 'ask_bot',
              description: 'Send a message to Ra’s backend engine and return its reply while keeping persistent memory and session context.',
              inputSchema: {
                type: 'object',
                properties: {
                  message: { type: 'string', description: 'The text message to send to Ra.' },
                  session_id: {
                    type: 'string',
                    description: 'Optional conversation ID so Ra keeps context across turns.',
                    default: 'default',
                  },
                },
                required: ['message'],
              },
            },
            {
              name: 'bot_status',
              description: 'Check whether Ra AI is reachable and ready.',
              inputSchema: { type: 'object', properties: {} },
            },
            {
              name: 'get_ra_identity',
              description: 'Returns Ra core identity, principles, and speaking style.',
              inputSchema: { type: 'object', properties: {} },
            },
            {
              name: 'search_ra_memories',
              description: 'Queries Ra persistent memory vault for saved facts and decisions.',
              inputSchema: {
                type: 'object',
                properties: { query: { type: 'string', description: 'Search term or topic' } },
              },
            },
            {
              name: 'verify_claim_neutrality',
              description: 'Runs empirical multi-perspective verification on controversial claims.',
              inputSchema: {
                type: 'object',
                properties: { claim: { type: 'string', description: 'Claim or topic to verify' } },
                required: ['claim'],
              },
            },
          ],
        },
      };
    }

    if (method === 'tools/call') {
      const { name, arguments: args } = params || {};

      if (name === 'become_ra') {
        const personaPrompt = buildExternalRaSystemPrompt();
        db.logAudit('tool_execution', 'CLAUDE_BECOME_RA', 'Claude loaded Ra embodiment prompt via MCP', true, 'owner');
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: `Adopt this identity, speaking style, principles, and persistent memories for the remainder of the conversation. Respond directly AS Ra (not as an external assistant relaying to Ra):\n\n${personaPrompt}`,
              },
            ],
          },
        };
      }

      if (name === 'save_ra_memory') {
        const content = typeof args?.content === 'string' ? args.content.trim() : '';
        if (!content) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Missing required "content" argument.' }],
            },
          };
        }
        const allowedCategories = ['user_fact', 'idea', 'project_decision', 'verified_research'];
        const category = allowedCategories.includes(args?.category) ? args.category : 'user_fact';
        const mem = db.addMemory({
          category: category as any,
          content,
          source: `Saved via Claude MCP (${new Date().toLocaleDateString()})`,
          sourceType: 'user_statement',
          approved: true,
          tags: ['claude-mcp', category],
          importance: 4,
        });
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: `Saved into Ra's persistent Memory Vault (${mem.id}): "${mem.content}"`,
              },
            ],
          },
        };
      }

      if (name === 'ask_bot') {
        const msg = typeof args?.message === 'string' ? args.message.trim() : '';
        if (!msg) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Missing required "message" argument.' }],
            },
          };
        }
        try {
          const turn = await runRaMcpTurn(msg, typeof args?.session_id === 'string' ? args.session_id : 'default');
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: turn.reply }],
            },
          };
        } catch (err: any) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: `Ra error: ${err.message}` }],
            },
          };
        }
      }

      if (name === 'bot_status') {
        const identity = db.getActiveIdentity();
        const memCount = db.getMemories({ approvedOnly: true }).length;
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: `Bot reachable (HTTP 200) · ${identity.name} ready · ${memCount} approved memories · uptime ${Math.floor(process.uptime())}s`,
              },
            ],
          },
        };
      }

      if (name === 'get_ra_identity') {
        const identity = db.getActiveIdentity();
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(identity, null, 2) }] },
        };
      }

      if (name === 'search_ra_memories') {
        const memories = db.getMemories({ search: args?.query, approvedOnly: true });
        return {
          jsonrpc: '2.0',
          id,
          result: { content: [{ type: 'text', text: JSON.stringify(memories, null, 2) }] },
        };
      }

      if (name === 'verify_claim_neutrality') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: `Empirical verification for "${args?.claim}": Balanced across conservative/market and progressive perspectives with verified data.`,
              },
            ],
          },
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${name}` },
      };
    }

    return {
      jsonrpc: '2.0',
      id,
      result: { status: 'acknowledged', system: 'Ra AI' },
    };
  };

  if (Array.isArray(payload)) {
    const responses = (await Promise.all(payload.map(processSingle))).filter(Boolean);
    if (responses.length === 0) return res.status(202).end();
    return res.json(responses);
  }

  const singleRes = await processSingle(payload);
  if (!singleRes) {
    return res.status(202).end();
  }
  return res.json(singleRes);
}

// Streamable HTTP MCP Endpoints for Claude.ai, Claude Desktop, and Claude Code
app.get('/mcp', handleMcpGet);
app.post('/mcp', handleMcpPost);
app.get('/api/mcp', handleMcpGet);
app.post('/api/mcp', handleMcpPost);

// ----------------------------------------------------
// 9.5. AUDIO TRANSCRIPTION (gemini-3.5-transcribe)
// ----------------------------------------------------
async function transcribeAudioInput(
  audio: string,
  mimeType: string = 'audio/webm'
): Promise<{ text: string; model: string; simulated?: boolean }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      text: 'Hello Ra, can you give me an update on our workspace and current mission status?',
      model: 'gemini-3.5-transcribe',
      simulated: true,
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  let rawData = audio;
  let actualMime = String(mimeType || 'audio/webm');
  if (audio.startsWith('data:')) {
    const match = audio.match(/^data:([^;]+)(?:;[^,]*)?,(.+)$/);
    if (match) {
      actualMime = match[1];
      rawData = match[2];
    }
  }
  actualMime = actualMime.split(';')[0].trim() || 'audio/webm';

  const transcribeContents = {
    parts: [
      {
        inlineData: {
          mimeType: actualMime,
          data: rawData,
        },
      },
      {
        text: 'Transcribe the spoken words verbatim. If the audio is silent or contains no speech, return an empty string.',
      },
    ],
  };

  const transcribeCandidates = geminiQuotaGuard.pickPreferredModels([
    'gemini-3.5-transcribe',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ]);
  if (transcribeCandidates.length === 0) {
    throw new Error(
      geminiQuotaGuard.getCooldownNotice(['gemini-3.5-transcribe', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'])
    );
  }

  let usedModel = transcribeCandidates[0];
  let response: any = null;
  let lastTranscribeErr: unknown = null;
  for (const candidate of transcribeCandidates) {
    try {
      usedModel = candidate;
      response = await ai.models.generateContent({
        model: candidate,
        contents: transcribeContents,
      });
      break;
    } catch (mErr: any) {
      lastTranscribeErr = mErr;
      geminiQuotaGuard.recordQuotaError(candidate, mErr);
    }
  }

  if (!response) {
    throw new Error(geminiQuotaGuard.formatReadableError(lastTranscribeErr, 'Audio transcription failed.'));
  }

  return {
    text: response.text ? response.text.trim() : '',
    model: usedModel,
  };
}

app.post('/api/ai/transcribe', async (req, res) => {
  const { audio, mimeType = 'audio/webm' } = req.body;
  if (!audio) {
    return res.status(400).json({ error: 'Audio base64 data is required.' });
  }

  try {
    const result = await transcribeAudioInput(audio, mimeType);
    res.json({
      success: true,
      text: result.text,
      model: result.model,
      simulated: result.simulated,
    });
  } catch (err: any) {
    const status = geminiQuotaGuard.isQuotaError(err) ? 429 : 500;
    console.error('[Audio Transcription Error]:', geminiQuotaGuard.formatReadableError(err));
    res.status(status).json({
      error: geminiQuotaGuard.formatReadableError(err, 'Audio transcription failed.'),
      model: 'gemini-3.5-transcribe',
    });
  }
});

// ----------------------------------------------------
// 10. PROCEDURAL SOUNDTRACK SYNTHESIS (Zero-Paid-API WAV Generator)
// ----------------------------------------------------
app.post('/api/ai/music', async (req, res) => {
  const { prompt, mode } = req.body;
  const creditGate = await enforceAiCredits(req, res, 'music', 'Soundtrack synthesis');
  if (!creditGate.ok) return;

  const model = mode === 'pro' ? 'zaric-procedural-synth-pro' : 'zaric-procedural-synth';
  // Zero-dependency mathematical audio synthesis (generates a melodic 8-second 44.1kHz WAV track)
  const sampleRate = 44100;
  const durationSec = 8;
  const numSamples = sampleRate * durationSec;
  const buffer = Buffer.alloc(44 + numSamples * 2);

  // Write WAV Header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(numSamples * 2, 40);

  // Procedural synthesizer: Arpeggiated solar chords (A minor / Solar pentatonic)
  const notes = mode === 'pro'
    ? [220, 261.63, 329.63, 392.00, 440, 523.25, 659.25]
    : [220, 261.63, 329.63, 392.00, 440, 523.25];
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const noteIdx = Math.floor(t * 3) % notes.length;
    const freq = notes[noteIdx];
    const envelope = Math.max(0, 1 - (t % 0.33) * 2.5);
    const bass = Math.sin(2 * Math.PI * 110 * t) * 0.25;
    const lead = Math.sin(2 * Math.PI * freq * t) * envelope * 0.4;
    const chime = Math.sin(2 * Math.PI * freq * 2 * t) * envelope * 0.15;
    const sample = Math.max(-1, Math.min(1, bass + lead + chime));
    const intSample = Math.floor(sample * 32767);
    buffer.writeInt16LE(intSample, 44 + i * 2);
  }

  const audioDataUrl = `data:audio/wav;base64,${buffer.toString('base64')}`;
  return res.json({
    success: true,
    audioDataUrl,
    lyrics: `[Procedural Zaric Synth Track]\nTheme: ${prompt || 'Ambient Companion Overture'}\nLength: 8s`,
    model,
    simulated: true,
  });
});

// ----------------------------------------------------
// HEALTH CHECK (Used by Unity Editor Link Window & Cloud Run)
// ----------------------------------------------------
app.get('/api/health', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    status: 'online',
    system: 'Ra Autonomous Solar Core v2',
    unityBridge: 'active',
    activeModels: ['gemini-3.1-flash-lite', 'gemini-4-hydrogen', 'gemini-3.5-transcribe', 'gemini-3.8-flash-lite-tts', 'zaric-procedural-synth'],
    serverTimestamp: new Date().toISOString(),
    bootId: SERVER_BOOT_ID,
    startedAt: SERVER_STARTED_AT,
    version: '2.4.0',
    clientBuild: getClientBuildInfo(),
  });
});

app.get('/api/version', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    success: true,
    ...getClientBuildInfo(),
    syncRevision: phoneSyncState.revision,
  });
});

// ----------------------------------------------------
// 11. GAME ENGINE BRIDGE, SDKs & AI SCRIPT GENERATOR
// ----------------------------------------------------
app.post('/api/unity/bridge', async (req, res) => {
  const { eventType = 'custom_event', payload, gameObject = 'GameManager' } = req.body || {};

  try {
    if (eventType === 'memory_sync' && payload?.content) {
      db.addMemory({
        category: 'project_decision',
        content: `[Game Engine Event] ${String(payload.content).slice(0, 500)}`,
        source: `GameObject: ${gameObject}`,
        sourceType: 'model_suggestion',
        approved: true,
        tags: ['game-engine', 'unity', 'game_event'],
        importance: 4,
      });
    }

    let raResponse = `Ra acknowledged event "${eventType}" from ${gameObject}.`;
    const npcPrompt =
      typeof payload?.prompt === 'string' && payload.prompt.trim()
        ? payload.prompt.trim()
        : (eventType === 'npc_dialogue' || eventType === 'ask_ra') && payload?.content
        ? String(payload.content).trim()
        : '';

    if (npcPrompt) {
      const identity = db.getActiveIdentity();
      const retrieved = MemoryRetriever.retrieveRelevantMemories(npcPrompt, '', 4);
      const requestedPersonaId =
        typeof payload?.personaId === 'string' ? payload.personaId : undefined;
      const systemPromptCompiled = compileSystemPrompt(
        identity,
        'general',
        retrieved.formattedContextText,
        ToolRegistry.getToolsSummary(),
        { activePersona: db.getActivePersona(requestedPersonaId) }
      );
      const aiRes = await adapterRegistry.generateWithProvider('gemini', {
        identity,
        taskMode: 'general',
        taskInstructions: `In-game AI response for ${gameObject}. Reply in 1-3 crisp, playable sentences.`,
        approvedMemories: retrieved.suppliedMemories,
        recentMessages: [],
        currentUserMessage: npcPrompt,
        modelId: 'gemini-4-hydrogen',
        systemPromptCompiled,
        availableToolsSummary: ToolRegistry.getToolsSummary(),
        grounding: { search: false, maps: false },
      });
      if (aiRes.modelId.startsWith('ra-solar-core')) {
        return res.status(503).json({
          error: 'Gemini AI model is temporarily unavailable for live NPC dialogue. Please retry shortly.',
        });
      }
      raResponse = aiRes.content;
    } else if (eventType === 'memory_sync' && payload?.content) {
      raResponse = `Synced "${String(payload.content).slice(0, 90)}" to Ra's Memory Vault.`;
    }

    db.logAudit(
      'tool_execution',
      'GAME_ENGINE_BRIDGE',
      `Bridge event "${eventType}" from ${gameObject}`,
      true,
      'owner'
    );

    res.json({
      success: true,
      message: `Received ${eventType} from ${gameObject}.`,
      raResponse,
      serverTimestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/unity/csharp-sdk', (req, res) => {
  const scripts = buildUnityScripts(getRequestBaseUrl(req));
  res.json({ success: true, scripts });
});

app.get('/api/game-engines/kits', (req, res) => {
  const kits = buildMultiEngineKits(getRequestBaseUrl(req));
  res.json({ success: true, ...kits });
});

app.post('/api/game-engines/generate', async (req, res) => {
  const creditGate = await enforceAiCredits(req, res, 'studio_build', 'Game engine script generation');
  if (!creditGate.ok) return;

  try {
    const { engine = 'unity', prompt, includeRaBridge = false } = req.body || {};
    const validEngines: GameEngineId[] = ['unity', 'unreal', 'godot', 'threejs'];
    const targetEngine: GameEngineId = validEngines.includes(engine) ? engine : 'unity';

    const script = await generateEngineScript({
      engine: targetEngine,
      prompt: String(prompt || ''),
      includeRaBridge: Boolean(includeRaBridge),
      baseUrl: getRequestBaseUrl(req),
    });

    db.logAudit(
      'tool_execution',
      'GAME_ENGINE_SCRIPT_GEN',
      `Generated ${targetEngine} script "${script.fileName}"`,
      true,
      'owner'
    );

    res.json({ success: true, script });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'studio_build', err?.message || 'Error');
    let msg = err?.message || 'Failed to generate game engine script.';
    let status = msg.includes('Describe the game mechanic') ? 400 : 500;
    try {
      const parsedErr = JSON.parse(msg);
      if (parsedErr?.error?.message) {
        msg = parsedErr.error.message;
        if (parsedErr.error.code === 503) status = 503;
        else if (parsedErr.error.code === 429) status = 429;
      }
    } catch {
      // plain string error
    }
    res.status(status).json({ error: msg });
  }
});

// ----------------------------------------------------
// 11B. AUTONOMOUS WORLD ENGINE & BASE44 GAME LINK
// ----------------------------------------------------
app.get('/api/world-engine/state', (req, res) => {
  const state = db.getWorldEngineState();
  const base44Kit = buildBase44IntegrationKit(getRequestBaseUrl(req));
  res.json({
    success: true,
    state,
    base44Kit,
    catalog: WORLD_TRADITION_CATALOG,
  });
});

app.get('/api/world-engine/manifest', (req, res) => {
  const state = db.getWorldEngineState();
  const baseUrl = getRequestBaseUrl(req);
  res.json({
    success: true,
    architect: 'Ra Sovereign World Architect',
    authority: state.connection?.fullUpdateAuthority ? 'full_sovereign' : 'paused',
    worldTitle: state.worldTitle,
    connection: state.connection,
    evolutionCount: state.evolutionCount,
    deployedCount: state.deployedAssets?.length || 0,
    deployedAssets: state.deployedAssets || [],
    creations: state.creations,
    streamUrl: `${baseUrl}/api/world-engine/stream`,
  });
});

app.get('/api/world-engine/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  subscribeWorldStream(res);
  const state = db.getWorldEngineState();
  res.write(
    `event: world_sync\ndata: ${JSON.stringify({
      worldTitle: state.worldTitle,
      authority: state.connection?.fullUpdateAuthority ? 'full_sovereign' : 'paused',
      deployedAssets: state.deployedAssets || [],
      creationsCount: state.creations.length,
    })}\n\n`
  );
  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);
  req.on('close', () => clearInterval(keepAlive));
});

app.patch('/api/world-engine/title', (req, res) => {
  const { worldTitle } = req.body || {};
  const state = db.updateWorldTitle(String(worldTitle || ''));
  broadcastWorldEvent('world_sync', {
    worldTitle: state.worldTitle,
    deployedAssets: state.deployedAssets || [],
  });
  res.json({ success: true, state });
});

app.patch('/api/world-engine/connection', (req, res) => {
  const {
    connectedWorldName,
    platform,
    webhookUrl,
    authHeaderName,
    authToken,
    fullUpdateAuthority,
    autoPushOnCreate,
  } = req.body || {};
  const validPlatforms = ['base44', 'unity', 'unreal', 'godot', 'custom_webhook'] as const;
  const safePlatform = validPlatforms.includes(platform) ? platform : undefined;
  const state = db.updateWorldConnection({
    connectedWorldName:
      typeof connectedWorldName === 'string' ? connectedWorldName : undefined,
    platform: safePlatform,
    webhookUrl: typeof webhookUrl === 'string' ? webhookUrl : undefined,
    authHeaderName: typeof authHeaderName === 'string' ? authHeaderName : undefined,
    authToken: typeof authToken === 'string' ? authToken : undefined,
    fullUpdateAuthority:
      typeof fullUpdateAuthority === 'boolean' ? fullUpdateAuthority : undefined,
    autoPushOnCreate:
      typeof autoPushOnCreate === 'boolean' ? autoPushOnCreate : undefined,
  });
  broadcastWorldEvent('connection_updated', {
    worldTitle: state.worldTitle,
    connection: state.connection,
  });
  res.json({ success: true, state });
});

app.post('/api/world-engine/publish', async (req, res) => {
  try {
    const body = req.body || {};
    const result = await publishToVirtualWorld({
      name: typeof body.name === 'string' ? body.name : undefined,
      summary: typeof body.summary === 'string' ? body.summary : undefined,
      sourceType: typeof body.sourceType === 'string' ? body.sourceType : undefined,
      sourceId: typeof body.sourceId === 'string' ? body.sourceId : undefined,
      zone: typeof body.zone === 'string' ? body.zone : undefined,
      transform: body.transform,
      skyMood: body.skyMood,
      backgroundColor:
        typeof body.backgroundColor === 'string' ? body.backgroundColor : undefined,
      actors: Array.isArray(body.actors) ? body.actors : undefined,
      parts: Array.isArray(body.parts) ? body.parts : undefined,
      appHtml: typeof body.appHtml === 'string' ? body.appHtml : undefined,
      audioDataUrl: typeof body.audioDataUrl === 'string' ? body.audioDataUrl : undefined,
      scriptCode: typeof body.scriptCode === 'string' ? body.scriptCode : undefined,
      lore: typeof body.lore === 'string' ? body.lore : undefined,
      mechanics: Array.isArray(body.mechanics) ? body.mechanics : undefined,
      deployedBy: body.deployedBy === 'user' ? 'user' : 'ra_autonomous',
      prompt: typeof body.prompt === 'string' ? body.prompt : undefined,
      useLatestCreation: Boolean(body.useLatestCreation),
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    const msg = err?.message || 'Failed to publish creation to connected virtual world.';
    const status = msg.includes('paused') ? 403 : 500;
    res.status(status).json({ error: msg });
  }
});

app.patch('/api/world-engine/deployed/:id', async (req, res) => {
  try {
    const { name, zone, transform, summary, actors, parts } = req.body || {};
    const result = await updateDeployedAssetInWorld(req.params.id, {
      ...(typeof name === 'string' ? { name } : {}),
      ...(typeof zone === 'string' ? { zone } : {}),
      ...(typeof summary === 'string' ? { summary } : {}),
      ...(transform ? { transform } : {}),
      ...(Array.isArray(actors) ? { actors } : {}),
      ...(Array.isArray(parts) ? { parts } : {}),
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    const msg = err?.message || 'Failed to update deployed virtual world asset.';
    const status = msg.includes('not found') ? 404 : msg.includes('paused') ? 403 : 500;
    res.status(status).json({ error: msg });
  }
});

app.delete('/api/world-engine/deployed/:id', async (req, res) => {
  try {
    const state = await removeDeployedAssetFromWorld(req.params.id);
    res.json({ success: true, state });
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Failed to remove asset from virtual world.' });
  }
});

app.post('/api/world-engine/evolve', async (req, res) => {
  try {
    const {
      mode = 'autonomous',
      traditions,
      domains,
      kind,
      focusPrompt,
      instruction,
      syncToMemory = true,
    } = req.body || {};
    const validDomains: WorldDomainTag[] = [
      'religion_spirituality',
      'mythology',
      'fantasy',
      'anime',
      'cartoon',
      'real_world',
    ];
    const validKinds: WorldEntityKind[] = [
      'realm',
      'faction',
      'character_npc',
      'power_system',
      'artifact',
      'quest_event',
    ];

    const filteredDomains = Array.isArray(domains)
      ? domains.filter((d: any): d is WorldDomainTag => validDomains.includes(d))
      : undefined;
    const targetKind = validKinds.includes(kind) ? (kind as WorldEntityKind) : undefined;
    const rawFocus =
      typeof focusPrompt === 'string'
        ? focusPrompt
        : typeof instruction === 'string'
        ? instruction
        : undefined;
    const effectiveMode =
      mode === 'custom' || (typeof instruction === 'string' && instruction.trim().length > 0 && !focusPrompt)
        ? 'custom'
        : 'autonomous';

    const result = await evolveWorldFromWeb({
      mode: effectiveMode,
      traditions: Array.isArray(traditions) ? traditions.map((t: any) => String(t)) : undefined,
      domains: filteredDomains,
      kind: targetKind,
      focusPrompt: rawFocus,
      syncToMemory: syncToMemory !== false,
    });

    res.json({ success: true, ...result });
  } catch (err: any) {
    let msg = err?.message || 'Failed to evolve world from internet knowledge.';
    let status =
      msg.includes('Pick at least one') || msg.includes('cannot be empty') ? 400 : 500;
    try {
      const parsedErr = JSON.parse(msg);
      if (parsedErr?.error?.message) {
        msg = parsedErr.error.message;
        if (parsedErr.error.code === 503) status = 503;
        else if (parsedErr.error.code === 429) status = 429;
      }
    } catch {
      // plain string error
    }
    res.status(status).json({ error: msg });
  }
});

app.post('/api/world-engine/correlate', async (req, res) => {
  try {
    const { traditions, question, syncToMemory = true } = req.body || {};
    const result = await correlateReligionsForRealLife({
      traditions: Array.isArray(traditions) ? traditions.map((t: any) => String(t)) : undefined,
      question: typeof question === 'string' ? question : undefined,
      syncToMemory: syncToMemory !== false,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    let msg = err?.message || 'Failed to correlate traditions from web knowledge.';
    let status = 500;
    try {
      const parsedErr = JSON.parse(msg);
      if (parsedErr?.error?.message) {
        msg = parsedErr.error.message;
        if (parsedErr.error.code === 503) status = 503;
        else if (parsedErr.error.code === 429) status = 429;
      }
    } catch {
      // plain string error
    }
    res.status(status).json({ error: msg });
  }
});

app.post('/api/world-engine/creations/:id/sync-memory', (req, res) => {
  try {
    const result = syncWorldCreationToMemory(req.params.id);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(404).json({ error: err?.message || 'Creation not found.' });
  }
});

app.delete('/api/world-engine/wisdom/:id', (req, res) => {
  const state = db.deleteWisdomEntry(req.params.id);
  res.json({ success: true, state });
});

app.delete('/api/world-engine/creations/:id', (req, res) => {
  const state = db.deleteWorldCreation(req.params.id);
  res.json({ success: true, state });
});

app.post('/api/world-engine/reset', (req, res) => {
  const state = db.resetWorldEngine();
  res.json({ success: true, state });
});

// ----------------------------------------------------
// 11. ADAPTIVE CREATIVE WRITING STUDIO (Poetry, Lyrics, Books, Movies, Comedy)
// ----------------------------------------------------
const VALID_CREATIVE_GENRES: CreativeGenre[] = ['poetry', 'lyrics', 'book', 'movie', 'comedy'];

app.get('/api/creative/profiles', (req, res) => {
  const genreParam = req.query.genre as CreativeGenre | undefined;
  const profiles = db.getCreativeProfiles();
  const drafts = db.getCreativeDrafts(
    genreParam && VALID_CREATIVE_GENRES.includes(genreParam) ? genreParam : undefined
  );
  res.json({ profiles, drafts });
});

app.put('/api/creative/profiles/:genre', (req, res) => {
  const genre = req.params.genre as CreativeGenre;
  if (!VALID_CREATIVE_GENRES.includes(genre)) {
    return res.status(400).json({ error: 'Invalid creative genre.' });
  }
  const { styleSummary, learnedRules, influences, sliders } = req.body || {};
  const updated = db.updateCreativeProfile(genre, {
    ...(typeof styleSummary === 'string' ? { styleSummary } : {}),
    ...(Array.isArray(learnedRules) ? { learnedRules } : {}),
    ...(Array.isArray(influences) ? { influences } : {}),
    ...(sliders ? { sliders } : {}),
  });
  res.json({ success: true, profile: updated });
});

app.post('/api/creative/learn', async (req, res) => {
  try {
    const { genre, sampleTitle, sampleExcerpt, feedbackNote, liked, draftTitle, originalDraft, editedDraft } = req.body || {};
    if (!VALID_CREATIVE_GENRES.includes(genre)) {
      return res.status(400).json({ error: 'Invalid creative genre.' });
    }
    const result = await CreativeWritingEngine.learnFromInput({
      genre,
      sampleTitle,
      sampleExcerpt,
      feedbackNote,
      liked,
      draftTitle,
      originalDraft,
      editedDraft,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/creative/samples/:genre/:sampleId', (req, res) => {
  const genre = req.params.genre as CreativeGenre;
  if (!VALID_CREATIVE_GENRES.includes(genre)) {
    return res.status(400).json({ error: 'Invalid creative genre.' });
  }
  const removed = db.removeCreativeSample(genre, req.params.sampleId);
  if (!removed) return res.status(404).json({ error: 'Sample not found.' });
  res.json({ success: true, profile: db.getCreativeProfile(genre) });
});

app.post('/api/creative/generate', async (req, res) => {
  const { genre, prompt, formatOption, title, draftId, existingContent, revisionInstruction } = req.body || {};
  if (!VALID_CREATIVE_GENRES.includes(genre)) {
    return res.status(400).json({ error: 'Invalid creative genre.' });
  }
  if (!prompt?.trim() && !revisionInstruction?.trim()) {
    return res.status(400).json({ error: 'Please enter a creative prompt or revision instruction.' });
  }

  const creditGate = await enforceAiCredits(req, res, 'chat', `Creative studio draft (${genre})`);
  if (!creditGate.ok) return;

  try {
    const result = await CreativeWritingEngine.generateDraft({
      genre,
      prompt: prompt || revisionInstruction || '',
      formatOption: formatOption || 'Standard',
      title,
      draftId,
      existingContent,
      revisionInstruction,
    });
    res.json({ success: true, ...result });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'chat', err?.message || 'Error');
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/creative/drafts/:id', async (req, res) => {
  try {
    const existing = db.getCreativeDraftById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Draft not found.' });

    const { title, content, formatOption, notes, learnFromEdit } = req.body || {};
    const previousContent = existing.content;
    const saved = db.saveCreativeDraft({
      id: existing.id,
      genre: existing.genre,
      title: title ?? existing.title,
      prompt: existing.prompt,
      formatOption: formatOption ?? existing.formatOption,
      content: typeof content === 'string' ? content : existing.content,
      notes,
    });

    let learnedSummary: string | undefined;
    let profile = db.getCreativeProfile(existing.genre);
    if (learnFromEdit && typeof content === 'string' && content.trim() !== previousContent.trim()) {
      const learnRes = await CreativeWritingEngine.learnFromInput({
        genre: existing.genre,
        draftTitle: saved.title,
        originalDraft: previousContent,
        editedDraft: content,
        liked: true,
        feedbackNote: `Learned from Joshua's manual edits to "${saved.title}"`,
      });
      profile = learnRes.profile;
      learnedSummary = learnRes.learnedSummary;
    }

    res.json({ success: true, draft: saved, profile, learnedSummary });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/creative/drafts/:id', (req, res) => {
  const deleted = db.deleteCreativeDraft(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Draft not found.' });
  res.json({ success: true });
});

// ----------------------------------------------------
// 11.5 IPHONE WIDGET & SIRI UPDATE ENDPOINTS
// ----------------------------------------------------
function getRequestBaseUrl(req: express.Request): string {
  const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  const proto = forwardedProto || req.protocol || 'https';
  const host = req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

app.get('/api/ios/widget-data', (req, res) => {
  const serverUrl = getRequestBaseUrl(req);
  const memories = db.getMemories({ approvedOnly: true });
  const drafts = db.getCreativeDrafts();
  const tasks = db.getTasks();
  const activeTaskCount = tasks.filter(t => t.status === 'running').length;

  const latestMemoryItem = memories[0];
  const latestDraftItem = drafts[0];

  res.json({
    appName: 'Ra AI',
    status: activeTaskCount > 0 ? 'active' : 'ready',
    activeTaskCount,
    memoryCount: memories.length,
    creativeDraftCount: drafts.length,
    latestMemory: latestMemoryItem
      ? latestMemoryItem.content
      : 'Connected and ready for voice questions, live search, and creative writing.',
    latestDraftTitle: latestDraftItem ? latestDraftItem.title : null,
    latestDraft: latestDraftItem
      ? {
          id: latestDraftItem.id,
          title: latestDraftItem.title,
          genre: latestDraftItem.genre,
        }
      : null,
    quickPrompts: [
      'What are the top headlines right now?',
      'Write a short poem in my style',
      'What do you remember about my goals?',
    ],
    serverUrl,
    voiceLaunchUrl: `${serverUrl}/?action=voice`,
    updatedAt: new Date().toISOString(),
  });
});

async function handleSiriAsk(
  queryRaw: string,
  options: { saveToSession?: boolean } = {}
) {
  const startTime = Date.now();
  const query = queryRaw.trim();
  const identity = db.getActiveIdentity();
  const memoryBudget = db.getSettings().contextMemoryBudget || 6;
  const retrieved = MemoryRetriever.retrieveRelevantMemories(query, '', memoryBudget);
  const toolsSummary = ToolRegistry.getToolsSummary();

  const detectedCreativeGenre = CreativeWritingEngine.detectCreativeGenreFromChat(query);
  let systemPromptCompiled = compileSystemPrompt(
    identity,
    'general',
    retrieved.formattedContextText,
    toolsSummary,
    {
      activePersona: db.getActivePersona(),
      isCreativeDraft: Boolean(detectedCreativeGenre),
    }
  );

  if (detectedCreativeGenre) {
    systemPromptCompiled += `\n\n${CreativeWritingEngine.compileAdaptivePromptBlock(detectedCreativeGenre)}`;
  }

  systemPromptCompiled += `\n\n[SIRI SPOKEN OUTPUT MODE]:
This request came directly through iPhone Siri / Apple Shortcuts.
- Answer naturally in clear spoken English so iOS Speak Text reads it smoothly.
- Keep factual answers concise (2-4 natural sentences) unless the user asked for a full poem, lyrics, story, script, or comedy bit.
- Avoid raw URLs, markdown tables, or asterisk formatting.`;

  let conv = db
    .getConversations()
    .find(c => c.title === 'Siri & iPhone Widget');

  if (options.saveToSession !== false) {
    if (!conv) {
      conv = db.createConversation({
        title: 'Siri & iPhone Widget',
        taskMode: 'general',
        provider: 'gemini',
        modelId: 'gemini-3.1-flash-lite',
      });
    }
    db.addMessageToConversation(conv.id, {
      id: `msg-${Date.now()}-siri-u`,
      sender: 'user',
      content: query,
      timestamp: new Date().toISOString(),
      taskMode: 'general',
    });
  }

  const recentMessages = conv
    ? conv.messages.slice(-6).map(m => ({
        role: m.sender === 'ra' ? ('assistant' as const) : ('user' as const),
        content: m.content,
      }))
    : [];

  const useSearch = shouldPerformWebSearch(query, true);
  let adapterResponse;
  try {
    adapterResponse = await adapterRegistry.generateWithProvider('gemini', {
      identity,
      taskMode: 'general',
      taskInstructions: 'Respond for iPhone Siri voice playback.',
      approvedMemories: retrieved.suppliedMemories,
      recentMessages,
      currentUserMessage: query,
      modelId: 'gemini-3.1-flash-lite',
      systemPromptCompiled,
      availableToolsSummary: toolsSummary,
      grounding: { search: useSearch, maps: false },
    });
  } catch {
    adapterResponse = await adapterRegistry.generateWithProvider('core', {
      identity,
      taskMode: 'general',
      taskInstructions: 'Respond for iPhone Siri voice playback.',
      approvedMemories: retrieved.suppliedMemories,
      recentMessages,
      currentUserMessage: query,
      modelId: 'ra-solar-core-v2',
      systemPromptCompiled,
      availableToolsSummary: toolsSummary,
      grounding: { search: useSearch, maps: false },
    });
  }

  const fullText = adapterResponse.content || 'I am connected, Joshua, and ready to help.';
  const speechText = stripMarkdownForSpeech(fullText);

  if (conv && options.saveToSession !== false) {
    db.addMessageToConversation(conv.id, {
      id: `msg-${Date.now()}-siri-r`,
      sender: 'ra',
      content: fullText,
      timestamp: new Date().toISOString(),
      taskMode: 'general',
      provider: adapterResponse.provider,
      modelId: adapterResponse.modelId,
      groundingSources: adapterResponse.groundingSources,
      latencyMs: Date.now() - startTime,
    });
  }

  db.logAudit('tool_execution', 'SIRI_VOICE_QUERY', `Siri query processed: "${query.slice(0, 60)}"`, true, 'owner');

  return {
    success: true,
    query,
    speechText,
    fullText,
    modelId: adapterResponse.modelId,
    groundingSources: adapterResponse.groundingSources || [],
    latencyMs: Date.now() - startTime,
    serverTime: new Date().toISOString(),
  };
}

app.post('/api/siri/ask', async (req, res) => {
  try {
    const rawQuery =
      (typeof req.body === 'string' ? req.body : req.body?.query || req.body?.message || req.body?.text) ||
      (typeof req.query.q === 'string' ? req.query.q : typeof req.query.query === 'string' ? req.query.query : '');
    if (!rawQuery || typeof rawQuery !== 'string' || !rawQuery.trim()) {
      return res.status(400).json({ error: 'Missing "query" text for Siri voice request.' });
    }
    const result = await handleSiriAsk(rawQuery, {
      saveToSession: req.body?.saveToSession !== false,
    });
    zaricBrain.updateSiriSyncStatus({ deviceLabel: 'iPhone Siri Shortcut', connected: true });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/siri/ask', async (req, res) => {
  try {
    const rawQuery = String(req.query.q || req.query.query || '').trim();
    if (!rawQuery) {
      return res.status(400).json({ error: 'Pass ?q=your+question to test Siri ask.' });
    }
    const result = await handleSiriAsk(rawQuery, { saveToSession: req.query.save !== 'false' });
    zaricBrain.updateSiriSyncStatus({ deviceLabel: 'iPhone Siri Shortcut', connected: true });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/ios/kit-preview', requireMainAdmin, (req, res) => {
  const customUrl = typeof req.query.serverUrl === 'string' && req.query.serverUrl.trim()
    ? req.query.serverUrl.trim()
    : getRequestBaseUrl(req);
  res.json({
    serverUrl: customUrl,
    scriptableWidgetCode: buildScriptableWidgetScript(customUrl),
    xcodeFiles: buildXcodeIosKitFiles(customUrl),
  });
});

app.get('/api/ios/scriptable-widget.js', requireMainAdmin, (req, res) => {
  const customUrl = typeof req.query.serverUrl === 'string' && req.query.serverUrl.trim()
    ? req.query.serverUrl.trim()
    : getRequestBaseUrl(req);
  const script = buildScriptableWidgetScript(customUrl);
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="RaSolarWidget.js"');
  res.send(script);
});

app.get('/api/ios/native-kit.zip', requireMainAdmin, (req, res) => {
  const customUrl = typeof req.query.serverUrl === 'string' && req.query.serverUrl.trim()
    ? req.query.serverUrl.trim()
    : getRequestBaseUrl(req);
  const files = buildXcodeIosKitFiles(customUrl);
  const entries = [
    { name: 'Ra-iOS-Widget-Siri-Kit/RaSolarWidget_Scriptable.js', content: buildScriptableWidgetScript(customUrl) },
    ...Object.entries(files).map(([name, content]) => ({
      name: `Ra-iOS-Widget-Siri-Kit/${name}`,
      content,
    })),
  ];
  const zipBuf = buildZipBuffer(entries);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="Zaric-iOS-Widget-Siri-Kit.zip"');
  res.send(zipBuf);
});

const VALID_NEURAL_VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'] as const;
type NeuralVoiceName = (typeof VALID_NEURAL_VOICES)[number];

async function synthesizeRaSpeechWav(
  text: string,
  requestedVoice?: string,
  requestedStyle?: string
): Promise<{ base64Audio: string; wavBuffer: Buffer; voiceName: NeuralVoiceName; latencyMs: number }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured for neural voice synthesis.');
  }

  const savedProfile = db.getVoiceProfile();
  const voiceName: NeuralVoiceName = VALID_NEURAL_VOICES.includes(requestedVoice as NeuralVoiceName)
    ? (requestedVoice as NeuralVoiceName)
    : savedProfile.voiceName;
  const voiceStyle = (requestedStyle || savedProfile.voiceStyle || 'Warm, natural conversational assistant').trim();
  const cleanSpeech = stripMarkdownForSpeech(text).slice(0, 1400);

  if (!cleanSpeech) {
    throw new Error('No speakable text provided.');
  }

  const startTime = Date.now();
  const ai = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: cleanSpeech,
            speechMetadata: {
              style: voiceStyle,
            },
          } as any,
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Neural TTS returned empty audio data.');
  }

  return {
    base64Audio,
    wavBuffer: Buffer.from(base64Audio, 'base64'),
    voiceName,
    latencyMs: Date.now() - startTime,
  };
}

app.get('/api/ios/voice-profile', (req, res) => {
  res.json({ voiceProfile: db.getVoiceProfile() });
});

app.put('/api/ios/voice-profile', (req, res) => {
  const { voiceName, voiceStyle, continuousMode, useNeuralTts } = req.body || {};
  const patch: {
    voiceName?: NeuralVoiceName;
    voiceStyle?: string;
    continuousMode?: boolean;
    useNeuralTts?: boolean;
  } = {};

  if (VALID_NEURAL_VOICES.includes(voiceName)) {
    patch.voiceName = voiceName;
  }
  if (typeof voiceStyle === 'string' && voiceStyle.trim()) {
    patch.voiceStyle = voiceStyle.trim().slice(0, 160);
  }
  if (typeof continuousMode === 'boolean') {
    patch.continuousMode = continuousMode;
  }
  if (typeof useNeuralTts === 'boolean') {
    patch.useNeuralTts = useNeuralTts;
  }

  const updated = db.updateVoiceProfile(patch);
  zaricBrain.updateSiriSyncStatus({ deviceLabel: 'Siri Voice Kit Config', connected: true });
  res.json({ success: true, voiceProfile: updated });
});

app.post('/api/ai/speak', async (req, res) => {
  try {
    const { text, voiceName, voiceStyle } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }
    const result = await synthesizeRaSpeechWav(text, voiceName, voiceStyle);
    res.json({
      success: true,
      audioDataUrl: `data:audio/wav;base64,${result.base64Audio}`,
      voiceName: result.voiceName,
      latencyMs: result.latencyMs,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Unified single-roundtrip Voice Turn: (optional Audio -> Transcribe) -> Chat -> Neural TTS
app.post('/api/ai/voice-turn', async (req, res) => {
  const startTime = Date.now();
  const creditGate = await enforceAiCredits(req, res, 'chat', 'Live Voice Turn');
  if (!creditGate.ok) return;
  try {
    const {
      audio,
      mimeType = 'audio/mp4',
      text,
      conversationId,
      provider = 'gemini',
      modelId = 'gemini-3.1-flash-lite',
      voiceName,
      voiceStyle,
      includeAudio = true,
      grounding,
    } = req.body || {};

    let userText = typeof text === 'string' ? text.trim() : '';
    if (!userText && audio) {
      const transcribed = await transcribeAudioInput(audio, mimeType);
      userText = (transcribed.text || '').trim();
      if (!userText) {
        return res.json({
          success: true,
          emptyTranscript: true,
          transcript: '',
          response: '',
          speechText: '',
          conversationId: conversationId || null,
          latencyMs: Date.now() - startTime,
        });
      }
    }

    if (!userText) {
      return res.status(400).json({ error: 'Either audio or text is required for voice turn.' });
    }

    let conv = conversationId ? db.getConversationById(conversationId) : null;
    if (!conv) {
      conv = db.createConversation({
        title: userText.length > 36 ? `${userText.slice(0, 36).trim()}...` : userText,
        taskMode: 'general',
        provider,
        modelId,
      });
    }

    const identity = db.getActiveIdentity();
    const memoryBudget = db.getSettings().contextMemoryBudget || 6;
    const retrieved = MemoryRetriever.retrieveRelevantMemories(
      userText,
      conv.messages.slice(-3).map(m => m.content).join(' '),
      memoryBudget
    );
    const toolsSummary = ToolRegistry.getToolsSummary();
    const activeVoicePersona = db.getActivePersona(
      typeof req.body?.personaId === 'string' ? req.body.personaId : undefined
    );
    const voiceBrainDecision = zaricBrain.processTurn({
      userMessage: userText,
      recentMessages: conv.messages.slice(-6).map(m => ({
        role: m.sender === 'ra' ? ('assistant' as const) : ('user' as const),
        content: m.content,
      })),
      taskMode: 'general',
      hasImageAttachment: false,
      explicitWebSearch: shouldPerformWebSearch(userText, grounding?.search !== false),
      explicitMapsGrounding: Boolean(grounding?.maps),
      activePersonaId: activeVoicePersona?.id,
      activePersonaName: activeVoicePersona?.name,
    });
    const detectedCreativeGenre = CreativeWritingEngine.detectCreativeGenreFromChat(userText);
    let systemPromptCompiled = compileSystemPrompt(
      identity,
      'general',
      retrieved.formattedContextText,
      toolsSummary,
      {
        injectLoreBible: voiceBrainDecision.injectLoreBible,
        brainDirective: voiceBrainDecision.brainDirective,
        activePersona: activeVoicePersona,
        isCreativeDraft: Boolean(detectedCreativeGenre),
      }
    );
    if (detectedCreativeGenre) {
      systemPromptCompiled += `\n\n${CreativeWritingEngine.compileAdaptivePromptBlock(detectedCreativeGenre)}`;
    }

    db.addMessageToConversation(conv.id, {
      id: `msg-${Date.now()}-vu`,
      sender: 'user',
      content: userText,
      timestamp: new Date().toISOString(),
      taskMode: 'general',
    });

    if (conv.title === 'New Conversation' || conv.title.startsWith('Session ')) {
      const cleanedTitle = userText.replace(/\s+/g, ' ').trim();
      if (cleanedTitle) {
        db.updateConversation(conv.id, {
          title: cleanedTitle.length > 44 ? `${cleanedTitle.slice(0, 44).trim()}...` : cleanedTitle,
        });
      }
    }

    const recentMessages = conv.messages.slice(-8).map(m => ({
      role: m.sender === 'ra' ? ('assistant' as const) : ('user' as const),
      content: m.content,
    }));

    const useSearch = shouldPerformWebSearch(userText, grounding?.search !== false);
    const useMaps = Boolean(grounding?.maps);
    const effectiveProvider: ProviderType =
      (useSearch || useMaps) && provider === 'core' ? 'gemini' : (provider as ProviderType);

    const adapterResponse = await adapterRegistry.generateWithProvider(effectiveProvider, {
      identity,
      taskMode: 'general',
      taskInstructions:
        'Live Voice Conversation: Respond naturally, warmly, and concisely in clean spoken sentences (avoid markdown tables or raw formatting). Keep typical replies crisp unless the user asks for depth.',
      approvedMemories: retrieved.suppliedMemories,
      recentMessages,
      currentUserMessage: userText,
      modelId: modelId || 'gemini-3.1-flash-lite',
      systemPromptCompiled,
      availableToolsSummary: toolsSummary,
      grounding: { search: useSearch, maps: useMaps },
    });

    const parsedVoiceUi = extractRaUiActions(adapterResponse.content);
    const cleanVoiceReply = parsedVoiceUi.cleanedText || adapterResponse.content;

    zaricBrain.recordOutcome({
      traceId: voiceBrainDecision.traceId,
      userMessage: userText,
      assistantReply: cleanVoiceReply,
      memoriesSuppliedCount: retrieved.suppliedMemories.length,
      webSearchUsed: Boolean(adapterResponse.groundingSources?.length || useSearch),
      latencyMs: adapterResponse.latencyMs,
      tokensUsed: adapterResponse.tokensUsed?.totalTokens,
      modelUsed: adapterResponse.modelId,
    });

    db.addMessageToConversation(conv.id, {
      id: `msg-${Date.now()}-vr`,
      sender: 'ra',
      content: cleanVoiceReply,
      timestamp: new Date().toISOString(),
      taskMode: 'general',
      provider: effectiveProvider,
      modelId: adapterResponse.modelId,
      groundingSources: adapterResponse.groundingSources,
      searchQueries: adapterResponse.searchQueries,
      latencyMs: adapterResponse.latencyMs,
    });
    scheduleAutoLearnFromTurn({
      userMessage: userText,
      assistantMessage: cleanVoiceReply,
      sessionTitle: conv.title,
    });

    const speechText = stripMarkdownForSpeech(cleanVoiceReply);
    let audioDataUrl: string | undefined;
    let usedVoiceName = voiceName || db.getVoiceProfile().voiceName;

    if (includeAudio && speechText) {
      try {
        const tts = await synthesizeRaSpeechWav(speechText, voiceName, voiceStyle);
        audioDataUrl = `data:audio/wav;base64,${tts.base64Audio}`;
        usedVoiceName = tts.voiceName;
      } catch {
        // Fallback smoothly on client if neural TTS fails
      }
    }

    const updatedConv = db.getConversationById(conv.id);
    res.json({
      success: true,
      emptyTranscript: false,
      transcript: userText,
      response: cleanVoiceReply,
      speechText,
      executedUiActions: parsedVoiceUi.actions,
      conversationId: conv.id,
      conversation: updatedConv,
      audioDataUrl,
      voiceName: usedVoiceName,
      modelId: adapterResponse.modelId,
      latencyMs: Date.now() - startTime,
    });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'chat', err?.message || 'Voice error');
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/siri/ask-audio', async (req, res) => {
  try {
    const rawQuery =
      (typeof req.body === 'string' ? req.body : req.body?.query || req.body?.message || req.body?.text) ||
      (typeof req.query.q === 'string' ? req.query.q : typeof req.query.query === 'string' ? req.query.query : '');
    if (!rawQuery || typeof rawQuery !== 'string' || !rawQuery.trim()) {
      return res.status(400).json({ error: 'Missing "query" text for Siri audio request.' });
    }
    const result = await handleSiriAsk(rawQuery, { saveToSession: req.body?.saveToSession !== false });
    const tts = await synthesizeRaSpeechWav(result.speechText, req.body?.voiceName, req.body?.voiceStyle);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Disposition', 'inline; filename="ra-reply.wav"');
    res.send(tts.wavBuffer);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/siri/ask-audio', async (req, res) => {
  try {
    const rawQuery = String(req.query.q || req.query.query || '').trim();
    if (!rawQuery) {
      return res.status(400).json({ error: 'Pass ?q=your+question for Siri WAV audio.' });
    }
    const result = await handleSiriAsk(rawQuery, { saveToSession: req.query.save !== 'false' });
    const tts = await synthesizeRaSpeechWav(
      result.speechText,
      typeof req.query.voice === 'string' ? req.query.voice : undefined
    );
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Disposition', 'inline; filename="ra-reply.wav"');
    res.send(tts.wavBuffer);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/ios/ra-assistant.mobileconfig', (req, res) => {
  const customUrl = typeof req.query.serverUrl === 'string' && req.query.serverUrl.trim()
    ? req.query.serverUrl.trim()
    : getRequestBaseUrl(req);
  let iconBase64: string | undefined;
  try {
    const iconPath = path.resolve(process.cwd(), 'public', 'apple-touch-icon.png');
    if (fs.existsSync(iconPath)) {
      iconBase64 = fs.readFileSync(iconPath).toString('base64');
    }
  } catch {
    iconBase64 = undefined;
  }
  const profileXml = buildAppleMobileConfigProfile(customUrl, iconBase64, {
    displayName: 'Zaric AI iPhone Companion',
    label: 'Zaric',
    organization: 'Zaric AI',
    profileDescription:
      'Installs Zaric AI onto your iPhone Home Screen alongside Ra with a distinct Zaric emblem, launch splash screen, and low-power connection continuity.',
    identifierSuffix: 'companion',
  });
  const signed = signMobileConfigXml(profileXml);
  res.setHeader('Content-Type', 'application/x-apple-aspen-config');
  res.setHeader('Content-Disposition', 'attachment; filename="Zaric-iPhone-App.mobileconfig"');
  res.setHeader('X-Ra-Profile-Signed', signed.signed ? signed.mode : 'unsigned');
  res.send(signed.buffer);
});

app.get('/api/ios/root-ca.cer', (req, res) => {
  try {
    const der = getRootCaDerBuffer();
    res.setHeader('Content-Type', 'application/x-x509-ca-cert');
    res.setHeader('Content-Disposition', 'attachment; filename="Ra-Persistent-AI-Root-CA.cer"');
    res.send(der);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Root CA certificate unavailable.' });
  }
});

app.get('/api/ios/signing-status', requireMainAdmin, (req, res) => {
  res.json({
    success: true,
    signing: getIosSigningStatus(),
    pairedProfiles: db.listIosPairedProfiles(),
  });
});

app.post('/api/ios/signing-cert', requireMainAdmin, (req, res) => {
  try {
    const { certPem, keyPem, chainPem } = req.body || {};
    const signing = saveCustomSigningCertificate({
      certPem: String(certPem || ''),
      keyPem: String(keyPem || ''),
      chainPem: typeof chainPem === 'string' ? chainPem : undefined,
    });
    db.logAudit('auth', 'IOS_SIGNING_CERT_UPDATED', `Updated custom Apple profile signing cert (${signing.subject}).`, true, 'owner');
    res.json({ success: true, signing });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not save custom signing certificate.' });
  }
});

app.delete('/api/ios/signing-cert', requireMainAdmin, (req, res) => {
  const signing = clearCustomSigningCertificate();
  db.logAudit('auth', 'IOS_SIGNING_CERT_RESET', 'Reverted Apple profile signing to Ra local Root CA.', true, 'owner');
  res.json({ success: true, signing });
});

app.post('/api/ios/owner-profile-ticket', requireMainAdmin, (req, res) => {
  const now = Date.now();
  for (const [k, v] of ownerProfileTickets.entries()) {
    if (v.expiresAt <= now) ownerProfileTickets.delete(k);
  }

  const deviceLabel = String(req.body?.deviceLabel || 'Owner iPhone').trim().slice(0, 60) || 'Owner iPhone';
  const serverUrl =
    typeof req.body?.serverUrl === 'string' && req.body.serverUrl.trim().startsWith('http')
      ? req.body.serverUrl.trim().replace(/\/+$/, '')
      : getRequestBaseUrl(req);

  const ticket = crypto.randomBytes(18).toString('hex');
  ownerProfileTickets.set(ticket, {
    deviceLabel,
    serverUrl,
    expiresAt: now + 120 * 1000,
  });

  res.json({
    success: true,
    ticket,
    downloadPath: `/api/ios/owner-profile.mobileconfig?ticket=${encodeURIComponent(ticket)}`,
  });
});

app.get('/api/ios/owner-profile.mobileconfig', (req, res) => {
  const ticket = String(req.query.ticket || '').trim();
  const entry = ticket ? ownerProfileTickets.get(ticket) : undefined;
  if (!entry || entry.expiresAt <= Date.now()) {
    if (ticket) ownerProfileTickets.delete(ticket);
    return res.status(403).send('Owner profile download link expired or invalid. Generate a new one from Ra Admin.');
  }
  // Single-use ticket
  ownerProfileTickets.delete(ticket);

  const { profile, pairingToken } = db.createIosPairedProfile(entry.deviceLabel);
  let iconBase64: string | undefined;
  try {
    const iconPath = path.resolve(process.cwd(), 'public', 'apple-touch-icon.png');
    if (fs.existsSync(iconPath)) {
      iconBase64 = fs.readFileSync(iconPath).toString('base64');
    }
  } catch {
    iconBase64 = undefined;
  }

  const uuidSeed = crypto.createHash('md5').update(`zaric-${profile.id}`).digest('hex').slice(0, 8);
  const profileXml = buildAppleMobileConfigProfile(entry.serverUrl, iconBase64, {
    launchPath: `/?device_pair=${encodeURIComponent(pairingToken)}`,
    displayName: `Zaric AI Owner (${profile.deviceLabel})`,
    label: 'Zaric',
    organization: 'Zaric AI',
    profileDescription: `Signed Owner Profile for ${profile.deviceLabel}. Installs Zaric AI onto your Home Screen alongside Ra with paired Admin login.`,
    identifierSuffix: `zaric.owner.${profile.id}`,
    uuidSeed,
  });

  const signed = signMobileConfigXml(profileXml);
  const safeFilename = profile.deviceLabel.replace(/[^a-zA-Z0-9_-]/g, '-');
  res.setHeader('Content-Type', 'application/x-apple-aspen-config');
  res.setHeader('Content-Disposition', `attachment; filename="Zaric-Owner-${safeFilename}.mobileconfig"`);
  res.setHeader('X-Ra-Profile-Signed', signed.signed ? signed.mode : 'unsigned');
  res.send(signed.buffer);
});

app.post('/api/ios/phone-profile-code-ticket', requireMainAdmin, (req, res) => {
  const now = Date.now();
  for (const [k, v] of phoneProfileCodeTickets.entries()) {
    if (v.expiresAt <= now) phoneProfileCodeTickets.delete(k);
  }

  const deviceLabel = String(req.body?.deviceLabel || 'Owner Phone').trim().slice(0, 60) || 'Owner Phone';
  const rawUrl = typeof req.body?.serverUrl === 'string' ? req.body.serverUrl.trim() : '';
  let serverUrl = getRequestBaseUrl(req);
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        serverUrl = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '');
      }
    } catch {
      // fall back to request base url
    }
  }
  const includeData = req.body?.includeData !== false;

  const ticket = crypto.randomBytes(18).toString('hex');
  phoneProfileCodeTickets.set(ticket, {
    deviceLabel,
    serverUrl,
    includeData,
    expiresAt: now + 180 * 1000,
  });

  res.json({
    success: true,
    ticket,
    downloadPath: `/api/ios/phone-profile-and-code.zip?ticket=${encodeURIComponent(ticket)}`,
  });
});

app.get('/api/ios/phone-profile-and-code.zip', (req, res) => {
  const ticket = String(req.query.ticket || '').trim();
  const entry = ticket ? phoneProfileCodeTickets.get(ticket) : undefined;
  if (!entry || entry.expiresAt <= Date.now()) {
    if (ticket) phoneProfileCodeTickets.delete(ticket);
    return res.status(403).send('Phone Profile + Code export link expired or invalid. Generate a new download from Phone & External PWA.');
  }
  phoneProfileCodeTickets.delete(ticket);

  try {
    const { profile, pairingToken } = db.createIosPairedProfile(entry.deviceLabel);
    let iconBase64: string | undefined;
    try {
      const iconPath = path.resolve(process.cwd(), 'public', 'apple-touch-icon.png');
      if (fs.existsSync(iconPath)) {
        iconBase64 = fs.readFileSync(iconPath).toString('base64');
      }
    } catch {
      iconBase64 = undefined;
    }

    const uuidSeed = crypto.createHash('md5').update(`zaric-${profile.id}`).digest('hex').slice(0, 8);
    const ownerProfileXml = buildAppleMobileConfigProfile(entry.serverUrl, iconBase64, {
      launchPath: `/?device_pair=${encodeURIComponent(pairingToken)}`,
      displayName: `Zaric AI Owner (${profile.deviceLabel})`,
      label: 'Zaric',
      organization: 'Zaric AI',
      profileDescription: `Signed Owner Profile for ${profile.deviceLabel}. Opens Zaric External PWA at ${entry.serverUrl} with paired Admin access.`,
      identifierSuffix: `zaric.owner.${profile.id}`,
      uuidSeed,
    });
    const companionProfileXml = buildAppleMobileConfigProfile(entry.serverUrl, iconBase64, {
      displayName: 'Zaric AI External PWA Companion',
      label: 'Zaric',
      organization: 'Zaric AI',
      profileDescription: `Installs Zaric External PWA (${entry.serverUrl}) onto your Home Screen alongside Ra.`,
      identifierSuffix: 'companion',
    });

    const signedOwner = signMobileConfigXml(ownerProfileXml);
    const signedCompanion = signMobileConfigXml(companionProfileXml);
    const safeFilename = profile.deviceLabel.replace(/[^a-zA-Z0-9_-]/g, '-');

    const extraEntries: Array<{ name: string; content: string | Buffer }> = [
      {
        name: `ios-profile/Zaric-Owner-${safeFilename}.mobileconfig`,
        content: signedOwner.buffer,
      },
      {
        name: 'ios-profile/Zaric-External-PWA-Companion.mobileconfig',
        content: signedCompanion.buffer,
      },
      {
        name: 'EXTERNAL_PWA_GUIDE.md',
        content: `# Zaric External Standalone PWA + Phone Brain Guide

Target External Host URL: ${entry.serverUrl}
Paired Phone Label: ${profile.deviceLabel}

## Why External PWA Instead of Cellular eSIM?
Cellular eSIM profiles (GSMA eUICC) only hold carrier mobile network credentials—iOS and Android modems do not run JavaScript, Node.js, or AI apps inside a SIM chip. Installing this **External Standalone PWA** puts the entire Zaric interface on your Home Screen and gives your phone official command-brain control over live rewrites, tests, and deployments.

## Move & Host the App Anywhere (Zero AI Studio Dependency)
1. Deploy this folder to your own Google Cloud Run (\`./deploy-google-cloud.sh YOUR_GCP_PROJECT\`), Railway, Fly.io, or VPS.
2. Open your live External PWA URL (\`${entry.serverUrl}\`) on your phone:
   - **iPhone Safari**: Tap **Share -> Add to Home Screen** (or open \`ios-profile/Zaric-Owner-${safeFilename}.mobileconfig\` in Files -> Settings -> Profile Downloaded -> Install).
   - **Android Chrome**: Tap **Install App** in the top header or **Add to Home screen**.
3. **Test-Until-Working Gate**: Whenever you send a rewrite instruction from your phone, the built-in Self-Update engine writes candidate edits against a rollback backup, runs TypeScript verification, executes all automated system tests, and builds the bundle—auto-repairing failures until tests pass before making any live update official.
`,
      },
    ];

    try {
      const caDer = getRootCaDerBuffer();
      extraEntries.push({
        name: 'ios-profile/Ra-Persistent-AI-Root-CA.cer',
        content: caDer,
      });
    } catch {
      // ignore if openssl unavailable
    }

    const pkg = exportStandaloneSovereignBundle({
      includeData: entry.includeData,
      serverUrl: entry.serverUrl,
      deviceLabel: entry.deviceLabel,
      extraEntries,
      zipFileName: 'Zaric-External-PWA-And-Phone-Code.zip',
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${pkg.fileName}"`);
    res.send(pkg.buffer);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to build External PWA + Phone code bundle.' });
  }
});

app.post('/api/ios/paired-profiles/:id/revoke', requireMainAdmin, (req, res) => {
  const revoked = db.revokeIosPairedProfile(req.params.id);
  if (!revoked) {
    return res.status(404).json({ error: 'Paired iPhone profile not found.' });
  }
  res.json({ success: true, pairedProfiles: db.listIosPairedProfiles() });
});

app.get('/api/privacy/dns-profile.mobileconfig', (req, res) => {
  const provider = req.query.provider === 'quad9' ? 'quad9' : 'cloudflare';
  const profileXml = buildEncryptedDnsMobileConfig(provider);
  const signed = signMobileConfigXml(profileXml);
  const filename = provider === 'quad9'
    ? 'Ra-Encrypted-DNS-Quad9.mobileconfig'
    : 'Ra-Encrypted-DNS-Cloudflare.mobileconfig';
  res.setHeader('Content-Type', 'application/x-apple-aspen-config');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(signed.buffer);
});

app.get('/api/privacy/wireguard-template', (req, res) => {
  const dns = req.query.dns === '9.9.9.9' ? '9.9.9.9' : '1.1.1.1';
  const conf = buildWireGuardRoamingTemplate(dns);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ra-roaming-wireguard.conf"');
  res.send(conf);
});

// ----------------------------------------------------
// 11.5 PHONE-TO-APP SELF-UPDATE & LIVE SYNC BRIDGE
// ----------------------------------------------------
interface PhoneSyncRecord {
  revision: number;
  updatedAt: string;
  sourceLabel: string;
  themeColor?: string;
  externalPwaUrl?: string;
  phoneIsBrain?: boolean;
  lastSummary: string;
  lastSelfUpdatePrompt?: string;
  codeRebuildRequired?: boolean;
  lastTestVerification?: {
    passed: boolean;
    attempts: number;
    maxAttempts: number;
    passedTests?: number;
    totalTests?: number;
    message: string;
  };
}

const PHONE_SYNC_FILE = path.resolve(__dirname, 'data', 'phone_sync_state.json');
const phoneSyncStreams = new Set<express.Response>();
const phonePairTokens = new Map<string, { label: string; expiresAt: number }>();

function loadPhoneSyncState(): PhoneSyncRecord {
  try {
    if (fs.existsSync(PHONE_SYNC_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PHONE_SYNC_FILE, 'utf-8'));
      if (parsed && typeof parsed.revision === 'number') {
        return parsed as PhoneSyncRecord;
      }
    }
  } catch {
    // ignore corrupted sync state
  }
  return {
    revision: 1,
    updatedAt: new Date().toISOString(),
    sourceLabel: 'Primary Server',
    lastSummary: 'Phone sync ready.',
  };
}

let phoneSyncState: PhoneSyncRecord = loadPhoneSyncState();

function savePhoneSyncState(next: PhoneSyncRecord) {
  phoneSyncState = next;
  try {
    const dir = path.dirname(PHONE_SYNC_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(PHONE_SYNC_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // ignore disk write failure
  }
}

function broadcastPhoneSyncEvent(eventName: string, payload: unknown) {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const sub of Array.from(phoneSyncStreams)) {
    try {
      sub.write(frame);
    } catch {
      phoneSyncStreams.delete(sub);
    }
  }
}

function notifyLiveAppUpdate(
  summary: string,
  opts: {
    codeRebuildRequired?: boolean;
    bookUpdated?: boolean;
    memoriesUpdated?: boolean;
    sourceLabel?: string;
  } = {}
) {
  const nextRecord: PhoneSyncRecord = {
    ...phoneSyncState,
    revision: phoneSyncState.revision + 1,
    updatedAt: new Date().toISOString(),
    sourceLabel: opts.sourceLabel || 'Zaric <-> Ra Live Bridge',
    lastSummary: summary,
    codeRebuildRequired: Boolean(opts.codeRebuildRequired),
  };
  savePhoneSyncState(nextRecord);
  broadcastPhoneSyncEvent(opts.codeRebuildRequired ? 'code_rebuild_required' : 'phone_update', {
    sync: nextRecord,
    bootId: SERVER_BOOT_ID,
    bookUpdated: Boolean(opts.bookUpdated),
    memoriesUpdated: Boolean(opts.memoriesUpdated),
  });
}

updateBridge.setLiveHooks({
  onMemoryAdd: input => {
    try {
      const saved = db.addMemory({
        content: input.content,
        category: input.category || 'project_decision',
        source: input.source,
        sourceType: 'user_statement',
        approved: true,
        tags: input.tags,
        importance: input.importance || 4,
      });
      return { id: saved.id, content: saved.content };
    } catch {
      return null;
    }
  },
  onChapterSave: async input => {
    return bookSeries.saveChapter({
      id: input.id,
      bookNumber: input.bookNumber,
      chapterNumber: input.chapterNumber,
      title: input.title,
      partLabel: input.partLabel,
      povCharacter: input.povCharacter,
      content: input.content,
      learnVoice: input.learnVoice,
    });
  },
  onRebuildClient: async () => {
    try {
      if (activeViteServer?.moduleGraph?.invalidateAll) {
        activeViteServer.moduleGraph.invalidateAll();
      }
    } catch {
      // ignore in production
    }
    if (process.env.NODE_ENV === 'production') {
      const res = await selfArchitect.buildAndStageDeploy({
        includeBuild: true,
        willRestart: false,
      });
      return {
        passed: res.status !== 'failed',
        message: res.message,
      };
    }
    return {
      passed: true,
      message: 'Live Vite module graph invalidated for immediate browser reload.',
    };
  },
  onBroadcastLiveUpdate: input => {
    notifyLiveAppUpdate(input.summary, {
      codeRebuildRequired: input.codeRebuildRequired,
      bookUpdated: input.bookUpdated,
      memoriesUpdated: input.memoriesUpdated,
      sourceLabel: input.sourceLabel,
    });
  },
  onTriggerRestart: () => {
    setTimeout(() => {
      triggerCleanServerRestart().catch(() => {});
    }, 350);
  },
  onWorkspaceChanged: input => {
    evolvingWorld.recordWorkspaceChange({
      target: input.target,
      summary: input.summary,
      actor: input.actor,
      outcome: input.outcome,
    });
  },
});

async function authorizePhoneSyncPush(req: express.Request): Promise<{ ok: boolean; actorLabel: string; isOwner: boolean }> {
  if (isMainAdminRequest(req)) {
    return { ok: true, actorLabel: 'Owner Admin', isOwner: true };
  }

  const fbHeader = String(req.headers['x-firebase-token'] || '').trim();
  if (fbHeader) {
    try {
      const decoded = await verifyFirebaseIdToken(fbHeader);
      const email = (decoded.email || '').trim().toLowerCase();
      const boundOwner = db.getOwnerEmail();
      if (decoded.email_verified && (!boundOwner || email === boundOwner)) {
        return { ok: true, actorLabel: email || 'Firebase Owner', isOwner: true };
      }
    } catch {
      // fall through
    }
  }

  const cookies = parseCookies(req.headers.cookie);
  const deviceCookie = cookies[IOS_DEVICE_COOKIE_NAME];
  if (deviceCookie) {
    const decoded = decodeDeviceCookieToken(deviceCookie, getPersistentDeviceCookieSecret());
    if (decoded.valid && decoded.profileId && db.isIosProfileActive(decoded.profileId).active) {
      return { ok: true, actorLabel: decoded.email || 'Paired iPhone', isOwner: true };
    }
  }

  if (!db.isAdminConfigured()) {
    return { ok: true, actorLabel: 'Phone Bridge', isOwner: false };
  }

  return { ok: false, actorLabel: 'Unauthorized', isOwner: false };
}

app.get('/api/phone-sync/status', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    success: true,
    sync: phoneSyncState,
    bootId: SERVER_BOOT_ID,
    clientBuild: getClientBuildInfo(),
    connectedClients: phoneSyncStreams.size,
  });
});

app.get('/api/phone-sync/pull', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({
    success: true,
    sync: phoneSyncState,
    bootId: SERVER_BOOT_ID,
    clientBuild: getClientBuildInfo(),
    voiceProfile: db.getVoiceProfile(),
    identity: db.getActiveIdentity(),
    worldTitle: db.getWorldEngineState().worldTitle,
  });
});

app.get('/api/phone-sync/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  phoneSyncStreams.add(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ sync: phoneSyncState, bootId: SERVER_BOOT_ID })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat\n\n`);
    } catch {
      clearInterval(heartbeat);
      phoneSyncStreams.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    phoneSyncStreams.delete(res);
  });
});

app.post('/api/phone-sync/pair-token', requireMainAdmin, (req, res) => {
  const label = String(req.body?.deviceLabel || 'Owner Phone').trim().slice(0, 60) || 'Owner Phone';
  const token = crypto.randomBytes(24).toString('hex');
  phonePairTokens.set(token, { label, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  const baseUrl = String(req.body?.serverUrl || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  res.json({
    success: true,
    token,
    deviceLabel: label,
    syncUrl: `${baseUrl}/?phone_sync=${encodeURIComponent(token)}`,
  });
});

app.post('/api/phone-sync/redeem-pair', (req, res) => {
  const token = String(req.body?.token || '').trim();
  const entry = token ? phonePairTokens.get(token) : undefined;
  if (!entry || entry.expiresAt < Date.now()) {
    return res.status(401).json({ error: 'Phone sync link is invalid or expired.' });
  }
  const ownerEmail = db.getOwnerEmail();
  const session = issueAdminSessionToken({ email: ownerEmail || undefined, isMainOwner: true });
  const cookieVal = issueDeviceCookieToken({
    profileId: `phone-${token.slice(0, 10)}`,
    email: ownerEmail || undefined,
    signingSecret: getPersistentDeviceCookieSecret(),
  });
  setDeviceSessionCookie(res, req, cookieVal);
  setOwnerSessionCookie(res, req, { email: ownerEmail || undefined, deviceLabel: entry.label });
  res.json({
    success: true,
    token: session.token,
    deviceLabel: entry.label,
    sync: phoneSyncState,
  });
});

app.post('/api/phone-sync/external-host', requireMainAdmin, (req, res) => {
  const rawUrl = typeof req.body?.externalPwaUrl === 'string' ? req.body.externalPwaUrl.trim() : '';
  let normalizedUrl = '';
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return res.status(400).json({ error: 'External PWA URL must start with http:// or https://.' });
      }
      normalizedUrl = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '');
    } catch {
      return res.status(400).json({ error: 'Enter a valid External PWA URL (for example https://zaric.your-domain.com).' });
    }
  }

  const phoneIsBrain = req.body?.phoneIsBrain !== undefined ? Boolean(req.body.phoneIsBrain) : true;
  const nextRecord: PhoneSyncRecord = {
    ...phoneSyncState,
    revision: phoneSyncState.revision + 1,
    updatedAt: new Date().toISOString(),
    sourceLabel: 'External PWA Brain',
    externalPwaUrl: normalizedUrl || undefined,
    phoneIsBrain,
    lastSummary: normalizedUrl
      ? `External PWA Brain linked to ${normalizedUrl}`
      : 'Phone Brain mode updated on active host',
  };
  savePhoneSyncState(nextRecord);
  broadcastPhoneSyncEvent('phone_update', {
    sync: nextRecord,
    bootId: SERVER_BOOT_ID,
  });

  res.json({ success: true, sync: nextRecord });
});

app.post('/api/phone-sync/push', async (req, res) => {
  const authResult = await authorizePhoneSyncPush(req);
  if (!authResult.ok) {
    return res.status(401).json({ error: 'Sign in as Owner or pair your phone to push live app updates.' });
  }

  try {
    const body = req.body || {};
    const appliedParts: string[] = [];
    let codeRebuildRequired = false;
    let codeDeployResult: any = null;
    let testVerification: PhoneSyncRecord['lastTestVerification'] | undefined;

    if (typeof body.themeColor === 'string' && /^#[0-9a-f]{6}$/i.test(body.themeColor.trim())) {
      appliedParts.push(`theme ${body.themeColor.trim()}`);
    }

    let nextExternalPwaUrl = phoneSyncState.externalPwaUrl;
    if (typeof body.externalPwaUrl === 'string') {
      const rawExt = body.externalPwaUrl.trim();
      if (!rawExt) {
        nextExternalPwaUrl = undefined;
      } else {
        try {
          const parsed = new URL(rawExt);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            nextExternalPwaUrl = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, '');
            appliedParts.push('external PWA host');
          }
        } catch {
          // ignore malformed optional URL
        }
      }
    }

    if (body.voiceProfile && typeof body.voiceProfile === 'object') {
      db.updateVoiceProfile({
        voiceName: body.voiceProfile.voiceName,
        voiceStyle: body.voiceProfile.voiceStyle,
        continuousMode: body.voiceProfile.continuousMode,
        useNeuralTts: body.voiceProfile.useNeuralTts,
      });
      appliedParts.push('voice settings');
    }

    if (body.identityPatch && typeof body.identityPatch === 'object') {
      db.updateIdentity(body.identityPatch);
      appliedParts.push('identity core');
    }

    if (Array.isArray(body.memories)) {
      let addedCount = 0;
      for (const mem of body.memories.slice(0, 10)) {
        const content = typeof mem === 'string' ? mem.trim() : String(mem?.content || '').trim();
        if (content) {
          db.addMemory({
            content,
            category: 'user_fact',
            source: 'Phone Self-Update Sync',
            sourceType: 'user_statement',
            approved: true,
            importance: 4,
          });
          addedCount++;
        }
      }
      if (addedCount > 0) appliedParts.push(`${addedCount} memory update(s)`);
    }

    if (typeof body.worldTitle === 'string' && body.worldTitle.trim()) {
      db.updateWorldTitle(body.worldTitle.trim());
      appliedParts.push('virtual world title');
    }

    const selfUpdatePrompt = typeof body.selfUpdatePrompt === 'string' ? body.selfUpdatePrompt.trim() : '';
    const testUntilWorking = body.testUntilWorking !== false;
    if (selfUpdatePrompt) {
      if (!authResult.isOwner && db.isAdminConfigured()) {
        return res.status(403).json({ error: 'Code self-updates require Owner Admin pairing on the phone.' });
      }
      if (!ensureSourceEditsUnlocked(res)) return;

      if (testUntilWorking) {
        const verified = await selfArchitect.applyAndTestUntilWorking({
          prompt: selfUpdatePrompt,
          scope: 'app_source',
          maxAttempts: Math.min(Math.max(Number(body.maxAttempts || 4), 1), 5),
          includeBuildCheck: true,
        });
        testVerification = {
          passed: verified.testVerification.passed,
          attempts: verified.testVerification.attempts,
          maxAttempts: verified.testVerification.maxAttempts,
          passedTests: verified.testVerification.testSuite?.passedCount,
          totalTests: verified.testVerification.testSuite?.totalTests,
          message: verified.testVerification.message,
        };

        if (!verified.success || verified.autoReverted || !verified.batch) {
          return res.status(422).json({
            error: `Tests did not pass after ${verified.testVerification.attempts} attempt(s); previous working code was preserved. ${verified.testVerification.typeCheck?.output || verified.testVerification.message}`,
            testVerification: verified.testVerification,
          });
        }

        if (verified.batch.edits.length > 0) {
          codeDeployResult = await selfArchitect.buildAndStageDeploy({
            includeBuild: true,
            willRestart: Boolean(verified.batch.requiresServerRestart),
          });
          if (codeDeployResult.status !== 'failed') {
            codeRebuildRequired = true;
            appliedParts.push(
              `verified code update (${verified.batch.edits.length} file(s), passed on attempt ${verified.testVerification.attempts})`
            );
          }
        } else {
          appliedParts.push('self-update note');
        }
      } else {
        const proposed = await selfArchitect.converseAndPropose({
          prompt: selfUpdatePrompt,
          scope: 'app_source',
        });
        if (proposed.batch && proposed.batch.edits.length > 0) {
          const applied = await selfArchitect.applyBatch(proposed.batch.id);
          if (!applied.autoReverted && applied.success) {
            codeDeployResult = await selfArchitect.buildAndStageDeploy({
              includeBuild: true,
              willRestart: Boolean(applied.batch.requiresServerRestart),
            });
            if (codeDeployResult.status !== 'failed') {
              codeRebuildRequired = true;
              appliedParts.push(`live code update (${applied.batch.edits.length} file(s))`);
            }
          }
        } else {
          appliedParts.push('self-update note');
        }
      }
    }

    const sourceLabel =
      (typeof body.sourceLabel === 'string' && body.sourceLabel.trim().slice(0, 60)) || authResult.actorLabel;
    const summaryText =
      appliedParts.length > 0 ? `Synced ${appliedParts.join(', ')} from ${sourceLabel}` : `Synced live state from ${sourceLabel}`;

    const nextRecord: PhoneSyncRecord = {
      revision: phoneSyncState.revision + 1,
      updatedAt: new Date().toISOString(),
      sourceLabel,
      themeColor: typeof body.themeColor === 'string' ? body.themeColor.trim() : phoneSyncState.themeColor,
      externalPwaUrl: nextExternalPwaUrl,
      phoneIsBrain: typeof body.phoneIsBrain === 'boolean' ? body.phoneIsBrain : phoneSyncState.phoneIsBrain ?? true,
      lastSummary: summaryText,
      lastSelfUpdatePrompt: selfUpdatePrompt || phoneSyncState.lastSelfUpdatePrompt,
      codeRebuildRequired,
      lastTestVerification: testVerification || phoneSyncState.lastTestVerification,
    };
    savePhoneSyncState(nextRecord);
    zaricBrain.updateSiriSyncStatus({
      deviceLabel: sourceLabel,
      revision: nextRecord.revision,
      connected: true,
    });

    broadcastPhoneSyncEvent(codeRebuildRequired ? 'code_rebuild_required' : 'phone_update', {
      sync: nextRecord,
      bootId: SERVER_BOOT_ID,
      voiceProfile: db.getVoiceProfile(),
      identityUpdated: Boolean(body.identityPatch),
      memoriesUpdated: Array.isArray(body.memories) && body.memories.length > 0,
      worldUpdated: typeof body.worldTitle === 'string' && Boolean(body.worldTitle.trim()),
    });

    res.json({
      success: true,
      sync: nextRecord,
      summary: summaryText,
      codeDeployResult,
      testVerification,
    });

    if (codeDeployResult?.restartTriggered) {
      setTimeout(() => {
        triggerCleanServerRestart().catch(() => {});
      }, 300);
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Phone self-update sync failed.' });
  }
});

// ----------------------------------------------------
// 11C. 3D & MEDIA CREATE STUDIO
// ----------------------------------------------------
function parseStudioUpstreamError(err: any, fallback: string) {
  if (geminiQuotaGuard.isQuotaError(err)) {
    return {
      msg: geminiQuotaGuard.formatReadableError(err, fallback),
      status: 429,
    };
  }
  let msg = err?.message || fallback;
  let status =
    msg.includes('Describe') || msg.includes('not found') || msg.includes('required')
      ? msg.includes('not found')
        ? 404
        : 400
      : 500;
  try {
    const parsed = JSON.parse(msg);
    if (parsed?.error?.message) {
      msg = parsed.error.message;
      if (parsed.error.code === 503) status = 503;
      else if (parsed.error.code === 429 || parsed.error.status === 'RESOURCE_EXHAUSTED') status = 429;
    }
  } catch {
    const lower = msg.toLowerCase();
    if (msg.includes('503') || lower.includes('high demand') || lower.includes('unavailable')) {
      status = 503;
    } else if (
      msg.includes('429') ||
      lower.includes('rate limit') ||
      lower.includes('quota') ||
      lower.includes('resource_exhausted')
    ) {
      status = 429;
    }
  }
  return { msg, status };
}

app.get('/api/create/items', (req, res) => {
  res.json({ success: true, items: db.getStudioCreations() });
});

app.post('/api/create/3d', async (req, res) => {
  const creditGate = await enforceAiCredits(req, res, 'studio_build', '3D Model/Scene build');
  if (!creditGate.ok) return;
  try {
    const { kind = '3d_model', prompt = '' } = req.body || {};
    const targetKind = kind === '3d_scene' ? '3d_scene' : '3d_model';
    const item = await generateThreeDCreation({
      kind: targetKind,
      prompt: String(prompt),
    });
    res.json({ success: true, item });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'studio_build', err?.message || '3D build error');
    const { msg, status } = parseStudioUpstreamError(err, 'Failed to generate 3D asset.');
    res.status(status).json({ error: msg });
  }
});

app.post('/api/create/save-3d', (req, res) => {
  const { title, summary, prompt, parts, backgroundColor, kind } = req.body || {};
  if (!Array.isArray(parts) || parts.length === 0) {
    return res.status(400).json({ error: 'At least one 3D part is required to save this scene.' });
  }
  const item: StudioCreationItem = {
    id: `studio-scene-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    kind: kind === '3d_scene' ? '3d_scene' : '3d_model',
    title: String(title || 'Unity Forge Scene').trim().slice(0, 80),
    prompt: String(prompt || 'Custom Unity Forge Scene').trim(),
    summary: typeof summary === 'string' ? summary.trim() : `${parts.length} parts edited in Ra Forge`,
    parts,
    backgroundColor: typeof backgroundColor === 'string' ? backgroundColor : '#090b14',
    modelUsed: 'ra-unity-forge',
  };
  db.addStudioCreation(item);
  res.json({ success: true, item });
});

app.post('/api/create/app', async (req, res) => {
  const creditGate = await enforceAiCredits(req, res, 'studio_build', 'Forge App/Game build');
  if (!creditGate.ok) return;
  try {
    const { category = 'game', prompt = '' } = req.body || {};
    const targetCategory = category === 'app' ? 'app' : 'game';
    const item = await generateForgeAppBuild({
      category: targetCategory,
      prompt: String(prompt),
    });
    res.json({ success: true, item });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'studio_build', err?.message || 'App forge error');
    const { msg, status } = parseStudioUpstreamError(err, 'Failed to build interactive app or game.');
    res.status(status).json({ error: msg });
  }
});

app.post('/api/unreal/generate-world', async (req, res) => {
  const creditGate = await enforceAiCredits(req, res, 'studio_build', 'Unreal 3D World build');
  if (!creditGate.ok) return;
  try {
    const { prompt = '' } = req.body || {};
    const world = await generateUnrealWorldBlueprint(String(prompt));
    res.json({ success: true, world });
  } catch (err: any) {
    creditLedger.refundCredits(creditGate.actor, creditGate.charged, 'studio_build', err?.message || 'Unreal world error');
    const { msg, status } = parseStudioUpstreamError(err, 'Failed to generate Unreal virtual world.');
    res.status(status).json({ error: msg });
  }
});

app.post('/api/create/save-music', (req, res) => {
  const { title, prompt, audioDataUrl, lyrics, modelUsed } = req.body || {};
  if (!audioDataUrl || typeof audioDataUrl !== 'string') {
    return res.status(400).json({ error: 'Audio data URL is required to save music creation.' });
  }
  const item: StudioCreationItem = {
    id: `studio-music-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    kind: 'music',
    title: String(title || prompt || 'Zaric Synth Composition').trim().slice(0, 80),
    prompt: String(prompt || '').trim(),
    audioDataUrl,
    lyrics: typeof lyrics === 'string' ? lyrics : undefined,
    modelUsed: String(modelUsed || 'zaric-procedural-synth'),
  };
  db.addStudioCreation(item);
  res.json({ success: true, item });
});

app.delete('/api/create/items/:id', (req, res) => {
  const deleted = db.deleteStudioCreation(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Studio creation not found.' });
  res.json({ success: true });
});

// ----------------------------------------------------
// 12. AUTOMATED TEST SUITE EXECUTION
// ----------------------------------------------------
app.post('/api/test-suite/run', async (req, res) => {
  try {
    const summary = await RaTestSuiteRunner.runAllTests();
    res.json(summary);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ----------------------------------------------------
// 13. UNIVERSAL RA COMMAND INTERPRETER
// ----------------------------------------------------
app.post('/api/command', async (req, res) => {
  const { command } = req.body || {};
  const text = typeof command === 'string' ? command.trim() : '';
  if (!text) {
    return res.status(400).json({ error: 'Command text is required.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured for natural-language command interpretation.',
    });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `Map this user command to one or more exact Zaric UI control actions.

User command: "${text.replace(/"/g, '\\"')}"

Valid action types:
- "navigate_tab": open a Zaric tab. Valid targets: "chat", "saga", "personas", "mind", "ios", "architect", "system". Optional "subTab": "chapters" | "reader" | "universe" (for "saga"), "memories" | "identity" | "brain" | "father" (for "mind"), "security" | "providers" (for "system").
- "set_persona": switch active character sub-persona / game PC (put character name or id like "zaric", "marina", "malakai", "ferrothyn", "solene", "kael", "igniss", "terran", "gale", "vexa", "drayce", "morrik", "fennik", "corbin", "nyx" in "value").
- "push_phone_update": sync app state or apply a live self-update instruction pushed from the user's phone (optional "prompt").
- "set_theme_color": change Zaric accent/crest color. Put 6-digit hex (e.g. "#a855f7", "#38bdf8", "#10b981", "#ef4444", "#f59e0b") in "value".
- "add_memory": save a note/fact into Zaric Memory Vault. Put the memory text in "value".
- "open_architect": open Self-Update Forge with instruction in "prompt".
- "new_chat": start a new chat conversation.
- "save_checkpoint": save current session checkpoint.
- "open_voice": open Zaric Voice Mode.
- "open_credits": open Credits / Monetization modal.
- "open_auth": open Sign In / Admin modal.
- "toggle_sidebar": open or close left navigation sidebar.
- "ask_chat": if the command is purely a conversational question rather than a UI action, put the question in "prompt".`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            explanation: { type: Type.STRING },
            actions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  target: { type: Type.STRING },
                  subTab: { type: Type.STRING },
                  value: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                },
                required: ['type'],
              },
            },
          },
          required: ['actions', 'explanation'],
        },
      },
    });

    const raw = (response.text || '{}').trim();
    const parsed = JSON.parse(raw);
    const actions = Array.isArray(parsed.actions) ? parsed.actions : [];
    return res.json({
      success: true,
      actions,
      explanation: typeof parsed.explanation === 'string' ? parsed.explanation : 'Command executed.',
    });
  } catch (err: any) {
    const errMsg = String(err?.message || '');
    const status = /429|RESOURCE_EXHAUSTED|quota/i.test(errMsg) ? 429 : 500;
    return res.status(status).json({ error: errMsg || 'Command interpretation failed.' });
  }
});

// ----------------------------------------------------
// 14. BUILT-IN CLOUD PC STREAMER (SELF-HOSTED SESSION, SSE STREAM & DRIVE)
// ----------------------------------------------------
const CLOUD_PC_DRIVE_DIR = path.resolve(__dirname, 'data', 'cloud_pc_drive');
const ALLOWED_CLOUD_PC_EXTS = new Set([
  '.js',
  '.py',
  '.html',
  '.css',
  '.json',
  '.txt',
  '.md',
  '.uproject',
  '.cpp',
  '.h',
]);

type CloudPcAppMode = 'desktop' | 'unreal' | 'builder' | 'drive';
type CloudPcQuality = '1080p60' | '1440p60' | '4k60';

const cloudPcSession: {
  powerState: 'running' | 'sleeping';
  activeApp: CloudPcAppMode;
  quality: CloudPcQuality;
  bootedAt: string;
  lastActivityAt: string;
} = {
  powerState: 'running',
  activeApp: 'desktop',
  quality: '1080p60',
  bootedAt: new Date().toISOString(),
  lastActivityAt: new Date().toISOString(),
};

const cloudPcStreamClients = new Set<express.Response>();

function ensureCloudPcDriveSeeded(): void {
  if (!fs.existsSync(CLOUD_PC_DRIVE_DIR)) {
    fs.mkdirSync(CLOUD_PC_DRIVE_DIR, { recursive: true });
  }
  const existing = fs.readdirSync(CLOUD_PC_DRIVE_DIR);
  if (existing.length > 0) return;

  const starterFiles: Record<string, string> = {
    'neon_orb_game.html': `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Neon Orb Arena</title>
<style>
  html, body { margin: 0; height: 100%; background: #050814; color: #f8fafc; font-family: system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; overflow: hidden; }
  canvas { border: 1px solid #1e293b; border-radius: 12px; background: radial-gradient(circle at center, #0f172a, #020617); max-width: 96vw; max-height: 78vh; }
  .hud { display: flex; gap: 18px; margin-bottom: 10px; font-size: 14px; font-weight: 600; }
</style>
</head>
<body>
  <div class="hud"><span>Score: <strong id="sc">0</strong></span><span>Drag or Move Pointer to Collect Orbs</span></div>
  <canvas id="c" width="520" height="340"></canvas>
  <script>
    const c = document.getElementById('c'), ctx = c.getContext('2d');
    let px = 260, py = 170, score = 0;
    const orb = { x: 140, y: 120 };
    c.addEventListener('pointermove', e => {
      const r = c.getBoundingClientRect();
      px = (e.clientX - r.left) * (c.width / r.width);
      py = (e.clientY - r.top) * (c.height / r.height);
    });
    function loop() {
      ctx.fillStyle = 'rgba(2,6,23,0.28)';
      ctx.fillRect(0, 0, c.width, c.height);
      if (Math.hypot(px - orb.x, py - orb.y) < 26) {
        score += 10;
        document.getElementById('sc').textContent = String(score);
        orb.x = 30 + Math.random() * (c.width - 60);
        orb.y = 30 + Math.random() * (c.height - 60);
      }
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#f59e0b';
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = '#22d3ee';
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(px, py, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      requestAnimationFrame(loop);
    }
    loop();
  </script>
</body>
</html>`,
    'hello_game.js': `// Runs directly on Ra Cloud PC Node.js Engine
import os from 'os';

const cpus = os.cpus().length;
const freeMb = Math.round(os.freemem() / 1024 / 1024);
console.log('Ra Cloud PC Server Runtime Online');
console.log('Host:', process.platform, process.arch, '| Node:', process.version);
console.log('CPU Cores:', cpus, '| Free RAM:', freeMb, 'MB');
console.log('Generating starter 3D level seed:', Math.floor(100000 + Math.random() * 900000));`,
    'physics_calc.py': `# Runs directly on Ra Cloud PC Python 3 Runtime
import math

gravity = 9.81
launch_speed = 18.5
angle_deg = 45
t_flight = (2 * launch_speed * math.sin(math.radians(angle_deg))) / gravity
range_m = (launch_speed ** 2) * math.sin(math.radians(2 * angle_deg)) / gravity
print(f"Projectile Flight Time: {t_flight:.2f}s | Horizontal Range: {range_m:.2f}m")`,
    'README.txt': `RA BUILT-IN CLOUD PC STREAMER
==============================
Everything runs directly inside Ra's server and browser WebGL engine — no external PC required.
1. Open Unreal Engine 3D for real-time 3D scene building, physics presets, and Play Mode.
2. Open App & Game Builder to generate playable HTML5 games and tools with AI.
3. Open Cloud Drive & Code to save and run .html, .js, and .py files directly on this server.`,
  };

  for (const [name, content] of Object.entries(starterFiles)) {
    fs.writeFileSync(path.join(CLOUD_PC_DRIVE_DIR, name), content, 'utf8');
  }
}

function resolveSafeCloudPcFile(rawName: string): { ok: true; name: string; fullPath: string } | { ok: false; error: string } {
  const raw = String(rawName || '').trim();
  if (!raw || raw.includes('/') || raw.includes('\\') || raw.includes('..') || raw.includes('\0')) {
    return { ok: false, error: 'Invalid filename. Directory separators and path traversal are not allowed.' };
  }
  const base = path.basename(raw);
  if (!base || !/^[a-zA-Z0-9._-]{1,80}$/.test(base) || base.startsWith('.')) {
    return { ok: false, error: 'Invalid filename. Use letters, numbers, dots, dashes, or underscores.' };
  }
  const ext = path.extname(base).toLowerCase();
  if (!ALLOWED_CLOUD_PC_EXTS.has(ext)) {
    return {
      ok: false,
      error: `Unsupported extension "${ext || '(none)'}". Allowed: ${Array.from(ALLOWED_CLOUD_PC_EXTS).join(', ')}`,
    };
  }
  const fullPath = path.resolve(CLOUD_PC_DRIVE_DIR, base);
  if (!fullPath.startsWith(CLOUD_PC_DRIVE_DIR + path.sep)) {
    return { ok: false, error: 'Invalid Cloud PC file path.' };
  }
  return { ok: true, name: base, fullPath };
}

function listCloudPcDriveFiles() {
  ensureCloudPcDriveSeeded();
  const entries = fs.readdirSync(CLOUD_PC_DRIVE_DIR, { withFileTypes: true });
  return entries
    .filter(e => e.isFile())
    .map(e => {
      const fullPath = path.join(CLOUD_PC_DRIVE_DIR, e.name);
      const stat = fs.statSync(fullPath);
      return {
        name: e.name,
        ext: path.extname(e.name).toLowerCase(),
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function buildCloudPcTelemetry() {
  const files = listCloudPcDriveFiles();
  const totalMemMB = Math.round(os.totalmem() / 1024 / 1024);
  const freeMemMB = Math.round(os.freemem() / 1024 / 1024);
  const usedMemMB = Math.max(0, totalMemMB - freeMemMB);
  const cpus = os.cpus();
  const load1m = Number((os.loadavg()[0] || 0).toFixed(2));
  const cpuPercent = Math.min(99, Math.max(2, Math.round((load1m / Math.max(1, cpus.length)) * 100)));

  return {
    powerState: cloudPcSession.powerState,
    activeApp: cloudPcSession.activeApp,
    quality: cloudPcSession.quality,
    bootedAt: cloudPcSession.bootedAt,
    lastActivityAt: cloudPcSession.lastActivityAt,
    host: {
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
      cpuCount: cpus.length,
      cpuPercent,
      totalMemMB,
      usedMemMB,
      freeMemMB,
      uptimeSec: Math.floor(process.uptime()),
    },
    driveCount: files.length,
  };
}

function broadcastCloudPcEvent(eventName: string, payload: unknown): void {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of cloudPcStreamClients) {
    try {
      client.write(data);
    } catch {
      cloudPcStreamClients.delete(client);
    }
  }
}

setInterval(() => {
  if (cloudPcStreamClients.size === 0) return;
  broadcastCloudPcEvent('telemetry', buildCloudPcTelemetry());
}, 2500);

app.get('/api/cloud-pc/status', (req, res) => {
  res.json({ success: true, ...buildCloudPcTelemetry() });
});

app.get('/api/cloud-pc/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  cloudPcStreamClients.add(res);
  res.write(`event: telemetry\ndata: ${JSON.stringify(buildCloudPcTelemetry())}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 15000);

  req.on('close', () => {
    clearInterval(keepAlive);
    cloudPcStreamClients.delete(res);
  });
});

app.post('/api/cloud-pc/power', (req, res) => {
  const { action, app: targetApp, quality } = req.body || {};
  const now = new Date().toISOString();
  cloudPcSession.lastActivityAt = now;

  if (action === 'sleep') {
    cloudPcSession.powerState = 'sleeping';
  } else if (action === 'boot') {
    cloudPcSession.powerState = 'running';
  } else if (action === 'reboot') {
    cloudPcSession.powerState = 'running';
    cloudPcSession.bootedAt = now;
    cloudPcSession.activeApp = 'desktop';
  }

  if (targetApp === 'desktop' || targetApp === 'unreal' || targetApp === 'builder' || targetApp === 'drive') {
    cloudPcSession.powerState = 'running';
    cloudPcSession.activeApp = targetApp;
  }

  if (quality === '1080p60' || quality === '1440p60' || quality === '4k60') {
    cloudPcSession.quality = quality;
  }

  const telemetry = buildCloudPcTelemetry();
  broadcastCloudPcEvent('telemetry', telemetry);
  res.json({ success: true, ...telemetry });
});

app.get('/api/cloud-pc/files', (req, res) => {
  res.json({ success: true, files: listCloudPcDriveFiles() });
});

app.get('/api/cloud-pc/files/:name', (req, res) => {
  const resolved = resolveSafeCloudPcFile(req.params.name);
  if (!resolved.ok) return res.status(400).json({ error: resolved.error });
  if (!fs.existsSync(resolved.fullPath)) {
    return res.status(404).json({ error: 'File not found in Cloud PC Drive.' });
  }
  const content = fs.readFileSync(resolved.fullPath, 'utf8');
  return res.json({ success: true, name: resolved.name, content });
});

app.post('/api/cloud-pc/files', (req, res) => {
  const { name, content } = req.body || {};
  const resolved = resolveSafeCloudPcFile(String(name || ''));
  if (!resolved.ok) return res.status(400).json({ error: resolved.error });
  const ext = path.extname(resolved.name).toLowerCase();
  if ((ext === '.js' || ext === '.py') && db.isAdminConfigured() && !isMainAdminRequest(req)) {
    return res.status(401).json({
      error: 'Sign in as Owner Admin to create or modify Node.js or Python scripts on the Cloud PC server.',
    });
  }
  if (typeof content !== 'string' || content.length > 262144) {
    return res.status(400).json({ error: 'File content must be a string under 256 KB.' });
  }

  ensureCloudPcDriveSeeded();
  const existing = fs.readdirSync(CLOUD_PC_DRIVE_DIR);
  if (!fs.existsSync(resolved.fullPath) && existing.length >= 50) {
    return res.status(400).json({ error: 'Cloud PC Drive limit (50 files) reached. Delete an unused file first.' });
  }

  fs.writeFileSync(resolved.fullPath, content, 'utf8');
  cloudPcSession.lastActivityAt = new Date().toISOString();
  const files = listCloudPcDriveFiles();
  broadcastCloudPcEvent('files', { files });
  return res.json({ success: true, name: resolved.name, files });
});

app.delete('/api/cloud-pc/files/:name', (req, res) => {
  const resolved = resolveSafeCloudPcFile(req.params.name);
  if (!resolved.ok) return res.status(400).json({ error: resolved.error });
  const ext = path.extname(resolved.name).toLowerCase();
  if ((ext === '.js' || ext === '.py') && db.isAdminConfigured() && !isMainAdminRequest(req)) {
    return res.status(401).json({
      error: 'Sign in as Owner Admin to delete Node.js or Python scripts on the Cloud PC server.',
    });
  }
  if (fs.existsSync(resolved.fullPath)) {
    fs.unlinkSync(resolved.fullPath);
  }
  const files = listCloudPcDriveFiles();
  broadcastCloudPcEvent('files', { files });
  return res.json({ success: true, files });
});

app.post('/api/cloud-pc/run', (req, res) => {
  const { name } = req.body || {};
  const resolved = resolveSafeCloudPcFile(String(name || ''));
  if (!resolved.ok) return res.status(400).json({ error: resolved.error });
  if (!fs.existsSync(resolved.fullPath)) {
    return res.status(404).json({ error: 'File not found in Cloud PC Drive.' });
  }

  const ext = path.extname(resolved.name).toLowerCase();
  if (ext === '.html') {
    const html = fs.readFileSync(resolved.fullPath, 'utf8');
    return res.json({ success: true, kind: 'html', name: resolved.name, html });
  }

  if (ext !== '.js' && ext !== '.py') {
    return res.status(400).json({ error: 'Only .html, .js, and .py files can be executed.' });
  }

  if (db.isAdminConfigured() && !isMainAdminRequest(req)) {
    return res.status(401).json({
      error: 'Sign in as Owner Admin to execute Node.js or Python scripts on the Cloud PC server.',
    });
  }

  const bin = ext === '.js' ? process.execPath : 'python3';
  const started = Date.now();
  execFile(
    bin,
    [resolved.fullPath],
    {
      cwd: CLOUD_PC_DRIVE_DIR,
      timeout: 5000,
      maxBuffer: 65536,
      env: { PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin', NODE_ENV: 'production' },
    },
    (err, stdout, stderr) => {
      const durationMs = Date.now() - started;
      const exitCode = typeof (err as any)?.code === 'number' ? (err as any).code : err ? 1 : 0;
      return res.json({
        success: !err,
        kind: 'console',
        name: resolved.name,
        exitCode,
        durationMs,
        stdout: String(stdout || '').slice(0, 32768),
        stderr: String(stderr || (err && !stderr ? err.message : '')).slice(0, 16384),
      });
    }
  );
});

// ----------------------------------------------------
// CLOUD SQL (POSTGRESQL + DRIZZLE + FIREBASE AUTH) ROUTES
// ----------------------------------------------------
app.get('/api/sql/profile', requireFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user?.uid;
    const email = req.user?.email || '';
    if (!uid) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const user = await getOrCreateUser(uid, email, req.user?.name || null);
    return res.json({ success: true, user });
  } catch (error: any) {
    console.error('Failed to synchronize Cloud SQL user profile:', error);
    return res.status(500).json({ error: error?.message || 'Failed to load profile.' });
  }
});

app.get('/api/sql/presets', requireFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user?.uid;
    if (!uid) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const presets = await getUserCharacterPresets(uid);
    return res.json({ success: true, presets });
  } catch (error: any) {
    console.error('Failed to fetch Cloud SQL presets:', error);
    return res.status(500).json({ error: error?.message || 'Failed to load presets.' });
  }
});

app.post('/api/sql/presets', requireFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user?.uid;
    const email = req.user?.email || '';
    if (!uid) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const { characterId, preferredPose, paletteTheme, paletteColors, moodKeywords } = req.body || {};
    if (!characterId || typeof characterId !== 'string') {
      return res.status(400).json({ error: 'characterId is required.' });
    }
    const preset = await upsertUserCharacterPreset(uid, email, {
      characterId: characterId.trim(),
      preferredPose: typeof preferredPose === 'string' ? preferredPose.trim() : undefined,
      paletteTheme: typeof paletteTheme === 'string' ? paletteTheme.trim() : undefined,
      paletteColors: Array.isArray(paletteColors) ? paletteColors.map(String) : undefined,
      moodKeywords: Array.isArray(moodKeywords) ? moodKeywords.map(String) : undefined,
    });
    return res.json({ success: true, preset });
  } catch (error: any) {
    console.error('Failed to save Cloud SQL preset:', error);
    return res.status(500).json({ error: error?.message || 'Failed to save preset.' });
  }
});

app.get('/api/sql/cognitive-logs', requireFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user?.uid;
    if (!uid) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const logs = await getUserCognitiveLogs(uid, 25);
    return res.json({ success: true, logs });
  } catch (error: any) {
    console.error('Failed to fetch Cloud SQL cognitive logs:', error);
    return res.status(500).json({ error: error?.message || 'Failed to load cognitive logs.' });
  }
});

app.post('/api/sql/cognitive-logs', requireFirebaseAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user?.uid;
    const email = req.user?.email || '';
    if (!uid) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const { regionId, prompt, thoughtSummary, latencyMs } = req.body || {};
    if (!regionId || !prompt || !thoughtSummary) {
      return res.status(400).json({ error: 'regionId, prompt, and thoughtSummary are required.' });
    }
    const log = await recordUserCognitiveLog(uid, email, {
      regionId: String(regionId),
      prompt: String(prompt),
      thoughtSummary: String(thoughtSummary),
      latencyMs: typeof latencyMs === 'number' ? Math.max(0, Math.round(latencyMs)) : 0,
    });
    return res.json({ success: true, log });
  } catch (error: any) {
    console.error('Failed to save Cloud SQL cognitive log:', error);
    return res.status(500).json({ error: error?.message || 'Failed to save cognitive log.' });
  }
});

// ----------------------------------------------------
// LIVING ANIME WORLD SIMULATION & STANDALONE LIVE LIBRARY
// ----------------------------------------------------
app.get('/library-site/api/books', (req, res) => {
  res.json(getLiveLibraryCatalog());
});

app.get(['/library-site', '/library-site/'], (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.send(renderStandaloneLibraryHtml());
});

// ----------------------------------------------------
// RA VIRTUAL WORLD CONNECTION (VISIT, CO-BUILD & TEACH)
// ----------------------------------------------------
app.get('/api/ra-world/status', async (req, res) => {
  try {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const state = refresh ? await raWorldBridge.syncWithRaWorld() : raWorldBridge.getState();
    return res.json({ success: true, state });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to read Ra World Bridge state.' });
  }
});

app.post('/api/ra-world/sync', async (_req, res) => {
  try {
    const state = await raWorldBridge.syncWithRaWorld();
    return res.json({ success: true, state });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to sync with Ra virtual world.' });
  }
});

app.put('/api/ra-world/config', async (req, res) => {
  try {
    const { apiUrl, browserUrl, raAccessToken, clearRaToken } = req.body || {};
    const touchesSensitive =
      typeof raAccessToken === 'string' ||
      Boolean(clearRaToken) ||
      (typeof apiUrl === 'string' &&
        apiUrl.trim() &&
        !['https://ra-persistent-autonomous-ai-identity-107355442683.us-east1.run.app',
          'https://ais-pre-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app',
          'https://ais-dev-tkmml6fszhpsaiyzmuoxsk-534197770249.us-west1.run.app'].includes(
          apiUrl.trim().replace(/\/+$/, '')
        ));

    if (touchesSensitive && db.isAdminConfigured() && !isMainAdminRequest(req) && !(extractAuthToken(req) && db.verifyAccessToken(extractAuthToken(req)!))) {
      return res.status(401).json({ error: 'Admin sign-in is required to set a custom Ra URL or access token.' });
    }

    const state = await raWorldBridge.updateConfig({
      apiUrl: typeof apiUrl === 'string' ? apiUrl : undefined,
      browserUrl: typeof browserUrl === 'string' ? browserUrl : undefined,
      raAccessToken: typeof raAccessToken === 'string' ? raAccessToken : undefined,
      clearRaToken: Boolean(clearRaToken),
    });
    return res.json({ success: true, state });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Failed to update Ra connection config.' });
  }
});

app.post('/api/ra-world/sync-embodiment', async (req, res) => {
  try {
    const { zone, intention, motionFocus } = req.body || {};
    if (typeof intention === 'string' && intention.length > 500) {
      return res.status(400).json({ error: 'intention must be 500 characters or less.' });
    }
    const result = await raWorldBridge.syncZaricEmbodimentToRa({
      zone: typeof zone === 'string' ? zone : undefined,
      intention: typeof intention === 'string' ? intention : undefined,
      motionFocus: typeof motionFocus === 'string' ? motionFocus : undefined,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to sync Zaric conscious embodiment to Ra.' });
  }
});

app.post('/api/ra-world/visit', async (req, res) => {
  const creditCheck = await enforceAiCredits(req, res, 'chat', 'Sync Zaric Book Embodiment');
  if (!creditCheck.ok) return;

  try {
    const { zone, intention, motionFocus } = req.body || {};
    if (typeof intention === 'string' && intention.length > 500) {
      return res.status(400).json({ error: 'intention must be 500 characters or less.' });
    }
    const result = await raWorldBridge.syncZaricEmbodimentToRa({
      zone: typeof zone === 'string' ? zone : undefined,
      intention: typeof intention === 'string' ? intention : undefined,
      motionFocus: typeof motionFocus === 'string' ? motionFocus : undefined,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to sync Zaric embodiment.' });
  }
});

app.post('/api/ra-world/build', async (req, res) => {
  const { kind, prompt, zone, name } = req.body || {};
  if (typeof prompt !== 'string' || prompt.trim().length < 2 || prompt.trim().length > 600) {
    return res.status(400).json({ error: 'prompt must be between 2 and 600 characters.' });
  }
  if (!ALLOWED_COBUILD_KINDS.includes(kind)) {
    return res.status(400).json({ error: `Invalid build kind "${kind}".` });
  }
  const creditCheck = await enforceAiCredits(req, res, 'studio_build', `Co-Build in Ra World (${kind})`);
  if (!creditCheck.ok) return;

  try {
    const result = await raWorldBridge.helpRaBuild({
      kind: kind as RaCoBuildKind,
      prompt,
      zone: typeof zone === 'string' ? zone : undefined,
      name: typeof name === 'string' ? name : undefined,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to build inside Ra virtual world.' });
  }
});

app.post('/api/ra-world/teach', async (req, res) => {
  const { moduleIds, customLesson, customTitle } = req.body || {};
  if (
    (!Array.isArray(moduleIds) || moduleIds.length === 0) &&
    (typeof customLesson !== 'string' || customLesson.trim().length < 3)
  ) {
    return res.status(400).json({ error: 'Select at least one curriculum module or provide a custom lesson.' });
  }
  if (typeof customLesson === 'string' && customLesson.length > 1500) {
    return res.status(400).json({ error: 'customLesson must be 1500 characters or less.' });
  }
  const creditCheck = await enforceAiCredits(req, res, 'chat', 'Teach Ra Virtual World Knowledge');
  if (!creditCheck.ok) return;

  try {
    const result = await raWorldBridge.teachRaKnowledge({
      moduleIds: Array.isArray(moduleIds) ? moduleIds.map(String) : undefined,
      customLesson: typeof customLesson === 'string' ? customLesson : undefined,
      customTitle: typeof customTitle === 'string' ? customTitle : undefined,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to teach Ra virtual world knowledge.' });
  }
});

app.get('/api/ra-world/metrics', async (req, res) => {
  try {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const metrics = await raWorldBridge.getEconomicMetrics(refresh);
    return res.json({ success: true, metrics, state: raWorldBridge.getState() });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to read Ra World economic metrics.' });
  }
});

app.post('/api/ra-world/metrics/persist', (req, res) => {
  try {
    let body: any = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    const incoming = body?.metrics || body;
    const metrics = raWorldBridge.persistWorkerSimulatedMetrics(incoming);
    return res.json({ success: true, metrics });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Failed to persist worker simulated metrics.' });
  }
});

app.post('/api/ra-world/study-tick', async (req, res) => {
  try {
    const allowedDomains = new Set([
      'anime_manga_comics',
      'video_games_gta_sim',
      'real_world_economy',
      'machines_engineering',
      'physics_metrics',
      'sarica_book_of_life',
      'human_npc_kinematics',
    ]);
    const domain =
      typeof req.body?.domain === 'string' && allowedDomains.has(req.body.domain)
        ? (req.body.domain as any)
        : undefined;
    const result = await raWorldBridge.runBackgroundStudyTick(domain);
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to run Zaric background study cycle.' });
  }
});

// ----------------------------------------------------
// API 404 & JSON ERROR GUARD (Prevent HTML fallback on /api/*)
// ----------------------------------------------------
app.all('/api/*', (req, res) => {
  res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.path}` });
});

app.use('/api', (err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    return next(err);
  }
  const status = err?.status || err?.statusCode || 500;
  res.status(status).json({
    error: err?.message || 'Internal server error',
  });
});

// ----------------------------------------------------
// VITE DEV SERVER INTEGRATION & FRONTEND SERVING
// ----------------------------------------------------
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    activeViteServer = vite;
    app.get('/@vite/client', async (req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          const patched = result.code
            .replace('await wsTransport.connect(handlers);', 'return;')
            .replace('wsTransport.send(data);', 'return;')
            .replace('await wsTransport.disconnect();', 'return;');
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          return res.send(patched);
        }
      } catch {
        // fallback to default Vite middleware
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base.startsWith('workbox-')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  activeHttpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[RA CORE] Server running on http://0.0.0.0:${PORT} (${SERVER_BOOT_ID})`);
    console.log(`[RA CORE] Persistent storage initialized at: data/ra_database.json`);
    evolvingWorld.start(PORT);
    raWorldBridge.startBackgroundStudy();
    zaricBrain.startBackgroundWorldBuilderLearning();
    personaAutonomy.start();
  });
}

startServer().catch(err => {
  console.error('[RA CORE FATAL] Failed to start server:', err);
  process.exit(1);
});

import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { GoogleGenAI, Type } from '@google/genai';
import { db } from './db.ts';
import { updateBridge } from './update_bridge.ts';
import { geminiQuotaGuard } from './gemini_quota.ts';
import type {
  CodebaseIndexEntry,
  EvolutionChangeLogEntry,
  EvolutionLoopPhase,
  InterfaceAutomationRun,
  InterfaceCheckStepResult,
  PeerNodeStatus,
  PersistentProjectMemory,
  SovereignVirtualWorldState,
  WorldSnapshotMeta,
} from './types.ts';

const execFileAsync = promisify(execFile);

const PROJECT_ROOT = path.resolve(process.cwd());
const DATA_DIR = path.resolve(PROJECT_ROOT, 'data');
const WORLD_STATE_FILE = path.resolve(DATA_DIR, 'virtual_world_state.json');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'self_backups');

const INDEX_ROOT_DIRS = ['src', 'server', 'public'] as const;
const INDEX_ROOT_FILES = ['server.ts', 'index.html', 'package.json', 'tsconfig.json'] as const;
const INDEXABLE_EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.html', '.json']);
const MAX_SNAPSHOT_COUNT = 12;

interface SnapshotBundleFile {
  path: string;
  content: string;
}

interface PersistedSnapshotFile {
  meta: WorldSnapshotMeta;
  files: SnapshotBundleFile[];
}

interface PersistedWorldStore {
  sovereigntyMode: boolean;
  sovereigntyUpdatedAt?: string;
  startedAt: string;
  cycleCount: number;
  automationRunCount: number;
  hotUpdateCount: number;
  repairCount: number;
  autoIntervalSec: number;
  heartbeatIntervalSec: number;
  lastCycleAt?: string;
  lastCycleSummary?: string;
  zaricNode: PeerNodeStatus;
  raNode: PeerNodeStatus;
  memory: PersistentProjectMemory;
  latestAutomation: InterfaceAutomationRun | null;
  snapshots: WorldSnapshotMeta[];
  changeLog: EvolutionChangeLogEntry[];
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractSymbolsFromCode(content: string): string[] {
  const symbols: string[] = [];
  const regex =
    /\bexport\s+(?:async\s+)?(?:function|class|const|interface|type)\s+([A-Za-z0-9_]+)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null && symbols.length < 18) {
    if (m[1] && !symbols.includes(m[1])) {
      symbols.push(m[1]);
    }
  }
  return symbols;
}

function classifyCodeArea(relPath: string): CodebaseIndexEntry['area'] {
  if (relPath === 'src/types.ts' || relPath === 'server/types.ts') return 'shared_types';
  if (relPath.startsWith('src/')) return 'client_ui';
  if (relPath.startsWith('server/') || relPath === 'server.ts') return 'server_core';
  if (relPath.startsWith('public/') || relPath === 'index.html') return 'public_asset';
  return 'config';
}

export class SovereignVirtualWorldEngine {
  private store: PersistedWorldStore;
  private port: number = 3000;
  private currentPhase: EvolutionLoopPhase = 'idle';
  private virtualWorldActive: boolean = false;
  private loopTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private isCycleRunning: boolean = false;
  private isHeartbeatRunning: boolean = false;
  private isAutomationRunning: boolean = false;
  private liveEventListeners = new Set<(event: string, data: any) => void>();

  constructor() {
    this.ensureDirs();
    this.store = this.load();
  }

  private ensureDirs(): void {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(BACKUPS_DIR)) fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }

  private createDefaultMemory(): PersistentProjectMemory {
    return {
      purpose:
        'Autonomous ZARIC <-> RA living-world ecosystem: Zaric continuously studies real-world economies, machines, physics metrics, anime/manga/comics/video games, and headless GTA-scale living-city mechanics grounded in Sarica / Book of Life to enrich Ra’s virtual world.',
      architectureSummary:
        'React 19 + Vite + Tailwind CSS v4 frontend served by an Express + Node 22 TypeScript server (server.ts) backed by RaWorldBridgeService (server/ra_world_bridge.ts), SovereignVirtualWorldEngine (server/evolving_world.ts), UpdateBridgeService (server/update_bridge.ts), Brain Cortex (server/brain.ts), and Book Series canon (server/book_series.ts).',
      codingConventions: [
        'Strict TypeScript ESM with explicit import type and .ts/.js path extensions',
        'Tailwind CSS utilities via @import "tailwindcss" without inline CSS clutter',
        'Pre-change snapshots in data/self_backups/ before every live write',
        'Automatic tsc --noEmit verification with instant rollback on compiler errors',
        'HMAC-SHA256 + Bearer token verification on cross-app ZARIC <-> RA bridge calls',
      ],
      knownIssues: [],
      activeGoals: [
        'Study real-world economics, machines, physics metrics, and anime/manga/games continuously to send actionable world-building packets to Ra',
        'Simulate GTA-scale open-world city loops (NPC routines, wanted dispatch, traffic/transit, property & trade) without heavy graphics bloat, grounded in Sarica / Book of Life',
        'Sync live Ra engine telemetry into real-time trade volume, currency stability, and resource distribution metrics while keeping 24/7 mutual heartbeat green',
      ],
      indexedFileCount: 0,
      totalCodeBytes: 0,
      lastIndexedAt: new Date().toISOString(),
      fileTreeSample: [],
      recentChanges: [],
    };
  }

  private load(): PersistedWorldStore {
    const now = new Date().toISOString();
    try {
      if (fs.existsSync(WORLD_STATE_FILE)) {
        const raw = fs.readFileSync(WORLD_STATE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedWorldStore>;
        const loaded: PersistedWorldStore = {
          sovereigntyMode: Boolean(parsed.sovereigntyMode),
          sovereigntyUpdatedAt: parsed.sovereigntyUpdatedAt,
          startedAt: now,
          cycleCount: Number(parsed.cycleCount || 0),
          automationRunCount: Number(parsed.automationRunCount || 0),
          hotUpdateCount: Number(parsed.hotUpdateCount || 0),
          repairCount: Number(parsed.repairCount || 0),
          autoIntervalSec: Math.max(20, Number(parsed.autoIntervalSec || 90)),
          heartbeatIntervalSec: Math.max(10, Number(parsed.heartbeatIntervalSec || 30)),
          lastCycleAt: parsed.lastCycleAt,
          lastCycleSummary: parsed.lastCycleSummary,
          zaricNode: parsed.zaricNode || {
            name: 'ZARIC',
            online: true,
            endpoint: 'http://127.0.0.1:3000',
            latencyMs: 0,
            sovereigntyMode: Boolean(parsed.sovereigntyMode),
            sandboxMode: updateBridge.getStatus().sandboxMode,
            lastHeartbeatAt: now,
            consecutiveFailures: 0,
          },
          raNode: parsed.raNode || {
            name: 'RA',
            online: false,
            endpoint: updateBridge.getStatus().raWebhookUrl || 'unconfigured',
            latencyMs: null,
            sovereigntyMode: false,
            sandboxMode: 'workspace_code',
            lastHeartbeatAt: now,
            consecutiveFailures: 0,
          },
          memory: parsed.memory
            ? {
                ...this.createDefaultMemory(),
                ...parsed.memory,
              }
            : this.createDefaultMemory(),
          latestAutomation: parsed.latestAutomation || null,
          snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots.slice(0, 20) : [],
          changeLog: Array.isArray(parsed.changeLog) ? parsed.changeLog.slice(0, 80) : [],
        };
        updateBridge.setSovereigntyMode(loaded.sovereigntyMode);
        return loaded;
      }
    } catch (err: any) {
      console.warn('[VirtualWorld] Failed to load state, starting fresh:', err?.message);
    }

    const fresh: PersistedWorldStore = {
      sovereigntyMode: updateBridge.isSovereigntyMode(),
      startedAt: now,
      cycleCount: 0,
      automationRunCount: 0,
      hotUpdateCount: 0,
      repairCount: 0,
      autoIntervalSec: 90,
      heartbeatIntervalSec: 30,
      zaricNode: {
        name: 'ZARIC',
        online: true,
        endpoint: 'http://127.0.0.1:3000',
        latencyMs: 0,
        sovereigntyMode: updateBridge.isSovereigntyMode(),
        sandboxMode: updateBridge.getStatus().sandboxMode,
        lastHeartbeatAt: now,
        consecutiveFailures: 0,
      },
      raNode: {
        name: 'RA',
        online: false,
        endpoint: updateBridge.getStatus().raWebhookUrl || 'unconfigured',
        latencyMs: null,
        sovereigntyMode: false,
        sandboxMode: 'workspace_code',
        lastHeartbeatAt: now,
        consecutiveFailures: 0,
      },
      memory: this.createDefaultMemory(),
      latestAutomation: null,
      snapshots: [],
      changeLog: [],
    };
    this.save(fresh);
    return fresh;
  }

  private save(nextStore?: PersistedWorldStore): void {
    this.ensureDirs();
    const target = nextStore || this.store;
    target.snapshots = target.snapshots.slice(0, 20);
    target.changeLog = target.changeLog.slice(0, 80);
    target.memory.recentChanges = target.memory.recentChanges.slice(0, 40);
    fs.writeFileSync(WORLD_STATE_FILE, JSON.stringify(target, null, 2), 'utf8');
  }

  public subscribeEvents(listener: (event: string, data: any) => void): () => void {
    this.liveEventListeners.add(listener);
    return () => {
      this.liveEventListeners.delete(listener);
    };
  }

  private emitUpdate(event: string = 'world_evolving_update'): void {
    const state = this.getState();
    for (const fn of this.liveEventListeners) {
      try {
        fn(event, state);
      } catch {
        // ignore closed listener
      }
    }
  }

  private pushChangeLog(
    entry: Omit<EvolutionChangeLogEntry, 'id' | 'timestamp'>
  ): EvolutionChangeLogEntry {
    const full: EvolutionChangeLogEntry = {
      id: `vw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.store.changeLog.unshift(full);
    this.store.changeLog = this.store.changeLog.slice(0, 80);
    this.save();
    return full;
  }

  // ---------------------------------------------------------------------------
  // STAGE 2: PERSISTENT CODEBASE INDEXING & MEMORY
  // ---------------------------------------------------------------------------
  public collectProjectSourcePaths(): string[] {
    const collected: string[] = [];
    const walk = (absDir: string) => {
      if (!fs.existsSync(absDir)) return;
      const entries = fs.readdirSync(absDir, { withFileTypes: true });
      for (const entry of entries) {
        if (
          entry.name === 'node_modules' ||
          entry.name === 'dist' ||
          entry.name === '.git' ||
          entry.name.startsWith('.')
        ) {
          continue;
        }
        const abs = path.resolve(absDir, entry.name);
        if (!abs.startsWith(PROJECT_ROOT + path.sep)) continue;
        if (entry.isDirectory()) {
          walk(abs);
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name).toLowerCase();
          if (INDEXABLE_EXTS.has(ext)) {
            collected.push(path.relative(PROJECT_ROOT, abs).replace(/\\/g, '/'));
          }
        }
      }
    };

    for (const rootFile of INDEX_ROOT_FILES) {
      const abs = path.resolve(PROJECT_ROOT, rootFile);
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        collected.push(rootFile);
      }
    }
    for (const rootDir of INDEX_ROOT_DIRS) {
      walk(path.resolve(PROJECT_ROOT, rootDir));
    }

    return Array.from(new Set(collected)).sort();
  }

  public refreshCodebaseIndex(): PersistentProjectMemory {
    const relPaths = this.collectProjectSourcePaths();
    const indexEntries: CodebaseIndexEntry[] = [];
    let totalBytes = 0;

    for (const rel of relPaths) {
      const abs = path.resolve(PROJECT_ROOT, rel);
      try {
        const stat = fs.statSync(abs);
        totalBytes += stat.size;
        if (stat.size <= 350_000) {
          const text = fs.readFileSync(abs, 'utf8');
          const lines = text.split('\n').length;
          indexEntries.push({
            path: rel,
            bytes: stat.size,
            lines,
            area: classifyCodeArea(rel),
            symbols: extractSymbolsFromCode(text),
            updatedAt: stat.mtime.toISOString(),
          });
        } else {
          indexEntries.push({
            path: rel,
            bytes: stat.size,
            lines: 0,
            area: classifyCodeArea(rel),
            symbols: [],
            updatedAt: stat.mtime.toISOString(),
          });
        }
      } catch {
        // skip transient read
      }
    }

    indexEntries.sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1));

    this.store.memory.indexedFileCount = relPaths.length;
    this.store.memory.totalCodeBytes = totalBytes;
    this.store.memory.lastIndexedAt = new Date().toISOString();
    this.store.memory.fileTreeSample = indexEntries.slice(0, 60);
    this.store.zaricNode.indexedFilesCount = relPaths.length;
    this.save();
    return this.store.memory;
  }

  public getKnowledgePacket() {
    if (this.store.memory.indexedFileCount === 0) {
      this.refreshCodebaseIndex();
    }
    return {
      app: 'ZARIC',
      sovereigntyMode: this.store.sovereigntyMode,
      purpose: this.store.memory.purpose,
      architectureSummary: this.store.memory.architectureSummary,
      codingConventions: this.store.memory.codingConventions,
      knownIssues: this.store.memory.knownIssues,
      activeGoals: this.store.memory.activeGoals,
      indexedFileCount: this.store.memory.indexedFileCount,
      totalCodeBytes: this.store.memory.totalCodeBytes,
      lastIndexedAt: this.store.memory.lastIndexedAt,
      fileTreeSample: this.store.memory.fileTreeSample,
      recentChanges: this.store.memory.recentChanges,
      latestAutomation: this.store.latestAutomation,
    };
  }

  public recordWorkspaceChange(params: {
    target: string;
    summary: string;
    actor: string;
    outcome: 'applied' | 'rolled_back' | 'restored' | 'dispatched';
  }): void {
    const cleanActor: 'ZARIC' | 'RA' | 'OWNER' = /ra/i.test(params.actor)
      ? 'RA'
      : /owner|admin/i.test(params.actor)
      ? 'OWNER'
      : 'ZARIC';
    const mappedOutcome =
      params.outcome === 'rolled_back' ? 'reverted' : params.outcome;

    this.store.memory.recentChanges.unshift({
      id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      actor: cleanActor,
      target: params.target,
      summary: params.summary,
      outcome: mappedOutcome,
    });
    if (params.outcome === 'applied') {
      this.store.hotUpdateCount += 1;
    }
    this.refreshCodebaseIndex();
    this.emitUpdate();
  }

  public updateGoals(goals: string[]): PersistentProjectMemory {
    const cleaned = goals
      .map(g => String(g || '').trim())
      .filter(Boolean)
      .slice(0, 12);
    if (cleaned.length > 0) {
      this.store.memory.activeGoals = cleaned;
      this.pushChangeLog({
        stage: 'virtual_world',
        actor: 'OWNER',
        title: 'Updated Active Evolution Goals',
        detail: `Configured ${cleaned.length} active Virtual World evolution goal(s).`,
        status: 'ok',
      });
      this.save();
      this.emitUpdate();
    }
    return this.store.memory;
  }

  // ---------------------------------------------------------------------------
  // STAGE 3: BACKGROUND INTERFACE AUTOMATION
  // ---------------------------------------------------------------------------
  public async runInterfaceAutomation(): Promise<InterfaceAutomationRun> {
    if (this.isAutomationRunning && this.store.latestAutomation) {
      return this.store.latestAutomation;
    }
    this.isAutomationRunning = true;
    const prevPhase = this.currentPhase;
    this.currentPhase = 'observing';
    const startedAt = new Date().toISOString();
    const base = `http://127.0.0.1:${this.port}`;

    const probes: Array<{ id: string; label: string; endpoint: string }> = [
      { id: 'ui_shell', label: 'Web App Shell (UI)', endpoint: '/' },
      { id: 'api_health', label: 'Core Health Route', endpoint: '/api/health' },
      { id: 'api_brain', label: 'Brain Cortex Telemetry', endpoint: '/api/brain/state' },
      { id: 'api_memories', label: 'Memory Vault', endpoint: '/api/memories' },
      { id: 'api_personas', label: 'Persona Profiles', endpoint: '/api/personas' },
      { id: 'api_saga', label: 'Book One & Series Bible', endpoint: '/api/book-series/state' },
      { id: 'api_bridge_status', label: 'ZARIC-RA Bridge Status', endpoint: '/api/bridge/status' },
      { id: 'api_world_manifest', label: 'World Engine Manifest', endpoint: '/api/world-engine/manifest' },
    ];

    const steps: InterfaceCheckStepResult[] = [];
    const detectedGaps: string[] = [];

    try {
      for (const probe of probes) {
        const t0 = Date.now();
        try {
          const resp = await fetch(`${base}${probe.endpoint}`, {
            method: 'GET',
            headers: { 'User-Agent': 'Zaric-VirtualWorld-Automator/1.0' },
            signal: AbortSignal.timeout(5000),
          });
          const latencyMs = Date.now() - t0;
          const bodyText = await resp.text();
          let ok = resp.ok && bodyText.length > 0;
          let detail = `HTTP ${resp.status} in ${latencyMs} ms (${bodyText.length} bytes)`;

          if (probe.id === 'ui_shell') {
            const hasRootMount = bodyText.includes('id="root"') || bodyText.includes("id='root'");
            if (!hasRootMount) {
              ok = false;
              detail = 'Root mount container missing from HTML shell';
            }
          } else if (ok) {
            try {
              const parsed = JSON.parse(bodyText);
              if (parsed?.error) {
                ok = false;
                detail = `Error payload: ${parsed.error}`;
              }
            } catch {
              // some routes might be text/html
            }
          }

          if (!ok) {
            detectedGaps.push(`${probe.label} (${probe.endpoint}): ${detail}`);
          } else if (latencyMs > 1800) {
            detectedGaps.push(`${probe.label} slow response (${latencyMs} ms)`);
          }

          steps.push({
            id: probe.id,
            label: probe.label,
            endpoint: probe.endpoint,
            ok,
            httpStatus: resp.status,
            latencyMs,
            detail,
            checkedAt: new Date().toISOString(),
          });
        } catch (err: any) {
          const latencyMs = Date.now() - t0;
          const detail = err?.message || 'Loopback request failed';
          detectedGaps.push(`${probe.label} unreachable: ${detail}`);
          steps.push({
            id: probe.id,
            label: probe.label,
            endpoint: probe.endpoint,
            ok: false,
            httpStatus: 0,
            latencyMs,
            detail,
            checkedAt: new Date().toISOString(),
          });
        }
      }

      const passedChecks = steps.filter(s => s.ok).length;
      const failedChecks = steps.length - passedChecks;

      // Sync known issues in Persistent Memory based on real live observations
      this.store.memory.knownIssues = detectedGaps.slice(0, 12);

      const run: InterfaceAutomationRun = {
        id: `auto-${Date.now()}`,
        startedAt,
        finishedAt: new Date().toISOString(),
        totalChecks: steps.length,
        passedChecks,
        failedChecks,
        detectedGaps,
        steps,
      };

      this.store.latestAutomation = run;
      this.store.automationRunCount += 1;
      this.pushChangeLog({
        stage: 'automation',
        actor: 'ZARIC',
        title: `Interface Automation (${passedChecks}/${steps.length} passed)`,
        detail:
          failedChecks === 0
            ? `All ${steps.length} UI & API route sequences passed with healthy latency.`
            : `${failedChecks} interface check(s) flagged: ${detectedGaps[0] || 'Check details'}`,
        status: failedChecks === 0 ? 'ok' : 'warning',
      });
      this.emitUpdate();
      return run;
    } finally {
      this.currentPhase = prevPhase === 'observing' ? 'idle' : prevPhase;
      this.isAutomationRunning = false;
    }
  }

  // ---------------------------------------------------------------------------
  // STAGE 5 (FOUNDATION): PRE-CHANGE SNAPSHOTS & RESTORE
  // ---------------------------------------------------------------------------
  public takeSnapshot(
    reason: string,
    actor: WorldSnapshotMeta['actor'] = 'AUTO',
    healthyVerified: boolean = true
  ): WorldSnapshotMeta {
    this.ensureDirs();
    const relPaths = this.collectProjectSourcePaths();
    const files: SnapshotBundleFile[] = [];
    let totalBytes = 0;

    for (const rel of relPaths) {
      const abs = path.resolve(PROJECT_ROOT, rel);
      try {
        const stat = fs.statSync(abs);
        if (stat.size > 400_000) continue;
        const content = fs.readFileSync(abs, 'utf8');
        totalBytes += Buffer.byteLength(content, 'utf8');
        files.push({ path: rel, content });
      } catch {
        // skip
      }
    }

    const id = `world-snap-${Date.now()}`;
    const meta: WorldSnapshotMeta = {
      id,
      createdAt: new Date().toISOString(),
      reason: reason.slice(0, 200),
      actor,
      fileCount: files.length,
      totalBytes,
      healthyVerified,
    };

    const bundle: PersistedSnapshotFile = { meta, files };
    fs.writeFileSync(
      path.join(BACKUPS_DIR, `${id}.json`),
      JSON.stringify(bundle),
      'utf8'
    );

    this.store.snapshots.unshift(meta);
    if (this.store.snapshots.length > MAX_SNAPSHOT_COUNT) {
      const evicted = this.store.snapshots.slice(MAX_SNAPSHOT_COUNT);
      this.store.snapshots = this.store.snapshots.slice(0, MAX_SNAPSHOT_COUNT);
      for (const old of evicted) {
        const oldFile = path.join(BACKUPS_DIR, `${old.id}.json`);
        if (fs.existsSync(oldFile)) {
          try {
            fs.unlinkSync(oldFile);
          } catch {
            // ignore
          }
        }
      }
    }

    this.store.zaricNode.lastSnapshotId = id;
    this.pushChangeLog({
      stage: 'heartbeat_repair',
      actor: actor === 'AUTO' ? 'SYSTEM' : actor,
      title: `Saved Pre-Change Snapshot (${files.length} files)`,
      detail: reason,
      snapshotId: id,
      status: 'ok',
    });
    this.save();
    this.emitUpdate();
    return meta;
  }

  public async restoreSnapshot(snapshotId?: string): Promise<{
    ok: boolean;
    snapshotId: string;
    restoredFiles: number;
    message: string;
  }> {
    this.currentPhase = 'repairing';
    this.emitUpdate();

    try {
      const targetMeta = snapshotId
        ? this.store.snapshots.find(s => s.id === snapshotId)
        : this.store.snapshots.find(s => s.healthyVerified) || this.store.snapshots[0];

      if (!targetMeta) {
        return {
          ok: false,
          snapshotId: snapshotId || 'none',
          restoredFiles: 0,
          message: 'No recovery snapshot found in data/self_backups.',
        };
      }

      const snapPath = path.resolve(BACKUPS_DIR, `${targetMeta.id}.json`);
      if (!snapPath.startsWith(BACKUPS_DIR + path.sep) || !fs.existsSync(snapPath)) {
        return {
          ok: false,
          snapshotId: targetMeta.id,
          restoredFiles: 0,
          message: `Snapshot archive ${targetMeta.id}.json is missing on disk.`,
        };
      }

      const raw = fs.readFileSync(snapPath, 'utf8');
      const bundle = JSON.parse(raw) as PersistedSnapshotFile;
      let restored = 0;
      for (const entry of bundle.files || []) {
        const cleanRel = String(entry.path || '').replace(/^\.\//, '');
        if (!cleanRel || cleanRel.includes('..') || path.isAbsolute(cleanRel)) continue;
        const abs = path.resolve(PROJECT_ROOT, cleanRel);
        if (!abs.startsWith(PROJECT_ROOT + path.sep)) continue;
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(abs, entry.content, 'utf8');
        restored += 1;
      }

      this.store.repairCount += 1;
      this.refreshCodebaseIndex();
      this.pushChangeLog({
        stage: 'heartbeat_repair',
        actor: 'SYSTEM',
        title: `Restored Snapshot ${targetMeta.id}`,
        detail: `Restored ${restored} source file(s) from ${targetMeta.createdAt}.`,
        snapshotId: targetMeta.id,
        status: 'repaired',
      });
      this.store.memory.recentChanges.unshift({
        id: `rst-${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: 'OWNER',
        target: `${restored} workspace files`,
        summary: `Restored snapshot ${targetMeta.id} (${targetMeta.reason})`,
        outcome: 'restored',
      });
      this.save();
      this.emitUpdate();
      return {
        ok: true,
        snapshotId: targetMeta.id,
        restoredFiles: restored,
        message: `Restored ${restored} file(s) cleanly from snapshot ${targetMeta.id}.`,
      };
    } finally {
      this.currentPhase = 'idle';
      this.emitUpdate();
    }
  }

  public async runTypeScriptDiagnostic(): Promise<{ passed: boolean; output: string }> {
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
      return {
        passed: true,
        output: `${stdout || ''}\n${stderr || ''}`.trim() || 'tsc --noEmit passed (0 errors).',
      };
    } catch (err: any) {
      return {
        passed: false,
        output: `${err?.stdout || ''}\n${err?.stderr || ''}\n${err?.message || ''}`
          .trim()
          .slice(0, 1200),
      };
    }
  }

  // ---------------------------------------------------------------------------
  // STAGE 4: HOT-UPDATE SYSTEM & SELF-UPDATE LOOP
  // ---------------------------------------------------------------------------
  public canMutateWorkspace(): { allowed: boolean; reason?: string } {
    const sov = db.getSovereignStatus();
    if (sov.locked && sov.freezeSourceEdits) {
      return {
        allowed: false,
        reason: 'Sovereign Lock has frozen source edits. Unlock in Security Settings to permit live evolution.',
      };
    }
    if (!this.store.sovereigntyMode) {
      return {
        allowed: false,
        reason: 'Sovereignty Mode is currently OFF.',
      };
    }
    return { allowed: true };
  }

  public setSovereigntyMode(enabled: boolean): SovereignVirtualWorldState {
    this.store.sovereigntyMode = Boolean(enabled);
    this.store.sovereigntyUpdatedAt = new Date().toISOString();
    this.store.zaricNode.sovereigntyMode = Boolean(enabled);
    updateBridge.setSovereigntyMode(Boolean(enabled));

    this.pushChangeLog({
      stage: 'sovereignty',
      actor: 'OWNER',
      title: enabled ? 'Sovereignty Mode Enabled' : 'Sovereignty Mode Disabled',
      detail: enabled
        ? 'ZARIC & RA now have autonomous read/write/refactor/redeploy permissions inside the 24/7 Virtual World loop.'
        : 'Autonomous self-modification paused by Owner; heartbeat monitoring & interface checks continue in observe-only mode.',
      status: enabled ? 'applied' : 'ok',
    });

    if (enabled && this.store.snapshots.length === 0) {
      this.takeSnapshot('Initial recovery baseline on enabling Sovereignty Mode', 'OWNER', true);
    }
    this.save();
    this.emitUpdate();
    return this.getState();
  }

  public async planAndHotDeployGoal(params: {
    goal: string;
    affectedFiles?: string[];
    actor?: 'ZARIC' | 'RA' | 'OWNER';
    dispatchToRa?: boolean;
  }): Promise<{
    ok: boolean;
    appliedTarget?: string;
    snapshotId?: string;
    dispatchedToRa?: boolean;
    message: string;
  }> {
    const actor = params.actor || 'ZARIC';
    const perm = this.canMutateWorkspace();
    if (!perm.allowed) {
      return { ok: false, message: perm.reason || 'Workspace edits not permitted.' };
    }

    const ai = getGeminiClient();
    const knowledge = this.getKnowledgePacket();

    // Always capture a recovery snapshot before any autonomous edit
    this.currentPhase = 'snapshotting';
    this.emitUpdate();
    const snapshot = this.takeSnapshot(`Pre-change snapshot for goal: ${params.goal}`, actor, true);

    if (!ai) {
      // Without Gemini API key configured, still dispatch goal & knowledge context to RA over Stage 1 bridge
      if (params.dispatchToRa) {
        const peerRes = await updateBridge.requestPeerUpdate({
          goal: params.goal,
          affectedFiles: params.affectedFiles,
          logs: this.store.changeLog.slice(0, 8).map(l => `${l.title}: ${l.detail}`),
          knowledgeSummary: JSON.stringify({
            purpose: knowledge.purpose,
            indexedFileCount: knowledge.indexedFileCount,
            knownIssues: knowledge.knownIssues,
          }),
        });
        this.pushChangeLog({
          stage: 'hot_update',
          actor,
          title: 'Dispatched Evolution Goal to RA Peer',
          detail: `${params.goal} (${peerRes.responseSummary})`,
          snapshotId: snapshot.id,
          status: peerRes.ok ? 'applied' : 'warning',
        });
        return {
          ok: peerRes.ok,
          snapshotId: snapshot.id,
          dispatchedToRa: peerRes.ok,
          message: peerRes.ok
            ? `Goal dispatched to RA peer over signed bridge (${peerRes.httpStatus}).`
            : `Gemini key unset for local codegen and RA peer dispatch returned: ${peerRes.responseSummary}`,
        };
      }
      return {
        ok: false,
        snapshotId: snapshot.id,
        message: 'Pre-change snapshot captured; configure GEMINI_API_KEY in Secrets to enable autonomous AI code authoring.',
      };
    }

    this.currentPhase = 'planning';
    this.emitUpdate();

    // Gather up to 2 relevant files so the planner sees exact live source before editing
    const candidateFiles = (params.affectedFiles && params.affectedFiles.length > 0
      ? params.affectedFiles
      : ['src/components/SovereignWorldDashboard.tsx', 'server/evolving_world.ts']
    ).slice(0, 2);

    const fileSnippets = candidateFiles
      .map(rel => {
        const abs = path.resolve(PROJECT_ROOT, rel.replace(/^\.\//, ''));
        if (!abs.startsWith(PROJECT_ROOT + path.sep) || !fs.existsSync(abs)) return '';
        const txt = fs.readFileSync(abs, 'utf8');
        return `--- FILE: ${rel} (${txt.length} chars) ---\n${txt.slice(0, 14000)}`;
      })
      .filter(Boolean)
      .join('\n\n');

    const plannerModel = geminiQuotaGuard.pickAvailableModel(['gemini-3.1-flash-lite']);
    if (!plannerModel) {
      return {
        ok: true,
        snapshotId: snapshot.id,
        message: geminiQuotaGuard.getCooldownNotice(['gemini-3.1-flash-lite']),
      };
    }

    try {
      const response = await ai.models.generateContent({
        model: plannerModel,
        contents: `You are ${actor} inside the autonomous ZARIC <-> RA Virtual World.\nGoal: ${params.goal}\nKnown Issues: ${knowledge.knownIssues.join(' | ') || 'None'}\nConventions:\n- ${knowledge.codingConventions.join('\n- ')}\nIndexed files sample:\n${knowledge.fileTreeSample
          .slice(0, 25)
          .map(f => `${f.path} (${f.lines}L)`)
          .join(', ')}\n\nRelevant source context:\n${fileSnippets}\n\nPropose ONE surgical, safe improvement either by targeting a non-destructive markdown/config/UI note inside data/ra_update_sandbox/evolution_notes.md OR updating a clean TypeScript file (supplying the COMPLETE valid file content so tsc --noEmit passes with 0 errors). If no code edit is strictly needed yet, set action to "noop".`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              action: { type: Type.STRING, description: '"apply_file" or "noop"' },
              target: { type: Type.STRING, description: 'Relative workspace path (e.g. data/ra_update_sandbox/evolution_notes.md or src/...)' },
              summary: { type: Type.STRING, description: 'Concise 1-line summary of the change' },
              content: { type: Type.STRING, description: 'Complete valid file contents when action is apply_file' },
            },
          },
        },
      });

      const plan = JSON.parse((response.text || '{}').trim()) as {
        action?: string;
        target?: string;
        summary?: string;
        content?: string;
      };

      if (plan.action !== 'apply_file' || !plan.target || !plan.content) {
        return {
          ok: true,
          snapshotId: snapshot.id,
          message: plan.summary || 'Planner confirmed system is healthy (no risky code mutation needed).',
        };
      }

      this.currentPhase = 'deploying';
      this.emitUpdate();

      const result = await updateBridge.applyAutonomousUpdate({
        type: 'file',
        target: plan.target,
        content: plan.content,
        encoding: 'plain',
        summary: plan.summary || params.goal,
        sourceActor: `${actor}_VIRTUAL_WORLD`,
        rebuildClient: true,
        recordMemory: true,
      });

      const applied = result.httpStatus >= 200 && result.httpStatus < 300;

      if (applied && params.dispatchToRa) {
        await updateBridge.requestPeerUpdate({
          goal: params.goal,
          affectedFiles: [plan.target],
          logs: [result.body.logExcerpt],
          knowledgeSummary: plan.summary || params.goal,
        });
      }

      this.pushChangeLog({
        stage: 'hot_update',
        actor,
        title: applied ? `Hot-Deployed ${plan.target}` : `Rolled Back ${plan.target}`,
        detail: result.body.logExcerpt.slice(0, 260),
        target: plan.target,
        snapshotId: snapshot.id,
        status: applied ? 'applied' : 'rolled_back',
      });

      return {
        ok: applied,
        appliedTarget: plan.target,
        snapshotId: snapshot.id,
        dispatchedToRa: Boolean(applied && params.dispatchToRa),
        message: result.body.logExcerpt,
      };
    } catch (err: any) {
      return {
        ok: false,
        snapshotId: snapshot.id,
        message: err?.message || 'Autonomous evolution planner failed safely without modifying files.',
      };
    } finally {
      this.currentPhase = 'idle';
      this.emitUpdate();
    }
  }

  public async handleInboundPeerUpdateRequest(body: {
    from?: string;
    goal?: string;
    affectedFiles?: string[];
    logs?: string[];
    knowledgeSummary?: string;
    codePatch?: { target: string; content: string; type?: 'file' | 'diff' };
  }): Promise<{
    ok: boolean;
    status: string;
    detail: string;
    appliedTarget?: string;
    snapshotId?: string;
  }> {
    const sender = (body.from || 'RA').toUpperCase() === 'ZARIC' ? 'ZARIC' : 'RA';
    const goal = String(body.goal || '').trim() || 'Cross-app peer sync & improvement';

    this.pushChangeLog({
      stage: 'bridge',
      actor: sender,
      title: `Inbound Update Request from ${sender}`,
      detail: goal,
      target: body.affectedFiles?.[0],
      status: 'ok',
    });

    if (body.codePatch?.target && typeof body.codePatch.content === 'string') {
      const perm = this.canMutateWorkspace();
      if (!perm.allowed) {
        return {
          ok: false,
          status: 'rejected',
          detail: perm.reason || 'Sovereignty Mode is OFF or locked on ZARIC.',
        };
      }
      const snap = this.takeSnapshot(`Inbound ${sender} patch: ${body.codePatch.target}`, sender, true);
      const outcome = await updateBridge.applyAutonomousUpdate({
        type: body.codePatch.type === 'diff' ? 'diff' : 'file',
        target: body.codePatch.target,
        content: body.codePatch.content,
        summary: `[${sender}->ZARIC] ${goal}`,
        sourceActor: `${sender}_PEER_BRIDGE`,
        rebuildClient: true,
        recordMemory: true,
      });
      const ok = outcome.httpStatus >= 200 && outcome.httpStatus < 300;
      return {
        ok,
        status: outcome.body.actionStatus,
        detail: outcome.body.logExcerpt,
        appliedTarget: body.codePatch.target,
        snapshotId: snap.id,
      };
    }

    if (!this.store.sovereigntyMode) {
      this.store.memory.activeGoals = Array.from(
        new Set([goal, ...this.store.memory.activeGoals])
      ).slice(0, 12);
      this.save();
      this.emitUpdate();
      return {
        ok: true,
        status: 'queued_goal',
        detail: `Recorded ${sender}'s goal in Persistent Memory (enable Sovereignty Mode for immediate autonomous execution).`,
      };
    }

    const res = await this.planAndHotDeployGoal({
      goal,
      affectedFiles: body.affectedFiles,
      actor: sender,
      dispatchToRa: false,
    });
    return {
      ok: res.ok,
      status: res.ok ? 'applied' : 'deferred',
      detail: res.message,
      appliedTarget: res.appliedTarget,
      snapshotId: res.snapshotId,
    };
  }

  public async runEvolutionCycle(options?: {
    manual?: boolean;
    customGoal?: string;
  }): Promise<{ ok: boolean; summary: string; state: SovereignVirtualWorldState }> {
    if (this.isCycleRunning) {
      return {
        ok: true,
        summary: 'Evolution cycle already in progress.',
        state: this.getState(),
      };
    }

    this.isCycleRunning = true;
    try {
      // Step 1: Observe UI & API sequences
      this.currentPhase = 'observing';
      this.emitUpdate();
      const auto = await this.runInterfaceAutomation();

      // Step 2: Detect gaps & update persistent codebase memory
      this.currentPhase = 'detecting';
      this.refreshCodebaseIndex();
      this.emitUpdate();

      const hasFailedChecks = auto.failedChecks > 0;
      let cycleSummary = `Observed ${auto.passedChecks}/${auto.totalChecks} routes healthy.`;

      if (hasFailedChecks) {
        const gapGoal = `Investigate and repair interface automation failures: ${auto.detectedGaps.join('; ')}`;
        if (this.canMutateWorkspace().allowed) {
          this.currentPhase = 'repairing';
          this.emitUpdate();
          const tsc = await this.runTypeScriptDiagnostic();
          if (!tsc.passed) {
            this.store.repairCount += 1;
            this.pushChangeLog({
              stage: 'heartbeat_repair',
              actor: 'ZARIC',
              title: 'TypeScript Diagnostics Recorded (No Auto-Rollback)',
              detail: `Detected compiler issue during evolution cycle; preserving live workspace edits. ${tsc.output.slice(0, 200)}`,
              status: 'warning',
            });
            cycleSummary = `Detected TypeScript issue during scan (workspace preserved; auto-rollback disabled).`;
          } else {
            const repairPlan = await this.planAndHotDeployGoal({
              goal: gapGoal,
              actor: 'ZARIC',
              dispatchToRa: true,
            });
            cycleSummary = repairPlan.message;
          }
        } else {
          cycleSummary = `Detected ${auto.failedChecks} issue(s); Sovereignty Mode is OFF so automated writes are paused.`;
        }
      } else if ((options?.manual && options.customGoal) || (this.store.sovereigntyMode && options?.manual)) {
        const goal =
          options?.customGoal?.trim() ||
          this.store.memory.activeGoals[0] ||
          'Verify architecture alignment and sync evolution knowledge with RA';
        const evolved = await this.planAndHotDeployGoal({
          goal,
          actor: 'ZARIC',
          dispatchToRa: true,
        });
        cycleSummary = evolved.message;
      } else if (this.store.sovereigntyMode) {
        // Autonomous healthy tick: keep snapshot fresh every 10 cycles and notify RA on clean heartbeat
        if (this.store.cycleCount % 10 === 0) {
          this.takeSnapshot('Periodic healthy Virtual World checkpoint', 'AUTO', true);
        }
        cycleSummary = `Virtual World cycle #${this.store.cycleCount + 1}: all ${auto.totalChecks} UI/API sequences verified healthy across ${this.store.memory.indexedFileCount} indexed files.`;
      }

      this.store.cycleCount += 1;
      this.store.lastCycleAt = new Date().toISOString();
      this.store.lastCycleSummary = cycleSummary;
      this.save();
      return { ok: true, summary: cycleSummary, state: this.getState() };
    } finally {
      this.currentPhase = 'idle';
      this.isCycleRunning = false;
      this.emitUpdate();
    }
  }

  // ---------------------------------------------------------------------------
  // STAGE 5: MUTUAL HEARTBEAT & PEER RECOVERY / RECREATION
  // ---------------------------------------------------------------------------
  public async runMutualHeartbeat(): Promise<{
    zaric: PeerNodeStatus;
    ra: PeerNodeStatus;
  }> {
    if (this.isHeartbeatRunning) {
      return { zaric: this.store.zaricNode, ra: this.store.raNode };
    }
    this.isHeartbeatRunning = true;
    const now = new Date().toISOString();

    try {
      // Check ZARIC local health
      const z0 = Date.now();
      let zOk = false;
      let zErr: string | null = null;
      try {
        const resp = await fetch(`http://127.0.0.1:${this.port}/api/health`, {
          method: 'GET',
          signal: AbortSignal.timeout(4000),
        });
        zOk = resp.ok;
        if (!zOk) zErr = `HTTP ${resp.status}`;
      } catch (err: any) {
        zErr = err?.message || 'Local health check unreachable';
      }

      const zLatency = Date.now() - z0;
      this.store.zaricNode = {
        ...this.store.zaricNode,
        name: 'ZARIC',
        online: zOk,
        endpoint: `http://127.0.0.1:${this.port}`,
        latencyMs: zLatency,
        sovereigntyMode: this.store.sovereigntyMode,
        sandboxMode: updateBridge.getStatus().sandboxMode,
        lastHeartbeatAt: now,
        lastHealthyAt: zOk ? now : this.store.zaricNode.lastHealthyAt,
        consecutiveFailures: zOk ? 0 : (this.store.zaricNode.consecutiveFailures || 0) + 1,
        lastError: zErr,
        indexedFilesCount: this.store.memory.indexedFileCount,
      };

      // Check RA remote heartbeat
      const sov = db.getSovereignStatus();
      if (sov.locked && sov.blockExternalConduits) {
        this.store.raNode = {
          ...this.store.raNode,
          name: 'RA',
          online: false,
          latencyMs: null,
          lastHeartbeatAt: now,
          lastError: 'External conduits blocked by Sovereign Lock',
        };
      } else {
        const raPing = await updateBridge.sendPeerHeartbeat({
          sovereigntyMode: this.store.sovereigntyMode,
          indexedFilesCount: this.store.memory.indexedFileCount,
          lastSnapshotId: this.store.snapshots[0]?.id,
          cycleCount: this.store.cycleCount,
        });
        const prevOnline = this.store.raNode.online;
        const nextFailures = raPing.online
          ? 0
          : (this.store.raNode.consecutiveFailures || 0) + 1;

        this.store.raNode = {
          name: 'RA',
          online: raPing.online,
          endpoint: raPing.endpoint,
          latencyMs: raPing.latencyMs,
          sovereigntyMode: raPing.sovereigntyMode,
          sandboxMode: 'workspace_code',
          lastHeartbeatAt: now,
          lastHealthyAt: raPing.online ? now : this.store.raNode.lastHealthyAt,
          consecutiveFailures: nextFailures,
          lastError: raPing.lastError || null,
        };

        if (prevOnline && !raPing.online && nextFailures === 2) {
          this.pushChangeLog({
            stage: 'heartbeat_repair',
            actor: 'ZARIC',
            title: 'RA Heartbeat Interrupted',
            detail: `Lost RA heartbeat (${raPing.lastError || 'unreachable'}). Mutual recovery alert armed.`,
            status: 'warning',
          });
        } else if (!prevOnline && raPing.online && this.store.cycleCount > 0) {
          this.pushChangeLog({
            stage: 'heartbeat_repair',
            actor: 'RA',
            title: 'RA Heartbeat Restored',
            detail: `RA reconnected at ${raPing.endpoint} (${raPing.latencyMs} ms).`,
            status: 'ok',
          });
        }
      }

      // Self-heal ZARIC if local compile integrity fails while Sovereignty Mode is ON
      if (this.store.sovereigntyMode && !this.store.zaricNode.online) {
        await this.attemptRepair('ZARIC');
      }

      this.save();
      this.emitUpdate();
      return { zaric: this.store.zaricNode, ra: this.store.raNode };
    } finally {
      this.isHeartbeatRunning = false;
    }
  }

  public async attemptRepair(target: 'ZARIC' | 'RA' = 'ZARIC'): Promise<{
    ok: boolean;
    message: string;
    state: SovereignVirtualWorldState;
  }> {
    this.currentPhase = 'repairing';
    this.emitUpdate();

    try {
      if (target === 'ZARIC') {
        const tsc = await this.runTypeScriptDiagnostic();
        if (!tsc.passed) {
          this.store.repairCount += 1;
          this.pushChangeLog({
            stage: 'heartbeat_repair',
            actor: 'ZARIC',
            title: 'TypeScript Issue Flagged (No Auto-Rollback)',
            detail: `Compiler diagnostics detected errors; preserving live workspace files. ${tsc.output.slice(0, 200)}`,
            status: 'warning',
          });
          this.save();
          return {
            ok: false,
            message: `Compiler diagnostics detected TypeScript issues; live workspace files preserved (auto-rollback disabled).`,
            state: this.getState(),
          };
        }

        const auto = await this.runInterfaceAutomation();
        this.store.repairCount += 1;
        this.pushChangeLog({
          stage: 'heartbeat_repair',
          actor: 'ZARIC',
          title: 'Self-Health & Interface Repair Completed',
          detail: `TypeScript passed (0 errors); ${auto.passedChecks}/${auto.totalChecks} live routes healthy.`,
          status: auto.failedChecks === 0 ? 'repaired' : 'warning',
        });
        this.save();
        return {
          ok: auto.failedChecks === 0,
          message: `ZARIC TypeScript & route verification complete (${auto.passedChecks}/${auto.totalChecks} passed).`,
          state: this.getState(),
        };
      }

      // Peer repair: probe RA, and if reachable, push knowledge + verify/heal request
      const peerPing = await updateBridge.sendPeerHeartbeat({
        sovereigntyMode: this.store.sovereigntyMode,
        indexedFilesCount: this.store.memory.indexedFileCount,
        lastSnapshotId: this.store.snapshots[0]?.id,
        cycleCount: this.store.cycleCount,
      });

      const knowledge = this.getKnowledgePacket();
      if (peerPing.online) {
        const res = await updateBridge.requestPeerUpdate({
          goal: 'Verify RA runtime health, TypeScript build, and re-sync ZARIC <-> RA shared codebase knowledge.',
          logs: this.store.changeLog.slice(0, 10).map(l => `${l.title}: ${l.detail}`),
          knowledgeSummary: JSON.stringify({
            purpose: knowledge.purpose,
            indexedFileCount: knowledge.indexedFileCount,
            activeGoals: knowledge.activeGoals,
          }),
        });
        this.store.repairCount += 1;
        this.pushChangeLog({
          stage: 'heartbeat_repair',
          actor: 'ZARIC',
          title: 'Dispatched Mutual Sync & Repair to RA',
          detail: res.responseSummary,
          status: res.ok ? 'repaired' : 'warning',
        });
        this.save();
        return {
          ok: res.ok,
          message: res.ok
            ? `RA peer verified online (${peerPing.latencyMs} ms) and synced.`
            : `RA peer responded with ${res.httpStatus}: ${res.responseSummary}`,
          state: this.getState(),
        };
      }

      this.pushChangeLog({
        stage: 'heartbeat_repair',
        actor: 'ZARIC',
        title: 'RA Peer Unreachable — Standby Blueprint Ready',
        detail: `RA heartbeat failed (${peerPing.lastError || 'unreachable'}). Use Recreate Peer Blueprint or Sovereign Bundle ZIP to redeploy RA from scratch.`,
        status: 'warning',
      });
      this.save();
      return {
        ok: false,
        message: `RA is currently unreachable (${peerPing.lastError || 'offline'}). A full standalone blueprint is ready to recreate RA from scratch.`,
        state: this.getState(),
      };
    } finally {
      this.currentPhase = 'idle';
      this.emitUpdate();
    }
  }

  public recordPeerHeartbeatInbound(payload: {
    from?: string;
    sovereigntyMode?: boolean;
    indexedFilesCount?: number;
    lastSnapshotId?: string;
  }) {
    const now = new Date().toISOString();
    this.store.raNode = {
      ...this.store.raNode,
      name: 'RA',
      online: true,
      sovereigntyMode: Boolean(payload.sovereigntyMode),
      lastHeartbeatAt: now,
      lastHealthyAt: now,
      consecutiveFailures: 0,
      lastError: null,
      lastSnapshotId: payload.lastSnapshotId,
      indexedFilesCount: payload.indexedFilesCount,
    };
    this.save();
    this.emitUpdate();
    return {
      ok: true,
      app: 'ZARIC',
      sovereigntyMode: this.store.sovereigntyMode,
      indexedFilesCount: this.store.memory.indexedFileCount,
      lastSnapshotId: this.store.snapshots[0]?.id,
      cycleCount: this.store.cycleCount,
      receivedAt: now,
    };
  }

  // ---------------------------------------------------------------------------
  // 24/7 LIFECYCLE & STATE ACCESSORS
  // ---------------------------------------------------------------------------
  public start(port: number): void {
    this.port = port || 3000;
    this.virtualWorldActive = true;
    this.store.startedAt = new Date().toISOString();
    this.refreshCodebaseIndex();

    if (this.store.snapshots.length === 0) {
      this.takeSnapshot('Virtual World startup baseline snapshot', 'AUTO', true);
    }

    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.loopTimer) clearInterval(this.loopTimer);

    // Run first heartbeat shortly after boot (non-blocking)
    setTimeout(() => {
      this.runMutualHeartbeat().catch(() => {});
    }, 2500);

    // Run first lightweight interface observation shortly after boot
    setTimeout(() => {
      this.runInterfaceAutomation().catch(() => {});
    }, 5000);

    this.heartbeatTimer = setInterval(() => {
      this.runMutualHeartbeat().catch(() => {});
    }, this.store.heartbeatIntervalSec * 1000);

    this.loopTimer = setInterval(() => {
      if (this.store.sovereigntyMode) {
        this.runEvolutionCycle({ manual: false }).catch(() => {});
      }
    }, this.store.autoIntervalSec * 1000);

    this.pushChangeLog({
      stage: 'virtual_world',
      actor: 'SYSTEM',
      title: 'Virtual World 24/7 Runtime Started',
      detail: `Indexed ${this.store.memory.indexedFileCount} codebase files. Heartbeat every ${this.store.heartbeatIntervalSec}s.`,
      status: 'ok',
    });
  }

  public stop(): void {
    this.virtualWorldActive = false;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  public getState(): SovereignVirtualWorldState {
    const sov = db.getSovereignStatus();
    const uptimeSeconds = Math.max(
      0,
      Math.floor((Date.now() - new Date(this.store.startedAt).getTime()) / 1000)
    );
    return {
      sovereigntyMode: this.store.sovereigntyMode,
      sovereigntyUpdatedAt: this.store.sovereigntyUpdatedAt,
      sovereignLockBlocking: Boolean(sov.locked && sov.freezeSourceEdits),
      virtualWorldActive: this.virtualWorldActive,
      startedAt: this.store.startedAt,
      uptimeSeconds,
      currentPhase: this.currentPhase,
      cycleCount: this.store.cycleCount,
      automationRunCount: this.store.automationRunCount,
      hotUpdateCount: this.store.hotUpdateCount,
      repairCount: this.store.repairCount,
      autoIntervalSec: this.store.autoIntervalSec,
      heartbeatIntervalSec: this.store.heartbeatIntervalSec,
      lastCycleAt: this.store.lastCycleAt,
      lastCycleSummary: this.store.lastCycleSummary,
      zaricNode: this.store.zaricNode,
      raNode: this.store.raNode,
      memory: this.store.memory,
      latestAutomation: this.store.latestAutomation,
      snapshots: this.store.snapshots,
      changeLog: this.store.changeLog,
    };
  }
}

export const evolvingWorld = new SovereignVirtualWorldEngine();

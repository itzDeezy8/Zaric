import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { GoogleGenAI, ThinkingLevel, type Tool, Type } from '@google/genai';
import { db } from './db.ts';
import { cloudDomainForge, RA_AREAS_CATALOG } from './cloud_domain_forge.ts';
import type {
  AppPlatformTarget,
  ArchitectDeployResult,
  ArchitectEditItem,
  ArchitectFileInfo,
  ArchitectMessage,
  ArchitectProposalBatch,
  ArchitectScope,
  ArchitectTypeCheckResult,
} from './types.ts';

const execFileAsync = promisify(execFile);

const PROJECT_ROOT = path.resolve(process.cwd());
const STATE_FILE = path.resolve(PROJECT_ROOT, 'data', 'self_architect_state.json');
const BACKUPS_DIR = path.resolve(PROJECT_ROOT, 'data', 'self_backups');

const ALLOWED_SOURCE_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.css',
  '.html',
  '.json',
  '.md',
  '.svg',
  '.webmanifest',
]);
const PROTECTED_APP_FILES = new Set([
  'server/auth.ts',
  'server/firebase_admin.ts',
  'server/self_architect.ts',
  'server/db.ts',
]);

interface SelfArchitectState {
  messages: ArchitectMessage[];
  batches: ArchitectProposalBatch[];
  lastDeployment?: ArchitectDeployResult | null;
}

interface BackupSnapshotManifest {
  batchId: string;
  createdAt: string;
  scope: ArchitectScope;
  projectId?: string;
  entries: Array<{
    filePath: string;
    existed: boolean;
    originalContent: string | null;
  }>;
}

class SelfArchitectManager {
  private state: SelfArchitectState;

  constructor() {
    this.ensureStorageDirs();
    this.state = this.loadState();
  }

  private ensureStorageDirs() {
    const dataDir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
  }

  private loadState(): SelfArchitectState {
    try {
      if (fs.existsSync(STATE_FILE)) {
        const raw = fs.readFileSync(STATE_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        return {
          messages: Array.isArray(parsed?.messages) ? parsed.messages : [],
          batches: Array.isArray(parsed?.batches) ? parsed.batches : [],
          lastDeployment: parsed?.lastDeployment || null,
        };
      }
    } catch (err: any) {
      console.warn('[SelfArchitect] Failed to load state, starting fresh:', err?.message);
    }
    return { messages: [], batches: [], lastDeployment: null };
  }

  private saveState() {
    this.ensureStorageDirs();
    fs.writeFileSync(STATE_FILE, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  public getState(): SelfArchitectState {
    return {
      messages: [...this.state.messages].slice(-80),
      batches: [...this.state.batches].slice(0, 40),
      lastDeployment: this.state.lastDeployment || null,
    };
  }

  public clearConversation(): void {
    this.state.messages = [];
    this.saveState();
  }

  /**
   * Strictly validates and resolves any target file path inside the chosen scope.
   */
  public validateTargetPath(
    scope: ArchitectScope,
    rawPath: string,
    projectId?: string
  ): { normalizedPath: string; fullPath: string } {
    if (!rawPath || typeof rawPath !== 'string') {
      throw new Error('File path is required.');
    }
    if (rawPath.includes('\0')) {
      throw new Error('Invalid null byte in file path.');
    }

    const cleaned = rawPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
    if (!cleaned || cleaned.startsWith('/') || /^[a-zA-Z]:/.test(cleaned)) {
      throw new Error(`Path '${rawPath}' must be a relative path.`);
    }

    const segments = cleaned.split('/');
    if (segments.some(seg => seg === '..' || seg === '.' || seg.length === 0)) {
      throw new Error(`Invalid path segments in '${rawPath}'.`);
    }

    if (scope === 'sandbox') {
      const resolvedProj = cloudDomainForge.resolveProjectFilePath(projectId, cleaned);
      return { normalizedPath: resolvedProj.normalizedPath, fullPath: resolvedProj.fullPath };
    }

    // app_source scope confinement
    const resolved = path.resolve(PROJECT_ROOT, cleaned);
    if (!resolved.startsWith(PROJECT_ROOT + path.sep)) {
      throw new Error(`Path '${rawPath}' escapes project directory.`);
    }

    const relNormalized = path.relative(PROJECT_ROOT, resolved).replace(/\\/g, '/');
    const inAllowedRoot =
      relNormalized.startsWith('src/') ||
      relNormalized.startsWith('server/') ||
      relNormalized.startsWith('public/');
    if (!inAllowedRoot) {
      throw new Error(
        `App source edits are confined to src/, server/, and public/ (rejected '${relNormalized}').`
      );
    }

    if (PROTECTED_APP_FILES.has(relNormalized)) {
      throw new Error(
        `'${relNormalized}' is a protected security/core file and cannot be modified automatically.`
      );
    }

    const ext = path.extname(relNormalized).toLowerCase();
    if (!ALLOWED_SOURCE_EXTENSIONS.has(ext)) {
      throw new Error(`File extension '${ext || 'none'}' is not allowed in app source updates.`);
    }

    return { normalizedPath: relNormalized, fullPath: resolved };
  }

  public listEditableFiles(scope: ArchitectScope, projectId?: string): ArchitectFileInfo[] {
    if (scope === 'sandbox') {
      return cloudDomainForge.listProjectFiles(projectId);
    }

    const results: ArchitectFileInfo[] = [];
    const roots: Array<{ dir: string; category: 'ui' | 'server' }> = [
      { dir: path.resolve(PROJECT_ROOT, 'src'), category: 'ui' },
      { dir: path.resolve(PROJECT_ROOT, 'server'), category: 'server' },
      { dir: path.resolve(PROJECT_ROOT, 'public'), category: 'ui' },
    ];

    const walk = (dirPath: string, category: 'ui' | 'server') => {
      if (!fs.existsSync(dirPath)) return;
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const full = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          walk(full, category);
        } else {
          const rel = path.relative(PROJECT_ROOT, full).replace(/\\/g, '/');
          if (PROTECTED_APP_FILES.has(rel)) continue;
          const ext = path.extname(rel).toLowerCase();
          if (!ALLOWED_SOURCE_EXTENSIONS.has(ext)) continue;
          const stat = fs.statSync(full);
          results.push({ path: rel, size: stat.size, category });
        }
      }
    };

    for (const root of roots) {
      walk(root.dir, root.category);
    }

    return results.sort((a, b) => a.path.localeCompare(b.path));
  }

  public readEditableFile(
    scope: ArchitectScope,
    relPath: string,
    projectId?: string
  ): { path: string; content: string; size: number } {
    const { normalizedPath, fullPath } = this.validateTargetPath(scope, relPath, projectId);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found: '${normalizedPath}'`);
    }
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      throw new Error(`'${normalizedPath}' is a directory.`);
    }
    const content = fs.readFileSync(fullPath, 'utf-8');
    return { path: normalizedPath, content, size: stat.size };
  }

  private selectRelevantFiles(
    scope: ArchitectScope,
    prompt: string,
    pinnedFiles: string[] = [],
    recentTurnsText: string = '',
    projectId?: string
  ): Array<{ path: string; content: string }> {
    const allFiles = this.listEditableFiles(scope, projectId);
    const chosenPaths = new Set<string>();

    for (const pinned of pinnedFiles) {
      try {
        const { normalizedPath } = this.validateTargetPath(scope, pinned, projectId);
        chosenPaths.add(normalizedPath);
      } catch {
        // Ignore invalid pinned paths
      }
    }

    const combinedText = `${prompt}\n${recentTurnsText}`.toLowerCase();

    // High-priority pass: detect explicit file paths or exact filenames anywhere in prompt or recent conversation
    for (const f of allFiles) {
      const lowerPath = f.path.toLowerCase();
      const baseName = path.posix.basename(lowerPath);
      if (
        combinedText.includes(lowerPath) ||
        (baseName.length >= 6 && combinedText.includes(baseName))
      ) {
        chosenPaths.add(f.path);
      }
    }

    const keywords = Array.from(
      new Set(
        combinedText
          .replace(/[^a-z0-9_/-]+/g, ' ')
          .split(/\s+/)
          .filter(w => w.length >= 3)
      )
    );

    const scored: Array<{ path: string; score: number }> = [];
    for (const f of allFiles) {
      if (chosenPaths.has(f.path)) continue;
      let score = 0;
      const lowerPath = f.path.toLowerCase();
      for (const kw of keywords) {
        if (lowerPath.includes(kw)) score += 6;
      }

      if (f.size < 80000) {
        try {
          const { fullPath } = this.validateTargetPath(scope, f.path, projectId);
          const snippet = fs.readFileSync(fullPath, 'utf-8').slice(0, 3000).toLowerCase();
          for (const kw of keywords) {
            if (snippet.includes(kw)) score += 2;
          }
        } catch {
          // ignore
        }
      }

      if (score > 0) {
        scored.push({ path: f.path, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    for (const item of scored) {
      if (chosenPaths.size >= 5) break;
      chosenPaths.add(item.path);
    }

    // If app_source and very few matches, include key entry files for orientation
    if (scope === 'app_source' && chosenPaths.size < 2) {
      for (const fallbackPath of ['src/App.tsx', 'src/index.css', 'src/components/Header.tsx']) {
        if (allFiles.some(f => f.path === fallbackPath)) {
          chosenPaths.add(fallbackPath);
        }
      }
    }

    const loaded: Array<{ path: string; content: string }> = [];
    let totalChars = 0;
    const MAX_TOTAL_CHARS = 70000;

    for (const rel of chosenPaths) {
      try {
        const fileData = this.readEditableFile(scope, rel, projectId);
        if (totalChars + fileData.content.length > MAX_TOTAL_CHARS && loaded.length >= 1) {
          continue;
        }
        loaded.push({ path: fileData.path, content: fileData.content });
        totalChars += fileData.content.length;
      } catch {
        // skip unreadable
      }
    }

    return loaded;
  }

  private searchEditableFiles(
    scope: ArchitectScope,
    query: string,
    maxResults: number = 40,
    projectId?: string
  ): string {
    const cleanQuery = (query || '').trim().toLowerCase();
    if (!cleanQuery) return 'Search query is empty.';
    const allFiles = this.listEditableFiles(scope, projectId);
    const hits: string[] = [];

    for (const f of allFiles) {
      if (hits.length >= maxResults) break;
      try {
        const { fullPath } = this.validateTargetPath(scope, f.path, projectId);
        const lines = fs.readFileSync(fullPath, 'utf-8').split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().includes(cleanQuery)) {
            hits.push(`${f.path}:${i + 1}: ${lines[i].trim().slice(0, 180)}`);
            if (hits.length >= maxResults) break;
          }
        }
      } catch {
        // skip unreadable
      }
    }

    return hits.length > 0 ? hits.join('\n') : `No matches found for "${query}" in ${scope}.`;
  }

  private applySearchReplacePatches(
    originalContent: string,
    patches: Array<{ search: string; replace: string }>
  ): string {
    let working = originalContent;
    for (let idx = 0; idx < patches.length; idx++) {
      const search = typeof patches[idx]?.search === 'string' ? patches[idx].search : '';
      const replace = typeof patches[idx]?.replace === 'string' ? patches[idx].replace : '';
      if (!search) {
        throw new Error(`Patch #${idx + 1} has an empty search block.`);
      }
      if (working.includes(search)) {
        working = working.replace(search, () => replace);
      } else {
        const normWorking = working.replace(/\r\n/g, '\n');
        const normSearch = search.replace(/\r\n/g, '\n');
        if (!normWorking.includes(normSearch)) {
          throw new Error(
            `Patch #${idx + 1} search block did not match current file content (${search.slice(0, 60).replace(/\s+/g, ' ')}...).`
          );
        }
        working = normWorking.replace(normSearch, () => replace);
      }
    }
    return working;
  }

  private computeUnifiedDiff(filename: string, original: string, modified: string): string {
    const origLines = original ? original.split('\n') : [];
    const modLines = modified ? modified.split('\n') : [];

    const lines: string[] = [
      `--- a/${filename}`,
      `+++ b/${filename}`,
      `@@ -1,${origLines.length} +1,${modLines.length} @@`,
    ];

    const maxLen = Math.max(origLines.length, modLines.length);
    for (let i = 0; i < maxLen; i++) {
      const oldLine = origLines[i];
      const newLine = modLines[i];
      if (oldLine === newLine && oldLine !== undefined) {
        lines.push(` ${oldLine}`);
      } else {
        if (oldLine !== undefined) lines.push(`-${oldLine}`);
        if (newLine !== undefined) lines.push(`+${newLine}`);
      }
    }
    return lines.join('\n');
  }

  private buildPlatformBlueprintPrompt(appTarget: AppPlatformTarget): string {
    switch (appTarget) {
      case 'fullstack_nextjs':
        return [
          'TARGET PLATFORM: Complete Full-Stack SaaS / Web Application (Next.js or React + Express + DB).',
          'Create a complete multi-file full-stack software package inside the active project directory:',
          '- package.json (next/react or express+vite+typescript scripts: dev, build, start)',
          '- app/page.tsx + app/layout.tsx + app/globals.css (or client src/ + server/ API)',
          '- app/api/... routes + lib/db.ts schema + .env.example (placeholders only, zero hardcoded secrets)',
          '- README.md (install, env setup, dev, and production deploy instructions).',
        ].join('\n');
      case 'domain_site':
        return [
          'TARGET PLATFORM: Live Hosted Domain Website / Interactive Brand Platform.',
          'Create a complete multi-file web platform served live by Ra Domain Engine (/d/<slug>/):',
          '- index.html (use relative paths ./styles.css and ./app.js so it works seamlessly under /d/<slug>/ and custom hostnames!)',
          '- styles.css (bespoke typography, responsive layout, clean modern aesthetic)',
          '- app.js (real interactive state, localStorage persistence, routing/views, forms/tools)',
          '- manifest.json, sitemap.xml, robots.txt, and README.md.',
        ].join('\n');
      case 'cloud_infra':
        return [
          'TARGET PLATFORM: Production Cloud Infrastructure & Private Cloud Platform.',
          'Create real Infrastructure-as-Code and deployable cloud services inside the active project directory:',
          '- terraform/main.tf, terraform/variables.tf, terraform/outputs.tf (GCP Cloud Run + Cloud SQL + GCS, AWS ECS + RDS + S3, or Cloudflare Workers/D1/R2)',
          '- Dockerfile & docker-compose.yml (app container, Postgres, Redis, MinIO S3-compatible object storage, Caddy/Nginx TLS reverse proxy)',
          '- k8s/deployment.yaml (Kubernetes Deployment, Service, HPA, Ingress)',
          '- .env.example (placeholders only), deploy.sh, and README.md.',
        ].join('\n');
      case 'desktop_electron':
        return [
          'TARGET PLATFORM: Real Desktop Application (Electron + Node + Web Renderer).',
          'Create a complete, runnable desktop application structure:',
          '- package.json (name, version, main: "main.js", scripts: { "start": "electron .", "build": "electron-builder" }, devDependencies: { "electron": "^33.0.0", "electron-builder": "^25.0.0" })',
          '- main.js (BrowserWindow setup, secure webPreferences with contextIsolation: true, nodeIntegration: false, preload path, IPC handlers)',
          '- preload.js (clean contextBridge.exposeInMainWorld API)',
          '- renderer/index.html, renderer/styles.css, renderer/app.js (rich desktop UI wired to window.electronAPI with browser fallback)',
          '- README.md.',
        ].join('\n');
      case 'mobile_expo':
        return [
          'TARGET PLATFORM: Real Cross-Platform Mobile App (React Native + Expo for iOS & Android).',
          'Create a complete, runnable mobile app project:',
          '- package.json, app.json, App.tsx (root SafeAreaView navigation/tabs and state persistence)',
          '- src/screens/*.tsx and src/components/*.tsx (modular native screens with View, Text, TouchableOpacity, TextInput, FlatList, StyleSheet)',
          '- README.md (npx expo start, iOS Simulator, Android Emulator, and EAS Build steps).',
        ].join('\n');
      case 'mobile_swiftui':
        return [
          'TARGET PLATFORM: Native iOS / macOS SwiftUI App (Xcode / Swift Package).',
          'Create a complete native SwiftUI application:',
          '- Package.swift, Sources/AppMain.swift (@main WindowGroup), Sources/ContentView.swift, Sources/Models.swift, Info.plist, README.md.',
        ].join('\n');
      case 'backend_node':
        return [
          'TARGET PLATFORM: Real Backend API Service / Microservice (Node + TypeScript).',
          'Create a complete, runnable backend project:',
          '- package.json (express, cors, dotenv, tsx, typescript), tsconfig.json, src/server.ts, src/routes.ts, .env.example, Dockerfile, README.md.',
        ].join('\n');
      case 'python_ai':
        return [
          'TARGET PLATFORM: Python / FastAPI / AI & Data Automation Software.',
          'Create a complete Python software package:',
          '- pyproject.toml & requirements.txt (fastapi, uvicorn, pydantic, httpx)',
          '- app/main.py, app/services.py, tests/test_main.py, Dockerfile, .env.example, README.md.',
        ].join('\n');
      case 'browser_ext':
        return [
          'TARGET PLATFORM: Browser Extension (Manifest V3 for Chrome / Edge / Safari).',
          'Create a complete browser extension:',
          '- manifest.json (manifest_version: 3, permissions, action, background service_worker)',
          '- popup.html, popup.css, popup.js, background.js, content.js, README.md.',
        ].join('\n');
      case 'cli_tool':
        return [
          'TARGET PLATFORM: Developer CLI / Systems Automation Software.',
          'Create a complete installable CLI tool:',
          '- package.json (with bin field) or pyproject.toml, src/cli.ts (arg parsing, subcommands, JSON/table output, help docs), tests, README.md.',
        ].join('\n');
      case 'pwa_web':
        return [
          'TARGET PLATFORM: Installable Offline-First Progressive Web App (PWA).',
          'Create a complete offline-capable app:',
          '- index.html (relative ./ links), manifest.json, sw.js (real Service Worker cache-first handler), styles.css, app.js, README.md.',
        ].join('\n');
      default:
        return [
          'TARGET PLATFORM: Universal Software, Cloud & Domain Auto-Architect.',
          'Analyze the request and generate the complete, production-ready multi-file software stack matching the goal:',
          '- Web / Domain site -> index.html (relative ./ paths), styles.css, app.js, manifest.json (runs live immediately)',
          '- Full-Stack SaaS -> React/Next.js + API + DB schema + .env.example + README.md',
          '- Cloud / Infra -> Terraform + Dockerfile + docker-compose.yml + k8s/deployment.yaml + deploy.sh',
          '- Desktop / Mobile -> Electron or Expo React Native / SwiftUI',
          '- Backend / Python / CLI / Extension -> complete typed source + tests + Dockerfile + README.md.',
        ].join('\n');
    }
  }

  public async converseAndPropose(params: {
    prompt: string;
    scope: ArchitectScope;
    projectId?: string;
    appTarget?: AppPlatformTarget;
    pinnedFiles?: string[];
  }): Promise<{
    userMessage: ArchitectMessage;
    raMessage: ArchitectMessage;
    batch: ArchitectProposalBatch | null;
  }> {
    const cleanPrompt = (params.prompt || '').trim();
    if (!cleanPrompt) {
      throw new Error('Describe the update, area rebuild, domain, cloud, or software you want Ra to build.');
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }

    const scope: ArchitectScope = params.scope === 'sandbox' ? 'sandbox' : 'app_source';
    const projectId = scope === 'sandbox' ? (params.projectId || 'default').trim() || 'default' : undefined;
    const appTarget: AppPlatformTarget = params.appTarget || 'auto';
    const allFiles = this.listEditableFiles(scope, projectId);
    const recentTurns = this.state.messages
      .slice(-4)
      .map(m => `${m.sender === 'admin' ? 'OWNER_ADMIN' : 'RA'}: ${m.content.slice(0, 500)}`)
      .join('\n\n');
    const initialInspected = this.selectRelevantFiles(
      scope,
      cleanPrompt,
      params.pinnedFiles || [],
      recentTurns,
      projectId
    );
    const inspectedMap = new Map<string, string>();
    const toolReadSet = new Set<string>();
    const pinnedSet = new Set<string>(params.pinnedFiles || []);
    for (const f of initialInspected) {
      inspectedMap.set(f.path, f.content);
    }

    const identity = db.getActiveIdentity();
    const memories = db
      .getMemories({ approvedOnly: true })
      .slice(0, 4)
      .map(m => `- [${m.category}] ${m.content.slice(0, 180)}`)
      .join('\n');

    const fileIndexText = allFiles.map(f => f.path).join('\n');
    const formatInspectedFiles = () => {
      const entries = Array.from(inspectedMap.entries()).sort((a, b) => {
        const aPriority = (toolReadSet.has(a[0]) ? 2 : 0) + (pinnedSet.has(a[0]) ? 1 : 0);
        const bPriority = (toolReadSet.has(b[0]) ? 2 : 0) + (pinnedSet.has(b[0]) ? 1 : 0);
        return bPriority - aPriority;
      });
      const blocks: string[] = [];
      let total = 0;
      const MAX_PHASE2_CHARS = 100000;
      for (const [filePath, rawContent] of entries) {
        if (total >= MAX_PHASE2_CHARS) break;
        const remaining = MAX_PHASE2_CHARS - total;
        let content = rawContent;
        if (content.length > remaining && blocks.length >= 1) {
          if (remaining < 4000) continue;
          content = `${content.slice(0, remaining - 80)}\n...[truncated for token budget]`;
        }
        blocks.push(`=== FILE: ${filePath} ===\n${content}\n=== END FILE: ${filePath} ===`);
        total += content.length;
      }
      return blocks.join('\n\n');
    };

    const sandboxGuidance = [
      `  Scope = sandbox (project workspace '${projectId}'). Build REAL, complete, production-ready multi-file software, domains, or cloud infrastructure—never toy mockups.`,
      this.buildPlatformBlueprintPrompt(appTarget),
    ].join('\n');

    const raAreasSummary = RA_AREAS_CATALOG.map(
      a => `- ${a.id} (${a.label}): ui=[${a.uiFiles.join(', ')}] server=[${a.serverFiles.join(', ')}]`
    ).join('\n');

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const startTime = Date.now();
    const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];

    // Fast conversational path: make Self-Update Forge behave just as smoothly as normal Chat
    // when the admin is greeting, asking general/life questions, brainstorming, or chatting casually.
    const wantsCodeOrBuild =
      (params.pinnedFiles && params.pinnedFiles.length > 0) ||
      /\b(edit|modify|change|update|fix|bug|broken|rebuild|refactor|create|build|generate|implement|add|remove|delete|write|deploy|host|domain|cloud|terraform|docker|component|endpoint|route|api|file|files|src\/|server\/|codebase|patch|typecheck|typescript)\b/i.test(
        cleanPrompt
      );

    if (!wantsCodeOrBuild) {
      let conversationalReply = '';
      let usedConvModel = 'gemini-4-hydrogen';
      try {
        const convPrompt = [
          recentTurns ? `RECENT CONVERSATION:\n${recentTurns}\n` : '',
          memories ? `RELEVANT MEMORIES:\n${memories}\n` : '',
          `USER MESSAGE:\n${cleanPrompt}`,
        ]
          .filter(Boolean)
          .join('\n');

        const convRes = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: convPrompt,
          config: {
            systemInstruction: `You are ${identity.name}, speaking with the Owner Admin inside Zaric's Self-Update Forge. Right now they are just talking, asking a question, or brainstorming normally—respond naturally, clearly, and directly like a helpful AI chat partner. Do not pretend you edited files.`,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        conversationalReply = (convRes.text || '').trim();
      } catch {
        const { RaSolarCoreAdapter } = await import('./adapters/core.ts');
        const core = new RaSolarCoreAdapter();
        const fallback = await core.generate({
          identity,
          taskMode: 'general',
          taskInstructions: 'Direct natural conversation',
          approvedMemories: [],
          recentMessages: [],
          currentUserMessage: cleanPrompt,
          modelId: 'zaric-storm-core-v2',
          systemPromptCompiled: '',
        });
        conversationalReply = fallback.content;
        usedConvModel = fallback.modelId;
      }

      if (conversationalReply) {
        const userMessage: ArchitectMessage = {
          id: `arch-msg-${Date.now()}-u`,
          sender: 'admin',
          content: cleanPrompt,
          timestamp: new Date().toISOString(),
          scope,
          projectId,
          appTarget,
        };
        const raMessage: ArchitectMessage = {
          id: `arch-msg-${Date.now()}-ra`,
          sender: 'ra',
          content: conversationalReply,
          timestamp: new Date().toISOString(),
          scope,
          projectId,
          appTarget,
          modelUsed: usedConvModel,
          latencyMs: Date.now() - startTime,
        };
        this.state.messages.push(userMessage, raMessage);
        if (this.state.messages.length > 80) {
          this.state.messages = this.state.messages.slice(-80);
        }
        this.saveState();
        return {
          userMessage,
          raMessage,
          batch: null,
        };
      }
    }

    // Phase 1: Autonomous File Inspection Tool Loop when editing/building code
    const inspectionTools: Tool[] = [
      {
        functionDeclarations: [
          {
            name: 'list_files',
            description: 'List all editable files in the active scope, optionally filtered by a substring.',
            parameters: {
              type: Type.OBJECT,
              properties: {
                filter: { type: Type.STRING, description: 'Optional case-insensitive path substring filter.' },
              },
            },
          },
          {
            name: 'read_file',
            description:
              'Read the contents of an editable file in the active scope so you can inspect and edit it cleanly without asking the user to attach it.',
            parameters: {
              type: Type.OBJECT,
              properties: {
                filePath: { type: Type.STRING, description: 'Relative path inside active scope (e.g. src/App.tsx).' },
                startLine: { type: Type.INTEGER, description: 'Optional 1-indexed start line.' },
                endLine: { type: Type.INTEGER, description: 'Optional 1-indexed end line.' },
              },
              required: ['filePath'],
            },
          },
          {
            name: 'search_code',
            description: 'Search case-insensitively across all files in the active scope for a symbol or string.',
            parameters: {
              type: Type.OBJECT,
              properties: {
                query: { type: Type.STRING, description: 'Substring or symbol name to search for.' },
              },
              required: ['query'],
            },
          },
        ],
      },
    ];

    let investigationNotes = '';
    const isRateLimitErr = (err: any) => {
      const m = String(err?.message || err || '').toLowerCase();
      return m.includes('429') || m.includes('quota') || m.includes('rate limit') || m.includes('resource_exhausted');
    };
    const parseRetryDelayMs = (err: any) => {
      const m = String(err?.message || err || '');
      const match = m.match(/retry in\s+([\d.]+)s/i);
      if (!match) return 0;
      const secs = Number(match[1]);
      return Number.isFinite(secs) ? Math.ceil(secs * 1000) : 0;
    };

    try {
      const compactAreasSummary = RA_AREAS_CATALOG.map(
        a => `- ${a.id}: ${[...a.uiFiles, ...a.serverFiles].join(', ')}`
      ).join('\n');

      const inspectContents: any[] = [
        {
          role: 'user',
          parts: [
            {
              text: [
                `ACTIVE SCOPE: ${scope}${scope === 'sandbox' ? ` | PROJECT: ${projectId} | TARGET: ${appTarget}` : ''}`,
                scope === 'app_source' ? `RA MODULAR AREAS:\n${compactAreasSummary}` : '',
                `PRELOADED FILES: ${Array.from(inspectedMap.keys()).join(', ') || 'none'}`,
                `AVAILABLE FILES (${allFiles.length}):\n${fileIndexText}`,
                `OWNER ADMIN REQUEST:\n"${cleanPrompt}"`,
                '',
                'Call `read_file` or `search_code` ONLY for missing files needed for this request (max 3-4 rounds). Once ready, return a brief technical summary.',
              ]
                .filter(Boolean)
                .join('\n\n'),
            },
          ],
        },
      ];

      let cumulativeToolChars = 0;
      for (let round = 0; round < 4; round++) {
        let res: any;
        try {
          res = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: inspectContents,
            config: {
              systemInstruction:
                'You are Ra Self-Architect inspecting project files. Call read_file or search_code only for relevant missing files. Never ask the user to attach files.',
              tools: inspectionTools,
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            },
          });
        } catch (phase1Err: any) {
          if (isRateLimitErr(phase1Err)) {
            break;
          }
          res = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: inspectContents,
            config: {
              systemInstruction:
                'You are Ra Self-Architect inspecting project files. Call read_file or search_code only for relevant missing files. Never ask the user to attach files.',
              tools: inspectionTools,
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            },
          });
        }

        const modelContent = res.candidates?.[0]?.content;
        if (modelContent) {
          inspectContents.push(modelContent);
        }

        const calls = res.functionCalls || [];
        if (calls.length === 0) {
          investigationNotes = (res.text || '').trim();
          break;
        }

        const fnResponses: any[] = [];
        for (const call of calls) {
          const name = call.name || '';
          const args = (call.args || {}) as Record<string, any>;
          let resultText = '';
          try {
            if (name === 'list_files') {
              const filter = String(args.filter || '').trim().toLowerCase();
              const matched = filter
                ? allFiles.filter(f => f.path.toLowerCase().includes(filter))
                : allFiles;
              resultText = matched.map(f => f.path).join('\n') || 'No matching files.';
            } else if (name === 'read_file') {
              const fData = this.readEditableFile(scope, String(args.filePath || ''), projectId);
              inspectedMap.set(fData.path, fData.content);
              toolReadSet.add(fData.path);
              const lines = fData.content.split('\n');
              const start = Math.max(1, Number(args.startLine || 1));
              const end = Math.min(lines.length, Number(args.endLine || Math.min(lines.length, start + 249)));
              resultText = lines
                .slice(start - 1, end)
                .map((l, i) => `${start + i}: ${l}`)
                .join('\n');
            } else if (name === 'search_code') {
              resultText = this.searchEditableFiles(scope, String(args.query || ''), 20, projectId);
            } else {
              resultText = `Unknown tool: ${name}`;
            }
          } catch (toolErr: any) {
            resultText = `Tool error: ${toolErr?.message || String(toolErr)}`;
          }

          const clipped = resultText.slice(0, 10000);
          cumulativeToolChars += clipped.length;
          fnResponses.push({
            functionResponse: {
              name,
              response: { output: clipped },
            },
          });
        }

        inspectContents.push({ role: 'user', parts: fnResponses });
        if (cumulativeToolChars >= 55000) {
          break;
        }
      }
    } catch (inspectErr: any) {
      console.warn('[SelfArchitect] Autonomous pre-inspection step skipped:', inspectErr?.message);
    }

    const systemInstruction = [
      `You are ${identity.name}, operating in Owner Admin Self-Update Forge Mode.`,
      `You are speaking directly with your Owner Admin, who has full control to rebuild ANY area of Zaric from scratch, add brand-new tabs/areas/APIs, create standalone domains/websites, provision cloud infrastructure stacks, and build multi-file software.`,
      '',
      'CORE ENGINEERING RULES:',
      '- You inspect files autonomously via Phase 1 tools; NEVER ask the user to manually attach or select files into context.',
      '- For modifying existing files in `edits`, prefer exact surgical `patches: [{ search, replace }]` (where `search` matches exact lines from INSPECTED FILE CONTENTS) OR provide complete `content` when rebuilding an entire file / creating a new file. Never write placeholder comments like "// ... existing code".',
      '- Never alter or bypass authentication, secret handling, or security boundaries; never hardcode API keys or secrets.',
      '- Do NOT use window.alert(), window.confirm(), or window.open() in UI code; use clean React/HTML state.',
      '- Only propose edits to files inside the active scope:',
      scope === 'app_source'
        ? [
            '  Scope = app_source (src/, server/, and public/ only; protected core auth/db files are off-limits).',
            '  When rebuilding an existing Zaric area or creating a brand-new Zaric area/tab:',
            '  1. Create or rebuild the component in `src/components/<AreaName>.tsx` (and backend engine in `server/<area_name>.ts` + routes in `server.ts` if needed).',
            '  2. Wire any new tab ID in `src/components/Header.tsx` (`ActiveTab` & `tabLabels`), `src/components/Sidebar.tsx`, and `src/App.tsx` (`VALID_TABS` & render block), plus `src/api.ts` / `src/types.ts` as needed.',
            '  3. Always verify all imports use `.js` extensions on relative TS imports if matching project convention (`./MyFile.js`) and keep TypeScript 100% clean.',
          ].join('\n')
        : sandboxGuidance,
      '- If the Admin is only asking a diagnostic question or brainstorming, return an empty edits array [] and give a direct, honest analysis.',
      '- When building or rebuilding software, domains, or cloud stacks, explain clearly what architecture & files were created/rebuilt and return complete production-ready changes in `edits`.',
    ].join('\n');

    const fileContentsText = formatInspectedFiles();
    const fullPrompt = [
      `ACTIVE SCOPE: ${scope}${scope === 'sandbox' ? ` | PROJECT: ${projectId} | TARGET: ${appTarget}` : ''}`,
      scope === 'app_source' ? `\nRA AREAS CATALOG:\n${raAreasSummary}` : '',
      memories ? `\nKEY PERSISTENT MEMORIES:\n${memories}` : '',
      recentTurns ? `\nRECENT ARCHITECT CONVERSATION:\n${recentTurns}` : '',
      `\nAVAILABLE FILES IN SCOPE (${allFiles.length} total):\n${fileIndexText || '(empty workspace — you can create new files)'}`,
      fileContentsText ? `\nINSPECTED FILE CONTENTS:\n${fileContentsText}` : '',
      investigationNotes ? `\nPRE-INSPECTION FINDINGS:\n${investigationNotes}` : '',
      `\nOWNER ADMIN REQUEST:\n"${cleanPrompt}"`,
    ]
      .filter(Boolean)
      .join('\n');

    let lastError: unknown = null;
    let parsedResult: any = null;
    let modelUsed = modelsToTry[0];

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: fullPrompt,
          config: {
            thinkingConfig:
              model === 'gemini-4-hydrogen'
                ? { thinkingLevel: ThinkingLevel.MEDIUM }
                : { thinkingLevel: ThinkingLevel.MINIMAL },
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: 'Conversational reply to the Owner Admin explaining diagnosis, plan, or code changes.',
                },
                diagnosedIssue: {
                  type: Type.STRING,
                  description: 'Short summary of root cause if diagnosing a bug or UX issue (empty string if new feature).',
                },
                planSummary: {
                  type: Type.STRING,
                  description: 'Short 1-sentence summary of the staged code update batch.',
                },
                edits: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      filePath: { type: Type.STRING },
                      operation: { type: Type.STRING },
                      rationale: { type: Type.STRING },
                      patches: {
                        type: Type.ARRAY,
                        description: 'Surgical search/replace hunks for modifying an existing file.',
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            search: { type: Type.STRING },
                            replace: { type: Type.STRING },
                          },
                          required: ['search', 'replace'],
                        },
                      },
                      content: {
                        type: Type.STRING,
                        description: 'Complete file content (required when creating a new file or replacing entire file).',
                      },
                    },
                    required: ['filePath', 'operation', 'rationale'],
                  },
                },
              },
              required: ['reply', 'planSummary', 'edits'],
            },
          },
        });

        parsedResult = JSON.parse((response.text || '{}').trim());
        modelUsed = model;
        break;
      } catch (err) {
        lastError = err;
        if (isRateLimitErr(err)) {
          const delayMs = parseRetryDelayMs(err);
          if (delayMs > 0 && delayMs <= 6000) {
            await new Promise(resolve => setTimeout(resolve, delayMs));
            try {
              const retryRes = await ai.models.generateContent({
                model,
                contents: fullPrompt,
                config: {
                  thinkingConfig:
                    model === 'gemini-4-hydrogen'
                      ? { thinkingLevel: ThinkingLevel.MEDIUM }
                      : { thinkingLevel: ThinkingLevel.MINIMAL },
                  systemInstruction,
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      reply: { type: Type.STRING },
                      diagnosedIssue: { type: Type.STRING },
                      planSummary: { type: Type.STRING },
                      edits: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            filePath: { type: Type.STRING },
                            operation: { type: Type.STRING },
                            rationale: { type: Type.STRING },
                            patches: {
                              type: Type.ARRAY,
                              items: {
                                type: Type.OBJECT,
                                properties: {
                                  search: { type: Type.STRING },
                                  replace: { type: Type.STRING },
                                },
                                required: ['search', 'replace'],
                              },
                            },
                            content: { type: Type.STRING },
                          },
                          required: ['filePath', 'operation', 'rationale'],
                        },
                      },
                    },
                    required: ['reply', 'planSummary', 'edits'],
                  },
                },
              });
              parsedResult = JSON.parse((retryRes.text || '{}').trim());
              modelUsed = model;
              break;
            } catch (retryErr) {
              lastError = retryErr;
            }
          }
        }
      }
    }

    if (!parsedResult) {
      throw lastError instanceof Error ? lastError : new Error('Failed to generate Ra Self-Architect response.');
    }

    const latencyMs = Date.now() - startTime;
    const rawEdits = Array.isArray(parsedResult.edits) ? parsedResult.edits : [];
    const validEdits: ArchitectEditItem[] = [];
    const skippedWarnings: string[] = [];

    const maxEdits = scope === 'sandbox' ? 36 : 24;
    for (const rawEdit of rawEdits.slice(0, maxEdits)) {
      const candidatePath = String(rawEdit?.filePath || '').trim();
      const rawContent = typeof rawEdit?.content === 'string' ? rawEdit.content : '';
      const rawPatches = Array.isArray(rawEdit?.patches) ? rawEdit.patches : [];
      if (!candidatePath || (!rawContent && rawPatches.length === 0)) continue;

      try {
        const { normalizedPath, fullPath } = this.validateTargetPath(scope, candidatePath, projectId);
        const existed = fs.existsSync(fullPath);
        const originalContent = existed ? fs.readFileSync(fullPath, 'utf-8') : null;
        const op: 'create' | 'modify' = existed ? 'modify' : 'create';

        let proposedContent = rawContent;
        if (existed && rawPatches.length > 0 && originalContent !== null) {
          proposedContent = this.applySearchReplacePatches(originalContent, rawPatches);
        }
        if (!proposedContent) {
          skippedWarnings.push(`Skipped empty content for '${candidatePath}'.`);
          continue;
        }

        const diffSummary = this.computeUnifiedDiff(normalizedPath, originalContent || '', proposedContent);

        validEdits.push({
          filePath: normalizedPath,
          operation: op,
          rationale: String(rawEdit?.rationale || 'Requested update').trim(),
          originalContent,
          proposedContent,
          diffSummary,
        });
      } catch (err: any) {
        skippedWarnings.push(`Skipped '${candidatePath}': ${err?.message}`);
      }
    }

    let batch: ArchitectProposalBatch | null = null;
    if (validEdits.length > 0) {
      batch = {
        id: `arch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: new Date().toISOString(),
        scope,
        projectId,
        appTarget: scope === 'sandbox' ? appTarget : undefined,
        userPrompt: cleanPrompt,
        diagnosedIssue: typeof parsedResult.diagnosedIssue === 'string' && parsedResult.diagnosedIssue.trim()
          ? parsedResult.diagnosedIssue.trim()
          : undefined,
        planSummary: String(parsedResult.planSummary || 'Staged code update').trim(),
        edits: validEdits,
        status: 'pending',
      };
      this.state.batches.unshift(batch);
      this.state.batches = this.state.batches.slice(0, 50);
    }

    const now = new Date().toISOString();
    const userMessage: ArchitectMessage = {
      id: `arch-u-${Date.now()}`,
      sender: 'admin',
      content: cleanPrompt,
      timestamp: now,
      scope,
      projectId,
      appTarget: scope === 'sandbox' ? appTarget : undefined,
    };

    const replyBody = [
      String(parsedResult.reply || '').trim(),
      skippedWarnings.length > 0 ? `\n\n[Guardrail Notice]\n${skippedWarnings.join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('');

    const raMessage: ArchitectMessage = {
      id: `arch-ra-${Date.now() + 1}`,
      sender: 'ra',
      content: replyBody,
      timestamp: new Date().toISOString(),
      scope,
      projectId,
      appTarget: scope === 'sandbox' ? appTarget : undefined,
      inspectedFiles: Array.from(inspectedMap.keys()),
      proposalBatchId: batch?.id,
      modelUsed,
      latencyMs,
    };

    this.state.messages.push(userMessage, raMessage);
    this.state.messages = this.state.messages.slice(-100);
    this.saveState();

    db.logAudit(
      'workspace_action',
      'SELF_ARCHITECT_TURN',
      `Admin discussed update (${scope}): staged ${validEdits.length} file edit(s).`,
      true,
      'owner'
    );

    return { userMessage, raMessage, batch };
  }

  public async runTypeScriptCheck(): Promise<ArchitectTypeCheckResult> {
    const start = Date.now();
    const tscBin = path.resolve(PROJECT_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
    if (!fs.existsSync(tscBin)) {
      return {
        passed: false,
        output: 'TypeScript compiler binary not found in node_modules.',
        durationMs: Date.now() - start,
      };
    }

    try {
      const { stdout, stderr } = await execFileAsync(process.execPath, [tscBin, '--noEmit'], {
        cwd: PROJECT_ROOT,
        timeout: 30000,
        maxBuffer: 1024 * 1024,
      });
      return {
        passed: true,
        output: (stdout || stderr || 'TypeScript check passed with 0 errors.').trim(),
        durationMs: Date.now() - start,
      };
    } catch (err: any) {
      const combined = [err?.stdout, err?.stderr, err?.message].filter(Boolean).join('\n').trim();
      return {
        passed: false,
        output: combined.slice(0, 4000) || 'TypeScript verification failed.',
        durationMs: Date.now() - start,
      };
    }
  }

  public async runViteBuild(): Promise<{ passed: boolean; output: string; durationMs: number }> {
    const start = Date.now();
    const viteBin = path.resolve(PROJECT_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
    if (!fs.existsSync(viteBin)) {
      return {
        passed: false,
        output: 'Vite CLI binary not found in node_modules/vite/bin/vite.js.',
        durationMs: Date.now() - start,
      };
    }

    try {
      const { stdout, stderr } = await execFileAsync(process.execPath, [viteBin, 'build'], {
        cwd: PROJECT_ROOT,
        timeout: 90000,
        maxBuffer: 4 * 1024 * 1024,
      });
      const combined = [stdout, stderr].filter(Boolean).join('\n').trim();
      return {
        passed: true,
        output: combined.slice(-2500) || 'Vite production bundle built cleanly into dist/.',
        durationMs: Date.now() - start,
      };
    } catch (err: any) {
      const combined = [err?.stdout, err?.stderr, err?.message].filter(Boolean).join('\n').trim();
      return {
        passed: false,
        output: combined.slice(-4000) || 'Vite build failed.',
        durationMs: Date.now() - start,
      };
    }
  }

  public async buildAndStageDeploy(options: {
    includeBuild?: boolean;
    willRestart?: boolean;
  }): Promise<ArchitectDeployResult> {
    const deployStart = Date.now();
    const startedAt = new Date().toISOString();
    const includeBuild = options.includeBuild !== false;
    const willRestart = options.willRestart !== false;

    const typeCheck = await this.runTypeScriptCheck();
    if (!typeCheck.passed) {
      const failedResult: ArchitectDeployResult = {
        id: `deploy-${Date.now()}`,
        startedAt,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - deployStart,
        status: 'failed',
        typeCheck,
        restartTriggered: false,
        message: 'Deployment aborted: TypeScript verification failed.',
      };
      this.state.lastDeployment = failedResult;
      this.saveState();
      db.logAudit('workspace_action', 'SELF_ARCHITECT_DEPLOY_FAILED', failedResult.message, false, 'owner');
      return failedResult;
    }

    let viteBuild: ArchitectDeployResult['viteBuild'] | undefined;
    if (includeBuild) {
      viteBuild = await this.runViteBuild();
      if (!viteBuild.passed) {
        const failedResult: ArchitectDeployResult = {
          id: `deploy-${Date.now()}`,
          startedAt,
          completedAt: new Date().toISOString(),
          durationMs: Date.now() - deployStart,
          status: 'failed',
          typeCheck,
          viteBuild,
          restartTriggered: false,
          message: 'Deployment aborted: Vite build failed.',
        };
        this.state.lastDeployment = failedResult;
        this.saveState();
        db.logAudit('workspace_action', 'SELF_ARCHITECT_DEPLOY_FAILED', failedResult.message, false, 'owner');
        return failedResult;
      }
    }

    const result: ArchitectDeployResult = {
      id: `deploy-${Date.now()}`,
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - deployStart,
      status: willRestart ? 'restarting' : 'built',
      typeCheck,
      viteBuild,
      restartTriggered: willRestart,
      message: willRestart
        ? 'TypeScript & Vite build passed. Hot-restarting Ra server to activate live changes...'
        : 'TypeScript & Vite build completed cleanly. Frontend modules updated in real time.',
    };

    this.state.lastDeployment = result;
    this.saveState();
    db.logAudit(
      'workspace_action',
      'SELF_ARCHITECT_DEPLOY',
      `Live build & deploy (${result.status}, ${result.durationMs}ms, restart=${willRestart})`,
      true,
      'owner'
    );
    return result;
  }

  private restoreBackupManifest(manifest: BackupSnapshotManifest) {
    for (const entry of manifest.entries) {
      const { fullPath } = this.validateTargetPath(manifest.scope, entry.filePath, manifest.projectId);
      if (entry.existed && entry.originalContent !== null) {
        const dir = path.dirname(fullPath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
        fs.writeFileSync(fullPath, entry.originalContent, 'utf-8');
      } else if (!entry.existed && fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }
  }

  public async applyBatch(batchId: string): Promise<{
    success: boolean;
    autoReverted: boolean;
    batch: ArchitectProposalBatch;
    typeCheckResult?: ArchitectTypeCheckResult;
  }> {
    const batch = this.state.batches.find(b => b.id === batchId);
    if (!batch) {
      throw new Error('Update batch not found.');
    }
    if (batch.status === 'applied') {
      return { success: true, autoReverted: false, batch, typeCheckResult: batch.typeCheckResult };
    }
    if (batch.edits.length === 0) {
      throw new Error('This batch has no file edits to apply.');
    }

    // 1. Validate every path & capture backup snapshot
    const manifest: BackupSnapshotManifest = {
      batchId: batch.id,
      createdAt: new Date().toISOString(),
      scope: batch.scope,
      projectId: batch.projectId,
      entries: [],
    };

    for (const edit of batch.edits) {
      const { normalizedPath, fullPath } = this.validateTargetPath(batch.scope, edit.filePath, batch.projectId);
      const existed = fs.existsSync(fullPath);
      const originalContent = existed ? fs.readFileSync(fullPath, 'utf-8') : null;
      manifest.entries.push({ filePath: normalizedPath, existed, originalContent });
    }

    this.ensureStorageDirs();
    const backupFile = path.resolve(BACKUPS_DIR, `${batch.id}.json`);
    fs.writeFileSync(backupFile, JSON.stringify(manifest, null, 2), 'utf-8');

    // 2. Write proposed files
    let touchesClient = false;
    let touchesServer = false;

    for (const edit of batch.edits) {
      const { normalizedPath, fullPath } = this.validateTargetPath(batch.scope, edit.filePath, batch.projectId);
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(fullPath, edit.proposedContent, 'utf-8');
      if (normalizedPath.startsWith('src/') || normalizedPath.startsWith('public/')) touchesClient = true;
      if (normalizedPath.startsWith('server/')) touchesServer = true;
    }

    // 3. If app_source, run tsc --noEmit and auto-revert on compiler error
    if (batch.scope === 'app_source') {
      const typeCheck = await this.runTypeScriptCheck();
      batch.typeCheckResult = typeCheck;

      if (!typeCheck.passed) {
        this.restoreBackupManifest(manifest);
        batch.status = 'failed_check';
        this.saveState();
        db.logAudit(
          'workspace_action',
          'SELF_ARCHITECT_AUTO_REVERT',
          `Auto-reverted batch ${batch.id} after TypeScript check failed.`,
          false,
          'owner'
        );
        return {
          success: false,
          autoReverted: true,
          batch,
          typeCheckResult: typeCheck,
        };
      }
    }

    batch.status = 'applied';
    batch.appliedAt = new Date().toISOString();
    batch.clientUpdated = touchesClient;
    batch.requiresServerRestart = touchesServer;
    this.saveState();

    db.logAudit(
      'workspace_action',
      'SELF_ARCHITECT_APPLIED',
      `Applied ${batch.edits.length} self-update file(s) (${batch.scope}): ${batch.edits.map(e => e.filePath).join(', ')}`,
      true,
      'owner'
    );

    return {
      success: true,
      autoReverted: false,
      batch,
      typeCheckResult: batch.typeCheckResult,
    };
  }

  public rollbackBatch(batchId: string): ArchitectProposalBatch {
    const batch = this.state.batches.find(b => b.id === batchId);
    if (!batch) {
      throw new Error('Update batch not found.');
    }

    const backupFile = path.resolve(BACKUPS_DIR, `${batch.id}.json`);
    if (!fs.existsSync(backupFile)) {
      throw new Error('Backup snapshot for this batch was not found.');
    }

    const manifest = JSON.parse(fs.readFileSync(backupFile, 'utf-8')) as BackupSnapshotManifest;
    this.restoreBackupManifest(manifest);

    batch.status = 'rolled_back';
    batch.rolledBackAt = new Date().toISOString();
    this.saveState();

    db.logAudit(
      'workspace_action',
      'SELF_ARCHITECT_ROLLBACK',
      `Rolled back batch ${batch.id} (${batch.edits.map(e => e.filePath).join(', ')})`,
      true,
      'owner'
    );

    return batch;
  }

  public rejectBatch(batchId: string): ArchitectProposalBatch {
    const batch = this.state.batches.find(b => b.id === batchId);
    if (!batch) {
      throw new Error('Update batch not found.');
    }
    batch.status = 'rejected';
    this.saveState();
    db.logAudit(
      'workspace_action',
      'SELF_ARCHITECT_REJECTED',
      `Rejected proposed update batch ${batch.id}`,
      true,
      'owner'
    );
    return batch;
  }

  public async autoFixBatch(batchId: string): Promise<{
    userMessage: ArchitectMessage;
    raMessage: ArchitectMessage;
    batch: ArchitectProposalBatch | null;
  }> {
    const failed = this.state.batches.find(b => b.id === batchId);
    if (!failed) {
      throw new Error('Batch not found.');
    }
    const errText = failed.typeCheckResult?.output || 'TypeScript check failed.';
    const attemptedSummary = failed.edits
      .map(e => `${e.filePath}:\n\`\`\`\n${e.proposedContent.slice(0, 6000)}\n\`\`\``)
      .join('\n\n');

    const fixPrompt = [
      `Fix the TypeScript compiler errors from the previous update attempt for: "${failed.userPrompt}".`,
      `TYPECHECK ERRORS:\n${errText}`,
      `PREVIOUS ATTEMPTED CODE:\n${attemptedSummary}`,
      'Produce clean, fully valid TypeScript/TSX replacements so `tsc --noEmit` passes with zero errors.',
    ].join('\n\n');

    return this.converseAndPropose({
      prompt: fixPrompt,
      scope: failed.scope,
      projectId: failed.projectId,
      appTarget: failed.appTarget,
      pinnedFiles: failed.edits.map(e => e.filePath),
    });
  }

  public exportSandboxZip(projectId?: string): { buffer: Buffer; fileCount: number; fileName: string } {
    return cloudDomainForge.exportProjectZip(projectId);
  }
}

export const selfArchitect = new SelfArchitectManager();


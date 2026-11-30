import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import { workspaceManager } from './workspace.ts';
import { buildZipBuffer } from './iosKit.ts';
import { db } from './db.ts';
import type {
  AppPlatformTarget,
  ArchitectFileInfo,
  ArchitectProjectInfo,
  CloudProviderTarget,
  CloudStackRecord,
  HostedDomainRecord,
  RaAreaDefinition,
} from './types.ts';

const PROJECT_ROOT = path.resolve(process.cwd());
const DATA_DIR = path.resolve(PROJECT_ROOT, 'data');
const PROJECTS_ROOT = path.resolve(DATA_DIR, 'projects');
const PROJECTS_REGISTRY_FILE = path.resolve(DATA_DIR, 'projects_registry.json');
const DOMAINS_REGISTRY_FILE = path.resolve(DATA_DIR, 'domains_registry.json');
const CLOUDS_REGISTRY_FILE = path.resolve(DATA_DIR, 'clouds_registry.json');

export const RA_AREAS_CATALOG: RaAreaDefinition[] = [
  {
    id: 'shell',
    label: 'Navigation Shell & Core Layout',
    category: 'Core System',
    description: 'Top header, sidebar navigation, mobile bottom bar, viewport height sync, and global theme.',
    uiFiles: ['src/App.tsx', 'src/components/Header.tsx', 'src/components/Sidebar.tsx', 'src/index.css'],
    serverFiles: ['server.ts'],
  },
  {
    id: 'chat',
    label: 'Zaric Chat, Vision & Voice',
    category: 'Companion',
    description: 'Primary conversational AI workspace powered by the computerized Brain Cortex, photo vision, web search, and voice modal.',
    uiFiles: ['src/components/ChatView.tsx', 'src/components/VoiceModal.tsx', 'src/api.ts'],
    serverFiles: ['server.ts', 'server/brain.ts', 'server/memory_retriever.ts', 'server/learner.ts'],
  },
  {
    id: 'saga',
    label: 'Book Series, Art & Universe Studio',
    category: 'Companion',
    description: 'Upload Chapters 1–3, auto-paginate book pages, plan/generate illustrations every few pages, co-write new chapters, and extract a living Universe Codex.',
    uiFiles: ['src/components/SagaStudioView.tsx'],
    serverFiles: ['server/book_series.ts', 'server/creative.ts', 'server.ts'],
  },
  {
    id: 'personas',
    label: 'Sub-Personas & Game PC Studio',
    category: 'Companion',
    description: 'Zaric personality and 15 character sub-personas prepped as AI-driven game-world Playable Characters (PCs) with JSON rig export.',
    uiFiles: ['src/components/SubPersonasStudio.tsx'],
    serverFiles: ['server/personas.ts', 'server.ts'],
  },
  {
    id: 'brain',
    label: 'Computerized Brain Cortex',
    category: 'Companion',
    description: '11-region neurocognitive processor, Self-Improve Objective cycles, and 5-Domain Study Lab (history, entertainment, manga/comics, world creation, human NPC acting).',
    uiFiles: ['src/components/BrainCortexView.tsx', 'src/components/FatherLinkView.tsx', 'src/components/MindStudioView.tsx'],
    serverFiles: ['server/brain.ts', 'server/father_link.ts', 'server.ts'],
  },
  {
    id: 'memories',
    label: 'Memory Vault',
    category: 'Companion',
    description: 'Persistent approved memory store, pinning, importance tagging, and semantic memory retrieval.',
    uiFiles: ['src/components/MemoryVault.tsx'],
    serverFiles: ['server/memory_retriever.ts', 'server.ts'],
  },
  {
    id: 'identity',
    label: 'Identity Core',
    category: 'Companion',
    description: 'Editable personality traits, speaking voice, principles, goals, and identity compiler.',
    uiFiles: ['src/components/IdentityEditor.tsx'],
    serverFiles: ['server/identity.ts', 'server.ts'],
  },
  {
    id: 'ios',
    label: 'iPhone & Phone Sync',
    category: 'Devices',
    description: 'Apple signed .mobileconfig profiles, Siri Shortcuts, Scriptable widgets, and Phone <-> Chromebook automatic cloud sync.',
    uiFiles: ['src/components/IosSiriStudio.tsx', 'src/hooks/usePhoneSelfUpdate.ts'],
    serverFiles: ['server/iosKit.ts', 'server/ios_profile_signer.ts', 'server.ts'],
  },
  {
    id: 'security',
    label: 'Privacy & Security',
    category: 'System',
    description: 'Admin authentication, Sovereign Lock, test suite runner, audit log viewer, and theme color picker.',
    uiFiles: ['src/components/SecurityView.tsx', 'src/components/AdminAuthModal.tsx'],
    serverFiles: ['server/test_runner.ts', 'server.ts'],
  },
  {
    id: 'providers',
    label: 'Models & Connections',
    category: 'System',
    description: 'Provider configuration and local LLM adapter testing.',
    uiFiles: ['src/components/ModelConnections.tsx'],
    serverFiles: ['server/adapters/index.ts', 'server.ts'],
  },
];

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const BLOCKED_STATIC_NAMES = new Set(['.env', '.env.local', '.env.production', '.git']);
const BLOCKED_STATIC_EXTS = new Set(['.pem', '.key', '.p12', '.pfx', '.crt', '.tfstate']);

export function sanitizeSlug(raw: string, fallback: string = 'app'): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function validateHostname(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .trim();
  if (!cleaned) return '';
  if (
    cleaned === 'localhost' ||
    cleaned.endsWith('.localhost') ||
    cleaned.endsWith('.local') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(cleaned)
  ) {
    throw new Error('Provide a real public domain or subdomain (e.g. app.mydomain.com).');
  }
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(cleaned)) {
    throw new Error(`Invalid domain hostname '${raw}'. Expected format like app.example.com.`);
  }
  return cleaned;
}

class CloudDomainForgeManager {
  private projects: ArchitectProjectInfo[] = [];
  private domains: HostedDomainRecord[] = [];
  private clouds: CloudStackRecord[] = [];

  constructor() {
    this.ensureStorage();
    this.loadAll();
  }

  private ensureStorage() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(PROJECTS_ROOT)) fs.mkdirSync(PROJECTS_ROOT, { recursive: true });
  }

  private loadAll() {
    try {
      if (fs.existsSync(PROJECTS_REGISTRY_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(PROJECTS_REGISTRY_FILE, 'utf-8'));
        this.projects = Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      this.projects = [];
    }

    try {
      if (fs.existsSync(DOMAINS_REGISTRY_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DOMAINS_REGISTRY_FILE, 'utf-8'));
        this.domains = Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      this.domains = [];
    }

    try {
      if (fs.existsSync(CLOUDS_REGISTRY_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CLOUDS_REGISTRY_FILE, 'utf-8'));
        this.clouds = Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      this.clouds = [];
    }
  }

  private saveProjects() {
    this.ensureStorage();
    fs.writeFileSync(PROJECTS_REGISTRY_FILE, JSON.stringify(this.projects, null, 2), 'utf-8');
  }

  private saveDomains() {
    this.ensureStorage();
    fs.writeFileSync(DOMAINS_REGISTRY_FILE, JSON.stringify(this.domains, null, 2), 'utf-8');
  }

  private saveClouds() {
    this.ensureStorage();
    fs.writeFileSync(CLOUDS_REGISTRY_FILE, JSON.stringify(this.clouds, null, 2), 'utf-8');
  }

  public getRaAreas(): RaAreaDefinition[] {
    return RA_AREAS_CATALOG;
  }

  public getAreaById(id: string): RaAreaDefinition | undefined {
    return RA_AREAS_CATALOG.find(a => a.id === id);
  }

  public resolveProjectRoot(projectId?: string): { id: string; rootDir: string } {
    const cleanId = (projectId || 'default').trim();
    if (!cleanId || cleanId === 'default' || cleanId === 'workspace') {
      return { id: 'default', rootDir: path.resolve(DATA_DIR, 'workspace') };
    }
    const slug = sanitizeSlug(cleanId, 'default');
    if (slug === 'default' || slug === 'workspace') {
      return { id: 'default', rootDir: path.resolve(DATA_DIR, 'workspace') };
    }
    const rootDir = path.resolve(PROJECTS_ROOT, slug);
    if (!rootDir.startsWith(PROJECTS_ROOT + path.sep)) {
      throw new Error(`Invalid project path for '${projectId}'.`);
    }
    if (!fs.existsSync(rootDir)) {
      fs.mkdirSync(rootDir, { recursive: true });
    }
    return { id: slug, rootDir };
  }

  public resolveProjectFilePath(projectId: string | undefined, relativePath: string): {
    projectId: string;
    normalizedPath: string;
    fullPath: string;
  } {
    if (!relativePath || typeof relativePath !== 'string') {
      throw new Error('File path is required.');
    }
    if (relativePath.includes('\0')) {
      throw new Error('Null byte rejected in file path.');
    }
    const cleaned = relativePath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
    if (!cleaned || cleaned.startsWith('/') || /^[a-zA-Z]:/.test(cleaned)) {
      throw new Error(`Path '${relativePath}' must be relative.`);
    }
    const segments = cleaned.split('/');
    if (segments.some(s => s === '..' || s === '.' || s.length === 0)) {
      throw new Error(`Invalid path segments in '${relativePath}'.`);
    }

    const { id, rootDir } = this.resolveProjectRoot(projectId);
    if (id === 'default') {
      const fullPath = workspaceManager.resolveSafePath(cleaned);
      return { projectId: 'default', normalizedPath: cleaned, fullPath };
    }

    const fullPath = path.resolve(rootDir, cleaned);
    if (!fullPath.startsWith(rootDir + path.sep)) {
      throw new Error(`Path '${relativePath}' escapes project '${id}'.`);
    }
    return { projectId: id, normalizedPath: cleaned, fullPath };
  }

  public listProjectFiles(projectId?: string): ArchitectFileInfo[] {
    const { id, rootDir } = this.resolveProjectRoot(projectId);
    if (!fs.existsSync(rootDir)) return [];

    const files: ArchitectFileInfo[] = [];
    const walk = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else {
          const rel = path.relative(rootDir, full).replace(/\\/g, '/');
          const stat = fs.statSync(full);
          files.push({ path: rel, size: stat.size, category: 'sandbox' });
        }
      }
    };
    walk(rootDir);
    return files.sort((a, b) => a.path.localeCompare(b.path));
  }

  public readProjectFile(projectId: string | undefined, relPath: string): { path: string; content: string; size: number } {
    const { normalizedPath, fullPath } = this.resolveProjectFilePath(projectId, relPath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found: '${normalizedPath}'`);
    }
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      throw new Error(`'${normalizedPath}' is a directory.`);
    }
    return {
      path: normalizedPath,
      content: fs.readFileSync(fullPath, 'utf-8'),
      size: stat.size,
    };
  }

  public writeProjectFile(projectId: string | undefined, relPath: string, content: string): string {
    const { normalizedPath, fullPath } = this.resolveProjectFilePath(projectId, relPath);
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(fullPath, content, 'utf-8');
    this.touchProject(projectId);
    return normalizedPath;
  }

  private touchProject(projectId?: string) {
    const clean = sanitizeSlug(projectId || 'default', 'default');
    const found = this.projects.find(p => p.id === clean);
    if (found) {
      found.updatedAt = new Date().toISOString();
      found.fileCount = this.listProjectFiles(clean).length;
      this.saveProjects();
    }
  }

  public listProjects(): ArchitectProjectInfo[] {
    const defaultFiles = this.listProjectFiles('default');
    const now = new Date().toISOString();
    const defaultEntry: ArchitectProjectInfo = {
      id: 'default',
      name: 'Primary Sandbox Workspace',
      slug: 'default',
      kind: 'workspace',
      description: 'Default shared workspace (data/workspace/).',
      target: 'auto',
      createdAt: now,
      updatedAt: now,
      fileCount: defaultFiles.length,
    };

    const hydrated = this.projects.map(p => ({
      ...p,
      fileCount: this.listProjectFiles(p.id).length,
    }));

    return [defaultEntry, ...hydrated];
  }

  public createProject(params: {
    name: string;
    kind?: 'app' | 'domain' | 'cloud';
    description?: string;
    target?: AppPlatformTarget;
    preferredSlug?: string;
  }): ArchitectProjectInfo {
    const name = String(params.name || '').trim() || 'Untitled Software Project';
    const baseSlug = sanitizeSlug(params.preferredSlug || name, `proj-${Date.now()}`);
    let slug = baseSlug;
    let counter = 2;
    while (slug === 'default' || slug === 'workspace' || this.projects.some(p => p.id === slug)) {
      slug = `${baseSlug}-${counter++}`;
    }

    const { rootDir } = this.resolveProjectRoot(slug);
    if (!fs.existsSync(rootDir)) {
      fs.mkdirSync(rootDir, { recursive: true });
    }

    const now = new Date().toISOString();
    const readmePath = path.join(rootDir, 'README.md');
    if (!fs.existsSync(readmePath)) {
      fs.writeFileSync(
        readmePath,
        `# ${name}\n\n${params.description || 'Created with Ra Universal Software, Domain & Cloud Forge.'}\n`,
        'utf-8'
      );
    }

    const info: ArchitectProjectInfo = {
      id: slug,
      name,
      slug,
      kind: params.kind || 'app',
      description: (params.description || '').trim() || 'Custom multi-file software workspace.',
      target: params.target || 'auto',
      createdAt: now,
      updatedAt: now,
      fileCount: this.listProjectFiles(slug).length,
    };

    this.projects.unshift(info);
    this.saveProjects();
    db.logAudit('workspace_action', 'ARCHITECT_PROJECT_CREATED', `Created project '${slug}' (${info.kind})`, true, 'owner');
    return info;
  }

  public deleteProject(projectId: string): boolean {
    const clean = sanitizeSlug(projectId, 'default');
    if (clean === 'default' || clean === 'workspace') {
      throw new Error('The primary default workspace cannot be deleted.');
    }
    const idx = this.projects.findIndex(p => p.id === clean);
    if (idx === -1) return false;

    const { rootDir } = this.resolveProjectRoot(clean);
    if (fs.existsSync(rootDir) && rootDir.startsWith(PROJECTS_ROOT + path.sep)) {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
    this.projects.splice(idx, 1);
    this.saveProjects();
    return true;
  }

  public exportProjectZip(projectId?: string): { buffer: Buffer; fileCount: number; fileName: string } {
    const { id } = this.resolveProjectRoot(projectId);
    const files = this.listProjectFiles(id);
    if (files.length === 0) {
      throw new Error(`No files found in project '${id}' to package.`);
    }

    const entries: Array<{ name: string; content: Buffer }> = [];
    let packageSlug = id === 'default' ? 'ra-custom-app' : id;

    for (const f of files) {
      const { fullPath } = this.resolveProjectFilePath(id, f.path);
      const buf = fs.readFileSync(fullPath);
      if (f.path === 'package.json') {
        try {
          const pkg = JSON.parse(buf.toString('utf-8'));
          if (typeof pkg?.name === 'string' && pkg.name.trim()) {
            packageSlug = sanitizeSlug(pkg.name, packageSlug);
          }
        } catch {
          // ignore
        }
      }
      entries.push({ name: `${packageSlug}/${f.path}`, content: buf });
    }

    return {
      buffer: buildZipBuffer(entries),
      fileCount: entries.length,
      fileName: `${packageSlug}.zip`,
    };
  }

  // ----------------------------------------------------
  // HOSTED DOMAINS & LIVE DNS / TLS ORCHESTRATOR
  // ----------------------------------------------------
  public listDomains(): HostedDomainRecord[] {
    return [...this.domains];
  }

  public findDomainBySlug(slug: string): HostedDomainRecord | undefined {
    const clean = sanitizeSlug(slug, '');
    return this.domains.find(d => d.slug === clean);
  }

  public findDomainByHostname(hostHeader: string): HostedDomainRecord | undefined {
    const host = String(hostHeader || '').trim().toLowerCase().split(':')[0];
    if (!host) return undefined;
    return this.domains.find(d => d.hostname && d.hostname.toLowerCase() === host);
  }

  public createDomain(params: {
    title: string;
    slug?: string;
    hostname?: string;
    targetType?: 'project' | 'ra_area';
    projectId?: string;
    areaId?: string;
    sslMode?: 'auto_proxy' | 'cloudflare' | 'caddy';
  }): HostedDomainRecord {
    const title = String(params.title || '').trim() || 'Custom Domain';
    const slug = sanitizeSlug(params.slug || params.hostname || title, `site-${Date.now()}`);
    const hostname = params.hostname ? validateHostname(params.hostname) : undefined;
    const targetType = params.targetType === 'ra_area' ? 'ra_area' : 'project';

    let projectId = (params.projectId || '').trim();
    if (!projectId) {
      const existingProj = this.projects.find(p => p.id === slug);
      if (existingProj) {
        projectId = existingProj.id;
      } else {
        const created = this.createProject({
          name: title,
          preferredSlug: slug,
          kind: 'domain',
          target: 'domain_site',
          description: hostname
            ? `Hosted domain project for ${hostname} (/d/${slug}/)`
            : `Hosted domain site at /d/${slug}/`,
        });
        projectId = created.id;
      }
    }

    // Seed a responsive static site entry if index.html is missing
    const projectFiles = this.listProjectFiles(projectId);
    if (!projectFiles.some(f => f.path.toLowerCase() === 'index.html')) {
      const area = params.areaId ? this.getAreaById(params.areaId) : undefined;
      this.seedDomainStarterFiles(projectId, title, hostname, slug, area);
    }

    const now = new Date().toISOString();
    const existing = this.domains.find(d => d.slug === slug);
    const record: HostedDomainRecord = existing
      ? {
          ...existing,
          title,
          hostname: hostname || existing.hostname,
          targetType,
          projectId,
          areaId: params.areaId || existing.areaId,
          sslMode: params.sslMode || existing.sslMode,
          updatedAt: now,
        }
      : {
          id: `dom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          slug,
          hostname,
          title,
          targetType,
          projectId,
          areaId: params.areaId,
          entryFile: 'index.html',
          sslMode: params.sslMode || 'auto_proxy',
          status: hostname ? 'dns_pending' : 'live',
          createdAt: now,
          updatedAt: now,
        };

    if (!existing) {
      this.domains.unshift(record);
    } else {
      const idx = this.domains.findIndex(d => d.slug === slug);
      this.domains[idx] = record;
    }

    this.saveDomains();
    db.logAudit(
      'workspace_action',
      'DOMAIN_CREATED',
      `Created hosted domain '${record.slug}'${record.hostname ? ` (${record.hostname})` : ''} -> project '${record.projectId}'`,
      true,
      'owner'
    );
    return record;
  }

  private seedDomainStarterFiles(
    projectId: string,
    title: string,
    hostname: string | undefined,
    slug: string,
    area?: RaAreaDefinition
  ) {
    const subtitle = area
      ? `Standalone domain edition inspired by ${area.label}: ${area.description}`
      : `Hosted live on Ra Domain Engine${hostname ? ` · Custom Domain Ready (${hostname})` : ''}. Ask Ra Self-Architect to redesign or build full features here.`;

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${this.escapeHtml(title)}</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main class="shell">
    <header class="topbar">
      <span class="brand">${this.escapeHtml(title)}</span>
      <span class="route">/d/${this.escapeHtml(slug)}/</span>
    </header>
    <section class="hero">
      <p class="kicker">${hostname ? this.escapeHtml(hostname) : 'Ra Live Domain Host'}</p>
      <h1>${this.escapeHtml(title)}</h1>
      <p class="lead">${this.escapeHtml(subtitle)}</p>
      <div class="actions">
        <button id="ping-btn" class="primary">Test Interactive State</button>
        <span id="status-msg" class="status">Ready</span>
      </div>
    </section>
  </main>
  <script src="./app.js"></script>
</body>
</html>
`;

    const css = `:root {
  color-scheme: dark;
  --bg: #08090d;
  --panel: #11131b;
  --border: #242838;
  --accent: #f59e0b;
  --text: #f4f4f5;
  --muted: #a1a1aa;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: radial-gradient(circle at top, #171522 0%, var(--bg) 55%);
  color: var(--text);
  display: flex;
  justify-content: center;
  padding: 2rem 1.25rem;
}
.shell { width: 100%; max-width: 920px; }
.topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--border);
}
.brand { font-weight: 700; letter-spacing: 0.03em; color: var(--accent); }
.route { font-family: monospace; font-size: 0.85rem; color: var(--muted); }
.hero {
  margin-top: 3rem;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 2.25rem;
}
.kicker { font-size: 0.85rem; color: var(--accent); margin: 0 0 0.5rem; font-weight: 600; }
h1 { margin: 0 0 1rem; font-size: clamp(1.75rem, 4vw, 2.75rem); line-height: 1.15; }
.lead { margin: 0 0 1.75rem; color: var(--muted); line-height: 1.65; max-width: 65ch; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 1rem; }
.primary {
  background: var(--accent);
  color: #09090b;
  border: 0;
  border-radius: 10px;
  padding: 0.7rem 1.35rem;
  font-weight: 600;
  cursor: pointer;
}
.status { font-size: 0.9rem; color: var(--muted); }
`;

    const js = `document.getElementById('ping-btn')?.addEventListener('click', () => {
  const msg = document.getElementById('status-msg');
  if (msg) {
    msg.textContent = 'Domain runtime active at ' + new Date().toLocaleTimeString();
  }
});
`;

    this.writeProjectFile(projectId, 'index.html', html);
    this.writeProjectFile(projectId, 'styles.css', css);
    this.writeProjectFile(projectId, 'app.js', js);
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  public deleteDomain(id: string): boolean {
    const idx = this.domains.findIndex(d => d.id === id);
    if (idx === -1) return false;
    this.domains.splice(idx, 1);
    this.saveDomains();
    return true;
  }

  public async verifyDomainDns(id: string): Promise<HostedDomainRecord> {
    const dom = this.domains.find(d => d.id === id);
    if (!dom) throw new Error('Domain record not found.');
    if (!dom.hostname) {
      dom.lastDnsCheck = {
        checkedAt: new Date().toISOString(),
        resolved: true,
        records: [`/d/${dom.slug}/`],
        message: 'Hosted path domain is active locally on Ra server.',
      };
      dom.status = 'live';
      this.saveDomains();
      return dom;
    }

    const hostname = validateHostname(dom.hostname);
    const records: string[] = [];

    const withTimeout = <T>(p: Promise<T>, ms: number) =>
      Promise.race<T>([
        p,
        new Promise<T>((_, rej) => setTimeout(() => rej(new Error('DNS lookup timed out')), ms)),
      ]);

    try {
      const cnames = await withTimeout(dns.resolveCname(hostname), 4500).catch(() => [] as string[]);
      for (const c of cnames) records.push(`CNAME -> ${c}`);
      const ipv4 = await withTimeout(dns.resolve4(hostname), 4500).catch(() => [] as string[]);
      for (const ip of ipv4) records.push(`A -> ${ip}`);
      const ipv6 = await withTimeout(dns.resolve6(hostname), 4500).catch(() => [] as string[]);
      for (const ip6 of ipv6) records.push(`AAAA -> ${ip6}`);
    } catch {
      // handled below
    }

    const resolved = records.length > 0;
    dom.status = resolved ? 'live' : 'dns_pending';
    dom.updatedAt = new Date().toISOString();
    dom.lastDnsCheck = {
      checkedAt: dom.updatedAt,
      resolved,
      records,
      message: resolved
        ? `Resolved ${records.length} live DNS record(s) for ${hostname}.`
        : `No live A/CNAME DNS records found yet for ${hostname}. Add the CNAME/A record at your registrar.`,
    };
    this.saveDomains();
    return dom;
  }

  public buildDomainInfraSnippets(domain: HostedDomainRecord, publicHost: string) {
    const cleanHost = domain.hostname || `${domain.slug}.yourdomain.com`;
    const targetHost = publicHost.replace(/^https?:\/\//, '').split(':')[0];
    return {
      hostedPath: `/d/${domain.slug}/`,
      dnsRecords: [
        { type: 'CNAME', name: cleanHost.split('.').length > 2 ? cleanHost.split('.')[0] : '@', value: targetHost, ttl: 'Auto' },
        { type: 'TXT', name: `_ra-verify.${cleanHost}`, value: `ra-domain=${domain.slug}`, ttl: '300' },
      ],
      caddyfile: `${cleanHost} {\n  encode zstd gzip\n  reverse_proxy 127.0.0.1:3000 {\n    header_up Host ${cleanHost}\n  }\n}\n`,
      nginxConfig: `server {\n  listen 80;\n  server_name ${cleanHost};\n  location / {\n    proxy_pass http://127.0.0.1:3000;\n    proxy_set_header Host ${cleanHost};\n    proxy_set_header X-Forwarded-Proto $scheme;\n  }\n}\n`,
    };
  }

  // ----------------------------------------------------
  // CLOUD INFRASTRUCTURE FORGE & PERSISTENT KV
  // ----------------------------------------------------
  public listClouds(): CloudStackRecord[] {
    return [...this.clouds];
  }

  public createCloudStack(params: {
    name: string;
    provider: CloudProviderTarget;
    region?: string;
    services?: string[];
    envKeys?: string[];
  }): CloudStackRecord {
    const name = String(params.name || '').trim() || 'Ra Cloud Stack';
    const slug = sanitizeSlug(`cloud-${name}`, `cloud-${Date.now()}`);
    const region = String(params.region || '').trim() || (
      params.provider === 'aws_ecs' ? 'us-east-1' : params.provider === 'cloudflare_edge' ? 'global' : 'us-west1'
    );
    const services = Array.isArray(params.services) && params.services.length > 0
      ? params.services.map(s => String(s).trim()).filter(Boolean)
      : ['api-gateway', 'app-runtime', 'postgres-db', 'object-storage'];
    const envKeys = Array.isArray(params.envKeys) && params.envKeys.length > 0
      ? params.envKeys.map(k => String(k).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_')).filter(Boolean)
      : ['PORT', 'DATABASE_URL', 'STORAGE_BUCKET', 'SESSION_SECRET'];

    const proj = this.createProject({
      name: `${name} (${params.provider})`,
      preferredSlug: slug,
      kind: 'cloud',
      target: 'cloud_infra',
      description: `Cloud Infrastructure Stack on ${params.provider} (${region})`,
    });

    this.scaffoldCloudInfraFiles(proj.id, {
      name,
      slug,
      provider: params.provider,
      region,
      services,
      envKeys,
    });

    const now = new Date().toISOString();
    const record: CloudStackRecord = {
      id: `cld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slug,
      name,
      provider: params.provider,
      region,
      projectId: proj.id,
      services,
      envKeys,
      kvStore: {
        CLOUD_PROVIDER: params.provider,
        REGION: region,
        STAGE: 'provision_ready',
      },
      createdAt: now,
      updatedAt: now,
    };

    this.clouds.unshift(record);
    this.saveClouds();
    db.logAudit(
      'workspace_action',
      'CLOUD_STACK_CREATED',
      `Created Cloud stack '${record.name}' (${record.provider}/${record.region}) in project '${proj.id}'`,
      true,
      'owner'
    );
    return record;
  }

  private scaffoldCloudInfraFiles(
    projectId: string,
    cfg: {
      name: string;
      slug: string;
      provider: CloudProviderTarget;
      region: string;
      services: string[];
      envKeys: string[];
    }
  ) {
    const envExample = cfg.envKeys.map(k => `${k}=`).join('\n') + '\n';

    const dockerfile = `FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build || true

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app ./
EXPOSE 8080
CMD ["npm", "start"]
`;

    const dockerCompose = `services:
  app:
    build: .
    ports:
      - "8080:8080"
    env_file:
      - .env
    depends_on:
      - postgres
      - redis
    restart: unless-stopped

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: appuser
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:-change_me_local}
      POSTGRES_DB: ${cfg.slug.replace(/-/g, '_')}
    volumes:
      - pgdata:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

volumes:
  pgdata:
`;

    let terraformMain = '';
    if (cfg.provider === 'aws_ecs') {
      terraformMain = `terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.region
}

resource "aws_ecs_cluster" "main" {
  name = "${cfg.slug}-cluster"
}

resource "aws_s3_bucket" "storage" {
  bucket_prefix = "${cfg.slug}-assets-"
}
`;
    } else if (cfg.provider === 'cloudflare_edge') {
      terraformMain = `terraform {
  required_version = ">= 1.6.0"
  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.0"
    }
  }
}

variable "cloudflare_account_id" { type = string }

resource "cloudflare_r2_bucket" "storage" {
  account_id = var.cloudflare_account_id
  name       = "${cfg.slug}-storage"
}

resource "cloudflare_d1_database" "db" {
  account_id = var.cloudflare_account_id
  name       = "${cfg.slug}-db"
}
`;
    } else {
      terraformMain = `terraform {
  required_version = ">= 1.6.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

resource "google_cloud_run_v2_service" "app" {
  name     = "${cfg.slug}-service"
  location = var.region

  template {
    containers {
      image = var.container_image
      ports {
        container_port = 8080
      }
    }
  }
}

resource "google_storage_bucket" "assets" {
  name                        = "\${var.project_id}-${cfg.slug}-assets"
  location                    = var.region
  uniform_bucket_level_access = true
}
`;
    }

    const terraformVars = `variable "project_id" {
  type    = string
  default = "your-cloud-project-id"
}

variable "region" {
  type    = string
  default = "${cfg.region}"
}

variable "container_image" {
  type    = string
  default = "ghcr.io/your-org/${cfg.slug}:latest"
}
`;

    const k8sYaml = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${cfg.slug}
spec:
  replicas: 2
  selector:
    matchLabels:
      app: ${cfg.slug}
  template:
    metadata:
      labels:
        app: ${cfg.slug}
    spec:
      containers:
        - name: app
          image: ghcr.io/your-org/${cfg.slug}:latest
          ports:
            - containerPort: 8080
          resources:
            requests:
              cpu: "250m"
              memory: "256Mi"
            limits:
              cpu: "1000m"
              memory: "1Gi"
---
apiVersion: v1
kind: Service
metadata:
  name: ${cfg.slug}-svc
spec:
  selector:
    app: ${cfg.slug}
  ports:
    - port: 80
      targetPort: 8080
  type: LoadBalancer
`;

    const deploySh = `#!/usr/bin/env bash
set -euo pipefail

echo "Deploying ${cfg.name} (${cfg.provider} in ${cfg.region})..."
cd "$(dirname "$0")"

if command -v terraform >/dev/null 2>&1; then
  cd terraform && terraform init && terraform plan -out=tfplan
else
  echo "Terraform not installed locally; run docker compose up --build instead:"
  docker compose up --build -d
fi
`;

    const readme = `# ${cfg.name}

- **Provider**: \`${cfg.provider}\`
- **Region**: \`${cfg.region}\`
- **Services**: ${cfg.services.join(', ')}

## Quick Deploy
1. Copy \`.env.example\` to \`.env\` and populate secrets.
2. Local / VPS Docker Cloud: \`docker compose up --build -d\`
3. Cloud Terraform: \`cd terraform && terraform init && terraform apply\`
4. Kubernetes: \`kubectl apply -f k8s/deployment.yaml\`
`;

    this.writeProjectFile(projectId, '.env.example', envExample);
    this.writeProjectFile(projectId, 'Dockerfile', dockerfile);
    this.writeProjectFile(projectId, 'docker-compose.yml', dockerCompose);
    this.writeProjectFile(projectId, 'terraform/main.tf', terraformMain);
    this.writeProjectFile(projectId, 'terraform/variables.tf', terraformVars);
    this.writeProjectFile(projectId, 'k8s/deployment.yaml', k8sYaml);
    this.writeProjectFile(projectId, 'deploy.sh', deploySh);
    this.writeProjectFile(projectId, 'README.md', readme);
  }

  public deleteCloudStack(id: string): boolean {
    const idx = this.clouds.findIndex(c => c.id === id);
    if (idx === -1) return false;
    this.clouds.splice(idx, 1);
    this.saveClouds();
    return true;
  }

  public updateCloudKv(id: string, key: string, value: string | null): CloudStackRecord {
    const cloud = this.clouds.find(c => c.id === id);
    if (!cloud) throw new Error('Cloud stack not found.');
    const cleanKey = String(key || '').trim();
    if (!cleanKey) throw new Error('KV key is required.');
    if (value === null) {
      delete cloud.kvStore[cleanKey];
    } else {
      cloud.kvStore[cleanKey] = String(value);
    }
    cloud.updatedAt = new Date().toISOString();
    this.saveClouds();
    return cloud;
  }

  // ----------------------------------------------------
  // SAFE STATIC SERVING FOR HOSTED DOMAINS & PREVIEWS
  // ----------------------------------------------------
  public resolveStaticAssetForServing(
    projectId: string,
    subpath: string,
    entryFile: string = 'index.html'
  ): { fullPath: string; mimeType: string } | null {
    const { rootDir } = this.resolveProjectRoot(projectId);
    if (!fs.existsSync(rootDir)) return null;

    let decoded = '';
    try {
      decoded = decodeURIComponent(String(subpath || ''));
    } catch {
      return null;
    }
    let cleanSub = decoded
      .split('?')[0]
      .replace(/\\/g, '/')
      .replace(/^\/+/, '');

    if (!cleanSub || cleanSub.endsWith('/')) {
      cleanSub = cleanSub + entryFile;
    }

    const segments = cleanSub.split('/').filter(Boolean);
    if (segments.some(s => s === '..' || s === '.' || s.startsWith('.'))) {
      return null;
    }

    const baseName = segments[segments.length - 1]?.toLowerCase() || '';
    const ext = path.extname(baseName).toLowerCase();
    if (BLOCKED_STATIC_NAMES.has(baseName) || BLOCKED_STATIC_EXTS.has(ext)) {
      return null;
    }

    let candidate = path.resolve(rootDir, cleanSub);
    if (!candidate.startsWith(rootDir + path.sep)) {
      return null;
    }

    if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
      // Check fallback sub-paths like public/ or dist/ or SPA index.html
      const fallbacks = [
        path.resolve(rootDir, 'public', cleanSub),
        path.resolve(rootDir, 'renderer', cleanSub),
        path.resolve(rootDir, entryFile),
        path.resolve(rootDir, 'public', entryFile),
        path.resolve(rootDir, 'renderer', entryFile),
      ];
      const matched = fallbacks.find(
        p => p.startsWith(rootDir + path.sep) && fs.existsSync(p) && fs.statSync(p).isFile()
      );
      if (!matched) return null;
      candidate = matched;
    }

    const finalExt = path.extname(candidate).toLowerCase();
    const mimeType = MIME_MAP[finalExt];
    if (!mimeType) {
      return null;
    }
    return { fullPath: candidate, mimeType };
  }
}

export const cloudDomainForge = new CloudDomainForgeManager();

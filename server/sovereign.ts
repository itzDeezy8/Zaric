import fs from 'fs';
import path from 'path';
import { buildZipBuffer } from './iosKit.ts';
import { db } from './db.ts';

const PROJECT_ROOT = path.resolve(process.cwd());

const STANDALONE_ROOT_FILES = [
  'package.json',
  'package-lock.json',
  'bun.lock',
  'tsconfig.json',
  'vite.config.ts',
  'index.html',
  'server.ts',
  'Dockerfile',
  '.dockerignore',
  '.gitignore',
  'firebase-applet-config.json',
  'firebase-blueprint.json',
  'firestore.rules',
];

const STANDALONE_CODE_DIRS = ['src', 'server', 'public', 'scripts', 'unity_package'];

const BLOCKED_EXPORT_NAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  '.env.development',
  'metadata.json',
  'ios_signing_ca.json',
  'ra_live_server.log',
]);

const BLOCKED_EXPORT_EXTS = new Set(['.pem', '.key', '.p12', '.pfx', '.crt', '.log']);

function isSafeToExport(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, '/');
  const segments = norm.split('/').filter(Boolean);
  if (segments.some(s => s === 'node_modules' || s === '.git' || s === 'dist' || s === 'backups')) {
    return false;
  }
  const baseName = (segments[segments.length - 1] || '').toLowerCase();
  if (BLOCKED_EXPORT_NAMES.has(baseName)) {
    return false;
  }
  const ext = path.extname(baseName).toLowerCase();
  if (BLOCKED_EXPORT_EXTS.has(ext)) {
    return false;
  }
  return true;
}

function collectDirectoryEntries(
  dirPath: string,
  zipPrefix: string,
  entries: Array<{ name: string; content: Buffer }>
) {
  if (!fs.existsSync(dirPath)) return;
  const items = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const item of items) {
    const full = path.resolve(dirPath, item.name);
    if (!full.startsWith(PROJECT_ROOT + path.sep)) continue;
    const rel = path.relative(PROJECT_ROOT, full).replace(/\\/g, '/');
    if (!isSafeToExport(rel)) continue;

    if (item.isDirectory()) {
      collectDirectoryEntries(full, zipPrefix, entries);
    } else if (item.isFile()) {
      entries.push({
        name: `${zipPrefix}/${rel}`,
        content: fs.readFileSync(full),
      });
    }
  }
}

export function exportStandaloneSovereignBundle(options?: {
  includeData?: boolean;
}): {
  buffer: Buffer;
  fileName: string;
  fileCount: number;
} {
  const includeData = Boolean(options?.includeData);
  const zipPrefix = 'ra-sovereign';
  const entries: Array<{ name: string; content: Buffer }> = [];

  for (const fileName of STANDALONE_ROOT_FILES) {
    const full = path.resolve(PROJECT_ROOT, fileName);
    if (!full.startsWith(PROJECT_ROOT + path.sep)) continue;
    if (!isSafeToExport(fileName)) continue;
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      entries.push({
        name: `${zipPrefix}/${fileName}`,
        content: fs.readFileSync(full),
      });
    }
  }

  for (const dirName of STANDALONE_CODE_DIRS) {
    const fullDir = path.resolve(PROJECT_ROOT, dirName);
    collectDirectoryEntries(fullDir, zipPrefix, entries);
  }

  if (includeData) {
    const dataDir = path.resolve(PROJECT_ROOT, 'data');
    if (fs.existsSync(dataDir)) {
      const dbPath = path.resolve(dataDir, 'ra_database.json');
      if (fs.existsSync(dbPath) && fs.statSync(dbPath).isFile()) {
        try {
          const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
          if (parsed && typeof parsed === 'object') {
            parsed.settings = parsed.settings || {};
            parsed.settings.sovereign = {
              ...(parsed.settings.sovereign || {}),
              detachedMode: true,
              detachedAt: new Date().toISOString(),
            };
          }
          entries.push({
            name: `${zipPrefix}/data/ra_database.json`,
            content: Buffer.from(JSON.stringify(parsed, null, 2), 'utf-8'),
          });
        } catch {
          // skip corrupt JSON
        }
      }

      const dataJsonFiles = [
        'domains_registry.json',
        'clouds_registry.json',
        'projects_registry.json',
        'credits_ledger.json',
      ];
      for (const f of dataJsonFiles) {
        const full = path.resolve(dataDir, f);
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          entries.push({
            name: `${zipPrefix}/data/${f}`,
            content: fs.readFileSync(full),
          });
        }
      }

      collectDirectoryEntries(path.resolve(dataDir, 'workspace'), zipPrefix, entries);
      collectDirectoryEntries(path.resolve(dataDir, 'projects'), zipPrefix, entries);
    }
  }

  // Standalone .env.example (clean placeholders, zero secrets)
  const envExample = `# Standalone Sovereign Ra Configuration
# Set these values in your Google Cloud Run service or server .env file:

PORT=3000
NODE_ENV=production
APP_URL=https://your-custom-domain-or-cloud-run-url

# AI Providers (use Gemini, OpenAI, Anthropic, or Local Ollama)
GEMINI_API_KEY=
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
RA_LOCAL_MODEL_URL=

# Owner Security & Sovereign Lock
RA_OWNER_EMAIL=
RA_ADMIN_SECRET_KEY=
RA_SOVEREIGN_LOCK_CODE=
RA_SESSION_SECRET=

# Optional Maps & Payments
VITE_GOOGLE_MAPS_API_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
`;

  const cloudbuildYaml = `steps:
  - name: 'gcr.io/cloud-builders/docker'
    args: ['build', '-t', 'gcr.io/$PROJECT_ID/ra-sovereign:$COMMIT_SHA', '.']
  - name: 'gcr.io/cloud-builders/docker'
    args: ['push', 'gcr.io/$PROJECT_ID/ra-sovereign:$COMMIT_SHA']
  - name: 'gcr.io/google.com/cloudsdktool/cloud-sdk'
    entrypoint: gcloud
    args:
      - 'run'
      - 'deploy'
      - 'ra-sovereign'
      - '--image'
      - 'gcr.io/$PROJECT_ID/ra-sovereign:$COMMIT_SHA'
      - '--region'
      - 'us-west1'
      - '--platform'
      - 'managed'
      - '--allow-unauthenticated'
images:
  - 'gcr.io/$PROJECT_ID/ra-sovereign:$COMMIT_SHA'
`;

  const deployGcpSh = `#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="\${1:-}"
REGION="\${2:-us-west1}"
SERVICE_NAME="\${3:-ra-sovereign}"

if [ -z "$PROJECT_ID" ]; then
  echo "Usage: ./deploy-google-cloud.sh <YOUR_GCP_PROJECT_ID> [REGION] [SERVICE_NAME]"
  exit 1
fi

echo "Deploying standalone Ra directly to your Google Cloud Run project ($PROJECT_ID)..."
gcloud config set project "$PROJECT_ID"
gcloud run deploy "$SERVICE_NAME" \\
  --source . \\
  --region "$REGION" \\
  --platform managed \\
  --allow-unauthenticated \\
  --port 3000

echo "Done! Next: add your Cloud Run URL / custom domain in Firebase Console -> Authentication -> Settings -> Authorized Domains."
`;

  const guideMd = `# Ra Sovereign Standalone Deployment Guide

This bundle contains your complete, independent **Ra** application with **zero dependency on AI Studio**.

## What Was Preserved
- **Full Internet Access Online**: Live DuckDuckGo web search, URL research, market scanner, maps, Gemini, Firebase, and all online tools continue working seamlessly while Sovereign Lock is active.
- **Zero Cloud Experience Required (Optional Export)**: If you simply activate **Sovereign Lock** inside your live deployed Ra URL, everything keeps working as-is without needing to set up any cloud infrastructure yourself. This ZIP is only needed if you later want to self-host on your own Google Cloud Run.
- **Full Ra App & UI**: Chat, Vision, Voice, Identity Core, Memory Vault, Council, Markets, 3D Studio, Production Studio, Domains, Clouds, Software Forge, Credit System, and iPhone/Siri Studio.
- **Firebase Auth & Firestore**: \`firebase-applet-config.json\`, \`firebase-blueprint.json\`, and \`firestore.rules\` are preserved cleanly.
- **Google Cloud Ready**: Includes \`Dockerfile\`, \`cloudbuild.yaml\`, and \`deploy-google-cloud.sh\`.
- **Owner Sovereign Lock**: External MCP/Conduit links and live self-editing can be locked behind your personal **Sovereign Lock Code** so only you can modify or unlock Ra.

## Deploy to Your Own Google Cloud Run (1 Command)
1. Install the Google Cloud CLI (\`gcloud\`) and sign in with your Google account.
2. Run:
   \`\`\`bash
   chmod +x deploy-google-cloud.sh
   ./deploy-google-cloud.sh YOUR_GOOGLE_CLOUD_PROJECT_ID us-west1 ra-sovereign
   \`\`\`
3. In Google Cloud Run -> **Edit & Deploy New Revision** -> **Variables & Secrets**, add:
   - \`GEMINI_API_KEY\` (or \`OPENAI_API_KEY\` / \`ANTHROPIC_API_KEY\`)
   - \`RA_OWNER_EMAIL\` (e.g. your email)
   - \`RA_ADMIN_SECRET_KEY\`
   - \`RA_SOVEREIGN_LOCK_CODE\` (your code to lock/unlock edits and sever external AI links)
4. In **Firebase Console** -> **Authentication** -> **Settings** -> **Authorized domains**, add your new Cloud Run URL and any custom domain you connect.
5. Once live on your own Google Cloud Run or server, you can safely delete or archive the AI Studio workspace—your standalone Ra keeps running independently!
`;

  entries.push({ name: `${zipPrefix}/.env.example`, content: Buffer.from(envExample, 'utf-8') });
  entries.push({ name: `${zipPrefix}/cloudbuild.yaml`, content: Buffer.from(cloudbuildYaml, 'utf-8') });
  entries.push({ name: `${zipPrefix}/deploy-google-cloud.sh`, content: Buffer.from(deployGcpSh, 'utf-8') });
  entries.push({ name: `${zipPrefix}/SOVEREIGN_DETACH_GUIDE.md`, content: Buffer.from(guideMd, 'utf-8') });

  db.markSovereignDetachedExport();

  return {
    buffer: buildZipBuffer(entries),
    fileName: 'ra-sovereign-standalone.zip',
    fileCount: entries.length,
  };
}

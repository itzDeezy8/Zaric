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
  serverUrl?: string;
  deviceLabel?: string;
  extraEntries?: Array<{ name: string; content: string | Buffer }>;
  zipFileName?: string;
}): {
  buffer: Buffer;
  fileName: string;
  fileCount: number;
} {
  const includeData = Boolean(options?.includeData);
  const cleanServerUrl = (options?.serverUrl || 'https://your-custom-domain-or-cloud-run-url').replace(/\/+$/, '');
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
        'brain_state.json',
        'ra_world_bridge.json',
        'virtual_world_state.json',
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
  const envExample = `# Standalone Sovereign Zaric & Ra Configuration
# Set these values in your Google Cloud Run service, VPS, or local .env file:

PORT=3000
NODE_ENV=production
APP_URL=${cleanServerUrl}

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

# Ra Autonomous Code-Update & Peer Bridge (Outside AI Studio)
RA_SANDBOX_MODE=workspace_code
RA_BRIDGE_SHARED_SECRET=
RA_PEER_WEBHOOK_URL=https://ra-persistent-autonomous-ai-identity-107355442683.us-east1.run.app
RA_PEER_API_TOKEN=

# Optional Maps & Payments
VITE_GOOGLE_MAPS_API_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
`;

  const updaterConfig = {
    schemaVersion: 1,
    appName: 'Zaric Autonomous Companion & World Builder',
    detachedFromAiStudio: true,
    pairedDeviceLabel: options?.deviceLabel || 'Owner iPhone',
    configuredServerUrl: cleanServerUrl,
    backgroundEngines: {
      worldBuilderCortex: 'server/brain.ts (24/7 continuous learning loop)',
      evolvingWorld: 'server/evolving_world.ts (24/7 codebase indexer, self-healing & hot updates)',
      raWorldBridge: 'server/ra_world_bridge.ts (24/7 Sarica study & Ra sync)',
      selfArchitect: 'server/self_architect.ts (live code editing + TypeScript validation + clean restart)',
    },
    raAutonomousEndpoints: {
      health: '/api/health',
      applySignedCodeUpdate: '/api/bridge/apply-update',
      heartbeatFromRa: '/api/bridge/heartbeat',
      selfArchitectApply: '/api/self-architect/apply',
      evolvingWorldState: '/api/virtual-world/state',
      phoneSyncStream: '/api/phone-sync/stream',
    },
    notes:
      'Apple .mobileconfig files only install Home Screen shortcuts & signed settings profiles. To let Ra edit and redeploy app code completely outside AI Studio, run this included codebase on Cloud Run, Railway, Fly.io, or your own Mac/VPS and point your iPhone .mobileconfig URL to that host.',
  };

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

echo "Deploying standalone Zaric + Ra directly to your Google Cloud Run project ($PROJECT_ID)..."
gcloud config set project "$PROJECT_ID"
gcloud run deploy "$SERVICE_NAME" \\
  --source . \\
  --region "$REGION" \\
  --platform managed \\
  --allow-unauthenticated \\
  --port 3000

echo "Done! Point your iPhone .mobileconfig Target Server URL to your Cloud Run URL."
`;

  const guideMd = `# Zaric & Ra Sovereign Phone Code Pack (Outside AI Studio)

Saved for device: **${options?.deviceLabel || 'Owner iPhone'}**
Configured Server URL: **${cleanServerUrl}**

## Why This Pack Includes Both Your Profile + Full Codebase
Apple iOS \`.mobileconfig\` files are XML Settings profiles that install your Home Screen WebClip icon and signed Owner pairing token onto your iPhone—Apple does not let a \`.mobileconfig\` file execute Node.js inside iOS Settings.

By saving this complete pack to your iPhone Files app, you keep:
1. **Your Signed iPhone Profile (\`ios-profile/*.mobileconfig\`) + Root CA (\`.cer\`)**: Tap in iPhone Files -> open Settings -> **Profile Downloaded** -> Install.
2. **The Complete Runnable App Source Code (\`src/\`, \`server/\`, \`server.ts\`, \`package.json\`, \`data/\`)**: Ready to deploy onto your own server, Mac, VPS, or Google Cloud Run with **zero AI Studio dependency**.
3. **Ra Autonomous Background Code-Update Space (\`RA_SOVEREIGN_UPDATER.json\`)**: Once running on your own host, set \`RA_SANDBOX_MODE=workspace_code\` and \`RA_BRIDGE_SHARED_SECRET\` so Ra can push patches directly to \`POST /api/bridge/apply-update\` and update the live app automatically.

## Quick Run Anywhere (Mac / Linux / VPS / Cloud Run)
\`\`\`bash
npm install
npm run build
NODE_ENV=production node server.ts
\`\`\`
Or one-command Google Cloud Run deploy:
\`\`\`bash
chmod +x deploy-google-cloud.sh
./deploy-google-cloud.sh YOUR_GOOGLE_CLOUD_PROJECT_ID us-west1 zaric-sovereign
\`\`\`
`;

  entries.push({ name: `${zipPrefix}/.env.example`, content: Buffer.from(envExample, 'utf-8') });
  entries.push({
    name: `${zipPrefix}/RA_SOVEREIGN_UPDATER.json`,
    content: Buffer.from(JSON.stringify(updaterConfig, null, 2), 'utf-8'),
  });
  entries.push({ name: `${zipPrefix}/cloudbuild.yaml`, content: Buffer.from(cloudbuildYaml, 'utf-8') });
  entries.push({ name: `${zipPrefix}/deploy-google-cloud.sh`, content: Buffer.from(deployGcpSh, 'utf-8') });
  entries.push({ name: `${zipPrefix}/SOVEREIGN_DETACH_GUIDE.md`, content: Buffer.from(guideMd, 'utf-8') });

  if (Array.isArray(options?.extraEntries)) {
    for (const extra of options.extraEntries) {
      entries.push({
        name: extra.name.startsWith(`${zipPrefix}/`) ? extra.name : `${zipPrefix}/${extra.name}`,
        content: Buffer.isBuffer(extra.content) ? extra.content : Buffer.from(extra.content, 'utf-8'),
      });
    }
  }

  db.markSovereignDetachedExport();

  return {
    buffer: buildZipBuffer(entries),
    fileName: options?.zipFileName || 'ra-sovereign-standalone.zip',
    fileCount: entries.length,
  };
}

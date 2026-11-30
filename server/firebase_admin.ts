import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function loadFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (parsed?.projectId && parsed.projectId !== 'remixed-project-id') {
        return String(parsed.projectId);
      }
    }
  } catch {
    // ignore read failures
  }
  return '';
}

const projectId = loadFirebaseProjectId();

export async function verifyFirebaseIdToken(idToken: string) {
  if (!projectId) {
    throw new Error('Firebase project configuration is missing or not provisioned.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  const auth = getAuth(app);
  return auth.verifyIdToken(idToken);
}

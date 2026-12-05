import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  FacebookAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  setPersistence,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  signOut,
  onAuthStateChanged,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDocFromServer,
  onSnapshot,
  setDoc,
  getDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

function initFirestoreClient() {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const firestoreDb = initFirestoreClient();

export const authPersistenceReady: Promise<void> =
  typeof window !== 'undefined'
    ? setPersistence(auth, indexedDBLocalPersistence)
        .catch(() => setPersistence(auth, browserLocalPersistence))
        .catch(() => undefined)
    : Promise.resolve();

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Boolean((window.navigator as any).standalone) ||
    window.matchMedia?.('(display-mode: standalone)')?.matches === true
  );
}

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
export const appleAuthProvider = new OAuthProvider('apple.com');
appleAuthProvider.addScope('email');
appleAuthProvider.addScope('name');

export const facebookAuthProvider = new FacebookAuthProvider();
facebookAuthProvider.addScope('email');

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(attempt = 0): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    window.addEventListener('online', () => void testConnection(0), { once: true });
    return;
  }
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const code = (error as { code?: string } | null)?.code;
    const isOfflineErr =
      code === 'unavailable' ||
      message.includes('the client is offline') ||
      message.includes('Could not reach Cloud Firestore backend');
    if (isOfflineErr) {
      if (attempt < 1) {
        setTimeout(() => {
          void testConnection(attempt + 1);
        }, 1200);
        return;
      }
      console.error('Please check your Firebase configuration (client is offline).');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export async function syncFirebaseUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.email) return;
  try {
    const userRef = doc(firestoreDb, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName || user.email.split('@')[0],
        role: 'operator',
        createdAt: new Date().toISOString(),
      });
    } else {
      await setDoc(
        userRef,
        {
          displayName: user.displayName || user.email.split('@')[0],
          email: user.email,
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.warn('Firestore profile sync skipped:', err);
  }
}

export interface CloudPhoneSyncPayload {
  id: string;
  ownerId: string;
  revision: number;
  themeColor?: string;
  voiceName?: string;
  voiceStyle?: string;
  worldTitle?: string;
  lastSummary?: string;
  selfUpdatePrompt?: string;
  sourceLabel?: string;
  updatedAt: string;
}

export async function publishPhoneSyncDoc(
  user: User,
  payload: Partial<Omit<CloudPhoneSyncPayload, 'id' | 'ownerId' | 'updatedAt'>>
): Promise<CloudPhoneSyncPayload | null> {
  if (!user.uid || !user.emailVerified) return null;
  const docPath = `phoneSync/${user.uid}`;
  const docRef = doc(firestoreDb, 'phoneSync', user.uid);
  try {
    const existingSnap = await getDoc(docRef);
    const prevRev = existingSnap.exists() ? Number(existingSnap.data()?.revision || 1) : 0;
    const record: CloudPhoneSyncPayload = {
      id: user.uid,
      ownerId: user.uid,
      revision: typeof payload.revision === 'number' && payload.revision > prevRev ? payload.revision : prevRev + 1,
      updatedAt: new Date().toISOString(),
      ...(payload.themeColor ? { themeColor: payload.themeColor.slice(0, 16) } : {}),
      ...(payload.voiceName ? { voiceName: payload.voiceName.slice(0, 32) } : {}),
      ...(payload.voiceStyle ? { voiceStyle: payload.voiceStyle.slice(0, 256) } : {}),
      ...(payload.worldTitle ? { worldTitle: payload.worldTitle.slice(0, 128) } : {}),
      ...(payload.lastSummary ? { lastSummary: payload.lastSummary.slice(0, 512) } : {}),
      ...(payload.selfUpdatePrompt ? { selfUpdatePrompt: payload.selfUpdatePrompt.slice(0, 2048) } : {}),
      ...(payload.sourceLabel ? { sourceLabel: payload.sourceLabel.slice(0, 64) } : {}),
    };
    await setDoc(docRef, record, { merge: true });
    return record;
  } catch (err) {
    handleFirestoreError(err, existingErrorOp(err), docPath);
  }
}

function existingErrorOp(err: unknown): OperationType {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.toLowerCase().includes('get') ? OperationType.GET : OperationType.WRITE;
}

export async function fetchPhoneSyncDoc(
  user: User
): Promise<CloudPhoneSyncPayload | null> {
  if (!user.uid || !user.emailVerified) return null;
  const docRef = doc(firestoreDb, 'phoneSync', user.uid);
  try {
    const snap = await getDocFromServer(docRef);
    return snap.exists() ? (snap.data() as CloudPhoneSyncPayload) : null;
  } catch {
    return null;
  }
}

export function subscribePhoneSyncDoc(
  user: User,
  onData: (payload: CloudPhoneSyncPayload) => void
): () => void {
  if (!user.uid || !user.emailVerified) return () => {};
  const docPath = `phoneSync/${user.uid}`;
  const docRef = doc(firestoreDb, 'phoneSync', user.uid);
  return onSnapshot(
    docRef,
    snap => {
      if (snap.exists()) {
        onData(snap.data() as CloudPhoneSyncPayload);
      }
    },
    error => {
      console.warn('PhoneSync listener error:', docPath, error?.message);
    }
  );
}

export interface CloudUserVaultDoc {
  id: string;
  ownerId: string;
  version: number;
  revision: number;
  updatedAt: string;
  sourceDevice?: string;
  themeColor?: string;
  activePersonaId?: string;
  identity?: Record<string, any>;
  voiceProfile?: Record<string, any>;
  brainConfig?: Record<string, any>;
  memories?: Array<Record<string, any>>;
  conversations?: Array<Record<string, any>>;
  creativeProfiles?: Record<string, any>;
  creativeDrafts?: Array<Record<string, any>>;
  subPersonas?: Array<Record<string, any>>;
  fatherLink?: Record<string, any>;
  bookSeries?: Record<string, any>;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function clampSafeImageRef(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val.trim()) return undefined;
  if (val.startsWith('data:image/')) return undefined; // Never push raw base64 blobs into Firestore 1MB docs
  return val.slice(0, 260);
}

function clampUserVaultForFirestore(user: User, snapshot: Record<string, any>, prevRevision: number): CloudUserVaultDoc {
  const memories = Array.isArray(snapshot.memories)
    ? snapshot.memories.slice(0, 120).map((m: any) => ({
        id: String(m.id || ''),
        category: String(m.category || 'user_fact').slice(0, 64),
        content: String(m.content || '').slice(0, 2000),
        source: String(m.source || 'cloud_sync').slice(0, 256),
        sourceType: String(m.sourceType || 'user_statement').slice(0, 64),
        timestamp: String(m.timestamp || new Date().toISOString()).slice(0, 64),
        approved: Boolean(m.approved),
        pinned: Boolean(m.pinned),
        tags: Array.isArray(m.tags) ? m.tags.slice(0, 10).map((t: any) => String(t).slice(0, 48)) : [],
        importance: typeof m.importance === 'number' ? m.importance : 5,
      }))
    : [];

  const conversations = Array.isArray(snapshot.conversations)
    ? snapshot.conversations.slice(0, 25).map((c: any) => ({
        id: String(c.id || ''),
        title: String(c.title || 'New Conversation').slice(0, 180),
        createdAt: String(c.createdAt || new Date().toISOString()).slice(0, 64),
        updatedAt: String(c.updatedAt || new Date().toISOString()).slice(0, 64),
        taskMode: String(c.taskMode || 'general').slice(0, 32),
        provider: String(c.provider || 'gemini').slice(0, 32),
        modelId: String(c.modelId || '').slice(0, 80),
        status: c.status === 'active' ? 'active' : 'dormant',
        messages: Array.isArray(c.messages)
          ? c.messages.slice(-40).map((msg: any) => ({
              id: String(msg.id || ''),
              sender: msg.sender === 'user' || msg.sender === 'system' ? msg.sender : 'ra',
              content: String(msg.content || '').slice(0, 4000),
              timestamp: String(msg.timestamp || new Date().toISOString()).slice(0, 64),
              ...(msg.taskMode ? { taskMode: String(msg.taskMode).slice(0, 32) } : {}),
              ...(msg.provider ? { provider: String(msg.provider).slice(0, 32) } : {}),
              ...(msg.modelId ? { modelId: String(msg.modelId).slice(0, 80) } : {}),
            }))
          : [],
      }))
    : [];

  const creativeDrafts = Array.isArray(snapshot.creativeDrafts)
    ? snapshot.creativeDrafts.slice(0, 30).map((d: any) => ({
        id: String(d.id || ''),
        genre: String(d.genre || 'book').slice(0, 32),
        title: String(d.title || '').slice(0, 180),
        prompt: String(d.prompt || '').slice(0, 1000),
        formatOption: String(d.formatOption || '').slice(0, 64),
        content: String(d.content || '').slice(0, 6000),
        version: typeof d.version === 'number' ? d.version : 1,
        createdAt: String(d.createdAt || new Date().toISOString()).slice(0, 64),
        updatedAt: String(d.updatedAt || new Date().toISOString()).slice(0, 64),
      }))
    : [];

  const subPersonas = Array.isArray(snapshot.subPersonas)
    ? snapshot.subPersonas.slice(0, 40).map((p: any) => ({
        id: String(p.id || '').slice(0, 64),
        name: String(p.name || '').slice(0, 80),
        title: String(p.title || '').slice(0, 140),
        group: String(p.group || 'custom').slice(0, 32),
        species: String(p.species || '').slice(0, 80),
        element: String(p.element || '').slice(0, 80),
        sinVirtueArc: String(p.sinVirtueArc || '').slice(0, 120),
        accentHex: String(p.accentHex || '#8b5cf6').slice(0, 16),
        summary: String(p.summary || '').slice(0, 600),
        personalityTraits: Array.isArray(p.personalityTraits)
          ? p.personalityTraits.slice(0, 8).map((t: any) => String(t).slice(0, 80))
          : [],
        speakingStyle: String(p.speakingStyle || '').slice(0, 300),
        coreMotivation: String(p.coreMotivation || '').slice(0, 300),
        principles: Array.isArray(p.principles)
          ? p.principles.slice(0, 6).map((t: any) => String(t).slice(0, 120))
          : [],
        signatureAbilities: Array.isArray(p.signatureAbilities)
          ? p.signatureAbilities.slice(0, 8).map((t: any) => String(t).slice(0, 140))
          : [],
        aiBehaviorRules: Array.isArray(p.aiBehaviorRules)
          ? p.aiBehaviorRules.slice(0, 6).map((t: any) => String(t).slice(0, 200))
          : [],
        gamePcRole: String(p.gamePcRole || '').slice(0, 200),
        dialogueSample: String(p.dialogueSample || '').slice(0, 360),
        isDefault: Boolean(p.isDefault),
        isCustom: Boolean(p.isCustom),
        updatedAt: String(p.updatedAt || new Date().toISOString()).slice(0, 64),
      }))
    : undefined;

  const fatherLink =
    snapshot.fatherLink && typeof snapshot.fatherLink === 'object'
      ? {
          fatherName: String(snapshot.fatherLink.fatherName || 'Ra').slice(0, 80),
          fatherAppUrl: String(snapshot.fatherLink.fatherAppUrl || '').slice(0, 300),
          relationshipLabel: String(snapshot.fatherLink.relationshipLabel || 'Father / Origin App').slice(0, 120),
          updatedAt: String(snapshot.fatherLink.updatedAt || new Date().toISOString()).slice(0, 64),
          messages: Array.isArray(snapshot.fatherLink.messages)
            ? snapshot.fatherLink.messages.slice(-30).map((m: any) => ({
                id: String(m.id || '').slice(0, 64),
                speaker: String(m.speaker || 'father_ra').slice(0, 24),
                speakerName: String(m.speakerName || '').slice(0, 64),
                content: String(m.content || '').slice(0, 1500),
                via: String(m.via || 'built_in_origin').slice(0, 32),
                timestamp: String(m.timestamp || new Date().toISOString()).slice(0, 64),
              }))
            : [],
        }
      : undefined;

  const bookSeries =
    snapshot.bookSeries && typeof snapshot.bookSeries === 'object'
      ? {
          seriesTitle: String(snapshot.bookSeries.seriesTitle || 'Where Lightning Learns to Stay Saga').slice(0, 140),
          currentBookTitle: String(snapshot.bookSeries.currentBookTitle || 'Book One: Where Lightning Learns to Stay').slice(0, 160),
          seriesPremise: String(snapshot.bookSeries.seriesPremise || '').slice(0, 1200),
          artStyleGuide: String(snapshot.bookSeries.artStyleGuide || '').slice(0, 800),
          artEveryNPages: typeof snapshot.bookSeries.artEveryNPages === 'number' ? snapshot.bookSeries.artEveryNPages : 2,
          updatedAt: String(snapshot.bookSeries.updatedAt || new Date().toISOString()).slice(0, 64),
          chapters: Array.isArray(snapshot.bookSeries.chapters)
            ? snapshot.bookSeries.chapters.slice(0, 60).map((ch: any) => ({
                id: String(ch.id || '').slice(0, 64),
                bookNumber: typeof ch.bookNumber === 'number' ? ch.bookNumber : 1,
                chapterNumber: typeof ch.chapterNumber === 'number' ? ch.chapterNumber : 1,
                title: String(ch.title || '').slice(0, 160),
                ...(ch.partLabel ? { partLabel: String(ch.partLabel).slice(0, 120) } : {}),
                ...(ch.povCharacter ? { povCharacter: String(ch.povCharacter).slice(0, 64) } : {}),
                content: String(ch.content || '').slice(0, 10500),
                wordCount: typeof ch.wordCount === 'number' ? ch.wordCount : 0,
                pageCount: typeof ch.pageCount === 'number' ? ch.pageCount : 1,
                voiceLearned: Boolean(ch.voiceLearned),
                illustrations: Array.isArray(ch.illustrations)
                  ? ch.illustrations.slice(0, 16).map((sl: any) => ({
                      id: String(sl.id || '').slice(0, 80),
                      afterPage: typeof sl.afterPage === 'number' ? sl.afterPage : 1,
                      title: String(sl.title || '').slice(0, 140),
                      visualPrompt: String(sl.visualPrompt || '').slice(0, 700),
                      caption: String(sl.caption || '').slice(0, 260),
                      aspectRatio: sl.aspectRatio === '4:3' || sl.aspectRatio === '3:4' ? sl.aspectRatio : '16:9',
                      ...(Array.isArray(sl.characterIds)
                        ? { characterIds: sl.characterIds.slice(0, 8).map((cid: any) => String(cid).slice(0, 48)) }
                        : {}),
                      ...(sl.outfitOverride ? { outfitOverride: String(sl.outfitOverride).slice(0, 240) } : {}),
                      ...(sl.sceneryOverride ? { sceneryOverride: String(sl.sceneryOverride).slice(0, 240) } : {}),
                      ...(clampSafeImageRef(sl.imageUrl) ? { imageUrl: clampSafeImageRef(sl.imageUrl) } : {}),
                      ...(sl.generatedAt ? { generatedAt: String(sl.generatedAt).slice(0, 64) } : {}),
                    }))
                  : [],
                createdAt: String(ch.createdAt || new Date().toISOString()).slice(0, 64),
                updatedAt: String(ch.updatedAt || new Date().toISOString()).slice(0, 64),
              }))
            : [],
          universe: Array.isArray(snapshot.bookSeries.universe)
            ? snapshot.bookSeries.universe.slice(0, 60).map((u: any) => ({
                id: String(u.id || '').slice(0, 80),
                category: String(u.category || 'location').slice(0, 32),
                name: String(u.name || '').slice(0, 120),
                summary: String(u.summary || '').slice(0, 280),
                details: String(u.details || '').slice(0, 900),
                tags: Array.isArray(u.tags) ? u.tags.slice(0, 6).map((t: any) => String(t).slice(0, 48)) : [],
                ...(u.linkedPersonaId ? { linkedPersonaId: String(u.linkedPersonaId).slice(0, 64) } : {}),
                updatedAt: String(u.updatedAt || new Date().toISOString()).slice(0, 64),
              }))
            : [],
          characterAnchors: Array.isArray(snapshot.bookSeries.characterAnchors)
            ? snapshot.bookSeries.characterAnchors.slice(0, 40).map((a: any) => ({
                id: String(a.id || '').slice(0, 64),
                characterName: String(a.characterName || '').slice(0, 80),
                ...(clampSafeImageRef(a.canonicalImageUrl)
                  ? { canonicalImageUrl: clampSafeImageRef(a.canonicalImageUrl) }
                  : {}),
                faceAndBodyLock: String(a.faceAndBodyLock || '').slice(0, 600),
                defaultWardrobe: String(a.defaultWardrobe || '').slice(0, 300),
                ...(a.preferredPose === 'standing' || a.preferredPose === 'running' || a.preferredPose === 'combat'
                  ? { preferredPose: a.preferredPose }
                  : {}),
                ...(Array.isArray(a.moodKeywords)
                  ? { moodKeywords: a.moodKeywords.slice(0, 8).map((k: any) => String(k).slice(0, 48)) }
                  : {}),
                ...(a.paletteTheme ? { paletteTheme: String(a.paletteTheme).slice(0, 80) } : {}),
                ...(Array.isArray(a.paletteColors)
                  ? { paletteColors: a.paletteColors.slice(0, 6).map((c: any) => String(c).slice(0, 16)) }
                  : {}),
                ...(a.lockedFromNote ? { lockedFromNote: String(a.lockedFromNote).slice(0, 200) } : {}),
                updatedAt: String(a.updatedAt || new Date().toISOString()).slice(0, 64),
              }))
            : [],
        }
      : undefined;

  const incomingRev = typeof snapshot.revision === 'number' ? snapshot.revision : 1;
  return stripUndefinedDeep<CloudUserVaultDoc>({
    id: user.uid,
    ownerId: user.uid,
    version: 1,
    revision: Math.max(prevRevision + 1, incomingRev),
    updatedAt: String(snapshot.updatedAt || new Date().toISOString()).slice(0, 64),
    sourceDevice: String(snapshot.sourceDevice || 'zaric-web').slice(0, 128),
    ...(snapshot.themeColor ? { themeColor: String(snapshot.themeColor).slice(0, 16) } : {}),
    ...(snapshot.activePersonaId ? { activePersonaId: String(snapshot.activePersonaId).slice(0, 128) } : {}),
    ...(snapshot.identity && typeof snapshot.identity === 'object' ? { identity: snapshot.identity } : {}),
    ...(snapshot.voiceProfile && typeof snapshot.voiceProfile === 'object'
      ? { voiceProfile: snapshot.voiceProfile }
      : {}),
    ...(snapshot.brainConfig && typeof snapshot.brainConfig === 'object'
      ? { brainConfig: snapshot.brainConfig }
      : {}),
    memories,
    conversations,
    ...(snapshot.creativeProfiles && typeof snapshot.creativeProfiles === 'object'
      ? { creativeProfiles: snapshot.creativeProfiles }
      : {}),
    creativeDrafts,
    ...(subPersonas ? { subPersonas } : {}),
    ...(fatherLink ? { fatherLink } : {}),
    ...(bookSeries ? { bookSeries } : {}),
  });
}

export async function saveUserVaultDoc(
  user: User,
  snapshot: Record<string, any>
): Promise<CloudUserVaultDoc | null> {
  if (!user.uid || !user.emailVerified) return null;
  const docPath = `userVault/${user.uid}`;
  const docRef = doc(firestoreDb, 'userVault', user.uid);
  try {
    const existingSnap = await getDoc(docRef);
    const prevRev = existingSnap.exists() ? Number(existingSnap.data()?.revision || 0) : 0;
    const bounded = clampUserVaultForFirestore(user, snapshot, prevRev);
    await setDoc(docRef, bounded, { merge: true });
    return bounded;
  } catch (err) {
    handleFirestoreError(err, existingErrorOp(err), docPath);
  }
}

export async function fetchUserVaultDoc(user: User): Promise<CloudUserVaultDoc | null> {
  if (!user.uid || !user.emailVerified) return null;
  const docRef = doc(firestoreDb, 'userVault', user.uid);
  try {
    const snap = await getDocFromServer(docRef);
    return snap.exists() ? (snap.data() as CloudUserVaultDoc) : null;
  } catch {
    return null;
  }
}

export function subscribeUserVaultDoc(
  user: User,
  onData: (payload: CloudUserVaultDoc) => void
): () => void {
  if (!user.uid || !user.emailVerified) return () => {};
  const docPath = `userVault/${user.uid}`;
  const docRef = doc(firestoreDb, 'userVault', user.uid);
  return onSnapshot(
    docRef,
    snap => {
      if (snap.exists()) {
        onData(snap.data() as CloudUserVaultDoc);
      }
    },
    error => {
      console.warn('UserVault listener error:', docPath, error?.message);
    }
  );
}

export {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  updateProfile,
  serverTimestamp,
};
export type { User };

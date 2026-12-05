import { useCallback, useEffect, useRef, useState } from 'react';
import { api, authStorage } from '../api.js';
import { normalizeHexColor } from '../components/ThemeColorPicker.js';
import {
  CloudPhoneSyncPayload,
  CloudUserVaultDoc,
  fetchPhoneSyncDoc,
  fetchUserVaultDoc,
  saveUserVaultDoc,
  subscribePhoneSyncDoc,
  subscribeUserVaultDoc,
  User,
} from '../lib/firebase.js';

const AUTO_APPLY_STORAGE_KEY = 'ra_phone_auto_apply';
const CLOUD_REV_STORAGE_PREFIX = 'ra_cloud_sync_rev_';
const VAULT_REV_STORAGE_PREFIX = 'zaric_vault_sync_rev_';
const AUTO_UPDATED_KEY_SESSION = 'ra_login_updated_key';
const POST_LOGIN_UPDATE_NOTICE_SESSION = 'ra_login_updated_notice';

export interface PhoneSyncVerificationSummary {
  passed: boolean;
  attempts: number;
  maxAttempts: number;
  passedTests?: number;
  totalTests?: number;
  message: string;
}

export interface PhoneSyncStatusState {
  revision: number;
  updatedAt: string;
  sourceLabel: string;
  lastSummary: string;
  lastSelfUpdatePrompt?: string;
  externalPwaUrl?: string;
  phoneIsBrain?: boolean;
  lastTestVerification?: PhoneSyncVerificationSummary;
}

interface UsePhoneSelfUpdateOptions {
  firebaseUser: User | null;
  onThemeColorReceived: (hex: string) => void;
  onRefreshState: () => void;
  onNotice: (msg: string) => void;
}

function getCurrentLoadedEntrySrc(): string | null {
  if (typeof document === 'undefined') return null;
  const scriptEl = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  return scriptEl?.getAttribute('src') || null;
}

function getStoredCloudRev(uid: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(`${CLOUD_REV_STORAGE_PREFIX}${uid}`);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function setStoredCloudRev(uid: string, rev: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${CLOUD_REV_STORAGE_PREFIX}${uid}`, String(rev));
  } catch {
    // ignore storage restriction
  }
}

function getStoredVaultRev(uid: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(`${VAULT_REV_STORAGE_PREFIX}${uid}`);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function setStoredVaultRev(uid: string, rev: number): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${VAULT_REV_STORAGE_PREFIX}${uid}`, String(rev));
  } catch {
    // ignore storage restriction
  }
}

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Zaric Device';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone App';
  if (/CrOS/i.test(ua)) return 'Chromebook';
  if (/Android/i.test(ua)) return 'Android Device';
  return 'Desktop Browser';
}

export function usePhoneSelfUpdate({
  firebaseUser,
  onThemeColorReceived,
  onRefreshState,
  onNotice,
}: UsePhoneSelfUpdateOptions) {
  const [autoApplyUpdates, setAutoApplyUpdatesState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem(AUTO_APPLY_STORAGE_KEY);
    return saved === null ? true : saved === 'true';
  });

  const [syncState, setSyncState] = useState<PhoneSyncStatusState | null>(null);
  const [pendingReloadNotice, setPendingReloadNotice] = useState<string | null>(null);

  const lastAppliedRevisionRef = useRef<number>(0);
  const initialBootIdRef = useRef<string | null>(null);
  const initialBuildHashRef = useRef<string | null>(null);
  const lastCloudRevRef = useRef<number>(0);
  const lastVaultRevRef = useRef<number>(0);
  const loginSyncInFlightRef = useRef<Promise<{ reloaded: boolean }> | null>(null);
  const lastLoginSyncAtRef = useRef<number>(0);
  const autoApplyRef = useRef<boolean>(autoApplyUpdates);
  autoApplyRef.current = autoApplyUpdates;

  const onNoticeRef = useRef(onNotice);
  onNoticeRef.current = onNotice;
  const onRefreshRef = useRef(onRefreshState);
  onRefreshRef.current = onRefreshState;
  const onThemeRef = useRef(onThemeColorReceived);
  onThemeRef.current = onThemeColorReceived;

  const setAutoApplyUpdates = useCallback((next: boolean) => {
    setAutoApplyUpdatesState(next);
    try {
      window.localStorage.setItem(AUTO_APPLY_STORAGE_KEY, String(next));
    } catch {
      // ignore storage restriction
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const msg = window.sessionStorage.getItem(POST_LOGIN_UPDATE_NOTICE_SESSION);
      if (msg) {
        window.sessionStorage.removeItem(POST_LOGIN_UPDATE_NOTICE_SESSION);
        onNoticeRef.current(msg);
      }
    } catch {
      // ignore storage restriction
    }
  }, []);

  const triggerSwCheckAndReload = useCallback(async (summary: string) => {
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update().catch(() => {});
      }
    } catch {
      // ignore SW error
    }
    setPendingReloadNotice(`${summary} — tap Reload to apply update.`);
  }, []);

  const applyPendingReload = useCallback(() => {
    setPendingReloadNotice(null);
    window.location.reload();
  }, []);

  const applyCloudPayload = useCallback(
    async (
      user: User,
      docData: CloudPhoneSyncPayload,
      serverLastSelfUpdatePrompt?: string,
      notify = true
    ) => {
      if (!docData || typeof docData.revision !== 'number') return;
      const storedRev = getStoredCloudRev(user.uid);
      const knownRev = Math.max(lastCloudRevRef.current, storedRev);
      if (docData.revision <= knownRev) return;

      lastCloudRevRef.current = docData.revision;
      setStoredCloudRev(user.uid, docData.revision);

      if (!autoApplyRef.current) {
        setPendingReloadNotice(
          `${docData.lastSummary || 'Cloud update from phone'} — Auto-Apply paused.`
        );
        return;
      }

      if (docData.themeColor) {
        onThemeRef.current(normalizeHexColor(docData.themeColor));
      }

      const freshSelfPrompt =
        docData.selfUpdatePrompt &&
        docData.selfUpdatePrompt !== serverLastSelfUpdatePrompt
          ? docData.selfUpdatePrompt
          : undefined;

      if (docData.voiceName || docData.voiceStyle || docData.worldTitle || freshSelfPrompt) {
        await api
          .pushPhoneSync({
            sourceLabel: docData.sourceLabel || 'Cloud Phone Sync',
            themeColor: docData.themeColor,
            voiceProfile:
              docData.voiceName || docData.voiceStyle
                ? {
                    voiceName: docData.voiceName as any,
                    voiceStyle: docData.voiceStyle,
                  }
                : undefined,
            worldTitle: docData.worldTitle,
            selfUpdatePrompt: freshSelfPrompt,
          })
          .catch(() => {});
        onRefreshRef.current();
      } else if (notify) {
        onNoticeRef.current(docData.lastSummary || 'Synced update from Cloud Phone Bridge.');
      }
    },
    []
  );

  const reconcileCloudVaultSnapshot = useCallback(
    async (targetUser?: User | null) => {
      const device = getDeviceLabel();
      let serverSnapRes: { scope: 'owner' | 'member'; snapshot: any } | null = null;
      try {
        serverSnapRes = await api.getCloudSyncSnapshot(device);
      } catch {
        serverSnapRes = null;
      }

      const verifiedFbUser =
        targetUser && targetUser.emailVerified ? targetUser : null;
      const cloudVault = verifiedFbUser
        ? await fetchUserVaultDoc(verifiedFbUser).catch(() => null)
        : null;

      if (cloudVault && verifiedFbUser) {
        lastVaultRevRef.current = Math.max(lastVaultRevRef.current, cloudVault.revision || 0);
        setStoredVaultRev(verifiedFbUser.uid, lastVaultRevRef.current);

        // Merge cloud snapshot from other devices (e.g. Phone <-> Chromebook) into active server state
        try {
          const mergeRes = await api.pushCloudSyncSnapshot({
            ...cloudVault,
            sourceDevice: cloudVault.sourceDevice || device,
          } as any);
          if (mergeRes.snapshot?.themeColor) {
            onThemeRef.current(normalizeHexColor(mergeRes.snapshot.themeColor));
          }
          // If server merged additional items not yet in Firestore, publish merged result back cleanly
          const serverTime = Date.parse(serverSnapRes?.snapshot?.updatedAt || '') || 0;
          const cloudTime = Date.parse(cloudVault.updatedAt || '') || 0;
          if (serverTime > cloudTime + 2000 && mergeRes.snapshot) {
            const savedDoc = await saveUserVaultDoc(verifiedFbUser, {
              ...mergeRes.snapshot,
              sourceDevice: device,
            }).catch(() => null);
            if (savedDoc) {
              lastVaultRevRef.current = savedDoc.revision;
              setStoredVaultRev(verifiedFbUser.uid, savedDoc.revision);
            }
          }
        } catch {
          // ignore merge transport failure
        }
      } else if (verifiedFbUser && serverSnapRes?.snapshot) {
        // Seed Firestore UserVault on first login so Phone & Chromebook share immediately
        const savedDoc = await saveUserVaultDoc(verifiedFbUser, {
          ...serverSnapRes.snapshot,
          sourceDevice: device,
        }).catch(() => null);
        if (savedDoc) {
          lastVaultRevRef.current = savedDoc.revision;
          setStoredVaultRev(verifiedFbUser.uid, savedDoc.revision);
        }
      } else if (serverSnapRes?.snapshot?.themeColor) {
        onThemeRef.current(normalizeHexColor(serverSnapRes.snapshot.themeColor));
      }
    },
    []
  );

  const pushFullCloudSnapshot = useCallback(
    async (opts?: { keepalive?: boolean; targetUser?: User | null }) => {
      const hasSession = authStorage.isAuthenticated() || Boolean(opts?.targetUser);
      if (!hasSession) return;
      const device = getDeviceLabel();

      try {
        const res = await api.getCloudSyncSnapshot(device);
        const snap = res.snapshot;
        if (!snap) return;

        if (opts?.keepalive) {
          await api.keepalivePushCloudSync({ ...snap, sourceDevice: device });
        } else {
          await api.pushCloudSyncSnapshot({ ...snap, sourceDevice: device });
        }

        const fbUser = opts?.targetUser;
        if (fbUser && fbUser.emailVerified && !opts?.keepalive) {
          const saved = await saveUserVaultDoc(fbUser, { ...snap, sourceDevice: device }).catch(
            () => null
          );
          if (saved) {
            lastVaultRevRef.current = saved.revision;
            setStoredVaultRev(fbUser.uid, saved.revision);
          }
        }
      } catch {
        // ignore transient sync failure
      }
    },
    []
  );

  const syncAndUpdateOnLogin = useCallback(
    async (opts?: { isFreshLogin?: boolean; user?: User | null }): Promise<{ reloaded: boolean }> => {
      if (typeof window === 'undefined') return { reloaded: false };

      if (loginSyncInFlightRef.current) {
        return loginSyncInFlightRef.current;
      }
      if (!opts?.isFreshLogin && Date.now() - lastLoginSyncAtRef.current < 3000) {
        return { reloaded: false };
      }

      const run = (async (): Promise<{ reloaded: boolean }> => {
        try {
          lastLoginSyncAtRef.current = Date.now();

          // 1. Check Service Worker for newer cached version
          let swUpdated = false;
          if ('serviceWorker' in navigator) {
            try {
              const reg = await navigator.serviceWorker.getRegistration();
              if (reg) {
                await reg.update().catch(() => {});
                if (reg.waiting) {
                  reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                  swUpdated = true;
                } else if (reg.installing) {
                  swUpdated = true;
                }
              }
            } catch {
              // ignore SW error
            }
          }

          // 2. Pull latest build fingerprint & sync state directly from server (no-store)
          const pull = await api.pullPhoneSync();
          const currentDomEntrySrc = getCurrentLoadedEntrySrc();
          const serverBuild = pull.clientBuild;

          const entryMismatch =
            serverBuild?.mode === 'production' &&
            Boolean(serverBuild.clientEntrySrc) &&
            Boolean(currentDomEntrySrc) &&
            currentDomEntrySrc!.startsWith('/assets/') &&
            serverBuild.clientEntrySrc !== currentDomEntrySrc;

          const buildHashMismatch = Boolean(
            initialBuildHashRef.current &&
              serverBuild?.buildHash &&
              initialBuildHashRef.current !== serverBuild.buildHash
          );

          const bootMismatch = Boolean(
            initialBootIdRef.current &&
              pull.bootId &&
              initialBootIdRef.current !== pull.bootId
          );

          if (!initialBuildHashRef.current && serverBuild?.buildHash) {
            initialBuildHashRef.current = serverBuild.buildHash;
          }
          if (!initialBootIdRef.current && pull.bootId) {
            initialBootIdRef.current = pull.bootId;
          }

          const targetVersionKey =
            serverBuild?.clientEntrySrc || serverBuild?.buildHash || pull.bootId;

          if (entryMismatch || buildHashMismatch || bootMismatch || swUpdated) {
            let alreadyReloadedForTarget = false;
            try {
              alreadyReloadedForTarget =
                Boolean(targetVersionKey) &&
                window.sessionStorage.getItem(AUTO_UPDATED_KEY_SESSION) === targetVersionKey;
            } catch {
              alreadyReloadedForTarget = false;
            }

            if (targetVersionKey && !alreadyReloadedForTarget) {
              try {
                window.sessionStorage.setItem(AUTO_UPDATED_KEY_SESSION, targetVersionKey);
                window.sessionStorage.setItem(
                  POST_LOGIN_UPDATE_NOTICE_SESSION,
                  'Updated Zaric to the latest version.'
                );
              } catch {
                // ignore storage restriction
              }

              if ('caches' in window) {
                const keys = await caches.keys().catch(() => [] as string[]);
                await Promise.all(keys.map(k => caches.delete(k).catch(() => false)));
              }
              window.location.reload();
              return { reloaded: true };
            }
          }

          // 3. Always sync live phoneSync state on login/resume
          if (pull.sync) {
            setSyncState({
              revision: pull.sync.revision,
              updatedAt: pull.sync.updatedAt,
              sourceLabel: pull.sync.sourceLabel,
              lastSummary: pull.sync.lastSummary,
              lastSelfUpdatePrompt: pull.sync.lastSelfUpdatePrompt,
              externalPwaUrl: pull.sync.externalPwaUrl,
              phoneIsBrain: pull.sync.phoneIsBrain,
              lastTestVerification: pull.sync.lastTestVerification,
            });
            lastAppliedRevisionRef.current = Math.max(
              lastAppliedRevisionRef.current,
              pull.sync.revision
            );
            if (pull.sync.themeColor) {
              onThemeRef.current(normalizeHexColor(pull.sync.themeColor));
            }
          }

          // 4. Reconcile authoritative PhoneSync + full CloudVaultSnapshot across Phone & Chromebook
          const targetUser = opts?.user;
          if (targetUser && targetUser.emailVerified) {
            const cloudDoc = await fetchPhoneSyncDoc(targetUser);
            if (cloudDoc) {
              await applyCloudPayload(
                targetUser,
                cloudDoc,
                pull.sync?.lastSelfUpdatePrompt,
                false
              );
            }
          }

          await reconcileCloudVaultSnapshot(targetUser);

          onRefreshRef.current();

          if (opts?.isFreshLogin) {
            onNoticeRef.current('Synced Zaric cloud vault, conversations & settings.');
          }
          return { reloaded: false };
        } catch {
          return { reloaded: false };
        } finally {
          loginSyncInFlightRef.current = null;
        }
      })();

      loginSyncInFlightRef.current = run;
      return run;
    },
    [applyCloudPayload, reconcileCloudVaultSnapshot]
  );

  const handleIncomingServerUpdate = useCallback(
    (payload: {
      sync?: PhoneSyncStatusState & { themeColor?: string; codeRebuildRequired?: boolean };
      bootId?: string;
      eventType?: 'connected' | 'phone_update' | 'code_rebuild_required';
      bookUpdated?: boolean;
      memoriesUpdated?: boolean;
    }) => {
      const incoming = payload.sync;
      if (!incoming) return;

      if (payload.bootId) {
        if (initialBootIdRef.current && initialBootIdRef.current !== payload.bootId) {
          initialBootIdRef.current = payload.bootId;
          setPendingReloadNotice('New live app build ready — tap Reload when ready.');
          return;
        }
        initialBootIdRef.current = payload.bootId;
      }

      setSyncState({
        revision: incoming.revision,
        updatedAt: incoming.updatedAt,
        sourceLabel: incoming.sourceLabel,
        lastSummary: incoming.lastSummary,
        lastSelfUpdatePrompt: incoming.lastSelfUpdatePrompt,
        externalPwaUrl: incoming.externalPwaUrl,
        phoneIsBrain: incoming.phoneIsBrain,
        lastTestVerification: incoming.lastTestVerification,
      });

      if (payload.eventType === 'connected') {
        lastAppliedRevisionRef.current = Math.max(lastAppliedRevisionRef.current, incoming.revision);
        if (incoming.themeColor) {
          onThemeRef.current(normalizeHexColor(incoming.themeColor));
        }
        return;
      }

      if (incoming.revision <= lastAppliedRevisionRef.current) {
        return;
      }
      lastAppliedRevisionRef.current = incoming.revision;

      if (payload.bookUpdated && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('zaric-book-updated'));
      }
      if (payload.memoriesUpdated && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('zaric-memory-updated'));
      }

      if (!autoApplyRef.current) {
        setPendingReloadNotice(`${incoming.lastSummary} — Auto-Apply paused.`);
        return;
      }

      if (incoming.themeColor) {
        onThemeRef.current(normalizeHexColor(incoming.themeColor));
      }
      onRefreshRef.current();

      if (payload.eventType === 'code_rebuild_required' || incoming.codeRebuildRequired) {
        void triggerSwCheckAndReload(incoming.lastSummary || 'Live app update ready');
      } else {
        onNoticeRef.current(incoming.lastSummary || 'Synced live update from phone.');
      }
    },
    [triggerSwCheckAndReload]
  );

  // Same-origin real-time SSE listener (/api/phone-sync/stream) with low-power mobile resume
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let source: EventSource | null = null;
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let visibleHeartbeatTimer: ReturnType<typeof setInterval> | null = null;

    const clearReconnect = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const connect = () => {
      if (closed) return;
      clearReconnect();
      if (source && source.readyState !== EventSource.CLOSED) {
        return;
      }
      try {
        source = new EventSource('/api/phone-sync/stream');
        source.addEventListener('connected', e => {
          try {
            const data = JSON.parse((e as MessageEvent).data);
            handleIncomingServerUpdate({ ...data, eventType: 'connected' });
          } catch {
            // ignore parse failure
          }
        });
        source.addEventListener('phone_update', e => {
          try {
            const data = JSON.parse((e as MessageEvent).data);
            handleIncomingServerUpdate({ ...data, eventType: 'phone_update' });
          } catch {
            // ignore parse failure
          }
        });
        source.addEventListener('code_rebuild_required', e => {
          try {
            const data = JSON.parse((e as MessageEvent).data);
            handleIncomingServerUpdate({ ...data, eventType: 'code_rebuild_required' });
          } catch {
            // ignore parse failure
          }
        });
        source.onerror = () => {
          source?.close();
          source = null;
          if (!closed && !reconnectTimer) {
            const retryMs = document.visibilityState === 'hidden' ? 15000 : 4000;
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              connect();
            }, retryMs);
          }
        };
      } catch {
        // EventSource unavailable
      }
    };

    const pokeAndResumeConnection = () => {
      if (closed) return;
      if (!source || source.readyState === EventSource.CLOSED) {
        connect();
      }
      fetch('/api/health', { cache: 'no-store' }).catch(() => {});
      void api.pullPhoneSync()
        .then(pull => {
          if (pull?.sync && pull.sync.revision > lastAppliedRevisionRef.current) {
            handleIncomingServerUpdate({
              sync: pull.sync,
              bootId: pull.bootId,
              eventType: pull.sync.codeRebuildRequired ? 'code_rebuild_required' : 'phone_update',
              bookUpdated: true,
              memoriesUpdated: true,
            });
          }
        })
        .catch(() => {});
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        pokeAndResumeConnection();
      }
    };

    const handlePageShow = (evt: PageTransitionEvent) => {
      if (evt.persisted || !source || source.readyState === EventSource.CLOSED) {
        source?.close();
        source = null;
        pokeAndResumeConnection();
      }
    };

    // Light foreground keepalive every 45s only when visible so iOS battery is spared when idle
    visibleHeartbeatTimer = setInterval(() => {
      if (!closed && document.visibilityState === 'visible') {
        if (!source || source.readyState === EventSource.CLOSED) {
          connect();
        } else {
          fetch('/api/health', { cache: 'no-store' }).catch(() => {});
        }
      }
    }, 45000);

    connect();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('online', pokeAndResumeConnection);

    return () => {
      closed = true;
      clearReconnect();
      if (visibleHeartbeatTimer) clearInterval(visibleHeartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('online', pokeAndResumeConnection);
      source?.close();
    };
  }, [handleIncomingServerUpdate]);

  // Cross-origin Firestore real-time phone sync listener
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      lastCloudRevRef.current = 0;
      lastVaultRevRef.current = 0;
      return;
    }
    lastCloudRevRef.current = getStoredCloudRev(firebaseUser.uid);
    lastVaultRevRef.current = getStoredVaultRev(firebaseUser.uid);

    const unsubPhone = subscribePhoneSyncDoc(firebaseUser, (docData: CloudPhoneSyncPayload) => {
      void applyCloudPayload(firebaseUser, docData, syncState?.lastSelfUpdatePrompt, true);
    });

    const unsubVault = subscribeUserVaultDoc(firebaseUser, (vaultDoc: CloudUserVaultDoc) => {
      const known = Math.max(lastVaultRevRef.current, getStoredVaultRev(firebaseUser.uid));
      if (!vaultDoc || typeof vaultDoc.revision !== 'number' || vaultDoc.revision <= known) {
        return;
      }
      lastVaultRevRef.current = vaultDoc.revision;
      setStoredVaultRev(firebaseUser.uid, vaultDoc.revision);
      void api
        .pushCloudSyncSnapshot(vaultDoc as any)
        .then(res => {
          if (res.snapshot?.themeColor) {
            onThemeRef.current(normalizeHexColor(res.snapshot.themeColor));
          }
          onRefreshRef.current();
        })
        .catch(() => {});
    });

    return () => {
      unsubPhone();
      unsubVault();
    };
  }, [applyCloudPayload, firebaseUser, syncState?.lastSelfUpdatePrompt]);

  return {
    syncState,
    autoApplyUpdates,
    setAutoApplyUpdates,
    pendingReloadNotice,
    applyPendingReload,
    syncAndUpdateOnLogin,
    pushFullCloudSnapshot,
  };
}

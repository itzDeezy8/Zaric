import React, { useState, useEffect, useCallback } from 'react';
import { Header, ActiveTab } from './components/Header.js';
import { Sidebar } from './components/Sidebar.js';
import { ChatView } from './components/ChatView.js';
import { MindStudioView, MindSubTab } from './components/MindStudioView.js';
import {
  SagaStudioView,
  SagaSubTab,
  SagaReaderExternalTrigger,
} from './components/SagaStudioView.js';
import { SystemSettingsView, SystemSubTab } from './components/SystemSettingsView.js';
import { IosSiriStudio } from './components/IosSiriStudio.js';
import { SelfArchitectView } from './components/SelfArchitectView.js';
import { AdminAuthModal } from './components/AdminAuthModal.js';
import { CreditsModal } from './components/CreditsModal.js';
import { OfflineIndicator } from './components/OfflineIndicator.js';
import { CommandBarModal } from './components/CommandBarModal.js';
import {
  applyThemeColorToRoot,
  DEFAULT_RA_THEME_COLOR,
  normalizeHexColor,
  THEME_COLOR_STORAGE_KEY,
} from './components/ThemeColorPicker.js';
import { RaCommandAction, tryParseLocalCommands } from './lib/raCommands.js';
import { ConversationSession, CreditWalletState, SystemStatus } from './types.js';
import { api, authStorage } from './api.js';
import { usePhoneSelfUpdate } from './hooks/usePhoneSelfUpdate.js';
import {
  auth,
  authPersistenceReady,
  getRedirectResult,
  onAuthStateChanged,
  publishPhoneSyncDoc,
  signOut,
  syncFirebaseUserProfile,
  User,
} from './lib/firebase.js';
import {
  MessageSquare,
  BookOpen,
  Brain,
  Smartphone,
  Menu as MenuIcon,
  KeyRound,
  Wrench,
  CheckCircle2,
  RefreshCw,
  X,
} from 'lucide-react';

function resolveTabWithSub(
  rawTab: string | null | undefined,
  rawSub?: string | null
): {
  tab: ActiveTab;
  sagaSub?: SagaSubTab;
  mindSub?: MindSubTab;
  systemSub?: SystemSubTab;
} {
  const key = (rawTab || '').toLowerCase().trim();
  const sub = (rawSub || '').toLowerCase().trim();
  if (key === 'memories') return { tab: 'mind', mindSub: 'memories' };
  if (key === 'identity') return { tab: 'mind', mindSub: 'identity' };
  if (key === 'brain' || key === 'cortex') return { tab: 'mind', mindSub: 'brain' };
  if (key === 'pyramid' || key === 'ra-pyramid') return { tab: 'mind', mindSub: 'pyramid' };
  if (key === 'history') return { tab: 'mind', mindSub: 'history' };
  if (key === 'personas') return { tab: 'mind', mindSub: 'personas' };
  if (key === 'father') return { tab: 'mind', mindSub: 'father' };
  if (key === 'mind') {
    const validMindSubs: MindSubTab[] = ['brain', 'pyramid', 'history', 'personas', 'memories', 'identity', 'father'];
    return {
      tab: 'mind',
      mindSub: validMindSubs.includes(sub as MindSubTab) ? (sub as MindSubTab) : 'brain',
    };
  }
  if (key === 'factions' || key === 'seven' || key === 'eight') {
    return { tab: 'saga', sagaSub: 'factions' };
  }
  if (key === 'visualizer') {
    return { tab: 'saga', sagaSub: 'visualizer' };
  }
  if (key === 'reader' || key === 'chapters') {
    return { tab: 'saga', sagaSub: 'reader' };
  }
  if (key === 'drafter' || key === 'outline') {
    return { tab: 'saga', sagaSub: 'drafter' };
  }
  if (key === 'saga' || key === 'bible' || key === 'book' || key === 'series') {
    const validSagaSubs: SagaSubTab[] = ['codex', 'factions', 'visualizer', 'reader', 'drafter'];
    return {
      tab: 'saga',
      sagaSub: validSagaSubs.includes(sub as SagaSubTab) ? (sub as SagaSubTab) : 'codex',
    };
  }
  if (key === 'security') return { tab: 'system', systemSub: 'security' };
  if (key === 'evolving' || key === 'sovereignty') return { tab: 'system', systemSub: 'evolving' };
  if (key === 'providers') return { tab: 'system', systemSub: 'providers' };
  if (key === 'system') {
    const validSystemSub =
      sub === 'providers' || sub === 'evolving' ? sub : 'security';
    return { tab: 'system', systemSub: validSystemSub };
  }
  if (key === 'ios' || key === 'architect' || key === 'chat') {
    return { tab: key };
  }
  return { tab: 'chat' };
}

export default function App() {
  const initialRoute =
    typeof window !== 'undefined'
      ? resolveTabWithSub(
          new URLSearchParams(window.location.search).get('tab'),
          new URLSearchParams(window.location.search).get('sub')
        )
      : { tab: 'chat' as ActiveTab };

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialRoute.tab);
  const [sagaSubTab, setSagaSubTab] = useState<SagaSubTab>(initialRoute.sagaSub || 'codex');
  const [mindSubTab, setMindSubTab] = useState<MindSubTab>(initialRoute.mindSub || 'memories');
  const [systemSubTab, setSystemSubTab] = useState<SystemSubTab>(initialRoute.systemSub || 'security');
  const [isSagaFocusMode, setIsSagaFocusMode] = useState<boolean>(false);

  const navigateToTab = useCallback((rawTarget: string, rawSub?: string) => {
    const resolved = resolveTabWithSub(rawTarget, rawSub);
    setActiveTab(resolved.tab);
    if (resolved.sagaSub) setSagaSubTab(resolved.sagaSub);
    if (resolved.mindSub) setMindSubTab(resolved.mindSub);
    if (resolved.systemSub) setSystemSubTab(resolved.systemSub);
  }, []);

  const [autoOpenVoice, setAutoOpenVoice] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('action') === 'voice';
  });
  const [conversations, setConversations] = useState<ConversationSession[]>([]);
  const [currentSession, setCurrentSession] = useState<ConversationSession | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [isSavingCheckpoint, setIsSavingCheckpoint] = useState(false);
  const [checkpointToast, setCheckpointToast] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [chatSeedPrompt, setChatSeedPrompt] = useState<string | null>(null);
  const [architectSeedPrompt, setArchitectSeedPrompt] = useState<string | null>(null);
  const [sagaReaderTrigger, setSagaReaderTrigger] = useState<SagaReaderExternalTrigger | null>(null);
  const [isCommandBarOpen, setIsCommandBarOpen] = useState(false);
  const [authSession, setAuthSession] = useState<{
    adminConfigured: boolean;
    envConfigured: boolean;
    ownerEmailBound?: boolean;
    ownerEmail?: string | null;
    pairedDeviceLabel?: string;
    isAdmin: boolean;
  }>({ adminConfigured: false, envConfigured: false, ownerEmailBound: false, ownerEmail: null, isAdmin: false });
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [creditWallet, setCreditWallet] = useState<CreditWalletState | null>(null);
  const [isCreditsModalOpen, setIsCreditsModalOpen] = useState(false);
  const [creditsExhaustedNotice, setCreditsExhaustedNotice] = useState<string | null>(null);
  const [themeColor, setThemeColor] = useState<string>(() => {
    if (typeof window === 'undefined') return DEFAULT_RA_THEME_COLOR;
    return normalizeHexColor(window.localStorage.getItem(THEME_COLOR_STORAGE_KEY));
  });

  const showNotice = useCallback((msg: string) => {
    setCheckpointToast(msg);
    setTimeout(() => setCheckpointToast(null), 4500);
  }, []);

  const handleRefreshAfterPhoneSync = useCallback(() => {
    void fetchSystemStatus();
    void fetchConversations();
  }, []);

  const handleThemeReceived = useCallback((hex: string) => {
    setThemeColor(normalizeHexColor(hex));
  }, []);

  const phoneSelfUpdate = usePhoneSelfUpdate({
    firebaseUser,
    onThemeColorReceived: handleThemeReceived,
    onRefreshState: handleRefreshAfterPhoneSync,
    onNotice: showNotice,
  });

  const syncOnLoginRef = React.useRef(phoneSelfUpdate.syncAndUpdateOnLogin);
  syncOnLoginRef.current = phoneSelfUpdate.syncAndUpdateOnLogin;
  const pushCloudSnapshotRef = React.useRef(phoneSelfUpdate.pushFullCloudSnapshot);
  pushCloudSnapshotRef.current = phoneSelfUpdate.pushFullCloudSnapshot;
  const currentSessionIdRef = React.useRef<string | null>(null);
  currentSessionIdRef.current = currentSession?.id || null;
  const lastSeenAuthUidRef = React.useRef<string | null | undefined>(undefined);
  const lastSeenAdminRef = React.useRef<boolean>(false);

  const scheduleCloudSave = useCallback(() => {
    void pushCloudSnapshotRef.current({ targetUser: auth.currentUser });
  }, []);

  const handleUserThemeColorChange = useCallback(
    (hex: string) => {
      const safe = normalizeHexColor(hex);
      setThemeColor(safe);
      if (authSession.isAdmin || (firebaseUser && firebaseUser.emailVerified)) {
        void api.pushPhoneSync({ themeColor: safe, sourceLabel: 'Connected Device' }).catch(() => {});
        if (firebaseUser && firebaseUser.emailVerified) {
          void publishPhoneSyncDoc(firebaseUser, {
            themeColor: safe,
            lastSummary: `Theme changed to ${safe}`,
            sourceLabel: 'Connected Device',
          }).catch(() => {});
        }
        scheduleCloudSave();
      }
    },
    [authSession.isAdmin, firebaseUser, scheduleCloudSave]
  );

  useEffect(() => {
    if (activeTab !== 'saga' && isSagaFocusMode) {
      setIsSagaFocusMode(false);
    }
  }, [activeTab, isSagaFocusMode]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandBarOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    const safeHex = applyThemeColorToRoot(themeColor);
    try {
      window.localStorage.setItem(THEME_COLOR_STORAGE_KEY, safeHex);
    } catch {
      // ignore storage errors
    }
  }, [themeColor]);

  useEffect(() => {
    let lastHeight = 0;
    let rafId: number | null = null;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const runSync = () => {
      rafId = null;
      const vv = window.visualViewport;
      const candidateVv = vv ? Math.round(vv.height) : 0;
      const candidateWin = Math.round(window.innerHeight);
      const nextHeight = candidateVv >= 200 ? candidateVv : candidateWin >= 200 ? candidateWin : 0;

      if (nextHeight >= 200 && Math.abs(nextHeight - lastHeight) >= 2) {
        lastHeight = nextHeight;
        document.documentElement.style.setProperty('--app-height', `${nextHeight}px`);
      } else if (nextHeight === 0) {
        document.documentElement.style.removeProperty('--app-height');
      }

      if (vv && candidateVv >= 200 && candidateWin >= 200) {
        setIsKeyboardOpen(candidateWin - candidateVv > 140);
      } else {
        setIsKeyboardOpen(false);
      }
    };

    const scheduleSync = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(runSync);
      }
    };

    const keepFocusedControlInContainer = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || typeof window === 'undefined' || window.innerWidth >= 1024) return;
      if (!target.matches('input, textarea, select, [contenteditable="true"]')) return;

      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        scheduleSync();
        // Reset any accidental root document pan only after keyboard settle
        if (window.scrollX !== 0 || window.scrollY !== 0) {
          window.scrollTo(0, 0);
        }
        // Gently ensure the focused control stays visible inside its own scrollable container
        let parent = target.parentElement;
        while (parent && parent !== document.body) {
          const style = window.getComputedStyle(parent);
          const overflowY = style.overflowY;
          if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight) {
            const pRect = parent.getBoundingClientRect();
            const tRect = target.getBoundingClientRect();
            if (tRect.bottom > pRect.bottom - 12) {
              parent.scrollTop += tRect.bottom - pRect.bottom + 20;
            } else if (tRect.top < pRect.top + 12) {
              parent.scrollTop -= pRect.top - tRect.top + 20;
            }
            break;
          }
          parent = parent.parentElement;
        }
      }, 220);
    };

    runSync();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', scheduleSync);
    vv?.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    document.addEventListener('focusin', keepFocusedControlInContainer, true);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (settleTimer) clearTimeout(settleTimer);
      vv?.removeEventListener('resize', scheduleSync);
      vv?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      document.removeEventListener('focusin', keepFocusedControlInContainer, true);
    };
  }, []);

  useEffect(() => {
    authStorage.setFirebaseTokenGetter(async () => {
      try {
        return auth.currentUser ? await auth.currentUser.getIdToken() : null;
      } catch {
        return null;
      }
    });

    fetchInitialData();

      // Handle Signed iPhone Profile pairing (?device_pair=...) or Phone Sync Link (?phone_sync=...)
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const phoneSyncToken = params.get('phone_sync');
        if (phoneSyncToken) {
          params.delete('phone_sync');
          const qs = params.toString();
          window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
          api.redeemPhonePairToken(phoneSyncToken)
            .then(async res => {
              authStorage.setToken(res.token);
              await Promise.all([refreshAuthSession(), refreshCreditWallet()]);
              await syncOnLoginRef.current({ isFreshLogin: true, user: auth.currentUser });
              setActiveTab('ios');
              setCheckpointToast(`Phone Self-Update Bridge paired (${res.deviceLabel}).`);
              setTimeout(() => setCheckpointToast(null), 5000);
            })
            .catch(err => {
              setCheckpointToast(err?.message || 'Phone sync link invalid or expired.');
              setTimeout(() => setCheckpointToast(null), 5000);
            });
        }

        const devicePairToken = params.get('device_pair');
        if (devicePairToken) {
          params.delete('device_pair');
          const qs = params.toString();
          window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
          api.pairIosProfile(devicePairToken)
            .then(async res => {
              authStorage.setToken(res.token);
              await Promise.all([refreshAuthSession(), refreshCreditWallet()]);
              await syncOnLoginRef.current({ isFreshLogin: true, user: auth.currentUser });
              setCheckpointToast(`Signed in via ${res.deviceLabel} Owner Profile.`);
              setTimeout(() => setCheckpointToast(null), 5000);
            })
            .catch(err => {
              setCheckpointToast(err?.message || 'Could not pair iPhone Owner Profile.');
              setTimeout(() => setCheckpointToast(null), 5000);
            });
        }

      const sessionId = params.get('checkout_session_id');
      if (sessionId) {
        api.verifyCreditCheckout(sessionId)
          .then(res => {
            setCreditWallet(res.wallet);
            setCheckpointToast(`Added ${res.creditsAdded} credits to your wallet.`);
            setTimeout(() => setCheckpointToast(null), 5000);
          })
          .catch(() => {})
          .finally(() => {
            params.delete('checkout_session_id');
            const qs = params.toString();
            window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
          });
      }
    }

    // Complete pending Firebase OAuth redirect login (used on iOS Home Screen standalone app)
    authPersistenceReady
      .then(() => getRedirectResult(auth))
      .then(async cred => {
        if (cred?.user) {
          void syncFirebaseUserProfile(cred.user);
          const idToken = await cred.user.getIdToken();
          const res = await api.firebaseLogin({ idToken });
          if (res.isAdmin && res.token) {
            authStorage.setToken(res.token);
          }
          await Promise.all([refreshAuthSession(), refreshCreditWallet()]);
          await syncOnLoginRef.current({ isFreshLogin: true, user: cred.user });
          setCheckpointToast(
            res.isAdmin
              ? `Signed in as ${res.user.email || 'Owner Admin'}.`
              : `Signed in as ${res.user.email || res.user.name || 'Account'}.`
          );
          setTimeout(() => setCheckpointToast(null), 4500);
        }
      })
      .catch(() => {
        // Ignore stale or absent redirect result
      });

    const interval = setInterval(fetchSystemStatus, 15000);
    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'hidden') {
        void pushCloudSnapshotRef.current({ keepalive: true, targetUser: auth.currentUser });
        return;
      }
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        fetchSystemStatus();
        void refreshAuthSession();
        void syncOnLoginRef.current({ isFreshLogin: false, user: auth.currentUser });
      }
    };
    const handlePageHide = () => {
      void pushCloudSnapshotRef.current({ keepalive: true, targetUser: auth.currentUser });
    };
    const handleCloudSyncDirty = () => {
      void pushCloudSnapshotRef.current({ targetUser: auth.currentUser });
    };
    const handleCreditsRefresh = () => {
      refreshCreditWallet();
    };
    const handleCreditsExhausted = (event: Event) => {
      const custom = event as CustomEvent<{ error?: string }>;
      setCreditsExhaustedNotice(
        custom.detail?.error || 'You have run out of AI credits. Redeem a code or submit a top-up request to continue.'
      );
      setIsCreditsModalOpen(true);
      refreshCreditWallet();
    };

    document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('online', handleVisibilityOrOnline);
    window.addEventListener('zaric-cloud-sync-dirty', handleCloudSyncDirty);
    window.addEventListener('zaric-book-updated', handleCloudSyncDirty);
    window.addEventListener('ra-credits-refresh', handleCreditsRefresh);
    window.addEventListener('ra-credits-exhausted', handleCreditsExhausted);

    const unsubAuth = onAuthStateChanged(auth, async user => {
      const prevUid = lastSeenAuthUidRef.current;
      const isFreshFirebaseSignIn = Boolean(user && prevUid === null);
      lastSeenAuthUidRef.current = user ? user.uid : null;

      setFirebaseUser(user);
      if (user && !authStorage.getToken()) {
        try {
          const idToken = await user.getIdToken();
          const res = await api.firebaseLogin({ idToken });
          if (res.isAdmin && res.token) {
            authStorage.setToken(res.token);
          }
        } catch {
          // Non-owner or offline; keep member session
        }
      }
      await Promise.all([refreshAuthSession(), refreshCreditWallet()]);
      if (user) {
        void syncOnLoginRef.current({
          isFreshLogin: isFreshFirebaseSignIn,
          user,
        });
      }
    });
    return () => {
      unsubAuth();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('online', handleVisibilityOrOnline);
      window.removeEventListener('zaric-cloud-sync-dirty', handleCloudSyncDirty);
      window.removeEventListener('zaric-book-updated', handleCloudSyncDirty);
      window.removeEventListener('ra-credits-refresh', handleCreditsRefresh);
      window.removeEventListener('ra-credits-exhausted', handleCreditsExhausted);
    };
  }, []);

  const refreshAuthSession = async () => {
    try {
      const session = await api.getAuthSession();
      if (session.isAdmin && session.sessionToken && !authStorage.getToken()) {
        authStorage.setToken(session.sessionToken);
      }
      const becameAdmin = session.isAdmin && !lastSeenAdminRef.current;
      lastSeenAdminRef.current = session.isAdmin;
      setAuthSession({
        adminConfigured: session.adminConfigured,
        envConfigured: session.envConfigured,
        ownerEmailBound: session.ownerEmailBound,
        ownerEmail: session.ownerEmail ?? null,
        pairedDeviceLabel: session.pairedDeviceLabel,
        isAdmin: session.isAdmin,
      });
      if (becameAdmin) {
        void syncOnLoginRef.current({ isFreshLogin: false, user: auth.currentUser });
      }
    } catch {
      // ignore transient reconnect failure
    }
  };

  const refreshCreditWallet = async () => {
    try {
      const res = await api.getCreditWallet();
      setCreditWallet(res.wallet);
    } catch {
      // ignore transient error
    }
  };

  const handleSignOut = async () => {
    try {
      await pushCloudSnapshotRef.current({ targetUser: auth.currentUser });
    } catch {
      // ignore pre-signout sync error
    }
    try {
      await signOut(auth);
    } catch {
      // ignore if only token session was active
    }
    try {
      await api.logoutAdmin();
    } catch {
      // ignore
    }
    authStorage.clearToken();
    await Promise.all([refreshAuthSession(), refreshCreditWallet()]);
  };

  const fetchInitialData = async () => {
    await Promise.all([
      fetchSystemStatus(),
      fetchConversations(),
      refreshAuthSession(),
      refreshCreditWallet(),
    ]);
  };

  const fetchConversations = async () => {
    try {
      const convRes = await api.getConversations();
      setConversations(convRes.conversations);
      if (convRes.conversations.length > 0) {
        const activeId = currentSessionIdRef.current;
        if (!activeId) {
          setCurrentSession(convRes.conversations[0]);
        } else {
          const matched = convRes.conversations.find(c => c.id === activeId);
          if (matched) {
            setCurrentSession(matched);
          }
        }
      } else {
        const created = await api.createConversation({ title: 'New Conversation' });
        setConversations([created.conversation]);
        setCurrentSession(created.conversation);
      }
    } catch (err) {
      console.warn('Initial conversations temporarily unavailable:', err);
    }
  };

  const fetchSystemStatus = async () => {
    if (
      (typeof document !== 'undefined' && document.visibilityState === 'hidden') ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      return;
    }

    try {
      const status = await api.getStatus();
      setSystemStatus(prev => {
        if (
          prev &&
          prev.status === status.status &&
          prev.activeTaskCount === status.activeTaskCount &&
          prev.hasAccessToken === status.hasAccessToken &&
          prev.searchProvider === status.searchProvider
        ) {
          return prev;
        }
        return status;
      });
    } catch (err) {
      console.warn('Status poll deferred while reconnecting:', err);
    }
  };

  const handleSelectSession = async (id: string) => {
    try {
      const res = await api.getConversation(id);
      setCurrentSession(res.conversation);
      setActiveTab('chat');
    } catch (err: any) {
      setCheckpointToast(`Error loading session: ${err.message}`);
      setTimeout(() => setCheckpointToast(null), 4000);
    }
  };

  const handleNewSession = async () => {
    try {
      const res = await api.createConversation({ title: 'New Conversation' });
      setCurrentSession(res.conversation);
      setConversations(prev => [res.conversation, ...prev.filter(c => c.id !== res.conversation.id)]);
      setActiveTab('chat');
    } catch (err: any) {
      setCheckpointToast(`Error creating session: ${err.message}`);
      setTimeout(() => setCheckpointToast(null), 4000);
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await api.deleteConversation(id);
      const updatedList = conversations.filter(c => c.id !== id);
      setConversations(updatedList);
      if (currentSession?.id === id) {
        if (updatedList.length > 0) {
          handleSelectSession(updatedList[0].id);
        } else {
          handleNewSession();
        }
      }
    } catch (err: any) {
      console.warn('Failed to delete session:', err);
    }
  };

  const handleSaveCheckpoint = async () => {
    if (!currentSession) return;
    setIsSavingCheckpoint(true);
    setCheckpointToast(null);

    try {
      const timestamp = new Date().toISOString();
      const lastMsg = currentSession.messages[currentSession.messages.length - 1];
      const summaryText = lastMsg
        ? `Checkpoint at ${new Date().toLocaleTimeString()} with ${currentSession.messages.length} messages preserved.`
        : 'Session state saved.';

      await api.recordCheckpoint(currentSession.id, {
        lastSavedAt: timestamp,
        summary: summaryText,
      });

      const res = await api.getConversation(currentSession.id);
      setCurrentSession(res.conversation);
      await fetchSystemStatus();

      setCheckpointToast('Session checkpoint saved cleanly.');
      setTimeout(() => setCheckpointToast(null), 3500);
    } catch (err: any) {
      setCheckpointToast(`Checkpoint error: ${err.message}`);
      setTimeout(() => setCheckpointToast(null), 4000);
    } finally {
      setIsSavingCheckpoint(false);
    }
  };

  const executeRaActions = async (actions: RaCommandAction[]): Promise<string> => {
    const confirmations: string[] = [];
    for (const act of actions) {
      switch (act.type) {
        case 'navigate_tab':
          if (act.target === 'ios' && !authSession.isAdmin) {
            setIsAdminModalOpen(true);
            confirmations.push('Owner Admin required for Phone & Self-Sync');
            break;
          }
          navigateToTab(act.target, act.subTab);
          confirmations.push(`Opened ${act.target}${act.subTab ? ` (${act.subTab})` : ''}`);
          break;
        case 'push_phone_update': {
          const syncRes = await api.pushPhoneSync({
            themeColor,
            selfUpdatePrompt: act.prompt || undefined,
            sourceLabel: 'Phone Command',
          });
          if (firebaseUser && firebaseUser.emailVerified) {
            await publishPhoneSyncDoc(firebaseUser, {
              themeColor,
              revision: syncRes.sync.revision,
              lastSummary: syncRes.summary,
              selfUpdatePrompt: act.prompt || undefined,
              sourceLabel: 'Phone Command',
            }).catch(() => {});
          }
          confirmations.push(syncRes.summary);
          break;
        }
        case 'set_theme_color': {
          const safe = normalizeHexColor(act.value);
          handleUserThemeColorChange(safe);
          confirmations.push(`Changed Zaric color to ${safe}`);
          break;
        }
        case 'add_memory':
          await api.addMemory({
            content: act.value,
            category: 'user_fact',
            approved: true,
          });
          confirmations.push(`Saved memory: "${act.value}"`);
          break;
        case 'open_architect':
          setArchitectSeedPrompt(act.prompt);
          setActiveTab('architect');
          confirmations.push(`Opened Self-Update Forge`);
          break;
        case 'new_chat':
          await handleNewSession();
          confirmations.push('Started new chat');
          break;
        case 'save_checkpoint':
          await handleSaveCheckpoint();
          confirmations.push('Saved session checkpoint');
          break;
        case 'open_voice':
          setActiveTab('chat');
          setAutoOpenVoice(true);
          confirmations.push('Opened Voice Mode');
          break;
        case 'open_credits':
          setCreditsExhaustedNotice(null);
          setIsCreditsModalOpen(true);
          confirmations.push('Opened Credits & Monetization');
          break;
        case 'open_auth':
          setIsAdminModalOpen(true);
          confirmations.push('Opened Sign In & Admin');
          break;
        case 'toggle_sidebar':
          setIsSidebarOpen(prev => !prev);
          confirmations.push('Toggled navigation sidebar');
          break;
        case 'publish_book': {
          navigateToTab('saga', 'reader');
          if (act.format === 'epub') {
            const epubOut = await api.publishBookEpub();
            confirmations.push(
              `Published eBook "${epubOut.filename}" (${epubOut.chaptersCount} chapters, ${epubOut.imagesCount} images)`
            );
          } else if (act.format === 'pdf') {
            const pdfOut = await api.publishBookPdf();
            confirmations.push(
              `Published Bookstore PDF "${pdfOut.filename}" (${pdfOut.pagesCount} pages, ${pdfOut.chaptersCount} chapters)`
            );
          } else {
            setSagaReaderTrigger({ kind: 'open_publish', nonce: Date.now() });
            confirmations.push('Opened Bookstore Publish Studio (.epub & .pdf)');
          }
          break;
        }
        case 'illustrate_book':
          navigateToTab('saga', 'reader');
          setSagaReaderTrigger({
            kind: 'illustrate_all',
            nonce: Date.now(),
            chapterNumber: act.chapterNumber,
          });
          confirmations.push(
            act.chapterNumber
              ? `Opened Book Reader to make pictures for Chapter ${act.chapterNumber}`
              : 'Opened Book Reader to make chapter pictures'
          );
          break;
        case 'ask_chat':
          if (act.prompt) setChatSeedPrompt(act.prompt);
          setActiveTab('chat');
          confirmations.push(`Switched to Chat`);
          break;
      }
    }
    const summary = confirmations.join(' · ') || 'Command executed.';
    setCheckpointToast(summary);
    setTimeout(() => setCheckpointToast(null), 4000);
    return summary;
  };

  const handleExecuteCommand = async (
    rawCommand: string,
    allowAiFallback = true
  ): Promise<{ ok: boolean; message: string }> => {
    const localActions = tryParseLocalCommands(rawCommand);
    if (localActions && localActions.length > 0) {
      const msg = await executeRaActions(localActions);
      return { ok: true, message: msg };
    }
    if (!allowAiFallback) {
      return { ok: false, message: 'No direct local command matched.' };
    }
    const aiRes = await api.interpretCommand(rawCommand);
    const aiActions = (aiRes.actions || []).filter(a => a && typeof a.type === 'string') as RaCommandAction[];
    if (aiActions.length === 0) {
      return { ok: false, message: aiRes.explanation || 'Could not map command to an action.' };
    }
    const msg = await executeRaActions(aiActions);
    return { ok: true, message: aiRes.explanation ? `${aiRes.explanation} (${msg})` : msg };
  };

  const hideAppChrome = activeTab === 'saga' && isSagaFocusMode;

  return (
    <div
      style={{ height: 'var(--app-height, 100dvh)' }}
      className="flex w-full min-h-[200px] overflow-hidden bg-[#07070b] text-zinc-100 font-sans"
    >
      {!hideAppChrome && (
        <Sidebar
          isOpen={isSidebarOpen}
          onToggle={() => setIsSidebarOpen(prev => !prev)}
          activeTab={activeTab}
          onTabChange={tab => {
            setActiveTab(tab);
            if (window.innerWidth < 1024) {
              setIsSidebarOpen(false);
            }
          }}
          conversations={conversations}
          currentSessionId={currentSession?.id || null}
          onSelectSession={handleSelectSession}
          onNewChat={handleNewSession}
          onDeleteSession={handleDeleteSession}
          status={systemStatus}
          isAdmin={authSession.isAdmin}
          firebaseUser={firebaseUser}
          creditsWallet={creditWallet}
          onOpenAdminModal={() => setIsAdminModalOpen(true)}
          onOpenCreditsModal={() => {
            setCreditsExhaustedNotice(null);
            setIsCreditsModalOpen(true);
          }}
          onOpenCommandBar={() => setIsCommandBarOpen(true)}
        />
      )}

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[#08080c]">
        {!hideAppChrome && (
          <Header
            activeTab={activeTab}
            onTabChange={setActiveTab}
            status={systemStatus}
            onCheckpoint={handleSaveCheckpoint}
            isSavingCheckpoint={isSavingCheckpoint}
            onNewChat={handleNewSession}
            onToggleSidebar={() => setIsSidebarOpen(prev => !prev)}
            isSidebarOpen={isSidebarOpen}
            isAdmin={authSession.isAdmin}
            adminConfigured={authSession.adminConfigured}
            firebaseUser={firebaseUser}
            onOpenAdminModal={() => setIsAdminModalOpen(true)}
            creditsWallet={creditWallet}
            onOpenCreditsModal={() => {
              setCreditsExhaustedNotice(null);
              setIsCreditsModalOpen(true);
            }}
            onOpenCommandBar={() => setIsCommandBarOpen(true)}
            onOpenBridgeSettings={() => navigateToTab('mind', 'father')}
          />
        )}

        {(phoneSelfUpdate.pendingReloadNotice || checkpointToast) && (
          <div
            aria-live="polite"
            className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-50 w-[min(92vw,34rem)] flex flex-col gap-2 pointer-events-none"
          >
            {phoneSelfUpdate.pendingReloadNotice && (
              <div
                key={phoneSelfUpdate.pendingReloadNotice}
                className="toast-slide-in pointer-events-auto rounded-xl border border-emerald-500/45 bg-[#091813]/95 backdrop-blur-md shadow-2xl px-4 py-2.5 text-xs text-emerald-100 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">{phoneSelfUpdate.pendingReloadNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={phoneSelfUpdate.applyPendingReload}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-[11px] shrink-0 transition cursor-pointer"
                >
                  Reload
                </button>
              </div>
            )}

            {checkpointToast && (
              <div
                key={checkpointToast}
                className="toast-slide-in pointer-events-auto rounded-xl border border-amber-500/45 bg-[#161209]/95 backdrop-blur-md shadow-2xl px-4 py-2.5 text-xs text-amber-100 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="leading-snug">{checkpointToast}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckpointToast(null)}
                  className="p-1 rounded-lg text-amber-300/70 hover:text-amber-100 hover:bg-amber-500/15 shrink-0 transition cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        <main
          className={`flex-1 min-h-0 flex flex-col overflow-x-hidden ${
            activeTab === 'architect'
              ? 'overflow-y-auto overscroll-contain'
              : 'overflow-hidden'
          }`}
        >
          <div
            key={activeTab}
            className={`tab-fade-panel flex flex-col ${
              activeTab === 'architect' ? 'flex-1' : 'flex-1 min-h-0 overflow-hidden'
            }`}
          >
            {activeTab === 'chat' && (
              <ChatView
                currentSession={currentSession}
                onSessionUpdated={updated => {
                  setCurrentSession(updated);
                  setConversations(prev =>
                    prev.map(c => (c.id === updated.id ? updated : c))
                  );
                  scheduleCloudSave();
                }}
                onRefreshData={() => {
                  fetchSystemStatus();
                  fetchConversations();
                  scheduleCloudSave();
                }}
                onNavigateTab={tab => navigateToTab(tab)}
                onNewChat={handleNewSession}
                autoOpenVoice={autoOpenVoice}
                onAutoVoiceHandled={() => setAutoOpenVoice(false)}
                seedPrompt={chatSeedPrompt}
                onSeedPromptHandled={() => setChatSeedPrompt(null)}
                onExecuteCommand={rawText => handleExecuteCommand(rawText, false)}
                onExecuteActions={actions => executeRaActions(actions as RaCommandAction[])}
              />
            )}

            {activeTab === 'saga' && (
              <SagaStudioView
                subTab={sagaSubTab}
                onSubTabChange={setSagaSubTab}
                isAdmin={authSession.isAdmin}
                onRequireAdmin={() => setIsAdminModalOpen(true)}
                externalReaderTrigger={sagaReaderTrigger}
                isFocusMode={isSagaFocusMode}
                onFocusModeChange={setIsSagaFocusMode}
                onDiscussInChat={prompt => {
                  setChatSeedPrompt(prompt);
                  setActiveTab('chat');
                }}
              />
            )}

            {activeTab === 'mind' && (
              <MindStudioView
                subTab={mindSubTab}
                onSubTabChange={setMindSubTab}
                isAdmin={authSession.isAdmin}
                onIdentityUpdated={() => {
                  void fetchSystemStatus();
                  scheduleCloudSave();
                }}
              />
            )}

            {activeTab === 'ios' && (
              <IosSiriStudio
                isAdmin={authSession.isAdmin}
                firebaseUser={firebaseUser}
                themeColor={themeColor}
                autoApplyPhoneUpdates={phoneSelfUpdate.autoApplyUpdates}
                onToggleAutoApplyPhoneUpdates={phoneSelfUpdate.setAutoApplyUpdates}
                phoneSyncState={phoneSelfUpdate.syncState}
                onOpenSignIn={() => setIsAdminModalOpen(true)}
                onLaunchVoice={() => {
                  setAutoOpenVoice(true);
                  setActiveTab('chat');
                }}
              />
            )}

            {activeTab === 'architect' && (
              <SelfArchitectView
                isAdmin={authSession.isAdmin}
                onRequireAdmin={() => setIsAdminModalOpen(true)}
                initialPrompt={architectSeedPrompt}
                phoneSyncState={phoneSelfUpdate.syncState}
                onOpenPhoneSync={() => setActiveTab('ios')}
              />
            )}

            {activeTab === 'system' && (
              <SystemSettingsView
                subTab={systemSubTab}
                onSubTabChange={setSystemSubTab}
                isAdmin={authSession.isAdmin}
                adminConfigured={authSession.adminConfigured}
                envConfigured={authSession.envConfigured}
                firebaseUser={firebaseUser}
                onAuthChanged={async () => {
                  await refreshAuthSession();
                  await phoneSelfUpdate.syncAndUpdateOnLogin({
                    isFreshLogin: true,
                    user: auth.currentUser,
                  });
                }}
                onOpenSignInModal={() => setIsAdminModalOpen(true)}
                themeColor={themeColor}
                onChangeThemeColor={handleUserThemeColorChange}
              />
            )}
          </div>
        </main>

        {/* Mobile Bottom Navigation Bar */}
        {!isKeyboardOpen && !hideAppChrome && (
          <nav className="lg:hidden bg-[#0a0a10] border-t border-[#1f1f2e] px-1 py-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] flex items-center justify-around z-30 shrink-0">
            <button
              onClick={() => {
                setActiveTab('chat');
                setIsSidebarOpen(false);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium transition cursor-pointer ${
                activeTab === 'chat' ? 'text-amber-400 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Chat</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('saga');
                setIsSidebarOpen(false);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium transition cursor-pointer ${
                activeTab === 'saga' ? 'text-amber-400 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Book One</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('mind');
                setIsSidebarOpen(false);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium transition cursor-pointer ${
                activeTab === 'mind' ? 'text-amber-400 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Brain className="w-4 h-4" />
              <span>Mind</span>
            </button>

            <button
              onClick={() => {
                setActiveTab('ios');
                setIsSidebarOpen(false);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium transition cursor-pointer ${
                activeTab === 'ios' ? 'text-amber-400 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Phone</span>
            </button>

            {authSession.isAdmin ? (
              <button
                onClick={() => {
                  setActiveTab('architect');
                  setIsSidebarOpen(false);
                }}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium transition cursor-pointer ${
                  activeTab === 'architect' ? 'text-amber-400 font-semibold' : 'text-amber-300/90 hover:text-amber-200'
                }`}
              >
                <Wrench className="w-4 h-4" />
                <span>Self-Mod</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setIsSidebarOpen(false);
                  setIsAdminModalOpen(true);
                }}
                className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-semibold text-amber-300 hover:text-amber-200 transition cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            )}

            <button
              onClick={() => setIsSidebarOpen(prev => !prev)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-xl text-[10px] font-medium transition cursor-pointer ${
                isSidebarOpen ? 'text-amber-400 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MenuIcon className="w-4 h-4" />
              <span>Menu</span>
            </button>
          </nav>
        )}
      </div>
      <AdminAuthModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        adminConfigured={authSession.adminConfigured}
        envConfigured={authSession.envConfigured}
        ownerEmailBound={authSession.ownerEmailBound}
        ownerEmail={authSession.ownerEmail}
        pairedDeviceLabel={authSession.pairedDeviceLabel}
        isAdmin={authSession.isAdmin}
        firebaseUser={firebaseUser}
        onOpenIosSetup={
          authSession.isAdmin
            ? () => {
                setIsAdminModalOpen(false);
                setActiveTab('ios');
              }
            : undefined
        }
        onAuthChanged={async () => {
          await Promise.all([refreshAuthSession(), refreshCreditWallet()]);
          await phoneSelfUpdate.syncAndUpdateOnLogin({
            isFreshLogin: true,
            user: auth.currentUser,
          });
        }}
        onSignOut={handleSignOut}
      />
      <CreditsModal
        isOpen={isCreditsModalOpen}
        onClose={() => {
          setIsCreditsModalOpen(false);
          setCreditsExhaustedNotice(null);
        }}
        wallet={creditWallet}
        isAdmin={authSession.isAdmin}
        exhaustedNotice={creditsExhaustedNotice}
        onWalletUpdated={w => setCreditWallet(w)}
        onOpenSignIn={() => {
          setIsCreditsModalOpen(false);
          setIsAdminModalOpen(true);
        }}
      />
      <CommandBarModal
        isOpen={isCommandBarOpen}
        onClose={() => setIsCommandBarOpen(false)}
        onExecuteInput={raw => handleExecuteCommand(raw, true)}
      />
      <OfflineIndicator />
    </div>
  );
}

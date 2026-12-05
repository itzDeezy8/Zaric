import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  X,
  LogOut,
  AlertCircle,
  CheckCircle2,
  Mail,
  UserCheck,
  Info,
  Smartphone,
  RefreshCw,
} from 'lucide-react';
import { api, authStorage } from '../api.js';
import {
  auth,
  authPersistenceReady,
  googleAuthProvider,
  appleAuthProvider,
  facebookAuthProvider,
  isStandalonePwa,
  signInWithPopup,
  signInWithRedirect,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  syncFirebaseUserProfile,
  User,
} from '../lib/firebase.js';

interface AdminAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminConfigured: boolean;
  envConfigured: boolean;
  ownerEmailBound?: boolean;
  ownerEmail?: string | null;
  pairedDeviceLabel?: string;
  isAdmin: boolean;
  firebaseUser?: User | null;
  onOpenIosSetup?: () => void;
  onAuthChanged: () => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
}

type ModalTab = 'account' | 'admin_key';
type EmailMode = 'signin' | 'signup' | 'reset';

function mapFirebaseAuthError(err: any, providerLabel: string): string {
  const code = String(err?.code || '');
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return `${providerLabel} sign-in popup closed before finishing (${code}). If using an embedded preview, try allowing popups or opening the app URL directly in a browser tab.`;
  }
  if (code === 'auth/popup-blocked') {
    return `Browser blocked the ${providerLabel} sign-in popup (${code}). Allow popups for this site or open the app URL in its own browser tab.`;
  }
  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return `${providerLabel} sign-in is not enabled yet in Firebase Console → Authentication → Sign-in method for project knotted-aura-g0z9n (${code}).`;
  }
  if (code === 'auth/unauthorized-domain') {
    return `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'preview'}) is not in Firebase Console → Authentication → Settings → Authorized domains (${code}).`;
  }
  if (code === 'auth/internal-error' || code === 'auth/network-request-failed') {
    return `${providerLabel} popup could not complete inside this frame/network (${code}). Try opening the app in a full browser tab or check third-party cookies.`;
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email under another sign-in provider. Sign in with your original provider first.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to Sign In.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters.';
  }
  return `${err?.message || `Could not complete ${providerLabel} authentication.`}${code ? ` (${code})` : ''}`;
}

function getReadableProviderName(user?: User | null): string {
  const providerId = user?.providerData?.[0]?.providerId || '';
  if (providerId.includes('google')) return 'Google';
  if (providerId.includes('apple')) return 'Apple';
  if (providerId.includes('facebook')) return 'Facebook';
  if (providerId === 'password') return 'Email & Password';
  return 'Firebase Account';
}

export const AdminAuthModal: React.FC<AdminAuthModalProps> = ({
  isOpen,
  onClose,
  adminConfigured,
  envConfigured,
  ownerEmailBound,
  ownerEmail,
  pairedDeviceLabel,
  isAdmin,
  firebaseUser,
  onOpenIosSetup,
  onAuthChanged,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('account');
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');

  // Account + Email auth state
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Optional Admin secret linking during social/email login
  const [includeAdminKey, setIncludeAdminKey] = useState(false);
  const [accountAdminKey, setAccountAdminKey] = useState('');
  const [linkAsOwner, setLinkAsOwner] = useState(true);

  // Elevate an already signed-in Firebase user
  const [elevateKeyInput, setElevateKeyInput] = useState('');
  const [elevateBindOwner, setElevateBindOwner] = useState(true);

  // Direct Admin Secret Key tab state
  const [secretInput, setSecretInput] = useState('');
  const [confirmInput, setConfirmInput] = useState('');
  const [newKeyInput, setNewKeyInput] = useState('');
  const [keyEmailInput, setKeyEmailInput] = useState(ownerEmail || '');
  const [ownerEmailEditInput, setOwnerEmailEditInput] = useState(ownerEmail || '');
  const [showKey, setShowKey] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const alertRef = useRef<HTMLDivElement | null>(null);

  const standaloneMode = isStandalonePwa();
  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    if (ownerEmail) {
      setOwnerEmailEditInput(ownerEmail);
      if (!keyEmailInput) setKeyEmailInput(ownerEmail);
    }
  }, [ownerEmail]);

  useEffect(() => {
    if ((error || successMsg) && alertRef.current) {
      alertRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [error, successMsg]);

  if (!isOpen) return null;

  const completeFirebaseSession = async (
    user: User,
    adminSecretOverride?: string,
    bindOwnerOverride?: boolean
  ) => {
    void syncFirebaseUserProfile(user);
    const idToken = await user.getIdToken();
    const res = await api.firebaseLogin({
      idToken,
      adminSecretKey: adminSecretOverride?.trim() || undefined,
      linkAsOwner: bindOwnerOverride,
    });

    if (res.isAdmin && res.token) {
      authStorage.setToken(res.token);
      setSuccessMsg(
        `Signed in as ${res.user.email || res.user.name || 'Owner'} with full Owner Admin privileges.`
      );
    } else {
      setSuccessMsg(
        `Signed in as ${res.user.email || res.user.name || 'Member'}.`
      );
    }

    await onAuthChanged();
  };

  const handleSocialLogin = async (providerType: 'google' | 'apple' | 'facebook') => {
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    const label =
      providerType === 'google' ? 'Google' : providerType === 'apple' ? 'Apple' : 'Facebook';
    const provider =
      providerType === 'google'
        ? googleAuthProvider
        : providerType === 'apple'
        ? appleAuthProvider
        : facebookAuthProvider;

    try {
      await authPersistenceReady;
      if (standaloneMode && !inIframe) {
        await signInWithRedirect(auth, provider);
        return;
      }

      try {
        const cred = await signInWithPopup(auth, provider);
        await completeFirebaseSession(
          cred.user,
          includeAdminKey ? accountAdminKey : undefined,
          linkAsOwner
        );
        setAccountAdminKey('');
        if (includeAdminKey || !adminConfigured) {
          setTimeout(() => onClose(), 900);
        }
      } catch (popupErr: any) {
        const code = String(popupErr?.code || '');
        const shouldRedirectFallback =
          !inIframe &&
          (code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment' ||
            code === 'auth/internal-error');
        if (shouldRedirectFallback) {
          await signInWithRedirect(auth, provider);
          return;
        }
        throw popupErr;
      }
    } catch (err: any) {
      setError(mapFirebaseAuthError(err, label));
    } finally {
      setBusy(false);
    }
  };

  const handleDirectEmailPlusKeyLogin = async (email: string, secretKey: string, bindOwner: boolean) => {
    const res = await api.loginAdmin(secretKey, { email, bindAsOwner: bindOwner });
    authStorage.setToken(res.token);
    setPasswordInput('');
    setAccountAdminKey('');
    setSuccessMsg(
      res.ownerEmail
        ? `Signed in & bound ${res.ownerEmail} as Owner Admin.`
        : 'Signed in as Owner Admin.'
    );
    await onAuthChanged();
    setTimeout(() => onClose(), 850);
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const email = emailInput.trim();
    if (!email) {
      setError('Enter your email address.');
      return;
    }

    setBusy(true);
    try {
      await authPersistenceReady;
      if (emailMode === 'reset') {
        await sendPasswordResetEmail(auth, email);
        setSuccessMsg(`Password reset link sent to ${email}.`);
        setEmailMode('signin');
        return;
      }

      const trimmedAdminKey = includeAdminKey ? accountAdminKey.trim() : '';

      // If user left password blank or short ONLY because they want direct Email + Admin Key login
      if (trimmedAdminKey && !passwordInput) {
        await handleDirectEmailPlusKeyLogin(email, trimmedAdminKey, linkAsOwner);
        return;
      }

      if (passwordInput.length < 6) {
        setError('Password must be at least 6 characters.');
        setBusy(false);
        return;
      }

      try {
        if (emailMode === 'signup') {
          const cred = await createUserWithEmailAndPassword(auth, email, passwordInput);
          if (displayNameInput.trim()) {
            await updateProfile(cred.user, { displayName: displayNameInput.trim() }).catch(() => {});
          }
          void sendEmailVerification(cred.user).catch(() => {});
          await completeFirebaseSession(
            cred.user,
            trimmedAdminKey || undefined,
            linkAsOwner
          );
          if (trimmedAdminKey) {
            setTimeout(() => onClose(), 900);
          }
        } else {
          const cred = await signInWithEmailAndPassword(auth, email, passwordInput);
          await completeFirebaseSession(
            cred.user,
            trimmedAdminKey || undefined,
            linkAsOwner
          );
          if (trimmedAdminKey || authStorage.isAuthenticated()) {
            setTimeout(() => onClose(), 900);
          }
        }
        setPasswordInput('');
        setAccountAdminKey('');
      } catch (fbErr: any) {
        const code = String(fbErr?.code || '');
        if (
          (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') &&
          trimmedAdminKey
        ) {
          // Firebase Email/Password isn't enabled in Console, but user supplied a valid Admin Secret Key
          await handleDirectEmailPlusKeyLogin(email, trimmedAdminKey, linkAsOwner);
          return;
        }
        throw fbErr;
      }
    } catch (err: any) {
      setError(mapFirebaseAuthError(err, 'Email & Password'));
    } finally {
      setBusy(false);
    }
  };

  const handleSendVerificationEmail = async () => {
    if (!firebaseUser) return;
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      await sendEmailVerification(firebaseUser);
      setSuccessMsg(`Verification link sent to ${firebaseUser.email || 'your email'}. Open the link, then tap Refresh.`);
    } catch (err: any) {
      setError(err?.message || 'Could not send verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshFirebaseUser = async () => {
    if (!firebaseUser) return;
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      await firebaseUser.reload();
      await completeFirebaseSession(firebaseUser);
      await onAuthChanged();
    } catch (err: any) {
      setError(err?.message || 'Could not refresh account status.');
    } finally {
      setBusy(false);
    }
  };

  const handleElevateSignedInUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    setSuccessMsg(null);
    const clean = elevateKeyInput.trim();
    if (!clean) {
      setError('Enter your Admin Secret Key to unlock full owner controls.');
      return;
    }
    setBusy(true);
    try {
      await completeFirebaseSession(firebaseUser, clean, elevateBindOwner);
      setElevateKeyInput('');
    } catch (err: any) {
      setError(err?.message || 'Could not verify Admin Secret Key.');
    } finally {
      setBusy(false);
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const clean = secretInput.trim();
    if (clean.length < 6) {
      setError('Choose a personal Admin Secret Key of at least 6 characters.');
      return;
    }
    if (clean !== confirmInput.trim()) {
      setError('Secret keys do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.bootstrapAdmin(clean);
      authStorage.setToken(res.token);
      setSecretInput('');
      setConfirmInput('');
      setSuccessMsg('Admin Secret Key saved cleanly. Full Owner Admin access unlocked.');
      await onAuthChanged();
      setTimeout(() => onClose(), 800);
    } catch (err: any) {
      setError(err?.message || 'Could not claim Admin Secret Key.');
    } finally {
      setBusy(false);
    }
  };

  const handleKeyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const clean = secretInput.trim();
    if (!clean) {
      setError('Enter your Admin Secret Key to sign in.');
      return;
    }

    setBusy(true);
    try {
      const cleanEmail = keyEmailInput.trim().toLowerCase();
      const res = await api.loginAdmin(clean, {
        email: cleanEmail || undefined,
        bindAsOwner: Boolean(cleanEmail),
      });
      authStorage.setToken(res.token);
      setSecretInput('');
      setSuccessMsg(
        res.ownerEmail
          ? `Admin unlocked & bound to ${res.ownerEmail}.`
          : 'Admin access verified and unlocked.'
      );
      await onAuthChanged();
      setTimeout(() => onClose(), 700);
    } catch (err: any) {
      setError(err?.message || 'Invalid Admin Secret Key.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOwnerEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const cleanEmail = ownerEmailEditInput.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.bindOwnerEmail(cleanEmail);
      if (res.token) {
        authStorage.setToken(res.token);
      }
      setSuccessMsg(res.message);
      await onAuthChanged();
    } catch (err: any) {
      setError(err?.message || 'Could not bind Owner Email.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const clean = newKeyInput.trim();
    if (clean.length < 6) {
      setError('New Admin Secret Key must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.setToken(clean);
      if (res.token) {
        authStorage.setToken(res.token);
      }
      setNewKeyInput('');
      setSuccessMsg('Admin Secret Key rotated and session refreshed.');
      await onAuthChanged();
    } catch (err: any) {
      setError(err?.message || 'Could not update Admin Secret Key.');
    } finally {
      setBusy(false);
    }
  };

  const handleLockAdminOnly = async () => {
    authStorage.clearToken();
    setSecretInput('');
    setNewKeyInput('');
    setError(null);
    setSuccessMsg('Admin privileges locked.');
    await onAuthChanged();
  };

  const handleFullSignOut = async () => {
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await onSignOut();
      setSuccessMsg('Signed out cleanly.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#05050a]/90 flex items-start sm:items-center justify-center p-3 sm:p-4 pt-4 pb-24 overflow-y-auto overscroll-contain">
      <div className="bg-[#111118] border border-[#2a2a3b] rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#222232]">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-xl border ${
                isAdmin
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-500/35 text-amber-300'
              }`}
            >
              {isAdmin ? (
                <ShieldCheck className="w-5 h-5" />
              ) : firebaseUser ? (
                <UserCheck className="w-5 h-5" />
              ) : (
                <KeyRound className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                {isAdmin
                  ? 'Owner Admin Mode Active'
                  : firebaseUser
                  ? 'Signed-in Account'
                  : 'Sign In & Admin Access'}
              </h3>
              <p className="text-[11px] text-zinc-400">
                {isAdmin
                  ? 'Unlimited system control, workspace writes, key changes & watchlist edits.'
                  : 'Sign in with Google, Apple, Facebook, Email, or your Admin Secret Key.'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-[#1a1a26] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two Top Tabs */}
        <div className="grid grid-cols-2 gap-1.5 bg-[#09090e] p-1 rounded-xl border border-[#222232]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('account');
              setError(null);
              setSuccessMsg(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-medium transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'account'
                ? 'bg-[#1a1a28] text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Sign In / Account</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('admin_key');
              setError(null);
              setSuccessMsg(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-medium transition cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'admin_key'
                ? 'bg-[#1a1a28] text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Admin Secret Key</span>
          </button>
        </div>

        <div ref={alertRef} className="space-y-2">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-red-950/50 border border-red-800/80 px-3 py-2.5 text-xs text-red-200 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-950/50 border border-emerald-800/80 px-3 py-2.5 text-xs text-emerald-200 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>

        {/* TAB 1: SOCIAL + EMAIL SIGN IN */}
        {activeTab === 'account' ? (
          firebaseUser ? (
            <div className="space-y-4">
              {/* Signed-in User Card */}
              <div className="rounded-xl bg-[#0a0a10] border border-[#242436] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-zinc-100 truncate">
                      {firebaseUser.displayName || firebaseUser.email || 'Authenticated User'}
                    </div>
                    {firebaseUser.email && (
                      <div className="text-[11px] text-zinc-400 truncate">
                        {firebaseUser.email}
                      </div>
                    )}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 border ${
                      isAdmin
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-zinc-800 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    {isAdmin ? 'Owner Admin' : 'Member'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-400 pt-1 border-t border-[#1d1d2b]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>Provider: {getReadableProviderName(firebaseUser)}</span>
                    <span>·</span>
                    <span className={firebaseUser.emailVerified ? 'text-emerald-400' : 'text-amber-300'}>
                      {firebaseUser.emailVerified ? 'Email verified' : 'Email not verified'}
                    </span>
                  </div>
                  {!firebaseUser.emailVerified && firebaseUser.email && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSendVerificationEmail}
                        disabled={busy}
                        className="text-amber-300 hover:underline font-medium cursor-pointer"
                      >
                        Send Verify Link
                      </button>
                      <button
                        type="button"
                        onClick={handleRefreshFirebaseUser}
                        disabled={busy}
                        className="text-zinc-300 hover:text-white inline-flex items-center gap-0.5 cursor-pointer"
                        title="Refresh verification status"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {!isAdmin && (
                <form
                  onSubmit={handleElevateSignedInUser}
                  className="rounded-xl bg-[#09090e] border border-amber-500/25 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Unlock &amp; Link Owner Admin Access</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    Enter your Admin Secret Key to unlock unlimited admin powers and bind this email as the Main Owner account.
                  </p>
                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={elevateKeyInput}
                      onChange={e => setElevateKeyInput(e.target.value)}
                      placeholder="Enter Admin Secret Key..."
                      className="w-full bg-[#111118] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3 py-2 pr-9 text-[16px] sm:text-xs text-white font-mono outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey(v => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {firebaseUser.email && (
                    <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={elevateBindOwner}
                        onChange={e => setElevateBindOwner(e.target.checked)}
                        className="accent-amber-500"
                      />
                      <span>Bind {firebaseUser.email} as Owner account</span>
                    </label>
                  )}
                  <button
                    type="submit"
                    disabled={busy || !elevateKeyInput.trim()}
                    className="w-full min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-semibold transition cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Unlock Owner Admin'}
                  </button>
                </form>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[#222232]">
                <button
                  type="button"
                  onClick={handleFullSignOut}
                  disabled={busy}
                  className="min-h-[40px] flex items-center gap-1.5 px-3.5 rounded-xl bg-red-950/40 hover:bg-red-900/50 border border-red-800/50 text-red-300 text-xs font-medium cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {standaloneMode && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200 leading-relaxed">
                  <strong>Home Screen App Mode:</strong> Safari logins stay separate from iOS Home Screen apps. Sign in once here with Google redirect, Email + Admin Key, or install a <strong>Signed Owner Profile</strong> from iPhone Setup.
                </div>
              )}
              {/* OAuth Provider Buttons */}
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSocialLogin('google')}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2.5 rounded-xl bg-white hover:bg-zinc-100 text-zinc-900 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.5 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.14H1.02v3.14C3.04 21.18 7.21 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.03 14.03A7.22 7.22 0 0 1 4.65 12c0-.71.13-1.4.38-2.03V6.83H1.02A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.02 5.17l4.01-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.83c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.82 1.02 6.83l4.01 3.14c.98-2.95 3.73-5.14 6.97-5.14Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSocialLogin('apple')}
                    className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#060609] hover:bg-[#161620] border border-[#2d2d40] text-zinc-100 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                    </svg>
                    <span>Apple</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSocialLogin('facebook')}
                    className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#1877F2]/90 hover:bg-[#1877F2] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.971H15.83c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
                    </svg>
                    <span>Facebook</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[10px] text-zinc-500 uppercase tracking-wider">
                <div className="h-px flex-1 bg-[#222232]" />
                <span>or email &amp; password</span>
                <div className="h-px flex-1 bg-[#222232]" />
              </div>

              {/* Email & Password Form */}
              <form onSubmit={handleEmailAuth} className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEmailMode('signin')}
                      className={`font-medium cursor-pointer ${
                        emailMode === 'signin' ? 'text-amber-400 underline' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Sign In
                    </button>
                    <span className="text-zinc-600">·</span>
                    <button
                      type="button"
                      onClick={() => setEmailMode('signup')}
                      className={`font-medium cursor-pointer ${
                        emailMode === 'signup' ? 'text-amber-400 underline' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmailMode(emailMode === 'reset' ? 'signin' : 'reset')}
                    className="text-zinc-400 hover:text-amber-300 cursor-pointer"
                  >
                    {emailMode === 'reset' ? 'Back to Sign In' : 'Forgot password?'}
                  </button>
                </div>

                {emailMode === 'signup' && (
                  <input
                    type="text"
                    value={displayNameInput}
                    onChange={e => setDisplayNameInput(e.target.value)}
                    placeholder="Display name (optional)"
                    className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3.5 py-2.5 text-[16px] sm:text-xs text-white outline-none"
                  />
                )}

                <input
                  type="email"
                  value={emailInput}
                  onChange={e => setEmailInput(e.target.value)}
                  placeholder="Email address..."
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3.5 py-2.5 text-[16px] sm:text-xs text-white outline-none"
                />

                {emailMode !== 'reset' && (
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={e => setPasswordInput(e.target.value)}
                      placeholder={
                        includeAdminKey
                          ? 'Password (optional if using Admin Secret Key)...'
                          : 'Password (min 6 characters)...'
                      }
                      required={!includeAdminKey}
                      className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3.5 py-2.5 pr-10 text-[16px] sm:text-xs text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(v => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                )}

                {/* Optional Admin Secret Key elevation during login */}
                {emailMode !== 'reset' && (
                  <div className="rounded-xl bg-[#09090e] border border-[#222232] p-2.5 space-y-2">
                    <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeAdminKey}
                        onChange={e => setIncludeAdminKey(e.target.checked)}
                        className="accent-amber-500"
                      />
                      <span>Also enter Admin Secret Key (works directly on Home Screen)</span>
                    </label>

                    {includeAdminKey && (
                      <div className="space-y-2 pt-1">
                        <input
                          type={showKey ? 'text' : 'password'}
                          value={accountAdminKey}
                          onChange={e => setAccountAdminKey(e.target.value)}
                          placeholder="Enter Admin Secret Key..."
                          autoCapitalize="none"
                          autoCorrect="off"
                          className="w-full bg-[#111118] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-2 text-[16px] sm:text-xs text-white font-mono outline-none"
                        />
                        <label className="flex items-center gap-2 text-[10px] text-zinc-400 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={linkAsOwner}
                            onChange={e => setLinkAsOwner(e.target.checked)}
                            className="accent-amber-500"
                          />
                          <span>Bind this email as Main Owner Admin</span>
                        </label>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-semibold transition cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>
                    {busy
                      ? 'Working...'
                      : emailMode === 'signup'
                      ? 'Create Account & Sign In'
                      : emailMode === 'reset'
                      ? 'Send Password Reset Email'
                      : 'Sign In with Email'}
                  </span>
                </button>
              </form>

              <div className="flex items-start gap-2 rounded-xl bg-[#09090e] border border-[#1f1f2d] px-3 py-2 text-[10px] text-zinc-400 leading-relaxed">
                <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p>
                    Google sign-in is active. To enable Apple, Facebook, or Email/Password, toggle them on in Firebase Console → Authentication → Sign-in method (<code className="text-zinc-300">knotted-aura-g0z9n</code>).
                  </p>
                  {typeof window !== 'undefined' && window.self !== window.top && (
                    <p>
                      If the preview iframe blocks the Google popup,{' '}
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-amber-300 underline hover:text-amber-200 font-medium"
                      >
                        open this app in its own browser tab
                      </a>{' '}
                      to sign in.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )
        ) : /* TAB 2: DIRECT ADMIN SECRET KEY */
        isAdmin ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#0a0a10] border border-emerald-900/40 p-3.5 text-xs text-zinc-300 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Status</span>
                <span className="text-emerald-300 font-semibold">
                  {pairedDeviceLabel ? `Signed Profile (${pairedDeviceLabel})` : 'Unlimited Admin Unlocked'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Verification</span>
                <span className="text-zinc-200 font-mono text-[11px]">
                  {envConfigured ? 'Server Env Secret' : 'Server Scrypt Hash'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Bound Owner Email</span>
                <span className="text-zinc-200 text-[11px] truncate">
                  {ownerEmail || (ownerEmailBound ? 'Linked' : 'Not bound')}
                </span>
              </div>
            </div>

            {/* Add / Update Owner Email directly */}
            <form onSubmit={handleSaveOwnerEmail} className="space-y-2 pt-1 border-t border-[#222232]">
              <label className="block text-[11px] font-medium text-zinc-300">
                {ownerEmailBound ? 'Update Bound Owner Email' : 'Add Your Owner Email (for Google/Email auto-admin)'}
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={ownerEmailEditInput}
                  onChange={e => setOwnerEmailEditInput(e.target.value)}
                  placeholder="dieseldeezy8@gmail.com"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="flex-1 bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3 py-2 text-[16px] sm:text-xs text-white outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !ownerEmailEditInput.trim()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-semibold cursor-pointer shrink-0"
                >
                  Save Email
                </button>
              </div>
            </form>

            {onOpenIosSetup && (
              <button
                type="button"
                onClick={onOpenIosSetup}
                className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-xl bg-[#181825] hover:bg-[#222234] border border-amber-500/35 text-xs font-medium text-amber-300 transition cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Download Signed iPhone Profile (Settings Install)</span>
              </button>
            )}

            {!envConfigured && (
              <form onSubmit={handleRotateKey} className="space-y-2.5 pt-1 border-t border-[#222232]">
                <label className="block text-[11px] font-medium text-zinc-400">
                  Update Admin Secret Key
                </label>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={newKeyInput}
                    onChange={e => setNewKeyInput(e.target.value)}
                    placeholder="Enter new secret key (min 6 chars)..."
                    className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3 py-2.5 pr-10 text-[16px] sm:text-xs text-white font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={busy || newKeyInput.trim().length < 6}
                  className="w-full min-h-[40px] px-4 rounded-xl bg-[#181825] hover:bg-[#222234] border border-[#2e2e44] text-zinc-200 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Updating...' : 'Save New Secret Key'}
                </button>
              </form>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[#222232]">
              <button
                type="button"
                onClick={handleLockAdminOnly}
                disabled={busy}
                className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-950/40 hover:bg-red-900/50 border border-red-800/50 text-red-300 text-xs font-medium cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Lock Admin Session</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : adminConfigured ? (
          <form onSubmit={handleKeyLogin} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Operator Access Key / Single-Owner Token
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={secretInput}
                  onChange={e => setSecretInput(e.target.value)}
                  placeholder="Enter your secret key..."
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoFocus
                  className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3.5 py-2.5 pr-10 text-[16px] sm:text-xs text-white font-mono outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Owner Email (optional — adds &amp; binds your email)
              </label>
              <input
                type="email"
                value={keyEmailInput}
                onChange={e => setKeyEmailInput(e.target.value)}
                placeholder="e.g. dieseldeezy8@gmail.com"
                autoCapitalize="none"
                autoCorrect="off"
                className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3.5 py-2.5 text-[16px] sm:text-xs text-white outline-none"
              />
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                Verified directly on the server; works reliably inside iPhone Home Screen apps.
              </p>
              {envConfigured && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-200 leading-relaxed">
                  <strong>Active Secret Override:</strong> <code className="font-mono">RA_ADMIN_SECRET_KEY</code> is set in AI Studio <strong>Settings &gt; Secrets</strong>, overriding any local admin hash. Enter that configured secret key to unlock full admin access across Phone and Chromebook.
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium cursor-pointer"
              >
                Continue as Guest
              </button>
              <button
                type="submit"
                disabled={busy || !secretInput.trim()}
                className="min-h-[40px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-semibold cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>{busy ? 'Verifying...' : 'Unlock Admin Access'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleBootstrap} className="space-y-3.5">
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200 leading-relaxed">
              No Admin Secret Key has been set yet. Create your private secret key once to protect admin mutations and unlock full control.
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Choose Admin Secret Key (min 6 characters)
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={secretInput}
                  onChange={e => setSecretInput(e.target.value)}
                  placeholder="Enter your private admin key..."
                  autoFocus
                  className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3.5 py-2.5 pr-10 text-[16px] sm:text-xs text-white font-mono outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Confirm Secret Key
              </label>
              <input
                type={showKey ? 'text' : 'password'}
                value={confirmInput}
                onChange={e => setConfirmInput(e.target.value)}
                placeholder="Re-enter secret key..."
                className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-xl px-3.5 py-2.5 text-[16px] sm:text-xs text-white font-mono outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium cursor-pointer"
              >
                Later
              </button>
              <button
                type="submit"
                disabled={busy || secretInput.trim().length < 6}
                className="min-h-[40px] flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-semibold cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{busy ? 'Saving...' : 'Claim & Unlock Admin'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

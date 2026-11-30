import React, { useState, useEffect } from 'react';
import {
  Shield,
  Key,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle,
  FileText,
  Activity,
  Layers,
  Terminal,
  Eye,
  EyeOff,
  ShieldCheck,
  LogOut,
  Download,
  Wifi,
  Unlink,
  Cloud,
} from 'lucide-react';
import { AuditLogEntry, SovereignLockStatus } from '../types.js';
import { api, authStorage } from '../api.js';
import {
  DEFAULT_RA_THEME_COLOR,
  ThemeColorPicker,
} from './ThemeColorPicker.js';

interface SecurityViewProps {
  isAdmin?: boolean;
  adminConfigured?: boolean;
  envConfigured?: boolean;
  firebaseUser?: { email?: string | null; displayName?: string | null } | null;
  onAuthChanged?: () => Promise<void> | void;
  onOpenSignInModal?: () => void;
  themeColor?: string;
  onChangeThemeColor?: (hex: string) => void;
}

export const SecurityView: React.FC<SecurityViewProps> = ({
  isAdmin: propIsAdmin,
  adminConfigured: propAdminConfigured = true,
  envConfigured = false,
  firebaseUser,
  onAuthChanged,
  onOpenSignInModal,
  themeColor = DEFAULT_RA_THEME_COLOR,
  onChangeThemeColor,
}) => {
  const [tokenInput, setTokenInput] = useState('');
  const [newTokenInput, setNewTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [showNewToken, setShowNewToken] = useState(false);
  const [isAuth, setIsAuth] = useState(Boolean(propIsAdmin ?? authStorage.isAuthenticated()));
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [tokenMessage, setTokenMessage] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);

  // Sovereign Lock & Standalone Detach Bundle state
  const [sovereign, setSovereign] = useState<SovereignLockStatus | null>(null);
  const [sovereignCode, setSovereignCode] = useState('');
  const [showSovereignCode, setShowSovereignCode] = useState(false);
  const [blockExternalConduits, setBlockExternalConduits] = useState(true);
  const [freezeSourceEdits, setFreezeSourceEdits] = useState(true);
  const [includeExportData, setIncludeExportData] = useState(true);
  const [sovereignBusy, setSovereignBusy] = useState(false);
  const [exportingBundle, setExportingBundle] = useState(false);
  const [sovereignMsg, setSovereignMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (propIsAdmin !== undefined) {
      setIsAuth(propIsAdmin);
    }
  }, [propIsAdmin]);

  useEffect(() => {
    fetchLogs();
  }, []);

  useEffect(() => {
    if (isAuth) {
      fetchSovereign();
    } else {
      setSovereign(null);
    }
  }, [isAuth]);

  const fetchSovereign = async () => {
    try {
      const res = await api.getSovereignStatus();
      setSovereign(res.status);
    } catch {
      // ignore if not authenticated as main admin
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await api.getAuditLogs();
      setAuditLogs(res.logs);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleAuthenticate = async () => {
    if (!tokenInput.trim()) return;
    setTokenError(null);
    try {
      if (!propAdminConfigured) {
        const res = await api.bootstrapAdmin(tokenInput.trim());
        authStorage.setToken(res.token);
        setTokenMessage('Initial Admin Secret Key saved and unlocked.');
      } else {
        const res = await api.loginAdmin(tokenInput.trim());
        authStorage.setToken(res.token);
        setTokenMessage('Successfully authenticated as Owner Admin.');
      }
      setTokenInput('');
      setIsAuth(true);
      if (onAuthChanged) await onAuthChanged();
      setTimeout(() => setTokenMessage(null), 3500);
      await fetchLogs();
    } catch (err: any) {
      setTokenError(err?.message || 'Access key did not match the server Admin Secret Key.');
    }
  };

  const handleUpdateToken = async () => {
    if (newTokenInput.trim().length < 6) {
      setTokenError('Admin Secret Key must be at least 6 characters.');
      return;
    }
    setTokenError(null);
    try {
      const res = await api.setToken(newTokenInput.trim());
      if (res.token) {
        authStorage.setToken(res.token);
      }
      setNewTokenInput('');
      setTokenMessage('Master Admin Secret Key updated cleanly on server.');
      if (onAuthChanged) await onAuthChanged();
      setTimeout(() => setTokenMessage(null), 3500);
      await fetchLogs();
    } catch (err: any) {
      setTokenError(`Could not save new code: ${err.message}`);
    }
  };

  const handleLogout = async () => {
    authStorage.clearToken();
    setTokenInput('');
    setTokenError(null);
    setIsAuth(false);
    if (onAuthChanged) await onAuthChanged();
    setTokenMessage('Session locked. Device is now in Standard Mode.');
    setTimeout(() => setTokenMessage(null), 3500);
  };

  const handleToggleSovereignLock = async () => {
    if (sovereignBusy) return;
    setSovereignBusy(true);
    setSovereignMsg(null);
    try {
      if (sovereign?.locked) {
        if (!sovereignCode.trim()) {
          setSovereignMsg({ kind: 'error', text: 'Enter your Sovereign Lock Code to unlock.' });
          return;
        }
        const res = await api.unlockSovereign(sovereignCode.trim());
        setSovereign(res.status);
        setSovereignCode('');
        setSovereignMsg({ kind: 'success', text: res.message });
      } else {
        const res = await api.lockSovereign({
          lockCode: sovereignCode.trim() || undefined,
          blockExternalConduits,
          freezeSourceEdits,
        });
        setSovereign(res.status);
        setSovereignCode('');
        setSovereignMsg({ kind: 'success', text: res.message });
      }
      await fetchLogs();
    } catch (err: any) {
      setSovereignMsg({ kind: 'error', text: err?.message || 'Could not update Sovereign Lock.' });
    } finally {
      setSovereignBusy(false);
    }
  };

  const handleExportSovereignZip = async () => {
    if (exportingBundle) return;
    setExportingBundle(true);
    setSovereignMsg(null);
    try {
      const fileName = await api.downloadSovereignBundle(includeExportData);
      await fetchSovereign();
      await fetchLogs();
      setSovereignMsg({
        kind: 'success',
        text: `Downloaded ${fileName} with full Ra app, Firebase config, and Google Cloud deployment scripts (zero AI Studio dependency).`,
      });
    } catch (err: any) {
      setSovereignMsg({ kind: 'error', text: err?.message || 'Failed to export Sovereign Bundle.' });
    } finally {
      setExportingBundle(false);
    }
  };

  const toolPermissions = [
    { name: 'web_search', tier: 'Read-Only (Auto)', desc: 'Live DuckDuckGo search queries' },
    { name: 'retrieve_webpage', tier: 'Read-Only (Auto)', desc: 'Fetches public HTTP/HTTPS URL into sanitized text' },
    { name: 'read_workspace_file', tier: 'Read-Only (Auto)', desc: 'Inspects sandbox files in data/workspace' },
    { name: 'propose_file_change', tier: 'Side-Effect (Requires Approval)', desc: 'Stages file diff proposal for operator review' },
    { name: 'apply_approved_change', tier: 'Side-Effect (Requires Approval)', desc: 'Writes approved changes to sandbox after taking backup' },
    { name: 'run_isolated_test', tier: 'Side-Effect (Requires Approval)', desc: 'Executes tests in locked V8 sandbox without host shell access' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-4 space-y-5">
      {/* Top Banner */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 mt-0.5">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100 font-solar tracking-wide">
              Security Architecture, Authorization & Audit
            </h2>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Single-owner access token gate. Tool side-effects require approval. Sensitive API secrets never leave the server.
            </p>
          </div>
        </div>
      </div>

      {/* Global Ra Symbol & Theme Color Picker */}
      {onChangeThemeColor && (
        <ThemeColorPicker
          themeColor={themeColor}
          onChangeThemeColor={onChangeThemeColor}
        />
      )}

      {/* Grid: Access Token Config & Host Isolation Disclosure */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Access Token Card */}
        <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#232331]">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-amber-400" />
              <h3 className="font-mono text-xs font-bold text-zinc-200 uppercase">
                Single-Owner Security Token
              </h3>
            </div>
            {isAuth ? (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-950/40 border border-emerald-800/60 text-[10px] font-mono text-emerald-300">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                <span>Verified Admin</span>
              </span>
            ) : (
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-[10px] font-mono text-zinc-400">
                <Lock className="w-3 h-3 text-zinc-400" />
                <span>Guest Mode</span>
              </span>
            )}
          </div>

          <p className="text-zinc-400 text-xs leading-relaxed">
            All write operations, file modifications, identity updates, and memory deletions require this access token passed in the <code className="font-mono text-amber-300">X-Ra-Token</code> header.
          </p>

          {tokenMessage && (
            <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-800 text-xs text-emerald-300 animate-in fade-in">
              {tokenMessage}
            </div>
          )}

          {tokenError && (
            <div className="p-2.5 rounded-xl bg-red-950/30 border border-red-800 text-xs text-red-300 animate-in fade-in">
              {tokenError}
            </div>
          )}

          {isAuth ? (
            /* Authenticated Owner View */
            <div className="space-y-4 pt-1">
              <div className="p-3 rounded-xl bg-[#09090e] border border-[#232331] space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-mono text-zinc-400 uppercase">
                    Active Signed Admin Session
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    className="text-[10px] text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                  >
                    {showToken ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showToken ? 'Hide' : 'Reveal'}</span>
                  </button>
                </div>
                <div className="font-mono text-xs text-amber-300 bg-black/40 px-3 py-2 rounded-lg truncate">
                  {showToken ? (authStorage.getToken() || 'Memory session active') : '••••••••••••••••••••'}
                </div>
              </div>

              {/* Change Security Code Form */}
              <div className="space-y-2 pt-2 border-t border-[#232331]">
                <label className="block text-[10px] font-mono text-zinc-400 uppercase">
                  Change Master Security Code
                </label>
                <div className="relative">
                  <input
                    type={showNewToken ? 'text' : 'password'}
                    value={newTokenInput}
                    onChange={e => setNewTokenInput(e.target.value)}
                    placeholder="Enter new custom security code..."
                    className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-2 pr-9 text-base sm:text-xs text-white font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewToken(!showNewToken)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    title={showNewToken ? 'Hide' : 'Show'}
                  >
                    {showNewToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-1 text-[11px] text-red-400 hover:text-red-300 cursor-pointer"
                    title="Lock session on this browser"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Lock Session</span>
                  </button>
                  <button
                    onClick={handleUpdateToken}
                    disabled={!newTokenInput.trim()}
                    className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-semibold text-xs transition cursor-pointer"
                  >
                    Save New Code
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* Unauthenticated / Guest View */
            <div className="space-y-3 pt-1">
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs leading-relaxed">
                <span className="font-semibold text-amber-300 block mb-0.5">🔒 Private Single-Owner System</span>
                {envConfigured
                  ? 'RA_ADMIN_SECRET_KEY is currently set in Settings > Secrets and overrides the local key. Enter the secret value from Settings > Secrets, or remove RA_ADMIN_SECRET_KEY from Secrets to use the default key.'
                  : 'If you are Joshua (the system owner), enter your private master code to authenticate this device. Guests have read-only chat & exploration access.'}
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-mono text-zinc-400 uppercase">
                  ENTER OPERATOR ACCESS KEY
                </label>
                <div className="relative">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={tokenInput}
                    onChange={e => setTokenInput(e.target.value)}
                    placeholder="Enter operator access key..."
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-2 pr-9 text-base sm:text-xs text-white font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    title={showToken ? 'Hide' : 'Show'}
                  >
                    {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {onOpenSignInModal ? (
                  <button
                    type="button"
                    onClick={onOpenSignInModal}
                    className="text-[11px] text-amber-300 hover:underline cursor-pointer"
                  >
                    {firebaseUser
                      ? `Signed in (${firebaseUser.email || firebaseUser.displayName}) · Manage`
                      : 'Sign in with Google, Apple, FB or Email'}
                  </button>
                ) : (
                  <span />
                )}
                <button
                  onClick={handleAuthenticate}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer"
                >
                  Authenticate Device
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Host Isolation Disclosure (Requirement 7) */}
        <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-[#232331]">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <h3 className="font-mono text-xs font-bold text-zinc-200 uppercase">
              Host Isolation & Sandbox Policy
            </h3>
          </div>

          <p className="text-zinc-400 text-xs leading-relaxed">
            <strong>Arbitrary Host Shell Execution is Permanently Prohibited:</strong>
            <br />
            To protect host integrity, untrusted model outputs cannot execute raw bash commands on the host server. Instead, tests run in a sandboxed Node.js V8 virtual machine with stripped globals (<code className="font-mono text-zinc-400">no process, no child_process, no fs, 3s timeout</code>).
          </p>

          <div className="p-3 rounded-lg bg-[#0a0a0f] border border-[#232331] text-[11px] font-mono space-y-1 text-zinc-400">
            <div className="flex justify-between">
              <span>File Sandbox:</span>
              <span className="text-emerald-400">data/workspace/ (Path Traversal Blocked)</span>
            </div>
            <div className="flex justify-between">
              <span>Test Runner:</span>
              <span className="text-emerald-400">Isolated V8 VM Sandbox</span>
            </div>
            <div className="flex justify-between">
              <span>Side-Effect Tools:</span>
              <span className="text-amber-400">Operator Approval Required</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sovereign Lock & Standalone AI Studio Detach Bundle */}
      <div className="bg-[#111118] border border-amber-500/30 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#232331]">
          <div className="flex items-center gap-2">
            <Unlink className="w-4 h-4 text-amber-400" />
            <h3 className="font-mono text-xs font-bold text-zinc-100 uppercase">
              Sovereign Lock &amp; Standalone Detach (Owner-Only Independence)
            </h3>
          </div>
          {sovereign ? (
            <span
              className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border self-start sm:self-auto ${
                sovereign.locked
                  ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
            >
              {sovereign.locked ? 'SOVEREIGN LOCK ACTIVE' : 'UNLOCKED (BUILDER OPEN)'}
            </span>
          ) : (
            <span className="text-[10px] font-mono text-zinc-500">Admin Sign-In Required</span>
          )}
        </div>

        <p className="text-xs text-zinc-400 leading-relaxed">
          When you finish building Ra, turn on your <strong className="text-zinc-200">Sovereign Lock Code</strong> to cut external AI/MCP links and lock Ra&apos;s source code so only you can edit it—while keeping <strong className="text-emerald-300">full live Internet access</strong> (web search, research, markets, maps, Gemini), <strong className="text-zinc-200">Firebase</strong>, and all features working automatically on your live Ra URL with <strong className="text-zinc-200">zero cloud setup needed</strong>. Export the optional ZIP only if you later want to self-host on your own Google Cloud Run.
        </p>

        {!isAuth ? (
          <div className="p-3 rounded-xl bg-[#09090e] border border-[#232331] text-xs text-zinc-400">
            Authenticate as Owner Admin above to configure Sovereign Lock or export your standalone Google Cloud + Firebase bundle.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            {/* Left: Sovereign Lock Code Control */}
            <div className="bg-[#09090e] border border-[#232331] rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-zinc-300 font-semibold">1. Runtime Sovereign Lock Code</span>
                <span className={sovereign?.freezeSourceEdits ? 'text-amber-300' : 'text-zinc-500'}>
                  {sovereign?.locked ? 'Locked' : 'Unlocked'}
                </span>
              </div>

              {sovereignMsg && (
                <div
                  className={`p-2.5 rounded-lg border text-xs ${
                    sovereignMsg.kind === 'success'
                      ? 'bg-emerald-950/30 border-emerald-800 text-emerald-200'
                      : 'bg-red-950/30 border-red-800 text-red-200'
                  }`}
                >
                  {sovereignMsg.text}
                </div>
              )}

              {!sovereign?.locked && (
                <div className="space-y-1.5 text-xs text-zinc-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={blockExternalConduits}
                      onChange={e => setBlockExternalConduits(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Sever external MCP &amp; AI Conduit links (/mcp, /api/conduit)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={freezeSourceEdits}
                      onChange={e => setFreezeSourceEdits(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>Freeze Ra live source editing &amp; re-deploy until I unlock</span>
                  </label>
                </div>
              )}

              <div className="space-y-2">
                <div className="relative">
                  <input
                    type={showSovereignCode ? 'text' : 'password'}
                    value={sovereignCode}
                    onChange={e => setSovereignCode(e.target.value)}
                    placeholder={
                      sovereign?.locked
                        ? 'Enter Sovereign Lock Code to unlock...'
                        : sovereign?.hasLockCode
                        ? 'Optional: enter new lock code (or reuse saved)...'
                        : 'Set Sovereign Lock Code (min 6 chars)...'
                    }
                    className="w-full bg-[#11111a] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-2 pr-9 text-base sm:text-xs text-white font-mono outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSovereignCode(!showSovereignCode)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    {showSovereignCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <button
                  onClick={handleToggleSovereignLock}
                  disabled={sovereignBusy}
                  className={`w-full py-2 px-3 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                    sovereign?.locked
                      ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600'
                      : 'bg-amber-500 hover:bg-amber-400 text-black'
                  }`}
                >
                  {sovereign?.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>
                    {sovereignBusy
                      ? 'Updating...'
                      : sovereign?.locked
                      ? 'Unlock Ra Source & Conduits'
                      : 'Lock Ra Under My Sovereign Code'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right: Standalone Google Cloud + Firebase Bundle Exporter */}
            <div className="bg-[#09090e] border border-[#232331] rounded-xl p-3.5 flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-zinc-300 font-semibold flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-cyan-400" />
                    <span>2. Detach &amp; Export Standalone Bundle</span>
                  </span>
                  {sovereign?.detachedMode && (
                    <span className="text-emerald-400">Ready</span>
                  )}
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  Downloads a self-contained ZIP with complete Ra source code, Firebase Auth/Firestore config (<code className="text-zinc-300">firebase-applet-config.json</code> &amp; <code className="text-zinc-300">firestore.rules</code>), and 1-command Google Cloud Run deployment (<code className="text-zinc-300">deploy-google-cloud.sh</code>), stripping AI Studio metadata.
                </p>

                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={includeExportData}
                    onChange={e => setIncludeExportData(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Include my Identity, Memories, Domains, Clouds &amp; Projects</span>
                </label>
              </div>

              <button
                onClick={handleExportSovereignZip}
                disabled={exportingBundle}
                className="w-full py-2.5 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {exportingBundle
                    ? 'Packaging Sovereign Standalone ZIP...'
                    : 'Download Standalone Ra (Google Cloud + Firebase)'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Device Privacy & Seamless Connection Continuity */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#232331]">
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-emerald-400" />
            <h3 className="font-mono text-xs font-bold text-zinc-200 uppercase">
              Device Privacy &amp; Seamless Network Roaming (Phone &amp; Laptop)
            </h3>
          </div>
          <span className="text-[10px] font-mono text-emerald-300 bg-emerald-950/40 border border-emerald-800/60 px-2 py-0.5 rounded">
            OS-Native Profiles
          </span>
        </div>

        <p className="text-xs text-zinc-400 leading-relaxed">
          Ra automatically buffers network drops and retries requests when your device switches between Wi-Fi and cellular. Because a web browser cannot act as an OS-level network adapter or bond carriers itself, use these native profiles alongside an OS roaming VPN (such as <strong className="text-zinc-200">WireGuard</strong>, <strong className="text-zinc-200">Tailscale</strong>, or <strong className="text-zinc-200">Speedify</strong>) and enable <strong className="text-zinc-200">Wi-Fi Assist</strong> on iPhone/Android for uninterrupted device failover:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <a
            href="/api/privacy/dns-profile.mobileconfig?provider=cloudflare"
            download="Ra-Encrypted-DNS-Cloudflare.mobileconfig"
            className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#09090e] hover:bg-[#141422] border border-[#262638] hover:border-amber-500/40 transition"
          >
            <div>
              <div className="text-xs font-semibold text-zinc-100">Encrypted DNS · Cloudflare</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">iPhone/Mac DoH profile (Wi-Fi + 5G)</div>
            </div>
            <Download className="w-4 h-4 text-amber-400 shrink-0" />
          </a>

          <a
            href="/api/privacy/dns-profile.mobileconfig?provider=quad9"
            download="Ra-Encrypted-DNS-Quad9.mobileconfig"
            className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#09090e] hover:bg-[#141422] border border-[#262638] hover:border-amber-500/40 transition"
          >
            <div>
              <div className="text-xs font-semibold text-zinc-100">Encrypted DNS · Quad9</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">Malware-blocking DoH profile</div>
            </div>
            <Download className="w-4 h-4 text-amber-400 shrink-0" />
          </a>

          <a
            href="/api/privacy/wireguard-template?dns=1.1.1.1"
            download="ra-roaming-wireguard.conf"
            className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#09090e] hover:bg-[#141422] border border-[#262638] hover:border-emerald-500/40 transition"
          >
            <div>
              <div className="text-xs font-semibold text-zinc-100">WireGuard Roaming Config</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">PersistentKeepalive=25 template</div>
            </div>
            <Download className="w-4 h-4 text-emerald-400 shrink-0" />
          </a>
        </div>
      </div>

      {/* Tool Permissions Matrix */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-3">
        <h3 className="font-mono text-xs font-bold text-zinc-200 uppercase tracking-wider">
          Controlled Tool Registry & Permission Tiers
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {toolPermissions.map(t => (
            <div
              key={t.name}
              className="p-3 rounded-lg bg-[#09090e] border border-[#232331] text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-zinc-200">{t.name}</span>
                <span
                  className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-bold ${
                    t.tier.includes('Auto')
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                      : 'bg-amber-950 text-amber-300 border border-amber-800'
                  }`}
                >
                  {t.tier.includes('Auto') ? 'SAFE' : 'APPROVAL REQUIRED'}
                </span>
              </div>
              <p className="text-zinc-400 text-[11px]">{t.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-[#232331]">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-amber-400" />
            <h3 className="font-mono text-xs font-bold text-zinc-200 uppercase tracking-wider">
              System Audit & Activity Trail
            </h3>
          </div>
          <span className="text-[10px] font-mono text-zinc-500">
            {auditLogs.length} events logged
          </span>
        </div>

        {loadingLogs ? (
          <div className="p-8 text-center text-xs font-mono text-zinc-500">
            Loading audit records...
          </div>
        ) : auditLogs.length === 0 ? (
          <p className="text-zinc-600 text-xs font-mono py-4">No audit events recorded.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
            {auditLogs.map(log => (
              <div
                key={log.id}
                className="p-2.5 rounded bg-[#09090e] border border-[#232331] text-[11px] font-mono flex items-start justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-bold ${
                        log.success ? 'text-amber-400' : 'text-red-400'
                      }`}
                    >
                      {log.action}
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-400 uppercase text-[10px]">[{log.category}]</span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-500 text-[10px]">By: {log.actor}</span>
                  </div>
                  <p className="text-zinc-300 text-xs truncate">{log.details}</p>
                </div>

                <span className="text-zinc-600 text-[10px] flex-shrink-0">
                  {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

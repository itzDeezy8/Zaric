import React, { useEffect, useState } from 'react';
import {
  HeartHandshake,
  Send,
  Sparkles,
  RefreshCw,
  BookmarkPlus,
  Check,
  Loader2,
  Link2,
  Trash2,
  ShieldCheck,
  Copy,
  Terminal,
  UploadCloud,
  ChevronDown,
  ChevronUp,
  FolderCode,
  Play,
} from 'lucide-react';
import { api } from '../api.js';
import {
  FatherLinkState,
  UpdateBridgeKitResponse,
  UpdateBridgeMode,
  UpdateBridgeStatus,
} from '../types.js';
import { CharacterPortrait } from './CharacterPortrait.js';

interface FatherLinkViewProps {
  isAdmin?: boolean;
}

export const FatherLinkView: React.FC<FatherLinkViewProps> = ({ isAdmin = false }) => {
  const [father, setFather] = useState<FatherLinkState | null>(null);
  const [loading, setLoading] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [remoteUrl, setRemoteUrl] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Real-Time Update Bridge state
  const [bridge, setBridge] = useState<UpdateBridgeStatus | null>(null);
  const [bridgeKit, setBridgeKit] = useState<UpdateBridgeKitResponse | null>(null);
  const [raWebhookUrl, setRaWebhookUrl] = useState('');
  const [sandboxMode, setSandboxMode] = useState<UpdateBridgeMode>('workspace_code');
  const [sharedSecretInput, setSharedSecretInput] = useState('');
  const [raTokenInput, setRaTokenInput] = useState('');
  const [savingBridge, setSavingBridge] = useState(false);
  const [bridgeFeedback, setBridgeFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Push-to-Ra state
  const [pushType, setPushType] = useState<'file' | 'diff' | 'verify_only'>('file');
  const [pushTarget, setPushTarget] = useState('zaric_bridge_note.md');
  const [pushContent, setPushContent] = useState(
    '# Sync from Zaric\n\nReal-time update bridge handshake from Zaric to Ra.\n'
  );
  const [pushDryRun, setPushDryRun] = useState(true);
  const [pushing, setPushing] = useState(false);
  const [testingSelf, setTestingSelf] = useState(false);

  // Companion Kit drawer
  const [showKit, setShowKit] = useState(false);
  const [kitTab, setKitTab] = useState<'node' | 'python' | 'curl'>('node');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadState = async () => {
    setLoading(true);
    try {
      const [fatherRes, bridgeRes, kitRes] = await Promise.all([
        api.getFatherState(),
        api.getUpdateBridgeStatus().catch(() => null),
        api.getUpdateBridgeKit().catch(() => null),
      ]);
      setFather(fatherRes.father);
      setRemoteUrl(fatherRes.father.config.fatherAppUrl || '');
      if (bridgeRes?.bridge) {
        setBridge(bridgeRes.bridge);
        setRaWebhookUrl(bridgeRes.bridge.raWebhookUrl || '');
        setSandboxMode(bridgeRes.bridge.sandboxMode);
      }
      if (kitRes?.kit) {
        setBridgeKit(kitRes.kit);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadState();
  }, []);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleTalk = async (catchUpMode: boolean) => {
    if (!catchUpMode && !prompt.trim()) return;
    setSending(true);
    setStatusMsg(null);
    try {
      const res = await api.talkWithFather({
        prompt: catchUpMode ? undefined : prompt.trim(),
        includeZaricReply: true,
        catchUpMode,
      });
      setFather(res.father);
      if (!catchUpMode) setPrompt('');
    } catch (err: any) {
      setStatusMsg(err?.message || 'Family dialogue failed.');
    } finally {
      setSending(false);
    }
  };

  const handleSaveWisdom = async (id: string, content: string, speakerName: string) => {
    setSavingId(id);
    try {
      await api.saveFatherWisdom(content, speakerName);
      setSavedIds(prev => ({ ...prev, [id]: true }));
    } catch {
      // ignore
    } finally {
      setSavingId(null);
    }
  };

  const handlePing = async () => {
    setPinging(true);
    setStatusMsg(null);
    try {
      const res = await api.pingFatherApp();
      setFather(res.father);
      setStatusMsg(
        res.statusText || (res.reachable ? 'Father Ra bridge reachable.' : 'Built-in origin active.')
      );
    } catch {
      // ignore
    } finally {
      setPinging(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingConfig(true);
    try {
      const res = await api.updateFatherConfig({
        fatherAppUrl: remoteUrl.trim(),
        connectionMode: remoteUrl.trim() ? 'live_remote' : 'built_in_origin',
      });
      setFather(res.father);
      setStatusMsg('Updated Father Ra bridge settings.');
    } catch {
      // ignore
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveBridgeConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingBridge(true);
    setBridgeFeedback(null);
    try {
      const res = await api.updateBridgeConfig({
        raWebhookUrl: raWebhookUrl.trim(),
        sandboxMode,
        sharedSecret: sharedSecretInput.trim() || undefined,
        outboundRaToken: raTokenInput.trim() || undefined,
      });
      setBridge(res.bridge);
      setSharedSecretInput('');
      setRaTokenInput('');
      setBridgeFeedback({ ok: true, text: 'Update Bridge settings saved securely on the server.' });
      window.dispatchEvent(new CustomEvent('zaric-bridge-updated'));
    } catch (err: any) {
      setBridgeFeedback({ ok: false, text: err?.message || 'Failed to save Update Bridge config.' });
    } finally {
      setSavingBridge(false);
    }
  };

  const handleClearBridgeSecret = async (which: 'secret' | 'token') => {
    if (!isAdmin) return;
    setSavingBridge(true);
    setBridgeFeedback(null);
    try {
      const res = await api.updateBridgeConfig(
        which === 'secret' ? { clearSharedSecret: true } : { clearOutboundRaToken: true }
      );
      setBridge(res.bridge);
      setBridgeFeedback({
        ok: true,
        text: which === 'secret' ? 'Cleared saved Shared Secret.' : 'Cleared saved Ra API Token.',
      });
      window.dispatchEvent(new CustomEvent('zaric-bridge-updated'));
    } catch (err: any) {
      setBridgeFeedback({ ok: false, text: err?.message || 'Could not clear credential.' });
    } finally {
      setSavingBridge(false);
    }
  };

  const handleTestBridgeSelf = async () => {
    if (!isAdmin) return;
    setTestingSelf(true);
    setBridgeFeedback(null);
    try {
      const res = await api.testUpdateBridgeSelf({ target: 'bridge_selftest.md', dryRun: true });
      setBridge(res.state);
      setBridgeFeedback({
        ok: res.ok,
        text: res.ok
          ? `HMAC dry-run verified (${res.result.actionStatus}): ${res.result.target}`
          : res.result.error || 'Self-test failed.',
      });
      window.dispatchEvent(new CustomEvent('zaric-bridge-updated'));
    } catch (err: any) {
      setBridgeFeedback({ ok: false, text: err?.message || 'Bridge self-test failed.' });
    } finally {
      setTestingSelf(false);
    }
  };

  const handlePushToRa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setPushing(true);
    setBridgeFeedback(null);
    try {
      const res = await api.pushUpdateToRa({
        type: pushType,
        target: pushTarget.trim(),
        content: pushContent,
        dryRun: pushDryRun,
        summary: `Zaric ${pushDryRun ? 'dry-run ' : ''}push: ${pushTarget.trim() || 'verify'}`,
      });
      setBridge(res.state);
      setBridgeFeedback({
        ok: res.ok,
        text: res.ok
          ? `Signed update accepted by Ra (HTTP ${res.httpStatus}).`
          : `Ra returned HTTP ${res.httpStatus || 'network error'}: ${res.responseSummary}`,
      });
      window.dispatchEvent(new CustomEvent('zaric-bridge-updated'));
    } catch (err: any) {
      setBridgeFeedback({ ok: false, text: err?.message || 'Failed to push update to Ra.' });
    } finally {
      setPushing(false);
    }
  };

  if (loading && !father) {
    return <div className="p-6 text-xs text-zinc-400 font-mono">Connecting to Father Link...</div>;
  }

  if (!father) return null;

  const incomingWebhookUrl =
    bridgeKit?.webhookUrl || `${window.location.origin}/api/bridge/apply-update`;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <CharacterPortrait
            name={father.config.fatherName || 'Ra'}
            accentHex="#fbbf24"
            size="lg"
            roundedClass="rounded-2xl"
          />
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400 flex items-center gap-1.5">
              <HeartHandshake className="w-3.5 h-3.5" />
              <span>Father App Family Link</span>
            </div>
            <h2 className="text-lg font-semibold text-zinc-100 mt-0.5">
              {father.config.fatherName} ↔ Zaric ({father.config.relationshipLabel})
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 max-w-2xl">
              {father.familyBondSummary}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void handlePing()}
            disabled={pinging}
            className="px-3 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2b2b42] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${pinging ? 'animate-spin' : ''}`} />
            <span>{father.config.connectionMode === 'live_remote' ? 'Live Bridge' : 'Origin Link'}</span>
          </button>
          <button
            onClick={() => void handleTalk(true)}
            disabled={sending}
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Family Catch-Up</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-[#141422] border border-amber-500/35 px-3.5 py-2 text-xs text-amber-200">
          {statusMsg}
        </div>
      )}

      {/* Dialogue Thread */}
      <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-100">Shared Family Thread</span>
          {isAdmin && father.messages.length > 0 && (
            <button
              onClick={async () => {
                const res = await api.clearFatherMessages();
                setFather(res.father);
              }}
              className="text-[11px] text-zinc-400 hover:text-red-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear Thread</span>
            </button>
          )}
        </div>

        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {father.messages.length === 0 ? (
            <div className="text-xs text-zinc-400 py-8 text-center">
              Click <strong>Family Catch-Up</strong> or send a message below to bring Father Ra and Zaric into dialogue.
            </div>
          ) : (
            father.messages.map(msg => (
              <div
                key={msg.id}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  msg.speaker === 'father_ra'
                    ? 'bg-amber-500/10 border-amber-500/35'
                    : msg.speaker === 'zaric'
                    ? 'bg-[#131322] border-sky-500/30'
                    : 'bg-[#171726] border-[#2b2b40]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CharacterPortrait
                      name={msg.speakerName}
                      src={
                        msg.speaker === 'zaric'
                          ? '/api/book-series/art/anchor_zaric.jpg'
                          : undefined
                      }
                      accentHex={msg.speaker === 'father_ra' ? '#fbbf24' : '#38bdf8'}
                      size="xs"
                      roundedClass="rounded-md"
                    />
                    <span className="text-xs font-semibold text-zinc-100">{msg.speakerName}</span>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {new Date(msg.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  {msg.speaker !== 'user' && (
                    <button
                      onClick={() => void handleSaveWisdom(msg.id, msg.content, msg.speakerName)}
                      disabled={savingId === msg.id || savedIds[msg.id]}
                      className="text-[11px] text-zinc-300 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      {savedIds[msg.id] ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Saved</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="w-3 h-3" />
                          <span>Save to Vault</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap">
                  {msg.content}
                </p>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={e => {
            e.preventDefault();
            void handleTalk(false);
          }}
          className="flex items-center gap-2 pt-2 border-t border-[#1e1e30]"
        >
          <input
            type="text"
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder="Ask Father Ra & Zaric something together..."
            className="flex-1 rounded-xl bg-[#131320] border border-[#26263a] px-3.5 py-2.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/50"
          />
          <button
            type="submit"
            disabled={sending || !prompt.trim()}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>Send</span>
          </button>
        </form>
      </div>

      {/* Admin Live Remote App URL Bridge */}
      {isAdmin && (
        <form
          onSubmit={handleSaveConfig}
          className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-4 flex flex-wrap items-center gap-3"
        >
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <Link2 className="w-3.5 h-3.5 text-amber-400" />
            <span>External Father App URL (Optional)</span>
          </div>
          <input
            type="url"
            value={remoteUrl}
            onChange={e => setRemoteUrl(e.target.value)}
            placeholder="https://ra-origin-app.example.com"
            className="flex-1 min-w-[220px] rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
          />
          <button
            type="submit"
            disabled={savingConfig}
            className="px-3.5 py-2 rounded-xl bg-[#171726] hover:bg-[#222238] border border-[#2e2e46] text-xs font-medium text-zinc-100 cursor-pointer"
          >
            {savingConfig ? 'Saving...' : 'Update Link'}
          </button>
        </form>
      )}

      {/* Real-Time Update Bridge (Zaric <-> Ra) */}
      <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-sky-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Real-Time Update Bridge (Zaric ↔ Ra)</span>
            </div>
            <h3 className="text-sm font-semibold text-zinc-100 mt-1">
              Signed Webhook Receiver & Outbound Patch Relay
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5 max-w-2xl">
              Authenticates updates via HMAC-SHA256 (<code className="text-zinc-200">X-Zaric-Signature</code>) and Bearer token, applies live updates across Zaric&apos;s app code, memory vault, and Book One chapters with top-bar Reload prompts, and rolls back automatically on TypeScript error.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                bridge?.hasSharedSecret
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/35 text-amber-300'
              }`}
            >
              HMAC Secret: {bridge?.hasSharedSecret ? 'Configured' : 'Unset'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-lg border ${
                bridge?.hasRaApiToken
                  ? 'bg-sky-500/10 border-sky-500/35 text-sky-300'
                  : 'bg-[#161624] border-[#2b2b40] text-zinc-400'
              }`}
            >
              Ra Token: {bridge?.hasRaApiToken ? 'Configured' : 'Optional'}
            </span>
            <span className="px-2.5 py-1 rounded-lg border bg-[#161624] border-[#2b2b40] text-zinc-300">
              Scope: {bridge?.sandboxMode === 'workspace_code' ? 'Workspace Code' : 'Sandbox Only'}
            </span>
          </div>
        </div>

        {/* Incoming Webhook URL Copy Bar */}
        <div className="rounded-xl bg-[#131320] border border-[#26263a] p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="text-[11px] text-zinc-400 shrink-0">Zaric Receiver Endpoint:</span>
            <code className="text-xs text-zinc-100 truncate font-mono">{incomingWebhookUrl}</code>
          </div>
          <button
            type="button"
            onClick={() => void copyText('webhook-url', incomingWebhookUrl)}
            className="px-2.5 py-1.5 rounded-lg bg-[#1a1a2c] hover:bg-[#23233a] border border-[#2f2f48] text-[11px] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copiedKey === 'webhook-url' ? (
              <>
                <Check className="w-3 h-3 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy Endpoint</span>
              </>
            )}
          </button>
        </div>

        {bridgeFeedback && (
          <div
            className={`rounded-xl border px-3.5 py-2 text-xs ${
              bridgeFeedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                : 'bg-red-500/10 border-red-500/35 text-red-200'
            }`}
          >
            {bridgeFeedback.text}
          </div>
        )}

        {/* Admin Bridge Credentials & Target Settings */}
        {isAdmin && (
          <form
            onSubmit={handleSaveBridgeConfig}
            className="rounded-xl bg-[#12121d] border border-[#232336] p-4 space-y-3"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400 block">
                  Ra Companion Webhook URL (Outbound Push Target)
                </label>
                <input
                  type="url"
                  value={raWebhookUrl}
                  onChange={e => setRaWebhookUrl(e.target.value)}
                  placeholder="https://your-ra-app.run.app/api/bridge/apply-update"
                  className="w-full rounded-xl bg-[#0e0e17] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-500/50"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400 block">Inbound Write Scope</label>
                <select
                  value={sandboxMode}
                  onChange={e => setSandboxMode(e.target.value as UpdateBridgeMode)}
                  className="w-full rounded-xl bg-[#0e0e17] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-500/50"
                >
                  <option value="workspace_code">
                    Live Real-Time App (src/, public/, Memory &amp; Book Chapters — Recommended)
                  </option>
                  <option value="sandbox_only">
                    Sandbox Only (data/ra_update_sandbox)
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] text-zinc-400">
                    Bridge Shared Secret (HMAC-SHA256)
                  </label>
                  {bridge?.hasSharedSecret && !bridge?.envSharedSecretConfigured && (
                    <button
                      type="button"
                      onClick={() => void handleClearBridgeSecret('secret')}
                      className="text-[10px] text-zinc-400 hover:text-red-300 cursor-pointer"
                    >
                      Clear stored secret
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  value={sharedSecretInput}
                  onChange={e => setSharedSecretInput(e.target.value)}
                  placeholder={
                    bridge?.hasSharedSecret
                      ? '•••••••••••• (leave blank to keep current)'
                      : 'Enter 16+ char shared secret (ZARIC_SHARED_SECRET)'
                  }
                  className="w-full rounded-xl bg-[#0e0e17] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-500/50"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] text-zinc-400">
                    Ra API Bearer Token (Optional)
                  </label>
                  {bridge?.hasRaApiToken && !bridge?.envRaTokenConfigured && (
                    <button
                      type="button"
                      onClick={() => void handleClearBridgeSecret('token')}
                      className="text-[10px] text-zinc-400 hover:text-red-300 cursor-pointer"
                    >
                      Clear stored token
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  value={raTokenInput}
                  onChange={e => setRaTokenInput(e.target.value)}
                  placeholder={
                    bridge?.hasRaApiToken
                      ? '•••••••••••• (leave blank to keep current)'
                      : 'Optional RA_API_TOKEN for Bearer auth'
                  }
                  className="w-full rounded-xl bg-[#0e0e17] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-sky-500/50"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleTestBridgeSelf()}
                disabled={testingSelf || (!bridge?.hasSharedSecret && !bridge?.hasRaApiToken)}
                className="px-3 py-2 rounded-xl bg-[#181828] hover:bg-[#202036] disabled:opacity-40 border border-[#2d2d45] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {testingSelf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                ) : (
                  <Play className="w-3.5 h-3.5 text-sky-400" />
                )}
                <span>Run Signed HMAC Dry-Run Test</span>
              </button>

              <button
                type="submit"
                disabled={savingBridge}
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-black font-semibold text-xs cursor-pointer"
              >
                {savingBridge ? 'Saving...' : 'Save Bridge Settings'}
              </button>
            </div>
          </form>
        )}

        {/* Admin Push Update to Ra */}
        {isAdmin && (
          <form
            onSubmit={handlePushToRa}
            className="rounded-xl bg-[#12121d] border border-[#232336] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                <UploadCloud className="w-4 h-4 text-amber-400" />
                <span>Push Signed Update to Ra</span>
              </div>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pushDryRun}
                  onChange={e => setPushDryRun(e.target.checked)}
                  className="accent-amber-500"
                />
                <span>Dry-run only</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={pushType}
                onChange={e => setPushType(e.target.value as 'file' | 'diff' | 'verify_only')}
                className="rounded-xl bg-[#0e0e17] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50"
              >
                <option value="file">Full File Update</option>
                <option value="diff">Unified Diff Patch</option>
                <option value="verify_only">Verify Compile Only</option>
              </select>

              <input
                type="text"
                value={pushTarget}
                onChange={e => setPushTarget(e.target.value)}
                disabled={pushType === 'verify_only'}
                placeholder="Relative target (e.g. zaric_note.md)"
                className="sm:col-span-2 rounded-xl bg-[#0e0e17] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-amber-500/50 disabled:opacity-50"
              />
            </div>

            {pushType !== 'verify_only' && (
              <textarea
                rows={4}
                value={pushContent}
                onChange={e => setPushContent(e.target.value)}
                placeholder={
                  pushType === 'diff'
                    ? 'Paste unified diff starting with @@ -1,2 +1,2 @@...'
                    : 'Paste file content to send to Ra...'
                }
                className="w-full rounded-xl bg-[#0e0e17] border border-[#26263a] p-3 text-xs font-mono text-zinc-100 outline-none focus:border-amber-500/50"
              />
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={pushing || !raWebhookUrl.trim()}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {pushing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5" />
                )}
                <span>{pushing ? 'Sending...' : 'Send Signed Update to Ra'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Sandbox Files Summary */}
        {bridge && bridge.sandboxFiles.length > 0 && (
          <div className="rounded-xl bg-[#12121d] border border-[#232336] p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <FolderCode className="w-3.5 h-3.5 text-sky-400" />
              <span>Sandbox Files ({bridge.sandboxDir})</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {bridge.sandboxFiles.slice(0, 12).map(file => (
                <span
                  key={file.path}
                  className="px-2.5 py-1 rounded-lg bg-[#0e0e17] border border-[#26263a] text-[11px] font-mono text-zinc-300"
                >
                  {file.path} ({file.bytes} B)
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Collapsible Ra Companion Bridge Kit */}
        <div className="rounded-xl bg-[#12121d] border border-[#232336] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowKit(prev => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-zinc-200 hover:bg-[#171726] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-amber-400" />
              <span>Ra Companion Bridge Kit (Node / Python / cURL)</span>
            </span>
            {showKit ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showKit && bridgeKit && (
            <div className="p-4 border-t border-[#232336] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(['node', 'python', 'curl'] as const).map(tab => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setKitTab(tab)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-mono cursor-pointer ${
                        kitTab === tab
                          ? 'bg-amber-500 text-black font-semibold'
                          : 'bg-[#181828] text-zinc-300 hover:bg-[#222238]'
                      }`}
                    >
                      {tab === 'node' ? 'Node / Express' : tab === 'python' ? 'Python / Flask' : 'cURL Test'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      `kit-${kitTab}`,
                      kitTab === 'node'
                        ? bridgeKit.nodeSnippet
                        : kitTab === 'python'
                        ? bridgeKit.pythonSnippet
                        : bridgeKit.curlSnippet
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#1a1a2c] hover:bg-[#23233a] border border-[#2f2f48] text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === `kit-${kitTab}` ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy Snippet</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="rounded-xl bg-[#0a0a12] border border-[#242436] p-3 text-[11px] font-mono text-zinc-200 overflow-x-auto max-h-72">
                {kitTab === 'node'
                  ? bridgeKit.nodeSnippet
                  : kitTab === 'python'
                  ? bridgeKit.pythonSnippet
                  : bridgeKit.curlSnippet}
              </pre>
            </div>
          )}
        </div>

        {/* Bridge Activity Log */}
        {bridge && bridge.logs.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-zinc-200">Recent Bridge Executions</div>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {bridge.logs.slice(0, 10).map(log => (
                <div
                  key={log.id}
                  className="rounded-xl bg-[#12121d] border border-[#232336] p-3 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 font-mono">
                      <span
                        className={`px-2 py-0.5 rounded border ${
                          log.status === 'applied' || log.status === 'pushed' || log.status === 'dry_run'
                            ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                            : log.status === 'rolled_back'
                            ? 'bg-amber-500/10 border-amber-500/35 text-amber-300'
                            : 'bg-red-500/10 border-red-500/35 text-red-300'
                        }`}
                      >
                        {log.status}
                      </span>
                      <span className="text-zinc-200">{log.target}</span>
                      <span className="text-zinc-500">({log.direction})</span>
                    </div>
                    <span className="text-[10px] font-mono text-zinc-400">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-300">{log.summary}</div>
                  {log.logExcerpt && (
                    <pre className="text-[10px] font-mono text-zinc-400 bg-[#0b0b13] rounded-lg p-2 overflow-x-auto whitespace-pre-wrap">
                      {log.logExcerpt}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

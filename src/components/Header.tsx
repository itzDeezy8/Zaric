import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Zap,
  Save,
  Menu,
  Plus,
  ChevronRight,
  ArrowLeft,
  ShieldCheck,
  KeyRound,
  UserCheck,
  Coins,
  Wrench,
  Terminal,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { api } from '../api.js';
import {
  CreditWalletState,
  SystemStatus,
  UpdateBridgeHealthLevel,
  UpdateBridgeHealthStatus,
} from '../types.js';
import { PWAInstallButton } from './PWAInstallButton.js';

export type ActiveTab =
  | 'chat'
  | 'saga'
  | 'mind'
  | 'ios'
  | 'architect'
  | 'system';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  status: SystemStatus | null;
  onCheckpoint: () => void;
  isSavingCheckpoint?: boolean;
  onNewChat?: () => void;
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
  isAdmin?: boolean;
  adminConfigured?: boolean;
  firebaseUser?: { email?: string | null; displayName?: string | null } | null;
  onOpenAdminModal?: () => void;
  creditsWallet?: CreditWalletState | null;
  onOpenCreditsModal?: () => void;
  onOpenCommandBar?: () => void;
  onOpenBridgeSettings?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  onCheckpoint,
  isSavingCheckpoint,
  onNewChat,
  onToggleSidebar,
  isSidebarOpen,
  isAdmin,
  adminConfigured,
  firebaseUser,
  onOpenAdminModal,
  creditsWallet,
  onOpenCreditsModal,
  onOpenCommandBar,
  onOpenBridgeSettings,
}) => {
  const [bridgeHealth, setBridgeHealth] = useState<UpdateBridgeHealthStatus | null>(null);
  const [bridgeLoading, setBridgeLoading] = useState(false);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const bridgeRef = useRef<HTMLDivElement | null>(null);

  const fetchBridgeHealth = useCallback(async (force = false) => {
    setBridgeLoading(true);
    try {
      const res = await api.getBridgeHealth(force);
      setBridgeHealth(res.health);
    } catch {
      setBridgeHealth({
        level: 'red',
        label: 'Monitor Offline',
        detail: 'Unable to reach Zaric bridge status service.',
        connectivity: 'unreachable',
        authStatus: 'error',
        hasSharedSecret: false,
        hasRaApiToken: false,
        sandboxMode: 'sandbox_only',
        raWebhookHost: null,
        remoteHttpStatus: null,
        latencyMs: null,
        lastError: 'Bridge health request failed',
        checkedAt: new Date().toISOString(),
      });
    } finally {
      setBridgeLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBridgeHealth(false);
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void fetchBridgeHealth(false);
      }
    }, 20000);

    const handleImmediateRefresh = () => {
      void fetchBridgeHealth(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchBridgeHealth(false);
      }
    };

    window.addEventListener('zaric-bridge-updated', handleImmediateRefresh);
    window.addEventListener('online', handleImmediateRefresh);
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('zaric-bridge-updated', handleImmediateRefresh);
      window.removeEventListener('online', handleImmediateRefresh);
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchBridgeHealth]);

  useEffect(() => {
    if (!bridgeOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (bridgeRef.current && !bridgeRef.current.contains(e.target as Node)) {
        setBridgeOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBridgeOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [bridgeOpen]);

  const tabLabels: Record<ActiveTab, string> = {
    chat: 'Chat & Voice',
    saga: 'Book One & Bible',
    mind: 'Mind & Memory',
    ios: 'Phone & External PWA',
    architect: isAdmin ? 'Self-Update Forge' : 'Live Code & Cloud',
    system: isAdmin ? 'System & Security' : 'Account & Theme',
  };

  const healthLevel: UpdateBridgeHealthLevel = bridgeHealth?.level || 'yellow';
  const dotColorClass =
    healthLevel === 'green'
      ? 'bg-emerald-400'
      : healthLevel === 'red'
      ? 'bg-red-500'
      : 'bg-amber-400';
  const badgeStyleClass =
    healthLevel === 'green'
      ? 'border-emerald-500/35 bg-emerald-950/30 hover:bg-emerald-950/50 text-emerald-200'
      : healthLevel === 'red'
      ? 'border-red-500/40 bg-red-950/35 hover:bg-red-950/55 text-red-200'
      : 'border-amber-500/35 bg-amber-950/25 hover:bg-amber-950/45 text-amber-200';

  return (
    <header className="border-b border-[#1f1f2e] bg-[#09090e] z-30 pt-[max(0.5rem,env(safe-area-inset-top))] shrink-0">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2">
        {/* Left: Sidebar Hamburger + Branding / Breadcrumb */}
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          {onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#13131d] hover:bg-[#1c1c2b] text-zinc-300 hover:text-amber-400 border border-[#232331] transition cursor-pointer shrink-0"
              title={isSidebarOpen ? 'Close sidebar' : 'Open sidebar'}
            >
              <Menu className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              onClick={() => onTabChange('chat')}
              className="flex items-center gap-1.5 sm:gap-2 group cursor-pointer shrink-0"
              title="Back to Chat & Voice"
            >
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-amber-500/20 via-amber-900/30 to-black border border-amber-500/40 flex items-center justify-center group-hover:scale-105 transition shadow-sm">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <span className="font-solar font-bold text-amber-400 text-sm tracking-wider whitespace-nowrap">
                ZARIC
              </span>
            </button>

            {activeTab !== 'chat' && (
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-zinc-400 ml-1 min-w-0">
                <ChevronRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                <span className="text-zinc-200 font-medium truncate">{tabLabels[activeTab]}</span>
                <button
                  onClick={() => onTabChange('chat')}
                  className="ml-2 inline-flex items-center gap-1 text-[11px] text-amber-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Back to Chat</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Real-Time Zaric <-> Ra Bridge Health Indicator */}
          <div className="relative" ref={bridgeRef}>
            <button
              type="button"
              onClick={() => setBridgeOpen(prev => !prev)}
              aria-label={`Zaric-Ra Bridge Health: ${bridgeHealth?.label || 'Checking'}`}
              title={
                bridgeHealth
                  ? `Zaric ↔ Ra Bridge: ${bridgeHealth.label} — ${bridgeHealth.detail}`
                  : 'Checking Zaric ↔ Ra Bridge health...'
              }
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${badgeStyleClass}`}
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                {healthLevel !== 'red' && (
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${dotColorClass}`}
                  />
                )}
                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${dotColorClass}`} />
              </span>
              <span className="hidden md:inline">
                {bridgeHealth ? bridgeHealth.label : 'Bridge'}
              </span>
            </button>

            {bridgeOpen && (
              <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-[#10101a] border border-[#28283c] shadow-2xl p-3.5 z-50 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-zinc-400">
                      Zaric ↔ Ra Bridge Monitor
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`inline-block w-2.5 h-2.5 rounded-full ${dotColorClass}`} />
                      <span className="text-xs font-semibold text-zinc-100">
                        {bridgeHealth?.label || 'Checking...'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void fetchBridgeHealth(true)}
                    disabled={bridgeLoading}
                    className="p-1.5 rounded-lg bg-[#171726] hover:bg-[#222238] border border-[#2b2b42] text-zinc-300 cursor-pointer disabled:opacity-50"
                    title="Recheck bridge health now"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${bridgeLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  {bridgeHealth?.detail || 'Checking connectivity and authentication status...'}
                </p>

                <div className="rounded-xl bg-[#0a0a12] border border-[#202032] p-2.5 space-y-1.5 text-[11px] font-mono">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Connectivity:</span>
                    <span
                      className={
                        bridgeHealth?.connectivity === 'online'
                          ? 'text-emerald-300'
                          : bridgeHealth?.connectivity === 'unconfigured'
                          ? 'text-amber-300'
                          : 'text-red-300'
                      }
                    >
                      {bridgeHealth?.connectivity === 'online'
                        ? `Online${bridgeHealth.latencyMs !== null ? ` (${bridgeHealth.latencyMs} ms)` : ''}`
                        : bridgeHealth?.connectivity === 'unconfigured'
                        ? 'URL Unset'
                        : bridgeHealth?.connectivity === 'locked'
                        ? 'Locked'
                        : 'Unreachable'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">HMAC Secret:</span>
                    <span
                      className={
                        bridgeHealth?.hasSharedSecret ? 'text-emerald-300' : 'text-amber-300'
                      }
                    >
                      {bridgeHealth?.hasSharedSecret ? 'Configured' : 'Unset'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Ra API Token:</span>
                    <span
                      className={
                        bridgeHealth?.hasRaApiToken ? 'text-sky-300' : 'text-zinc-400'
                      }
                    >
                      {bridgeHealth?.hasRaApiToken ? 'Configured' : 'Optional'}
                    </span>
                  </div>
                  {bridgeHealth?.raWebhookHost && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-400 shrink-0">Ra Host:</span>
                      <span className="text-zinc-200 truncate">{bridgeHealth.raWebhookHost}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[10px] font-mono text-zinc-500">
                    {bridgeHealth?.checkedAt
                      ? `Checked ${new Date(bridgeHealth.checkedAt).toLocaleTimeString()}`
                      : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBridgeOpen(false);
                      if (onOpenBridgeSettings) {
                        onOpenBridgeSettings();
                      } else {
                        onTabChange('mind');
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-[11px] font-medium text-amber-300 cursor-pointer"
                  >
                    <span>Bridge Settings</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {onOpenCommandBar && (
            <button
              onClick={onOpenCommandBar}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#151522] hover:bg-[#1e1e2f] border border-amber-500/35 hover:border-amber-400 text-amber-300 text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer"
              title="Open Universal Command Bar (Ctrl+K / Cmd+K) — control any feature with one command"
            >
              <Terminal className="w-3.5 h-3.5 shrink-0" />
              <span>Command</span>
              <span className="hidden lg:inline text-[10px] font-mono text-zinc-400 bg-black/40 px-1.5 py-0.5 rounded">
                ⌘K
              </span>
            </button>
          )}
          {onOpenAdminModal && (
            <button
              onClick={onOpenAdminModal}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                isAdmin
                  ? 'bg-emerald-950/50 hover:bg-emerald-900/60 border-emerald-700/60 text-emerald-300'
                  : 'bg-[#151522] hover:bg-[#1e1e2f] border-amber-500/35 hover:border-amber-400 text-amber-300'
              }`}
              title={
                isAdmin
                  ? 'Owner Admin Mode active (click to manage account, key, or sign out)'
                  : firebaseUser
                  ? `Signed in as ${firebaseUser.displayName || firebaseUser.email} (click to unlock Admin or sign out)`
                  : adminConfigured
                  ? 'Sign in with Google, Apple, Facebook, Email, or Admin Secret Key'
                  : 'Sign in or set your Admin Secret Key'
              }
            >
              {isAdmin ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    Admin
                    <span className="hidden sm:inline">
                      {firebaseUser?.displayName ? ` · ${firebaseUser.displayName.split(' ')[0]}` : ''}
                    </span>
                  </span>
                </>
              ) : firebaseUser ? (
                <>
                  <UserCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="max-w-[74px] sm:max-w-none truncate">
                    {firebaseUser.displayName?.split(' ')[0] || firebaseUser.email?.split('@')[0] || 'Account'}
                  </span>
                </>
              ) : (
                <>
                  <KeyRound className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          )}

          {isAdmin && (
            <button
              onClick={() => onTabChange('architect')}
              className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeTab === 'architect'
                  ? 'bg-amber-500 text-black border-amber-400'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300'
              }`}
              title="Open Zaric Owner Self-Modify & Live App Builder"
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" />
              <span>Self-Update</span>
            </button>
          )}

          {onOpenCreditsModal && (
            <button
              onClick={onOpenCreditsModal}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#151522] hover:bg-[#1e1e2f] border border-[#2d2d42] hover:border-amber-500/40 text-zinc-200 text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer"
              title={isAdmin ? 'Monetization, Payment Handles & Redeem Codes' : 'Credit Balance & Top-Up'}
            >
              <Coins className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>
                {isAdmin
                  ? 'Monetize'
                  : creditsWallet && !creditsWallet.billingEnabled
                  ? 'Free Mode'
                  : `${creditsWallet?.balance ?? '—'} cr`}
              </span>
            </button>
          )}

          <div className="hidden lg:flex">
            <PWAInstallButton onOpenIosStudio={() => onTabChange('ios')} />
          </div>

          {onNewChat && (
            <button
              onClick={() => {
                onNewChat();
                onTabChange('chat');
              }}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#151522] hover:bg-[#1e1e2f] border border-[#2d2d42] hover:border-amber-500/40 text-zinc-200 text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer"
              title="Start a new chat conversation"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">New chat</span>
            </button>
          )}

          <button
            onClick={onCheckpoint}
            disabled={isSavingCheckpoint}
            title="Save complete session checkpoint"
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Save State</span>
          </button>
        </div>
      </div>
    </header>
  );
};

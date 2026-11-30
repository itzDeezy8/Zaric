import React from 'react';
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
} from 'lucide-react';
import { CreditWalletState, SystemStatus } from '../types.js';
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
}) => {
  const tabLabels: Record<ActiveTab, string> = {
    chat: 'Chat & Voice',
    saga: 'Book One & Bible',
    mind: 'Mind & Memory',
    ios: 'Phone & Self-Sync',
    architect: 'Self-Update Forge',
    system: 'System & Security',
  };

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


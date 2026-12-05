import React from 'react';
import {
  Zap,
  BookOpen,
  Plus,
  MessageSquare,
  Brain,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Smartphone,
  Wrench,
  Coins,
  KeyRound,
  ShieldCheck,
  Settings,
  Terminal,
} from 'lucide-react';
import { ActiveTab } from './Header.js';
import { ConversationSession, CreditWalletState, SystemStatus } from '../types.js';

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  conversations: ConversationSession[];
  currentSessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  onDeleteSession: (id: string) => void;
  status: SystemStatus | null;
  isAdmin?: boolean;
  firebaseUser?: { email?: string | null; displayName?: string | null } | null;
  creditsWallet?: CreditWalletState | null;
  onOpenAdminModal?: () => void;
  onOpenCreditsModal?: () => void;
  onOpenCommandBar?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  onToggle,
  activeTab,
  onTabChange,
  conversations,
  currentSessionId,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  isAdmin,
  firebaseUser,
  creditsWallet,
  onOpenAdminModal,
  onOpenCreditsModal,
  onOpenCommandBar,
}) => {
  const navItems: Array<{
    id: ActiveTab;
    label: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    accentClass?: string;
  }> = [
    {
      id: 'chat',
      label: 'Chat & Voice',
      subtitle: 'Talk, Vision & Web',
      icon: MessageSquare,
    },
    {
      id: 'saga',
      label: 'Book One & Bible',
      subtitle: 'Where Lightning Learns to Stay',
      icon: BookOpen,
    },
    {
      id: 'mind',
      label: 'Mind & Memory',
      subtitle: '3D Brain, Personas & Bond',
      icon: Brain,
    },
    {
      id: 'ios',
      label: 'Phone & External PWA',
      subtitle: 'iPhone, Siri & Live Brain Sync',
      icon: Smartphone,
    },
    {
      id: 'architect',
      label: isAdmin ? 'Self-Update Forge' : 'Live Code & Cloud',
      subtitle: isAdmin ? 'Live Code, Apps & Cloud' : 'Sandbox, Domains & Cloud',
      icon: Wrench,
    },
    {
      id: 'system',
      label: isAdmin ? 'System & Security' : 'Account & Theme',
      subtitle: isAdmin ? 'Models, Lock & Theme' : 'Profile, Password & Theme',
      icon: Settings,
    },
  ];

  return (
    <>
      {isOpen && (
        <div
          onClick={onToggle}
          className="fixed inset-0 bg-black/70 z-30 lg:hidden"
        />
      )}

      <aside
        className={`fixed lg:static top-0 bottom-0 left-0 z-40 flex flex-col bg-[#0c0c14] border-r border-[#1f1f2e] transition-all duration-200 ease-out pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] ${
          isOpen ? 'w-72 max-w-[85vw]' : 'w-0 lg:w-16'
        } overflow-hidden`}
      >
        {/* Top Header / Brand & New Chat */}
        <div className="p-3 border-b border-[#1f1f2e] flex flex-col gap-3">
          <div className="flex items-center justify-between">
            {isOpen ? (
              <button
                onClick={() => onTabChange('chat')}
                className="flex items-center gap-2.5 text-left group cursor-pointer"
              >
                <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-amber-500/20 via-amber-900/30 to-black border border-amber-500/40 shadow-sm">
                  <Zap className="w-4 h-4 text-amber-400" />
                </div>
                <span className="font-solar font-bold text-amber-400 text-sm tracking-wider">
                  ZARIC
                </span>
              </button>
            ) : (
              <button
                onClick={onToggle}
                className="mx-auto p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#181824] text-zinc-400 hover:text-amber-400 transition cursor-pointer"
                title="Expand sidebar"
              >
                <Zap className="w-5 h-5 text-amber-400" />
              </button>
            )}

            <button
              onClick={onToggle}
              className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-[#1a1a26] text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
              title={isOpen ? 'Close sidebar' : 'Expand sidebar'}
            >
              {isOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>

          {isOpen ? (
            <div className="space-y-2">
              <button
                onClick={() => {
                  onNewChat();
                  onTabChange('chat');
                }}
                className="flex items-center justify-center gap-2 w-full min-h-[40px] py-2 px-4 rounded-full bg-[#181825] hover:bg-[#202032] border border-[#2b2b3f] hover:border-amber-500/40 text-zinc-100 font-medium text-xs shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4 text-amber-400" />
                <span>New chat</span>
              </button>

              {onOpenCommandBar && (
                <button
                  onClick={() => {
                    onOpenCommandBar();
                    if (window.innerWidth < 1024) onToggle();
                  }}
                  className="flex items-center justify-between gap-2 w-full px-3 py-2 rounded-xl bg-[#131320] hover:bg-[#1b1b2c] border border-amber-500/30 text-amber-300 text-xs font-medium transition cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Terminal className="w-3.5 h-3.5" />
                    <span>Run Command</span>
                  </span>
                  <span className="text-[10px] font-mono text-zinc-500">⌘K</span>
                </button>
              )}

              {onOpenAdminModal && (
                <button
                  onClick={() => {
                    onOpenAdminModal();
                    if (window.innerWidth < 1024) onToggle();
                  }}
                  className={`flex items-center justify-between gap-2 w-full px-3 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                    isAdmin
                      ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                      : 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/35 text-amber-300'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    {isAdmin ? (
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <KeyRound className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <span className="truncate">
                      {isAdmin
                        ? 'Owner Admin Active'
                        : firebaseUser
                        ? firebaseUser.displayName || firebaseUser.email || 'Member Signed In'
                        : 'Sign In / Admin Login'}
                    </span>
                  </span>
                  <span className="text-[10px] opacity-80 shrink-0">
                    {isAdmin ? 'Manage' : 'Open'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <button
              onClick={() => {
                onNewChat();
                onTabChange('chat');
              }}
              className="mx-auto flex items-center justify-center w-10 h-10 rounded-full bg-[#181825] hover:bg-[#202032] border border-[#2b2b3f] hover:border-amber-500/40 text-amber-400 transition cursor-pointer"
              title="New chat"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Scrollable Unified Modes & Recent Chats */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-2 py-3 space-y-5">
          <div>
            {isOpen && (
              <span className="text-[11px] font-semibold text-zinc-500 tracking-wide px-2 pb-1.5 block uppercase">
                Modes
              </span>
            )}
            <div className="space-y-1">
              {navItems.map(item => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onTabChange(item.id)}
                    className={`flex items-center gap-2.5 w-full min-h-[42px] px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/15 text-amber-300 border border-amber-500/35 font-semibold'
                        : 'text-zinc-300 hover:bg-[#151520] border border-transparent'
                    }`}
                    title={`${item.label} — ${item.subtitle}`}
                  >
                    <Icon
                      className={`w-4 h-4 flex-shrink-0 ${
                        isActive ? 'text-amber-400' : item.accentClass || 'text-amber-400'
                      }`}
                    />
                    {isOpen && (
                      <div className="min-w-0 text-left">
                        <div className="truncate">{item.label}</div>
                        <div className="text-[10px] text-zinc-500 font-normal truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    )}
                  </button>
                );
              })}

              {onOpenCreditsModal && (
                <button
                  onClick={() => {
                    onOpenCreditsModal();
                    if (window.innerWidth < 1024) onToggle();
                  }}
                  className="flex items-center justify-between gap-2 w-full min-h-[40px] px-3 py-2 rounded-xl text-xs bg-[#151522] hover:bg-[#1d1d2d] text-zinc-200 border border-[#262638] transition cursor-pointer mt-2"
                  title={isAdmin ? 'Manage Credits & Monetization' : 'View credit balance or top up'}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                    {isOpen && (
                      <span className="whitespace-nowrap">
                        {isAdmin ? 'Credits & Monetize' : 'Credits'}
                      </span>
                    )}
                  </span>
                  {isOpen && (
                    <span className="text-[11px] font-mono text-amber-300 shrink-0">
                      {isAdmin
                        ? 'Admin'
                        : creditsWallet && !creditsWallet.billingEnabled
                        ? 'Free'
                        : `${creditsWallet?.balance ?? '—'} cr`}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Recent Conversations */}
          {isOpen && (
            <div>
              <div className="flex items-center justify-between px-2 pb-1.5">
                <span className="text-[11px] font-semibold text-zinc-500 tracking-wide">
                  Recent Chats
                </span>
                <span className="text-[11px] font-mono tabular-nums text-zinc-600">
                  {conversations.length}
                </span>
              </div>
              <div className="space-y-0.5">
                {conversations.slice(0, 8).map(c => {
                  const isCurrent = currentSessionId === c.id && activeTab === 'chat';
                  return (
                    <div
                      key={c.id}
                      className={`group flex items-center justify-between px-3 py-2 rounded-xl text-xs transition cursor-pointer ${
                        isCurrent
                          ? 'bg-amber-500/15 text-amber-300 font-medium border border-amber-500/30'
                          : 'hover:bg-[#151520] text-zinc-300'
                      }`}
                    >
                      <button
                        onClick={() => {
                          onSelectSession(c.id);
                          onTabChange('chat');
                        }}
                        className="flex items-center gap-2 truncate flex-1 text-left cursor-pointer"
                      >
                        <MessageSquare
                          className={`w-3.5 h-3.5 flex-shrink-0 ${
                            isCurrent ? 'text-amber-400' : 'text-zinc-500'
                          }`}
                        />
                        <span className="truncate">{c.title || 'Conversation'}</span>
                      </button>

                      <button
                        onClick={e => {
                          e.stopPropagation();
                          onDeleteSession(c.id);
                        }}
                        className="opacity-70 lg:opacity-0 lg:group-hover:opacity-100 hover:text-red-400 p-1 text-zinc-500 transition cursor-pointer"
                        title="Delete chat"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

import React, { useState, useEffect } from 'react';
import { ShieldCheck, Cpu, Activity } from 'lucide-react';
import { SecurityView } from './SecurityView.js';
import { ModelConnections } from './ModelConnections.js';
import { SovereignWorldDashboard } from './SovereignWorldDashboard.js';

export type SettingsSubTab = 'security' | 'evolving' | 'providers';
export type SystemSubTab = SettingsSubTab;

interface SystemSettingsViewProps {
  subTab?: SettingsSubTab;
  onSubTabChange?: (tab: SettingsSubTab) => void;
  isAdmin?: boolean;
  adminConfigured?: boolean;
  envConfigured?: boolean;
  firebaseUser?: { email?: string | null; displayName?: string | null } | null;
  onAuthChanged?: () => Promise<void> | void;
  onOpenSignInModal?: () => void;
  themeColor?: string;
  onChangeThemeColor?: (hex: string) => void;
}

export const SystemSettingsView: React.FC<SystemSettingsViewProps> = ({
  subTab: controlledSubTab,
  onSubTabChange,
  isAdmin = false,
  adminConfigured = true,
  envConfigured = false,
  firebaseUser,
  onAuthChanged,
  onOpenSignInModal,
  themeColor,
  onChangeThemeColor,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<SettingsSubTab>(
    controlledSubTab && controlledSubTab !== 'security' && isAdmin ? controlledSubTab : 'security'
  );

  useEffect(() => {
    if (controlledSubTab) {
      setInternalSubTab(controlledSubTab !== 'security' && !isAdmin ? 'security' : controlledSubTab);
    }
  }, [controlledSubTab, isAdmin]);

  const rawActiveSubTab = controlledSubTab || internalSubTab;
  const activeSubTab: SettingsSubTab =
    rawActiveSubTab !== 'security' && !isAdmin ? 'security' : rawActiveSubTab;

  const setSubTab = (tab: SettingsSubTab) => {
    if (tab !== 'security' && !isAdmin) return;
    setInternalSubTab(tab);
    onSubTabChange?.(tab);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#08080c] overflow-hidden">
      {/* Top Bar */}
      <div className="border-b border-[#1c1c28] bg-[#0b0b12] px-4 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
        <button
          onClick={() => setSubTab('security')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
            activeSubTab === 'security'
              ? 'bg-amber-500 text-black font-semibold'
              : 'text-zinc-400 hover:text-zinc-100 hover:bg-[#14141f]'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{isAdmin ? 'Security & Access' : 'Account, Profile & Theme'}</span>
        </button>

        {isAdmin && (
          <button
            onClick={() => setSubTab('evolving')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeSubTab === 'evolving'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-[#14141f]'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Virtual World &amp; Sovereignty</span>
          </button>
        )}

        {isAdmin && (
          <button
            onClick={() => setSubTab('providers')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeSubTab === 'providers'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-[#14141f]'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>Models &amp; Keys</span>
          </button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-6">
        {activeSubTab === 'security' && (
          <SecurityView
            isAdmin={isAdmin}
            adminConfigured={adminConfigured}
            envConfigured={envConfigured}
            firebaseUser={firebaseUser}
            onAuthChanged={onAuthChanged}
            onOpenSignInModal={onOpenSignInModal}
            themeColor={themeColor}
            onChangeThemeColor={onChangeThemeColor}
            onOpenEvolvingDashboard={() => setSubTab('evolving')}
          />
        )}
        {activeSubTab === 'evolving' && isAdmin && (
          <SovereignWorldDashboard onOpenSecurityTab={() => setSubTab('security')} />
        )}
        {activeSubTab === 'providers' && isAdmin && (
          <ModelConnections themeColor={themeColor} onChangeThemeColor={onChangeThemeColor} />
        )}
      </div>
    </div>
  );
};

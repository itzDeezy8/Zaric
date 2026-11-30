import React from 'react';
import { Cpu, Shield } from 'lucide-react';
import { SecurityView } from './SecurityView.js';
import { ModelConnections } from './ModelConnections.js';

export type SystemSubTab = 'security' | 'providers';

interface SystemSettingsViewProps {
  subTab: SystemSubTab;
  onSubTabChange: (sub: SystemSubTab) => void;
  isAdmin: boolean;
  adminConfigured: boolean;
  envConfigured: boolean;
  firebaseUser?: { email?: string | null; displayName?: string | null } | null;
  onAuthChanged: () => Promise<void> | void;
  onOpenSignInModal: () => void;
  themeColor: string;
  onChangeThemeColor: (hex: string) => void;
}

export const SystemSettingsView: React.FC<SystemSettingsViewProps> = ({
  subTab,
  onSubTabChange,
  isAdmin,
  adminConfigured,
  envConfigured,
  firebaseUser,
  onAuthChanged,
  onOpenSignInModal,
  themeColor,
  onChangeThemeColor,
}) => {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="border-b border-[#1f1f2e] bg-[#0a0a10] px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
        <div className="inline-flex rounded-xl bg-[#07070b] border border-[#222232] p-1 gap-1">
          <button
            onClick={() => onSubTabChange('security')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
              subTab === 'security'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Security, Sovereign Lock &amp; Theme</span>
          </button>
          <button
            onClick={() => onSubTabChange('providers')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
              subTab === 'providers'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Models &amp; Keys</span>
          </button>
        </div>
        <span className="hidden sm:inline text-xs text-zinc-500">
          Security controls, providers &amp; visual appearance
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {subTab === 'security' ? (
          <SecurityView
            isAdmin={isAdmin}
            adminConfigured={adminConfigured}
            envConfigured={envConfigured}
            firebaseUser={firebaseUser}
            onAuthChanged={onAuthChanged}
            onOpenSignInModal={onOpenSignInModal}
            themeColor={themeColor}
            onChangeThemeColor={onChangeThemeColor}
          />
        ) : (
          <ModelConnections
            themeColor={themeColor}
            onChangeThemeColor={onChangeThemeColor}
          />
        )}
      </div>
    </div>
  );
};

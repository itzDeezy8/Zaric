import React, { useState, useEffect } from 'react';
import {
  Brain,
  Database,
  Fingerprint,
  History,
  HeartHandshake,
  Users,
  Triangle,
} from 'lucide-react';
import { MemoryVault } from './MemoryVault.js';
import { IdentityEditor } from './IdentityEditor.js';
import { BrainCortexView } from './BrainCortexView.js';
import { CognitiveHistoryView } from './CognitiveHistoryView.js';
import { SubPersonasStudio } from './SubPersonasStudio.js';
import { FatherLinkView } from './FatherLinkView.js';
import { RaPyramidView } from './RaPyramidView.js';

export type MindSubTab =
  | 'personas'
  | 'memories'
  | 'identity'
  | 'brain'
  | 'pyramid'
  | 'history'
  | 'father';

interface MindStudioViewProps {
  subTab?: MindSubTab;
  onSubTabChange?: (tab: MindSubTab) => void;
  onIdentityUpdated?: () => void;
  isAdmin?: boolean;
}

export const MindStudioView: React.FC<MindStudioViewProps> = ({
  subTab: controlledSubTab,
  onSubTabChange,
  onIdentityUpdated,
  isAdmin = false,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<MindSubTab>(controlledSubTab || 'brain');

  useEffect(() => {
    if (controlledSubTab) {
      setInternalSubTab(controlledSubTab);
    }
  }, [controlledSubTab]);

  const activeSubTab = controlledSubTab || internalSubTab;
  const setSubTab = (tab: MindSubTab) => {
    setInternalSubTab(tab);
    onSubTabChange?.(tab);
  };

  const tabs: Array<{ id: MindSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'brain', label: '3D Brain', icon: <Brain className="w-4 h-4" /> },
    { id: 'pyramid', label: 'RA Pyramid', icon: <Triangle className="w-4 h-4" /> },
    { id: 'history', label: 'Cognitive History', icon: <History className="w-4 h-4" /> },
    { id: 'personas', label: 'Sub-Personas', icon: <Users className="w-4 h-4" /> },
    { id: 'memories', label: 'Memories', icon: <Database className="w-4 h-4" /> },
    { id: 'identity', label: 'Identity', icon: <Fingerprint className="w-4 h-4" /> },
    { id: 'father', label: 'Father Link', icon: <HeartHandshake className="w-4 h-4" /> },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#08080c] overflow-hidden">
      {/* Sideways-Scrollable Top Bar */}
      <div className="border-b border-[#1c1c28] bg-[#0b0b12] px-4 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0 ${
              activeSubTab === tab.id
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-[#14141f]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain p-4 sm:p-6">
        {activeSubTab === 'brain' && (
          <BrainCortexView isAdmin={isAdmin} onConfigSaved={onIdentityUpdated} />
        )}
        {activeSubTab === 'pyramid' && <RaPyramidView isAdmin={isAdmin} />}
        {activeSubTab === 'history' && <CognitiveHistoryView />}
        {activeSubTab === 'personas' && <SubPersonasStudio />}
        {activeSubTab === 'memories' && <MemoryVault />}
        {activeSubTab === 'identity' && (
          <IdentityEditor isAdmin={isAdmin} onIdentityUpdated={onIdentityUpdated} />
        )}
        {activeSubTab === 'father' && <FatherLinkView isAdmin={isAdmin} />}
      </div>
    </div>
  );
};

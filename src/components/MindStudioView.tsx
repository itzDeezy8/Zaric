import React from 'react';
import { Brain, Database, Layers } from 'lucide-react';
import { MemoryVault } from './MemoryVault.js';
import { IdentityEditor } from './IdentityEditor.js';
import { BrainCortexView } from './BrainCortexView.js';

export type MindSubTab = 'memories' | 'identity' | 'brain';

interface MindStudioViewProps {
  subTab: MindSubTab;
  onSubTabChange: (sub: MindSubTab) => void;
  onIdentityUpdated: () => void;
}

export const MindStudioView: React.FC<MindStudioViewProps> = ({
  subTab,
  onSubTabChange,
  onIdentityUpdated,
}) => {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="border-b border-[#1f1f2e] bg-[#0a0a10] px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
        <div className="inline-flex rounded-xl bg-[#07070b] border border-[#222232] p-1 gap-1 flex-wrap">
          <button
            onClick={() => onSubTabChange('memories')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
              subTab === 'memories'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Memory Vault</span>
          </button>
          <button
            onClick={() => onSubTabChange('identity')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
              subTab === 'identity'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Identity Core</span>
          </button>
          <button
            onClick={() => onSubTabChange('brain')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
              subTab === 'brain'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span>Brain Cortex</span>
          </button>
        </div>
        <span className="hidden sm:inline text-xs text-zinc-500">
          Persistent memories, identity &amp; computerized brain telemetry
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {subTab === 'memories' ? (
          <MemoryVault />
        ) : subTab === 'brain' ? (
          <BrainCortexView onConfigSaved={onIdentityUpdated} />
        ) : (
          <IdentityEditor onIdentityUpdated={onIdentityUpdated} />
        )}
      </div>
    </div>
  );
};

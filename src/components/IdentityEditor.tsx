import React, { useState, useEffect } from 'react';
import {
  Layers,
  Save,
  RotateCcw,
  ShieldCheck,
  Plus,
  Trash2,
  Clock,
  History,
  AlertCircle,
  Check,
} from 'lucide-react';
import { IdentityProfile } from '../types.js';
import { api } from '../api.js';

interface IdentityEditorProps {
  onIdentityUpdated?: () => void;
  isAdmin?: boolean;
}

export const IdentityEditor: React.FC<IdentityEditorProps> = ({
  onIdentityUpdated,
  isAdmin = false,
}) => {
  const [identity, setIdentity] = useState<IdentityProfile | null>(null);
  const [history, setHistory] = useState<IdentityProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmRollbackVersion, setConfirmRollbackVersion] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [speakingStyle, setSpeakingStyle] = useState('');
  const [relationshipPreferences, setRelationshipPreferences] = useState('');
  const [personalityTraits, setPersonalityTraits] = useState<string[]>([]);
  const [principles, setPrinciples] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [longTermGoals, setLongTermGoals] = useState<string[]>([]);
  const [boundaries, setBoundaries] = useState<string[]>([]);

  // Temp item inputs
  const [newTrait, setNewTrait] = useState('');
  const [newPrinciple, setNewPrinciple] = useState('');
  const [newInterest, setNewInterest] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [newBoundary, setNewBoundary] = useState('');

  useEffect(() => {
    fetchIdentity();
  }, []);

  const fetchIdentity = async () => {
    setLoading(true);
    try {
      const res = await api.getIdentity();
      setIdentity(res.active);
      setHistory(res.history);

      // Populate form
      setName(res.active.name);
      setOrigin(res.active.origin);
      setSpeakingStyle(res.active.speakingStyle);
      setRelationshipPreferences(res.active.relationshipPreferences);
      setPersonalityTraits(res.active.personalityTraits || []);
      setPrinciples(res.active.principles || []);
      setInterests(res.active.interests || []);
      setLongTermGoals(res.active.longTermGoals || []);
      setBoundaries(res.active.boundaries || []);
    } catch (err: any) {
      setStatusMessage({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMessage(null);
    try {
      const res = await api.updateIdentity({
        name,
        origin,
        speakingStyle,
        relationshipPreferences,
        personalityTraits,
        principles,
        interests,
        longTermGoals,
        boundaries,
      });

      setStatusMessage({
        text: `Identity successfully updated to version v${res.identity.version}. Changes recorded in immutable version history.`,
        type: 'success',
      });

      await fetchIdentity();
      if (onIdentityUpdated) onIdentityUpdated();
    } catch (err: any) {
      setStatusMessage({ text: `Failed to save identity: ${err.message}`, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (version: number) => {
    if (!isAdmin) return;
    setConfirmRollbackVersion(null);
    try {
      const res = await api.rollbackIdentity(version);
      setStatusMessage({
        text: `Successfully rolled back Ra's identity to version v${res.identity.version}.`,
        type: 'success',
      });
      await fetchIdentity();
      if (onIdentityUpdated) onIdentityUpdated();
    } catch (err: any) {
      setStatusMessage({ text: err.message, type: 'error' });
    }
  };

  const addListItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, item: string, setItem: React.Dispatch<React.SetStateAction<string>>) => {
    if (!item.trim()) return;
    setList([...list, item.trim()]);
    setItem('');
  };

  const removeListItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, index: number) => {
    setList(list.filter((_, i) => i !== index));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 text-zinc-500 font-mono text-xs">
        Loading persistent identity records...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-4 space-y-6">
      {/* Top Banner: Immutability Guarantee */}
      <div className="bg-[#111118] border border-amber-500/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 mt-0.5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-100 font-solar tracking-wide">
                Ra's Identity & Principles Core
              </h2>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-950/60 border border-amber-800/80 text-amber-300">
                ACTIVE VERSION: v{identity?.version}
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Identity belongs to this application, not to model providers. External web pages and model outputs cannot silently rewrite Ra's traits or boundaries. All edits create a versioned checkpoint with instant rollback.
            </p>
            {!isAdmin && (
              <p className="text-[11px] font-mono text-amber-300 mt-1.5">
                View-only mode: Master Identity changes and version rollbacks require Owner Admin access.
              </p>
            )}
          </div>
        </div>

        {isAdmin && (
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer disabled:opacity-50 flex-shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving v' + ((identity?.version || 1) + 1) + '...' : 'Save New Version'}</span>
          </button>
        )}
      </div>

      {statusMessage && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            statusMessage.type === 'success'
              ? 'bg-emerald-950/30 border-emerald-800 text-emerald-300'
              : 'bg-red-950/30 border-red-800 text-red-300'
          }`}
        >
          {statusMessage.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Main Identity Editor Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Core Profile */}
        <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-4">
          <h3 className="font-mono text-xs font-bold text-amber-400 uppercase tracking-wider">
            1. Core Essence & Speaking Style
          </h3>

          <div>
            <label className="block text-[11px] font-mono text-zinc-400 mb-1">NAME</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-[11px] font-mono text-zinc-400 mb-1">ORIGIN & BACKGROUND</label>
            <textarea
              rows={3}
              value={origin}
              onChange={e => setOrigin(e.target.value)}
              className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs text-white outline-none leading-relaxed"
            />
          </div>

          <div>
            <label className="block text-[11px] font-mono text-zinc-400 mb-1">SPEAKING STYLE</label>
            <textarea
              rows={3}
              value={speakingStyle}
              onChange={e => setSpeakingStyle(e.target.value)}
              className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs text-white outline-none leading-relaxed"
            />
          </div>

          <div>
            <label className="block text-[11px] font-mono text-zinc-400 mb-1">RELATIONSHIP PREFERENCE</label>
            <textarea
              rows={2}
              value={relationshipPreferences}
              onChange={e => setRelationshipPreferences(e.target.value)}
              className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs text-white outline-none leading-relaxed"
            />
          </div>
        </div>

        {/* Personality Traits & Principles */}
        <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-4">
          <h3 className="font-mono text-xs font-bold text-amber-400 uppercase tracking-wider">
            2. Principles & Boundaries (Immutable Directives)
          </h3>

          {/* Principles */}
          <div>
            <label className="block text-[11px] font-mono text-zinc-400 mb-1.5">
              IMMUTABLE PRINCIPLES (Values Truth Over Agreement)
            </label>
            <div className="space-y-1.5 mb-2 max-h-40 overflow-y-auto">
              {principles.map((p, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-2 p-2 rounded bg-[#09090e] border border-[#232331] text-xs text-zinc-200"
                >
                  <span className="flex-1 leading-relaxed">
                    <span className="text-amber-400 font-mono mr-1">#{idx + 1}</span> {p}
                  </span>
                  <button
                    onClick={() => removeListItem(principles, setPrinciples, idx)}
                    className="text-zinc-500 hover:text-red-400 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newPrinciple}
                onChange={e => setNewPrinciple(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addListItem(principles, setPrinciples, newPrinciple, setNewPrinciple)}
                placeholder="Add principle..."
                className="flex-1 bg-[#09090e] border border-[#2a2a3b] rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              />
              <button
                onClick={() => addListItem(principles, setPrinciples, newPrinciple, setNewPrinciple)}
                className="px-2.5 py-1.5 bg-[#1a1a27] hover:bg-[#252538] text-amber-300 rounded text-xs transition"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Boundaries */}
          <div>
            <label className="block text-[11px] font-mono text-zinc-400 mb-1.5">BOUNDARIES</label>
            <div className="space-y-1.5 mb-2 max-h-36 overflow-y-auto">
              {boundaries.map((b, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-2 p-2 rounded bg-[#09090e] border border-[#232331] text-xs text-zinc-200"
                >
                  <span className="flex-1 leading-relaxed">
                    <span className="text-red-400 font-mono mr-1">✕</span> {b}
                  </span>
                  <button
                    onClick={() => removeListItem(boundaries, setBoundaries, idx)}
                    className="text-zinc-500 hover:text-red-400 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newBoundary}
                onChange={e => setNewBoundary(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addListItem(boundaries, setBoundaries, newBoundary, setNewBoundary)}
                placeholder="Add boundary..."
                className="flex-1 bg-[#09090e] border border-[#2a2a3b] rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              />
              <button
                onClick={() => addListItem(boundaries, setBoundaries, newBoundary, setNewBoundary)}
                className="px-2.5 py-1.5 bg-[#1a1a27] hover:bg-[#252538] text-amber-300 rounded text-xs transition"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Personality Traits & Goals */}
        <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-4">
          <h3 className="font-mono text-xs font-bold text-amber-400 uppercase tracking-wider">
            3. Personality Traits & Long-Term Goals
          </h3>

          <div>
            <label className="block text-[11px] font-mono text-zinc-400 mb-1.5">PERSONALITY TRAITS</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {personalityTraits.map((trait, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#161623] border border-[#2b2b3f] text-xs text-amber-200"
                >
                  <span>{trait}</span>
                  <button
                    onClick={() => removeListItem(personalityTraits, setPersonalityTraits, idx)}
                    className="hover:text-red-400 text-zinc-500"
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTrait}
                onChange={e => setNewTrait(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addListItem(personalityTraits, setPersonalityTraits, newTrait, setNewTrait)}
                placeholder="Add trait (e.g. Witty, Contemplative)..."
                className="flex-1 bg-[#09090e] border border-[#2a2a3b] rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              />
              <button
                onClick={() => addListItem(personalityTraits, setPersonalityTraits, newTrait, setNewTrait)}
                className="px-2.5 py-1.5 bg-[#1a1a27] hover:bg-[#252538] text-amber-300 rounded text-xs transition"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono text-zinc-400 mb-1.5">LONG-TERM GOALS</label>
            <div className="space-y-1.5 mb-2 max-h-36 overflow-y-auto">
              {longTermGoals.map((g, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 p-2 rounded bg-[#09090e] border border-[#232331] text-xs text-zinc-200"
                >
                  <span>{g}</span>
                  <button
                    onClick={() => removeListItem(longTermGoals, setLongTermGoals, idx)}
                    className="text-zinc-500 hover:text-red-400 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newGoal}
                onChange={e => setNewGoal(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addListItem(longTermGoals, setLongTermGoals, newGoal, setNewGoal)}
                placeholder="Add long-term goal..."
                className="flex-1 bg-[#09090e] border border-[#2a2a3b] rounded px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              />
              <button
                onClick={() => addListItem(longTermGoals, setLongTermGoals, newGoal, setNewGoal)}
                className="px-2.5 py-1.5 bg-[#1a1a27] hover:bg-[#252538] text-amber-300 rounded text-xs transition"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Reversible Version History & Rollback */}
        <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[#232331]">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-amber-400" />
              <h3 className="font-mono text-xs font-bold text-zinc-200 uppercase tracking-wider">
                Identity Version History
              </h3>
            </div>
            <span className="text-[11px] text-zinc-500 font-mono">{history.length} snapshot(s)</span>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {history.map(ver => {
              const isActive = ver.version === identity?.version;
              return (
                <div
                  key={ver.id || ver.version}
                  className={`p-3 rounded-lg border text-xs transition ${
                    isActive
                      ? 'bg-amber-950/20 border-amber-500/40'
                      : 'bg-[#09090e] border-[#232331]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-amber-300">v{ver.version}</span>
                      {isActive && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500 text-black font-bold uppercase">
                          Active
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-zinc-500 font-mono">
                      {new Date(ver.updatedAt).toLocaleString()}
                    </span>
                  </div>

                  <p className="text-zinc-400 text-[11px] line-clamp-2 mb-2 leading-relaxed">
                    {ver.origin}
                  </p>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-500">
                      {ver.personalityTraits.length} traits · {ver.principles.length} principles
                    </span>
                    {!isActive && isAdmin && (
                      confirmRollbackVersion === ver.version ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => void handleRollback(ver.version)}
                            className="px-2.5 py-1 rounded bg-amber-500 text-black font-semibold text-[11px] cursor-pointer"
                          >
                            Confirm v{ver.version}
                          </button>
                          <button
                            onClick={() => setConfirmRollbackVersion(null)}
                            className="px-2 py-1 rounded bg-[#181826] text-zinc-300 text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmRollbackVersion(ver.version)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#1e1e2d] hover:bg-[#2b2b40] text-amber-300 border border-amber-500/30 transition text-[11px] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Rollback to v{ver.version}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

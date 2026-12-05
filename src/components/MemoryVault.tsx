import React, { useState, useEffect } from 'react';
import {
  Database,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Trash2,
  Edit3,
  Filter,
  Shield,
  Lightbulb,
  Check,
  AlertCircle,
  Tag,
  Clock,
  ExternalLink,
  Pin,
  PinOff,
} from 'lucide-react';
import { MemoryCategory, MemoryItem } from '../types.js';
import { api } from '../api.js';

export const MemoryVault: React.FC = () => {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'approved' | 'candidates'>('approved');

  // Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMemory, setEditingMemory] = useState<MemoryItem | null>(null);

  // Form fields
  const [formCategory, setFormCategory] = useState<MemoryCategory>('idea');
  const [formContent, setFormContent] = useState('');
  const [formSource, setFormSource] = useState('');
  const [formSourceType, setFormSourceType] = useState<MemoryItem['sourceType']>('user_statement');
  const [formImportance, setFormImportance] = useState(3);
  const [formTags, setFormTags] = useState('');
  const [formApproved, setFormApproved] = useState(true);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    fetchMemories();
  }, [search, selectedCategory]);

  useEffect(() => {
    const handleLiveMemoryUpdate = () => {
      void fetchMemories();
    };
    window.addEventListener('zaric-memory-updated', handleLiveMemoryUpdate);
    return () => {
      window.removeEventListener('zaric-memory-updated', handleLiveMemoryUpdate);
    };
  }, [search, selectedCategory]);

  const fetchMemories = async () => {
    setLoading(true);
    try {
      const res = await api.getMemories({
        search: search || undefined,
        category: selectedCategory !== 'all' ? selectedCategory : undefined,
      });
      setMemories(res.memories);
      setVaultError(null);
    } catch (err: any) {
      setVaultError(err?.message || 'Failed to load memories.');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (id: string, approved: boolean) => {
    try {
      setVaultError(null);
      await api.approveMemory(id, approved);
      await fetchMemories();
    } catch (err: any) {
      setVaultError(err?.message || 'Failed to update approval status.');
    }
  };

  const handlePin = async (id: string, pinned: boolean) => {
    try {
      setVaultError(null);
      await api.pinMemory(id, pinned);
      await fetchMemories();
    } catch (err: any) {
      setVaultError(err?.message || 'Failed to update pin status.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      setVaultError(null);
      await api.deleteMemory(id);
      setConfirmDeleteId(null);
      await fetchMemories();
    } catch (err: any) {
      setVaultError(err?.message || 'Failed to delete memory.');
    }
  };

  const handleSaveMemory = async () => {
    if (!formContent.trim()) return;

    try {
      const tagsArray = formTags.split(',').map(t => t.trim()).filter(Boolean);

      if (editingMemory) {
        await api.updateMemory(editingMemory.id, {
          category: formCategory,
          content: formContent.trim(),
          source: formSource.trim(),
          sourceType: formSourceType,
          importance: formImportance,
          tags: tagsArray,
          approved: formApproved,
        });
      } else {
        await api.addMemory({
          category: formCategory,
          content: formContent.trim(),
          source: formSource.trim() || 'Operator Direct Entry',
          sourceType: formSourceType,
          importance: formImportance,
          tags: tagsArray,
          approved: formApproved,
        });
      }

      setShowAddModal(false);
      setEditingMemory(null);
      resetForm();
      await fetchMemories();
    } catch (err: any) {
      setVaultError(err?.message || 'Failed to save memory.');
    }
  };

  const openEdit = (mem: MemoryItem) => {
    setEditingMemory(mem);
    setFormCategory(mem.category);
    setFormContent(mem.content);
    setFormSource(mem.source);
    setFormSourceType(mem.sourceType);
    setFormImportance(mem.importance || 3);
    setFormTags((mem.tags || []).join(', '));
    setFormApproved(mem.approved);
    setShowAddModal(true);
  };

  const resetForm = () => {
    setFormCategory('idea');
    setFormContent('');
    setFormSource('');
    setFormSourceType('user_statement');
    setFormImportance(3);
    setFormTags('');
    setFormApproved(true);
  };

  const sortPinnedFirst = (list: MemoryItem[]) =>
    [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  const approvedMemories = sortPinnedFirst(memories.filter(m => m.approved));
  const candidateMemories = sortPinnedFirst(memories.filter(m => !m.approved));
  const displayList = activeTab === 'approved' ? approvedMemories : candidateMemories;

  const categories: { id: string; label: string }[] = [
    { id: 'all', label: 'All Categories' },
    { id: 'user_fact', label: 'User Statements' },
    { id: 'idea', label: 'Ideas & Concepts' },
    { id: 'project_decision', label: 'Project Decisions' },
    { id: 'verified_research', label: 'Verified Research' },
    { id: 'inference', label: 'Inferences' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-4 space-y-4">
      {/* Header Banner */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 mt-0.5">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-zinc-100 font-solar tracking-wide">
                Persistent Memory & Knowledge Vault
              </h2>
              <span className="text-[11px] font-mono text-zinc-400">
                ({approvedMemories.length} Active in Context · {candidateMemories.length} Pending Review)
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Memories survive model switches and application restarts. Model guesses remain unapproved candidates until confirmed by you. Only approved records are retrieved into Ra's context budget.
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            resetForm();
            setEditingMemory(null);
            setShowAddModal(true);
          }}
          className="flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer flex-shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Record New Memory</span>
        </button>
      </div>

      {vaultError && (
        <div className="bg-red-950/50 border border-red-800/80 text-red-200 rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
          <span>{vaultError}</span>
          <button
            onClick={() => setVaultError(null)}
            className="text-red-300 hover:text-white cursor-pointer text-xs font-medium"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segmented Controls: Approved vs Candidates, Search & Filters */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-3 flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
        {/* Approved vs Pending Tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#09090e] border border-[#232331] rounded-lg w-full md:w-auto">
          <button
            onClick={() => setActiveTab('approved')}
            className={`flex-1 md:flex-none px-3.5 py-1.5 rounded text-xs font-medium transition cursor-pointer ${
              activeTab === 'approved'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
          >
            Approved Vault ({approvedMemories.length})
          </button>
          <button
            onClick={() => setActiveTab('candidates')}
            className={`flex-1 md:flex-none px-3.5 py-1.5 rounded text-xs font-medium transition cursor-pointer ${
              activeTab === 'candidates'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
            }`}
          >
            Candidate Proposals ({candidateMemories.length})
          </button>
        </div>

        {/* Search Input & Category Dropdown */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search memories, tags, or sources..."
              className="w-full bg-[#09090e] border border-[#2a2a3b] rounded-lg pl-8 pr-3 py-1.5 text-base sm:text-xs text-white outline-none focus:border-amber-500/50"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="bg-[#09090e] border border-[#2a2a3b] text-zinc-300 rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-amber-500/50 cursor-pointer"
          >
            {categories.map(c => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Retrieval Transparency Panel */}
      <div className="bg-[#0e0e16] border border-[#222232] rounded-xl px-4 py-3 text-xs text-zinc-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-2.5">
          <Lightbulb className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
          <p className="leading-relaxed">
            <span className="text-zinc-200 font-medium">How retrieval works:</span>{' '}
            Pinned memories load first on every turn, followed by the strongest keyword, tag, category, and importance matches inside Ra&apos;s active context budget.
          </p>
        </div>
        <span className="font-mono text-[11px] text-amber-300/90 shrink-0">
          {approvedMemories.filter(m => m.pinned).length} Pinned Always-On
        </span>
      </div>

      {/* Memory List */}
      {loading ? (
        <div className="p-12 text-center text-xs font-mono text-zinc-500">
          Querying persistent memory database...
        </div>
      ) : displayList.length === 0 ? (
        <div className="bg-[#111118] border border-[#232331] rounded-xl p-12 text-center text-zinc-500 text-xs">
          {activeTab === 'approved'
            ? 'No approved memories found matching the current filters.'
            : 'No pending candidate memories awaiting review. Suggestions from conversations will appear here.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {displayList.map(mem => (
            <div
              key={mem.id}
              className={`p-4 rounded-xl border text-xs flex flex-col justify-between transition ${
                mem.approved
                  ? 'bg-[#111118] border-[#232331] hover:border-amber-500/30'
                  : 'bg-[#14121a] border-amber-900/40 hover:border-amber-700/60'
              }`}
            >
              <div>
                {/* Card Top: Category & Approval Status */}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-[10px] uppercase font-bold text-amber-400">
                      [{mem.category.replace('_', ' ')}]
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span className="font-mono text-[10px] text-zinc-400">
                      {mem.sourceType === 'user_statement' ? 'USER DIRECT' : mem.sourceType.toUpperCase()}
                    </span>
                    {mem.pinned && (
                      <>
                        <span className="text-zinc-600">·</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-amber-300">
                          <Pin className="w-3 h-3" />
                          PINNED
                        </span>
                      </>
                    )}
                  </div>

                  <span className="font-mono text-[10px] text-zinc-500">
                    ★ {mem.importance || 3}/5
                  </span>
                </div>

                {/* Content */}
                <p className="text-zinc-200 text-xs leading-relaxed mb-3">
                  {mem.content}
                </p>

                {/* Tags */}
                {mem.tags && mem.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-3">
                    {mem.tags.map((t, idx) => (
                      <span
                        key={idx}
                        className="px-2 py-0.5 rounded bg-[#161624] border border-[#27273d] text-[10px] text-zinc-400 font-mono"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Card Footer: Source & Actions */}
              <div className="pt-3 border-t border-[#1d1d2b] flex items-center justify-between gap-2 text-[10px] text-zinc-500 font-mono">
                <div className="flex items-center gap-1 truncate max-w-[200px]" title={mem.source}>
                  <Clock className="w-3 h-3 text-zinc-500 flex-shrink-0" />
                  <span className="truncate">{mem.source}</span>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    onClick={() => handlePin(mem.id, !mem.pinned)}
                    className={`p-1.5 rounded transition cursor-pointer ${
                      mem.pinned
                        ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                        : 'hover:bg-zinc-800 text-zinc-400 hover:text-amber-300'
                    }`}
                    title={mem.pinned ? 'Unpin from always-on context' : 'Pin so Ra always loads this first'}
                  >
                    {mem.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                  </button>

                  {!mem.approved ? (
                    <button
                      onClick={() => handleApprove(mem.id, true)}
                      className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-black font-bold text-[10px] transition cursor-pointer"
                    >
                      Approve for Vault
                    </button>
                  ) : (
                    <button
                      onClick={() => handleApprove(mem.id, false)}
                      className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400 text-[10px] transition cursor-pointer"
                      title="Move to unapproved candidates"
                    >
                      Revoke
                    </button>
                  )}

                  <button
                    onClick={() => openEdit(mem)}
                    className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                    title="Edit memory"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>

                  {confirmDeleteId === mem.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleDelete(mem.id)}
                        className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white text-[10px] font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-1.5 py-1 rounded bg-zinc-800 text-zinc-300 text-[10px] cursor-pointer"
                      >
                        Keep it
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(mem.id)}
                      className="p-1.5 rounded hover:bg-red-950 text-zinc-500 hover:text-red-400 transition cursor-pointer"
                      title="Delete permanently"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#111118] border border-[#2a2a3b] rounded-xl max-w-lg w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#232331]">
              <h3 className="font-semibold text-zinc-100 text-sm">
                {editingMemory ? 'Edit Memory Entry' : 'Record New Memory Entry'}
              </h3>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setEditingMemory(null);
                }}
                className="text-zinc-400 hover:text-zinc-200"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">CATEGORY</label>
                <select
                  value={formCategory}
                  onChange={e => setFormCategory(e.target.value as MemoryCategory)}
                  className="w-full bg-[#09090e] border border-[#2a2a3b] text-zinc-200 rounded-lg px-3 py-2 text-xs outline-none"
                >
                  <option value="user_fact">User Statement / Fact (Highest Context Priority)</option>
                  <option value="idea">Idea & Concept</option>
                  <option value="project_decision">Project Architectural Decision</option>
                  <option value="verified_research">Verified External Research</option>
                  <option value="inference">Model Inference (Separated from established facts)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">MEMORY CONTENT</label>
                <textarea
                  rows={3}
                  value={formContent}
                  onChange={e => setFormContent(e.target.value)}
                  placeholder="State the fact, decision, or idea clearly..."
                  className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-2 text-xs text-white outline-none leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono text-zinc-400 mb-1">SOURCE / ORIGIN</label>
                  <input
                    type="text"
                    value={formSource}
                    onChange={e => setFormSource(e.target.value)}
                    placeholder="e.g. Session conversation, doc link"
                    className="w-full bg-[#09090e] border border-[#2a2a3b] rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-zinc-400 mb-1">SOURCE TYPE</label>
                  <select
                    value={formSourceType}
                    onChange={e => setFormSourceType(e.target.value as any)}
                    className="w-full bg-[#09090e] border border-[#2a2a3b] text-zinc-200 rounded-lg px-3 py-2 text-xs outline-none"
                  >
                    <option value="user_statement">User Statement</option>
                    <option value="verified_research">Verified Research</option>
                    <option value="model_suggestion">Model Suggestion</option>
                    <option value="inference">Inference</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono text-zinc-400 mb-1">TAGS (COMMA SEPARATED)</label>
                  <input
                    type="text"
                    value={formTags}
                    onChange={e => setFormTags(e.target.value)}
                    placeholder="e.g. architecture, security, auth"
                    className="w-full bg-[#09090e] border border-[#2a2a3b] rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono text-zinc-400 mb-1">IMPORTANCE (1-5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={formImportance}
                    onChange={e => setFormImportance(Number(e.target.value))}
                    className="w-full bg-[#09090e] border border-[#2a2a3b] rounded-lg px-3 py-2 text-xs text-white outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="formApproved"
                  checked={formApproved}
                  onChange={e => setFormApproved(e.target.checked)}
                  className="rounded bg-[#09090e] border-zinc-700 text-amber-500 focus:ring-0"
                />
                <label htmlFor="formApproved" className="text-xs text-zinc-300">
                  Approved for active context retrieval in reasoning turns
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#232331]">
              <button
                onClick={() => {
                  setShowAddModal(false);
                  setEditingMemory(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveMemory}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition"
              >
                Save Memory
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

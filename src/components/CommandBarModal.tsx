import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Sparkles, Terminal, X } from 'lucide-react';
import { RA_COMMAND_CATALOG, RaCommandCatalogItem } from '../lib/raCommands.js';

interface CommandBarModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExecuteInput: (rawCommand: string) => Promise<{ ok: boolean; message: string }>;
}

export const CommandBarModal: React.FC<CommandBarModalProps> = ({
  isOpen,
  onClose,
  onExecuteInput,
}) => {
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setFeedback(null);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const filtered = useMemo<RaCommandCatalogItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return RA_COMMAND_CATALOG.slice(0, 10);
    return RA_COMMAND_CATALOG.filter(
      item =>
        item.label.toLowerCase().includes(q) ||
        item.command.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    ).slice(0, 10);
  }, [query]);

  if (!isOpen) return null;

  const runCommand = async (raw: string) => {
    if (!raw.trim() || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onExecuteInput(raw.trim());
      setFeedback(res);
      if (res.ok) {
        setQuery('');
        setTimeout(() => onClose(), 320);
      }
    } catch (err: any) {
      setFeedback({ ok: false, message: err?.message || 'Command failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 pt-[8vh]"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#0e1018] border border-amber-500/35 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
      >
        <form
          onSubmit={e => {
            e.preventDefault();
            void runCommand(query);
          }}
          className="flex items-center gap-2.5 px-4 py-3 border-b border-zinc-800 bg-[#121521]"
        >
          <Terminal className="w-4 h-4 text-amber-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Command anything: 'open unreal', 'color cyan and launch windows', 'remember pin 4812'..."
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none"
          />
          <button
            type="submit"
            disabled={busy || !query.trim()}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{busy ? 'Running...' : 'Run'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
            title="Close (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        {feedback && (
          <div
            className={`px-4 py-2 text-xs border-b ${
              feedback.ok
                ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200'
                : 'bg-red-950/40 border-red-800/60 text-red-200'
            }`}
          >
            {feedback.message}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          <div className="px-2 py-1 text-[11px] font-medium text-zinc-400 flex items-center justify-between">
            <span>Quick Commands (or type any natural instruction)</span>
            <span className="font-mono text-zinc-500">Ctrl+K / Cmd+K</span>
          </div>

          {filtered.map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => void runCommand(item.command)}
              className="w-full text-left px-3 py-2.5 rounded-xl bg-[#131724] hover:bg-[#1b2236] border border-zinc-800/80 hover:border-amber-500/40 flex items-center justify-between gap-3 transition cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-100">{item.label}</span>
                  <span className="text-[10px] font-mono text-amber-300/90 bg-amber-500/10 px-1.5 py-0.5 rounded">
                    {item.command}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5 truncate">{item.description}</div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            </button>
          ))}

          {filtered.length === 0 && (
            <div className="py-6 px-4 text-center text-xs text-zinc-400 space-y-2">
              <p>Press <strong className="text-amber-300">Enter</strong> to let Ra interpret and execute your natural-language command across all features.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

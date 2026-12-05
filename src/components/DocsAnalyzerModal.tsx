import React, { useRef, useState } from 'react';
import {
  FileText,
  Upload,
  Sparkles,
  Table2,
  MessageSquare,
  X,
  ArrowUp,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Send,
} from 'lucide-react';
import { api } from '../api.js';

interface DocsAnalyzerModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeSystemRole?: string;
  onSendResultToChat?: (summaryText: string) => void;
}

interface QaMessage {
  role: 'user' | 'model';
  text: string;
}

const ACCEPTED_DOC_EXTENSIONS = ['.pdf', '.docx', '.xlsx', '.pptx'];
const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

export function resolveClientDocMime(file: File): string | null {
  const lower = file.name.toLowerCase();
  const matchedExt = ACCEPTED_DOC_EXTENSIONS.find(ext => lower.endsWith(ext));
  if (matchedExt) return MIME_BY_EXT[matchedExt];
  if (Object.values(MIME_BY_EXT).includes(file.type)) return file.type;
  return null;
}

export const DocsAnalyzerModal: React.FC<DocsAnalyzerModalProps> = ({
  isOpen,
  onClose,
  activeSystemRole,
  onSendResultToChat,
}) => {
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'summary' | 'structured' | 'qa'>('summary');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summaryOutput, setSummaryOutput] = useState<string | null>(null);
  const [structuredOutput, setStructuredOutput] = useState<{
    documentType: string;
    title: string;
    executiveSummary: string;
    keyPoints: string[];
    entities: string[];
    metricsAndTables: Array<{ label: string; value: string; context: string }>;
    actionItems: string[];
  } | null>(null);
  const [structuredRawMarkdown, setStructuredRawMarkdown] = useState<string | null>(null);
  const [qaHistory, setQaHistory] = useState<QaMessage[]>([]);
  const [qaInput, setQaInput] = useState('');
  const [lastTransport, setLastTransport] = useState<'inlineData' | 'filesApi' | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    const resolvedMime = resolveClientDocMime(file);
    if (!resolvedMime) {
      setError('Please select a PDF (.pdf), Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) file.');
      return;
    }
    if (file.size > 45 * 1024 * 1024) {
      setError('Maximum document size is 45 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setError(null);
      setSelectedFile({
        name: file.name,
        mimeType: resolvedMime,
        size: file.size,
        dataUrl: String(reader.result || ''),
      });
      setSummaryOutput(null);
      setStructuredOutput(null);
      setStructuredRawMarkdown(null);
      setQaHistory([]);
      setLastTransport(null);
      setLastLatencyMs(null);
    };
    reader.onerror = () => setError('Could not read the selected file.');
    reader.readAsDataURL(file);
  };

  const runAnalysis = async (mode: 'summary' | 'structured') => {
    if (!selectedFile || isAnalyzing) return;
    setActiveTab(mode);
    setIsAnalyzing(true);
    setError(null);
    try {
      const res = await api.analyzeDocument({
        fileName: selectedFile.name,
        mimeType: selectedFile.mimeType,
        dataUrl: selectedFile.dataUrl,
        mode,
        systemRole: activeSystemRole,
      });
      setLastTransport(res.transport);
      setLastLatencyMs(res.latencyMs);
      if (mode === 'summary') {
        setSummaryOutput(res.analysis);
      } else {
        setStructuredOutput(res.structuredData || null);
        setStructuredRawMarkdown(res.analysis);
      }
    } catch (err: any) {
      setError(err?.message || 'Document analysis failed.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAskQuestion = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = qaInput.trim();
    if (!selectedFile || !q || isAnalyzing) return;
    setActiveTab('qa');
    setQaInput('');
    setIsAnalyzing(true);
    setError(null);

    const priorHistory = [...qaHistory];
    setQaHistory(prev => [...prev, { role: 'user', text: q }]);

    try {
      const res = await api.analyzeDocument({
        fileName: selectedFile.name,
        mimeType: selectedFile.mimeType,
        dataUrl: selectedFile.dataUrl,
        mode: 'qa',
        question: q,
        history: priorHistory,
        systemRole: activeSystemRole,
      });
      setLastTransport(res.transport);
      setLastLatencyMs(res.latencyMs);
      setQaHistory(prev => [...prev, { role: 'model', text: res.analysis }]);
    } catch (err: any) {
      setQaHistory(priorHistory);
      setQaInput(q);
      setError(err?.message || 'Question failed on document.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCopyStructuredJson = async () => {
    if (!structuredOutput) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(structuredOutput, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const activeShareText =
    activeTab === 'summary'
      ? summaryOutput
      : activeTab === 'structured'
      ? structuredRawMarkdown
      : qaHistory.length > 0
      ? qaHistory.map(m => `${m.role === 'user' ? 'Question' : 'Analysis'}: ${m.text}`).join('\n\n')
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0e0e17] border border-[#28283c] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#222234] bg-[#12121d]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center">
              <FileText className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">Analyze Docs &amp; Files</h2>
              <p className="text-[11px] text-zinc-400">
                Powered by <span className="font-mono text-amber-300">gemini-4-hydrogen</span> · PDF, DOCX, XLSX, PPTX
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#1e1e2e] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
            aria-label="Close document analyzer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.xlsx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            onChange={e => {
              handleFileChange(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* File Drop / Pick Area */}
          <div
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault();
              handleFileChange(e.dataTransfer.files?.[0]);
            }}
            className="rounded-2xl border border-dashed border-[#32324c] bg-[#131320] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#1a1a2c] border border-[#2d2d45] flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4 text-amber-400" />
              </div>
              <div className="min-w-0">
                {selectedFile ? (
                  <>
                    <div className="text-xs font-semibold text-zinc-100 truncate">{selectedFile.name}</div>
                    <div className="text-[11px] text-zinc-400 flex flex-wrap items-center gap-2 mt-0.5">
                      <span>{formatFileSize(selectedFile.size)}</span>
                      <span>·</span>
                      <span className="font-mono text-[10px] text-emerald-400">
                        {selectedFile.size > 14 * 1024 * 1024 ? 'Gemini Files API' : 'inlineData'}
                      </span>
                      {lastTransport && lastLatencyMs !== null && (
                        <>
                          <span>·</span>
                          <span className="text-zinc-500 font-mono text-[10px]">{lastLatencyMs}ms</span>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-medium text-zinc-200">
                      Drop a document here or choose a file
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      Supports PDF (.pdf), Word (.docx), Excel (.xlsx), PowerPoint (.pptx) up to 45 MB
                    </div>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[#1d1d2e] hover:bg-[#26263d] border border-[#32324c] text-xs font-medium text-zinc-100 transition cursor-pointer shrink-0"
            >
              {selectedFile ? 'Replace File' : 'Upload File'}
            </button>
          </div>

          {/* Action Bar */}
          {selectedFile && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void runAnalysis('summary')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer disabled:opacity-50 ${
                    activeTab === 'summary'
                      ? 'bg-amber-500/15 border-amber-500/45 text-amber-200'
                      : 'bg-[#151522] border-[#29293d] text-zinc-300 hover:bg-[#1c1c2e]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Summarize Key Points</span>
                </button>

                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={() => void runAnalysis('structured')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer disabled:opacity-50 ${
                    activeTab === 'structured'
                      ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200'
                      : 'bg-[#151522] border-[#29293d] text-zinc-300 hover:bg-[#1c1c2e]'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Extract Structured Data</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('qa')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                    activeTab === 'qa'
                      ? 'bg-purple-500/15 border-purple-500/45 text-purple-200'
                      : 'bg-[#151522] border-[#29293d] text-zinc-300 hover:bg-[#1c1c2e]'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-purple-400" />
                  <span>Ask Grounded Q&amp;A</span>
                </button>
              </div>

              {onSendResultToChat && activeShareText && (
                <button
                  type="button"
                  onClick={() => {
                    onSendResultToChat(
                      `Document Analysis (${selectedFile.name}):\n\n${activeShareText}`
                    );
                    onClose();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1b1b2c] hover:bg-[#232338] border border-[#31314a] text-xs text-zinc-200 transition cursor-pointer"
                >
                  <Send className="w-3 h-3 text-amber-400" />
                  <span>Use in Main Chat</span>
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-800/70 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {isAnalyzing && activeTab !== 'qa' && (
            <div className="p-6 rounded-2xl bg-[#12121c] border border-[#252538] flex items-center justify-center gap-2.5 text-xs text-zinc-300">
              <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
              <span>Analyzing &ldquo;{selectedFile?.name}&rdquo; with gemini-4-hydrogen...</span>
            </div>
          )}

          {/* Summary View */}
          {selectedFile && activeTab === 'summary' && summaryOutput && !isAnalyzing && (
            <div className="p-4 rounded-2xl bg-[#12121c] border border-[#262639] space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Document Summary</span>
              </div>
              <div className="text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed">
                {summaryOutput}
              </div>
            </div>
          )}

          {/* Structured Extraction View */}
          {selectedFile && activeTab === 'structured' && structuredOutput && !isAnalyzing && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[#12121c] border border-[#262639] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                      {structuredOutput.documentType}
                    </div>
                    <h3 className="text-sm font-semibold text-white">{structuredOutput.title}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyStructuredJson()}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1a1a28] hover:bg-[#242436] border border-[#2e2e44] text-[11px] text-zinc-300 cursor-pointer"
                  >
                    {copiedJson ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-400">Copied JSON</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy JSON</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {structuredOutput.executiveSummary}
                </p>
              </div>

              {structuredOutput.keyPoints?.length > 0 && (
                <div className="p-4 rounded-2xl bg-[#12121c] border border-[#262639] space-y-1.5">
                  <h4 className="text-xs font-semibold text-zinc-200">Key Points</h4>
                  <ul className="space-y-1 text-xs text-zinc-300">
                    {structuredOutput.keyPoints.map((kp, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-amber-400 mt-0.5">•</span>
                        <span>{kp}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {structuredOutput.metricsAndTables?.length > 0 && (
                <div className="p-4 rounded-2xl bg-[#12121c] border border-[#262639] space-y-2">
                  <h4 className="text-xs font-semibold text-zinc-200">Extracted Data &amp; Figures</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {structuredOutput.metricsAndTables.map((row, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded-xl bg-[#0b0b12] border border-[#232336]"
                      >
                        <div className="text-[10px] font-mono uppercase text-zinc-400">{row.label}</div>
                        <div className="text-xs font-semibold text-emerald-300 mt-0.5">{row.value}</div>
                        {row.context && (
                          <div className="text-[11px] text-zinc-500 mt-0.5">{row.context}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {structuredOutput.entities?.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-[#12121c] border border-[#262639] space-y-1.5">
                    <h4 className="text-xs font-semibold text-zinc-200">Entities Named</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {structuredOutput.entities.map((ent, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-md bg-[#1a1a28] border border-[#2c2c42] text-[11px] text-zinc-300"
                        >
                          {ent}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {structuredOutput.actionItems?.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-[#12121c] border border-[#262639] space-y-1.5">
                    <h4 className="text-xs font-semibold text-zinc-200">Action Items</h4>
                    <ul className="space-y-1 text-xs text-zinc-300">
                      {structuredOutput.actionItems.map((item, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="text-emerald-400">→</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Grounded Q&A View */}
          {selectedFile && activeTab === 'qa' && (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#12121c] border border-[#262639] p-3.5 min-h-[180px] max-h-[300px] overflow-y-auto space-y-3">
                {qaHistory.length === 0 ? (
                  <p className="text-xs text-zinc-400 text-center py-8">
                    Ask any question grounded strictly in &ldquo;{selectedFile.name}&rdquo;. Follow-up turns maintain context.
                  </p>
                ) : (
                  qaHistory.map((turn, idx) => (
                    <div
                      key={idx}
                      className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-xs whitespace-pre-wrap leading-relaxed ${
                          turn.role === 'user'
                            ? 'bg-[#252538] text-zinc-100 border border-[#34344d]'
                            : 'bg-[#171726] text-zinc-200 border border-[#28283e]'
                        }`}
                      >
                        {turn.text}
                      </div>
                    </div>
                  ))
                )}
                {isAnalyzing && (
                  <div className="flex items-center gap-2 text-xs text-zinc-400">
                    <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                    <span>Reading document...</span>
                  </div>
                )}
              </div>

              <form onSubmit={e => void handleAskQuestion(e)} className="flex items-center gap-2">
                <input
                  type="text"
                  value={qaInput}
                  onChange={e => setQaInput(e.target.value)}
                  placeholder={`Ask a question about ${selectedFile.name}...`}
                  className="flex-1 px-3.5 py-2 rounded-xl bg-[#151523] border border-[#2b2b40] text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/60"
                />
                <button
                  type="submit"
                  disabled={!qaInput.trim() || isAnalyzing}
                  className="p-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold disabled:opacity-40 transition cursor-pointer"
                  title="Send question"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

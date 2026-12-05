import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowUp,
  AudioLines,
  BookOpen,
  Sparkles,
  Shield,
  Database,
  Eye,
  FileCode,
  Search,
  MapPin,
  AlertTriangle,
  Mic,
  Volume2,
  Copy,
  Check,
  Paperclip,
  ChevronDown,
  Globe,
  Code2,
  MessageSquare,
  FastForward,
  Plus,
  ExternalLink,
  Image as ImageIcon,
  FileText,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ConversationSession,
  GroundingSource,
  ProviderType,
  ProposedFileChange,
  SubPersonaProfile,
  TaskMode,
} from '../types.js';
import { api } from '../api.js';
import { tryParseChatControlCommand } from '../lib/raCommands.js';
import { VoiceModal } from './VoiceModal.js';
import { CharacterPortrait } from './CharacterPortrait.js';
import { DocsAnalyzerModal, resolveClientDocMime } from './DocsAnalyzerModal.js';

interface ChatViewProps {
  currentSession: ConversationSession | null;
  onSessionUpdated: (session: ConversationSession) => void;
  onRefreshData?: () => void;
  onNavigateTab?: (tab: string) => void;
  onNewChat?: () => void;
  autoOpenVoice?: boolean;
  onAutoVoiceHandled?: () => void;
  seedPrompt?: string | null;
  onSeedPromptHandled?: () => void;
  onExecuteCommand?: (rawText: string) => Promise<{ ok: boolean; message: string } | null>;
  onExecuteActions?: (actions: any[]) => Promise<string>;
}

interface StreamingState {
  conversationId: string;
  fullText: string;
  displayedText: string;
  isStreaming: boolean;
  modelId: string;
  latencyMs: number;
  suppliedMemories?: any[];
  groundingSources?: GroundingSource[];
  searchQueries?: string[];
}

function looksLikeWebSearchQuery(message: string, searchEnabled: boolean): boolean {
  if (!searchEnabled) return false;
  const trimmed = message.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();

  if (/https?:\/\/[^\s]+/i.test(trimmed)) return true;
  if (/^(can you\s+|please\s+)?(search|google|look up|browse|find online|check the web)\b/i.test(lower)) {
    return true;
  }

  const normalized = lower.replace(/[^\w\s']/g, ' ').replace(/\s+/g, ' ').trim();
  if (
    /^(hi|hello|hey|yo|sup|howdy|greetings|good morning|good afternoon|good evening|what's up|whats up|how are you|how you doing|how are you doing|who are you|what can you do|can you hear me|testing|test|ok|okay|cool|great|thanks|thank you|bye|goodbye)(\s+(ra|there|today|everyone|bro|friend))?$/i.test(
      normalized
    )
  ) {
    return false;
  }

  return /\b(latest|news|today|tonight|yesterday|current|currently|right now|recent|recently|update|weather|forecast|price|stock|crypto|bitcoin|score|scores|schedule|election|results|release date|released|population|statistics|study|who won|what happened|2025|2026|2027)\b/i.test(
    lower
  );
}

export const ChatView: React.FC<ChatViewProps> = ({
  currentSession,
  onSessionUpdated,
  onRefreshData,
  onNavigateTab,
  onNewChat,
  autoOpenVoice,
  onAutoVoiceHandled,
  seedPrompt,
  onSeedPromptHandled,
  onExecuteCommand,
  onExecuteActions,
}) => {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [provider, setProvider] = useState<ProviderType>('gemini');
  const [modelId, setModelId] = useState('gemini-3.1-flash-lite');
  const [searchGrounding, setSearchGrounding] = useState(true);
  const [mapsGrounding, setMapsGrounding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pendingUserMsg, setPendingUserMsg] = useState<string | null>(null);
  const [streamingState, setStreamingState] = useState<StreamingState | null>(null);
  const streamingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [expandedMemoryMsgId, setExpandedMemoryMsgId] = useState<string | null>(null);
  const [showPrivacyPreview, setShowPrivacyPreview] = useState(false);
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [copiedCodeIdx, setCopiedCodeIdx] = useState<string | null>(null);
  const [pendingChanges, setPendingChanges] = useState<ProposedFileChange[]>([]);
  const [applyingChangeId, setApplyingChangeId] = useState<string | null>(null);
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [personas, setPersonas] = useState<SubPersonaProfile[]>([]);
  const [activePersonaId, setActivePersonaId] = useState<string>('zaric');
  const [isPersonaMenuOpen, setIsPersonaMenuOpen] = useState(false);
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    mimeType: string;
    name: string;
  } | null>(null);
  const [attachedDocument, setAttachedDocument] = useState<{
    dataUrl: string;
    mimeType: string;
    name: string;
    size: number;
  } | null>(null);
  const [isDocsModalOpen, setIsDocsModalOpen] = useState(false);
  const [isRoleMenuOpen, setIsRoleMenuOpen] = useState(false);
  const [taskMode, setTaskMode] = useState<TaskMode>('general');
  const [selectedRoleLabel, setSelectedRoleLabel] = useState<string>('Companion');
  const [customRoleInstruction, setCustomRoleInstruction] = useState<string>('');

  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const activePersona =
    personas.find(p => p.id === activePersonaId) ||
    personas.find(p => p.id === 'zaric') ||
    personas[0] ||
    null;

  const scrollMessagesToBottom = (smooth: boolean = false) => {
    const el = messagesScrollRef.current;
    if (!el) return;
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  };

  const loadPersonas = async () => {
    try {
      const res = await api.getPersonas();
      if (Array.isArray(res.personas)) setPersonas(res.personas);
      if (res.activePersonaId) setActivePersonaId(res.activePersonaId);
    } catch {
      // ignore initial persona load error
    }
  };

  useEffect(() => {
    scrollMessagesToBottom(true);
  }, [currentSession?.messages?.length, isLoading, pendingUserMsg]);

  useEffect(() => {
    if (streamingState?.isStreaming) {
      scrollMessagesToBottom(false);
    }
  }, [streamingState?.displayedText]);

  useEffect(() => {
    fetchPendingChanges();
    void loadPersonas();
    const handlePersonaChanged = () => {
      void loadPersonas();
    };
    window.addEventListener('zaric-persona-changed', handlePersonaChanged);
    return () => window.removeEventListener('zaric-persona-changed', handlePersonaChanged);
  }, []);

  useEffect(() => {
    if (autoOpenVoice) {
      setIsVoiceOpen(true);
      onAutoVoiceHandled?.();
    }
  }, [autoOpenVoice]);

  useEffect(() => {
    if (seedPrompt && seedPrompt.trim()) {
      setInput(seedPrompt.trim());
      onSeedPromptHandled?.();
      setTimeout(() => textareaRef.current?.focus(), 60);
    }
  }, [seedPrompt]);

  // Auto-resize textarea like ChatGPT
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  const fetchPendingChanges = async () => {
    try {
      const res = await api.getProposedChanges();
      setPendingChanges(res.changes.filter(c => c.status === 'pending'));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!streamingState || !streamingState.isStreaming) return;

    const { fullText, displayedText, conversationId } = streamingState;

    if (displayedText.length >= fullText.length) {
      handleFinishStreaming(conversationId);
      return;
    }

    const step = Math.max(8, Math.ceil(fullText.length / 40));
    streamingTimerRef.current = setTimeout(() => {
      setStreamingState(prev => {
        if (!prev) return null;
        const nextLen = Math.min(prev.displayedText.length + step, prev.fullText.length);
        return {
          ...prev,
          displayedText: prev.fullText.slice(0, nextLen),
        };
      });
    }, 45);

    return () => {
      if (streamingTimerRef.current) {
        clearTimeout(streamingTimerRef.current);
      }
    };
  }, [streamingState?.displayedText, streamingState?.isStreaming]);

  const handleFinishStreaming = async (conversationId: string) => {
    if (streamingTimerRef.current) {
      clearTimeout(streamingTimerRef.current);
    }
    setStreamingState(null);
    setPendingUserMsg(null);

    try {
      const convRes = await api.getConversation(conversationId);
      onSessionUpdated(convRes.conversation);
      fetchPendingChanges();
      if (onRefreshData) onRefreshData();
    } catch (err) {
      console.warn('Failed to sync completed conversation:', err);
    }
  };

  const handleSkipStreaming = () => {
    if (!streamingState) return;
    if (streamingTimerRef.current) {
      clearTimeout(streamingTimerRef.current);
    }
    handleFinishStreaming(streamingState.conversationId);
  };

  const handleModelSelect = (chosenProvider: ProviderType, chosenModel: string) => {
    setProvider(chosenProvider);
    setModelId(chosenModel);
  };

  const handleSelectPersona = async (personaId: string) => {
    setActivePersonaId(personaId);
    setIsPersonaMenuOpen(false);
    try {
      const res = await api.activatePersona(personaId);
      if (res.activePersonaId) setActivePersonaId(res.activePersonaId);
      if (Array.isArray(res.personas)) setPersonas(res.personas);
    } catch {
      // keep optimistic activePersonaId
    }
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP, or HEIC).');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Image must be under 6 MB for fast mobile Vision analysis.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setError(null);
      setAttachedImage({
        dataUrl: String(reader.result || ''),
        mimeType: file.type || 'image/jpeg',
        name: file.name,
      });
    };
    reader.onerror = () => setError('Could not read selected image.');
    reader.readAsDataURL(file);
  };

  const handleDocumentPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const resolvedMime = resolveClientDocMime(file);
    if (!resolvedMime) {
      setError('Supported document formats: PDF (.pdf), Word (.docx), Excel (.xlsx), or PowerPoint (.pptx).');
      return;
    }
    if (file.size > 45 * 1024 * 1024) {
      setError('Document must be under 45 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setError(null);
      setAttachedDocument({
        dataUrl: String(reader.result || ''),
        mimeType: resolvedMime,
        name: file.name,
        size: file.size,
      });
      setProvider('gemini');
      setModelId('gemini-4-hydrogen');
    };
    reader.onerror = () => setError('Could not read selected document.');
    reader.readAsDataURL(file);
  };

  const handleApplyRolePreset = (preset: {
    label: string;
    mode: TaskMode;
    model: string;
    instruction: string;
  }) => {
    setSelectedRoleLabel(preset.label);
    setTaskMode(preset.mode);
    setCustomRoleInstruction(preset.instruction);
    setProvider('gemini');
    setModelId(preset.model);
    setIsRoleMenuOpen(false);
  };

  const handleSend = async (overrideText?: string) => {
    const textToSend = overrideText ?? input;
    const currentImage = overrideText ? null : attachedImage;
    const currentDocument = overrideText ? null : attachedDocument;
    if (
      (!textToSend.trim() && !currentImage && !currentDocument) ||
      isLoading ||
      streamingState?.isStreaming
    ) {
      return;
    }

    const userText =
      textToSend.trim() ||
      (currentDocument
        ? `Analyze "${currentDocument.name}", summarize its key points, and extract structured takeaways.`
        : 'Analyze this image and tell me everything important you see.');
    if (!overrideText) {
      setInput('');
      setAttachedImage(null);
      setAttachedDocument(null);
    }
    setError(null);

    if (!currentImage && !currentDocument && onExecuteCommand && tryParseChatControlCommand(userText)) {
      try {
        const cmdRes = await onExecuteCommand(userText);
        if (cmdRes?.ok) {
          return;
        }
      } catch {
        // fall through to normal chat turn
      }
    }

    const pendingParts = [
      userText,
      currentImage ? `[Photo attached: ${currentImage.name}]` : '',
      currentDocument ? `[Document attached: ${currentDocument.name}]` : '',
    ].filter(Boolean);
    setPendingUserMsg(pendingParts.join('\n'));
    setIsLoading(true);

    try {
      const res = await api.sendMessage({
        message: userText,
        conversationId: currentSession?.id,
        personaId: activePersonaId,
        provider: currentDocument ? 'gemini' : provider,
        modelId: currentDocument ? 'gemini-4-hydrogen' : modelId,
        taskMode,
        grounding: {
          search: searchGrounding,
          maps: mapsGrounding,
        },
        imageAttachment: currentImage || undefined,
        documentAttachment: currentDocument
          ? {
              dataUrl: currentDocument.dataUrl,
              mimeType: currentDocument.mimeType,
              name: currentDocument.name,
            }
          : undefined,
        customSystemInstruction: customRoleInstruction.trim() || undefined,
      });

      setIsLoading(false);

      setStreamingState({
        conversationId: res.conversationId,
        fullText: res.response,
        displayedText: '',
        isStreaming: true,
        modelId: res.modelId,
        latencyMs: res.latencyMs,
        suppliedMemories: res.suppliedMemories,
        groundingSources: res.groundingSources,
        searchQueries: res.searchQueries,
      });

      if (res.executedUiActions && res.executedUiActions.length > 0 && onExecuteActions) {
        void onExecuteActions(res.executedUiActions);
      }
    } catch (err: any) {
      setIsLoading(false);
      setPendingUserMsg(null);
      setError(err.message || 'Failed to complete reasoning turn.');
    }
  };

  const handleVoiceMessage = async (voiceText: string): Promise<string> => {
    try {
      if (onExecuteCommand && tryParseChatControlCommand(voiceText)) {
        const cmdRes = await onExecuteCommand(voiceText);
        if (cmdRes?.ok) {
          return cmdRes.message;
        }
      }
      const res = await api.sendMessage({
        message: voiceText,
        conversationId: currentSession?.id,
        personaId: activePersonaId,
        provider,
        modelId,
        taskMode,
        grounding: {
          search: searchGrounding,
          maps: mapsGrounding,
        },
        customSystemInstruction: customRoleInstruction.trim() || undefined,
      });
      const convRes = await api.getConversation(res.conversationId);
      onSessionUpdated(convRes.conversation);
      if (onRefreshData) onRefreshData();
      return res.response;
    } catch (err: any) {
      throw new Error(err.message || 'Voice dispatch failed.');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const copyMessageContent = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 2000);
    } catch (err) {
      console.warn(err);
    }
  };

  const copyCodeSnippet = async (key: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCodeIdx(key);
      setTimeout(() => setCopiedCodeIdx(null), 2000);
    } catch (err) {
      console.warn(err);
    }
  };

  const speakMessage = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const clean = text.replace(/[*#`_~]/g, '').slice(0, 600);
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = 1.03;
    window.speechSynthesis.speak(utterance);
  };

  const handleApplyChange = async (changeId: string) => {
    setApplyingChangeId(changeId);
    try {
      await api.applyChange(changeId);
      await fetchPendingChanges();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      setError(`Error applying file change: ${err.message}`);
    } finally {
      setApplyingChangeId(null);
    }
  };

  const handleRejectChange = async (changeId: string) => {
    try {
      await api.rejectChange(changeId);
      await fetchPendingChanges();
    } catch (err: any) {
      setError(`Error rejecting file change: ${err.message}`);
    }
  };

  const renderInlineFormattedText = (text: string, keyPrefix: string) => {
    const tokenRegex =
      /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>"{}|\\^`[\]]+|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
    const segments = text.split(tokenRegex);

    return segments.map((seg, i) => {
      if (!seg) return null;
      const mdLinkMatch = seg.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (mdLinkMatch) {
        return (
          <a
            key={`${keyPrefix}-lnk-${i}`}
            href={mdLinkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-400 hover:text-emerald-300 underline decoration-emerald-500/40 underline-offset-2"
          >
            {mdLinkMatch[1]}
          </a>
        );
      }
      if (/^https?:\/\//i.test(seg)) {
        const cleanUrl = seg.replace(/[.,;:!?)]+$/, '');
        const trailing = seg.slice(cleanUrl.length);
        return (
          <React.Fragment key={`${keyPrefix}-url-${i}`}>
            <a
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 hover:text-emerald-300 underline decoration-emerald-500/40 underline-offset-2 break-all"
            >
              {cleanUrl}
            </a>
            {trailing}
          </React.Fragment>
        );
      }
      if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
        return (
          <strong key={`${keyPrefix}-bld-${i}`} className="font-semibold text-white">
            {seg.slice(2, -2)}
          </strong>
        );
      }
      if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
        return (
          <code
            key={`${keyPrefix}-ic-${i}`}
            className="px-1.5 py-0.5 rounded-md bg-[#1d1d2b] border border-[#2d2d42] text-amber-300 font-mono text-[12px]"
          >
            {seg.slice(1, -1)}
          </code>
        );
      }
      if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
        return (
          <em key={`${keyPrefix}-it-${i}`} className="italic text-zinc-200">
            {seg.slice(1, -1)}
          </em>
        );
      }
      return <React.Fragment key={`${keyPrefix}-txt-${i}`}>{seg}</React.Fragment>;
    });
  };

  const renderFormattedMarkdownBlock = (block: string, keyPrefix: string) => {
    const lines = block.split('\n');
    return (
      <div className="space-y-1.5">
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed) return <div key={`${keyPrefix}-sp-${idx}`} className="h-1.5" />;
          if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
            return <hr key={`${keyPrefix}-hr-${idx}`} className="border-zinc-800 my-2" />;
          }
          const h3Match = line.match(/^###\s+(.+)$/);
          if (h3Match) {
            return (
              <h3 key={`${keyPrefix}-h3-${idx}`} className="text-sm sm:text-[15px] font-semibold text-zinc-100 pt-2">
                {renderInlineFormattedText(h3Match[1], `${keyPrefix}-h3t-${idx}`)}
              </h3>
            );
          }
          const h2Match = line.match(/^##\s+(.+)$/);
          if (h2Match) {
            return (
              <h2 key={`${keyPrefix}-h2-${idx}`} className="text-base font-bold text-white pt-2">
                {renderInlineFormattedText(h2Match[1], `${keyPrefix}-h2t-${idx}`)}
              </h2>
            );
          }
          const bulletMatch = line.match(/^\s*[-*•]\s+(.+)$/);
          if (bulletMatch) {
            return (
              <div key={`${keyPrefix}-bl-${idx}`} className="flex items-start gap-2.5 pl-1">
                <span className="text-amber-400/80 mt-0.5 select-none">•</span>
                <div className="flex-1">
                  {renderInlineFormattedText(bulletMatch[1], `${keyPrefix}-blt-${idx}`)}
                </div>
              </div>
            );
          }
          const numMatch = line.match(/^\s*(\d+\.)\s+(.+)$/);
          if (numMatch) {
            return (
              <div key={`${keyPrefix}-nl-${idx}`} className="flex items-start gap-2 pl-1">
                <span className="text-zinc-400 font-medium min-w-[1.25rem] select-none">{numMatch[1]}</span>
                <div className="flex-1">
                  {renderInlineFormattedText(numMatch[2], `${keyPrefix}-nlt-${idx}`)}
                </div>
              </div>
            );
          }
          return (
            <p key={`${keyPrefix}-p-${idx}`} className="leading-relaxed">
              {renderInlineFormattedText(line, `${keyPrefix}-pt-${idx}`)}
            </p>
          );
        })}
      </div>
    );
  };

  const renderMessageContent = (content: string, msgId: string) => {
    if (!content.includes('```')) {
      return renderFormattedMarkdownBlock(content, msgId);
    }

    const parts = content.split(/(```[\s\S]*?```)/g);
    return (
      <div className="space-y-3 leading-relaxed">
        {parts.map((part, idx) => {
          if (part.startsWith('```') && part.endsWith('```')) {
            const lines = part.slice(3, -3).trim().split('\n');
            const lang = lines[0].includes(':') ? lines[0].split(':')[0] : lines[0] || 'code';
            const code =
              lines[0].includes(':') || /^[a-zA-Z0-9_-]+$/.test(lines[0])
                ? lines.slice(1).join('\n')
                : lines.join('\n');
            const snippetKey = `${msgId}-code-${idx}`;

            return (
              <div
                key={idx}
                className="my-3 rounded-2xl bg-[#09090e] border border-[#232331] overflow-hidden font-mono text-[11px] shadow-lg"
              >
                <div className="flex items-center justify-between px-3.5 py-1.5 bg-[#12121c] border-b border-[#232331] text-zinc-400">
                  <span className="text-[10px] uppercase font-mono tracking-wider text-amber-400">
                    {lang}
                  </span>
                  <button
                    onClick={() => copyCodeSnippet(snippetKey, code)}
                    className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-zinc-800 text-zinc-300 hover:text-white transition cursor-pointer text-[10px]"
                  >
                    {copiedCodeIdx === snippetKey ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy code</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3.5 overflow-x-auto text-zinc-200 text-xs font-mono leading-relaxed bg-[#06060a]">
                  <code>{code}</code>
                </pre>
              </div>
            );
          }
          return (
            <div key={idx}>
              {renderFormattedMarkdownBlock(part, `${msgId}-part-${idx}`)}
            </div>
          );
        })}
      </div>
    );
  };

  const messages = currentSession?.messages || [];
  const hasNoMessages = messages.length === 0 && !pendingUserMsg && !streamingState;
  const isActivelySearching = pendingUserMsg
    ? looksLikeWebSearchQuery(pendingUserMsg, searchGrounding)
    : false;

  return (
    <div className="flex-1 min-h-0 flex flex-col w-full max-w-3xl mx-auto px-3 sm:px-4 py-1 sm:py-2 relative overflow-hidden">
      {/* Minimal Top Selector Bar: Model + Inline Persona Switcher */}
      <div className="flex items-center justify-between gap-2 pb-2 pt-1 text-xs shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="relative">
            <button
              onClick={() => {
                setIsPersonaMenuOpen(false);
                setIsModelMenuOpen(prev => !prev);
              }}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl hover:bg-[#151520] text-zinc-200 font-semibold transition cursor-pointer text-xs sm:text-sm"
            >
              <span className="truncate">
                {modelId === 'gemini-3.1-flash-lite'
                  ? 'Zaric 4 Fast'
                  : modelId === 'gemini-4-hydrogen' || modelId === 'gemini-3.8-flash'
                  ? 'Zaric 4 Hydrogen'
                  : 'Zaric Storm Core'}
              </span>
              <span className="text-[11px] font-normal text-zinc-500 hidden sm:inline">
                · {modelId === 'zaric-storm-core-v2' || modelId === 'ra-solar-core-v2' ? 'Autonomous' : modelId}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-zinc-400 transition-transform shrink-0 ${
                  isModelMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isModelMenuOpen && (
              <div
                className="fixed inset-0 z-30"
                onClick={() => setIsModelMenuOpen(false)}
              />
            )}

            <div
              className={`absolute left-0 top-full mt-1.5 w-72 max-w-[calc(100vw-2rem)] bg-[#14141f] border border-[#2a2a3b] rounded-2xl p-2 shadow-2xl z-40 space-y-1 transition-all ${
                isModelMenuOpen
                  ? 'opacity-100 visible pointer-events-auto'
                  : 'opacity-0 invisible pointer-events-none'
              }`}
            >
              <button
                onClick={() => {
                  handleModelSelect('gemini', 'gemini-3.1-flash-lite');
                  setIsModelMenuOpen(false);
                }}
                className={`w-full p-2.5 rounded-xl text-left text-xs transition cursor-pointer flex flex-col ${
                  modelId === 'gemini-3.1-flash-lite'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'hover:bg-[#1c1c2a] text-zinc-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Zaric 4 Fast (Flash-Lite)</span>
                  <span className="text-[10px] font-mono text-emerald-400">Default · Instant</span>
                </div>
                <span className="text-[11px] text-zinc-400 mt-0.5">
                  Fast saga co-writing, canon recall, voice &amp; web search
                </span>
              </button>

              <button
                onClick={() => {
                  handleModelSelect('gemini', 'gemini-4-hydrogen');
                  setIsModelMenuOpen(false);
                }}
                className={`w-full p-2.5 rounded-xl text-left text-xs transition cursor-pointer flex flex-col ${
                  modelId === 'gemini-4-hydrogen' || modelId === 'gemini-3.8-flash'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'hover:bg-[#1c1c2a] text-zinc-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Zaric 4 Hydrogen</span>
                  <span className="text-[10px] font-mono text-amber-400">Balanced</span>
                </div>
                <span className="text-[11px] text-zinc-400 mt-0.5">
                  Deeper multi-step story &amp; technical reasoning
                </span>
              </button>

              <button
                onClick={() => {
                  handleModelSelect('core', 'zaric-storm-core-v2');
                  setIsModelMenuOpen(false);
                }}
                className={`w-full p-2.5 rounded-xl text-left text-xs transition cursor-pointer flex flex-col ${
                  modelId === 'zaric-storm-core-v2' || modelId === 'ra-solar-core-v2'
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'hover:bg-[#1c1c2a] text-zinc-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Zaric Storm Core</span>
                  <span className="text-[10px] font-mono text-cyan-400">Resident</span>
                </div>
                <span className="text-[11px] text-zinc-400 mt-0.5">
                  Local host canon engine + web search fallback
                </span>
              </button>
            </div>
          </div>

          {/* Inline Persona ("Anon" / Cast) Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsModelMenuOpen(false);
                setIsPersonaMenuOpen(prev => !prev);
              }}
              className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#13131e] hover:bg-[#1a1a28] border border-[#27273b] text-zinc-200 text-xs font-medium transition cursor-pointer max-w-[160px]"
              title="Switch active character persona"
            >
              <CharacterPortrait
                name={activePersona?.name || 'Zaric'}
                src={activePersona?.image}
                accentHex={activePersona?.accentHex || '#a855f7'}
                size="xs"
                roundedClass="rounded-full"
              />
              <span className="truncate">{activePersona?.name || 'Zaric'}</span>
              <ChevronDown
                className={`w-3 h-3 text-zinc-400 transition-transform shrink-0 ${
                  isPersonaMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isPersonaMenuOpen && (
              <div
                className="fixed inset-0 z-30"
                onClick={() => setIsPersonaMenuOpen(false)}
              />
            )}

            <div
              className={`absolute left-0 top-full mt-1.5 w-72 max-w-[calc(100vw-2rem)] max-h-80 overflow-y-auto bg-[#14141f] border border-[#2a2a3b] rounded-2xl p-2 shadow-2xl z-40 space-y-1 transition-all ${
                isPersonaMenuOpen
                  ? 'opacity-100 visible pointer-events-auto'
                  : 'opacity-0 invisible pointer-events-none'
              }`}
            >
              <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Active Voice / Sub-Persona
              </div>
              {personas.length === 0 ? (
                <div className="px-2 py-2 text-xs text-zinc-400">Zaric (Default)</div>
              ) : (
                personas.map(p => {
                  const selected = p.id === activePersonaId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void handleSelectPersona(p.id)}
                      className={`w-full p-2 rounded-xl text-left text-xs transition cursor-pointer flex items-center gap-2.5 ${
                        selected
                          ? 'bg-amber-500/15 text-amber-200 border border-amber-500/35'
                          : 'hover:bg-[#1c1c2a] text-zinc-300 border border-transparent'
                      }`}
                    >
                      <CharacterPortrait
                        name={p.name}
                        src={p.image}
                        accentHex={p.accentHex}
                        size="sm"
                        roundedClass="rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold truncate">{p.name}</div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {p.title} · {p.element}
                        </div>
                      </div>
                      {selected && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Chatbot System Role & Tier Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsModelMenuOpen(false);
                setIsPersonaMenuOpen(false);
                setIsRoleMenuOpen(prev => !prev);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-medium transition cursor-pointer ${
                customRoleInstruction.trim() || taskMode !== 'general'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : 'bg-[#13131e] hover:bg-[#1a1a28] border-[#27273b] text-zinc-300'
              }`}
              title="Set chatbot system role & reasoning depth"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden md:inline truncate max-w-[110px]">{selectedRoleLabel}</span>
            </button>

            {isRoleMenuOpen && (
              <div
                className="fixed inset-0 z-30"
                onClick={() => setIsRoleMenuOpen(false)}
              />
            )}

            <div
              className={`absolute left-0 top-full mt-1.5 w-80 max-w-[calc(100vw-2rem)] bg-[#14141f] border border-[#2a2a3b] rounded-2xl p-3 shadow-2xl z-40 space-y-2.5 transition-all ${
                isRoleMenuOpen
                  ? 'opacity-100 visible pointer-events-auto'
                  : 'opacity-0 invisible pointer-events-none'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Chatbot Role &amp; Free-Tier Routing
                </span>
                <span className="text-[10px] font-mono text-emerald-400">Free Tier</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {[
                  {
                    label: 'Companion',
                    desc: 'Fast · Flash-Lite',
                    mode: 'general' as TaskMode,
                    model: 'gemini-3.1-flash-lite',
                    instruction: '',
                  },
                  {
                    label: 'Doc Analyst',
                    desc: '4-Hydrogen · Files',
                    mode: 'research' as TaskMode,
                    model: 'gemini-4-hydrogen',
                    instruction:
                      'Act as a careful Document & Research Analyst. Cite evidence strictly, summarize clearly, and surface structured takeaways.',
                  },
                  {
                    label: 'Deep Reasoner',
                    desc: '4-Hydrogen · High Think',
                    mode: 'coding' as TaskMode,
                    model: 'gemini-4-hydrogen',
                    instruction:
                      'Act as a rigorous Deep Reasoning Architect. Break down edge cases, verify logic step-by-step, and give concrete solutions.',
                  },
                  {
                    label: 'Life Strategist',
                    desc: '4-Hydrogen · Planning',
                    mode: 'planning' as TaskMode,
                    model: 'gemini-4-hydrogen',
                    instruction:
                      'Act as a thoughtful Personal Growth Strategist. Turn goals into clear, realistic action plans while honoring context.',
                  },
                ].map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleApplyRolePreset(preset)}
                    className={`p-2 rounded-xl text-left border transition cursor-pointer ${
                      selectedRoleLabel === preset.label
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                        : 'bg-[#101019] border-[#252536] hover:bg-[#1b1b29] text-zinc-300'
                    }`}
                  >
                    <div className="text-xs font-semibold">{preset.label}</div>
                    <div className="text-[10px] text-zinc-400">{preset.desc}</div>
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-mono uppercase text-zinc-400 block">
                  Custom System Instruction (optional)
                </label>
                <textarea
                  rows={2}
                  value={customRoleInstruction}
                  onChange={e => {
                    setCustomRoleInstruction(e.target.value);
                    setSelectedRoleLabel(e.target.value.trim() ? 'Custom Role' : 'Companion');
                  }}
                  placeholder="e.g., Act as a concise Socratic editor who checks pacing and continuity..."
                  className="w-full px-2.5 py-1.5 rounded-xl bg-[#0c0c14] border border-[#28283c] text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-emerald-500/60 resize-none"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onNewChat && (
            <button
              onClick={onNewChat}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-[#151520] text-zinc-300 hover:text-white text-xs transition cursor-pointer"
              title="New chat"
            >
              <Plus className="w-4 h-4 text-zinc-400" />
              <span className="hidden sm:inline">New chat</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsDocsModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#161622] hover:bg-[#1f1f2f] border border-[#2a2a3b] text-zinc-200 transition cursor-pointer"
            title="Analyze PDF, Word, Excel, or PowerPoint files with Gemini"
          >
            <FileText className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline text-xs font-medium">Docs</span>
          </button>

          <button
            onClick={() => setIsVoiceOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#161622] hover:bg-[#1f1f2f] border border-[#2a2a3b] text-zinc-200 transition cursor-pointer"
            title="Start Voice Conversation"
          >
            <AudioLines className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline text-xs font-medium">Voice</span>
          </button>

          <button
            onClick={() => setShowPrivacyPreview(!showPrivacyPreview)}
            className="p-1.5 rounded-xl hover:bg-[#151520] text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
            title="Inspect memory & context"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Context Inspector Drawer */}
      {showPrivacyPreview && (
        <div className="bg-[#0e0e16] border border-[#262638] rounded-2xl p-3.5 my-2 text-xs space-y-1.5 animate-in fade-in duration-150 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-amber-400" />
              <span className="font-semibold text-zinc-200">Memory & Grounding Context</span>
            </div>
            <button
              onClick={() => setShowPrivacyPreview(false)}
              className="text-zinc-500 hover:text-zinc-300 cursor-pointer"
            >
              ✕
            </button>
          </div>
          <p className="text-zinc-400 text-[11px] leading-relaxed">
            Zaric keeps your Series Bible canon and approved memories consistent across models and decides automatically when a question needs live web search.
          </p>
        </div>
      )}

      {/* Pending Workspace Changes Bar */}
      {pendingChanges.length > 0 && (
        <div className="bg-amber-950/20 border border-amber-500/40 rounded-xl p-2.5 my-1.5 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileCode className="w-4 h-4 text-amber-400" />
            <span className="text-amber-200 font-medium">
              {pendingChanges.length} staged workspace change(s) ready for review.
            </span>
          </div>
          {onNavigateTab && (
            <button
              onClick={() => onNavigateTab('architect')}
              className="text-xs text-amber-400 hover:underline font-mono cursor-pointer"
            >
              Review →
            </button>
          )}
        </div>
      )}

      {/* Scrollable Conversation Stream */}
      <div
        ref={messagesScrollRef}
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-1 py-4 space-y-6"
      >
        {hasNoMessages ? (
          /* Clean Empty State */
          <div className="flex flex-col items-center justify-center min-h-full text-center max-w-xl mx-auto py-8">
            <CharacterPortrait
              name={activePersona?.name || 'Zaric'}
              src={activePersona?.image}
              accentHex={activePersona?.accentHex || '#a855f7'}
              size="xl"
              roundedClass="rounded-2xl"
              className="mb-5 shadow-xl border-amber-500/35"
            />

            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-100 mb-2">
              Speak with {activePersona?.name || 'Zaric'}
            </h1>
            <p className="text-sm text-zinc-400 mb-7">
              {activePersona && activePersona.id !== 'zaric'
                ? `${activePersona.title} — ${activePersona.summary}`
                : (
                  <>
                    Companion to <em>Where Lightning Learns to Stay</em> — free-verse drafting, canon memory, photo vision, and live web answers.
                  </>
                )}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full text-left">
              <button
                onClick={() =>
                  onNavigateTab
                    ? onNavigateTab('saga')
                    : handleSend('Walk me through the Prophecy Twist and Zaric’s Five Points from Where Lightning Learns to Stay.')
                }
                className="p-3.5 rounded-2xl bg-[#12121b] hover:bg-[#191926] border border-[#242436] hover:border-amber-500/40 transition group cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-1">
                  <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-xs font-semibold text-zinc-200">Book One &amp; Series Bible</span>
                </div>
                <span className="text-[11px] text-zinc-400 block">
                  Prophecy Twist, Five Points, Ferrothyn, The Seven &amp; Malakai’s Eight
                </span>
              </button>

              <button
                onClick={() =>
                  handleSend('Draft an opening free-verse scene for Part I ("The Ones Who Have Never Been Chosen") set on Zaric’s block at dusk.')
                }
                className="p-3.5 rounded-2xl bg-[#12121b] hover:bg-[#191926] border border-[#242436] hover:border-amber-500/40 transition group cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-xs font-semibold text-zinc-200">Draft Part I Free Verse</span>
                </div>
                <span className="text-[11px] text-zinc-400 block">
                  Mississippi porch dusk, galaxy-purple static &amp; brotherhood tension
                </span>
              </button>

              <button
                onClick={() => imageInputRef.current?.click()}
                className="p-3.5 rounded-2xl bg-[#12121b] hover:bg-[#191926] border border-[#242436] hover:border-[#34344e] transition group cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-1">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-xs font-semibold text-zinc-200">Photo &amp; Vision</span>
                </div>
                <span className="text-[11px] text-zinc-400 block">
                  Upload reference art or screenshots for Zaric to inspect
                </span>
              </button>

              <button
                onClick={() => setIsDocsModalOpen(true)}
                className="p-3.5 rounded-2xl bg-[#12121b] hover:bg-[#191926] border border-[#242436] hover:border-emerald-500/40 transition group cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-1">
                  <FileText className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-xs font-semibold text-zinc-200">Analyze Docs &amp; Files</span>
                </div>
                <span className="text-[11px] text-zinc-400 block">
                  Upload .pdf, .docx, .xlsx, or .pptx for summary, JSON extraction &amp; Q&amp;A
                </span>
              </button>

              <button
                onClick={() => {
                  setSearchGrounding(true);
                  handleSend('What are the biggest breakthroughs in space & AI news today?');
                }}
                className="p-3.5 rounded-2xl bg-[#12121b] hover:bg-[#191926] border border-[#242436] hover:border-[#34344e] transition group cursor-pointer"
              >
                <div className="flex items-center gap-2 mb-1">
                  <Search className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-xs font-semibold text-zinc-200">Live Web Answers</span>
                </div>
                <span className="text-[11px] text-zinc-400 block">
                  Unbiased multi-source research with cited links
                </span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {messages.map(msg => {
              const isUser = msg.sender === 'user';
              const isSystem = msg.sender === 'system';

              if (isSystem) {
                return (
                  <div key={msg.id} className="flex justify-center my-1">
                    <div className="px-3 py-1 rounded-full bg-[#13131d] border border-[#232334] text-[11px] text-zinc-500">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="w-fit max-w-[85%] sm:max-w-[75%] px-4 py-2.5 rounded-3xl bg-[#252535] border border-[#323247] text-zinc-100 text-sm leading-relaxed break-words shadow-sm whitespace-pre-wrap">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex gap-3 sm:gap-3.5 group justify-start">
                  <CharacterPortrait
                    name={activePersona?.name || 'Zaric'}
                    src={activePersona?.image}
                    accentHex={activePersona?.accentHex || '#a855f7'}
                    size="xs"
                    roundedClass="rounded-full"
                    className="w-7 h-7 mt-0.5 border-amber-500/35"
                  />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="text-sm leading-relaxed text-zinc-100 break-words">
                      {renderMessageContent(msg.content, msg.id)}

                      {pendingChanges.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-[#232331] space-y-2">
                          <span className="text-[11px] font-mono text-amber-400 font-bold block">
                            PROPOSED WORKSPACE CHANGES:
                          </span>
                          {pendingChanges.map(change => (
                            <div
                              key={change.id}
                              className="p-3 rounded-xl bg-[#09090e] border border-[#2a2a3b] font-mono text-[11px]"
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-zinc-200 font-bold">{change.filePath}</span>
                                <span className="text-zinc-500 uppercase text-[10px]">
                                  {change.operation}
                                </span>
                              </div>
                              <pre className="p-2.5 rounded bg-black/60 text-zinc-400 max-h-36 overflow-y-auto text-[10px] whitespace-pre-wrap">
                                {change.diffSummary}
                              </pre>
                              <div className="flex justify-end gap-2 mt-2">
                                <button
                                  onClick={() => handleRejectChange(change.id)}
                                  className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-[10px] cursor-pointer"
                                >
                                  Reject
                                </button>
                                <button
                                  onClick={() => handleApplyChange(change.id)}
                                  disabled={applyingChangeId === change.id}
                                  className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-[10px] cursor-pointer"
                                >
                                  {applyingChangeId === change.id ? 'Applying...' : 'Approve & Apply'}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {msg.groundingSources && msg.groundingSources.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium mr-1">
                            <Globe className="w-3 h-3" />
                            <span>Sources</span>
                          </span>
                          {msg.groundingSources.slice(0, 6).map((src, idx) => (
                            <a
                              key={`${src.url}-${idx}`}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#151520] hover:bg-[#1e1e2e] border border-[#27273a] hover:border-emerald-500/40 text-[11px] text-zinc-300 hover:text-emerald-300 transition max-w-[220px]"
                              title={src.title}
                            >
                              <span className="truncate">{src.domain || src.title}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Minimal ChatGPT-style Action Row */}
                    <div className="flex items-center gap-3 text-zinc-500 text-[11px] pt-0.5 opacity-80 group-hover:opacity-100 transition">
                      <button
                        onClick={() => copyMessageContent(msg.id, msg.content)}
                        className="hover:text-zinc-200 flex items-center gap-1 transition cursor-pointer"
                        title="Copy"
                      >
                        {copiedMsgId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        onClick={() => speakMessage(msg.content)}
                        className="hover:text-zinc-200 flex items-center gap-1 transition cursor-pointer"
                        title="Read aloud"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>

                      {msg.suppliedMemories && msg.suppliedMemories.length > 0 && (
                        <button
                          onClick={() =>
                            setExpandedMemoryMsgId(expandedMemoryMsgId === msg.id ? null : msg.id)
                          }
                          className="hover:text-amber-400 flex items-center gap-1 text-[10px] transition cursor-pointer"
                        >
                          <Database className="w-3 h-3 text-amber-500/80" />
                          <span>{msg.suppliedMemories.length} memories</span>
                        </button>
                      )}

                      {msg.modelId && (
                        <span className="font-mono text-[10px] text-zinc-600">
                          {msg.modelId} · {msg.latencyMs}ms
                        </span>
                      )}
                    </div>

                    {expandedMemoryMsgId === msg.id && msg.suppliedMemories && (
                      <div className="p-3 rounded-xl bg-[#0c0c13] border border-[#252536] text-[11px] space-y-1.5">
                        <span className="font-mono text-zinc-400 uppercase text-[10px] block">
                          Memories used in this reply:
                        </span>
                        {msg.suppliedMemories.map((m, idx) => (
                          <div
                            key={m.id || idx}
                            className="p-1.5 rounded bg-[#14141f] border border-zinc-800 text-zinc-300"
                          >
                            <span className="font-mono text-[9px] text-amber-400 uppercase mr-1">
                              [{m.category.replace('_', ' ')}]
                            </span>
                            {m.content}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Pending User Message */}
            {pendingUserMsg && (
              <div className="flex justify-end animate-in fade-in duration-100">
                <div className="w-fit max-w-[85%] sm:max-w-[75%] px-4 py-2.5 rounded-3xl bg-[#252535] border border-[#323247] text-zinc-100 text-sm leading-relaxed break-words shadow-sm whitespace-pre-wrap">
                  {pendingUserMsg}
                </div>
              </div>
            )}

            {/* Clean ChatGPT-style Thinking / Searching Indicator */}
            {isLoading && (
              <div className="flex gap-3 sm:gap-3.5 justify-start animate-in fade-in duration-150">
                <CharacterPortrait
                  name={activePersona?.name || 'Zaric'}
                  src={activePersona?.image}
                  accentHex={activePersona?.accentHex || '#a855f7'}
                  size="xs"
                  roundedClass="rounded-full"
                  className="w-7 h-7 border-amber-500/45 animate-pulse"
                />
                <div className="flex items-center gap-2 py-1.5 text-xs text-zinc-400">
                  <span
                    className={`w-2 h-2 rounded-full animate-pulse ${
                      isActivelySearching ? 'bg-emerald-400' : 'bg-zinc-300'
                    }`}
                  />
                  <span>
                    {isActivelySearching
                      ? 'Searching the web...'
                      : mapsGrounding
                      ? 'Checking Google Maps...'
                      : 'Thinking...'}
                  </span>
                </div>
              </div>
            )}

            {/* Streaming Assistant Message */}
            {streamingState && (
              <div className="flex gap-3 sm:gap-3.5 justify-start animate-in fade-in duration-150">
                <CharacterPortrait
                  name={activePersona?.name || 'Zaric'}
                  src={activePersona?.image}
                  accentHex={activePersona?.accentHex || '#a855f7'}
                  size="xs"
                  roundedClass="rounded-full"
                  className="w-7 h-7 mt-0.5 border-amber-500/35"
                />

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="text-sm leading-relaxed text-zinc-100 break-words">
                    {renderMessageContent(streamingState.displayedText, 'streaming-active')}
                    <span className="inline-block w-1.5 h-4 bg-zinc-200 ml-0.5 animate-pulse align-middle" />
                  </div>

                  {streamingState.groundingSources && streamingState.groundingSources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium mr-1">
                        <Globe className="w-3 h-3" />
                        <span>Sources</span>
                      </span>
                      {streamingState.groundingSources.slice(0, 6).map((src, idx) => (
                        <a
                          key={`${src.url}-${idx}`}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#151520] hover:bg-[#1e1e2e] border border-[#27273a] hover:border-emerald-500/40 text-[11px] text-zinc-300 hover:text-emerald-300 transition max-w-[220px]"
                        >
                          <span className="truncate">{src.domain || src.title}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-zinc-500 text-[11px]">
                    <span className="font-mono text-[10px] text-zinc-500">
                      {streamingState.modelId}
                    </span>
                    <button
                      onClick={handleSkipStreaming}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#161622] hover:bg-[#202030] text-zinc-400 hover:text-zinc-200 border border-[#2a2a3b] transition cursor-pointer text-[10px]"
                    >
                      <FastForward className="w-3 h-3" />
                      <span>Skip</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {error && (
          <div className="p-3 rounded-2xl bg-red-950/40 border border-red-800/80 text-xs text-red-300 flex items-center justify-between shadow-md">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-red-400 hover:text-red-200 font-mono text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ChatGPT-Style Floating Composer Pill */}
      <div className="pt-1.5 pb-1 sm:pb-2 shrink-0">
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={handleImagePick}
          className="hidden"
        />
        <input
          ref={docInputRef}
          type="file"
          accept=".pdf,.docx,.xlsx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          onChange={handleDocumentPick}
          className="hidden"
        />

        <div
          onClick={e => {
            if (!(e.target as HTMLElement).closest('button')) {
              textareaRef.current?.focus();
            }
          }}
          className="bg-[#161622] border border-[#2a2a3c] focus-within:border-zinc-500/70 rounded-[26px] px-3.5 py-2 shadow-2xl transition-colors"
        >
          {attachedImage && (
            <div className="flex items-center gap-2.5 pb-2 mb-1 border-b border-[#252536]">
              <img
                src={attachedImage.dataUrl}
                alt={attachedImage.name}
                className="w-11 h-11 rounded-xl object-cover border border-[#323247]"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs text-zinc-200 truncate">{attachedImage.name}</div>
                <div className="text-[10px] text-zinc-400">Ready for Vision analysis</div>
              </div>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                className="p-1.5 rounded-lg hover:bg-[#232336] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                title="Remove image"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {attachedDocument && (
            <div className="flex items-center gap-2.5 pb-2 mb-1 border-b border-[#252536]">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs text-zinc-200 truncate">{attachedDocument.name}</div>
                <div className="text-[10px] text-emerald-400">
                  Ready for gemini-4-hydrogen · {(attachedDocument.size / 1024).toFixed(0)} KB
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAttachedDocument(null)}
                className="p-1.5 rounded-lg hover:bg-[#232336] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                title="Remove document"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              setTimeout(() => {
                scrollMessagesToBottom(false);
              }, 200);
            }}
            placeholder={
              attachedDocument
                ? `Ask ${activePersona?.name || 'Zaric'} about ${attachedDocument.name}...`
                : attachedImage
                ? `Ask ${activePersona?.name || 'Zaric'} about this image...`
                : `Message ${activePersona?.name || 'Zaric'}...`
            }
            rows={1}
            autoCapitalize="sentences"
            autoCorrect="on"
            spellCheck
            enterKeyHint="send"
            className="w-full min-h-[40px] bg-transparent border-0 text-base sm:text-sm text-zinc-100 placeholder-zinc-500 resize-none outline-none focus:ring-0 leading-relaxed font-sans max-h-40 py-1.5 px-1"
          />

          <div className="flex items-center justify-between gap-2 pt-1.5">
            {/* Left Composer Tools */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs transition cursor-pointer ${
                  attachedImage
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-transparent border-[#2b2b3e] text-zinc-400 hover:text-zinc-200 hover:bg-[#202030]'
                }`}
                title="Attach photo for AI Vision"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Vision</span>
              </button>

              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs transition cursor-pointer ${
                  attachedDocument
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-transparent border-[#2b2b3e] text-zinc-400 hover:text-zinc-200 hover:bg-[#202030]'
                }`}
                title="Attach PDF, Word, Excel, or PowerPoint file"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">File</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !searchGrounding;
                  setSearchGrounding(next);
                  if (next) setMapsGrounding(false);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs transition cursor-pointer ${
                  searchGrounding
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-transparent border-[#2b2b3e] text-zinc-400 hover:text-zinc-200 hover:bg-[#202030]'
                }`}
                title="Smart Web Search: searches the web automatically when a question needs live facts"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Search</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !mapsGrounding;
                  setMapsGrounding(next);
                  if (next) setSearchGrounding(false);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs transition cursor-pointer ${
                  mapsGrounding
                    ? 'bg-blue-500/15 border-blue-500/40 text-blue-300'
                    : 'bg-transparent border-[#2b2b3e] text-zinc-400 hover:text-zinc-200 hover:bg-[#202030]'
                }`}
                title="Google Maps grounding"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Maps</span>
              </button>

              {searchGrounding && /https?:\/\/[^\s]+/i.test(input) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px]">
                  <Sparkles className="w-3 h-3" />
                  <span>URL Reader</span>
                </span>
              )}
            </div>

            {/* Right Composer Voice + Send */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsVoiceOpen(true)}
                className="p-2 rounded-full hover:bg-[#232336] text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
                title={`Speak with ${activePersona?.name || 'Zaric'}`}
              >
                <Mic className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => handleSend()}
                disabled={
                  (!input.trim() && !attachedImage && !attachedDocument) ||
                  isLoading ||
                  Boolean(streamingState?.isStreaming)
                }
                className="flex items-center justify-center w-8 h-8 rounded-full bg-white hover:bg-zinc-200 text-black font-bold transition disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer shadow-sm"
                title="Send message"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <p className="text-center text-[11px] text-zinc-600 mt-1.5 font-sans">
          Zaric keeps canon and context consistent across sessions and searches the web automatically when needed.
        </p>
      </div>

      <VoiceModal
        isOpen={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
        onSendMessage={handleVoiceMessage}
        conversationId={currentSession?.id}
        activePersonaId={activePersonaId}
        activePersona={activePersona}
        provider={provider}
        modelId={modelId}
        searchGrounding={searchGrounding}
        mapsGrounding={mapsGrounding}
        onConversationUpdated={conv => onSessionUpdated(conv)}
        onExecuteActions={onExecuteActions}
      />

      <DocsAnalyzerModal
        isOpen={isDocsModalOpen}
        onClose={() => setIsDocsModalOpen(false)}
        activeSystemRole={customRoleInstruction.trim() || undefined}
        onSendResultToChat={summaryText => {
          void handleSend(summaryText);
        }}
      />
    </div>
  );
};

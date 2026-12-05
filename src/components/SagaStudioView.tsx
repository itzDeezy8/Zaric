import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  Check,
  Download,
  Eye,
  Feather,
  FileText,
  Flame,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  MessageSquare,
  Minimize2,
  Palette,
  Pencil,
  Plus,
  Save,
  Shield,
  Sparkles,
  Swords,
  Target,
  Trash2,
  Upload,
  Users,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  BOOK_ONE_PARTS,
  CORE_CHARACTERS,
  FERROTHYN_ABILITIES,
  FUTURE_BOOK_SEEDS,
  MALAKAIS_EIGHT,
  SAGA_BOOK_META,
  SAGA_REALMS,
  SAGA_SPECIES,
  SagaCharacterProfile,
  THE_SEVEN,
  ZARIC_FIVE_POINTS,
  ZARIC_POWER_PROGRESSION,
} from '../data/sagaBible.js';
import { api } from '../api.js';
import {
  BookSeriesChapter,
  BookSeriesState,
  CreativeDraft,
  CreativeGenre,
} from '../types.js';
import { CharacterPortrait } from './CharacterPortrait.js';
import { CharacterVisualizer } from './CharacterVisualizer.js';

export type SagaSubTab = 'codex' | 'factions' | 'visualizer' | 'reader' | 'drafter';

export interface SagaReaderExternalTrigger {
  kind: 'open_publish' | 'illustrate_all';
  nonce: number;
  chapterNumber?: number;
}

interface SagaStudioViewProps {
  subTab?: SagaSubTab;
  onSubTabChange?: (sub: SagaSubTab) => void;
  onDiscussInChat?: (prompt: string) => void;
  isAdmin?: boolean;
  onRequireAdmin?: () => void;
  externalReaderTrigger?: SagaReaderExternalTrigger | null;
  isFocusMode?: boolean;
  onFocusModeChange?: (active: boolean) => void;
}

type PovVoice = 'Zaric' | 'Marina' | 'Malakai Interlude';
type DraftStyleChoice = 'Lyrical Free Verse' | 'Action Beat' | 'Prose Scene';

const STYLE_TO_GENRE: Record<DraftStyleChoice, { genre: CreativeGenre; formatOption: string }> = {
  'Lyrical Free Verse': { genre: 'poetry', formatOption: 'Lyrical Free Verse' },
  'Action Beat': { genre: 'poetry', formatOption: 'Short Punchy Battle Beat' },
  'Prose Scene': { genre: 'book', formatOption: 'Novel Chapter Scene' },
};

const QUICK_SCENE_PROMPTS: Array<{
  label: string;
  part: string;
  pov: PovVoice;
  style: DraftStyleChoice;
  prompt: string;
}> = [
  {
    label: 'Porch Light & Red Clay (Part I)',
    part: 'Part I',
    pov: 'Zaric',
    style: 'Lyrical Free Verse',
    prompt:
      'Open on a humid Mississippi evening where church hymns carry across the yard and Zaric feels static under his knuckles before his speed first breaks loose.',
  },
  {
    label: 'Ferrothyn & Conductive Iron (Part II)',
    part: 'Part II',
    pov: 'Zaric',
    style: 'Action Beat',
    prompt:
      'Write the first sparring beat where Ferrothyn forges conductive iron rods from his own scales so Zaric can aim raw galaxy-purple lightning without tearing the field apart.',
  },
  {
    label: 'The River Elder’s Warning (Part I/II)',
    part: 'Part II',
    pov: 'Marina',
    style: 'Lyrical Free Verse',
    prompt:
      'Marina stands by the southern river reading a fresh tear between realms, remembering three centuries of exile and seeing the unscripted weight resting on Zaric.',
  },
  {
    label: 'Split Second in the Dark (Part II)',
    part: 'Part II',
    pov: 'Malakai Interlude',
    style: 'Prose Scene',
    prompt:
      'Malakai watches Zaric train from across the clearing, feeling Chronoveth flicker out of sync beside him as love curdled into resentment pushes him toward fear and power.',
  },
];

function paginateChapter(content: string, wordsPerPage = 280): string[] {
  const clean = (content || '').trim();
  if (!clean) return [''];

  const explicitChunks = clean
    .split(/\n\s*---PAGE---\s*\n/i)
    .map(c => c.trim())
    .filter(Boolean);
  if (explicitChunks.length > 1) {
    return explicitChunks;
  }

  const paragraphs = clean.split(/\n{2,}/).filter(p => p.trim());
  if (paragraphs.length === 0) return [''];
  const pages: string[] = [];
  let current: string[] = [];
  let wordCount = 0;

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean).length;
    if (wordCount > 0 && wordCount + words > wordsPerPage) {
      pages.push(current.join('\n\n'));
      current = [para];
      wordCount = words;
    } else {
      current.push(para);
      wordCount += words;
    }
  }
  if (current.length > 0) {
    pages.push(current.join('\n\n'));
  }
  return pages;
}

type BulkParseMode = 'auto' | 'one_per_file';

interface StagedUploadChapter {
  tempId: string;
  sourceFile: string;
  chapterNumber: number;
  title: string;
  partLabel: string;
  povCharacter: string;
  content: string;
  wordCount: number;
  pageCount: number;
}

function derivePartFromChapterNumber(num: number): string {
  if (num <= 8) return 'Part I';
  if (num <= 16) return 'Part II';
  return 'Part III';
}

function inferPartLabel(rawText: string, chNum: number): string {
  const head = rawText.slice(0, 500);
  const explicit = head.match(/^(?:#{1,3}\s*)?(?:part|act)\s*(?:[:\-–—]\s*)?([IVX]+|\d+)(?:\b.*)?$/im);
  if (explicit) {
    return `Part ${explicit[1].toUpperCase()}`;
  }
  return derivePartFromChapterNumber(chNum);
}

function inferPovCharacter(rawText: string): string {
  const head = rawText.slice(0, 500);
  const explicit = head.match(/^(?:pov|point of view)\s*[:\-–—]\s*([A-Z][a-zA-Z]{1,24})\b/im);
  if (explicit) {
    return explicit[1].trim();
  }
  const sample = rawText.slice(0, 1800);
  const cast = ['Zaric', 'Marina', 'Malakai', 'Ferrothyn', 'Solene', 'Kael', 'Nolan'];
  let best = 'Zaric';
  let bestHits = 0;
  for (const name of cast) {
    const hits = sample.match(new RegExp(`\\b${name}\\b`, 'gi'))?.length || 0;
    if (hits > bestHits) {
      bestHits = hits;
      best = name;
    }
  }
  return best;
}

function stripLeadingMetadataLines(text: string): string {
  const lines = text.split('\n');
  let idx = 0;
  while (idx < Math.min(4, lines.length)) {
    const trimmed = lines[idx].trim();
    if (
      !trimmed ||
      /^(?:pov|point of view|part|act|book)\s*[:\-–—]/i.test(trimmed)
    ) {
      idx += 1;
    } else {
      break;
    }
  }
  const rest = lines.slice(idx).join('\n').trim();
  return rest || text.trim();
}

function parseSingleFileIntoChapters(
  filename: string,
  rawText: string,
  fallbackStartNumber: number,
  mode: BulkParseMode = 'auto'
): StagedUploadChapter[] {
  const clean = rawText.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const headingRegex = /^(?:#{1,3}\s*)?(?:chapter|ch\.?)\s+(\d+)(?:\s*[:.\-–—]\s*(.+?))?\s*$/gim;
  const matches = Array.from(clean.matchAll(headingRegex));

  if (mode === 'auto' && matches.length >= 2) {
    const out: StagedUploadChapter[] = [];
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const chNum = Math.max(1, Number(m[1]) || fallbackStartNumber + i);
      const start = (m.index || 0) + m[0].length;
      const end = i + 1 < matches.length ? matches[i + 1].index || clean.length : clean.length;
      const rawBody = clean.slice(start, end).trim();
      const body = stripLeadingMetadataLines(rawBody);
      if (!body) continue;
      const headingTitle = (m[2] || '').trim().replace(/^["']|["']$/g, '');
      out.push({
        tempId: `stg-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        sourceFile: filename,
        chapterNumber: chNum,
        title: (headingTitle || `Chapter ${chNum}`).slice(0, 140),
        partLabel: inferPartLabel(rawBody, chNum),
        povCharacter: inferPovCharacter(rawBody),
        content: body,
        wordCount: body.split(/\s+/).filter(Boolean).length,
        pageCount: Math.max(1, paginateChapter(body).length),
      });
    }
    if (out.length > 0) return out;
  }

  const baseName = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const fileChapterMatch = baseName.match(/(?:chapter|ch\.?)\s*(\d+)(?:\s*[:.\-–—]?\s*(.*))?/i);
  const filePrefixNumMatch = baseName.match(/^(\d{1,3})(?:\s*[:.\-–—]?\s*(.+))?$/);
  const firstHeading = matches.length >= 1 ? matches[0] : null;
  let chapterNumber = fallbackStartNumber;
  let title = baseName || `Chapter ${fallbackStartNumber}`;
  let content = clean;

  if (firstHeading && typeof firstHeading.index === 'number' && firstHeading.index < 180) {
    chapterNumber = Math.max(1, Number(firstHeading[1]) || fallbackStartNumber);
    const afterHeading = clean.slice(firstHeading.index + firstHeading[0].length).trim();
    if (afterHeading.length > 20) {
      content = stripLeadingMetadataLines(afterHeading);
    }
    title =
      (firstHeading[2] || '').trim().replace(/^["']|["']$/g, '') ||
      (fileChapterMatch?.[2] || '').trim() ||
      (filePrefixNumMatch?.[2] || '').trim() ||
      `Chapter ${chapterNumber}`;
  } else if (fileChapterMatch) {
    chapterNumber = Math.max(1, Number(fileChapterMatch[1]) || fallbackStartNumber);
    title = (fileChapterMatch[2] || '').trim() || `Chapter ${chapterNumber}`;
    content = stripLeadingMetadataLines(clean);
  } else if (filePrefixNumMatch) {
    chapterNumber = Math.max(1, Number(filePrefixNumMatch[1]) || fallbackStartNumber);
    title = (filePrefixNumMatch[2] || '').trim() || `Chapter ${chapterNumber}`;
    content = stripLeadingMetadataLines(clean);
  } else {
    const mdH1 = clean.match(/^#\s+(.+)\n+/);
    if (mdH1) {
      title = mdH1[1].trim();
      content = stripLeadingMetadataLines(clean.slice(mdH1[0].length).trim() || clean);
    } else {
      content = stripLeadingMetadataLines(clean);
    }
  }

  return [
    {
      tempId: `stg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sourceFile: filename,
      chapterNumber,
      title: title.slice(0, 140),
      partLabel: inferPartLabel(clean, chapterNumber),
      povCharacter: inferPovCharacter(clean),
      content,
      wordCount: content.split(/\s+/).filter(Boolean).length,
      pageCount: Math.max(1, paginateChapter(content).length),
    },
  ];
}

function buildStagedChaptersFromTextFiles(
  files: Array<{ name: string; text: string }>,
  existingMaxNumber: number,
  mode: BulkParseMode,
  alreadyUsedNumbers: number[] = []
): StagedUploadChapter[] {
  const sortedFiles = [...files].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );
  const usedNumbers = new Set<number>(alreadyUsedNumbers);
  const highestUsed = alreadyUsedNumbers.reduce((m, n) => Math.max(m, n), existingMaxNumber);
  let nextFallback = Math.max(1, highestUsed + 1);
  const staged: StagedUploadChapter[] = [];

  for (const file of sortedFiles) {
    const entries = parseSingleFileIntoChapters(file.name, file.text, nextFallback, mode);
    for (const entry of entries) {
      let assignedNumber = entry.chapterNumber;
      while (usedNumbers.has(assignedNumber)) {
        assignedNumber += 1;
      }
      usedNumbers.add(assignedNumber);
      staged.push({
        ...entry,
        chapterNumber: assignedNumber,
      });
      nextFallback = Math.max(nextFallback + 1, assignedNumber + 1);
    }
  }

  return staged;
}

interface ChapterReadingProgress {
  lastPage: number;
  maxPageRead: number;
  totalPages: number;
  completed: boolean;
  updatedAt: string;
}

const READER_PROGRESS_STORAGE_KEY = 'zaric_saga_reader_progress_v1';
const DAILY_GOAL_STORAGE_KEY = 'zaric_saga_daily_goal_v1';
const DRAFT_BACKUP_PREFIX = 'zaric_saga_draft_backup_';
const DRAFT_SYNC_QUEUE_KEY = 'zaric_saga_draft_sync_queue_v1';

interface LocalDraftBackup {
  title: string;
  content: string;
  updatedAt: string;
}

interface QueuedDraftSyncItem {
  draftId: string;
  title: string;
  content: string;
  queuedAt: string;
}

function getDraftBackupKey(draftId: string | null): string {
  return `${DRAFT_BACKUP_PREFIX}${draftId || 'scratch'}`;
}

function readDraftBackup(draftId: string | null): LocalDraftBackup | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getDraftBackupKey(draftId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.title === 'string' &&
      typeof parsed.content === 'string' &&
      typeof parsed.updatedAt === 'string'
    ) {
      return parsed as LocalDraftBackup;
    }
  } catch {
    // ignore corrupted local backup
  }
  return null;
}

function writeDraftBackup(draftId: string | null, title: string, content: string): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: LocalDraftBackup = {
      title,
      content,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(getDraftBackupKey(draftId), JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function clearDraftBackup(draftId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getDraftBackupKey(draftId));
  } catch {
    // ignore storage errors
  }
}

function readDraftSyncQueue(): Record<string, QueuedDraftSyncItem> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DRAFT_SYNC_QUEUE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeDraftSyncQueue(queue: Record<string, QueuedDraftSyncItem>): void {
  if (typeof window === 'undefined') return;
  try {
    const keys = Object.keys(queue);
    if (keys.length === 0) {
      window.localStorage.removeItem(DRAFT_SYNC_QUEUE_KEY);
    } else {
      window.localStorage.setItem(DRAFT_SYNC_QUEUE_KEY, JSON.stringify(queue));
    }
  } catch {
    // ignore storage quota errors
  }
}

function enqueueDraftSync(draftId: string, title: string, content: string): void {
  const queue = readDraftSyncQueue();
  queue[draftId] = {
    draftId,
    title,
    content,
    queuedAt: new Date().toISOString(),
  };
  writeDraftSyncQueue(queue);
}

function removeDraftFromSyncQueue(draftId: string): void {
  const queue = readDraftSyncQueue();
  if (queue[draftId]) {
    delete queue[draftId];
    writeDraftSyncQueue(queue);
  }
}

function countSceneWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function loadDailyGoalTarget(): number {
  if (typeof window === 'undefined') return 500;
  try {
    const raw = window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY);
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 50 && num <= 50000) {
      return Math.round(num);
    }
  } catch {
    // ignore storage errors
  }
  return 500;
}

function loadReaderProgressMap(): Record<string, ChapterReadingProgress> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(READER_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export const SagaStudioView: React.FC<SagaStudioViewProps> = ({
  subTab: controlledSubTab,
  onSubTabChange,
  onDiscussInChat,
  isAdmin = false,
  onRequireAdmin,
  externalReaderTrigger,
  isFocusMode: controlledFocusMode,
  onFocusModeChange,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<SagaSubTab>(controlledSubTab || 'codex');
  const [internalFocusMode, setInternalFocusMode] = useState<boolean>(false);

  const focusModeActive =
    typeof controlledFocusMode === 'boolean' ? controlledFocusMode : internalFocusMode;

  const setFocusMode = (next: boolean) => {
    setInternalFocusMode(next);
    onFocusModeChange?.(next);
  };

  useEffect(() => {
    if (controlledSubTab) {
      setInternalSubTab(controlledSubTab);
    }
  }, [controlledSubTab]);

  useEffect(() => {
    if (!focusModeActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFocusMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusModeActive]);

  const activeSubTab = controlledSubTab || internalSubTab;
  const setSubTab = (next: SagaSubTab) => {
    setInternalSubTab(next);
    onSubTabChange?.(next);
  };

  const [selectedCharacter, setSelectedCharacter] = useState<SagaCharacterProfile | null>(null);
  const [selectedCodexEntry, setSelectedCodexEntry] = useState<{
    category: string;
    title: string;
    subtitle?: string;
    body: string;
    characterId?: string;
  } | null>(null);
  const [visualizerTargetCharId, setVisualizerTargetCharId] = useState<string>('zaric');
  const [bookSeries, setBookSeries] = useState<BookSeriesState | null>(null);
  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [readerPage, setReaderPage] = useState<number>(1);
  const [readerNotice, setReaderNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [readingProgress, setReadingProgress] = useState<Record<string, ChapterReadingProgress>>(
    () => loadReaderProgressMap()
  );

  // Admin Reader Studio state
  const [showChapterEditor, setShowChapterEditor] = useState(false);
  const [editChTitle, setEditChTitle] = useState('');
  const [editChNumber, setEditChNumber] = useState<number>(23);
  const [editChPart, setEditChPart] = useState('Part I');
  const [editChPov, setEditChPov] = useState('Zaric');
  const [editChDirection, setEditChDirection] = useState('');
  const [editChContent, setEditChContent] = useState('');
  const [busyReaderAction, setBusyReaderAction] = useState<string | null>(null);
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(null);

  // Batch Chapter File Upload Drawer (Bulk Drop)
  const [showUploadDrawer, setShowUploadDrawer] = useState(false);
  const [bulkParseMode, setBulkParseMode] = useState<BulkParseMode>('auto');
  const [droppedFileCache, setDroppedFileCache] = useState<Array<{ name: string; text: string }>>([]);
  const [stagedChapters, setStagedChapters] = useState<StagedUploadChapter[]>([]);
  const [expandedStagedId, setExpandedStagedId] = useState<string | null>(null);
  const [autoMakePicturesOnUpload, setAutoMakePicturesOnUpload] = useState<boolean>(true);
  const [uploadEveryNPages, setUploadEveryNPages] = useState<number>(2);
  const [dragOverUpload, setDragOverUpload] = useState<boolean>(false);
  const [isReaderSurfaceDragOver, setIsReaderSurfaceDragOver] = useState<boolean>(false);
  const readerDragDepthRef = useRef<number>(0);
  const chapterFileInputRef = useRef<HTMLInputElement | null>(null);

  // Publish Book (Retail EPUB / PDF) Modal
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [pubTitle, setPubTitle] = useState('Where Lightning Learns to Stay');
  const [pubSubtitle, setPubSubtitle] = useState('Book One · Where Lightning Learns to Stay Saga');
  const [pubAuthor, setPubAuthor] = useState('Zaric Author');
  const [pubPublisher, setPubPublisher] = useState('Independent Press');
  const [pubIsbn, setPubIsbn] = useState('');
  const [pubCopyrightYear, setPubCopyrightYear] = useState(String(new Date().getFullYear()));
  const [pubTrimSize, setPubTrimSize] = useState<'6x9' | '5.5x8.5' | 'letter'>('6x9');
  const [pubDedication, setPubDedication] = useState('');
  const [pubDescription, setPubDescription] = useState('');
  const [pubCoverImageUrl, setPubCoverImageUrl] = useState('/api/book-series/art/anchor_zaric.jpg');
  const [publishingFormat, setPublishingFormat] = useState<'epub' | 'pdf' | null>(null);
  const [publishNotice, setPublishNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Scene & Free-Verse Drafter state
  const [selectedPart, setSelectedPart] = useState<string>('Part I');
  const [selectedPov, setSelectedPov] = useState<PovVoice>('Zaric');
  const [selectedStyle, setSelectedStyle] = useState<DraftStyleChoice>('Lyrical Free Verse');
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [scenePrompt, setScenePrompt] = useState<string>(QUICK_SCENE_PROMPTS[0].prompt);
  const [drafts, setDrafts] = useState<CreativeDraft[]>([]);
  const [activeDraft, setActiveDraft] = useState<CreativeDraft | null>(null);
  const [isScratchSession, setIsScratchSession] = useState<boolean>(false);
  const [editorTitle, setEditorTitle] = useState<string>('');
  const [editorContent, setEditorContent] = useState<string>('');
  const [dailyGoalWords, setDailyGoalWords] = useState<number>(() => loadDailyGoalTarget());
  const [autoSaveStatus, setAutoSaveStatus] = useState<
    'idle' | 'pending' | 'saving' | 'saved' | 'error'
  >('idle');
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string | null>(null);
  const lastSavedSnapshotRef = useRef<{
    draftId: string | null;
    title: string;
    content: string;
  }>({ draftId: null, title: '', content: '' });
  const latestEditorRef = useRef<{
    draftId: string | null;
    isScratch: boolean;
    title: string;
    content: string;
  }>({
    draftId: null,
    isScratch: false,
    title: '',
    content: '',
  });
  latestEditorRef.current = {
    draftId: activeDraft?.id || null,
    isScratch: isScratchSession,
    title: editorTitle,
    content: editorContent,
  };
  const [loadingDrafts, setLoadingDrafts] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [savingDraft, setSavingDraft] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [drafterNotice, setDrafterNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );

  const handleUpdateDailyGoal = (rawVal: number) => {
    const safe = Number.isFinite(rawVal)
      ? Math.max(50, Math.min(50000, Math.round(rawVal)))
      : 500;
    setDailyGoalWords(safe);
    try {
      window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, String(safe));
    } catch {
      // ignore storage errors
    }
  };

  const flushBackgroundSyncQueue = async () => {
    const queue = readDraftSyncQueue();
    const items = Object.values(queue);
    if (items.length === 0) return;

    for (const item of items) {
      try {
        const res = await api.updateCreativeDraft(item.draftId, {
          title: item.title.trim() || 'Untitled Scene',
          content: item.content,
          learnFromEdit: false,
        });
        removeDraftFromSyncQueue(item.draftId);
        setDrafts(prev => prev.map(d => (d.id === res.draft.id ? res.draft : d)));
        setActiveDraft(prev => (prev?.id === res.draft.id ? res.draft : prev));
        if (
          latestEditorRef.current.draftId === item.draftId &&
          latestEditorRef.current.title === item.title &&
          latestEditorRef.current.content === item.content
        ) {
          lastSavedSnapshotRef.current = {
            draftId: item.draftId,
            title: item.title,
            content: item.content,
          };
          setLastAutoSavedAt(new Date().toLocaleTimeString());
          setAutoSaveStatus('saved');
        }
      } catch {
        // leave queued for next reconnect
      }
    }
  };

  useEffect(() => {
    void loadDrafts().then(() => flushBackgroundSyncQueue());
    void loadBookSeries();
    const handleLiveBookUpdate = () => {
      void loadBookSeries();
    };
    const handleOnlineReconnect = () => {
      void flushBackgroundSyncQueue();
    };
    const flushDirtyToLocalBackup = () => {
      const latest = latestEditorRef.current;
      if (!latest.draftId && !latest.isScratch) return;
      const baseline = lastSavedSnapshotRef.current;
      const isDirty =
        baseline.draftId !== latest.draftId ||
        baseline.title !== latest.title ||
        baseline.content !== latest.content;
      if (!isDirty) return;
      writeDraftBackup(latest.draftId, latest.title, latest.content);
      if (latest.draftId) {
        enqueueDraftSync(latest.draftId, latest.title, latest.content);
      }
    };

    window.addEventListener('zaric-book-updated', handleLiveBookUpdate);
    window.addEventListener('online', handleOnlineReconnect);
    window.addEventListener('pagehide', flushDirtyToLocalBackup);
    window.addEventListener('beforeunload', flushDirtyToLocalBackup);
    return () => {
      flushDirtyToLocalBackup();
      window.removeEventListener('zaric-book-updated', handleLiveBookUpdate);
      window.removeEventListener('online', handleOnlineReconnect);
      window.removeEventListener('pagehide', flushDirtyToLocalBackup);
      window.removeEventListener('beforeunload', flushDirtyToLocalBackup);
    };
  }, []);

  // Debounced 3-second auto-save for the SagaStudioView drafting session
  useEffect(() => {
    if (!activeDraft && !isScratchSession) return;
    const draftId = activeDraft?.id || null;
    const baseline = lastSavedSnapshotRef.current;
    const hasChanged =
      baseline.draftId !== draftId ||
      baseline.title !== editorTitle ||
      baseline.content !== editorContent;

    if (!hasChanged) return;

    setAutoSaveStatus('pending');
    const targetDraftId = draftId;
    const targetTitle = editorTitle;
    const targetContent = editorContent;

    const timer = window.setTimeout(async () => {
      writeDraftBackup(targetDraftId, targetTitle, targetContent);

      if (!targetDraftId) {
        lastSavedSnapshotRef.current = {
          draftId: null,
          title: targetTitle,
          content: targetContent,
        };
        setLastAutoSavedAt(new Date().toLocaleTimeString());
        setAutoSaveStatus('saved');
        return;
      }

      setAutoSaveStatus('saving');
      try {
        const res = await api.updateCreativeDraft(targetDraftId, {
          title: targetTitle.trim() || activeDraft?.title || 'Untitled Scene',
          content: targetContent,
          learnFromEdit: false,
        });
        removeDraftFromSyncQueue(targetDraftId);
        setDrafts(prev => prev.map(d => (d.id === res.draft.id ? res.draft : d)));
        setActiveDraft(prev => (prev?.id === res.draft.id ? res.draft : prev));
        lastSavedSnapshotRef.current = {
          draftId: targetDraftId,
          title: targetTitle,
          content: targetContent,
        };
        setLastAutoSavedAt(new Date().toLocaleTimeString());
        // Only mark saved if user hasn't typed even newer edits while request was in flight
        if (
          latestEditorRef.current.title === targetTitle &&
          latestEditorRef.current.content === targetContent
        ) {
          setAutoSaveStatus('saved');
        }
      } catch {
        enqueueDraftSync(targetDraftId, targetTitle, targetContent);
        setAutoSaveStatus('error');
      }
    }, 3000);

    return () => window.clearTimeout(timer);
  }, [activeDraft?.id, isScratchSession, editorTitle, editorContent]);

  const loadBookSeries = async () => {
    try {
      const res = await api.getBookSeries();
      setBookSeries(res.bookSeries);
      if (res.bookSeries?.chapters?.length && !activeChapterId) {
        const sorted = [...res.bookSeries.chapters].sort((a, b) => a.chapterNumber - b.chapterNumber);
        setActiveChapterId(sorted[0].id);
        setEditChNumber(sorted.length + 1);
      }
    } catch {
      // ignore initial offline error
    }
  };

  const loadDrafts = async () => {
    setLoadingDrafts(true);
    try {
      const res = await api.getCreativeProfiles();
      const sorted = [...(res.drafts || [])].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      setDrafts(sorted);
      if (sorted.length > 0 && !activeDraft) {
        const primary = sorted[0];
        const localBackup = readDraftBackup(primary.id);
        const serverMs = new Date(primary.updatedAt).getTime() || 0;
        const backupMs = localBackup ? new Date(localBackup.updatedAt).getTime() || 0 : 0;
        const hasNewerBackup =
          Boolean(localBackup) &&
          backupMs > serverMs &&
          (localBackup!.title !== primary.title || localBackup!.content !== primary.content);

        lastSavedSnapshotRef.current = {
          draftId: primary.id,
          title: primary.title,
          content: primary.content,
        };
        setActiveDraft(primary);
        setIsScratchSession(false);
        setEditorTitle(hasNewerBackup ? localBackup!.title : primary.title);
        setEditorContent(hasNewerBackup ? localBackup!.content : primary.content);
        setAutoSaveStatus(hasNewerBackup ? 'pending' : 'idle');
      } else if (sorted.length === 0 && !activeDraft) {
        const scratchBackup = readDraftBackup(null);
        if (scratchBackup && (scratchBackup.title.trim() || scratchBackup.content.trim())) {
          lastSavedSnapshotRef.current = {
            draftId: null,
            title: scratchBackup.title,
            content: scratchBackup.content,
          };
          setIsScratchSession(true);
          setEditorTitle(scratchBackup.title);
          setEditorContent(scratchBackup.content);
          setAutoSaveStatus('saved');
          setLastAutoSavedAt(new Date(scratchBackup.updatedAt).toLocaleTimeString());
        }
      }
    } catch {
      // Restore local scratchpad backup even when offline
      if (!activeDraft) {
        const scratchBackup = readDraftBackup(null);
        if (scratchBackup && (scratchBackup.title.trim() || scratchBackup.content.trim())) {
          lastSavedSnapshotRef.current = {
            draftId: null,
            title: scratchBackup.title,
            content: scratchBackup.content,
          };
          setIsScratchSession(true);
          setEditorTitle(scratchBackup.title);
          setEditorContent(scratchBackup.content);
          setAutoSaveStatus('saved');
          setLastAutoSavedAt(new Date(scratchBackup.updatedAt).toLocaleTimeString());
        }
      }
    } finally {
      setLoadingDrafts(false);
    }
  };

  const anchorImageById = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of bookSeries?.characterAnchors || []) {
      if (a.canonicalImageUrl) {
        map.set(a.id.toLowerCase(), a.canonicalImageUrl);
      }
    }
    return map;
  }, [bookSeries?.characterAnchors]);

  const sortedChapters = useMemo<BookSeriesChapter[]>(() => {
    return [...(bookSeries?.chapters || [])].sort((a, b) => a.chapterNumber - b.chapterNumber);
  }, [bookSeries?.chapters]);

  const activeChapter = useMemo(() => {
    return sortedChapters.find(c => c.id === activeChapterId) || sortedChapters[0] || null;
  }, [sortedChapters, activeChapterId]);

  const chapterPages = useMemo(() => {
    return activeChapter ? paginateChapter(activeChapter.content) : [];
  }, [activeChapter?.id, activeChapter?.content]);

  const chapterTotalPagesById = useMemo(() => {
    const map = new Map<string, number>();
    for (const ch of sortedChapters) {
      map.set(ch.id, Math.max(1, paginateChapter(ch.content).length));
    }
    return map;
  }, [sortedChapters]);

  const completedChaptersCount = useMemo(() => {
    return sortedChapters.filter(ch => Boolean(readingProgress[ch.id]?.completed)).length;
  }, [sortedChapters, readingProgress]);

  const overallBookPercent = useMemo(() => {
    if (sortedChapters.length === 0) return 0;
    let totalRatio = 0;
    for (const ch of sortedChapters) {
      const total = chapterTotalPagesById.get(ch.id) || 1;
      const prog = readingProgress[ch.id];
      if (prog?.completed) {
        totalRatio += 1;
      } else if (prog && prog.maxPageRead > 0) {
        totalRatio += Math.min(1, prog.maxPageRead / total);
      }
    }
    return Math.round((totalRatio / sortedChapters.length) * 100);
  }, [sortedChapters, chapterTotalPagesById, readingProgress]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(READER_PROGRESS_STORAGE_KEY, JSON.stringify(readingProgress));
    } catch {
      // ignore storage quota issues
    }
  }, [readingProgress]);

  useEffect(() => {
    if (activeSubTab !== 'reader' || !activeChapter) return;
    const totalPages = Math.max(1, chapterPages.length);
    const safePage = Math.max(1, Math.min(readerPage, totalPages));

    setReadingProgress(prev => {
      const existing = prev[activeChapter.id];
      const maxPageRead = Math.max(existing?.maxPageRead || 0, safePage);
      const completed = Boolean(existing?.completed) || safePage >= totalPages;
      if (
        existing &&
        existing.lastPage === safePage &&
        existing.maxPageRead === maxPageRead &&
        existing.totalPages === totalPages &&
        existing.completed === completed
      ) {
        return prev;
      }
      return {
        ...prev,
        [activeChapter.id]: {
          lastPage: safePage,
          maxPageRead,
          totalPages,
          completed,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }, [activeSubTab, activeChapter?.id, chapterPages.length, readerPage]);

  const handleSelectChapter = (chapter: BookSeriesChapter) => {
    setActiveChapterId(chapter.id);
    const total = chapterTotalPagesById.get(chapter.id) || Math.max(1, paginateChapter(chapter.content).length);
    const saved = readingProgress[chapter.id];
    if (saved && !saved.completed && saved.lastPage > 1) {
      setReaderPage(Math.min(saved.lastPage, total));
    } else {
      setReaderPage(1);
    }
  };

  const toggleChapterCompleted = (chapter: BookSeriesChapter) => {
    const total = chapterTotalPagesById.get(chapter.id) || Math.max(1, paginateChapter(chapter.content).length);
    setReadingProgress(prev => {
      const existing = prev[chapter.id];
      const nextCompleted = !existing?.completed;
      return {
        ...prev,
        [chapter.id]: {
          lastPage: nextCompleted ? total : 1,
          maxPageRead: nextCompleted ? total : 0,
          totalPages: total,
          completed: nextCompleted,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  };

  const handleSelectDraft = (draft: CreativeDraft) => {
    const localBackup = readDraftBackup(draft.id);
    const serverMs = new Date(draft.updatedAt).getTime() || 0;
    const backupMs = localBackup ? new Date(localBackup.updatedAt).getTime() || 0 : 0;
    const hasNewerBackup =
      Boolean(localBackup) &&
      backupMs > serverMs &&
      (localBackup!.title !== draft.title || localBackup!.content !== draft.content);

    lastSavedSnapshotRef.current = {
      draftId: draft.id,
      title: draft.title,
      content: draft.content,
    };
    setActiveDraft(draft);
    setIsScratchSession(false);
    setEditorTitle(hasNewerBackup ? localBackup!.title : draft.title);
    setEditorContent(hasNewerBackup ? localBackup!.content : draft.content);
    setAutoSaveStatus(hasNewerBackup ? 'pending' : 'idle');
    setDrafterNotice(null);
  };

  const handleGenerateScene = async () => {
    if (!scenePrompt.trim() || generating) return;
    setGenerating(true);
    setDrafterNotice(null);
    try {
      const cfg = STYLE_TO_GENRE[selectedStyle];
      const partMeta = BOOK_ONE_PARTS.find(p => p.partLabel === selectedPart);
      const compiledPrompt = [
        `Book: "Where Lightning Learns to Stay" — Book One`,
        `Section: ${selectedPart}${partMeta ? ` ("${partMeta.title}")` : ''}`,
        `POV Voice: ${selectedPov}`,
        `Format & Cadence: ${selectedStyle} (honor the canon: lyrical free verse by default, short punchy lines in battle beats; keep Book Two/Three reveals unresolved).`,
        `Scene Direction: ${scenePrompt.trim()}`,
      ].join('\n');

      const res = await api.generateCreativeDraft({
        genre: cfg.genre,
        formatOption: cfg.formatOption,
        title:
          draftTitle.trim() ||
          `${selectedPart} — ${selectedPov} (${selectedStyle})`,
        prompt: compiledPrompt,
      });

      lastSavedSnapshotRef.current = {
        draftId: res.draft.id,
        title: res.draft.title,
        content: res.draft.content,
      };
      setDrafts(prev => [res.draft, ...prev.filter(d => d.id !== res.draft.id)]);
      setActiveDraft(res.draft);
      setIsScratchSession(false);
      setEditorTitle(res.draft.title);
      setEditorContent(res.draft.content);
      setAutoSaveStatus('saved');
      setLastAutoSavedAt(new Date().toLocaleTimeString());
      setDrafterNotice({ kind: 'ok', text: 'Draft generated and saved to your Book One library.' });
    } catch (err: any) {
      setDrafterNotice({
        kind: 'err',
        text: err?.message || 'Could not generate scene draft right now.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEditedDraft = async () => {
    if (savingDraft) return;
    if (!activeDraft) {
      if (!editorContent.trim() && !editorTitle.trim()) return;
      setSavingDraft(true);
      setDrafterNotice(null);
      try {
        const cfg = STYLE_TO_GENRE[selectedStyle];
        const created = await api.generateCreativeDraft({
          genre: cfg.genre,
          formatOption: cfg.formatOption,
          title: editorTitle.trim() || `${selectedPart} — ${selectedPov} Scene`,
          prompt: `Preserve and polish this user-written scene draft:\n\n${editorContent}`,
        });
        const updated = await api.updateCreativeDraft(created.draft.id, {
          title: editorTitle.trim() || created.draft.title,
          content: editorContent,
          learnFromEdit: true,
        });
        lastSavedSnapshotRef.current = {
          draftId: updated.draft.id,
          title: updated.draft.title,
          content: updated.draft.content,
        };
        clearDraftBackup(null);
        writeDraftBackup(updated.draft.id, updated.draft.title, updated.draft.content);
        removeDraftFromSyncQueue(updated.draft.id);
        setDrafts(prev => [updated.draft, ...prev.filter(d => d.id !== updated.draft.id)]);
        setActiveDraft(updated.draft);
        setIsScratchSession(false);
        setAutoSaveStatus('saved');
        setLastAutoSavedAt(new Date().toLocaleTimeString());
        setDrafterNotice({
          kind: 'ok',
          text: updated.learnedSummary || 'Saved scratchpad draft to Book One library.',
        });
      } catch (err: any) {
        setDrafterNotice({
          kind: 'err',
          text: err?.message || 'Failed to save scratchpad draft.',
        });
      } finally {
        setSavingDraft(false);
      }
      return;
    }

    setSavingDraft(true);
    setDrafterNotice(null);
    try {
      const savedTitle = editorTitle.trim() || activeDraft.title;
      const res = await api.updateCreativeDraft(activeDraft.id, {
        title: savedTitle,
        content: editorContent,
        learnFromEdit: true,
      });
      lastSavedSnapshotRef.current = {
        draftId: res.draft.id,
        title: savedTitle,
        content: editorContent,
      };
      writeDraftBackup(res.draft.id, savedTitle, editorContent);
      removeDraftFromSyncQueue(res.draft.id);
      setDrafts(prev => prev.map(d => (d.id === res.draft.id ? res.draft : d)));
      setActiveDraft(res.draft);
      setAutoSaveStatus('saved');
      setLastAutoSavedAt(new Date().toLocaleTimeString());
      setDrafterNotice({
        kind: 'ok',
        text: res.learnedSummary || 'Saved draft and updated Zaric’s writing cadence profile.',
      });
    } catch (err: any) {
      setDrafterNotice({
        kind: 'err',
        text: err?.message || 'Failed to save draft changes.',
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDeleteDraft = async (id: string) => {
    try {
      await api.deleteCreativeDraft(id);
      clearDraftBackup(id);
      removeDraftFromSyncQueue(id);
      const next = drafts.filter(d => d.id !== id);
      setDrafts(next);
      if (activeDraft?.id === id) {
        if (next[0]) {
          handleSelectDraft(next[0]);
        } else {
          lastSavedSnapshotRef.current = { draftId: null, title: '', content: '' };
          setActiveDraft(null);
          setIsScratchSession(false);
          setEditorTitle('');
          setEditorContent('');
          setAutoSaveStatus('idle');
        }
      }
    } catch {
      // ignore
    }
  };

  const handleCopyDraft = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  // Hydrate Publish Book metadata form whenever bookSeries updates
  useEffect(() => {
    if (!bookSeries) return;
    const pm = bookSeries.publishMeta;
    setPubTitle(bookSeries.currentBookTitle || SAGA_BOOK_META.title);
    setPubSubtitle(pm?.subtitle ?? bookSeries.seriesTitle ?? '');
    setPubAuthor(pm?.authorName || 'Zaric Author');
    setPubPublisher(pm?.publisherName || 'Independent Press');
    setPubIsbn(pm?.isbn || '');
    setPubCopyrightYear(pm?.copyrightYear || String(new Date().getFullYear()));
    setPubTrimSize(pm?.trimSize || '6x9');
    setPubDedication(pm?.dedication || '');
    setPubDescription(pm?.description ?? bookSeries.seriesPremise ?? '');
    if (pm?.coverImageUrl) {
      setPubCoverImageUrl(pm.coverImageUrl);
    }
  }, [bookSeries?.updatedAt]);

  // Respond to chat voice/text commands ("publish book", "make pictures")
  useEffect(() => {
    if (!externalReaderTrigger) return;
    if (externalReaderTrigger.kind === 'open_publish') {
      setPublishNotice(null);
      setShowPublishModal(true);
    } else if (externalReaderTrigger.kind === 'illustrate_all') {
      if (externalReaderTrigger.chapterNumber) {
        const match = sortedChapters.find(
          c => c.chapterNumber === externalReaderTrigger.chapterNumber
        );
        if (match) {
          setActiveChapterId(match.id);
          void handleMakePicturesForChapters([match.id]);
          return;
        }
      }
      void handleMakePicturesForChapters();
    }
  }, [externalReaderTrigger?.nonce]);

  const requireAdminOrNotify = (): boolean => {
    if (isAdmin) return true;
    setReaderNotice({
      kind: 'err',
      text: 'Sign in as Owner Admin first to upload chapters or render new illustrations.',
    });
    onRequireAdmin?.();
    return false;
  };

  // Admin Reader Controls
  const handleAdminSaveChapter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAdminOrNotify() || !editChTitle.trim() || !editChContent.trim()) return;
    setBusyReaderAction('save_chapter');
    setReaderNotice(null);
    try {
      const res = await api.saveBookChapter({
        bookNumber: 1,
        chapterNumber: editChNumber,
        title: editChTitle.trim(),
        partLabel: editChPart,
        povCharacter: editChPov,
        content: editChContent,
        learnVoice: true,
      });
      setBookSeries(res.bookSeries);
      setActiveChapterId(res.chapter.id);
      setReaderPage(1);
      setShowChapterEditor(false);
      window.dispatchEvent(new CustomEvent('zaric-book-updated'));
      setReaderNotice({ kind: 'ok', text: `Saved Chapter ${res.chapter.chapterNumber}: ${res.chapter.title}.` });
    } catch (err: any) {
      setReaderNotice({ kind: 'err', text: err?.message || 'Could not save chapter.' });
    } finally {
      setBusyReaderAction(null);
    }
  };

  const handleAdminDraftChapter = async () => {
    if (!requireAdminOrNotify() || !editChTitle.trim() || !editChDirection.trim()) return;
    setBusyReaderAction('draft_chapter');
    setReaderNotice(null);
    try {
      const res = await api.draftBookChapter({
        bookNumber: 1,
        chapterNumber: editChNumber,
        title: editChTitle.trim(),
        partLabel: editChPart,
        povCharacter: editChPov,
        direction: editChDirection.trim(),
        autoPlanArt: true,
      });
      setBookSeries(res.bookSeries);
      setActiveChapterId(res.chapter.id);
      setReaderPage(1);
      setShowChapterEditor(false);
      window.dispatchEvent(new CustomEvent('zaric-book-updated'));
      setReaderNotice({ kind: 'ok', text: `Zaric drafted Chapter ${res.chapter.chapterNumber}: ${res.chapter.title}.` });
    } catch (err: any) {
      setReaderNotice({ kind: 'err', text: err?.message || 'Chapter draft failed.' });
    } finally {
      setBusyReaderAction(null);
    }
  };

  const handleOpenEditActiveChapter = () => {
    if (!activeChapter || !requireAdminOrNotify()) return;
    setEditChNumber(activeChapter.chapterNumber);
    setEditChTitle(activeChapter.title);
    setEditChPart(activeChapter.partLabel || derivePartFromChapterNumber(activeChapter.chapterNumber));
    setEditChPov(activeChapter.povCharacter || 'Zaric');
    setEditChContent(activeChapter.content);
    setEditChDirection('');
    setShowUploadDrawer(false);
    setShowChapterEditor(true);
  };

  const handleDeleteActiveChapter = async (chapter: BookSeriesChapter) => {
    if (!requireAdminOrNotify()) return;
    setBusyReaderAction('delete_chapter');
    setReaderNotice(null);
    try {
      const res = await api.deleteBookChapter(chapter.id);
      setBookSeries(res.bookSeries);
      setConfirmDeleteChapterId(null);
      const remaining = [...(res.bookSeries.chapters || [])].sort(
        (a, b) => a.chapterNumber - b.chapterNumber
      );
      setActiveChapterId(remaining[0]?.id || '');
      setReaderPage(1);
      window.dispatchEvent(new CustomEvent('zaric-book-updated'));
      setReaderNotice({ kind: 'ok', text: `Removed Chapter ${chapter.chapterNumber}: ${chapter.title}.` });
    } catch (err: any) {
      setReaderNotice({ kind: 'err', text: err?.message || 'Could not remove chapter.' });
    } finally {
      setBusyReaderAction(null);
    }
  };

  const handleStageChapterFiles = async (
    fileList: FileList | null,
    overrideMode?: BulkParseMode
  ) => {
    if (!fileList || fileList.length === 0) return;
    const modeToUse = overrideMode || bulkParseMode;
    const skippedNames: string[] = [];
    const acceptedFiles: Array<{ name: string; text: string }> = [];

    const rawFiles = Array.from(fileList).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );

    for (const file of rawFiles) {
      const lower = file.name.toLowerCase();
      if (!/\.(txt|md|markdown|text)$/i.test(lower) && !file.type.startsWith('text/')) {
        skippedNames.push(file.name);
        continue;
      }
      const text = await file.text();
      if (text.trim()) {
        acceptedFiles.push({ name: file.name, text });
      }
    }

    if (acceptedFiles.length > 0) {
      const maxExistingNum = sortedChapters.reduce((m, c) => Math.max(m, c.chapterNumber), 0);
      const alreadyUsed = stagedChapters.map(c => c.chapterNumber);
      const newlyParsed = buildStagedChaptersFromTextFiles(
        acceptedFiles,
        maxExistingNum,
        modeToUse,
        alreadyUsed
      );
      const totalQueueCount = stagedChapters.length + newlyParsed.length;
      setDroppedFileCache(prev => [...prev, ...acceptedFiles]);
      setStagedChapters(prev => [...prev, ...newlyParsed]);
      setShowUploadDrawer(true);
      setShowChapterEditor(false);
      setReaderNotice(
        skippedNames.length > 0
          ? {
              kind: 'err',
              text: `Parsed ${acceptedFiles.length} text file(s) into ${newlyParsed.length} new chapter document(s) (${totalQueueCount} total queued). Skipped non-text file(s): ${skippedNames.join(', ')}.`,
            }
          : {
              kind: 'ok',
              text: `Parsed ${acceptedFiles.length} file(s) into ${newlyParsed.length} separate chapter document(s)${
                stagedChapters.length > 0 ? ` (${totalQueueCount} total queued)` : ''
              }. Review and click Import to add them to Book One.`,
            }
      );
    } else if (skippedNames.length > 0) {
      setReaderNotice({
        kind: 'err',
        text: `Could not read ${skippedNames.join(', ')}. Bulk drop supports .txt and .md text files.`,
      });
    }
  };

  const handleSwitchBulkParseMode = (nextMode: BulkParseMode) => {
    setBulkParseMode(nextMode);
    if (droppedFileCache.length > 0) {
      const maxExistingNum = sortedChapters.reduce((m, c) => Math.max(m, c.chapterNumber), 0);
      const reparsed = buildStagedChaptersFromTextFiles(droppedFileCache, maxExistingNum, nextMode);
      setStagedChapters(reparsed);
      setReaderNotice({
        kind: 'ok',
        text: `Re-parsed ${droppedFileCache.length} dropped file(s) into ${reparsed.length} chapter document(s) using ${
          nextMode === 'one_per_file' ? 'Strict 1-Chapter-per-File' : 'Smart Auto-Parse'
        }.`,
      });
    }
  };

  const handleRenumberStagedSequentially = () => {
    const startNum = sortedChapters.reduce((m, c) => Math.max(m, c.chapterNumber), 0) + 1;
    setStagedChapters(prev =>
      prev.map((ch, idx) => ({
        ...ch,
        chapterNumber: startNum + idx,
        partLabel: ch.partLabel || derivePartFromChapterNumber(startNum + idx),
      }))
    );
  };

  const handleSortStagedByChapterNumber = () => {
    setStagedChapters(prev => [...prev].sort((a, b) => a.chapterNumber - b.chapterNumber));
  };

  const hasEventFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types || []).includes('Files');

  const handleReaderDragEnter = (e: React.DragEvent<HTMLElement>) => {
    if (!hasEventFiles(e)) return;
    e.preventDefault();
    readerDragDepthRef.current += 1;
    setIsReaderSurfaceDragOver(true);
  };

  const handleReaderDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (!hasEventFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!isReaderSurfaceDragOver) {
      setIsReaderSurfaceDragOver(true);
    }
  };

  const handleReaderDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (!hasEventFiles(e)) return;
    e.preventDefault();
    readerDragDepthRef.current = Math.max(0, readerDragDepthRef.current - 1);
    if (readerDragDepthRef.current === 0) {
      setIsReaderSurfaceDragOver(false);
    }
  };

  const handleReaderDrop = (e: React.DragEvent<HTMLElement>) => {
    if (!hasEventFiles(e)) return;
    e.preventDefault();
    readerDragDepthRef.current = 0;
    setIsReaderSurfaceDragOver(false);
    setDragOverUpload(false);
    void handleStageChapterFiles(e.dataTransfer.files);
  };

  const handleCommitUploadedChapters = async () => {
    if (!requireAdminOrNotify() || stagedChapters.length === 0) return;
    setBusyReaderAction('upload_chapters');
    setReaderNotice(null);
    try {
      const importRes = await api.batchImportBookChapters(
        stagedChapters.map(ch => ({
          bookNumber: 1,
          chapterNumber: Math.max(1, Math.round(ch.chapterNumber || 1)),
          title: ch.title.trim() || `Chapter ${ch.chapterNumber}`,
          partLabel: ch.partLabel.trim() || derivePartFromChapterNumber(ch.chapterNumber),
          povCharacter: ch.povCharacter.trim() || 'Zaric',
          content: ch.content,
        })),
        true
      );

      let latestBookSeries = importRes.bookSeries;
      const importedIds = (importRes.importedChapters || []).map(c => c.id);
      if (importedIds.length > 0) {
        setActiveChapterId(importedIds[0]);
        setReaderPage(1);
      }

      let artNote = '';
      if (autoMakePicturesOnUpload && importedIds.length > 0) {
        try {
          const artRes = await api.illustrateBookChapters({
            chapterIds: importedIds,
            everyNPages: uploadEveryNPages,
            aspectRatio: '16:9',
            maxImages: 6,
          });
          latestBookSeries = artRes.bookSeries;
          if (artRes.generatedCount > 0) {
            artNote = ` Zaric planned ${artRes.plannedChaptersCount} chapter(s) and drew ${artRes.generatedCount} illustration(s).`;
          } else if (artRes.quotaExhausted) {
            artNote =
              ' Planned illustration slots on every page! You can upload artwork or retry rendering each slot anytime.';
          } else if (artRes.plannedChaptersCount > 0) {
            artNote = ` Planned illustration slots for ${artRes.plannedChaptersCount} chapter(s).`;
          }
        } catch (artErr: any) {
          artNote = ` (${artErr?.message || 'Artwork planning skipped'})`;
        }
      }

      setBookSeries(latestBookSeries);
      setStagedChapters([]);
      setDroppedFileCache([]);
      setExpandedStagedId(null);
      setShowUploadDrawer(false);
      window.dispatchEvent(new CustomEvent('zaric-book-updated'));
      setReaderNotice({
        kind: 'ok',
        text: `Added ${importRes.importedCount} chapter(s) to Book One Reader.${artNote}`,
      });
    } catch (err: any) {
      setReaderNotice({ kind: 'err', text: err?.message || 'Chapter upload failed.' });
    } finally {
      setBusyReaderAction(null);
    }
  };

  const handleMakePicturesForChapters = async (chapterIds?: string[]) => {
    if (!requireAdminOrNotify()) return;
    setBusyReaderAction('illustrate_chapters');
    setReaderNotice(null);
    try {
      const res = await api.illustrateBookChapters({
        chapterIds,
        bookNumber: 1,
        everyNPages: uploadEveryNPages,
        aspectRatio: '16:9',
        maxImages: chapterIds?.length === 1 ? 6 : 8,
      });
      setBookSeries(res.bookSeries);
      window.dispatchEvent(new CustomEvent('zaric-book-updated'));
      if (res.generatedCount > 0) {
        setReaderNotice({
          kind: 'ok',
          text: `Zaric rendered ${res.generatedCount} illustration(s)${
            res.remainingMissingCount > 0
              ? ` (${res.remainingMissingCount} more slot(s) remain — click Make Pictures again to continue)`
              : ''
          }.`,
        });
      } else if (res.quotaExhausted) {
        setReaderNotice({
          kind: 'err',
          text:
            `Planned art scenes (${res.plannedChaptersCount} chapter(s)), but Free Tier quota cooldown is active right now. Wait a moment and click Make Pictures again or upload artwork on any page slot.`,
        });
      } else {
        setReaderNotice({
          kind: 'ok',
          text: `All scenes already illustrated or planned (${res.plannedChaptersCount} new chapter plan(s)).`,
        });
      }
    } catch (err: any) {
      setReaderNotice({ kind: 'err', text: err?.message || 'Could not generate chapter pictures.' });
    } finally {
      setBusyReaderAction(null);
    }
  };

  const handleUploadSlotArtFile = async (chapterId: string, slotId: string, file: File) => {
    if (!requireAdminOrNotify()) return;
    setBusyReaderAction(slotId);
    setReaderNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadBookIllustration(chapterId, { slotId, dataUrl });
      setBookSeries(res.bookSeries);
      window.dispatchEvent(new CustomEvent('zaric-book-updated'));
      setReaderNotice({ kind: 'ok', text: `Attached artwork to "${res.slot.title}".` });
    } catch (err: any) {
      setReaderNotice({ kind: 'err', text: err?.message || 'Could not upload illustration image.' });
    } finally {
      setBusyReaderAction(null);
    }
  };

  const handlePublishExport = async (format: 'epub' | 'pdf') => {
    if (publishingFormat) return;
    setPublishingFormat(format);
    setPublishNotice(null);
    try {
      const payload = {
        bookNumber: 1,
        title: pubTitle.trim() || SAGA_BOOK_META.title,
        subtitle: pubSubtitle.trim(),
        authorName: pubAuthor.trim() || 'Zaric Author',
        publisherName: pubPublisher.trim() || 'Independent Press',
        isbn: pubIsbn.trim() || undefined,
        copyrightYear: pubCopyrightYear.trim() || String(new Date().getFullYear()),
        trimSize: pubTrimSize,
        dedication: pubDedication.trim() || undefined,
        description: pubDescription.trim() || undefined,
        coverImageUrl: pubCoverImageUrl || undefined,
      };
      if (format === 'epub') {
        const out = await api.publishBookEpub(payload);
        setPublishNotice({
          kind: 'ok',
          text: `Downloaded ${out.filename} (${out.chaptersCount} chapters, ${out.imagesCount} embedded images) — ready for Amazon KDP, Apple Books, Kobo & Draft2Digital.`,
        });
      } else {
        const out = await api.publishBookPdf(payload);
        setPublishNotice({
          kind: 'ok',
          text: `Downloaded ${out.filename} (${out.pagesCount} pages, ${out.chaptersCount} chapters, ${out.imagesCount} images) — formatted for print & online bookstores.`,
        });
      }
      void loadBookSeries();
    } catch (err: any) {
      setPublishNotice({ kind: 'err', text: err?.message || `Failed to export ${format.toUpperCase()}.` });
    } finally {
      setPublishingFormat(null);
    }
  };

  const handleAdminPlanIllustrations = async (chapterId: string) => {
    if (!requireAdminOrNotify()) return;
    setBusyReaderAction('plan_art');
    setReaderNotice(null);
    try {
      const res = await api.planBookIllustrations(chapterId, { everyNPages: 2, aspectRatio: '16:9' });
      setBookSeries(res.bookSeries);
      setReaderNotice({ kind: 'ok', text: `Planned ${res.plannedCount} illustration slot(s) for this chapter.` });
    } catch (err: any) {
      setReaderNotice({ kind: 'err', text: err?.message || 'Could not plan illustrations.' });
    } finally {
      setBusyReaderAction(null);
    }
  };

  const handleAdminGenerateSlotArt = async (chapterId: string, slotId: string) => {
    if (!requireAdminOrNotify()) return;
    setBusyReaderAction(slotId);
    setReaderNotice(null);
    try {
      const res = await api.generateBookIllustration(chapterId, { slotId });
      setBookSeries(res.bookSeries);
      setReaderNotice({ kind: 'ok', text: `Generated illustration: ${res.slot.title}` });
    } catch (err: any) {
      setReaderNotice({ kind: 'err', text: err?.message || 'Illustration generation failed.' });
    } finally {
      setBusyReaderAction(null);
    }
  };

  const handleAdminExtractUniverse = async () => {
    if (!requireAdminOrNotify() || !activeChapter) return;
    setBusyReaderAction('extract_universe');
    setReaderNotice(null);
    try {
      const res = await api.extractBookUniverse({ chapterId: activeChapter.id });
      setBookSeries(res.bookSeries);
      setReaderNotice({
        kind: 'ok',
        text: `Extracted ${res.addedCount} universe codex entries from Chapter ${activeChapter.chapterNumber}.`,
      });
    } catch (err: any) {
      setReaderNotice({ kind: 'err', text: err?.message || 'Codex extraction failed.' });
    } finally {
      setBusyReaderAction(null);
    }
  };

  const getCharPortraitUrl = (id: string, fallback?: string): string => {
    return anchorImageById.get(id.toLowerCase()) || fallback || `/api/book-series/art/anchor_${id}.jpg`;
  };

  const openInVisualizer = (charId: string) => {
    console.log('[SagaStudioView] openInVisualizer:', { charId });
    setSelectedCharacter(null);
    setSelectedCodexEntry(null);
    setVisualizerTargetCharId(charId.toLowerCase());
    setSubTab('visualizer');
  };

  const openCharacterById = (charId: string) => {
    const lower = charId.toLowerCase();
    const core = CORE_CHARACTERS.find(c => c.id.toLowerCase() === lower);
    if (core) {
      setSelectedCharacter(core);
      return;
    }
    const seven = THE_SEVEN.find(s => s.id.toLowerCase() === lower);
    if (seven) {
      setSelectedCharacter({
        id: seven.id,
        name: seven.name,
        role: `Rank 0${seven.rank} · The Seven`,
        faction: 'The Seven',
        species: seven.speciesNote || 'Elemental Champion',
        element: seven.element,
        sinArc: seven.sinReclaimed,
        familiar: { name: seven.familiarName, description: seven.familiarDesc },
        image: seven.image,
        accentHex: seven.accentHex,
        summary: `${seven.name} wields ${seven.element} inside The Seven (${seven.sinReclaimed}).`,
        personality: `Mentored by Marina; bonded alongside ${seven.familiarName}.`,
        abilities: [seven.element, `Familiar: ${seven.familiarName}`],
        storyArc: `Reclaims ${seven.sinReclaimed} while standing alongside the Seven.`,
      });
      return;
    }
    const eight = MALAKAIS_EIGHT.find(m => m.id.toLowerCase() === lower);
    if (eight) {
      setSelectedCharacter({
        id: eight.id,
        name: eight.name,
        role: `Rank 0${eight.rank} · Malakai's Eight`,
        faction: "Malakai's Eight",
        species: 'Time Realm / Corrupted Specialist',
        element: eight.power,
        sinArc: eight.sinCorrupted,
        familiar: { name: eight.familiarName, description: eight.familiarDesc },
        image: eight.image,
        accentHex: eight.accentHex,
        summary: `${eight.name} wields ${eight.power} and directly counters ${eight.counters}.`,
        personality: `Bound to ${eight.sinCorrupted}; commands ${eight.familiarName}.`,
        abilities: [eight.power, `Familiar: ${eight.familiarName}`],
        storyArc: `Serves Malakai's Eight (${eight.sinCorrupted}) against The Seven.`,
      });
      return;
    }
    const anchor = (bookSeries?.characterAnchors || []).find(a => a.id.toLowerCase() === lower);
    if (anchor) {
      setSelectedCharacter({
        id: anchor.id,
        name: anchor.characterName,
        role: 'Family & Roots',
        faction: 'Divine & Parental',
        species: 'Human · Mercy Row',
        element: anchor.paletteTheme || 'Grounded',
        sinArc: (anchor.moodKeywords || []).join(' · ') || 'Family & Roots',
        image: anchor.canonicalImageUrl || `/api/book-series/art/anchor_${anchor.id}.jpg`,
        accentHex: anchor.paletteColors?.[0] || '#f59e0b',
        summary: anchor.faceAndBodyLock,
        appearance: anchor.faceAndBodyLock,
        personality: anchor.defaultWardrobe || 'Grounded Book One character.',
        abilities: anchor.moodKeywords || [],
        storyArc: 'Anchors the human heart and family stakes of Book One.',
      });
    }
  };

  const extendedCastAnchors = useMemo(() => {
    const coreIds = new Set(CORE_CHARACTERS.map(c => c.id.toLowerCase()));
    return (bookSeries?.characterAnchors || []).filter(a => !coreIds.has(a.id.toLowerCase()));
  }, [bookSeries?.characterAnchors]);

  const currentPageText = chapterPages[readerPage - 1] || '';
  const currentPageSlots = (activeChapter?.illustrations || []).filter(
    sl => sl.afterPage === readerPage
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#08080c] overflow-x-hidden">
      {/* Sideways-Scrollable Top Sub-Navigation Bar (or minimal Focus Mode exit strip) */}
      {focusModeActive ? (
        <div className="border-b border-amber-500/25 bg-[#09090f] px-4 py-2 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-amber-300 font-medium">
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Focus Mode Active · Distraction-Free Writing</span>
            <span className="hidden sm:inline text-zinc-500 font-normal">
              (Press Esc to exit)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="px-3 py-1.5 rounded-lg bg-[#161624] hover:bg-[#222236] border border-amber-500/40 text-xs font-medium text-amber-300 inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Exit Focus Mode</span>
          </button>
        </div>
      ) : (
        <div className="border-b border-[#1f1f2e] bg-[#0a0a10] px-4 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl bg-[#07070b] border border-[#222232] p-1 max-w-full">
            <button
              onClick={() => setSubTab('codex')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeSubTab === 'codex'
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Codex &amp; Characters</span>
            </button>

            <button
              onClick={() => setSubTab('factions')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeSubTab === 'factions'
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>The Seven &amp; Eight</span>
            </button>

            <button
              onClick={() => setSubTab('visualizer')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeSubTab === 'visualizer'
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Character Visualizer</span>
            </button>

            <button
              onClick={() => setSubTab('reader')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeSubTab === 'reader'
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Book One Reader ({sortedChapters.length || 22})</span>
            </button>

            <button
              onClick={() => setSubTab('drafter')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeSubTab === 'drafter'
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Feather className="w-3.5 h-3.5" />
              <span>Book One &amp; Drafter</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeSubTab !== 'drafter' && activeSubTab !== 'reader') {
                  setSubTab('drafter');
                }
                setFocusMode(true);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#151524] hover:bg-[#1e1e33] border border-amber-500/35 text-xs font-medium text-amber-300 inline-flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer"
              title="Hide sidebar and navigation for distraction-free writing"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Focus Mode</span>
            </button>

            <span className="hidden lg:inline text-xs text-zinc-500 whitespace-nowrap shrink-0">
              Series Bible · {SAGA_BOOK_META.title} · {SAGA_BOOK_META.bookNumber}
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain">
        <div
          className={`mx-auto p-4 sm:p-6 space-y-8 min-w-0 ${
            focusModeActive ? 'max-w-4xl' : 'max-w-6xl'
          }`}
        >
          {/* TAB 1: CODEX & CHARACTERS */}
          {activeSubTab === 'codex' && (
            <>
              {/* Hero Showcase */}
              <section className="rounded-2xl overflow-hidden border border-[#252538] bg-[#0e0e18] grid grid-cols-1 lg:grid-cols-12">
                <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                      Series Bible · Book One
                    </div>
                    <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-100 [text-wrap:balance]">
                      {SAGA_BOOK_META.title}
                    </h1>
                    <p className="text-sm text-zinc-300 leading-relaxed max-w-2xl">
                      {SAGA_BOOK_META.premise}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() => setSubTab('reader')}
                      className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Read Book One</span>
                    </button>

                    <button
                      onClick={() => setSubTab('visualizer')}
                      className="px-4 py-2.5 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-amber-400" />
                      <span>Character Visualizer</span>
                    </button>

                    {onDiscussInChat && (
                      <button
                        onClick={() =>
                          onDiscussInChat(
                            'Help me outline the opening chapter of Part I of Where Lightning Learns to Stay in Zaric’s voice.'
                          )
                        }
                        className="px-4 py-2.5 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                        <span>Co-Write in Chat</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full bg-[#12101d] border-t lg:border-t-0 lg:border-l border-[#252538]">
                  <CharacterPortrait
                    name="Zaric"
                    src={getCharPortraitUrl('zaric', SAGA_BOOK_META.heroImage)}
                    accentHex="#a855f7"
                    size="full"
                    roundedClass="rounded-none"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0e0e18] via-transparent to-transparent lg:bg-gradient-to-r lg:from-[#0e0e18]/60 lg:via-transparent lg:to-transparent pointer-events-none" />
                </div>
              </section>

              {/* Prophecy Twist & Moral Code */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    <Sparkles className="w-4 h-4" />
                    <span>The Prophecy Twist</span>
                  </div>
                  <p className="text-sm text-zinc-300 leading-relaxed">
                    {SAGA_BOOK_META.prophecyTwist}
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#1e1e2d]">
                    <button
                      type="button"
                      onClick={() => openInVisualizer('solene')}
                      title="Open Solene in Character Visualizer"
                      className="text-left rounded-xl bg-[#141421] hover:bg-[#1a1a2c] border border-[#252538] hover:border-amber-400/50 p-3.5 space-y-1 transition cursor-pointer"
                    >
                      <div className="pointer-events-none text-[11px] font-mono text-zinc-400 uppercase">
                        Public Scripture
                      </div>
                      <div className="pointer-events-none text-sm font-semibold text-zinc-100 inline-flex items-center gap-1">
                        <span>Solene · Light</span>
                        <Palette className="w-3 h-3 text-amber-400/80" />
                      </div>
                      <div className="pointer-events-none text-xs text-zinc-400">
                        Lineage-blessed; honored by statues.
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => openInVisualizer('zaric')}
                      title="Open Zaric in Character Visualizer"
                      className="text-left rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 hover:border-amber-400 p-3.5 space-y-1 transition cursor-pointer"
                    >
                      <div className="pointer-events-none text-[11px] font-mono text-amber-300 uppercase">
                        Unscripted Truth
                      </div>
                      <div className="pointer-events-none text-sm font-semibold text-zinc-100 inline-flex items-center gap-1">
                        <span>Zaric · Lightning</span>
                        <Palette className="w-3 h-3 text-amber-400/80" />
                      </div>
                      <div className="pointer-events-none text-xs text-zinc-300">
                        Blood-marked personally by Ra-Sekhem.
                      </div>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                      <Shield className="w-4 h-4" />
                      <span>Zaric’s Five Points</span>
                    </div>
                    <span className="text-xs text-zinc-500">Tap any point to inspect</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {ZARIC_FIVE_POINTS.map(point => (
                      <button
                        type="button"
                        key={point.number}
                        onClick={() =>
                          setSelectedCodexEntry({
                            category: "Zaric's Five Points",
                            title: `0${point.number} · ${point.name}`,
                            subtitle: 'Moral Code Forged at Home',
                            body: point.detail,
                            characterId: 'zaric',
                          })
                        }
                        className={`text-left rounded-xl border p-3.5 space-y-1.5 transition cursor-pointer ${
                          selectedCodexEntry?.title === `0${point.number} · ${point.name}`
                            ? 'bg-amber-500/15 border-amber-500/60'
                            : 'bg-[#13131f] border-[#232336] hover:border-amber-500/45 hover:bg-[#171728]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-zinc-100">{point.name}</span>
                          <span className="text-xs font-mono tabular-nums text-amber-400">
                            0{point.number}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{point.detail}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Ferrothyn & Power Progression */}
              <section className="rounded-2xl border border-[#242436] bg-[#0e0e17] overflow-hidden grid grid-cols-1 lg:grid-cols-12">
                <button
                  type="button"
                  onClick={() => openCharacterById('ferrothyn')}
                  className="lg:col-span-5 relative min-h-[240px] bg-[#12101d] border-b lg:border-b-0 lg:border-r border-[#242436] text-left cursor-pointer group overflow-hidden"
                  title="Inspect Ferrothyn profile"
                >
                  <CharacterPortrait
                    name="Ferrothyn"
                    src={getCharPortraitUrl('ferrothyn', SAGA_BOOK_META.ferrothynImage)}
                    accentHex="#94a3b8"
                    size="full"
                    roundedClass="rounded-none"
                    className="pointer-events-none group-hover:scale-[1.03] transition duration-300"
                  />
                </button>
                <div className="lg:col-span-7 p-6 space-y-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openInVisualizer('ferrothyn')}
                        title="Open Ferrothyn in Character Visualizer"
                        className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider hover:text-amber-300 cursor-pointer"
                      >
                        <Flame className="w-4 h-4 pointer-events-none" />
                        <span className="pointer-events-none">Ferrothyn · Standing Iron Dragon</span>
                        <Palette className="w-3.5 h-3.5 text-amber-400/80 pointer-events-none" />
                      </button>
                      <span className="text-xs text-zinc-500">Shrinks inside · Speaks over time</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {FERROTHYN_ABILITIES.map(ab => (
                        <button
                          type="button"
                          key={ab.name}
                          onClick={() =>
                            setSelectedCodexEntry({
                              category: 'Ferrothyn Ability',
                              title: ab.name,
                              subtitle: 'Standing Iron-Scaled Dragon Bond',
                              body: ab.detail,
                              characterId: 'ferrothyn',
                            })
                          }
                          className={`text-left rounded-xl border p-3.5 space-y-1 transition cursor-pointer ${
                            selectedCodexEntry?.title === ab.name
                              ? 'bg-amber-500/15 border-amber-500/60'
                              : 'bg-[#13131f] border-[#232336] hover:border-amber-500/45 hover:bg-[#171728]'
                          }`}
                        >
                          <div className="text-xs font-semibold text-zinc-100">{ab.name}</div>
                          <p className="text-xs text-zinc-400 leading-relaxed">{ab.detail}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#1e1e2e] space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200 uppercase tracking-wider">
                      <Zap className="w-4 h-4 text-amber-400" />
                      <span>Zaric’s Lightning Arc</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {ZARIC_POWER_PROGRESSION.map(step => (
                        <button
                          type="button"
                          key={step.stage}
                          onClick={() =>
                            setSelectedCodexEntry({
                              category: "Zaric's Lightning Arc",
                              title: `${step.stage} · ${step.title}`,
                              subtitle: 'Unscripted Storm Progression',
                              body: step.detail,
                              characterId: 'zaric',
                            })
                          }
                          className={`text-left rounded-xl border p-3 space-y-1 transition cursor-pointer ${
                            selectedCodexEntry?.title === `${step.stage} · ${step.title}`
                              ? 'bg-amber-500/15 border-amber-500/60'
                              : 'bg-[#12121d] border-[#222234] hover:border-amber-500/45 hover:bg-[#171728]'
                          }`}
                        >
                          <div className="text-[11px] font-mono text-amber-400">{step.stage}</div>
                          <div className="text-xs font-semibold text-zinc-100">{step.title}</div>
                          <p className="text-xs text-zinc-400 leading-relaxed">{step.detail}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>

              {/* Core Character Profiles */}
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-zinc-100">Core Character Profiles</h2>
                    <p className="text-xs text-zinc-400">
                      Select any character to inspect full traits, abilities, and jump into the Character Visualizer.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {CORE_CHARACTERS.map(char => (
                    <button
                      type="button"
                      key={char.id}
                      onClick={() => openInVisualizer(char.id)}
                      title={`Select ${char.name} in Character Visualizer`}
                      className="text-left rounded-2xl border border-[#242436] hover:border-amber-500/45 bg-[#0e0e17] hover:bg-[#131320] overflow-hidden flex flex-col transition cursor-pointer group"
                    >
                      <div className="pointer-events-none h-48 w-full bg-[#141222] overflow-hidden border-b border-[#222234]">
                        <CharacterPortrait
                          name={char.name}
                          src={getCharPortraitUrl(char.id, char.image)}
                          accentHex={char.accentHex}
                          size="full"
                          roundedClass="rounded-none"
                          className="border-0 pointer-events-none group-hover:scale-[1.03] transition duration-300"
                        />
                      </div>
                      <div className="pointer-events-none p-5 flex-1 w-full flex flex-col justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-base font-semibold text-zinc-100 group-hover:text-amber-300 inline-flex items-center gap-1.5 transition">
                              <span>{char.name}</span>
                              <Palette className="w-3.5 h-3.5 text-amber-400/80" />
                            </span>
                            <span className="text-[11px] font-mono text-amber-400">
                              {char.element.split(' ')[0]}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-400">
                            {char.role} · {char.species}
                          </div>
                          <p className="text-xs text-zinc-300 leading-relaxed">{char.summary}</p>
                        </div>
                        <div className="pt-3 border-t border-[#1e1e2e] flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                          <span className="truncate">{char.sinArc}</span>
                          {char.familiar ? (
                            <span className="shrink-0 text-amber-300">
                              Familiar: {char.familiar.name}
                            </span>
                          ) : (
                            <span className="shrink-0 text-amber-300 font-medium">
                              Visualizer →
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                {extendedCastAnchors.length > 0 && (
                  <div className="pt-3 space-y-3">
                    <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 font-mono">
                      Extended Story Cast &amp; Faction Roster (Select to Open in Visualizer)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                      {extendedCastAnchors.map(anchor => (
                        <button
                          type="button"
                          key={anchor.id}
                          onClick={() => openInVisualizer(anchor.id)}
                          title={`Select ${anchor.characterName} in Character Visualizer`}
                          className="text-left rounded-xl border border-[#242436] hover:border-amber-500/50 bg-[#0e0e17] hover:bg-[#141424] overflow-hidden flex flex-col transition cursor-pointer group"
                        >
                          <div className="pointer-events-none h-28 w-full bg-[#141222] overflow-hidden border-b border-[#222234]">
                            <CharacterPortrait
                              name={anchor.characterName}
                              src={getCharPortraitUrl(anchor.id, anchor.canonicalImageUrl)}
                              accentHex={anchor.paletteColors?.[0] || '#f59e0b'}
                              size="full"
                              roundedClass="rounded-none"
                              className="border-0 pointer-events-none group-hover:scale-[1.04] transition duration-300"
                            />
                          </div>
                          <div className="pointer-events-none p-2.5 w-full space-y-0.5">
                            <div className="w-full text-left text-xs font-semibold text-zinc-100 group-hover:text-amber-300 truncate inline-flex items-center justify-between gap-1">
                              <span className="truncate">{anchor.characterName}</span>
                              <Palette className="w-3 h-3 text-amber-400/80 shrink-0" />
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {anchor.paletteTheme || 'Story Cast'}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Realms & Species */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    <Compass className="w-4 h-4" />
                    <span>The Three Realms</span>
                  </div>
                  <div className="space-y-3">
                    {SAGA_REALMS.map(realm => (
                      <button
                        type="button"
                        key={realm.name}
                        onClick={() =>
                          setSelectedCodexEntry({
                            category: 'Realm Lore',
                            title: realm.name,
                            subtitle: realm.ruler,
                            body: realm.description,
                          })
                        }
                        className={`w-full text-left rounded-xl border p-4 space-y-1.5 transition cursor-pointer ${
                          selectedCodexEntry?.title === realm.name
                            ? 'bg-amber-500/15 border-amber-500/60'
                            : 'bg-[#13131f] border-[#232336] hover:border-amber-500/45 hover:bg-[#171728]'
                        }`}
                      >
                        <div className="text-sm font-semibold text-zinc-100">{realm.name}</div>
                        <div className="text-[11px] font-mono text-amber-400">{realm.ruler}</div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{realm.description}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    <Users className="w-4 h-4" />
                    <span>Species &amp; Demon Realm Ranks</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {SAGA_SPECIES.map(sp => (
                      <button
                        type="button"
                        key={sp.name}
                        onClick={() =>
                          setSelectedCodexEntry({
                            category: 'Species & Hierarchy',
                            title: sp.name,
                            body: sp.detail,
                          })
                        }
                        className={`text-left rounded-xl border p-3.5 space-y-1 transition cursor-pointer ${
                          selectedCodexEntry?.title === sp.name
                            ? 'bg-amber-500/15 border-amber-500/60'
                            : 'bg-[#13131f] border-[#232336] hover:border-amber-500/45 hover:bg-[#171728]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-zinc-100">{sp.name}</div>
                        <p className="text-xs text-zinc-400 leading-relaxed">{sp.detail}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            </>
          )}

          {/* TAB 2: THE SEVEN VS MALAKAI'S EIGHT (Portraits on EVERY character row) */}
          {activeSubTab === 'factions' && (
            <section className="space-y-6">
              <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 space-y-2">
                <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                  Faction &amp; Familiar Architecture
                </div>
                <h2 className="text-xl sm:text-2xl font-semibold text-zinc-100">
                  The Seven vs. Malakai’s Eight
                </h2>
                <p className="text-sm text-zinc-400 max-w-3xl leading-relaxed">
                  Each villain inside Malakai’s Eight is structured to mirror and counter a member of
                  the Seven, turning every sin and element into a personal test—with Kael Nyros
                  crossing between both rosters.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* The Seven */}
                <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#1f1f2f] pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-zinc-100">The Seven</h3>
                      <p className="text-xs text-zinc-400">
                        Mentored by Marina · Elements &amp; Reclaimed Virtues
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-amber-400">07</span>
                  </div>

                  <div className="space-y-3">
                    {THE_SEVEN.map(member => (
                      <button
                        type="button"
                        key={member.rank}
                        onClick={() => openInVisualizer(member.id)}
                        title={`Select ${member.name} in Character Visualizer`}
                        className="w-full text-left rounded-xl bg-[#13131f] hover:bg-[#171728] border border-[#232336] hover:border-amber-500/45 p-4 flex items-start gap-3.5 transition cursor-pointer group"
                      >
                        <CharacterPortrait
                          name={member.name}
                          src={getCharPortraitUrl(member.id, member.image)}
                          accentHex={member.accentHex}
                          size="lg"
                          roundedClass="rounded-xl"
                          className="pointer-events-none"
                        />
                        <div className="pointer-events-none flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-mono tabular-nums text-amber-400">
                                0{member.rank}
                              </span>
                              <span className="text-sm font-semibold text-zinc-100 group-hover:text-amber-300 truncate inline-flex items-center gap-1 transition">
                                <span className="truncate">{member.name}</span>
                                <Palette className="w-3 h-3 text-amber-400/80 shrink-0" />
                              </span>
                              {member.speciesNote && (
                                <span className="text-[11px] text-zinc-400 truncate">
                                  · {member.speciesNote}
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-medium text-amber-300 shrink-0">
                              {member.element}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-300">
                            Sin → Virtue: <span className="text-zinc-100">{member.sinReclaimed}</span>
                          </div>
                          <div className="text-xs text-zinc-400 pt-1 border-t border-[#1f1f30] truncate">
                            <strong className="text-zinc-200">{member.familiarName}</strong> —{' '}
                            {member.familiarDesc}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Malakai's Eight */}
                <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#1f1f2f] pb-3">
                    <div>
                      <h3 className="text-base font-semibold text-zinc-100">Malakai’s Eight</h3>
                      <p className="text-xs text-zinc-400">
                        Time Realm &amp; Corrupted Ranks · Direct Counters
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-red-400">08</span>
                  </div>

                  <div className="space-y-3">
                    {MALAKAIS_EIGHT.map(villain => (
                      <button
                        type="button"
                        key={villain.rank}
                        onClick={() => openInVisualizer(villain.id)}
                        title={`Select ${villain.name} in Character Visualizer`}
                        className="w-full text-left rounded-xl bg-[#13131f] hover:bg-[#1a1522] border border-[#232336] hover:border-red-500/45 p-4 flex items-start gap-3.5 transition cursor-pointer group"
                      >
                        <CharacterPortrait
                          name={villain.name}
                          src={getCharPortraitUrl(villain.id, villain.image)}
                          accentHex={villain.accentHex}
                          size="lg"
                          roundedClass="rounded-xl"
                          className="pointer-events-none"
                        />
                        <div className="pointer-events-none flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-mono tabular-nums text-red-400">
                                0{villain.rank}
                              </span>
                              <span className="text-sm font-semibold text-zinc-100 group-hover:text-amber-300 truncate inline-flex items-center gap-1 transition">
                                <span className="truncate">{villain.name}</span>
                                <Palette className="w-3 h-3 text-amber-400/80 shrink-0" />
                              </span>
                            </div>
                            <span className="text-xs font-medium text-red-300 shrink-0">
                              {villain.power}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-300">
                            {villain.sinCorrupted} ·{' '}
                            <span className="text-zinc-400">Counters {villain.counters}</span>
                          </div>
                          <div className="text-xs text-zinc-400 pt-1 border-t border-[#1f1f30] truncate">
                            <strong className="text-zinc-200">{villain.familiarName}</strong> —{' '}
                            {villain.familiarDesc}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* TAB 3: CHARACTER VISUALIZER */}
          {activeSubTab === 'visualizer' && (
            <CharacterVisualizer
              anchors={bookSeries?.characterAnchors || []}
              isAdmin={isAdmin}
              onBookSeriesChange={setBookSeries}
              selectedCharacterId={visualizerTargetCharId}
              onSelectCharacterId={setVisualizerTargetCharId}
            />
          )}

          {/* TAB 4: BOOK ONE READER (Chapters + Bulk File Drop + Illustrations + Admin Authoring) */}
          {activeSubTab === 'reader' && (
            <section
              onDragEnter={handleReaderDragEnter}
              onDragOver={handleReaderDragOver}
              onDragLeave={handleReaderDragLeave}
              onDrop={handleReaderDrop}
              className="relative space-y-5"
            >
              {isReaderSurfaceDragOver && (
                <div className="fixed inset-0 z-40 pointer-events-none bg-black/70 backdrop-blur-xs flex items-center justify-center p-6">
                  <div className="max-w-lg w-full rounded-2xl border-2 border-dashed border-amber-400 bg-[#11111d] p-8 text-center shadow-2xl">
                    <Upload className="w-10 h-10 text-amber-400 mx-auto mb-3 animate-bounce" />
                    <div className="text-base font-semibold text-zinc-100">
                      Drop Multiple Text Files to Bulk-Parse Chapters
                    </div>
                    <p className="text-xs text-zinc-400 mt-1.5">
                      Each dropped .txt / .md file will be sorted naturally and parsed into its own chapter document for review.
                    </p>
                  </div>
                </div>
              )}

              <input
                ref={chapterFileInputRef}
                type="file"
                multiple
                accept=".txt,.md,.markdown,.text,text/plain,text/markdown"
                className="hidden"
                onChange={e => {
                  void handleStageChapterFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                    {bookSeries?.currentBookTitle || 'Book One: Where Lightning Learns to Stay'}
                  </div>
                  <h2 className="text-lg font-semibold text-zinc-100 mt-0.5">
                    Illustrated Manuscript Reader ({sortedChapters.length} Chapters)
                  </h2>
                  {sortedChapters.length > 0 && (
                    <div className="mt-2.5 max-w-md space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                        <span>
                          Reading Progress: {completedChaptersCount} / {sortedChapters.length} Chapters Completed
                        </span>
                        <span className="text-amber-300">{overallBookPercent}%</span>
                      </div>
                      <svg
                        viewBox="0 0 100 4"
                        preserveAspectRatio="none"
                        className="w-full h-1.5 rounded-sm overflow-hidden block"
                        aria-label={`Overall book reading progress ${overallBookPercent}%`}
                      >
                        <rect width="100" height="4" rx="2" className="fill-[#1c1c2c]" />
                        <rect
                          width={overallBookPercent}
                          height="4"
                          rx="2"
                          className={overallBookPercent >= 100 ? 'fill-emerald-400' : 'fill-amber-400'}
                        />
                      </svg>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowUploadDrawer(v => !v);
                      setShowChapterEditor(false);
                    }}
                    className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    title="Bulk-drop multiple .txt or .md files to auto-parse into chapters"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {showUploadDrawer
                        ? 'Close Bulk Drop'
                        : stagedChapters.length > 0
                        ? `Bulk Drop (${stagedChapters.length} Staged)`
                        : 'Bulk Drop Files'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!requireAdminOrNotify()) return;
                      setEditChNumber((sortedChapters[sortedChapters.length - 1]?.chapterNumber || 22) + 1);
                      setEditChTitle('');
                      setEditChContent('');
                      setShowChapterEditor(v => !v);
                      setShowUploadDrawer(false);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-amber-400" />
                    <span>{showChapterEditor ? 'Close Author Box' : 'Write / Draft'}</span>
                  </button>

                  {activeChapter && (
                    <button
                      type="button"
                      onClick={() => void handleMakePicturesForChapters([activeChapter.id])}
                      disabled={busyReaderAction === 'illustrate_chapters'}
                      className="px-3 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-xs text-amber-300 font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      title="Have Zaric plan and generate illustrations for this chapter"
                    >
                      {busyReaderAction === 'illustrate_chapters' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {busyReaderAction === 'illustrate_chapters' ? 'Making Pictures...' : 'Make Pictures'}
                      </span>
                    </button>
                  )}

                  {activeChapter && (
                    <button
                      type="button"
                      onClick={() => void handleAdminExtractUniverse()}
                      disabled={busyReaderAction === 'extract_universe'}
                      className="px-3 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      <span>Extract Lore</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setPublishNotice(null);
                      setShowPublishModal(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Publish eBook / PDF</span>
                  </button>
                </div>
              </div>

              {!showUploadDrawer && (
                <div
                  onClick={() => chapterFileInputRef.current?.click()}
                  className="rounded-xl border border-dashed border-[#2b2b42] hover:border-amber-500/60 bg-[#0d0d16] hover:bg-[#121220] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition"
                >
                  <div className="flex items-center gap-2.5 text-xs text-zinc-300">
                    <FileText className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>
                      <span className="font-semibold text-amber-300">Bulk Drop Ready:</span> Drag &amp; drop multiple <code className="text-[11px] font-mono text-zinc-200">.txt</code> / <code className="text-[11px] font-mono text-zinc-200">.md</code> files anywhere in the Reader to auto-parse into separate chapter documents.
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-amber-400 shrink-0">
                    Browse Multiple Files &rarr;
                  </span>
                </div>
              )}

              {readerNotice && (
                <div
                  key={readerNotice.text}
                  className={`toast-slide-in rounded-xl border px-3.5 py-2.5 text-xs ${
                    readerNotice.kind === 'ok'
                      ? 'bg-emerald-950/35 border-emerald-700/40 text-emerald-300'
                      : 'bg-red-950/35 border-red-700/40 text-red-300'
                  }`}
                >
                  {readerNotice.text}
                </div>
              )}

              {showUploadDrawer && (() => {
                const duplicateCounts = new Map<number, number>();
                for (const s of stagedChapters) {
                  duplicateCounts.set(s.chapterNumber, (duplicateCounts.get(s.chapterNumber) || 0) + 1);
                }
                const hasDuplicates = Array.from(duplicateCounts.values()).some(c => c > 1);
                const totalStagedWords = stagedChapters.reduce((sum, s) => sum + s.wordCount, 0);

                return (
                  <div className="rounded-2xl border border-amber-500/40 bg-[#0e0e17] p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-amber-300 uppercase tracking-wider">
                          Bulk Drop &amp; Auto-Parse Chapter Documents
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Drop multiple .txt / .md files at once. Files are naturally sorted and parsed into separate chapter documents with auto-detected Chapter #, Title, Part, and POV.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowUploadDrawer(false)}
                        className="p-1.5 rounded-lg bg-[#161624] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                        aria-label="Close bulk uploader"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                        Bulk Parse Mode:
                      </span>
                      <div className="inline-flex rounded-xl border border-[#28283e] bg-[#131320] p-1 gap-1">
                        <button
                          type="button"
                          onClick={() => handleSwitchBulkParseMode('auto')}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                            bulkParseMode === 'auto'
                              ? 'bg-amber-500 text-black font-semibold'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Smart Auto-Parse (1/File or Split Omnibus)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSwitchBulkParseMode('one_per_file')}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                            bulkParseMode === 'one_per_file'
                              ? 'bg-amber-500 text-black font-semibold'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          Strict: 1 Chapter Document per File
                        </button>
                      </div>
                    </div>

                    <div
                      onDragOver={e => {
                        e.preventDefault();
                        setDragOverUpload(true);
                      }}
                      onDragLeave={() => setDragOverUpload(false)}
                      onDrop={e => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDragOverUpload(false);
                        setIsReaderSurfaceDragOver(false);
                        readerDragDepthRef.current = 0;
                        void handleStageChapterFiles(e.dataTransfer.files);
                      }}
                      onClick={() => chapterFileInputRef.current?.click()}
                      className={`rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition ${
                        dragOverUpload
                          ? 'border-amber-400 bg-amber-500/10'
                          : 'border-[#2c2c42] bg-[#12121e] hover:border-amber-500/50'
                      }`}
                    >
                      <Upload className="w-6 h-6 text-amber-400 mx-auto mb-2" />
                      <div className="text-xs font-semibold text-zinc-200">
                        Drag &amp; drop multiple chapter .txt / .md files here, or click to select
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-1">
                        Supports filenames like <span className="font-mono text-zinc-400">01_Spark.txt</span>, <span className="font-mono text-zinc-400">Chapter 23 - Storm.md</span>, or a combined manuscript
                      </div>
                    </div>

                    {stagedChapters.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-zinc-200">
                              Parsed Queue ({stagedChapters.length} Chapter Document{stagedChapters.length === 1 ? '' : 's'} · {totalStagedWords.toLocaleString()} words)
                            </span>
                            {hasDuplicates && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-2 py-0.5">
                                <AlertTriangle className="w-3 h-3" />
                                <span>Duplicate Ch. #s detected — click Renumber Sequentially</span>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={handleRenumberStagedSequentially}
                              className="px-2.5 py-1 rounded-lg bg-[#161624] hover:bg-[#1f1f32] border border-[#2b2b40] text-[11px] text-zinc-200 cursor-pointer"
                            >
                              Renumber Sequentially
                            </button>
                            <button
                              type="button"
                              onClick={handleSortStagedByChapterNumber}
                              className="px-2.5 py-1 rounded-lg bg-[#161624] hover:bg-[#1f1f32] border border-[#2b2b40] text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowUpDown className="w-3 h-3 text-amber-400" />
                              <span>Sort by Ch. #</span>
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-0.5">
                          <label className="inline-flex items-center gap-2 text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={autoMakePicturesOnUpload}
                              onChange={e => setAutoMakePicturesOnUpload(e.target.checked)}
                              className="accent-amber-500"
                            />
                            <span>Have Zaric plan &amp; make pictures automatically</span>
                          </label>
                          {autoMakePicturesOnUpload && (
                            <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                              <span>Every</span>
                              <select
                                value={uploadEveryNPages}
                                onChange={e => setUploadEveryNPages(Number(e.target.value) || 2)}
                                className="rounded bg-[#161624] border border-[#2b2b40] px-1.5 py-0.5 text-zinc-200 outline-none"
                              >
                                <option value={1}>1 pg</option>
                                <option value={2}>2 pgs</option>
                                <option value={3}>3 pgs</option>
                                <option value={4}>4 pgs</option>
                              </select>
                            </label>
                          )}
                        </div>

                        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                          {stagedChapters.map((stg, idx) => {
                            const isDup = (duplicateCounts.get(stg.chapterNumber) || 0) > 1;
                            const isExpanded = expandedStagedId === stg.tempId;
                            return (
                              <div
                                key={stg.tempId}
                                className={`rounded-xl border p-3 space-y-2 ${
                                  isDup
                                    ? 'border-amber-500/60 bg-amber-950/15'
                                    : 'border-[#252538] bg-[#131320]'
                                }`}
                              >
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                  <div className="sm:col-span-2 flex items-center gap-1.5">
                                    <span className="text-[11px] font-mono text-amber-400">Ch.</span>
                                    <input
                                      type="number"
                                      min={1}
                                      value={stg.chapterNumber}
                                      onChange={e => {
                                        const num = Math.max(1, Number(e.target.value) || 1);
                                        setStagedChapters(prev =>
                                          prev.map((row, rIdx) => (rIdx === idx ? { ...row, chapterNumber: num } : row))
                                        );
                                      }}
                                      className="w-full rounded-lg bg-[#0d0d16] border border-[#2a2a3f] px-2 py-1 text-xs text-zinc-100 outline-none"
                                    />
                                  </div>
                                  <input
                                    type="text"
                                    value={stg.title}
                                    onChange={e => {
                                      const val = e.target.value;
                                      setStagedChapters(prev =>
                                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, title: val } : row))
                                      );
                                    }}
                                    placeholder="Chapter title"
                                    className="sm:col-span-4 rounded-lg bg-[#0d0d16] border border-[#2a2a3f] px-2.5 py-1 text-xs text-zinc-100 outline-none"
                                  />
                                  <input
                                    type="text"
                                    value={stg.partLabel}
                                    onChange={e => {
                                      const val = e.target.value;
                                      setStagedChapters(prev =>
                                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, partLabel: val } : row))
                                      );
                                    }}
                                    placeholder="Part"
                                    className="sm:col-span-2 rounded-lg bg-[#0d0d16] border border-[#2a2a3f] px-2.5 py-1 text-xs text-zinc-100 outline-none"
                                  />
                                  <input
                                    type="text"
                                    value={stg.povCharacter}
                                    onChange={e => {
                                      const val = e.target.value;
                                      setStagedChapters(prev =>
                                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, povCharacter: val } : row))
                                      );
                                    }}
                                    placeholder="POV"
                                    className="sm:col-span-2 rounded-lg bg-[#0d0d16] border border-[#2a2a3f] px-2.5 py-1 text-xs text-zinc-100 outline-none"
                                  />
                                  <div className="sm:col-span-2 flex items-center justify-end gap-1.5 text-[11px] font-mono text-zinc-400">
                                    <span>{stg.wordCount}w</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedStagedId(isExpanded ? null : stg.tempId)
                                      }
                                      className="p-1 text-zinc-400 hover:text-amber-300 cursor-pointer"
                                      title="Preview parsed chapter text"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setStagedChapters(prev => prev.filter((_, rIdx) => rIdx !== idx))
                                      }
                                      className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"
                                      title="Remove staged chapter"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 font-mono">
                                  <span className="truncate">Source: {stg.sourceFile}</span>
                                  <span>{stg.pageCount} page{stg.pageCount === 1 ? '' : 's'}</span>
                                </div>

                                {isExpanded && (
                                  <pre className="whitespace-pre-wrap font-sans text-xs text-zinc-300 bg-[#0d0d16] border border-[#222234] rounded-lg p-3 max-h-40 overflow-y-auto leading-relaxed">
                                    {stg.content.slice(0, 1200)}
                                    {stg.content.length > 1200 ? '…' : ''}
                                  </pre>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setStagedChapters([]);
                              setDroppedFileCache([]);
                              setExpandedStagedId(null);
                            }}
                            className="px-3 py-2 rounded-xl bg-[#161624] border border-[#2a2a3f] text-xs text-zinc-300 cursor-pointer"
                          >
                            Clear Queue
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCommitUploadedChapters()}
                            disabled={busyReaderAction === 'upload_chapters'}
                            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {busyReaderAction === 'upload_chapters' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {busyReaderAction === 'upload_chapters'
                                ? autoMakePicturesOnUpload
                                  ? 'Importing & Making Pictures...'
                                  : 'Importing Chapters...'
                                : autoMakePicturesOnUpload
                                  ? `Import ${stagedChapters.length} Chapter${stagedChapters.length === 1 ? '' : 's'} & Make Pictures`
                                  : `Import ${stagedChapters.length} Chapter${stagedChapters.length === 1 ? '' : 's'} into Saga`}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {isAdmin && showChapterEditor && (
                <form
                  onSubmit={handleAdminSaveChapter}
                  className="rounded-2xl border border-amber-500/40 bg-[#0e0e17] p-5 space-y-3"
                >
                  <div className="text-xs font-semibold text-amber-300">
                    Admin Manuscript Author &amp; Drafter
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                      type="number"
                      min={1}
                      value={editChNumber}
                      onChange={e => setEditChNumber(Number(e.target.value) || 1)}
                      className="rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none"
                      placeholder="Chapter #"
                    />
                    <input
                      type="text"
                      value={editChTitle}
                      onChange={e => setEditChTitle(e.target.value)}
                      placeholder="Chapter Title"
                      className="sm:col-span-2 rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none"
                    />
                    <input
                      type="text"
                      value={editChPart}
                      onChange={e => setEditChPart(e.target.value)}
                      placeholder="Part I / II / III"
                      className="rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={editChPov}
                      onChange={e => setEditChPov(e.target.value)}
                      placeholder="POV Character"
                      className="rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none"
                    />
                    <input
                      type="text"
                      value={editChDirection}
                      onChange={e => setEditChDirection(e.target.value)}
                      placeholder="Direction for Zaric AI chapter draft..."
                      className="sm:col-span-2 rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none"
                    />
                  </div>
                  <textarea
                    value={editChContent}
                    onChange={e => setEditChContent(e.target.value)}
                    rows={5}
                    placeholder="Paste manuscript chapter prose/verse to save directly, OR leave blank and click Draft Chapter with Zaric..."
                    className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={busyReaderAction === 'save_chapter' || !editChTitle.trim() || !editChContent.trim()}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-semibold text-xs cursor-pointer"
                    >
                      Save Chapter Directly
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAdminDraftChapter()}
                      disabled={busyReaderAction === 'draft_chapter' || !editChTitle.trim() || !editChDirection.trim()}
                      className="px-3.5 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-amber-300 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      {busyReaderAction === 'draft_chapter' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" />
                      )}
                      <span>Draft Chapter with Zaric</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Sideways Chapter Selector Strip with Per-Chapter Progress Bar & Completion Indicator */}
              <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1">
                {sortedChapters.map(ch => {
                  const totalPages = chapterTotalPagesById.get(ch.id) || 1;
                  const prog = readingProgress[ch.id];
                  const isDone = Boolean(prog?.completed);
                  const pct = isDone
                    ? 100
                    : prog && prog.maxPageRead > 0
                    ? Math.min(99, Math.round((Math.min(prog.maxPageRead, totalPages) / totalPages) * 100))
                    : 0;
                  const isActive = activeChapter?.id === ch.id;
                  const renderedArtCount = (ch.illustrations || []).filter(sl => Boolean(sl.imageUrl)).length;

                  return (
                    <button
                      key={ch.id}
                      onClick={() => handleSelectChapter(ch)}
                      className={`px-3 py-2 rounded-xl border text-left shrink-0 transition cursor-pointer flex flex-col justify-between gap-1.5 min-w-[168px] max-w-[205px] ${
                        isActive
                          ? 'bg-amber-500/15 border-amber-500/60 text-zinc-100'
                          : isDone
                          ? 'bg-[#0e1514] border-emerald-500/30 text-zinc-300 hover:border-emerald-400/50'
                          : 'bg-[#0e0e17] border-[#232336] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono text-amber-400 truncate">
                          Ch. {ch.chapterNumber} {ch.partLabel ? `· ${ch.partLabel}` : ''}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {renderedArtCount > 0 && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[10px] font-mono text-purple-300"
                              title={`${renderedArtCount} rendered artwork image(s)`}
                            >
                              <ImageIcon className="w-2.5 h-2.5" />
                              <span>{renderedArtCount}</span>
                            </span>
                          )}
                          {isDone ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Done</span>
                            </span>
                          ) : (
                            <span
                              className={`text-[10px] font-mono tabular-nums shrink-0 ${
                                pct > 0 ? 'text-amber-300' : 'text-zinc-500'
                              }`}
                            >
                              {pct}%
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-xs font-semibold truncate">{ch.title}</div>

                      <svg
                        viewBox="0 0 100 4"
                        preserveAspectRatio="none"
                        className="w-full h-1.5 rounded-sm overflow-hidden block"
                        aria-label={`Chapter ${ch.chapterNumber} reading progress ${pct}%`}
                      >
                        <rect width="100" height="4" rx="2" className="fill-[#1c1c2c]" />
                        <rect
                          width={pct}
                          height="4"
                          rx="2"
                          className={
                            isDone ? 'fill-emerald-400' : pct > 0 ? 'fill-amber-400' : 'fill-transparent'
                          }
                        />
                      </svg>
                    </button>
                  );
                })}
              </div>

              {activeChapter ? (
                <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-6 sm:p-8 space-y-6">
                  {(() => {
                    const totalPages = Math.max(1, chapterPages.length);
                    const activeProg = readingProgress[activeChapter.id];
                    const activeDone = Boolean(activeProg?.completed);
                    const activePct = activeDone
                      ? 100
                      : Math.min(100, Math.round((Math.max(readerPage, activeProg?.maxPageRead || 1) / totalPages) * 100));

                    return (
                      <div className="space-y-3 border-b border-[#202032] pb-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-mono uppercase text-amber-400">
                              Chapter {activeChapter.chapterNumber} · {activeChapter.partLabel || 'Book One'}{' '}
                              {activeChapter.povCharacter ? `· POV: ${activeChapter.povCharacter}` : ''}
                            </div>
                            <h3 className="text-xl sm:text-2xl font-semibold text-zinc-100 mt-1">
                              {activeChapter.title}
                            </h3>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-300 tabular-nums">
                            <button
                              type="button"
                              onClick={handleOpenEditActiveChapter}
                              className="px-2.5 py-1.5 rounded-lg bg-[#161624] border border-[#2b2b40] text-[11px] text-zinc-300 hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                              title="Edit this chapter's text or metadata"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Edit</span>
                            </button>

                            {isAdmin && (
                              confirmDeleteChapterId === activeChapter.id ? (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteActiveChapter(activeChapter)}
                                  disabled={busyReaderAction === 'delete_chapter'}
                                  className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteChapterId(activeChapter.id)}
                                  className="p-1.5 rounded-lg bg-[#161624] border border-[#2b2b40] text-zinc-400 hover:text-red-400 cursor-pointer"
                                  title="Delete chapter"
                                  aria-label="Delete chapter"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}

                            <button
                              type="button"
                              onClick={() => toggleChapterCompleted(activeChapter)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] inline-flex items-center gap-1.5 transition cursor-pointer ${
                                activeDone
                                  ? 'bg-emerald-950/50 border-emerald-600/50 text-emerald-300 hover:bg-emerald-950/80'
                                  : 'bg-[#161624] border-[#2b2b40] text-zinc-300 hover:text-amber-300'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{activeDone ? 'Completed' : 'Mark Complete'}</span>
                            </button>

                            <button
                              onClick={() => setReaderPage(p => Math.max(1, p - 1))}
                              disabled={readerPage <= 1}
                              className="p-2 rounded-lg bg-[#161624] border border-[#2b2b40] disabled:opacity-30 cursor-pointer"
                              aria-label="Previous page"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span>
                              Page {readerPage} / {totalPages}
                            </span>
                            <button
                              onClick={() => setReaderPage(p => Math.min(chapterPages.length, p + 1))}
                              disabled={readerPage >= chapterPages.length}
                              className="p-2 rounded-lg bg-[#161624] border border-[#2b2b40] disabled:opacity-30 cursor-pointer"
                              aria-label="Next page"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                            <span>
                              Chapter Progress · Page {readerPage} of {totalPages}
                            </span>
                            <span className={activeDone ? 'text-emerald-400' : 'text-amber-300'}>
                              {activeDone ? '100% Completed' : `${activePct}%`}
                            </span>
                          </div>
                          <svg
                            viewBox="0 0 100 4"
                            preserveAspectRatio="none"
                            className="w-full h-1.5 rounded-sm overflow-hidden block"
                            aria-label={`Active chapter reading progress ${activePct}%`}
                          >
                            <rect width="100" height="4" rx="2" className="fill-[#1c1c2c]" />
                            <rect
                              width={activePct}
                              height="4"
                              rx="2"
                              className={activeDone ? 'fill-emerald-400' : 'fill-amber-400'}
                            />
                          </svg>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="prose prose-invert max-w-none text-sm sm:text-base text-zinc-200 leading-relaxed whitespace-pre-wrap font-sans">
                    {currentPageText}
                  </div>

                  {currentPageSlots.length > 0 && (
                    <div className="space-y-4 pt-4 border-t border-[#202032]">
                      {currentPageSlots.map(slot => (
                        <div
                          key={slot.id}
                          className="rounded-xl border border-[#28283e] bg-[#12121e] p-4 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-amber-300">{slot.title}</span>
                            <div className="flex items-center gap-2">
                              {!slot.imageUrl && (
                                <button
                                  type="button"
                                  onClick={() => void handleAdminGenerateSlotArt(activeChapter.id, slot.id)}
                                  disabled={busyReaderAction === slot.id}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500 text-black font-semibold text-[11px] cursor-pointer"
                                >
                                  {busyReaderAction === slot.id ? 'Generating...' : 'Render Art'}
                                </button>
                              )}
                              <label className="px-2.5 py-1 rounded-lg bg-[#1a1a2b] hover:bg-[#23233a] border border-[#2e2e46] text-zinc-300 text-[11px] cursor-pointer">
                                <span>{slot.imageUrl ? 'Replace Image' : 'Upload Art'}</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  className="hidden"
                                  onChange={e => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      void handleUploadSlotArtFile(activeChapter.id, slot.id, file);
                                    }
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                          {slot.imageUrl ? (
                            <img
                              src={slot.imageUrl}
                              alt={slot.caption || slot.title}
                              referrerPolicy="no-referrer"
                              className="w-full max-h-96 object-cover rounded-lg border border-[#2b2b42]"
                            />
                          ) : (
                            <p className="text-xs text-zinc-400 italic">{slot.visualPrompt}</p>
                          )}
                          {slot.caption && (
                            <div className="text-[11px] text-zinc-400">{slot.caption}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Bottom Page / Chapter Navigation */}
                  {(() => {
                    const currentIdx = sortedChapters.findIndex(c => c.id === activeChapter.id);
                    const nextChapter = currentIdx >= 0 ? sortedChapters[currentIdx + 1] : undefined;
                    const isLastPage = readerPage >= chapterPages.length;
                    return (
                      <div className="pt-4 border-t border-[#202032] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setReaderPage(p => Math.max(1, p - 1))}
                          disabled={readerPage <= 1}
                          className="px-3 py-2 rounded-lg bg-[#161624] border border-[#2b2b40] text-zinc-300 disabled:opacity-30 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Previous Page</span>
                        </button>

                        {!isLastPage ? (
                          <button
                            type="button"
                            onClick={() => setReaderPage(p => Math.min(chapterPages.length, p + 1))}
                            className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>Next Page</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        ) : nextChapter ? (
                          <button
                            type="button"
                            onClick={() => handleSelectChapter(nextChapter)}
                            className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>Next: Ch. {nextChapter.chapterNumber}</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-mono text-[11px]">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>End of Book One Manuscript</span>
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-8 text-center text-xs text-zinc-400">
                  Loading Book One chapters...
                </div>
              )}
            </section>
          )}

          {/* TAB 5: BOOK ONE OUTLINE & SCENE DRAFTER */}
          {activeSubTab === 'drafter' && (
            <div className="space-y-8">
              {/* Three-Part Structure (hidden during Focus Mode) */}
              {!focusModeActive && (
                <section className="space-y-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                      Book One Narrative Arc
                    </div>
                    <h2 className="text-xl sm:text-2xl font-semibold text-zinc-100 mt-1">
                      Three-Part Story Structure
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {BOOK_ONE_PARTS.map(part => (
                      <div
                        key={part.id}
                        className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono text-amber-400 uppercase">
                              {part.partLabel}
                            </span>
                            <span className="text-zinc-400">{part.povFocus.join(' · ')}</span>
                          </div>
                          <h3 className="text-base font-semibold text-zinc-100">{part.title}</h3>
                          <p className="text-xs text-zinc-300 leading-relaxed">{part.summary}</p>
                          <ul className="space-y-1.5 pt-2 border-t border-[#1e1e2e]">
                            {part.keyBeats.map((beat, idx) => (
                              <li key={idx} className="text-xs text-zinc-400 leading-relaxed flex gap-2">
                                <span className="text-amber-400 font-mono shrink-0">•</span>
                                <span>{beat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <button
                          onClick={() => {
                            setSelectedPart(part.partLabel);
                            setScenePrompt(`Draft a pivotal scene from ${part.partLabel} ("${part.title}") highlighting: ${part.keyBeats[0]}`);
                          }}
                          className="w-full py-2 px-3 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-xs font-medium text-amber-300 transition cursor-pointer"
                        >
                          Load {part.partLabel} Into Drafter
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Scene & Free-Verse Drafter */}
              <section className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 sm:p-6 space-y-5">
                {!focusModeActive && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1f2f] pb-4">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                          <Feather className="w-4 h-4" />
                          <span>Scene &amp; Free-Verse Drafter</span>
                        </div>
                        <p className="text-xs text-zinc-400 mt-1">
                          Lyrical free verse by default, shifting to short punchy lines in battle beats. Auto-saves every 3s.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setFocusMode(true)}
                          className="px-3 py-1.5 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-amber-500/35 text-xs text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>Focus Mode</span>
                        </button>
                        <button
                          onClick={() => {
                            lastSavedSnapshotRef.current = {
                              draftId: null,
                              title: '',
                              content: '',
                            };
                            setActiveDraft(null);
                            setIsScratchSession(true);
                            setEditorTitle(`${selectedPart} — ${selectedPov} Scene`);
                            setEditorContent('');
                            setAutoSaveStatus('idle');
                            setDrafterNotice(null);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2c2c40] text-xs text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-amber-400" />
                          <span>New Scene Scratchpad</span>
                        </button>
                      </div>
                    </div>

                    {/* Quick Preset Triggers */}
                    <div className="flex flex-wrap gap-2">
                      {QUICK_SCENE_PROMPTS.map(preset => (
                        <button
                          key={preset.label}
                          onClick={() => {
                            setSelectedPart(preset.part);
                            setSelectedPov(preset.pov);
                            setSelectedStyle(preset.style);
                            setScenePrompt(preset.prompt);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#141421] hover:bg-[#1d1d2f] border border-[#27273b] text-xs text-zinc-300 transition cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left: Controls & Saved Drafts (hidden in Focus Mode) */}
                  {!focusModeActive && (
                    <div className="lg:col-span-5 space-y-4">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-mono text-zinc-400 mb-1">
                          PART
                        </label>
                        <select
                          value={selectedPart}
                          onChange={e => setSelectedPart(e.target.value)}
                          className="w-full rounded-xl bg-[#12121d] border border-[#262638] px-2.5 py-2 text-xs text-zinc-100 outline-none"
                        >
                          {BOOK_ONE_PARTS.map(p => (
                            <option key={p.id} value={p.partLabel}>
                              {p.partLabel}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-mono text-zinc-400 mb-1">
                          POV
                        </label>
                        <select
                          value={selectedPov}
                          onChange={e => setSelectedPov(e.target.value as PovVoice)}
                          className="w-full rounded-xl bg-[#12121d] border border-[#262638] px-2.5 py-2 text-xs text-zinc-100 outline-none"
                        >
                          <option value="Zaric">Zaric</option>
                          <option value="Marina">Marina</option>
                          <option value="Malakai Interlude">Malakai</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-mono text-zinc-400 mb-1">
                          CADENCE
                        </label>
                        <select
                          value={selectedStyle}
                          onChange={e => setSelectedStyle(e.target.value as DraftStyleChoice)}
                          className="w-full rounded-xl bg-[#12121d] border border-[#262638] px-2.5 py-2 text-xs text-zinc-100 outline-none"
                        >
                          <option value="Lyrical Free Verse">Free Verse</option>
                          <option value="Action Beat">Battle Beat</option>
                          <option value="Prose Scene">Prose Scene</option>
                        </select>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={draftTitle}
                      onChange={e => setDraftTitle(e.target.value)}
                      placeholder="Optional scene title..."
                      className="w-full rounded-xl bg-[#12121d] border border-[#262638] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/50"
                    />

                    <textarea
                      value={scenePrompt}
                      onChange={e => setScenePrompt(e.target.value)}
                      rows={4}
                      placeholder="Describe the scene beat, emotion, or spar..."
                      className="w-full rounded-xl bg-[#12121d] border border-[#262638] px-3 py-2.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/50 resize-none leading-relaxed"
                    />

                    <button
                      onClick={() => void handleGenerateScene()}
                      disabled={generating || !scenePrompt.trim()}
                      className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-semibold text-xs inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Sparkles className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
                      <span>{generating ? 'Drafting in Book One Voice...' : 'Generate Scene Draft'}</span>
                    </button>

                    {drafterNotice && (
                      <div
                        key={drafterNotice.text}
                        className={`toast-slide-in rounded-xl border px-3 py-2 text-xs ${
                          drafterNotice.kind === 'ok'
                            ? 'bg-emerald-950/35 border-emerald-700/40 text-emerald-300'
                            : 'bg-red-950/35 border-red-700/40 text-red-300'
                        }`}
                      >
                        {drafterNotice.text}
                      </div>
                    )}

                    {/* Saved Drafts List */}
                    <div className="pt-2 border-t border-[#1e1e2e] space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-mono uppercase text-zinc-400">
                        <span>Saved Book One Drafts</span>
                        <span className="tabular-nums">{drafts.length}</span>
                      </div>
                      {loadingDrafts ? (
                        <div className="text-xs text-zinc-500 py-2">Loading drafts...</div>
                      ) : drafts.length === 0 ? (
                        <div className="text-xs text-zinc-500 py-2">
                          No scene drafts yet. Generate your first scene above.
                        </div>
                      ) : (
                        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                          {drafts.map(d => (
                            <div
                              key={d.id}
                              onClick={() => handleSelectDraft(d)}
                              className={`rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                                activeDraft?.id === d.id
                                  ? 'bg-amber-500/15 border-amber-500/45 text-zinc-100'
                                  : 'bg-[#12121d] border-[#222234] text-zinc-300 hover:border-[#34344e]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-medium truncate">{d.title}</div>
                                <div className="text-[11px] text-zinc-500 truncate">
                                  {d.formatOption} · v{d.version}
                                </div>
                              </div>
                              <button
                                onClick={e => {
                                  e.stopPropagation();
                                  void handleDeleteDraft(d.id);
                                }}
                                className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                                title="Delete draft"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    </div>
                  )}

                  {/* Right: Editor Canvas (expands full-width in Focus Mode) */}
                  <div
                    className={`rounded-2xl border border-[#232336] bg-[#0a0a11] p-4 sm:p-5 flex flex-col ${
                      focusModeActive ? 'lg:col-span-12 min-h-[65vh]' : 'lg:col-span-7 min-h-[420px]'
                    }`}
                  >
                    {/* Daily Writing Goal Progress Tracker */}
                    {(() => {
                      const currentWords = countSceneWords(editorContent);
                      const pct = Math.min(
                        100,
                        Math.round((currentWords / Math.max(1, dailyGoalWords)) * 100)
                      );
                      const goalReached = currentWords >= dailyGoalWords;
                      return (
                        <div className="rounded-xl bg-[#0e0e18] border border-[#1f1f30] p-3 mb-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs">
                              <Target
                                className={`w-3.5 h-3.5 ${
                                  goalReached ? 'text-emerald-400' : 'text-amber-400'
                                }`}
                              />
                              <span className="font-semibold text-zinc-200">
                                Daily Writing Goal
                              </span>
                              <span
                                className={`font-mono text-[11px] tabular-nums ${
                                  goalReached ? 'text-emerald-300 font-semibold' : 'text-zinc-400'
                                }`}
                              >
                                {currentWords.toLocaleString()} / {dailyGoalWords.toLocaleString()} words ({pct}%)
                              </span>
                              {goalReached && (
                                <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-semibold text-emerald-300">
                                  Goal Reached
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {[250, 500, 1000, 1500].map(preset => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => handleUpdateDailyGoal(preset)}
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono border transition cursor-pointer ${
                                    dailyGoalWords === preset
                                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                                      : 'bg-[#141422] border-[#252538] text-zinc-400 hover:text-zinc-200'
                                  }`}
                                >
                                  {preset}
                                </button>
                              ))}
                              <input
                                type="number"
                                min={50}
                                max={50000}
                                step={50}
                                aria-label="Daily writing goal target words"
                                value={dailyGoalWords}
                                onChange={e => handleUpdateDailyGoal(Number(e.target.value))}
                                className="w-20 rounded bg-[#141422] border border-[#28283c] focus:border-amber-500/60 px-2 py-0.5 text-[11px] font-mono text-zinc-100 outline-none text-right"
                              />
                            </div>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#171726] overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 rounded-full ${
                                goalReached
                                  ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                                  : 'bg-gradient-to-r from-amber-500 to-purple-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    {activeDraft || isScratchSession ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1d1d2d] pb-3 mb-3">
                          <input
                            type="text"
                            value={editorTitle}
                            onChange={e => setEditorTitle(e.target.value)}
                            placeholder="Scene title..."
                            className="flex-1 min-w-[180px] bg-transparent text-sm font-semibold text-zinc-100 outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {/* Live 3s Auto-Save Indicator */}
                            <span
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono inline-flex items-center gap-1.5 ${
                                autoSaveStatus === 'saving'
                                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                  : autoSaveStatus === 'pending'
                                  ? 'bg-[#161624] border-[#2d2d42] text-zinc-300'
                                  : autoSaveStatus === 'error'
                                  ? 'bg-red-950/40 border-red-700/50 text-red-300'
                                  : 'bg-emerald-950/35 border-emerald-700/40 text-emerald-300'
                              }`}
                            >
                              {autoSaveStatus === 'saving' ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>Auto-saving...</span>
                                </>
                              ) : autoSaveStatus === 'pending' ? (
                                <>
                                  <Clock className="w-3 h-3 text-amber-400" />
                                  <span>Unsaved · auto-saves in 3s</span>
                                </>
                              ) : autoSaveStatus === 'error' ? (
                                <span>Saved locally · queued for sync</span>
                              ) : autoSaveStatus === 'saved' && lastAutoSavedAt ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Auto-saved {lastAutoSavedAt}</span>
                                </>
                              ) : (
                                <span>Auto-save ready (3s)</span>
                              )}
                            </span>

                            <button
                              type="button"
                              onClick={() => setFocusMode(!focusModeActive)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#161624] hover:bg-[#1f1f32] border border-[#2b2b40] text-xs text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                              title={focusModeActive ? 'Exit Focus Mode (Esc)' : 'Enter Focus Mode'}
                            >
                              {focusModeActive ? (
                                <Minimize2 className="w-3.5 h-3.5" />
                              ) : (
                                <Maximize2 className="w-3.5 h-3.5" />
                              )}
                              <span>{focusModeActive ? 'Exit Focus' : 'Focus'}</span>
                            </button>

                            <button
                              onClick={() =>
                                void handleCopyDraft(activeDraft?.id || 'scratch', editorContent)
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#161624] hover:bg-[#1f1f32] border border-[#2b2b40] text-xs text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedId === (activeDraft?.id || 'scratch') ? (
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {copiedId === (activeDraft?.id || 'scratch') ? 'Copied' : 'Copy'}
                              </span>
                            </button>
                            <button
                              onClick={() => void handleSaveEditedDraft()}
                              disabled={savingDraft}
                              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>
                                {savingDraft
                                  ? 'Saving...'
                                  : activeDraft
                                  ? 'Save & Learn'
                                  : 'Save to Library'}
                              </span>
                            </button>
                          </div>
                        </div>
                        <textarea
                          value={editorContent}
                          onChange={e => setEditorContent(e.target.value)}
                          placeholder="Write your scene here — edits auto-save automatically every 3 seconds..."
                          className={`flex-1 w-full bg-transparent text-sm text-zinc-200 leading-relaxed outline-none resize-none font-sans ${
                            focusModeActive ? 'min-h-[52vh] text-base' : 'min-h-[300px]'
                          }`}
                        />
                      </>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-3">
                        <Feather className="w-6 h-6 text-amber-400" />
                        <div className="text-sm font-medium text-zinc-200">
                          Ready for Book One Drafting
                        </div>
                        <p className="text-xs text-zinc-400 max-w-md">
                          Choose a Part, POV, and verse cadence on the left, generate a scene, pick a saved draft, or start a blank scratchpad right now.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              lastSavedSnapshotRef.current = {
                                draftId: null,
                                title: '',
                                content: '',
                              };
                              setIsScratchSession(true);
                              setEditorTitle(`${selectedPart} — ${selectedPov} Scene`);
                              setEditorContent('');
                              setAutoSaveStatus('idle');
                            }}
                            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Start Blank Scene</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setFocusMode(!focusModeActive)}
                            className="px-3.5 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-amber-500/35 text-xs text-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>{focusModeActive ? 'Exit Focus Mode' : 'Toggle Focus Mode'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Future Seeds (Kept Unresolved in Book One, hidden in Focus Mode) */}
              {!focusModeActive && (
                <section className="space-y-4">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-amber-400">
                      Unresolved in Book One
                    </div>
                    <h2 className="text-lg font-semibold text-zinc-100 mt-1">
                      Book Two &amp; Three Seeds
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {FUTURE_BOOK_SEEDS.map(seed => (
                      <div
                        key={seed.title}
                        className="rounded-2xl border border-[#242436] bg-[#0e0e17] p-5 space-y-2"
                      >
                        <div className="text-[11px] font-mono text-amber-400 uppercase">
                          {seed.horizon}
                        </div>
                        <h3 className="text-sm font-semibold text-zinc-100">{seed.title}</h3>
                        <p className="text-xs text-zinc-400 leading-relaxed">{seed.detail}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Character Detail Modal */}
      {selectedCharacter && (
        <div
          onClick={() => setSelectedCharacter(null)}
          className="fixed inset-0 z-[90] bg-[#05050a]/90 flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl bg-[#0e0e18] border border-[#2b2b42] shadow-2xl"
          >
            <div className="h-60 w-full bg-[#12101d] border-b border-[#252538] relative">
              <CharacterPortrait
                name={selectedCharacter.name}
                src={getCharPortraitUrl(selectedCharacter.id, selectedCharacter.image)}
                accentHex={selectedCharacter.accentHex}
                size="full"
                roundedClass="rounded-none"
                className="border-0"
              />
              <button
                onClick={() => setSelectedCharacter(null)}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/70 text-zinc-200 hover:text-white cursor-pointer"
                aria-label="Close character modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400">
                    {selectedCharacter.faction} · {selectedCharacter.species}
                  </div>
                  <h3 className="text-2xl font-semibold text-zinc-100 mt-0.5">
                    {selectedCharacter.name}
                  </h3>
                  <div className="text-xs text-zinc-400 mt-1">
                    {selectedCharacter.role} · {selectedCharacter.element}
                  </div>
                </div>
              </div>

              <p className="text-sm text-zinc-200 leading-relaxed">{selectedCharacter.summary}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {selectedCharacter.roots && (
                  <div className="rounded-xl bg-[#141421] border border-[#252538] p-3.5 space-y-1">
                    <div className="font-mono text-[10px] uppercase text-zinc-400">Roots</div>
                    <p className="text-zinc-300 leading-relaxed">{selectedCharacter.roots}</p>
                  </div>
                )}
                {selectedCharacter.appearance && (
                  <div className="rounded-xl bg-[#141421] border border-[#252538] p-3.5 space-y-1">
                    <div className="font-mono text-[10px] uppercase text-zinc-400">Appearance</div>
                    <p className="text-zinc-300 leading-relaxed">{selectedCharacter.appearance}</p>
                  </div>
                )}
                <div className="rounded-xl bg-[#141421] border border-[#252538] p-3.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase text-zinc-400">Personality</div>
                  <p className="text-zinc-300 leading-relaxed">{selectedCharacter.personality}</p>
                </div>
                <div className="rounded-xl bg-[#141421] border border-[#252538] p-3.5 space-y-1">
                  <div className="font-mono text-[10px] uppercase text-zinc-400">
                    Sin Arc &amp; Trajectory
                  </div>
                  <p className="text-zinc-300 leading-relaxed">
                    {selectedCharacter.sinArc} — {selectedCharacter.storyArc}
                  </p>
                </div>
              </div>

              {selectedCharacter.familiar && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 p-4 space-y-1">
                  <div className="text-xs font-semibold text-amber-300">
                    Familiar: {selectedCharacter.familiar.name}
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    {selectedCharacter.familiar.description}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-[11px] font-mono uppercase text-zinc-400">
                  Signature Abilities
                </div>
                <ul className="space-y-1.5">
                  {selectedCharacter.abilities.map((ab, idx) => (
                    <li key={idx} className="text-xs text-zinc-300 flex gap-2">
                      <Layers className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                      <span>{ab}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-[#222234] flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openInVisualizer(selectedCharacter.id)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Palette className="w-3.5 h-3.5" />
                  <span>Open in Character Visualizer</span>
                </button>
                {onDiscussInChat && (
                  <button
                    type="button"
                    onClick={() => {
                      const charName = selectedCharacter.name;
                      setSelectedCharacter(null);
                      onDiscussInChat(`Let's explore a Book One scene featuring ${charName} and their lore.`);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                    <span>Explore in Chat</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Codex Entry Lore Inspector Modal */}
      {selectedCodexEntry && (
        <div
          onClick={() => setSelectedCodexEntry(null)}
          className="fixed inset-0 z-[90] bg-[#05050a]/90 flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[#0e0e18] border border-[#2b2b42] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-amber-400">
                  {selectedCodexEntry.category}
                </div>
                <h3 className="text-xl font-semibold text-zinc-100 mt-0.5">
                  {selectedCodexEntry.title}
                </h3>
                {selectedCodexEntry.subtitle && (
                  <div className="text-xs text-zinc-400 mt-0.5">{selectedCodexEntry.subtitle}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedCodexEntry(null)}
                className="p-1.5 rounded-full bg-[#161624] text-zinc-300 hover:text-white cursor-pointer"
                aria-label="Close codex modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-zinc-200 leading-relaxed">{selectedCodexEntry.body}</p>

            <div className="pt-3 border-t border-[#222234] flex flex-wrap items-center gap-2.5">
              {selectedCodexEntry.characterId && (
                <button
                  type="button"
                  onClick={() => {
                    const cid = selectedCodexEntry.characterId!;
                    setSelectedCodexEntry(null);
                    openCharacterById(cid);
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>View Character Profile</span>
                </button>
              )}
              {onDiscussInChat && (
                <button
                  type="button"
                  onClick={() => {
                    const title = selectedCodexEntry.title;
                    setSelectedCodexEntry(null);
                    onDiscussInChat(`Let's explore "${title}" inside Book One: Where Lightning Learns to Stay.`);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#161624] hover:bg-[#1f1f32] border border-[#2d2d44] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                  <span>Discuss in Chat</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Publish Book Modal (Retail EPUB & Bookstore PDF) */}
      {showPublishModal && (
        <div
          onClick={() => setShowPublishModal(false)}
          className="fixed inset-0 z-[95] bg-[#05050a]/90 flex items-center justify-center p-4"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0e0e18] border border-[#2b2b42] p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#202032] pb-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-emerald-400">
                  Bookstore Export Studio
                </div>
                <h3 className="text-xl font-semibold text-zinc-100 mt-0.5">
                  Publish Illustrated Book (.epub &amp; .pdf)
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Packages {sortedChapters.length} chapter(s) (
                  {sortedChapters.reduce((sum, c) => sum + (c.wordCount || 0), 0).toLocaleString()} words) and{' '}
                  {sortedChapters.reduce(
                    (sum, c) => sum + (c.illustrations || []).filter(s => Boolean(s.imageUrl)).length,
                    0
                  )}{' '}
                  rendered illustration(s) for Amazon KDP, Apple Books, Kobo, and Draft2Digital.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="p-1.5 rounded-full bg-[#161624] text-zinc-300 hover:text-white cursor-pointer"
                aria-label="Close publish dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {publishNotice && (
              <div
                key={publishNotice.text}
                className={`toast-slide-in rounded-xl border px-3.5 py-2.5 text-xs ${
                  publishNotice.kind === 'ok'
                    ? 'bg-emerald-950/40 border-emerald-700/45 text-emerald-300'
                    : 'bg-red-950/40 border-red-700/45 text-red-300'
                }`}
              >
                {publishNotice.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">BOOK TITLE</label>
                <input
                  type="text"
                  value={pubTitle}
                  onChange={e => setPubTitle(e.target.value)}
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">SUBTITLE / SERIES</label>
                <input
                  type="text"
                  value={pubSubtitle}
                  onChange={e => setPubSubtitle(e.target.value)}
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">AUTHOR NAME</label>
                <input
                  type="text"
                  value={pubAuthor}
                  onChange={e => setPubAuthor(e.target.value)}
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">PUBLISHER / IMPRINT</label>
                <input
                  type="text"
                  value={pubPublisher}
                  onChange={e => setPubPublisher(e.target.value)}
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">ISBN (OPTIONAL)</label>
                <input
                  type="text"
                  value={pubIsbn}
                  onChange={e => setPubIsbn(e.target.value)}
                  placeholder="978-..."
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-zinc-100 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-mono text-zinc-400 mb-1">PDF TRIM SIZE</label>
                  <select
                    value={pubTrimSize}
                    onChange={e => setPubTrimSize(e.target.value as '6x9' | '5.5x8.5' | 'letter')}
                    className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-2.5 py-2 text-zinc-100 outline-none"
                  >
                    <option value="6x9">6&quot; × 9&quot; (KDP Trade)</option>
                    <option value="5.5x8.5">5.5&quot; × 8.5&quot; (Digest)</option>
                    <option value="letter">8.5&quot; × 11&quot; (Deluxe)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-zinc-400 mb-1">COPYRIGHT YR</label>
                  <input
                    type="text"
                    value={pubCopyrightYear}
                    onChange={e => setPubCopyrightYear(e.target.value)}
                    className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-zinc-100 outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">COVER ARTWORK</label>
                <select
                  value={pubCoverImageUrl}
                  onChange={e => setPubCoverImageUrl(e.target.value)}
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-zinc-100 outline-none"
                >
                  <option value="/api/book-series/art/anchor_zaric.jpg">Zaric — Storm Hero (Default Cover)</option>
                  {sortedChapters.flatMap(ch =>
                    (ch.illustrations || [])
                      .filter(sl => Boolean(sl.imageUrl))
                      .map(sl => (
                        <option key={sl.id} value={sl.imageUrl!}>
                          Ch. {ch.chapterNumber} Art · {sl.title}
                        </option>
                      ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">DEDICATION (OPTIONAL)</label>
                <input
                  type="text"
                  value={pubDedication}
                  onChange={e => setPubDedication(e.target.value)}
                  placeholder="For everyone who taught the lightning to stay..."
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-zinc-100 outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-zinc-400 mb-1">BOOKSTORE DESCRIPTION / BLURB</label>
                <textarea
                  rows={2}
                  value={pubDescription}
                  onChange={e => setPubDescription(e.target.value)}
                  className="w-full rounded-xl bg-[#131320] border border-[#26263a] px-3 py-2 text-zinc-100 outline-none resize-none"
                />
              </div>
            </div>

            {isAdmin && (
              <div className="rounded-xl border border-[#252538] bg-[#12121d] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300">
                  Missing illustrations in any chapters? Let Zaric plan &amp; draw them before exporting.
                </span>
                <button
                  type="button"
                  onClick={() => void handleMakePicturesForChapters()}
                  disabled={busyReaderAction === 'illustrate_chapters'}
                  className="px-3 py-1.5 rounded-lg bg-[#1c1c2e] hover:bg-[#25253c] border border-amber-500/40 text-amber-300 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {busyReaderAction === 'illustrate_chapters' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5" />
                  )}
                  <span>Make Missing Pictures</span>
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-[#222234] flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => void handlePublishExport('epub')}
                disabled={publishingFormat !== null || sortedChapters.length === 0}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                {publishingFormat === 'epub' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <BookOpen className="w-4 h-4" />
                )}
                <span>Download eBook (.epub)</span>
              </button>

              <button
                type="button"
                onClick={() => void handlePublishExport('pdf')}
                disabled={publishingFormat !== null || sortedChapters.length === 0}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-semibold text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                {publishingFormat === 'pdf' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4" />
                )}
                <span>Download Print / Store PDF (.pdf)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

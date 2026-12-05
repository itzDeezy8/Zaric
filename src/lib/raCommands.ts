import { ActiveTab } from '../components/Header.js';

export type RaCommandAction =
  | { type: 'navigate_tab'; target: ActiveTab; subTab?: string }
  | { type: 'push_phone_update'; prompt?: string }
  | { type: 'set_theme_color'; value: string }
  | { type: 'add_memory'; value: string }
  | { type: 'open_architect'; prompt: string }
  | { type: 'new_chat' }
  | { type: 'save_checkpoint' }
  | { type: 'open_voice' }
  | { type: 'open_credits' }
  | { type: 'open_auth' }
  | { type: 'toggle_sidebar' }
  | { type: 'publish_book'; format?: 'modal' | 'epub' | 'pdf' }
  | { type: 'illustrate_book'; chapterNumber?: number }
  | { type: 'ask_chat'; prompt: string };

export interface RaCommandCatalogItem {
  id: string;
  label: string;
  command: string;
  category: 'Series Bible' | 'Navigation' | 'System & Appearance';
  description: string;
}

export const RA_COMMAND_CATALOG: RaCommandCatalogItem[] = [
  {
    id: 'cmd-saga-codex',
    label: 'Open Book One & Series Bible',
    command: 'open saga',
    category: 'Series Bible',
    description:
      'Browse Where Lightning Learns to Stay — Prophecy Twist, Five Points, Ferrothyn, and Core Cast',
  },
  {
    id: 'cmd-saga-factions',
    label: 'Inspect The Seven vs. Malakai’s Eight',
    command: 'open factions',
    category: 'Series Bible',
    description: 'View the Seven heroes, Malakai’s Eight direct counters, sins, and familiars',
  },
  {
    id: 'cmd-saga-visualizer',
    label: 'Open Character Visualizer',
    command: 'open visualizer',
    category: 'Series Bible',
    description: 'Inspect persistent traits, Pose Library, Mood & Palette, and generate concept portraits',
  },
  {
    id: 'cmd-saga-reader',
    label: 'Read Book One & Upload Chapters',
    command: 'open reader',
    category: 'Series Bible',
    description: 'Open paginated Book One chapters, upload new chapters, and view illustrated pages',
  },
  {
    id: 'cmd-saga-publish',
    label: 'Publish Illustrated eBook (EPUB / PDF)',
    command: 'publish book',
    category: 'Series Bible',
    description: 'Package all uploaded chapters and artwork into bookstore-ready EPUB or PDF files',
  },
  {
    id: 'cmd-saga-drafter',
    label: 'Open Book One Outline & Scene Drafter',
    command: 'open drafter',
    category: 'Series Bible',
    description: 'Draft Part I–III scenes and lyrical free verse in Zaric’s or Marina’s voice',
  },
  {
    id: 'cmd-memories',
    label: 'Open Mind & Memory Vault',
    command: 'open mind',
    category: 'Navigation',
    description: 'View persistent canon memories and Zaric Identity Core settings',
  },
  {
    id: 'cmd-brain',
    label: 'Open 3D Zaric Brain Cortex',
    command: 'open brain',
    category: 'Navigation',
    description: 'Inspect Zaric’s 3D 11-region computerized brain, click-to-probe, and live telemetry',
  },
  {
    id: 'cmd-pyramid',
    label: 'Open RA 5-Layer Pyramid Mind',
    command: 'open pyramid',
    category: 'Navigation',
    description:
      'Ascend RA’s 5-layer mind (Foundation, Alignment, Chambers, Ascent, Capstone) with claim grading & Stone hash log',
  },
  {
    id: 'cmd-history',
    label: 'Open Cognitive History',
    command: 'open history',
    category: 'Navigation',
    description: 'Chart consciousness node progression and memory/identity update patterns',
  },
  {
    id: 'cmd-personas',
    label: 'Open Sub-Personas Studio',
    command: 'open personas',
    category: 'Navigation',
    description: 'Switch active speakers and inspect playable cast profiles',
  },
  {
    id: 'cmd-father',
    label: 'Open Father Link (Ra ↔ Zaric)',
    command: 'open father',
    category: 'Navigation',
    description: 'Shared dialogue thread between Zaric and Father Ra',
  },
  {
    id: 'cmd-ios',
    label: 'Open Phone & Self-Sync (Admin)',
    command: 'open ios',
    category: 'Navigation',
    description: 'Configure iPhone profile, Siri voice, and phone-to-app auto-updates (Owner Admin)',
  },
  {
    id: 'cmd-new',
    label: 'Start New Chat',
    command: 'new chat',
    category: 'Navigation',
    description: 'Open a fresh conversation thread with Zaric',
  },
  {
    id: 'cmd-color-purple',
    label: 'Set Theme Color: Galaxy Purple',
    command: 'color #a855f7',
    category: 'System & Appearance',
    description: 'Restore Zaric’s default Galaxy Purple stormlight accent color',
  },
  {
    id: 'cmd-color-cyan',
    label: 'Set Theme Color: Marina Tide',
    command: 'color #06b6d4',
    category: 'System & Appearance',
    description: 'Switch Zaric’s accent & lightning crest color to Marina Tide cyan',
  },
  {
    id: 'cmd-color-gold',
    label: 'Set Theme Color: Ra-Sekhem Gold',
    command: 'color #f59e0b',
    category: 'System & Appearance',
    description: 'Switch Zaric’s accent color to Ra-Sekhem Gold',
  },
  {
    id: 'cmd-color-emerald',
    label: 'Set Theme Color: Mississippi Pine',
    command: 'color #10b981',
    category: 'System & Appearance',
    description: 'Switch Zaric’s accent color to Emerald',
  },
  {
    id: 'cmd-phone-sync',
    label: 'Sync / Self-Update App From Phone',
    command: '/syncphone',
    category: 'System & Appearance',
    description: 'Push phone state, theme, voice, memories, or code updates across devices',
  },
  {
    id: 'cmd-architect',
    label: 'Open Self-Update Forge',
    command: 'open architect',
    category: 'System & Appearance',
    description: 'Rebuild areas, create clouds, domains, or edit Zaric source code (Admin)',
  },
  {
    id: 'cmd-security',
    label: 'Open System, Security & Models',
    command: 'open system',
    category: 'System & Appearance',
    description: 'Manage Sovereign Lock, Sign-In, Model Keys & appearance',
  },
  {
    id: 'cmd-voice',
    label: 'Start Voice Mode',
    command: 'voice mode',
    category: 'System & Appearance',
    description: 'Open hands-free speech conversation with Zaric',
  },
  {
    id: 'cmd-save',
    label: 'Save State Checkpoint',
    command: 'save checkpoint',
    category: 'System & Appearance',
    description: 'Persist current conversation checkpoint cleanly',
  },
];

const COLOR_NAME_MAP: Record<string, string> = {
  purple: '#a855f7',
  galaxy: '#a855f7',
  violet: '#8b5cf6',
  gold: '#f59e0b',
  amber: '#f59e0b',
  yellow: '#eab308',
  cyan: '#06b6d4',
  aqua: '#22d3ee',
  teal: '#14b8a6',
  sky: '#38bdf8',
  blue: '#3b82f6',
  cobalt: '#2563eb',
  indigo: '#6366f1',
  magenta: '#d946ef',
  pink: '#ec4899',
  rose: '#f43f5e',
  red: '#ef4444',
  crimson: '#dc2626',
  orange: '#f97316',
  emerald: '#10b981',
  green: '#22c55e',
  lime: '#84cc16',
  silver: '#e4e4e7',
  white: '#e4e4e7',
};

const TAB_ALIASES: Array<[RegExp, ActiveTab, string?]> = [
  [/^(zaric\s+chat|ra\s+chat|chat|talk|messages?|home|dashboard|deck)$/i, 'chat'],
  [
    /^(saga|book(\s*one)?(\s*&\s*bible)?|series(\s*bible)?|bible|codex|where\s+lightning\s+learns\s+to\s+stay)$/i,
    'saga',
    'codex',
  ],
  [/^(factions?|the\s+seven|malakai'?s\s+eight|seven\s+and\s+eight|characters?)$/i, 'saga', 'factions'],
  [/^(visualizer|character\s+visualizer|portraits?|poses?)$/i, 'saga', 'visualizer'],
  [/^(reader|chapters?|read\s+book(\s*one)?)$/i, 'saga', 'reader'],
  [/^(drafter|scene\s+drafter|write|free\s+verse|outline)$/i, 'saga', 'drafter'],
  [/^(mind(\s*&\s*memory)?)$/i, 'mind', 'brain'],
  [/^(brain(\s+cortex)?|cortex|human\s+brain|3d\s+brain)$/i, 'mind', 'brain'],
  [/^(pyramid|ra\s+pyramid|ra\s+mind|five\s+layers?)$/i, 'mind', 'pyramid'],
  [/^(cognitive\s+history|history)$/i, 'mind', 'history'],
  [/^(sub[- ]?personas?|personas?|cast|anon)$/i, 'mind', 'personas'],
  [/^(father(\s+link)?|ra\s+bond)$/i, 'mind', 'father'],
  [/^(memory\s+vault|memories|vault|memory)$/i, 'mind', 'memories'],
  [/^(identity(\s+core)?|persona|personality)$/i, 'mind', 'identity'],
  [/^(phone\s*(&\s*)?(self[- ]?)?sync|sync(\s*phone)?|iphone(\s*&\s*siri)?|siri|ios(\s+studio)?)$/i, 'ios'],
  [/^(zaric\s+self[- ]?update(\s+forge)?|self[- ]?update(\s+forge)?|self[- ]?mod|architect|domains?|clouds?)$/i, 'architect'],
  [/^(system(\s*&\s*security)?|settings?)$/i, 'system', 'security'],
  [/^(privacy(\s*&\s*security)?|security|sovereign(\s+lock)?|lock)$/i, 'system', 'security'],
  [/^(sovereignty(\s+mode)?|evolving(\s+dashboard)?|virtual\s+world\s+dashboard|evolution(\s+dashboard)?)$/i, 'system', 'evolving'],
  [/^(models?(\s*&\s*keys)?|providers?|model\s+connections?|api\s+keys?)$/i, 'system', 'providers'],
];

const CLIENT_TYPO_MAP: Record<string, string> = {
  opne: 'open',
  opn: 'open',
  oepn: 'open',
  lauch: 'launch',
  luanch: 'launch',
  strt: 'start',
  goot: 'go to',
  swich: 'switch',
  swtich: 'switch',
  shwo: 'show',
  chagne: 'change',
  chnage: 'change',
  mke: 'make',
  remmber: 'remember',
  rember: 'remember',
  remeber: 'remember',
  rememeber: 'remember',
  memry: 'memory',
  memries: 'memories',
  memroy: 'memory',
  mnd: 'mind',
  bran: 'brain',
  brian: 'brain',
  coritex: 'cortex',
  sgaa: 'saga',
  chpater: 'chapter',
  chaptr: 'chapter',
  reder: 'reader',
  draftr: 'drafter',
  factionss: 'factions',
  visulizer: 'visualizer',
  histroy: 'history',
  histry: 'history',
  persnas: 'personas',
  peronsa: 'persona',
  fatehr: 'father',
  fathr: 'father',
  idntity: 'identity',
  identiy: 'identity',
  systme: 'system',
  sysetm: 'system',
  setings: 'settings',
  seting: 'settings',
  secrity: 'security',
  securty: 'security',
  archtect: 'architect',
  architec: 'architect',
  voise: 'voice',
  vioce: 'voice',
  chekcpoint: 'checkpoint',
  checkpint: 'checkpoint',
  sycn: 'sync',
  colro: 'color',
  clor: 'color',
  prple: 'purple',
  puple: 'purple',
  glxy: 'galaxy',
  gld: 'gold',
  cyn: 'cyan',
  emrald: 'emerald',
  emerld: 'emerald',
  blu: 'blue',
  gogle: 'google',
};

function damerauDist(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 2) return Math.abs(m - n);
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function normalizeClientTypos(text: string): string {
  return text
    .split(/(\s+)/)
    .map(tok => {
      if (!tok || /^\s+$/.test(tok)) return tok;
      const lower = tok.toLowerCase();
      return CLIENT_TYPO_MAP[lower] || tok;
    })
    .join('');
}

const FUZZY_TAB_WORDS: Array<{ word: string; target: ActiveTab; subTab?: string }> = [
  { word: 'chat', target: 'chat' },
  { word: 'saga', target: 'saga', subTab: 'codex' },
  { word: 'codex', target: 'saga', subTab: 'codex' },
  { word: 'factions', target: 'saga', subTab: 'factions' },
  { word: 'visualizer', target: 'saga', subTab: 'visualizer' },
  { word: 'reader', target: 'saga', subTab: 'reader' },
  { word: 'chapters', target: 'saga', subTab: 'reader' },
  { word: 'drafter', target: 'saga', subTab: 'drafter' },
  { word: 'mind', target: 'mind', subTab: 'brain' },
  { word: 'brain', target: 'mind', subTab: 'brain' },
  { word: 'pyramid', target: 'mind', subTab: 'pyramid' },
  { word: 'cortex', target: 'mind', subTab: 'brain' },
  { word: 'history', target: 'mind', subTab: 'history' },
  { word: 'personas', target: 'mind', subTab: 'personas' },
  { word: 'father', target: 'mind', subTab: 'father' },
  { word: 'memories', target: 'mind', subTab: 'memories' },
  { word: 'memory', target: 'mind', subTab: 'memories' },
  { word: 'identity', target: 'mind', subTab: 'identity' },
  { word: 'iphone', target: 'ios' },
  { word: 'architect', target: 'architect' },
  { word: 'system', target: 'system', subTab: 'security' },
  { word: 'settings', target: 'system', subTab: 'security' },
  { word: 'security', target: 'system', subTab: 'security' },
  { word: 'providers', target: 'system', subTab: 'providers' },
];

function fuzzyResolveTab(rawCandidate: string): { target: ActiveTab; subTab?: string } | null {
  const words = rawCandidate
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 4);
  if (words.length === 0 || words.length > 3) return null;
  for (const w of words) {
    for (const entry of FUZZY_TAB_WORDS) {
      const maxD = entry.word.length >= 7 ? 2 : 1;
      if (damerauDist(w, entry.word) <= maxD) {
        return { target: entry.target, subTab: entry.subTab };
      }
    }
  }
  return null;
}

export function matchesCommandFuzzy(item: RaCommandCatalogItem, query: string): boolean {
  const q = normalizeClientTypos(query.trim().toLowerCase());
  if (!q) return true;
  const hay = `${item.label} ${item.command} ${item.description} ${item.category}`.toLowerCase();
  if (hay.includes(q)) return true;
  const qTokens = q.split(/\s+/).filter(w => w.length >= 3);
  const hTokens = hay.replace(/[^\w\s]/g, ' ').split(/\s+/).filter(w => w.length >= 3);
  return (
    qTokens.length > 0 &&
    qTokens.every(qt =>
      hTokens.some(ht => ht.includes(qt) || (qt.length >= 4 && damerauDist(qt, ht) <= 1))
    )
  );
}

function resolveColorHex(raw: string): string | null {
  const clean = normalizeClientTypos(raw).trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(clean)) return clean;
  if (/^#[0-9a-f]{3}$/i.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) return `#${clean}`;
  for (const [name, hex] of Object.entries(COLOR_NAME_MAP)) {
    if (clean === name || clean.includes(name)) return hex;
  }
  for (const word of clean.split(/\s+/)) {
    if (word.length < 4) continue;
    for (const [name, hex] of Object.entries(COLOR_NAME_MAP)) {
      if (name.length >= 4 && damerauDist(word, name) <= 1) return hex;
    }
  }
  return null;
}

function parseSingleSegment(segment: string): RaCommandAction | null {
  const rawTrimmed = segment.trim();
  if (!rawTrimmed) return null;

  const isSlash = rawTrimmed.startsWith('/');
  const rawBody = isSlash ? rawTrimmed.slice(1).trim() : rawTrimmed;
  const trimmed = normalizeClientTypos(rawTrimmed);
  const body = normalizeClientTypos(rawBody);
  const lower = body.toLowerCase();

  if (lower === 'new' || lower === 'new chat' || lower === 'clear chat') {
    return { type: 'new_chat' };
  }
  if (lower === 'save' || lower === 'save state' || lower === 'save checkpoint' || lower === 'checkpoint') {
    return { type: 'save_checkpoint' };
  }
  if (lower === 'voice' || lower === 'voice mode' || lower === 'open voice' || lower === 'start voice' || lower === 'listen') {
    return { type: 'open_voice' };
  }
  if (lower === 'credits' || lower === 'monetize' || lower === 'open credits' || lower === 'top up') {
    return { type: 'open_credits' };
  }
  if (lower === 'signin' || lower === 'sign in' || lower === 'login' || lower === 'admin' || lower === 'open sign in') {
    return { type: 'open_auth' };
  }
  if (lower === 'sidebar' || lower === 'toggle sidebar' || lower === 'open sidebar' || lower === 'close sidebar') {
    return { type: 'toggle_sidebar' };
  }
  if (
    /^(?:publish(?:\s+(?:the|my))?\s+book|publish|export\s+(?:book|ebook|e-book|epub|pdf)|make\s+(?:an?\s+)?(?:ebook|e-book|pdf)|turn\s+(?:it|book|the\s+book)\s+into\s+(?:an?\s+)?(?:electronic\s+book|ebook|e-book|pdf))$/i.test(
      lower
    )
  ) {
    const format: 'modal' | 'epub' | 'pdf' = /\bpdf\b/i.test(lower)
      ? 'pdf'
      : /\b(epub|ebook|e-book|electronic\s+book)\b/i.test(lower)
        ? 'epub'
        : 'modal';
    return { type: 'publish_book', format };
  }
  const illustrateMatch = lower.match(
    /^(?:make\s+pictures(?:\s+for)?|illustrate)(?:\s+(?:the\s+)?(?:book|chapters?|chapter\s+(\d+)))?$/i
  );
  if (illustrateMatch) {
    return {
      type: 'illustrate_book',
      chapterNumber: illustrateMatch[1] ? Number(illustrateMatch[1]) : undefined,
    };
  }

  if (isSlash) {
    const spaceIdx = body.indexOf(' ');
    const cmd = (spaceIdx === -1 ? body : body.slice(0, spaceIdx)).toLowerCase();
    const arg = spaceIdx === -1 ? '' : body.slice(spaceIdx + 1).trim();

    if (cmd === 'syncphone' || cmd === 'phonesync') {
      return { type: 'push_phone_update', prompt: arg || undefined };
    }
    if (cmd === 'color' || cmd === 'theme') {
      const hex = resolveColorHex(arg);
      if (hex) return { type: 'set_theme_color', value: hex };
    }
    if (cmd === 'remember' || cmd === 'memory' || cmd === 'note') {
      if (arg) return { type: 'add_memory', value: arg };
      return { type: 'navigate_tab', target: 'mind', subTab: 'memories' };
    }
    if (cmd === 'saga' || cmd === 'bible' || cmd === 'book') {
      const sub = /faction|seven|eight/i.test(arg)
        ? 'factions'
        : /visual|pose|portrait/i.test(arg)
        ? 'visualizer'
        : /read|chapter/i.test(arg)
        ? 'reader'
        : /draft|write|verse/i.test(arg)
        ? 'drafter'
        : 'codex';
      return { type: 'navigate_tab', target: 'saga', subTab: sub };
    }
    if (cmd === 'architect' || cmd === 'self-update') {
      return arg
        ? { type: 'open_architect', prompt: arg }
        : { type: 'navigate_tab', target: 'architect' };
    }
    if (cmd === 'open' || cmd === 'go' || cmd === 'tab') {
      for (const [rx, tabId, subTab] of TAB_ALIASES) {
        if (rx.test(arg)) return { type: 'navigate_tab', target: tabId, subTab };
      }
    }
    for (const [rx, tabId, subTab] of TAB_ALIASES) {
      if (rx.test(body)) return { type: 'navigate_tab', target: tabId, subTab };
    }
  }

  if (/^(?:sync|update|push)\s+(?:the\s+)?app\s+from\s+(?:my\s+)?phone$/i.test(body) || /^sync\s+from\s+phone$/i.test(body)) {
    return { type: 'push_phone_update' };
  }

  const colorMatch = body.match(
    /^(?:(?:change|set|make|switch)\s+(?:(?:zaric|ra)(?:'s)?\s+)?(?:symbol\s+|accent\s+|theme\s+)*color(?:\s+to)?|color)\s+(.+)$/i
  );
  if (colorMatch) {
    const hex = resolveColorHex(colorMatch[1]);
    if (hex) return { type: 'set_theme_color', value: hex };
  }

  const memMatch = body.match(/^remember(?:\s+that|\s*:\s*|\s+this\s*:?)?\s+(.{3,})$/i);
  if (memMatch) {
    return { type: 'add_memory', value: memMatch[1].trim() };
  }

  const navMatch = body.match(/^(?:open|launch|start|run|go\s+to|switch\s+to|show)\s+(?:the\s+)?(.+)$/i);
  const candidate = navMatch ? navMatch[1].trim() : isSlash ? body : '';
  if (candidate) {
    for (const [rx, tabId, subTab] of TAB_ALIASES) {
      if (rx.test(candidate)) return { type: 'navigate_tab', target: tabId, subTab };
    }
    const fuzzyNav = fuzzyResolveTab(candidate);
    if (fuzzyNav) return { type: 'navigate_tab', target: fuzzyNav.target, subTab: fuzzyNav.subTab };
  }

  for (const [rx, tabId, subTab] of TAB_ALIASES) {
    if (rx.test(body)) return { type: 'navigate_tab', target: tabId, subTab };
  }
  if (!body.includes(' ')) {
    const fuzzySingle = fuzzyResolveTab(body);
    if (fuzzySingle) return { type: 'navigate_tab', target: fuzzySingle.target, subTab: fuzzySingle.subTab };
  }

  return null;
}

export function tryParseLocalCommands(rawInput: string): RaCommandAction[] | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const parts = trimmed
    .split(/\s*(?:;|&&|\band\s+then\b|\bthen\b)\s*/i)
    .flatMap(p => {
      const andSplit = p.split(/\s+\band\b\s+/i);
      if (andSplit.length > 1 && andSplit.every(sub => parseSingleSegment(sub) !== null)) {
        return andSplit;
      }
      return [p];
    });

  const parsed: RaCommandAction[] = [];
  for (const part of parts) {
    const act = parseSingleSegment(part);
    if (!act) return null;
    parsed.push(act);
  }
  return parsed.length > 0 ? parsed : null;
}

export function tryParseChatControlCommand(rawInput: string): RaCommandAction[] | null {
  const trimmed = normalizeClientTypos(rawInput.trim());
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return tryParseLocalCommands(trimmed);
  }
  const hasExplicitActionLead =
    /^(?:open|launch|start|run|go\s+to|switch\s+to|show|change|set|make|remember|sync|update|push|publish|export|illustrate|turn\s+(?:it|the\s+book|book)\s+into|save\s+checkpoint|save\s+state|new\s+chat|voice\s+mode|toggle\s+sidebar)\b/i.test(
      trimmed
    );
  if (!hasExplicitActionLead) return null;
  return tryParseLocalCommands(trimmed);
}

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
    label: 'Open Zaric Brain Cortex',
    command: 'open brain',
    category: 'Navigation',
    description: 'Inspect Zaric’s 11-region computerized human brain, topic locks, and cognitive traces',
  },
  {
    id: 'cmd-ios',
    label: 'Open Phone & Self-Sync',
    command: 'open ios',
    category: 'Navigation',
    description: 'Configure iPhone profile, Siri voice, and phone-to-app auto-updates',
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
  [/^(drafter|scene\s+drafter|write|free\s+verse|outline)$/i, 'saga', 'drafter'],
  [/^(mind(\s*&\s*memory)?)$/i, 'mind', 'memories'],
  [/^(brain(\s+cortex)?|cortex|human\s+brain)$/i, 'mind', 'brain'],
  [/^(memory\s+vault|memories|vault|memory)$/i, 'mind', 'memories'],
  [/^(identity(\s+core)?|persona|personality)$/i, 'mind', 'identity'],
  [/^(phone\s*(&\s*)?(self[- ]?)?sync|sync(\s*phone)?|iphone(\s*&\s*siri)?|siri|ios(\s+studio)?)$/i, 'ios'],
  [/^(zaric\s+self[- ]?update(\s+forge)?|self[- ]?update(\s+forge)?|self[- ]?mod|architect|domains?|clouds?)$/i, 'architect'],
  [/^(system(\s*&\s*security)?|settings?)$/i, 'system', 'security'],
  [/^(privacy(\s*&\s*security)?|security|sovereign(\s+lock)?|lock)$/i, 'system', 'security'],
  [/^(models?(\s*&\s*keys)?|providers?|model\s+connections?|api\s+keys?)$/i, 'system', 'providers'],
];

function resolveColorHex(raw: string): string | null {
  const clean = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(clean)) return clean;
  if (/^#[0-9a-f]{3}$/i.test(clean)) {
    return `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) return `#${clean}`;
  for (const [name, hex] of Object.entries(COLOR_NAME_MAP)) {
    if (clean === name || clean.includes(name)) return hex;
  }
  return null;
}

function parseSingleSegment(segment: string): RaCommandAction | null {
  const trimmed = segment.trim();
  if (!trimmed) return null;

  const isSlash = trimmed.startsWith('/');
  const body = isSlash ? trimmed.slice(1).trim() : trimmed;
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
  }

  for (const [rx, tabId, subTab] of TAB_ALIASES) {
    if (rx.test(body)) return { type: 'navigate_tab', target: tabId, subTab };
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
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return tryParseLocalCommands(trimmed);
  }
  const hasExplicitActionLead =
    /^(?:open|launch|start|run|go\s+to|switch\s+to|show|change|set|make|remember|sync|update|push|save\s+checkpoint|save\s+state|new\s+chat|voice\s+mode|toggle\s+sidebar)\b/i.test(
      trimmed
    );
  if (!hasExplicitActionLead) return null;
  return tryParseLocalCommands(trimmed);
}

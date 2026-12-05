/**
 * Shared server-side fuzzy & typo-tolerant matching utilities.
 * Helps Zaric understand misspellings, swapped letters, dropped vowels,
 * and mobile voice-to-text slips across search intent, brain routing, and memory retrieval.
 */

const COMMON_TYPO_MAP: Record<string, string> = {
  teh: 'the',
  hte: 'the',
  adn: 'and',
  nad: 'and',
  yuo: 'you',
  yuor: 'your',
  im: "i'm",
  helo: 'hello',
  helllo: 'hello',
  heyy: 'hey',
  hii: 'hi',
  wht: 'what',
  waht: 'what',
  whta: 'what',
  whats: "what's",
  whtas: "what's",
  whos: "who's",
  whre: 'where',
  wher: 'where',
  whne: 'when',
  wehn: 'when',
  hw: 'how',
  hwo: 'how',
  seacrh: 'search',
  serach: 'search',
  serch: 'search',
  saerch: 'search',
  gogle: 'google',
  googel: 'google',
  wether: 'weather',
  wheather: 'weather',
  waether: 'weather',
  forcast: 'forecast',
  forecst: 'forecast',
  temprature: 'temperature',
  temperture: 'temperature',
  latset: 'latest',
  ltest: 'latest',
  neews: 'news',
  nwes: 'news',
  tomorow: 'tomorrow',
  tommorrow: 'tomorrow',
  todya: 'today',
  toady: 'today',
  yestrday: 'yesterday',
  curnt: 'current',
  curent: 'current',
  updaet: 'update',
  updat: 'update',
  missisipi: 'mississippi',
  mississipi: 'mississippi',
  misisipi: 'mississippi',
  omaa: 'oma',
  hazlehurst: 'hazlehurst',
  poerty: 'poetry',
  potry: 'poetry',
  peotry: 'poetry',
  pome: 'poem',
  peom: 'poem',
  lrics: 'lyrics',
  lyrcs: 'lyrics',
  lyrcis: 'lyrics',
  lirics: 'lyrics',
  chpater: 'chapter',
  chaptr: 'chapter',
  novle: 'novel',
  wrte: 'write',
  wriet: 'write',
  wirte: 'write',
  stroy: 'story',
  sotry: 'story',
  boko: 'book',
  studdy: 'study',
  studey: 'study',
  stdy: 'study',
  detcted: 'detected',
  detectd: 'detected',
  scannr: 'scanner',
  scaned: 'scanned',
  scann: 'scan',
  humna: 'human',
  humn: 'human',
  zarick: 'zaric',
  zarc: 'zaric',
  marinia: 'marina',
  malaki: 'malakai',
  ferothyn: 'ferrothyn',
  remmber: 'remember',
  rember: 'remember',
  remeber: 'remember',
  politican: 'politician',
  poltics: 'politics',
  campain: 'campaign',
  busines: 'business',
  bussiness: 'business',
  leaderhsip: 'leadership',
  leadrship: 'leadership',
  histry: 'history',
  histroy: 'history',
};

export function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return Math.abs(m - n);

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

export function normalizeMistypedText(input: string): string {
  return (input || '')
    .split(/(\s+)/)
    .map(part => {
      if (!part || /^\s+$/.test(part)) return part;
      const lower = part.toLowerCase();
      const stripped = lower.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
      const replacement = COMMON_TYPO_MAP[stripped];
      if (!replacement) return part;
      const prefix = part.slice(0, part.toLowerCase().indexOf(stripped));
      const suffix = part.slice(part.toLowerCase().indexOf(stripped) + stripped.length);
      return `${prefix}${replacement}${suffix}`;
    })
    .join('');
}

export function tokenizeNormalized(input: string): string[] {
  return normalizeMistypedText(input)
    .toLowerCase()
    .replace(/[^\w\s'-]/g, ' ')
    .split(/\s+/)
    .map(w => w.replace(/^['-]+|['-]+$/g, ''))
    .filter(Boolean);
}

export function isFuzzyTokenMatch(token: string, target: string): boolean {
  if (!token || !target) return false;
  if (token === target) return true;
  if (token.length < 4 || target.length < 4) return false;
  const maxDist = Math.min(token.length, target.length) >= 7 ? 2 : 1;
  return damerauLevenshtein(token, target) <= maxDist;
}

export function fuzzyContainsAnyKeyword(tokens: string[], targets: readonly string[]): boolean {
  for (const tok of tokens) {
    if (tok.length < 3) continue;
    for (const tgt of targets) {
      if (tok === tgt || isFuzzyTokenMatch(tok, tgt)) {
        return true;
      }
    }
  }
  return false;
}

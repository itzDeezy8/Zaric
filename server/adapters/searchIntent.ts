import {
  fuzzyContainsAnyKeyword,
  normalizeMistypedText,
  tokenizeNormalized,
} from '../fuzzy.ts';

const FUZZY_SEARCH_ACTION_KEYWORDS = ['search', 'google', 'browse', 'online'] as const;
const FUZZY_REALTIME_KEYWORDS = [
  'latest',
  'today',
  'tonight',
  'yesterday',
  'current',
  'currently',
  'recent',
  'recently',
  'update',
  'updates',
  'breaking',
  'weather',
  'forecast',
  'temperature',
  'price',
  'stock',
  'crypto',
  'bitcoin',
  'scores',
  'standings',
  'schedule',
  'election',
  'results',
  'released',
  'announced',
  'happened',
  'population',
  'statistics',
  'studies',
  'report',
] as const;

/**
 * Determines whether a user message actually requires live web search grounding.
 * Supports typo-normalized detection so misspellings like "wether", "latset", or "seacrh"
 * still trigger live web search accurately while mistyped greetings ("helo") skip web search.
 */
export function shouldPerformWebSearch(message: string, searchEnabled: boolean): boolean {
  if (!searchEnabled) return false;

  const trimmed = message.trim();
  if (!trimmed) return false;

  const repaired = normalizeMistypedText(trimmed);
  const lower = repaired.toLowerCase();
  const tokens = tokenizeNormalized(trimmed);

  // 1. Always search if message includes explicit URLs
  if (/https?:\/\/[^\s]+/i.test(trimmed)) {
    return true;
  }

  // 2. Always search if user explicitly asks to search, google, look up, or browse
  if (
    /^(can you\s+|please\s+|hey ra\s+|ra\s+|hey zaric\s+|zaric\s+)?(search|google|look up|browse|find online|check online|check the web|search the web|search all sites|web search)\b/i.test(lower) ||
    /\b(search the web|search online|search google|look it up|look that up|find all facts|fact check)\b/i.test(lower) ||
    (tokens.length <= 8 && fuzzyContainsAnyKeyword(tokens, FUZZY_SEARCH_ACTION_KEYWORDS))
  ) {
    return true;
  }

  // 3. Never search for greetings, conversational pleasantries, voice checks, or short banter
  const normalized = lower
    .replace(/[^\w\s']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const greetingOrBanterRegex =
    /^(hi|hello|hey|yo|sup|howdy|greetings|good morning|good afternoon|good evening|good night|what's up|whats up|wassup|how are you|how're you|how you doing|how are you doing|how is it going|how's it going|how are things|nice to meet you|who are you|what are you|what's your name|whats your name|what can you do|can you hear me|testing|test|mic check|hello speaking|hi ra|hey ra|hello ra|hi zaric|hey zaric|hello zaric|ok|okay|cool|awesome|great|nice|thanks|thank you|thank you so much|got it|sounds good|makes sense|bye|goodbye|see you|lol|haha|yes|no|yeah|nah|sure|alright)(\s+(ra|zaric|there|today|everyone|bro|man|friend|bot|ai|assistant|please))?$/i;

  if (greetingOrBanterRegex.test(normalized)) {
    return false;
  }

  // Strip a leading greeting like "hello, " or "hey ra " and check if what remains is also empty/casual
  const withoutLeadingGreeting = normalized
    .replace(/^(hi|hello|hey|yo|good morning|good afternoon|good evening)\s+((?:ra|zaric)\s+)?/i, '')
    .trim();

  if (
    withoutLeadingGreeting &&
    /^(how are you|how are you doing|how you doing|what's up|whats up|how's it going|how is it going|can you hear me|i'm speaking|im speaking|speaking|just saying hi|just checking in)(\s+today)?$/i.test(withoutLeadingGreeting)
  ) {
    return false;
  }

  // 4. Never search for pure creative writing, jokes, riddles, math, or pure code generation
  if (
    /\b(tell me a joke|tell a joke|make me laugh|write a poem|write a story|bedtime story|tell a story|tell me a riddle)\b/i.test(lower) ||
    /^(what is|calculate|solve|compute)?\s*[0-9\s.+\-*/^%()=]+$/i.test(lower) ||
    /\b(write|create|generate|refactor|debug)\b.*\b(python|typescript|javascript|react|html|css|sql|code|function|script|component)\b/i.test(lower)
  ) {
    return false;
  }

  // 5. Trigger web search for real-time, current events, news, weather, prices, scores, dates, or factual lookups
  const realTimeOrFactSignals =
    /\b(latest|news|today|tonight|yesterday|this week|this month|this year|current|currently|right now|recent|recently|update|updates|breaking|weather|forecast|temperature|price|cost|stock|crypto|bitcoin|score|scores|standings|schedule|election|results|release date|released|announced|happened|population|statistics|stats|study|studies|report|who won|who is the|who are the|when did|when is|where is|what happened|how much does|how many people|2024|2025|2026|2027)\b/i;

  if (realTimeOrFactSignals.test(lower) || fuzzyContainsAnyKeyword(tokens, FUZZY_REALTIME_KEYWORDS)) {
    return true;
  }

  // 6. General informational "what is / who is / why / how does" questions (excluding personal/conversational ones)
  if (
    trimmed.length >= 16 &&
    /^(what is|what are|who is|who was|where is|when was|how many|how tall|how far|is there|are there|does )\b/i.test(lower) &&
    !/\b(you|your|my|me|i|we|us|our)\b/i.test(lower)
  ) {
    return true;
  }

  return false;
}

import type { MemoryItem } from './types.ts';
import { db } from './db.ts';
import { isFuzzyTokenMatch, normalizeMistypedText } from './fuzzy.ts';

export interface RetrievedMemoryResult {
  suppliedMemories: MemoryItem[];
  formattedContextText: string;
  totalAvailableApproved: number;
}

export interface MemoryRetrievalOptions {
  allowUnmatchedPinned?: boolean;
  allowLoreMemories?: boolean;
  minTokenOverlap?: number;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had', 'her', 'was', 'one',
  'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how', 'man', 'new', 'now', 'old', 'see',
  'two', 'way', 'who', 'did', 'its', 'let', 'put', 'say', 'she', 'too', 'use', 'that', 'this',
  'with', 'have', 'from', 'they', 'will', 'would', 'there', 'their', 'what', 'about', 'which',
  'when', 'make', 'like', 'time', 'just', 'know', 'take', 'into', 'year', 'your', 'good', 'some',
  'could', 'them', 'than', 'then', 'look', 'only', 'come', 'over', 'think', 'also', 'back',
  'after', 'work', 'first', 'well', 'even', 'want', 'because', 'these', 'give', 'most', 'tell',
  'does', 'please', 'need', 'really', 'actually', 'right', 'mean', 'thing', 'things', 'talk',
]);

const LORE_MEMORY_PATTERN =
  /\b(sub-?persona|game world|main pc|ferrothyn|marina|malakai|solene|kael|ra-sekhem|malzareth|vaelira|igniss|terran|chronoveth|vexa|drayce|morrik|fennik|corbin|nyx|time demon|time realm|divine realm|five points|mississippi)\b/i;

export class MemoryRetriever {
  /**
   * Retrieves relevant user-approved memories within a context budget.
   * Uses pattern separation plus fuzzy token similarity so mistyped words still match memories.
   */
  public static retrieveRelevantMemories(
    userQuery: string,
    recentContext: string = '',
    budgetLimit: number = 6,
    options: MemoryRetrievalOptions = {}
  ): RetrievedMemoryResult {
    const allApproved = db.getMemories({ approvedOnly: true });
    if (allApproved.length === 0) {
      return {
        suppliedMemories: [],
        formattedContextText: '',
        totalAvailableApproved: 0,
      };
    }

    const allowUnmatchedPinned = options.allowUnmatchedPinned ?? false;
    const allowLoreMemories = options.allowLoreMemories ?? true;
    const minTokenOverlap = options.minTokenOverlap ?? 1;

    // Prioritize current query tokens; normalize common typos first
    const queryTokens = new Set(
      normalizeMistypedText(userQuery || '')
        .toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2 && !STOPWORDS.has(w))
    );

    const recentTokens = new Set(
      normalizeMistypedText(recentContext || '')
        .toLowerCase()
        .replace(/[^\w\s]/g, ' ')
        .split(/\s+/)
        .filter(w => w.length > 2 && !STOPWORDS.has(w))
    );

    const scored = allApproved
      .map(mem => {
        const memText = `${mem.content} ${mem.tags.join(' ')} ${mem.source}`;
        const isLoreMemory = LORE_MEMORY_PATTERN.test(memText);

        // If Hippocampus says character lore is isolated on this turn, skip purely character-world memories unless directly queried
        const memTokens = new Set(
          memText
            .toLowerCase()
            .replace(/[^\w\s]/g, ' ')
            .split(/\s+/)
            .filter(w => w.length > 2 && !STOPWORDS.has(w))
        );
        const memTokenList = Array.from(memTokens);

        let directOverlap = 0;
        for (const token of queryTokens) {
          if (memTokens.has(token)) {
            directOverlap += 1;
          } else if (token.length >= 4 && memTokenList.some(mt => isFuzzyTokenMatch(token, mt))) {
            directOverlap += 0.9;
          }
        }

        let contextOverlap = 0;
        for (const token of recentTokens) {
          if (memTokens.has(token)) {
            contextOverlap += 1;
          } else if (token.length >= 4 && memTokenList.some(mt => isFuzzyTokenMatch(token, mt))) {
            contextOverlap += 0.75;
          }
        }

        if (!allowLoreMemories && isLoreMemory && directOverlap === 0) {
          return { mem, score: -1, directOverlap };
        }

        const totalOverlap = directOverlap * 2 + contextOverlap;
        if (directOverlap < minTokenOverlap && !(mem.pinned && allowUnmatchedPinned) && contextOverlap < 2) {
          return { mem, score: -1, directOverlap };
        }

        let score = totalOverlap * 12;
        if (mem.pinned) score += directOverlap > 0 ? 40 : 12;
        score += (mem.importance || 3) * 1.5;

        if (mem.category === 'user_fact') score += 4;
        if (mem.category === 'project_decision') score += 3.5;
        if (mem.category === 'idea') score += 2.5;
        if (mem.category === 'verified_research') score += 2;
        if (mem.category === 'inference') score += 1;

        if (mem.sourceType === 'user_statement') score += 3;
        if (mem.sourceType === 'verified_research') score += 2.5;

        return { mem, score, directOverlap };
      })
      .filter(entry => entry.score > 0);

    scored.sort((a, b) => b.score - a.score);
    const selected = scored.slice(0, budgetLimit).map(s => s.mem);

    const lines = selected.map((m, idx) => {
      const catLabel = m.category.toUpperCase().replace('_', ' ');
      const sourceLabel = m.sourceType === 'user_statement' ? 'USER DIRECT' : m.sourceType.toUpperCase();
      const pinPrefix = m.pinned ? 'PINNED · ' : '';
      return `[${idx + 1}] [${pinPrefix}${catLabel} · ${sourceLabel}] (Source: ${m.source})
Content: ${m.content}`;
    });

    return {
      suppliedMemories: selected,
      formattedContextText: lines.join('\n\n'),
      totalAvailableApproved: allApproved.length,
    };
  }
}


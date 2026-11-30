import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db } from './db.ts';
import type { MemoryCategory } from './types.ts';

interface LearnedMemoryCandidate {
  category: MemoryCategory;
  content: string;
  importance: number;
}

function normalizeForDedupe(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDuplicateMemory(candidateContent: string, existingContents: string[]): boolean {
  const normCandidate = normalizeForDedupe(candidateContent);
  if (normCandidate.length < 12) return true;

  const candidateWords = new Set(normCandidate.split(' ').filter(w => w.length > 3));

  for (const existing of existingContents) {
    const normExisting = normalizeForDedupe(existing);
    if (!normExisting) continue;
    if (normExisting === normCandidate) return true;
    if (normExisting.includes(normCandidate) || normCandidate.includes(normExisting)) return true;

    if (candidateWords.size >= 4) {
      const existingWords = new Set(normExisting.split(' ').filter(w => w.length > 3));
      let overlap = 0;
      for (const word of candidateWords) {
        if (existingWords.has(word)) overlap++;
      }
      if (overlap / candidateWords.size >= 0.72) {
        return true;
      }
    }
  }
  return false;
}

async function extractDurableMemories(
  userMessage: string,
  assistantMessage: string
): Promise<LearnedMemoryCandidate[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return [];

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });

  const prompt = [
    'Analyze this conversation exchange and decide if the user revealed any genuinely durable, long-term personal fact, preference, ongoing goal, creative vision, or key decision worth remembering in future conversations.',
    'Return ONLY 0 to 2 concise, self-contained third-person statements. Return an empty array [] for casual small talk, greetings, one-off factual questions, or ephemeral remarks.',
    '',
    `User said: ${userMessage.slice(0, 1200)}`,
    `Ra replied: ${assistantMessage.slice(0, 800)}`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      systemInstruction:
        'You are a careful long-term memory curator for an AI companion named Ra. Extract only durable facts, preferences, core ideas, or decisions stated by the user. Never invent facts and never summarize one-off trivia queries.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            category: {
              type: Type.STRING,
              description: 'One of: user_fact, idea, project_decision',
            },
            content: {
              type: Type.STRING,
              description: 'A clear, standalone sentence describing what to remember.',
            },
            importance: {
              type: Type.INTEGER,
              description: '1 to 5 importance rating (3 = useful preference, 5 = core life/project goal).',
            },
          },
          required: ['category', 'content', 'importance'],
        },
      },
    },
  });

  const rawText = (response.text || '[]').trim();
  const parsed = JSON.parse(rawText);
  if (!Array.isArray(parsed)) return [];

  const allowedCategories: MemoryCategory[] = ['user_fact', 'idea', 'project_decision'];
  return parsed
    .filter(
      (item: any) =>
        item &&
        typeof item.content === 'string' &&
        item.content.trim().length >= 14 &&
        item.content.trim().length <= 320
    )
    .slice(0, 2)
    .map((item: any) => ({
      category: allowedCategories.includes(item.category) ? item.category : 'user_fact',
      content: item.content.trim(),
      importance:
        typeof item.importance === 'number'
          ? Math.max(2, Math.min(5, Math.round(item.importance)))
          : 3,
    }));
}

/**
 * Non-blocking post-turn learner so Ra automatically grows and adapts
 * from normal conversations without adding latency to chat or voice replies.
 */
export function scheduleAutoLearnFromTurn(params: {
  userMessage: string;
  assistantMessage: string;
  sessionTitle?: string;
}): void {
  const cleanUser = (params.userMessage || '').trim();
  if (cleanUser.length < 24) return;
  if (!process.env.GEMINI_API_KEY) return;

  setImmediate(async () => {
    try {
      const candidates = await extractDurableMemories(cleanUser, params.assistantMessage || '');
      if (!candidates.length) return;

      const existingContents = db.getMemories().map(m => m.content);
      for (const item of candidates) {
        if (isDuplicateMemory(item.content, existingContents)) continue;
        db.addMemory({
          category: item.category,
          content: item.content,
          source: params.sessionTitle
            ? `Learned from "${params.sessionTitle}"`
            : 'Learned in conversation',
          sourceType: 'model_suggestion',
          approved: true,
          tags: ['auto-learned', item.category],
          importance: item.importance,
        });
        existingContents.push(item.content);
      }
    } catch {
      // Background learning must never disrupt user chat or voice turns
    }
  });
}

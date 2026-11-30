import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { db } from './db.ts';
import { CreativeWritingEngine } from './creative.ts';
import {
  DEFAULT_CHARACTER_ANCHORS,
  BOOK_ONE_SEED_CHAPTERS,
} from './book_series_seed.ts';
import type {
  BookIllustrationSlot,
  BookSeriesChapter,
  BookSeriesState,
  BookUniverseCategory,
  BookUniverseEntry,
  CharacterVisualAnchor,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BOOK_SERIES_FILE = path.join(DATA_DIR, 'book_series.json');
export const BOOK_ART_DIR = path.join(DATA_DIR, 'book_art');
const SEED_ASSETS_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');

const SEED_PORTRAIT_COPIES: Array<{ srcFile: string; destFile: string }> = [
  { srcFile: 'zaric_storm_hero_1795987764243.jpg', destFile: 'anchor_zaric.jpg' },
  { srcFile: 'marina_water_elf_1795987764857.jpg', destFile: 'anchor_marina.jpg' },
  { srcFile: 'malakai_time_rift_1795987764847.jpg', destFile: 'anchor_malakai.jpg' },
  { srcFile: 'ferrothyn_iron_dragon_1795987764872.jpg', destFile: 'anchor_ferrothyn.jpg' },
];

const WORDS_PER_BOOK_PAGE = 280;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function paginateChapterText(
  content: string,
  wordsPerPage: number = WORDS_PER_BOOK_PAGE
): { pages: Array<{ pageNumber: number; text: string }>; wordCount: number; pageCount: number } {
  const clean = (content || '').trim();
  if (!clean) {
    return { pages: [], wordCount: 0, pageCount: 0 };
  }

  // Respect explicit author ---PAGE--- dividers when present
  const explicitChunks = clean
    .split(/\n\s*---PAGE---\s*\n/i)
    .map(c => c.trim())
    .filter(Boolean);
  let rawWordTotal = 0;

  if (explicitChunks.length > 1) {
    const pages = explicitChunks.map((text, idx) => {
      rawWordTotal += text.split(/\s+/).filter(Boolean).length;
      return { pageNumber: idx + 1, text };
    });
    return { pages, wordCount: rawWordTotal, pageCount: pages.length };
  }

  const paragraphs = clean.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const pages: Array<{ pageNumber: number; text: string }> = [];
  let buffer: string[] = [];
  let bufferWords = 0;

  for (const para of paragraphs) {
    const wCount = para.split(/\s+/).filter(Boolean).length;
    rawWordTotal += wCount;
    if (buffer.length > 0 && bufferWords + wCount > wordsPerPage) {
      pages.push({
        pageNumber: pages.length + 1,
        text: buffer.join('\n\n'),
      });
      buffer = [para];
      bufferWords = wCount;
    } else {
      buffer.push(para);
      bufferWords += wCount;
    }
  }

  if (buffer.length > 0) {
    pages.push({
      pageNumber: pages.length + 1,
      text: buffer.join('\n\n'),
    });
  }

  return {
    pages,
    wordCount: rawWordTotal,
    pageCount: Math.max(1, pages.length),
  };
}

function getDefaultBookSeriesState(): BookSeriesState {
  const now = new Date().toISOString();

  const seededChapters: BookSeriesChapter[] = BOOK_ONE_SEED_CHAPTERS.map(ch => {
    const p = paginateChapterText(ch.content);
    return {
      id: `chapter-${ch.bookNumber}-${ch.chapterNumber}`,
      bookNumber: ch.bookNumber,
      chapterNumber: ch.chapterNumber,
      title: ch.title,
      partLabel: ch.partLabel,
      povCharacter: ch.povCharacter,
      content: ch.content,
      wordCount: p.wordCount,
      pageCount: p.pageCount,
      voiceLearned: true,
      illustrations: [],
      createdAt: now,
      updatedAt: now,
    };
  });

  return {
    version: 2,
    seriesTitle: 'Where Lightning Learns to Stay Saga',
    currentBookTitle: 'Book One: Where Lightning Learns to Stay',
    seriesPremise:
      'Grounded in rural Mississippi faith, family loyalty, and hard streets where cracks between the Divine Realm and Time Realm pull unscripted lightning, ancient elves, and mythologies onto the same block.',
    artStyleGuide:
      'Atmospheric cinematic painterly graphic novel illustration, rich shadow lighting, rural Southern realism blended with crackling galaxy-purple stormlight and mythic scale, expressive faces, zero text overlays inside artwork.',
    artEveryNPages: 2,
    updatedAt: now,
    chapters: seededChapters,
    characterAnchors: DEFAULT_CHARACTER_ANCHORS.map(a => ({ ...a })),
    universe: [
      {
        id: 'uni-divine-realm',
        category: 'realm',
        name: 'The Divine Realm',
        summary: 'Plane of the pantheon and Ra-Sekhem, the fractured Storm-aspect of Ra.',
        details:
          'Connected to Earth by ancient war-rifts. Ra-Sekhem communicates personally and sparingly, leaving real moral agency with Zaric.',
        tags: ['realm', 'ra-sekhem', 'divine'],
        updatedAt: now,
      },
      {
        id: 'uni-time-realm',
        category: 'realm',
        name: 'The Time Realm',
        summary: 'Dimension outside linear time ruled by Malzareth.',
        details:
          'Source of Time Demons and Malakai’s true heritage; warps causality around rifts and powers Chronoveth’s flicker.',
        tags: ['realm', 'malzareth', 'time-demons'],
        updatedAt: now,
      },
      {
        id: 'uni-mercy-row',
        category: 'location',
        name: 'Mercy Row (Rural Mississippi)',
        summary: 'Black and mixed farming community by day, hard streets after dark.',
        details:
          'Where church hymns, porch lights, red clay, and family loyalty anchor the human stakes even as cosmic rifts tear open nearby.',
        tags: ['earth', 'setting', 'home'],
        updatedAt: now,
      },
      {
        id: 'uni-storm-forge',
        category: 'magic_system',
        name: 'Storm & Conductive Forge Bond',
        summary: 'Galaxy-purple lightning disciplined through Ferrothyn’s forged iron rods.',
        details:
          'Progresses from raw lightning speed to palm discharges, conductive weapon channeling, storm command, and living lightning.',
        tags: ['lightning', 'ferrothyn', 'magic'],
        updatedAt: now,
      },
      {
        id: 'uni-the-seven',
        category: 'faction',
        name: 'The Seven',
        summary: 'Solene’s celebrated elemental strike team and public face of Earth’s defense.',
        details:
          'Seven chosen elemental champions including Solene (Light), Igniss (Fire), Terran (Earth), Gale (Wind), and Kael (Shadow) with panther Umbros.',
        tags: ['faction', 'the-seven', 'solene'],
        updatedAt: now,
      },
      {
        id: 'uni-malakais-crew',
        category: 'faction',
        name: 'Malakai’s Crew',
        summary: 'Five street-forged specialists operating outside institutional rules.',
        details:
          'Led quietly by Malakai alongside Vexa (Venom/Tactician), Drayce (Ice), Morrik (Rock), Fennik (Glass), and Corbin (Ash/Null).',
        tags: ['faction', 'malakai', 'crew'],
        updatedAt: now,
      },
    ],
  };
}

class BookSeriesManager {
  private state: BookSeriesState;

  constructor() {
    this.ensureDirs();
    this.state = this.load();
  }

  private ensureDirs() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(BOOK_ART_DIR)) fs.mkdirSync(BOOK_ART_DIR, { recursive: true });

    for (const entry of SEED_PORTRAIT_COPIES) {
      const destPath = path.join(BOOK_ART_DIR, entry.destFile);
      if (!fs.existsSync(destPath)) {
        const srcPath = path.join(SEED_ASSETS_DIR, entry.srcFile);
        if (fs.existsSync(srcPath)) {
          try {
            fs.copyFileSync(srcPath, destPath);
          } catch {
            // non-fatal copy error
          }
        }
      }
    }
  }

  private mergeDefaultAnchors(existing?: CharacterVisualAnchor[]): CharacterVisualAnchor[] {
    const map = new Map<string, CharacterVisualAnchor>();
    for (const defAnchor of DEFAULT_CHARACTER_ANCHORS) {
      map.set(defAnchor.id, { ...defAnchor });
    }
    if (Array.isArray(existing)) {
      for (const item of existing) {
        if (!item?.id) continue;
        const prev = map.get(item.id);
        map.set(item.id, prev ? { ...prev, ...item } : item);
      }
    }
    return Array.from(map.values());
  }

  private load(): BookSeriesState {
    try {
      if (fs.existsSync(BOOK_SERIES_FILE)) {
        const raw = fs.readFileSync(BOOK_SERIES_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<BookSeriesState>;
        const def = getDefaultBookSeriesState();

        const hasOnlyPlaceholders =
          !Array.isArray(parsed.chapters) ||
          parsed.chapters.length === 0 ||
          parsed.chapters.every(c => (c.content || '').startsWith('Paste or upload Chapter'));

        const chapters = hasOnlyPlaceholders
          ? def.chapters
          : parsed.chapters!.map(ch => {
              const p = paginateChapterText(ch.content || '');
              return {
                ...ch,
                wordCount: ch.wordCount || p.wordCount,
                pageCount: ch.pageCount || p.pageCount,
                illustrations: Array.isArray(ch.illustrations) ? ch.illustrations : [],
              };
            });

        const mergedAnchors = this.mergeDefaultAnchors(parsed.characterAnchors);
        const next: BookSeriesState = {
          ...def,
          ...parsed,
          version: 2,
          chapters,
          universe: Array.isArray(parsed.universe) && parsed.universe.length > 0 ? parsed.universe : def.universe,
          characterAnchors: mergedAnchors,
        };
        if (hasOnlyPlaceholders || !Array.isArray(parsed.characterAnchors)) {
          this.save(next);
        }
        return next;
      }
    } catch (err: any) {
      console.warn('[BookSeriesManager] Load fallback:', err?.message || err);
    }
    const fresh = getDefaultBookSeriesState();
    this.save(fresh);
    return fresh;
  }

  private save(next?: BookSeriesState) {
    if (next) this.state = next;
    this.ensureDirs();
    this.state.updatedAt = new Date().toISOString();
    const tmp = `${BOOK_SERIES_FILE}.tmp.${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf-8');
    fs.renameSync(tmp, BOOK_SERIES_FILE);
  }

  private getAi(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }

  private loadAnchorInlineData(imageUrl?: string): { data: string; mimeType: string } | null {
    if (!imageUrl || typeof imageUrl !== 'string') return null;

    let filePath: string | null = null;
    if (imageUrl.startsWith('/api/book-series/art/')) {
      const filename = path.basename(imageUrl.split('?')[0]);
      if (/^[a-zA-Z0-9._-]+$/.test(filename)) {
        const candidate = path.resolve(BOOK_ART_DIR, filename);
        const safeBase = path.resolve(BOOK_ART_DIR) + path.sep;
        if (candidate.startsWith(safeBase) && fs.existsSync(candidate)) {
          filePath = candidate;
        }
      }
    }

    if (!filePath) return null;
    try {
      const buf = fs.readFileSync(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const mimeType =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      return {
        data: buf.toString('base64'),
        mimeType,
      };
    } catch {
      return null;
    }
  }

  private detectCharactersInText(text: string, fallbackPov?: string): string[] {
    const haystack = (text || '').trim();
    const matched: string[] = [];
    const seen = new Set<string>();

    for (const anchor of this.state.characterAnchors) {
      if (!anchor.characterName) continue;
      const rx = new RegExp(`\\b${escapeRegex(anchor.characterName)}\\b`, 'i');
      if (rx.test(haystack) && !seen.has(anchor.id)) {
        seen.add(anchor.id);
        matched.push(anchor.id);
      }
    }

    if (matched.length === 0 && fallbackPov) {
      const povLower = fallbackPov.toLowerCase();
      const povAnchor = this.state.characterAnchors.find(
        a => a.characterName.toLowerCase() === povLower || a.id === povLower
      );
      if (povAnchor) matched.push(povAnchor.id);
    }

    return matched.slice(0, 5);
  }

  public getState(): BookSeriesState {
    return {
      ...this.state,
      chapters: [...this.state.chapters].sort(
        (a, b) => a.bookNumber - b.bookNumber || a.chapterNumber - b.chapterNumber
      ),
      universe: [...this.state.universe],
      characterAnchors: [...this.state.characterAnchors],
    };
  }

  public updateSeriesMeta(patch: {
    seriesTitle?: string;
    currentBookTitle?: string;
    seriesPremise?: string;
    artStyleGuide?: string;
    artEveryNPages?: number;
  }): BookSeriesState {
    if (typeof patch.seriesTitle === 'string' && patch.seriesTitle.trim()) {
      this.state.seriesTitle = patch.seriesTitle.trim().slice(0, 140);
    }
    if (typeof patch.currentBookTitle === 'string' && patch.currentBookTitle.trim()) {
      this.state.currentBookTitle = patch.currentBookTitle.trim().slice(0, 160);
    }
    if (typeof patch.seriesPremise === 'string') {
      this.state.seriesPremise = patch.seriesPremise.trim().slice(0, 1500);
    }
    if (typeof patch.artStyleGuide === 'string') {
      this.state.artStyleGuide = patch.artStyleGuide.trim().slice(0, 1000);
    }
    if (typeof patch.artEveryNPages === 'number' && !isNaN(patch.artEveryNPages)) {
      this.state.artEveryNPages = Math.max(1, Math.min(12, Math.round(patch.artEveryNPages)));
    }
    this.save();
    return this.getState();
  }

  public updateMeta(patch: {
    seriesTitle?: string;
    currentBookTitle?: string;
    seriesPremise?: string;
    artStyleGuide?: string;
    artEveryNPages?: number;
  }): BookSeriesState {
    return this.updateSeriesMeta(patch);
  }

  public async saveChapter(params: {
    id?: string;
    bookNumber?: number;
    chapterNumber: number;
    title: string;
    partLabel?: string;
    povCharacter?: string;
    content: string;
    learnVoice?: boolean;
  }): Promise<{ state: BookSeriesState; chapter: BookSeriesChapter; learnedSummary?: string }> {
    const now = new Date().toISOString();
    const bookNumber = Math.max(1, Math.round(params.bookNumber || 1));
    const chapterNumber = Math.max(1, Math.round(params.chapterNumber || 1));
    const cleanContent = (params.content || '').trim();
    const cleanTitle = (params.title || '').trim() || `Chapter ${chapterNumber}`;
    const paginated = paginateChapterText(cleanContent);

    const targetId = params.id?.trim() || `chapter-${bookNumber}-${chapterNumber}`;
    const existingIdx = this.state.chapters.findIndex(
      c =>
        c.id === targetId ||
        (c.bookNumber === bookNumber && c.chapterNumber === chapterNumber)
    );

    let savedChapter: BookSeriesChapter;
    if (existingIdx !== -1) {
      const prev = this.state.chapters[existingIdx];
      savedChapter = {
        ...prev,
        bookNumber,
        chapterNumber,
        title: cleanTitle,
        partLabel: params.partLabel?.trim() || prev.partLabel || `Book ${bookNumber}`,
        povCharacter: params.povCharacter?.trim() || prev.povCharacter || 'Zaric',
        content: cleanContent,
        wordCount: paginated.wordCount,
        pageCount: paginated.pageCount,
        voiceLearned: params.learnVoice ? true : prev.voiceLearned,
        updatedAt: now,
      };
      this.state.chapters[existingIdx] = savedChapter;
    } else {
      savedChapter = {
        id: targetId,
        bookNumber,
        chapterNumber,
        title: cleanTitle,
        partLabel: params.partLabel?.trim() || `Book ${bookNumber}`,
        povCharacter: params.povCharacter?.trim() || 'Zaric',
        content: cleanContent,
        wordCount: paginated.wordCount,
        pageCount: paginated.pageCount,
        voiceLearned: Boolean(params.learnVoice),
        illustrations: [],
        createdAt: now,
        updatedAt: now,
      };
      this.state.chapters.push(savedChapter);
    }

    let learnedSummary: string | undefined;
    if (params.learnVoice && cleanContent.length >= 120 && !cleanContent.startsWith('Paste or upload Chapter')) {
      try {
        const res = await CreativeWritingEngine.learnFromInput({
          genre: 'book',
          sampleTitle: `Book ${bookNumber} Ch ${chapterNumber}: ${cleanTitle}`,
          sampleExcerpt: cleanContent.slice(0, 3000),
        });
        learnedSummary = res.learnedSummary;
        savedChapter.voiceLearned = true;

        db.addMemory({
          category: 'project_decision',
          content: `[Manuscript Ch. ${chapterNumber}: ${cleanTitle}] (${paginated.wordCount} words) ${cleanContent.slice(0, 600)}`,
          source: `Book Series Upload — Ch ${chapterNumber}`,
          sourceType: 'user_statement',
          approved: true,
          tags: ['book-series', `chapter-${chapterNumber}`, 'manuscript'],
          importance: 5,
        });
      } catch {
        // non-fatal
      }
    }

    this.save();
    return {
      state: this.getState(),
      chapter: savedChapter,
      learnedSummary,
    };
  }

  public async batchImportChapters(
    chapters: Array<{
      bookNumber?: number;
      chapterNumber: number;
      title: string;
      povCharacter?: string;
      content: string;
    }>,
    learnVoice: boolean = true
  ): Promise<{ state: BookSeriesState; importedCount: number; learnedSummary?: string }> {
    let importedCount = 0;
    let lastLearned: string | undefined;

    for (const ch of chapters) {
      if (!ch.content || !ch.content.trim()) continue;
      const res = await this.saveChapter({
        bookNumber: ch.bookNumber || 1,
        chapterNumber: ch.chapterNumber,
        title: ch.title || `Chapter ${ch.chapterNumber}`,
        povCharacter: ch.povCharacter || 'Zaric',
        content: ch.content,
        learnVoice,
      });
      importedCount += 1;
      if (res.learnedSummary) lastLearned = res.learnedSummary;
    }

    return {
      state: this.getState(),
      importedCount,
      learnedSummary: lastLearned,
    };
  }

  public deleteChapter(chapterId: string): BookSeriesState {
    this.state.chapters = this.state.chapters.filter(c => c.id !== chapterId);
    this.save();
    return this.getState();
  }

  public async planIllustrationsForChapter(params: {
    chapterId: string;
    everyNPages?: number;
    aspectRatio?: '16:9' | '4:3' | '3:4';
  }): Promise<{ state: BookSeriesState; chapter: BookSeriesChapter; plannedCount: number }> {
    const chIdx = this.state.chapters.findIndex(c => c.id === params.chapterId);
    if (chIdx === -1) {
      throw new Error('Chapter not found.');
    }
    const chapter = this.state.chapters[chIdx];
    const step = Math.max(1, Math.min(10, Math.round(params.everyNPages || this.state.artEveryNPages || 2)));
    const ratio = params.aspectRatio || '16:9';
    const { pages } = paginateChapterText(chapter.content);
    if (pages.length === 0) {
      throw new Error('Add chapter text first before planning illustrated pages.');
    }

    const targetPages: number[] = [];
    for (let p = 1; p <= pages.length; p++) {
      if (p === 1 && pages.length <= 2) {
        targetPages.push(1);
      } else if (p % step === 0 || (pages.length === 1 && p === 1)) {
        targetPages.push(p);
      }
    }
    if (targetPages.length === 0) targetPages.push(1);

    const existingImageByPage = new Map<number, BookIllustrationSlot>();
    for (const slot of chapter.illustrations || []) {
      existingImageByPage.set(slot.afterPage, slot);
    }

    const knownCharNames = this.state.characterAnchors.map(a => a.characterName).join(', ');
    const ai = this.getAi();
    const plannedSlots: BookIllustrationSlot[] = [];

    if (ai) {
      try {
        const excerptByTarget = targetPages
          .map(pNum => {
            const pg = pages.find(x => x.pageNumber === pNum);
            return `--- PAGE ${pNum} ---\n${(pg?.text || '').slice(0, 900)}`;
          })
          .join('\n\n');

        const prompt = `You are the visual art director for "${this.state.seriesTitle}" (${chapter.title}).
Style Guide: ${this.state.artStyleGuide}
Known Cast Names: ${knownCharNames}

Plan one memorable book illustration for each specified page number: ${targetPages.join(', ')}.
Read the exact text from each page below and turn its strongest visual moment into a rich art prompt (NO text/speech bubbles in the picture).
Also list the characters appearing in that scene in characterNames, plus their clothing/outfit in the scene (outfitNote) and scenery description (sceneryNote).

${excerptByTarget}`;

        const response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                slots: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      afterPage: { type: Type.INTEGER },
                      title: { type: Type.STRING },
                      caption: { type: Type.STRING },
                      visualPrompt: { type: Type.STRING },
                      characterNames: { type: Type.ARRAY, items: { type: Type.STRING } },
                      outfitNote: { type: Type.STRING },
                      sceneryNote: { type: Type.STRING },
                    },
                    required: ['afterPage', 'title', 'caption', 'visualPrompt'],
                  },
                },
              },
              required: ['slots'],
            },
          },
        });

        const parsed = JSON.parse(response.text || '{}');
        if (Array.isArray(parsed.slots)) {
          for (const rawSlot of parsed.slots) {
            const pNum = Math.max(1, Math.min(pages.length, Number(rawSlot.afterPage) || 1));
            const preserved = existingImageByPage.get(pNum);
            const pgText = pages.find(x => x.pageNumber === pNum)?.text || '';
            const aiNames = Array.isArray(rawSlot.characterNames)
              ? rawSlot.characterNames
                  .map((n: string) =>
                    this.state.characterAnchors.find(
                      a => a.characterName.toLowerCase() === String(n).trim().toLowerCase()
                    )?.id
                  )
                  .filter(Boolean) as string[]
              : [];
            const detected = aiNames.length > 0
              ? Array.from(new Set(aiNames))
              : this.detectCharactersInText(
                  `${rawSlot.visualPrompt || ''} ${pgText}`,
                  chapter.povCharacter
                );

            plannedSlots.push({
              id: preserved?.id || `art-${chapter.id}-p${pNum}-${Date.now().toString(36)}`,
              afterPage: pNum,
              title: String(rawSlot.title || `Page ${pNum} Illustration`).slice(0, 120),
              caption: String(rawSlot.caption || '').slice(0, 260),
              visualPrompt: String(rawSlot.visualPrompt || '').slice(0, 900),
              aspectRatio: preserved?.aspectRatio || ratio,
              characterIds:
                preserved?.characterIds && preserved.characterIds.length > 0
                  ? preserved.characterIds
                  : detected,
              outfitOverride:
                preserved?.outfitOverride || (rawSlot.outfitNote ? String(rawSlot.outfitNote).slice(0, 240) : undefined),
              sceneryOverride:
                preserved?.sceneryOverride || (rawSlot.sceneryNote ? String(rawSlot.sceneryNote).slice(0, 240) : undefined),
              imageUrl: preserved?.imageUrl,
              generatedAt: preserved?.generatedAt,
            });
          }
        }
      } catch (err: any) {
        console.warn('[BookSeriesManager] Gemini art plan fallback:', err?.message || err);
      }
    }

    if (plannedSlots.length === 0) {
      for (const pNum of targetPages) {
        const pg = pages.find(x => x.pageNumber === pNum);
        const excerpt = (pg?.text || chapter.content).slice(0, 180).replace(/\s+/g, ' ');
        const preserved = existingImageByPage.get(pNum);
        const detected = this.detectCharactersInText(pg?.text || chapter.content, chapter.povCharacter);
        plannedSlots.push({
          id: preserved?.id || `art-${chapter.id}-p${pNum}-${Date.now().toString(36)}`,
          afterPage: pNum,
          title: `${chapter.title} · Page ${pNum}`,
          caption: excerpt,
          visualPrompt: `${this.state.artStyleGuide}. Illustrate the key moment from "${chapter.title}" page ${pNum}: ${excerpt}`,
          aspectRatio: preserved?.aspectRatio || ratio,
          characterIds:
            preserved?.characterIds && preserved.characterIds.length > 0
              ? preserved.characterIds
              : detected,
          outfitOverride: preserved?.outfitOverride,
          sceneryOverride: preserved?.sceneryOverride,
          imageUrl: preserved?.imageUrl,
          generatedAt: preserved?.generatedAt,
        });
      }
    }

    const updatedChapter: BookSeriesChapter = {
      ...chapter,
      illustrations: plannedSlots.sort((a, b) => a.afterPage - b.afterPage),
      updatedAt: new Date().toISOString(),
    };
    this.state.chapters[chIdx] = updatedChapter;
    this.state.artEveryNPages = step;
    this.save();

    return {
      state: this.getState(),
      chapter: updatedChapter,
      plannedCount: updatedChapter.illustrations.length,
    };
  }

  public addOrUpdateIllustrationSlot(params: {
    chapterId: string;
    slotId?: string;
    afterPage: number;
    title: string;
    caption?: string;
    visualPrompt: string;
    aspectRatio?: '16:9' | '4:3' | '3:4';
    characterIds?: string[];
    outfitOverride?: string;
    sceneryOverride?: string;
  }): { state: BookSeriesState; chapter: BookSeriesChapter; slot: BookIllustrationSlot } {
    const chIdx = this.state.chapters.findIndex(c => c.id === params.chapterId);
    if (chIdx === -1) throw new Error('Chapter not found.');
    const chapter = this.state.chapters[chIdx];
    const slots = [...(chapter.illustrations || [])];

    const slotId = params.slotId?.trim() || `art-${chapter.id}-${Date.now().toString(36)}`;
    const existingIdx = slots.findIndex(s => s.id === slotId);
    const prev = existingIdx !== -1 ? slots[existingIdx] : undefined;

    const detected =
      Array.isArray(params.characterIds)
        ? params.characterIds.filter(Boolean)
        : prev?.characterIds && prev.characterIds.length > 0
          ? prev.characterIds
          : this.detectCharactersInText(
              `${params.title} ${params.visualPrompt} ${params.caption || ''}`,
              chapter.povCharacter
            );

    const nextSlot: BookIllustrationSlot = {
      id: slotId,
      afterPage: Math.max(1, Math.round(params.afterPage || 1)),
      title: params.title.trim() || `Page ${params.afterPage} Scene`,
      caption: (params.caption || '').trim(),
      visualPrompt: params.visualPrompt.trim(),
      aspectRatio: params.aspectRatio || prev?.aspectRatio || '16:9',
      characterIds: detected,
      outfitOverride:
        params.outfitOverride !== undefined
          ? params.outfitOverride.trim() || undefined
          : prev?.outfitOverride,
      sceneryOverride:
        params.sceneryOverride !== undefined
          ? params.sceneryOverride.trim() || undefined
          : prev?.sceneryOverride,
      imageUrl: prev?.imageUrl,
      generatedAt: prev?.generatedAt,
    };

    if (existingIdx !== -1) {
      slots[existingIdx] = nextSlot;
    } else {
      slots.push(nextSlot);
    }

    const updatedChapter: BookSeriesChapter = {
      ...chapter,
      illustrations: slots.sort((a, b) => a.afterPage - b.afterPage),
      updatedAt: new Date().toISOString(),
    };
    this.state.chapters[chIdx] = updatedChapter;
    this.save();
    return { state: this.getState(), chapter: updatedChapter, slot: nextSlot };
  }

  public deleteIllustrationSlot(chapterId: string, slotId: string): BookSeriesState {
    const chIdx = this.state.chapters.findIndex(c => c.id === chapterId);
    if (chIdx === -1) throw new Error('Chapter not found.');
    this.state.chapters[chIdx] = {
      ...this.state.chapters[chIdx],
      illustrations: (this.state.chapters[chIdx].illustrations || []).filter(s => s.id !== slotId),
      updatedAt: new Date().toISOString(),
    };
    this.save();
    return this.getState();
  }

  private buildContinuityPartsAndPrompt(params: {
    anchors: CharacterVisualAnchor[];
    sceneTitle: string;
    scenePrompt: string;
    outfitOverride?: string;
    sceneryOverride?: string;
    extraInstruction?: string;
  }): {
    parts: Array<{ inlineData?: { data: string; mimeType: string }; text?: string }>;
    promptText: string;
  } {
    const parts: Array<{ inlineData?: { data: string; mimeType: string }; text?: string }> = [];
    const referenceMappings: string[] = [];
    const faceAndBodyDirectives: string[] = [];

    for (const anchor of params.anchors) {
      const refData = this.loadAnchorInlineData(anchor.canonicalImageUrl);
      if (refData) {
        const refNum = parts.length + 1;
        parts.push({ inlineData: { data: refData.data, mimeType: refData.mimeType } });
        referenceMappings.push(
          `Reference Image #${refNum} = ${anchor.characterName} (CANONICAL FIRST PORTRAIT — preserve this EXACT face, eye shape/color, jawline, skin tone, hairline/haircut, height, and body build/proportions).`
        );
      }
      faceAndBodyDirectives.push(
        `- ${anchor.characterName}: [IMMUTABLE FACE & BODY BUILD LOCK] ${anchor.faceAndBodyLock}` +
          (params.outfitOverride?.trim()
            ? ` | [REQUESTED OUTFIT CHANGE] ${params.outfitOverride.trim()} (Change clothes ONLY — keep identical face & body proportions).`
            : ` | Default look/wardrobe unless scene specifies otherwise: ${anchor.defaultWardrobe}`)
      );
    }

    const lines = [
      `ART STYLE GUIDE: ${this.state.artStyleGuide}`,
      params.anchors.length > 0
        ? `\nCRITICAL CHARACTER VISUAL CONTINUITY LOCK (HIGHEST PRIORITY):`
        : '',
      referenceMappings.length > 0
        ? `Attached Reference Portraits:\n${referenceMappings.join('\n')}`
        : '',
      faceAndBodyDirectives.length > 0
        ? `Locked Character Face & Body Build Specifications:\n${faceAndBodyDirectives.join('\n')}`
        : '',
      referenceMappings.length > 0
        ? `RULE: Every character above MUST keep the exact same face, bone structure, skin tone, hair texture/style, and body build shown in their attached Reference Image, even when wearing completely different clothes or standing in a completely different scenery/location.`
        : '',
      `\nSCENE TO ILLUSTRATE: ${params.sceneTitle}`,
      params.outfitOverride?.trim()
        ? `OUTFIT / WARDROBE OVERRIDE: ${params.outfitOverride.trim()}`
        : '',
      params.sceneryOverride?.trim()
        ? `SCENERY / ENVIRONMENT OVERRIDE: ${params.sceneryOverride.trim()}`
        : '',
      `SCENE DESCRIPTION: ${params.scenePrompt}`,
      params.extraInstruction || '',
      `Do not include any speech bubbles, watermarks, captions, UI borders, or written text anywhere inside the artwork.`,
    ].filter(Boolean);

    const promptText = lines.join('\n');
    parts.push({ text: promptText });
    return { parts, promptText };
  }

  private autoLockFirstAnchorsIfEmpty(
    anchorIds: string[],
    imageUrl: string,
    note: string
  ) {
    if (!imageUrl || anchorIds.length === 0) return;
    const now = new Date().toISOString();
    let changed = false;

    for (const id of anchorIds) {
      const idx = this.state.characterAnchors.findIndex(a => a.id === id);
      if (idx !== -1 && !this.state.characterAnchors[idx].canonicalImageUrl) {
        this.state.characterAnchors[idx] = {
          ...this.state.characterAnchors[idx],
          canonicalImageUrl: imageUrl,
          lockedFromNote: note,
          updatedAt: now,
        };
        changed = true;
      }
    }

    if (changed) {
      this.save();
    }
  }

  public async generateIllustrationForSlot(params: {
    chapterId: string;
    slotId: string;
    customPrompt?: string;
    aspectRatio?: '16:9' | '4:3' | '3:4';
    characterIds?: string[];
    outfitOverride?: string;
    sceneryOverride?: string;
  }): Promise<{ state: BookSeriesState; chapter: BookSeriesChapter; slot: BookIllustrationSlot }> {
    const chIdx = this.state.chapters.findIndex(c => c.id === params.chapterId);
    if (chIdx === -1) throw new Error('Chapter not found.');
    const chapter = this.state.chapters[chIdx];
    const slotIdx = (chapter.illustrations || []).findIndex(s => s.id === params.slotId);
    if (slotIdx === -1) throw new Error('Illustration slot not found.');
    const slot = chapter.illustrations[slotIdx];

    const ai = this.getAi();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is required on the server to render AI book illustrations.');
    }

    const effectivePrompt = params.customPrompt?.trim() || slot.visualPrompt || slot.caption || slot.title;
    const effectiveOutfit =
      params.outfitOverride !== undefined ? params.outfitOverride.trim() : slot.outfitOverride;
    const effectiveScenery =
      params.sceneryOverride !== undefined ? params.sceneryOverride.trim() : slot.sceneryOverride;

    const targetCharIds =
      Array.isArray(params.characterIds) && params.characterIds.length > 0
        ? params.characterIds
        : slot.characterIds && slot.characterIds.length > 0
          ? slot.characterIds
          : this.detectCharactersInText(`${slot.title} ${effectivePrompt}`, chapter.povCharacter);

    const anchors = targetCharIds
      .map(id => this.state.characterAnchors.find(a => a.id === id))
      .filter((a): a is CharacterVisualAnchor => Boolean(a));

    const { parts } = this.buildContinuityPartsAndPrompt({
      anchors,
      sceneTitle: `"${chapter.title}" (Page ${slot.afterPage}) — ${slot.title}`,
      scenePrompt: effectivePrompt,
      outfitOverride: effectiveOutfit,
      sceneryOverride: effectiveScenery,
    });

    const ratio = params.aspectRatio || slot.aspectRatio || '16:9';
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: { parts: parts as any },
      config: {
        responseModalities: ['IMAGE', 'TEXT'],
        imageConfig: {
          aspectRatio: ratio,
        },
      },
    });

    const outParts = response.candidates?.[0]?.content?.parts || [];
    const imgPart = outParts.find((p: any) => p.inlineData?.data);
    if (!imgPart?.inlineData?.data) {
      throw new Error('The image model did not return image bytes for this scene.');
    }

    const mime = imgPart.inlineData.mimeType || 'image/png';
    const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : mime.includes('webp') ? 'webp' : 'png';
    const filename = `ch${chapter.chapterNumber}_p${slot.afterPage}_${Date.now()}.${ext}`.replace(/[^a-zA-Z0-9._-]/g, '_');
    this.ensureDirs();
    fs.writeFileSync(path.join(BOOK_ART_DIR, filename), Buffer.from(imgPart.inlineData.data, 'base64'));
    const savedImageUrl = `/api/book-series/art/${filename}`;

    const updatedSlot: BookIllustrationSlot = {
      ...slot,
      visualPrompt: effectivePrompt,
      aspectRatio: ratio,
      characterIds: targetCharIds,
      outfitOverride: effectiveOutfit || undefined,
      sceneryOverride: effectiveScenery || undefined,
      imageUrl: savedImageUrl,
      generatedAt: new Date().toISOString(),
    };

    const nextSlots = [...chapter.illustrations];
    nextSlots[slotIdx] = updatedSlot;
    const updatedChapter: BookSeriesChapter = {
      ...chapter,
      illustrations: nextSlots,
      updatedAt: new Date().toISOString(),
    };
    this.state.chapters[chIdx] = updatedChapter;
    this.save();

    // Auto-lock first portrait for any tagged character missing a canonical anchor
    if (anchors.length === 1) {
      this.autoLockFirstAnchorsIfEmpty(
        [anchors[0].id],
        savedImageUrl,
        `Auto-locked from first depiction in Ch. ${chapter.chapterNumber} (${slot.title})`
      );
    }

    return { state: this.getState(), chapter: updatedChapter, slot: updatedSlot };
  }

  public saveUploadedArtForSlot(params: {
    chapterId: string;
    slotId: string;
    dataUrl: string;
    caption?: string;
    characterIds?: string[];
  }): { state: BookSeriesState; chapter: BookSeriesChapter; slot: BookIllustrationSlot } {
    const chIdx = this.state.chapters.findIndex(c => c.id === params.chapterId);
    if (chIdx === -1) throw new Error('Chapter not found.');
    const chapter = this.state.chapters[chIdx];
    const slotIdx = (chapter.illustrations || []).findIndex(s => s.id === params.slotId);
    if (slotIdx === -1) throw new Error('Illustration slot not found.');
    const slot = chapter.illustrations[slotIdx];

    const match = (params.dataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) {
      throw new Error('Please upload a valid PNG, JPG, or WebP image file.');
    }
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 8 * 1024 * 1024) {
      throw new Error('Uploaded artwork must be 8 MB or smaller.');
    }

    this.ensureDirs();
    const filename = `upload_ch${chapter.chapterNumber}_p${slot.afterPage}_${Date.now()}.${ext}`.replace(
      /[^a-zA-Z0-9._-]/g,
      '_'
    );
    fs.writeFileSync(path.join(BOOK_ART_DIR, filename), buf);
    const savedImageUrl = `/api/book-series/art/${filename}`;

    const updatedSlot: BookIllustrationSlot = {
      ...slot,
      caption: params.caption?.trim() || slot.caption,
      characterIds: params.characterIds || slot.characterIds,
      imageUrl: savedImageUrl,
      generatedAt: new Date().toISOString(),
    };
    const nextSlots = [...chapter.illustrations];
    nextSlots[slotIdx] = updatedSlot;
    const updatedChapter: BookSeriesChapter = {
      ...chapter,
      illustrations: nextSlots,
      updatedAt: new Date().toISOString(),
    };
    this.state.chapters[chIdx] = updatedChapter;
    this.save();

    if ((updatedSlot.characterIds || []).length === 1) {
      this.autoLockFirstAnchorsIfEmpty(
        [updatedSlot.characterIds![0]],
        savedImageUrl,
        `Auto-locked from first uploaded artwork in Ch. ${chapter.chapterNumber}`
      );
    }

    return { state: this.getState(), chapter: updatedChapter, slot: updatedSlot };
  }

  public updateCharacterAnchorSpec(
    anchorId: string,
    patch: {
      characterName?: string;
      faceAndBodyLock?: string;
      defaultWardrobe?: string;
      lockedFromNote?: string;
    }
  ): { state: BookSeriesState; anchor: CharacterVisualAnchor } {
    const cleanId = anchorId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
    const idx = this.state.characterAnchors.findIndex(a => a.id === cleanId || a.id === anchorId);
    const now = new Date().toISOString();

    if (idx !== -1) {
      const prev = this.state.characterAnchors[idx];
      const next: CharacterVisualAnchor = {
        ...prev,
        characterName: patch.characterName?.trim() || prev.characterName,
        faceAndBodyLock:
          patch.faceAndBodyLock !== undefined
            ? patch.faceAndBodyLock.trim()
            : prev.faceAndBodyLock,
        defaultWardrobe:
          patch.defaultWardrobe !== undefined
            ? patch.defaultWardrobe.trim()
            : prev.defaultWardrobe,
        lockedFromNote:
          patch.lockedFromNote !== undefined
            ? patch.lockedFromNote.trim()
            : prev.lockedFromNote,
        updatedAt: now,
      };
      this.state.characterAnchors[idx] = next;
      this.save();
      return { state: this.getState(), anchor: next };
    }

    const name = patch.characterName?.trim() || cleanId;
    const created: CharacterVisualAnchor = {
      id: cleanId || `char-${Date.now().toString(36)}`,
      characterName: name,
      faceAndBodyLock:
        patch.faceAndBodyLock?.trim() ||
        `Consistent face, jawline, eyes, skin tone, hair texture, height, and body build for ${name}.`,
      defaultWardrobe: patch.defaultWardrobe?.trim() || 'Signature story attire.',
      lockedFromNote: patch.lockedFromNote?.trim(),
      updatedAt: now,
    };
    this.state.characterAnchors.push(created);
    this.save();
    return { state: this.getState(), anchor: created };
  }

  public uploadCharacterAnchorPortrait(params: {
    anchorId?: string;
    characterName?: string;
    dataUrl: string;
    faceAndBodyLock?: string;
    defaultWardrobe?: string;
  }): { state: BookSeriesState; anchor: CharacterVisualAnchor } {
    const match = (params.dataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
    if (!match) {
      throw new Error('Please upload a valid PNG, JPG, or WebP portrait image.');
    }
    const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 8 * 1024 * 1024) {
      throw new Error('Portrait file must be 8 MB or smaller.');
    }

    const rawId =
      params.anchorId?.trim() ||
      (params.characterName || 'character').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const safeId = rawId.replace(/[^a-z0-9_-]/g, '-');

    this.ensureDirs();
    const filename = `anchor_${safeId}_${Date.now()}.${ext}`.replace(/[^a-zA-Z0-9._-]/g, '_');
    fs.writeFileSync(path.join(BOOK_ART_DIR, filename), buf);
    const savedUrl = `/api/book-series/art/${filename}`;

    const ensured = this.updateCharacterAnchorSpec(safeId, {
      characterName: params.characterName,
      faceAndBodyLock: params.faceAndBodyLock,
      defaultWardrobe: params.defaultWardrobe,
      lockedFromNote: 'Locked to uploaded first canonical portrait.',
    });

    const idx = this.state.characterAnchors.findIndex(a => a.id === ensured.anchor.id);
    if (idx !== -1) {
      this.state.characterAnchors[idx] = {
        ...this.state.characterAnchors[idx],
        canonicalImageUrl: savedUrl,
        lockedFromNote: 'Locked to uploaded first canonical portrait.',
        updatedAt: new Date().toISOString(),
      };
      this.save();
      return { state: this.getState(), anchor: this.state.characterAnchors[idx] };
    }
    return ensured;
  }

  public lockAnchorFromImageUrl(params: {
    anchorId: string;
    characterName?: string;
    imageUrl: string;
    note?: string;
  }): { state: BookSeriesState; anchor: CharacterVisualAnchor } {
    if (!params.imageUrl || !params.imageUrl.startsWith('/api/book-series/art/')) {
      throw new Error('Valid book artwork URL is required to lock canonical portrait.');
    }
    const ensured = this.updateCharacterAnchorSpec(params.anchorId, {
      characterName: params.characterName,
      lockedFromNote: params.note || 'Promoted from illustrated page as first canonical portrait.',
    });
    const idx = this.state.characterAnchors.findIndex(a => a.id === ensured.anchor.id);
    if (idx !== -1) {
      this.state.characterAnchors[idx] = {
        ...this.state.characterAnchors[idx],
        canonicalImageUrl: params.imageUrl,
        updatedAt: new Date().toISOString(),
      };
      this.save();
      return { state: this.getState(), anchor: this.state.characterAnchors[idx] };
    }
    return ensured;
  }

  public async generateCharacterAnchorPortrait(params: {
    anchorId?: string;
    characterName?: string;
    outfitOverride?: string;
    sceneryOverride?: string;
    customPrompt?: string;
    aspectRatio?: '1:1' | '3:4' | '4:3' | '16:9';
    lockAsFirst?: boolean;
  }): Promise<{
    state: BookSeriesState;
    anchor: CharacterVisualAnchor;
    generatedImageUrl: string;
    lockedAsCanonical: boolean;
  }> {
    const ai = this.getAi();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is required on the server to generate character portraits.');
    }

    const rawId =
      params.anchorId?.trim() ||
      (params.characterName || 'character').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const safeId = rawId.replace(/[^a-z0-9_-]/g, '-');

    const ensured = this.updateCharacterAnchorSpec(safeId, {
      characterName: params.characterName,
    });
    const anchor = ensured.anchor;

    const shouldUseExistingCanonicalRef = Boolean(anchor.canonicalImageUrl) && params.lockAsFirst !== true;
    const outfitText =
      params.outfitOverride?.trim() || anchor.defaultWardrobe || 'Signature character attire.';
    const sceneryText =
      params.sceneryOverride?.trim() ||
      'Atmospheric rural Mississippi dusk glow with subtle stormlight rim lighting.';

    const anchorList = shouldUseExistingCanonicalRef
      ? [anchor]
      : [{ ...anchor, canonicalImageUrl: undefined }];

    const { parts } = this.buildContinuityPartsAndPrompt({
      anchors: anchorList,
      sceneTitle: `${anchor.characterName} — Character Continuity Portrait`,
      scenePrompt:
        params.customPrompt?.trim() ||
        `Three-quarter character portrait of ${anchor.characterName} standing naturally in clear view so face, hair, shoulders, and body build are unmistakable.`,
      outfitOverride: outfitText,
      sceneryOverride: sceneryText,
      extraInstruction: shouldUseExistingCanonicalRef
        ? `Keep ${anchor.characterName}'s EXACT face, eyes, hairline, jawline, skin tone, and body build from Reference Image #1, wearing ONLY the requested outfit in the requested scenery.`
        : `Establish ${anchor.characterName}'s canonical character design clearly (clear unobstructed face, authentic proportions, natural stance).`,
    });

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite-image',
      contents: { parts: parts as any },
      config: {
        responseModalities: ['IMAGE', 'TEXT'],
        imageConfig: {
          aspectRatio: params.aspectRatio || '3:4',
        },
      },
    });

    const outParts = response.candidates?.[0]?.content?.parts || [];
    const imgPart = outParts.find((p: any) => p.inlineData?.data);
    if (!imgPart?.inlineData?.data) {
      throw new Error('The image model did not return image bytes for this character.');
    }

    const mime = imgPart.inlineData.mimeType || 'image/png';
    const ext = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : mime.includes('webp') ? 'webp' : 'png';
    const filename = `char_${safeId}_${Date.now()}.${ext}`.replace(/[^a-zA-Z0-9._-]/g, '_');
    this.ensureDirs();
    fs.writeFileSync(path.join(BOOK_ART_DIR, filename), Buffer.from(imgPart.inlineData.data, 'base64'));
    const generatedImageUrl = `/api/book-series/art/${filename}`;

    let lockedAsCanonical = false;
    const idx = this.state.characterAnchors.findIndex(a => a.id === anchor.id);
    if (idx !== -1 && (!anchor.canonicalImageUrl || params.lockAsFirst === true)) {
      this.state.characterAnchors[idx] = {
        ...this.state.characterAnchors[idx],
        canonicalImageUrl: generatedImageUrl,
        lockedFromNote:
          params.lockAsFirst === true
            ? 'Manually re-locked as first canonical portrait.'
            : 'Locked on first generated portrait (face & build preserved across outfits/sceneries).',
        updatedAt: new Date().toISOString(),
      };
      this.save();
      lockedAsCanonical = true;
    }

    return {
      state: this.getState(),
      anchor: idx !== -1 ? this.state.characterAnchors[idx] : anchor,
      generatedImageUrl,
      lockedAsCanonical,
    };
  }

  public async draftChapterWithZaric(params: {
    bookNumber?: number;
    chapterNumber: number;
    title: string;
    povCharacter?: string;
    direction: string;
    autoPlanArt?: boolean;
    everyNPages?: number;
  }): Promise<{ state: BookSeriesState; chapter: BookSeriesChapter }> {
    const ai = this.getAi();
    const bookNumber = Math.max(1, Math.round(params.bookNumber || 1));
    const chapterNumber = Math.max(1, Math.round(params.chapterNumber || this.state.chapters.length + 1));

    const priorChapters = [...this.state.chapters]
      .filter(c => c.content && !c.content.startsWith('Paste or upload Chapter'))
      .sort((a, b) => a.chapterNumber - b.chapterNumber)
      .slice(-3);

    const priorContext = priorChapters
      .map(c => `--- Chapter ${c.chapterNumber}: ${c.title} ---\n${c.content.slice(-2200)}`)
      .join('\n\n');

    const universeSummary = this.state.universe
      .slice(0, 14)
      .map(u => `• [${u.category}] ${u.name}: ${u.summary}`)
      .join('\n');

    const styleBlock = CreativeWritingEngine.compileAdaptivePromptBlock('book');

    let draftedText = '';
    if (ai) {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Series: ${this.state.seriesTitle}
Book ${bookNumber}: ${this.state.currentBookTitle}
Target Chapter: Chapter ${chapterNumber} — "${params.title}"
POV Character: ${params.povCharacter || 'Zaric'}

UNIVERSE CODEX:
${universeSummary || '(Establishing canon from chapters)'}

RECENT CHAPTER EXCERPTS TO CONTINUE SEAMLESSLY (MATCH TONE, PACING & VOICE):
${priorContext || '(First draft — honor series premise and character voices.)'}

AUTHOR DIRECTION FOR THIS CHAPTER:
${params.direction}

Write the full chapter cleanly in the author's established voice without preamble or meta commentary.`,
        config: {
          systemInstruction: `You are Zaric's Book Series Co-Writer. Match the author's prose rhythm, emotional truth, and character canon from their uploaded chapters.\n\n${styleBlock}`,
        },
      });
      draftedText = (response.text || '').trim();
    }

    if (!draftedText) {
      draftedText = `${params.title}\n\n[Draft Direction: ${params.direction}]\n\nConnect Gemini API key to generate full multi-page continuation prose matching your uploaded chapters.`;
    }

    const saved = await this.saveChapter({
      bookNumber,
      chapterNumber,
      title: params.title || `Chapter ${chapterNumber}`,
      povCharacter: params.povCharacter || 'Zaric',
      content: draftedText,
      learnVoice: false,
    });

    if (params.autoPlanArt) {
      const planned = await this.planIllustrationsForChapter({
        chapterId: saved.chapter.id,
        everyNPages: params.everyNPages || this.state.artEveryNPages || 2,
      });
      return { state: planned.state, chapter: planned.chapter };
    }

    return { state: saved.state, chapter: saved.chapter };
  }

  public async extractUniverseFromChapters(params?: {
    chapterIds?: string[];
    syncToMemory?: boolean;
  }): Promise<{ state: BookSeriesState; addedCount: number; extractedNames: string[] }> {
    const chosen = params?.chapterIds?.length
      ? this.state.chapters.filter(c => params.chapterIds!.includes(c.id))
      : this.state.chapters.filter(c => c.content && !c.content.startsWith('Paste or upload Chapter'));

    if (chosen.length === 0) {
      throw new Error('Upload or paste at least one real chapter first so Zaric can build your Universe Codex from it.');
    }

    const ai = this.getAi();
    if (!ai) {
      throw new Error('GEMINI_API_KEY is needed to extract structured universe lore from your chapters.');
    }

    const combinedText = chosen
      .map(c => `=== CHAPTER ${c.chapterNumber}: ${c.title} ===\n${c.content.slice(0, 6500)}`)
      .join('\n\n');

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `Analyze these real chapters from "${this.state.seriesTitle}" and extract the structured Universe Bible so the author can expand this story into a complete universe and AI game world.

Identify important:
- realm
- location
- faction
- species
- magic_system
- character
- artifact
- timeline_event

MANUSCRIPT CHAPTERS:
${combinedText.slice(0, 22000)}`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: { type: Type.STRING },
                  name: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  details: { type: Type.STRING },
                  tags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  sourceChapterNumber: { type: Type.INTEGER },
                },
                required: ['category', 'name', 'summary', 'details'],
              },
            },
          },
          required: ['entries'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    const items = Array.isArray(parsed.entries) ? parsed.entries : [];
    const now = new Date().toISOString();
    const validCategories = new Set<BookUniverseCategory>([
      'realm',
      'location',
      'faction',
      'species',
      'magic_system',
      'character',
      'artifact',
      'timeline_event',
    ]);

    const existingByName = new Map(this.state.universe.map(u => [u.name.toLowerCase(), u]));
    let addedCount = 0;
    const extractedNames: string[] = [];

    for (const item of items.slice(0, 20)) {
      const name = String(item.name || '').trim();
      if (!name) continue;
      const cat: BookUniverseCategory = validCategories.has(item.category) ? item.category : 'location';
      const entry: BookUniverseEntry = {
        id:
          existingByName.get(name.toLowerCase())?.id ||
          `uni-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${Date.now().toString(36)}`,
        category: cat,
        name,
        summary: String(item.summary || '').slice(0, 280),
        details: String(item.details || '').slice(0, 1200),
        tags: Array.isArray(item.tags) ? item.tags.slice(0, 6).map((t: any) => String(t)) : [cat],
        sourceChapterNumber: typeof item.sourceChapterNumber === 'number' ? item.sourceChapterNumber : chosen[0].chapterNumber,
        updatedAt: now,
      };

      const prevIdx = this.state.universe.findIndex(u => u.id === entry.id || u.name.toLowerCase() === name.toLowerCase());
      if (prevIdx !== -1) {
        this.state.universe[prevIdx] = { ...this.state.universe[prevIdx], ...entry };
      } else {
        this.state.universe.unshift(entry);
        addedCount += 1;
      }
      extractedNames.push(name);
    }

    if (params?.syncToMemory !== false && extractedNames.length > 0) {
      db.addMemory({
        category: 'idea',
        content: `[Book Universe Extracted] ${this.state.seriesTitle}: ${this.state.universe
          .slice(0, 6)
          .map(u => `${u.name} (${u.category}): ${u.summary}`)
          .join(' | ')}`,
        source: 'Book Series Universe Builder',
        sourceType: 'user_statement',
        approved: true,
        tags: ['universe', 'book-series', 'canon'],
        importance: 5,
      });
    }

    this.save();
    return {
      state: this.getState(),
      addedCount,
      extractedNames,
    };
  }

  public upsertUniverseEntry(entry: Omit<BookUniverseEntry, 'id' | 'updatedAt'> & { id?: string }): BookSeriesState {
    const now = new Date().toISOString();
    const id = entry.id?.trim() || `uni-${Date.now().toString(36)}`;
    const record: BookUniverseEntry = {
      ...entry,
      id,
      name: entry.name.trim(),
      summary: entry.summary.trim(),
      details: entry.details.trim(),
      tags: Array.isArray(entry.tags) ? entry.tags : [],
      updatedAt: now,
    };
    const idx = this.state.universe.findIndex(u => u.id === id);
    if (idx !== -1) {
      this.state.universe[idx] = record;
    } else {
      this.state.universe.unshift(record);
    }
    this.save();
    return this.getState();
  }

  public deleteUniverseEntry(id: string): BookSeriesState {
    this.state.universe = this.state.universe.filter(u => u.id !== id);
    this.save();
    return this.getState();
  }

  public exportForCloudSync() {
    return {
      seriesTitle: this.state.seriesTitle,
      currentBookTitle: this.state.currentBookTitle,
      seriesPremise: this.state.seriesPremise,
      artStyleGuide: this.state.artStyleGuide,
      artEveryNPages: this.state.artEveryNPages,
      updatedAt: this.state.updatedAt,
      chapters: this.state.chapters.slice(0, 30).map(ch => ({
        ...ch,
        content: (ch.content || '').slice(0, 14000),
      })),
      universe: this.state.universe.slice(0, 60),
      characterAnchors: this.state.characterAnchors.slice(0, 40),
    };
  }

  public mergeFromCloudSync(incoming: any) {
    if (!incoming || typeof incoming !== 'object') return;
    const incTime = new Date(incoming.updatedAt || 0).getTime();
    const curTime = new Date(this.state.updatedAt || 0).getTime();
    if (incTime > curTime) {
      if (typeof incoming.seriesTitle === 'string') this.state.seriesTitle = incoming.seriesTitle;
      if (typeof incoming.currentBookTitle === 'string') this.state.currentBookTitle = incoming.currentBookTitle;
      if (typeof incoming.seriesPremise === 'string') this.state.seriesPremise = incoming.seriesPremise;
      if (typeof incoming.artStyleGuide === 'string') this.state.artStyleGuide = incoming.artStyleGuide;
      if (typeof incoming.artEveryNPages === 'number') this.state.artEveryNPages = incoming.artEveryNPages;
    }
    if (Array.isArray(incoming.chapters)) {
      const chMap = new Map(this.state.chapters.map(c => [c.id, c]));
      for (const ch of incoming.chapters) {
        if (!ch?.id) continue;
        const ex = chMap.get(ch.id);
        if (!ex || new Date(ch.updatedAt || 0).getTime() > new Date(ex.updatedAt || 0).getTime()) {
          chMap.set(ch.id, ch);
        }
      }
      this.state.chapters = Array.from(chMap.values()).sort(
        (a, b) => a.bookNumber - b.bookNumber || a.chapterNumber - b.chapterNumber
      );
    }
    if (Array.isArray(incoming.universe)) {
      const uniMap = new Map(this.state.universe.map(u => [u.id, u]));
      for (const u of incoming.universe) {
        if (!u?.id) continue;
        const ex = uniMap.get(u.id);
        if (!ex || new Date(u.updatedAt || 0).getTime() > new Date(ex.updatedAt || 0).getTime()) {
          uniMap.set(u.id, u);
        }
      }
      this.state.universe = Array.from(uniMap.values()).slice(0, 80);
    }
    if (Array.isArray(incoming.characterAnchors)) {
      const anchorMap = new Map(this.state.characterAnchors.map(a => [a.id, a]));
      for (const a of incoming.characterAnchors) {
        if (!a?.id) continue;
        const ex = anchorMap.get(a.id);
        if (!ex || new Date(a.updatedAt || 0).getTime() > new Date(ex.updatedAt || 0).getTime()) {
          anchorMap.set(a.id, a);
        }
      }
      this.state.characterAnchors = Array.from(anchorMap.values()).slice(0, 50);
    }
    this.save();
  }
}

export const bookSeries = new BookSeriesManager();

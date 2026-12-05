import { GoogleGenAI, Type } from '@google/genai';
import { db } from './db.ts';
import { fuzzyContainsAnyKeyword, normalizeMistypedText, tokenizeNormalized } from './fuzzy.ts';
import type { CreativeDraft, CreativeGenre, CreativeStyleProfile } from './types.ts';

const HUMAN_VOICE_CRAFT_BLOCK = `HUMAN LITERARY CADENCE & ANTI-AI-SCANNER DISCIPLINE:
- Vary rhythm organically (high burstiness): mix sharp 2-5 word lines with unhurried narrative sentences, real contractions, mid-thought pauses, and spoken cadence. Never fall into uniform 15-word AI triplets or predictable ABAB nursery meters.
- Show grit and specificity over abstract glow: name tactile details (red clay on boot treads, rust on a screen latch, warm copper pennies, church floorboards, damp highway mist) instead of sterile tropes.
- STRICTLY BAN AI buzzwords & structural giveaways: never write "delve", "tapestry", "symphony", "whisper/whispers", "echoes of", "abyss", "neon", "kaleidoscope", "crucible", "testament", "unbroken", "luminous", "not X, but Y", "X isn't just A—it's B", "ultimately", or preachy closing summary lines.
- Use slant rhymes (home/stone, dusk/rust, breath/chest), uneven stanzas shaped by emotional shifts, and subtext where lines leave room for the reader instead of over-explaining.`;

const GENRE_FORMAT_GUIDE: Record<CreativeGenre, string> = {
  poetry: `GENRE CRAFT — POETRY (HUMAN BREATH & IMAGE ENGINE):
- Default to grounded free verse or irregular spoken cadence anchored in physical sensory images and lived human weight.
- Switch to jagged, short raw lines when urgency or confrontation spikes; allow silence/line breaks to carry emotion.
- Use subtle internal assonance and slant rhyme rather than forced predictable end-rhymes.
${HUMAN_VOICE_CRAFT_BLOCK}`,

  lyrics: `GENRE CRAFT — SONG LYRICS (VOCAL POCKET & HUMAN FLOW):
- Organize songs cleanly with [Intro], [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Bridge], and [Outro] tags.
- Lock syllables to an organic vocal pocket you can actually breathe and sing/rap aloud—drop robotic filler syllables.
- Build hooks from concrete lived scenes, sharp multisyllabic internal rhymes, and real human turns—no hollow hype clichés.
${HUMAN_VOICE_CRAFT_BLOCK}`,

  book: `GENRE CRAFT — BOOK AUTHORSHIP & SCENE PROSE:
- Write deep, lived-in POV (first or close third) filtered through what the character personally notices, dreads, or remembers.
- Use scene friction, subtext-loaded dialogue, and physical beats rather than exposition dumps or summary endings.
- Vary paragraph length drastically (a single gut-punch line beside a detailed sensory beat) for unmistakable human cadence.
${HUMAN_VOICE_CRAFT_BLOCK}`,

  movie: `GENRE CRAFT — MOVIE / SCREENPLAY:
- Format strictly in readable industry screenplay style:
  INT./EXT. LOCATION - DAY/NIGHT
  Crisp present-tense visual action lines (keep paragraphs short, 1-3 lines).
  CHARACTER NAME (centered or uppercase cues) followed by natural, subtext-driven dialogue and sparing (parentheticals).
- Only write what a camera can see and a microphone can hear.`,

  comedy: `GENRE CRAFT — COMEDY & STAND-UP:
- Focus on premise, crisp setup economy, sharp misdirection, specificity, punchlines landing on the final beat, quick tags, and callbacks.
- Never explain why a joke is funny or add apologetic disclaimers.
- Keep timing tight and conversational so it works spoken aloud on stage or screen.`,
};

export class CreativeWritingEngine {
  private static getClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  public static detectCreativeGenreFromChat(message: string): CreativeGenre | null {
    const lower = normalizeMistypedText(message).toLowerCase();
    const tokens = tokenizeNormalized(message);
    const hasWriteIntent =
      /\b(write|compose|draft|create|generate|rewrite|continue|polish|help me write|give me|make|humanize)\b/i.test(lower) ||
      fuzzyContainsAnyKeyword(tokens, ['write', 'compose', 'draft', 'rewrite', 'humanize']);
    if (!hasWriteIntent) return null;

    if (
      /\b(poem|poetry|sonnet|haiku|spoken word|stanza|verse|free verse)\b/i.test(lower) ||
      fuzzyContainsAnyKeyword(tokens, ['poetry', 'poem', 'sonnet', 'stanza', 'verse'])
    ) {
      return 'poetry';
    }
    if (
      /\b(lyric|lyrics|song|rap|chorus|hook|melody|bars|track|ballad)\b/i.test(lower) ||
      fuzzyContainsAnyKeyword(tokens, ['lyrics', 'lyric', 'chorus', 'melody'])
    ) {
      return 'lyrics';
    }
    if (/\b(screenplay|movie script|film scene|script|monologue|cold open|act i|slugline)\b/i.test(lower)) return 'movie';
    if (/\b(comedy|stand-up|standup|comedy bit|sketch|roast|joke set|sitcom|punchline)\b/i.test(lower)) return 'comedy';
    if (
      /\b(book|novel|chapter|short story|fiction|prologue|narrative|scene|interlude|part i|part ii|part iii|essay)\b/i.test(lower) ||
      fuzzyContainsAnyKeyword(tokens, ['chapter', 'novel', 'story', 'prologue', 'essay'])
    ) {
      return 'book';
    }
    return null;
  }

  public static compileAdaptivePromptBlock(genre: CreativeGenre): string {
    const profile = db.getCreativeProfile(genre);
    const samplesText =
      profile.samples.length > 0
        ? profile.samples
            .slice(0, 3)
            .map((s, i) => `Sample ${i + 1} ("${s.title}"):\n${s.excerpt.slice(0, 900)}`)
            .join('\n\n')
        : 'No user samples added yet—rely on the learned rules and slider calibration below.';

    const recentNotes =
      profile.feedbackHistory.length > 0
        ? profile.feedbackHistory
            .slice(0, 4)
            .map(f => `- [${f.liked ? 'LIKED' : 'ADJUST'}] ${f.note}`)
            .join('\n')
        : 'None yet.';

    return `[ADAPTIVE CREATIVE VOICE — ${genre.toUpperCase()}]
Style Summary: ${profile.styleSummary}
Calibration (1-100): Tone=${profile.sliders.tone} (raw->heightened), Pacing=${profile.sliders.pacing} (atmospheric->punchy), Edge=${profile.sliders.edge} (clean->bold), Complexity=${profile.sliders.complexity} (minimal->layered).
Learned Style Rules:
${profile.learnedRules.map(r => `- ${r}`).join('\n')}

Author Writing Samples to Mirror (cadence, diction, voice):
${samplesText}

Recent Author Feedback:
${recentNotes}

${GENRE_FORMAT_GUIDE[genre]}`;
  }

  public static async learnFromInput(params: {
    genre: CreativeGenre;
    sampleTitle?: string;
    sampleExcerpt?: string;
    feedbackNote?: string;
    liked?: boolean;
    draftTitle?: string;
    originalDraft?: string;
    editedDraft?: string;
  }): Promise<{ profile: CreativeStyleProfile; learnedSummary: string }> {
    const profile = db.getCreativeProfile(params.genre);

    if (params.sampleExcerpt && params.sampleExcerpt.trim()) {
      db.addCreativeSample(
        params.genre,
        params.sampleTitle?.trim() || `${params.genre} reference`,
        params.sampleExcerpt.trim()
      );
    }

    if (params.feedbackNote && params.feedbackNote.trim()) {
      db.recordCreativeFeedback(params.genre, {
        liked: Boolean(params.liked),
        note: params.feedbackNote.trim(),
        draftTitle: params.draftTitle,
      });
    } else if (typeof params.liked === 'boolean' && params.liked) {
      db.recordCreativeFeedback(params.genre, {
        liked: true,
        note: `Author approved style on "${params.draftTitle || 'draft'}"`,
        draftTitle: params.draftTitle,
      });
    }

    const updatedProfile = db.getCreativeProfile(params.genre);
    const ai = this.getClient();

    const evidenceParts: string[] = [];
    if (params.sampleExcerpt?.trim()) {
      evidenceParts.push(`NEW AUTHOR WRITING SAMPLE ("${params.sampleTitle || 'Untitled'}"):\n${params.sampleExcerpt.trim().slice(0, 2000)}`);
    }
    if (params.feedbackNote?.trim()) {
      evidenceParts.push(`AUTHOR CRITIQUE (${params.liked ? 'LIKED' : 'NEEDS ADJUSTMENT'}): ${params.feedbackNote.trim()}`);
    }
    if (params.originalDraft && params.editedDraft && params.originalDraft.trim() !== params.editedDraft.trim()) {
      evidenceParts.push(
        `AUTHOR DIRECTLY EDITED DRAFT (Learn what they changed!):\n--- BEFORE ---\n${params.originalDraft.slice(0, 1200)}\n--- AFTER (PREFERRED BY AUTHOR) ---\n${params.editedDraft.slice(0, 1200)}`
      );
    }
    if (evidenceParts.length === 0 && params.liked) {
      evidenceParts.push(`AUTHOR MARKED "${params.draftTitle || 'current draft'}" AS STRONG — reinforce existing style patterns.`);
    }

    if (ai && evidenceParts.length > 0) {
      try {
        const analysisPrompt = `You are Zaric's Adaptive Creative Craft Analyzer for genre: ${params.genre.toUpperCase()}.
Analyze the user's writing sample, critique feedback, or manual edits below and update their personal style profile so future ${params.genre} output matches their exact voice, rhythm, imagery, and preferences.

CURRENT PROFILE:
- Summary: ${updatedProfile.styleSummary}
- Current Rules: ${JSON.stringify(updatedProfile.learnedRules)}
- Current Influences: ${JSON.stringify(updatedProfile.influences)}

NEW LEARNING EVIDENCE:
${evidenceParts.join('\n\n')}

Distill concrete, specific craft rules (not vague praise). Keep the list tight (4 to 8 rules). Return JSON matching the schema.`;

        const res = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: analysisPrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                styleSummary: {
                  type: Type.STRING,
                  description: 'Updated 1-2 sentence description of the author’s preferred voice, cadence, and craft.',
                },
                learnedRules: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '4 to 8 concrete, actionable writing rules derived from the samples and feedback.',
                },
                influences: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '2 to 4 succinct stylistic tags or craft techniques.',
                },
                learnedChangeNote: {
                  type: Type.STRING,
                  description: '1 short sentence explaining what Zaric just adapted.',
                },
              },
              required: ['styleSummary', 'learnedRules', 'influences', 'learnedChangeNote'],
            },
          },
        });

        const parsed = JSON.parse(res.text || '{}');
        if (parsed.styleSummary && Array.isArray(parsed.learnedRules)) {
          const saved = db.updateCreativeProfile(params.genre, {
            styleSummary: parsed.styleSummary,
            learnedRules: parsed.learnedRules.slice(0, 8),
            influences: Array.isArray(parsed.influences) ? parsed.influences.slice(0, 5) : updatedProfile.influences,
            sessionsTrained: updatedProfile.sessionsTrained + 1,
          });
          return {
            profile: saved,
            learnedSummary: parsed.learnedChangeNote || `Adapted ${params.genre} style profile.`,
          };
        }
      } catch (err: any) {
        console.warn('[CreativeWritingEngine] Gemini style learning fallback:', err?.message || err);
      }
    }

    const nextRules = [...updatedProfile.learnedRules];
    if (params.feedbackNote?.trim()) {
      const rule = params.liked
        ? `Keep doing: ${params.feedbackNote.trim()}`
        : `Adjust craft: ${params.feedbackNote.trim()}`;
      nextRules.unshift(rule);
    } else if (params.sampleTitle?.trim()) {
      nextRules.unshift(`Mirror cadence and diction from author sample "${params.sampleTitle.trim()}".`);
    }

    const saved = db.updateCreativeProfile(params.genre, {
      learnedRules: nextRules.slice(0, 8),
      sessionsTrained: updatedProfile.sessionsTrained + 1,
    });

    return {
      profile: saved,
      learnedSummary: `Updated ${params.genre} adaptive profile (${saved.sessionsTrained} training updates).`,
    };
  }

  public static async generateDraft(params: {
    genre: CreativeGenre;
    prompt: string;
    formatOption: string;
    title?: string;
    draftId?: string;
    existingContent?: string;
    revisionInstruction?: string;
  }): Promise<{ draft: CreativeDraft; profile: CreativeStyleProfile; latencyMs: number }> {
    const startTime = Date.now();
    const adaptiveBlock = this.compileAdaptivePromptBlock(params.genre);

    const isRevision = Boolean(params.existingContent?.trim() && params.revisionInstruction?.trim());
    const userTask = isRevision
      ? `EXISTING DRAFT:\n${params.existingContent}\n\nREVISION / CONTINUATION REQUEST:\n${params.revisionInstruction}\n\nReturn the complete updated piece ready to read, cleanly formatted without meta commentary.`
      : `FORMAT: ${params.formatOption}
TITLE HINT: ${params.title || '(Create a fitting title if helpful)'}
CREATIVE BRIEF:
${params.prompt}

Write a rich, original, publication-grade ${params.genre} piece in the requested format (${params.formatOption}) honoring the learned adaptive style DNA above. Output only the creative piece itself (no "Here is your poem" preamble).`;

    let generatedContent = '';
    const ai = this.getClient();

    if (ai) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: userTask,
          config: {
            systemInstruction: `You are Zaric's Adaptive Creative Writer. Write authentic, vivid, human-cadenced work with high sentence variation, lived sensory specifics, and zero AI buzzwords or templated phrasing.\n\n${adaptiveBlock}`,
          },
        });
        generatedContent = (response.text || '').trim();
      } catch (err: any) {
        console.warn('[CreativeWritingEngine] Gemini generateDraft fallback:', err?.message || err);
      }
    }

    if (!generatedContent) {
      generatedContent = this.deterministicDraftFallback(params.genre, params.formatOption, params.prompt, params.existingContent);
    }

    const inferredTitle =
      params.title?.trim() ||
      params.prompt.trim().slice(0, 42) ||
      `${params.genre.charAt(0).toUpperCase() + params.genre.slice(1)} Draft`;

    const savedDraft = db.saveCreativeDraft({
      id: params.draftId,
      genre: params.genre,
      title: inferredTitle,
      prompt: params.prompt,
      formatOption: params.formatOption,
      content: generatedContent,
    });

    return {
      draft: savedDraft,
      profile: db.getCreativeProfile(params.genre),
      latencyMs: Date.now() - startTime,
    };
  }

  private static deterministicDraftFallback(
    genre: CreativeGenre,
    formatOption: string,
    prompt: string,
    existingContent?: string
  ): string {
    if (existingContent?.trim()) {
      return `${existingContent.trim()}\n\n[Draft note: Connect Gemini API key in environment to unlock full neural revisions.]`;
    }
    switch (genre) {
      case 'poetry':
        return `Red clay cools after the evening rain,\nand purple static hums inside my palms—\nnot waiting for permission,\njust a steady storm learning where to stand.\n\n(${formatOption} · Prompt: ${prompt})`;
      case 'lyrics':
        return `[Verse 1]\nRed dirt road under violet sky\nSteady heartbeat when the thunder rolls by\n\n[Chorus]\nStand your ground till the storm clears out\nIron and lightning without a doubt`;
      case 'book':
        return `The porch light flickered once before the thunder rolled across the field, turning the wet asphalt the color of bruised plums. Zaric kept both hands steady until the violet spark jumped his knuckles—and beside him, Ferrothyn lowered iron wings to match his stride.`;
      case 'movie':
        return `EXT. GRAVEL ROAD - TWILIGHT\n\nStorm clouds bruise the horizon. ZARIC stands beneath a humming power line, galaxy-purple arcs threading quietly between his fingers.\n\nMARINA (O.S.)\nYou're holding it too tight.\n\nZaric turns. MARINA steps from the river fog, calm as standing water.`;
      case 'comedy':
        return `Everybody wants lightning powers until they have to explain to a three-hundred-year-old Dark Elf why an iron dragon can't sit shotgun in a compact sedan.`;
    }
  }
}

import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { GroundingSource } from '../types.ts';
import type { CanonicalAdapterRequest, CanonicalAdapterResponse, ModelProviderAdapter } from './types.ts';
import { ResearchEngine, type SearchResultItem, type WebpageRetrievalResult } from '../research.ts';
import { shouldPerformWebSearch } from './searchIntent.ts';
import { geminiQuotaGuard } from '../gemini_quota.ts';
import { buildDocumentPartWithCleanup } from '../docs_analyzer.ts';

export class GeminiAdapter implements ModelProviderAdapter {
  public providerName: 'gemini' = 'gemini';

  private getClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server. Please set it in Settings > Secrets or the server environment.');
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  private normalizeModelId(requested?: string): string {
    const freeTierModels = new Set([
      'gemini-4-hydrogen',
      'gemini-3.1-flash-lite',
    ]);
    if (!requested || !freeTierModels.has(requested)) {
      return 'gemini-4-hydrogen';
    }
    return requested;
  }

  public async testConnection(modelId: string = 'gemini-4-hydrogen'): Promise<{ success: boolean; latencyMs: number; message: string }> {
    const startTime = Date.now();
    const normalizedModel = this.normalizeModelId(modelId);
    let ai: GoogleGenAI;
    try {
      ai = this.getClient();
    } catch (err: any) {
      return {
        success: false,
        latencyMs: Date.now() - startTime,
        message: `Gemini connection failed: ${err?.message || 'Missing GEMINI_API_KEY'}`,
      };
    }

    const candidates = Array.from(new Set([normalizedModel, 'gemini-3.1-flash-lite'])).filter(
      c => !geminiQuotaGuard.isModelInCooldown(c)
    );
    const orderedCandidates =
      candidates.length > 0 ? candidates : Array.from(new Set([normalizedModel, 'gemini-3.1-flash-lite']));
    let lastError = 'Unknown Gemini API error';

    for (const candidate of orderedCandidates) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const response = await ai.models.generateContent({
            model: candidate,
            contents: 'Ping: return single word "PONG".',
            config: candidate.startsWith('gemini-4-')
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : undefined,
          });
          const latencyMs = Date.now() - startTime;
          const text = response.text || '';
          const fallbackNote =
            candidate !== normalizedModel
              ? ` (${normalizedModel} is experiencing temporary high demand; verified via fallback ${candidate})`
              : '';
          return {
            success: true,
            latencyMs,
            message: `Connection verified. Response: "${text.trim()}". Model: ${candidate}${fallbackNote}`,
          };
        } catch (err: any) {
          const quotaInfo = geminiQuotaGuard.recordQuotaError(candidate, err);
          if (quotaInfo.isQuota) {
            lastError = quotaInfo.summary;
            break;
          }
          lastError = err?.message || String(err);
          const isTransient =
            lastError.includes('503') ||
            lastError.includes('UNAVAILABLE') ||
            lastError.includes('high demand');
          if (!isTransient) {
            return {
              success: false,
              latencyMs: Date.now() - startTime,
              message: `Gemini connection failed: ${lastError}`,
            };
          }
          if (attempt === 0) {
            await new Promise(resolve => setTimeout(resolve, 600));
          }
        }
      }
    }

    return {
      success: false,
      latencyMs: Date.now() - startTime,
      message: `Gemini connection failed: ${lastError}`,
    };
  }

  public async generate(request: CanonicalAdapterRequest): Promise<CanonicalAdapterResponse> {
    const startTime = Date.now();
    const useSearchGrounding = shouldPerformWebSearch(
      request.currentUserMessage,
      Boolean(request.grounding?.search)
    );
    const effectiveRequest: CanonicalAdapterRequest = {
      ...request,
      grounding: {
        search: useSearchGrounding,
        maps: Boolean(request.grounding?.maps),
      },
    };

    let ai: GoogleGenAI;
    try {
      ai = this.getClient();
    } catch (keyErr: any) {
      if (request.documentAttachment?.dataUrl) {
        throw new Error(
          keyErr?.message || 'GEMINI_API_KEY is required in Settings > Secrets to analyze uploaded documents.'
        );
      }
      // Key missing: seamlessly use internal Ra core (which also supports web search fallback)
      const { RaSolarCoreAdapter } = await import('./core.ts');
      const coreAdapter = new RaSolarCoreAdapter();
      const res = await coreAdapter.generate(effectiveRequest);
      return {
        ...res,
        provider: 'gemini',
        modelId: 'ra-solar-core-v2',
      };
    }

    const docHandle = request.documentAttachment?.dataUrl
      ? await buildDocumentPartWithCleanup(ai, {
          fileName: request.documentAttachment.name || 'document.pdf',
          mimeType: request.documentAttachment.mimeType,
          dataUrl: request.documentAttachment.dataUrl,
        })
      : null;

    try {
    const requestedModel = request.documentAttachment?.dataUrl
      ? 'gemini-4-hydrogen'
      : this.normalizeModelId(request.modelId);
    const allModels = Array.from(
      new Set([
        requestedModel,
        'gemini-3.1-flash-lite',
        'gemini-4-hydrogen',
      ])
    );
    const activeModels = allModels.filter(m => !geminiQuotaGuard.isModelInCooldown(m));
    const modelsToTry = activeModels.length > 0 ? activeModels : [];

    // Format conversation history for Gemini contents
    const contents: Array<{ role: 'user' | 'model'; parts: Array<any> }> = [];

    for (const msg of request.recentMessages) {
      if (msg.role === 'system') continue;
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      });
    }

    const currentUserParts: Array<any> = [];
    if (docHandle) {
      currentUserParts.push(docHandle.part);
    }
    if (request.imageAttachment?.dataUrl) {
      const dataUrl = request.imageAttachment.dataUrl;
      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      if (base64Data) {
        currentUserParts.push({
          inlineData: {
            mimeType: request.imageAttachment.mimeType || 'image/jpeg',
            data: base64Data,
          },
        });
      }
    }
    currentUserParts.push({ text: request.currentUserMessage });

    contents.push({
      role: 'user',
      parts: currentUserParts,
    });

    // Configure grounding tools (Note: googleMaps cannot be combined with googleSearch or urlContext)
    const tools: any[] = [];
    const urlsInMessage = request.currentUserMessage.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) || [];
    const hasUrlsInMessage = urlsInMessage.length > 0;
    if (useSearchGrounding) {
      tools.push({ googleSearch: {} });
      if (hasUrlsInMessage) {
        tools.push({ urlContext: {} });
      }
    } else if (request.grounding?.maps) {
      tools.push({ googleMaps: {} });
    }

    const systemInstructionWithGrounding = useSearchGrounding
      ? `${request.systemPromptCompiled}\n\n[REAL-TIME GOOGLE SEARCH GROUNDING ACTIVE]\nCurrent Date/Time: ${new Date().toISOString()}\nYou have live access to Google Search across all public information sites. Search for up-to-date facts, verify claims across multiple authoritative sources, and deliver clear, balanced, objective answers.`
      : request.systemPromptCompiled;

    const timeoutMs =
      requestedModel.startsWith('gemini-4-')
        ? 28000
        : tools.length > 0
        ? 24000
        : 20000;
    let nativeToolFailed = false;

    for (const currentModel of modelsToTry) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const config: any = {
          systemInstruction: systemInstructionWithGrounding,
        };
        if (currentModel === 'gemini-3.1-flash-lite') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
        } else if (currentModel === 'gemini-4-hydrogen') {
          const isDeepReasoningMode =
            request.taskMode === 'coding' ||
            request.taskMode === 'research' ||
            request.taskMode === 'planning' ||
            request.taskMode === 'security';
          config.thinkingConfig = {
            thinkingLevel: isDeepReasoningMode ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
          };
        }
        if (tools.length > 0) {
          config.tools = tools;
        }

        const callPromise = ai.models.generateContent({
          model: currentModel,
          contents,
          config,
        });

        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Gemini API call timed out after ${timeoutMs}ms`)), timeoutMs);
        });

        const response: any = await Promise.race([callPromise, timeoutPromise]);
        if (timer) clearTimeout(timer);

        const latencyMs = Date.now() - startTime;
        const responseText = response.text || '';

        const { sources, searchQueries } = this.extractGroundingMetadata(response);
        const suggestedMemories = this.detectSuggestedMemories(responseText, request.currentUserMessage);
        const proposedToolCalls = this.detectProposedToolCalls(responseText);

        return {
          content: responseText,
          provider: 'gemini',
          modelId: currentModel,
          latencyMs,
          suggestedMemories,
          proposedToolCalls,
          groundingSources: sources.length > 0 ? sources : undefined,
          searchQueries: searchQueries.length > 0 ? searchQueries : undefined,
        };
      } catch (err: any) {
        if (timer) clearTimeout(timer);
        const errMsg = err?.message || String(err);
        const quotaInfo = geminiQuotaGuard.recordQuotaError(currentModel, err);
        if (quotaInfo.isQuota) {
          continue;
        }

        if (tools.length > 0) {
          nativeToolFailed = true;
          // If the tool payload itself is rejected (400 / INVALID_ARGUMENT / tool error), break immediately to hybrid web grounding
          if (
            errMsg.includes('400') ||
            errMsg.includes('INVALID_ARGUMENT') ||
            errMsg.toLowerCase().includes('tool') ||
            errMsg.toLowerCase().includes('search')
          ) {
            break;
          }
        }

        // Retry next model on transient / permission / alias / timeout errors
        if (
          errMsg.includes('503') ||
          errMsg.includes('high demand') ||
          errMsg.includes('429') ||
          errMsg.includes('404') ||
          errMsg.includes('NOT_FOUND') ||
          errMsg.includes('403') ||
          errMsg.includes('PERMISSION_DENIED') ||
          errMsg.includes('timed out')
        ) {
          continue;
        }
        break;
      }
    }

    // Hybrid Multi-Site Search Grounding Fallback:
    // If native Gemini tool execution (googleSearch/urlContext/googleMaps) failed,
    // retrieve real-time results across DuckDuckGo + Google News + Wikipedia + explicit site URLs
    // and let Gemini synthesize an accurate answer from those live sources without config.tools.
    if (nativeToolFailed && (useSearchGrounding || request.grounding?.maps)) {
      const hybridResult = await this.generateWithHybridWebGrounding(
        ai,
        effectiveRequest,
        modelsToTry,
        contents.slice(0, -1),
        urlsInMessage,
        startTime
      );
      if (hybridResult) {
        return hybridResult;
      }
    }

    // If cloud models encountered errors, seamlessly sustain conversation (and web search if requested) via Ra Solar Core
    const { RaSolarCoreAdapter } = await import('./core.ts');
    const coreAdapter = new RaSolarCoreAdapter();
    const coreResponse = await coreAdapter.generate(effectiveRequest);
    const latencyMs = Date.now() - startTime;

    return {
      ...coreResponse,
      provider: 'gemini',
      modelId: 'ra-solar-core-resilient',
      latencyMs,
    };
    } finally {
      if (docHandle) {
        await docHandle.cleanup();
      }
    }
  }

  private async generateWithHybridWebGrounding(
    ai: GoogleGenAI,
    request: CanonicalAdapterRequest,
    modelsToTry: string[],
    priorContents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
    urlsInMessage: string[],
    startTime: number
  ): Promise<CanonicalAdapterResponse | null> {
    try {
      const searchSources: GroundingSource[] = [];
      const seenUrls = new Set<string>();
      let searchQueries: string[] = [];
      let webResults: SearchResultItem[] = [];
      const retrievedPages: WebpageRetrievalResult[] = [];

      if (request.grounding?.search) {
        const cleanedQuery = request.currentUserMessage
          .replace(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi, ' ')
          .replace(/^(can you\s+|please\s+)?(search the web for|search google for|search for|search|google|look up)\s+/i, '')
          .trim();

        let searchTimeout: ReturnType<typeof setTimeout> | undefined;
        const retrievalTask = Promise.all([
          cleanedQuery.length >= 2
            ? ResearchEngine.searchWeb(cleanedQuery, 4)
            : Promise.resolve({ query: cleanedQuery, results: [] as SearchResultItem[], searchProvider: 'None', retrievedAt: '' }),
          urlsInMessage.length > 0
            ? Promise.allSettled(urlsInMessage.slice(0, 1).map(url => ResearchEngine.retrievePage(url, 1400)))
            : Promise.resolve([] as PromiseSettledResult<WebpageRetrievalResult>[]),
        ]);

        const boundedRetrieval = await Promise.race([
          retrievalTask,
          new Promise<[ { query: string; results: SearchResultItem[]; searchProvider: string; retrievedAt: string }, PromiseSettledResult<WebpageRetrievalResult>[] ]>(
            resolve => {
              searchTimeout = setTimeout(
                () =>
                  resolve([
                    { query: cleanedQuery, results: [], searchProvider: 'Timeout', retrievedAt: '' },
                    [],
                  ]),
                6000
              );
            }
          ),
        ]).finally(() => {
          if (searchTimeout) clearTimeout(searchTimeout);
        });

        const [searchRes, explicitPageResults] = boundedRetrieval;
        webResults = (searchRes.results || []).slice(0, 4);
        if (cleanedQuery) {
          searchQueries = [cleanedQuery];
        }

        for (const settled of explicitPageResults) {
          if (settled.status === 'fulfilled') {
            retrievedPages.push(settled.value);
          }
        }
      }

      for (const item of webResults) {
        if (!item.url || seenUrls.has(item.url)) continue;
        seenUrls.add(item.url);
        let domain = '';
        try {
          domain = new URL(item.url).hostname.replace(/^www\./, '');
        } catch {
          domain = '';
        }
        searchSources.push({
          title: item.title,
          url: item.url,
          domain,
          type: 'web',
        });
      }

      for (const page of retrievedPages) {
        if (!page.url || seenUrls.has(page.url)) continue;
        seenUrls.add(page.url);
        let domain = '';
        try {
          domain = new URL(page.url).hostname.replace(/^www\./, '');
        } catch {
          domain = '';
        }
        searchSources.push({
          title: page.title || domain || 'Web Page',
          url: page.url,
          domain,
          type: 'web',
        });
      }

      // Build compact grounded prompt payload for fast, reliable synthesis
      const contextSections: string[] = [];
      if (webResults.length > 0) {
        const formattedResults = webResults
          .map((r, i) => `[Source ${i + 1}] ${r.title} (${r.url})\nSummary: ${(r.snippet || '').slice(0, 260)}`)
          .join('\n\n');
        contextSections.push(`LIVE WEB SEARCH RESULTS (${new Date().toISOString()}):\n${formattedResults}`);
      }
      if (retrievedPages.length > 0) {
        const formattedPages = retrievedPages
          .map((p, i) => `[Site ${i + 1}] ${p.title} (${p.url})\nExcerpt:\n${(p.content || '').slice(0, 1400)}`)
          .join('\n\n');
        contextSections.push(`WEBSITE EXCERPT:\n${formattedPages}`);
      }

      const groundedUserPrompt = contextSections.length > 0
        ? `${request.currentUserMessage}\n\n---\n${contextSections.join('\n\n')}\n---\nInstructions: Synthesize a clear, direct, accurate answer using the live web sources above.`
        : request.currentUserMessage;

      const compactPrior = priorContents.slice(-4).map(turn => ({
        role: turn.role,
        parts: turn.parts.map(p => ({ text: p.text.slice(0, 800) })),
      }));

      const groundedContents = [
        ...compactPrior,
        {
          role: 'user' as const,
          parts: [{ text: groundedUserPrompt }],
        },
      ];

      // Order fastest reliable model first if requested model already timed out
      const orderedFallbackModels = Array.from(
        new Set([...modelsToTry, 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'])
      ).filter(m => !geminiQuotaGuard.isModelInCooldown(m));

      for (const currentModel of orderedFallbackModels) {
        let hybridTimer: ReturnType<typeof setTimeout> | undefined;
        try {
          const hybridConfig: any = {
            systemInstruction: `${request.systemPromptCompiled}\n\n[HYBRID REAL-TIME WEB GROUNDING]\nCurrent Date/Time: ${new Date().toISOString()}\nUse the live web search snippets and retrieved page excerpts provided in the user prompt to give an up-to-date, fact-checked, neutral answer.`,
          };
          if (currentModel === 'gemini-3.1-flash-lite') {
            hybridConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
          } else if (currentModel === 'gemini-4-hydrogen' && request.taskMode === 'general') {
            hybridConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
          }

          const callPromise = ai.models.generateContent({
            model: currentModel,
            contents: groundedContents,
            config: hybridConfig,
          });

          const hybridTimeoutMs = currentModel === 'gemini-3.1-flash-lite' ? 24000 : 28000;
          const timeoutPromise = new Promise<never>((_, reject) => {
            hybridTimer = setTimeout(
              () => reject(new Error(`Gemini hybrid fallback timed out after ${hybridTimeoutMs}ms`)),
              hybridTimeoutMs
            );
          });

          const response: any = await Promise.race([callPromise, timeoutPromise]);
          if (hybridTimer) clearTimeout(hybridTimer);
          const responseText = response?.text || '';
          if (!responseText.trim()) continue;

          const latencyMs = Date.now() - startTime;
          const suggestedMemories = this.detectSuggestedMemories(responseText, request.currentUserMessage);
          const proposedToolCalls = this.detectProposedToolCalls(responseText);

          return {
            content: responseText,
            provider: 'gemini',
            modelId: currentModel,
            latencyMs,
            suggestedMemories,
            proposedToolCalls,
            groundingSources: searchSources.length > 0 ? searchSources : undefined,
            searchQueries: searchQueries.length > 0 ? searchQueries : undefined,
          };
        } catch (err: any) {
          if (hybridTimer) clearTimeout(hybridTimer);
          geminiQuotaGuard.recordQuotaError(currentModel, err);
        }
      }

      return null;
    } catch {
      return null;
    }
  }

  private extractGroundingMetadata(response: any): {
    sources: GroundingSource[];
    searchQueries: string[];
  } {
    const metadata = response?.candidates?.[0]?.groundingMetadata;
    if (!metadata) {
      return { sources: [], searchQueries: [] };
    }

    const seenUrls = new Set<string>();
    const sources: GroundingSource[] = [];

    const chunks = Array.isArray(metadata.groundingChunks) ? metadata.groundingChunks : [];
    for (const chunk of chunks) {
      if (chunk?.web?.uri && !seenUrls.has(chunk.web.uri)) {
        seenUrls.add(chunk.web.uri);
        let domain = '';
        try {
          domain = new URL(chunk.web.uri).hostname.replace(/^www\./, '');
        } catch {
          domain = '';
        }
        sources.push({
          title: chunk.web.title || domain || 'Web Source',
          url: chunk.web.uri,
          domain,
          type: 'web',
        });
      } else if (chunk?.maps?.uri && !seenUrls.has(chunk.maps.uri)) {
        seenUrls.add(chunk.maps.uri);
        sources.push({
          title: chunk.maps.title || 'Google Maps Place',
          url: chunk.maps.uri,
          domain: 'maps.google.com',
          type: 'maps',
        });
      }
    }

    const searchQueries: string[] = Array.isArray(metadata.webSearchQueries)
      ? metadata.webSearchQueries.filter((q: any) => typeof q === 'string' && q.trim().length > 0)
      : [];

    return { sources, searchQueries };
  }

  private detectSuggestedMemories(text: string, userMsg: string): CanonicalAdapterResponse['suggestedMemories'] {
    const list: NonNullable<CanonicalAdapterResponse['suggestedMemories']> = [];

    // Check if user stated an explicit fact or idea e.g. "My favorite..." or "Remember that..."
    const lowerUser = userMsg.toLowerCase();
    if (lowerUser.startsWith('remember ') || lowerUser.startsWith('note that ') || lowerUser.startsWith('idea:')) {
      list.push({
        category: lowerUser.startsWith('idea:') ? 'idea' : 'user_fact',
        content: userMsg.replace(/^(remember|note that|idea:)\s*/i, '').trim(),
        source: 'Explicit user statement in chat',
      });
    }

    // Check if Ra's response explicitly marked an idea or decision
    const ideaMatch = text.match(/\[Idea Vault Recorded\]:\s*(.+)/i);
    if (ideaMatch) {
      list.push({
        category: 'idea',
        content: ideaMatch[1].trim(),
        source: 'Identified during discussion',
      });
    }

    return list.length > 0 ? list : undefined;
  }

  private detectProposedToolCalls(text: string): CanonicalAdapterResponse['proposedToolCalls'] {
    const list: NonNullable<CanonicalAdapterResponse['proposedToolCalls']> = [];

    // Detect file creation / proposal blocks: ```file:path/to/file or [PROPOSE_FILE: path]
    const fileProposalRegex = /(?:```(?:file:|save:)([^\n]+)\n([\s\S]*?)```|\[PROPOSE_FILE:\s*([^\]]+)\]\s*```(?:\w+)?\n([\s\S]*?)```)/g;
    let match: RegExpExecArray | null;

    while ((match = fileProposalRegex.exec(text)) !== null) {
      const path1 = match[1] || match[3];
      const code1 = match[2] || match[4];
      if (path1 && code1) {
        list.push({
          toolName: 'propose_file_change',
          parameters: {
            filePath: path1.trim(),
            content: code1.trim(),
            operation: 'create',
          },
          reasoning: `Ra proposed generating/modifying file: ${path1.trim()}`,
        });
      }
    }

    return list.length > 0 ? list : undefined;
  }
}

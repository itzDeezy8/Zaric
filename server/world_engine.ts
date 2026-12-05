import type { Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db } from './db.ts';
import { ResearchEngine } from './research.ts';
import { geminiQuotaGuard } from './gemini_quota.ts';
import { generateThreeDCreation, generateUnrealWorldBlueprint } from './studio_builder.ts';
import type {
  ComparativeWisdomEntry,
  ThreeDPartSpec,
  VirtualWorldConnectionConfig,
  WorldAssetSourceType,
  WorldCreationEntry,
  WorldDeployedAsset,
  WorldDomainTag,
  WorldEngineState,
  WorldEntityKind,
} from './types.ts';

const worldStreamSubscribers = new Set<Response>();

export function subscribeWorldStream(res: Response) {
  worldStreamSubscribers.add(res);
  res.on('close', () => {
    worldStreamSubscribers.delete(res);
  });
}

export function broadcastWorldEvent(eventName: string, payload: unknown) {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const subscriber of Array.from(worldStreamSubscribers)) {
    try {
      subscriber.write(frame);
    } catch {
      worldStreamSubscribers.delete(subscriber);
    }
  }
}

function validatePublicWebhookUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Webhook URL must use http:// or https:// protocol.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host === '169.254.169.254' ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error('Private or loopback webhook hosts are blocked for security.');
  }
  return parsed;
}

export async function pushPayloadToConnectedWorld(
  connection: VirtualWorldConnectionConfig,
  eventType: 'asset_deployed' | 'asset_updated' | 'asset_removed' | 'world_sync',
  assetOrPayload: unknown,
  worldTitle: string
): Promise<{
  status: 'pushed' | 'local_manifest' | 'failed';
  message: string;
  httpStatus?: number;
}> {
  const cleanWebhook = (connection.webhookUrl || '').trim();
  if (!cleanWebhook) {
    return {
      status: 'local_manifest',
      message: `Live on "${connection.connectedWorldName}" SSE stream & World Manifest (add a Push Webhook URL anytime for outbound HTTP push).`,
    };
  }

  try {
    const validated = validatePublicWebhookUrl(cleanWebhook);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Ra-Authority': 'full_sovereign',
      'X-Ra-Event': eventType,
    };
    if (connection.authToken) {
      const hdrName = (connection.authHeaderName || 'Authorization').trim();
      const val =
        hdrName.toLowerCase() === 'authorization' &&
        !/^(Bearer|Basic|ApiKey)\s+/i.test(connection.authToken)
          ? `Bearer ${connection.authToken}`
          : connection.authToken;
      headers[hdrName] = val;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const response = await fetch(validated.toString(), {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        source: 'Ra Sovereign World Architect',
        authority: 'full_sovereign',
        platform: connection.platform,
        connectedWorldName: connection.connectedWorldName,
        worldTitle,
        eventType,
        timestamp: new Date().toISOString(),
        payload: assetOrPayload,
      }),
    });
    clearTimeout(timer);

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        status: 'failed',
        httpStatus: response.status,
        message: `Webhook returned HTTP ${response.status}${errText ? `: ${errText.slice(0, 120)}` : ''}. Asset remains live in Ra World Manifest & SSE stream.`,
      };
    }

    return {
      status: 'pushed',
      httpStatus: response.status,
      message: `Pushed live to "${connection.connectedWorldName}" webhook (HTTP ${response.status}).`,
    };
  } catch (err: any) {
    return {
      status: 'failed',
      message: `${err?.message || 'Webhook push failed'}. Asset remains live in Ra World Manifest & SSE stream.`,
    };
  }
}

export const WORLD_TRADITION_CATALOG: Record<
  WorldDomainTag,
  { label: string; traditions: string[] }
> = {
  religion_spirituality: {
    label: 'Religions & Spiritualities',
    traditions: [
      'Buddhism (Zen & Vajrayana)',
      'Hinduism (Vedanta & Chakras)',
      'Taoism (Wu Wei & Five Elements)',
      'Shinto (Kami & Sacred Shrines)',
      'Sufism (Heart Mysticism)',
      'Kabbalah (Tree of Life & Sefirot)',
      'Christian Mysticism (Seraphic Light)',
      'Sikhism (Khalsa & Ik Onkar)',
      'Indigenous Shamanism & Dreamtime',
      'Hermeticism (Alchemy & Correspondences)',
      'Yoruba Ifa (Orisha Cosmology)',
      'Jainism (Ahimsa & Cosmic Cycles)',
    ],
  },
  mythology: {
    label: 'World Mythologies',
    traditions: [
      'Norse Mythology (Yggdrasil & Runes)',
      'Greek Mythology (Olympus & Orphic Mysteries)',
      'Egyptian Mythology (Maat & Duat)',
      'Mesoamerican (Quetzalcoatl & Sun Ages)',
      'Celtic Mythology (Sidhe & Druidic Groves)',
      'Mesopotamian (Sumerian Ziggurats & Enki)',
      'Japanese Folklore (Yokai & Astral Spirits)',
      'Polynesian Wayfinding & Maui Legends',
      'Slavic Folklore (Leshy & World Oak)',
    ],
  },
  real_world: {
    label: 'Real-World Cultures & Wonders',
    traditions: [
      'Silk Road Caravan Cities',
      'Ancient Sacred Architecture',
      'Renaissance Alchemical Guilds',
      'Martial Monastery Disciplines',
      'Oceanic Star Navigation',
      'Himalayan Sky Sanctuaries',
    ],
  },
  fantasy: {
    label: 'Fantasy Worlds',
    traditions: [
      'High-Fantasy Arcane Academies',
      'Cultivation & Qi Ascension Realms',
      'Floating Sky-Citadel Kingdoms',
      'Clockwork & Runic Craftsmanship',
      'Planar Crossroads & Portal Taverns',
    ],
  },
  anime: {
    label: 'Anime Worlds',
    traditions: [
      'Shonen Spirit Contracts & Tournament Arcs',
      'Ghibli-Style Spirit Bathhouses & Forest Gods',
      'Isekai Guild Ranks & Relic Dungeons',
      'Astral Mecha & Resonance Pilots',
      'Celestial Martial Arts & Aura Domains',
    ],
  },
  cartoon: {
    label: 'Cartoon Worlds',
    traditions: [
      'Saturday-Morning Toon Physics & Squash-Stretch',
      'Cel-Shaded Candy & Starlight Realms',
      'Rubber-Hose Cosmic Dimensions',
      'Pocket-Sized Monster Tamer Towns',
      'Whimsical Portal-Hopping Treehouse Worlds',
    ],
  },
};

const ALL_KINDS: WorldEntityKind[] = [
  'realm',
  'faction',
  'character_npc',
  'power_system',
  'artifact',
  'quest_event',
];

export function buildBase44IntegrationKit(baseUrl: string) {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const targetEditorUrl =
    'https://app.base44.com/apps/6b05a0a83a12f194a740dce6/editor/preview';

  const endpoints = {
    worldState: `${cleanBase}/api/world-engine/state`,
    worldManifest: `${cleanBase}/api/world-engine/manifest`,
    worldStream: `${cleanBase}/api/world-engine/stream`,
    publishToWorld: `${cleanBase}/api/world-engine/publish`,
    evolveWorld: `${cleanBase}/api/world-engine/evolve`,
    liveBridge: `${cleanBase}/api/unity/bridge`,
    chat: `${cleanBase}/api/chat`,
  };

  const base44BuilderPrompt = [
    `Connect this Base44 virtual world in real time to Ra (Sovereign World Architect) at ${cleanBase}.`,
    `1. Load initial world state + all creations Ra has placed into the world from GET ${endpoints.worldManifest} (returns deployedAssets[] with 3D Unreal actors & physics settings, 3D parts, playable mini-apps/games, music, and lore creations[]).`,
    `2. Subscribe to EventSource(${endpoints.worldStream}) so whenever Ra creates a new 3D object, Unreal physics arena, app/game, or lore and drops it into the virtual world ("asset_deployed", "asset_updated", "asset_removed"), Base44 spawns/updates/removes it immediately in-world.`,
    `3. Render each deployedAsset by zone & transform (3D geometry via parts[]/actors[], interactive HTML5 iframe for appHtml games/tools, audio for audioDataUrl, or lore cards).`,
    `4. For autonomous evolution or NPC dialogue, call POST ${endpoints.evolveWorld} or POST ${endpoints.liveBridge}.`,
  ].join('\n');

  const base44ClientCode = `// Sovereign Live Bridge for Base44 (https://app.base44.com/apps/6b05a0a83a12f194a740dce6/editor/preview)
const RA_BASE_URL = "${cleanBase}";

/**
 * Fetches the authoritative Virtual World Manifest (includes deployedAssets[] Ra put in-world + lore creations[]).
 */
export async function fetchRaWorldManifest(accessToken = "") {
  const headers = accessToken ? { "X-Ra-Token": accessToken } : {};
  const res = await fetch(\`\${RA_BASE_URL}/api/world-engine/manifest\`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to load Ra World Manifest");
  return data;
}

/**
 * Real-time SSE listener: fires immediately whenever Ra deploys, updates, or removes an asset in your virtual world.
 */
export function subscribeToRaWorldUpdates(handlers = {}) {
  const es = new EventSource(\`\${RA_BASE_URL}/api/world-engine/stream\`);
  es.addEventListener("asset_deployed", e => handlers.onAssetDeployed?.(JSON.parse(e.data)));
  es.addEventListener("asset_updated", e => handlers.onAssetUpdated?.(JSON.parse(e.data)));
  es.addEventListener("asset_removed", e => handlers.onAssetRemoved?.(JSON.parse(e.data)));
  es.addEventListener("world_sync", e => handlers.onWorldSync?.(JSON.parse(e.data)));
  return () => es.close();
}

export async function fetchRaWorldState(accessToken = "") {
  const headers = accessToken ? { "X-Ra-Token": accessToken } : {};
  const res = await fetch(\`\${RA_BASE_URL}/api/world-engine/state\`, { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to load Ra World State");
  return data.state;
}

export async function evolveWorldNext(options = { mode: "autonomous" }, accessToken = "") {
  const headers = {
    "Content-Type": "application/json",
    ...(accessToken ? { "X-Ra-Token": accessToken } : {}),
  };
  const res = await fetch(\`\${RA_BASE_URL}/api/world-engine/evolve\`, {
    method: "POST",
    headers,
    body: JSON.stringify(options),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to evolve game world");
  return data;
}

export async function sendGameBridgeEvent(eventType, gameObject, payload, accessToken = "") {
  const headers = {
    "Content-Type": "application/json",
    ...(accessToken ? { "X-Ra-Token": accessToken } : {}),
  };
  const res = await fetch(\`\${RA_BASE_URL}/api/unity/bridge\`, {
    method: "POST",
    headers,
    body: JSON.stringify({ eventType, gameObject, payload }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Ra bridge call failed");
  return data;
}
`;

  return {
    baseUrl: cleanBase,
    targetEditorUrl,
    endpoints,
    base44BuilderPrompt,
    base44ClientCode,
  };
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickAutonomousBlueprint(state: WorldEngineState): {
  domains: WorldDomainTag[];
  traditions: string[];
  kind: WorldEntityKind;
  learnedTopic: string;
  searchQueries: string[];
} {
  const usedSet = new Set(state.learnedTopics.map(t => t.toLowerCase()));
  const nextKind = ALL_KINDS[state.evolutionCount % ALL_KINDS.length];

  const spiritualPool = WORLD_TRADITION_CATALOG.religion_spirituality.traditions;
  const mythOrRealPool = [
    ...WORLD_TRADITION_CATALOG.mythology.traditions,
    ...WORLD_TRADITION_CATALOG.real_world.traditions,
  ];
  const stylisedPool = [
    ...WORLD_TRADITION_CATALOG.anime.traditions,
    ...WORLD_TRADITION_CATALOG.cartoon.traditions,
    ...WORLD_TRADITION_CATALOG.fantasy.traditions,
  ];

  // Try several combinations to avoid repeating already-learned traditions
  let chosenSpirit = pickRandom(spiritualPool);
  let chosenMyth = pickRandom(mythOrRealPool);
  let chosenStyle = pickRandom(stylisedPool);

  for (let i = 0; i < 16; i++) {
    const s = pickRandom(spiritualPool);
    const m = pickRandom(mythOrRealPool);
    const st = pickRandom(stylisedPool);
    const label = `${s} + ${m} + ${st}`.toLowerCase();
    if (!usedSet.has(label)) {
      chosenSpirit = s;
      chosenMyth = m;
      chosenStyle = st;
      break;
    }
  }

  const domains: WorldDomainTag[] = ['religion_spirituality', 'mythology'];
  if (WORLD_TRADITION_CATALOG.anime.traditions.includes(chosenStyle)) {
    domains.push('anime');
  } else if (WORLD_TRADITION_CATALOG.cartoon.traditions.includes(chosenStyle)) {
    domains.push('cartoon');
  } else {
    domains.push('fantasy');
  }

  const cleanSpiritQuery = chosenSpirit.replace(/\(.*?\)/g, '').trim();
  const cleanMythQuery = chosenMyth.replace(/\(.*?\)/g, '').trim();

  return {
    domains,
    traditions: [chosenSpirit, chosenMyth, chosenStyle],
    kind: nextKind,
    learnedTopic: `${chosenSpirit} + ${chosenMyth} + ${chosenStyle}`,
    searchQueries: [
      `${cleanSpiritQuery} core beliefs symbols cosmology`,
      `${cleanMythQuery} sacred stories artifacts worldbuilding`,
    ],
  };
}

export async function evolveWorldFromWeb(params: {
  mode?: 'autonomous' | 'custom';
  traditions?: string[];
  domains?: WorldDomainTag[];
  kind?: WorldEntityKind;
  focusPrompt?: string;
  syncToMemory?: boolean;
}): Promise<{ creation: WorldCreationEntry; state: WorldEngineState }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const currentState = db.getWorldEngineState();
  const mode = params.mode === 'custom' ? 'custom' : 'autonomous';

  let domains: WorldDomainTag[];
  let traditions: string[];
  let kind: WorldEntityKind;
  let learnedTopic: string;
  let searchQueries: string[];

  if (mode === 'custom') {
    traditions = (params.traditions || [])
      .map(t => String(t).trim())
      .filter(Boolean)
      .slice(0, 8);
    if (traditions.length === 0 && !params.focusPrompt?.trim()) {
      throw new Error(
        'Pick at least one tradition/world style or enter a custom prompt to mix into the game world.'
      );
    }
    if (traditions.length === 0 && params.focusPrompt?.trim()) {
      traditions = [params.focusPrompt.trim().slice(0, 60)];
    }
    domains =
      params.domains && params.domains.length > 0
        ? params.domains
        : ['religion_spirituality', 'mythology', 'fantasy'];
    kind =
      params.kind && ALL_KINDS.includes(params.kind)
        ? params.kind
        : ALL_KINDS[currentState.evolutionCount % ALL_KINDS.length];
    learnedTopic = params.focusPrompt?.trim()
      ? `${traditions.join(' + ')} (${params.focusPrompt.trim().slice(0, 50)})`
      : traditions.join(' + ');

    const primaryQuery = traditions
      .slice(0, 2)
      .map(t => t.replace(/\(.*?\)/g, '').trim())
      .join(' ');
    searchQueries = [
      `${primaryQuery} spirituality mythology symbolism`,
      params.focusPrompt?.trim()
        ? `${params.focusPrompt.trim().slice(0, 80)} lore worldbuilding`
        : `${traditions[traditions.length - 1].replace(/\(.*?\)/g, '').trim()} worldbuilding aesthetics`,
    ];
  } else {
    const blueprint = pickAutonomousBlueprint(currentState);
    domains = blueprint.domains;
    traditions = blueprint.traditions;
    kind = params.kind && ALL_KINDS.includes(params.kind) ? params.kind : blueprint.kind;
    learnedTopic = blueprint.learnedTopic;
    searchQueries = blueprint.searchQueries;
  }

  // Live internet research step: learn real cultural/spiritual/mythological concepts from the web
  const searchResponses = await Promise.allSettled(
    searchQueries.map(q => ResearchEngine.searchWeb(q, 3))
  );

  const webNotes: string[] = [];
  const collectedSources: Array<{ title: string; url: string }> = [];
  const seenUrls = new Set<string>();

  for (const res of searchResponses) {
    if (res.status === 'fulfilled' && res.value.results?.length) {
      for (const item of res.value.results) {
        if (item.url && !seenUrls.has(item.url)) {
          seenUrls.add(item.url);
          collectedSources.push({ title: item.title, url: item.url });
        }
        if (item.snippet) {
          webNotes.push(`- [${item.title}]: ${item.snippet}`);
        }
      }
    }
  }

  const existingSummary =
    currentState.creations.length > 0
      ? currentState.creations
          .slice(0, 6)
          .map(c => `${c.name} (${c.kind}: ${c.traditionsUsed.join(', ')})`)
          .join('; ')
      : 'Empty nascent world ready for its founding creations.';

  const prompt = [
    `World Title: "${currentState.worldTitle}"`,
    `Target Entity Kind: ${kind}`,
    `Traditions & Worlds to Mix and Match: ${traditions.join(' + ')}`,
    params.focusPrompt?.trim() ? `Creator Focus: ${params.focusPrompt.trim()}` : '',
    `Existing World Creations (avoid duplicating names, connect lore naturally): ${existingSummary}`,
    '',
    'Live Web Knowledge Learned:',
    webNotes.length > 0
      ? webNotes.slice(0, 6).join('\n')
      : 'Synthesize directly from authentic historical, spiritual, mythological, anime, and cartoon traditions.',
    '',
    'Task: Respectfully blend real elements from these spiritualities/religions, mythologies, real-world cultures, fantasy, anime, and cartoon aesthetics into one vibrant, playable game world building block.',
  ]
    .filter(Boolean)
    .join('\n');

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const modelsToTry = geminiQuotaGuard.pickPreferredModels([
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ]);
  if (modelsToTry.length === 0) {
    throw new Error(geminiQuotaGuard.getCooldownNotice(['gemini-3.1-flash-lite', 'gemini-4-hydrogen']));
  }
  let lastErr: unknown = null;

  for (const model of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          thinkingConfig:
            model === 'gemini-4-hydrogen'
              ? { thinkingLevel: ThinkingLevel.LOW }
              : { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            'You are Ra, an autonomous game-world creator engine. You study real world religions, spiritualities, mythologies, real-world cultures, fantasy, anime, and cartoon physics, and fuse them into respectful, original, immediately playable game world lore, mechanics, NPCs, artifacts, and quests.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: {
                type: Type.STRING,
                description: 'Evocative name of this realm, faction, NPC, power system, artifact, or quest.',
              },
              summary: {
                type: Type.STRING,
                description: '1-2 concise sentences summarizing how the traditions fuse in gameplay.',
              },
              lore: {
                type: Type.STRING,
                description: 'Rich 1-2 paragraph world lore weaving real cultural/spiritual motifs with the stylized genre.',
              },
              gameplayMechanics: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-5 concrete game mechanics, abilities, stats, or rules ready for Base44/Unity/Godot.',
              },
              dialogueSample: {
                type: Type.STRING,
                description: 'A memorable in-game line or blessing/challenge spoken within this creation.',
              },
              visualStyle: {
                type: Type.STRING,
                description: 'Art direction combining architectural, spiritual, anime, or cartoon visual cues.',
              },
              realLifeCorrelations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 real-world parallels showing how these spiritual, religious, or cultural traditions correlate in actual human history and philosophy.',
              },
              realLifeApplication: {
                type: Type.STRING,
                description: '1-2 practical sentences explaining how the user can apply the core wisdom from these traditions in everyday real life.',
              },
            },
            required: [
              'name',
              'summary',
              'lore',
              'gameplayMechanics',
              'dialogueSample',
              'visualStyle',
              'realLifeCorrelations',
              'realLifeApplication',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      if (!parsed?.name || !parsed?.lore) {
        throw new Error('Model returned an incomplete world creation payload.');
      }

      const realLifeCorrelations = Array.isArray(parsed.realLifeCorrelations)
        ? parsed.realLifeCorrelations.map((c: any) => String(c)).slice(0, 4)
        : [];
      const realLifeApplication = String(parsed.realLifeApplication || '').trim();

      let memorySyncedId: string | undefined;
      if (params.syncToMemory !== false && (realLifeCorrelations.length > 0 || realLifeApplication)) {
        const memContent = [
          `[Comparative Wisdom: ${traditions.join(' + ')}]`,
          realLifeCorrelations.length > 0
            ? `Real-World Correlations: ${realLifeCorrelations.join(' | ')}`
            : '',
          realLifeApplication ? `Real-Life Application: ${realLifeApplication}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const mem = db.addMemory({
          category: 'verified_research',
          content: memContent,
          source: `World Engine Web Research (${collectedSources[0]?.title || traditions[0]})`,
          sourceType: 'verified_research',
          approved: true,
          tags: ['comparative-religion', 'spirituality', 'real-life-wisdom', 'world-engine'],
          importance: 4,
        });
        memorySyncedId = mem.id;
      }

      const entry: WorldCreationEntry = {
        id: `world-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        name: String(parsed.name).trim(),
        kind,
        domains,
        traditionsUsed: traditions,
        learnedTopic,
        summary: String(parsed.summary || '').trim(),
        lore: String(parsed.lore).trim(),
        gameplayMechanics: Array.isArray(parsed.gameplayMechanics)
          ? parsed.gameplayMechanics.map((m: any) => String(m)).slice(0, 6)
          : [],
        dialogueSample: String(parsed.dialogueSample || '').trim(),
        visualStyle: String(parsed.visualStyle || '').trim(),
        sources: collectedSources.slice(0, 5),
        realLifeCorrelations,
        realLifeApplication,
        memorySyncedId,
        modelUsed: model,
        evolutionStep: currentState.evolutionCount + 1,
      };

      const updatedState = db.addWorldCreation(entry);
      return { creation: entry, state: updatedState };
    } catch (err) {
      geminiQuotaGuard.recordQuotaError(model, err);
      lastErr = err;
    }
  }

  throw new Error(
    geminiQuotaGuard.formatReadableError(lastErr, 'Failed to evolve game world from web knowledge.')
  );
}

export function syncWorldCreationToMemory(creationId: string): {
  memoryId: string;
  state: WorldEngineState;
} {
  const currentState = db.getWorldEngineState();
  const target = currentState.creations.find(c => c.id === creationId);
  if (!target) {
    throw new Error('World creation not found.');
  }
  if (target.memorySyncedId) {
    return { memoryId: target.memorySyncedId, state: currentState };
  }

  const memContent = [
    `[Comparative Knowledge: ${target.name} (${target.traditionsUsed.join(' + ')})]`,
    target.summary,
    target.realLifeCorrelations?.length
      ? `Correlations: ${target.realLifeCorrelations.join(' | ')}`
      : '',
    target.realLifeApplication ? `Real-Life Application: ${target.realLifeApplication}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const mem = db.addMemory({
    category: 'verified_research',
    content: memContent,
    source: target.sources[0]?.url || `World Engine: ${target.name}`,
    sourceType: 'verified_research',
    approved: true,
    tags: ['comparative-religion', 'spirituality', 'real-life-wisdom'],
    importance: 4,
  });

  const updatedState = db.markCreationMemorySynced(creationId, mem.id);
  return { memoryId: mem.id, state: updatedState };
}

export async function correlateReligionsForRealLife(params: {
  traditions?: string[];
  question?: string;
  syncToMemory?: boolean;
}): Promise<{ wisdom: ComparativeWisdomEntry; state: WorldEngineState }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const currentState = db.getWorldEngineState();
  const spiritualPool = WORLD_TRADITION_CATALOG.religion_spirituality.traditions;

  let traditions = (params.traditions || [])
    .map(t => String(t).trim())
    .filter(Boolean)
    .slice(0, 6);

  if (traditions.length === 0) {
    const first = pickRandom(spiritualPool);
    let second = pickRandom(spiritualPool);
    for (let i = 0; i < 8 && second === first; i++) {
      second = pickRandom(spiritualPool);
    }
    traditions = [first, second];
  }

  const cleanQuestion = (params.question || '').trim();
  const topicLabel = cleanQuestion
    ? `${traditions.join(' & ')}: ${cleanQuestion}`
    : `How ${traditions.join(' & ')} Correlate in Real Life`;

  const searchQueries = traditions.slice(0, 3).map(t => {
    const cleanName = t.replace(/\(.*?\)/g, '').trim();
    return cleanQuestion
      ? `${cleanName} ${cleanQuestion.slice(0, 60)}`
      : `${cleanName} core teachings comparative religion ethics practice`;
  });

  const searchResponses = await Promise.allSettled(
    searchQueries.map(q => ResearchEngine.searchWeb(q, 3))
  );

  const webNotes: string[] = [];
  const collectedSources: Array<{ title: string; url: string }> = [];
  const seenUrls = new Set<string>();

  for (const res of searchResponses) {
    if (res.status === 'fulfilled' && res.value.results?.length) {
      for (const item of res.value.results) {
        if (item.url && !seenUrls.has(item.url)) {
          seenUrls.add(item.url);
          collectedSources.push({ title: item.title, url: item.url });
        }
        if (item.snippet) {
          webNotes.push(`- [${item.title}]: ${item.snippet}`);
        }
      }
    }
  }

  const prompt = [
    `Traditions to Compare & Correlate: ${traditions.join(', ')}`,
    cleanQuestion ? `User's Real-Life Focus: "${cleanQuestion}"` : '',
    '',
    'Live Web Sources Retrieved:',
    webNotes.length > 0
      ? webNotes.slice(0, 8).join('\n')
      : 'Draw from authentic comparative religion, mysticism, philosophy, and historical scholarship.',
    '',
    'Task: Show clearly how these traditions correlate with each other (common truths, shared symbols, ethics, and inner practices), note honest differences without flattening any faith, and turn this knowledge into practical wisdom the user can use in real life today.',
  ]
    .filter(Boolean)
    .join('\n');

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const modelsToTry = geminiQuotaGuard.pickPreferredModels([
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ]);
  if (modelsToTry.length === 0) {
    throw new Error(geminiQuotaGuard.getCooldownNotice(['gemini-3.1-flash-lite', 'gemini-4-hydrogen']));
  }
  let lastErr: unknown = null;

  for (const model of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          thinkingConfig:
            model === 'gemini-4-hydrogen'
              ? { thinkingLevel: ThinkingLevel.LOW }
              : { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            'You are Ra, a respectful comparative-religion and philosophical companion. You illuminate how world religions, spiritualities, and wisdom traditions correlate while respecting each tradition’s authentic voice, and translate those insights into grounded, practical guidance for real everyday life.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              coreCorrelation: {
                type: Type.STRING,
                description: '2-3 crisp sentences explaining the deepest thread connecting these traditions.',
              },
              sharedPatterns: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-5 specific correlations (e.g., golden rule, stillness/prayer, ego surrender, sacred reciprocity, compassion).',
              },
              keyDistinctions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 honest theological or philosophical differences so nothing is misrepresented.',
              },
              realLifeApplication: {
                type: Type.STRING,
                description: 'Practical, grounded guidance on how to apply this correlation in daily decisions, relationships, or stress.',
              },
              dailyPractice: {
                type: Type.STRING,
                description: 'A concrete 5-10 minute daily habit or contemplation inspired by these traditions.',
              },
              reflectionQuestion: {
                type: Type.STRING,
                description: 'One thoughtful question for self-inquiry.',
              },
            },
            required: [
              'coreCorrelation',
              'sharedPatterns',
              'keyDistinctions',
              'realLifeApplication',
              'dailyPractice',
              'reflectionQuestion',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      if (!parsed?.coreCorrelation || !parsed?.realLifeApplication) {
        throw new Error('Model returned an incomplete comparative wisdom payload.');
      }

      const sharedPatterns = Array.isArray(parsed.sharedPatterns)
        ? parsed.sharedPatterns.map((p: any) => String(p)).slice(0, 6)
        : [];
      const keyDistinctions = Array.isArray(parsed.keyDistinctions)
        ? parsed.keyDistinctions.map((d: any) => String(d)).slice(0, 4)
        : [];

      let memorySyncedId: string | undefined;
      if (params.syncToMemory !== false) {
        const memContent = [
          `[Comparative Religion & Life Wisdom: ${traditions.join(' + ')}]`,
          `Core Correlation: ${String(parsed.coreCorrelation).trim()}`,
          sharedPatterns.length > 0 ? `Shared Patterns: ${sharedPatterns.join(' | ')}` : '',
          `Real-Life Application: ${String(parsed.realLifeApplication).trim()}`,
          `Daily Practice: ${String(parsed.dailyPractice || '').trim()}`,
        ]
          .filter(Boolean)
          .join('\n');

        const mem = db.addMemory({
          category: 'verified_research',
          content: memContent,
          source: collectedSources[0]?.url || `Ra Comparative Study: ${traditions.join(' & ')}`,
          sourceType: 'verified_research',
          approved: true,
          tags: ['comparative-religion', 'spirituality', 'real-life-wisdom'],
          importance: 5,
        });
        memorySyncedId = mem.id;
      }

      const wisdom: ComparativeWisdomEntry = {
        id: `wisdom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        topic: topicLabel,
        traditions,
        coreCorrelation: String(parsed.coreCorrelation).trim(),
        sharedPatterns,
        keyDistinctions,
        realLifeApplication: String(parsed.realLifeApplication).trim(),
        dailyPractice: String(parsed.dailyPractice || '').trim(),
        reflectionQuestion: String(parsed.reflectionQuestion || '').trim(),
        sources: collectedSources.slice(0, 5),
        memorySyncedId,
        modelUsed: model,
      };

      const updatedState = db.addWisdomEntry(wisdom);
      return { wisdom, state: updatedState };
    } catch (err) {
      geminiQuotaGuard.recordQuotaError(model, err);
      lastErr = err;
    }
  }

  throw new Error(
    geminiQuotaGuard.formatReadableError(lastErr, 'Failed to correlate traditions from web knowledge.')
  );
}

function buildFallbackPartsForPrompt(label: string): ThreeDPartSpec[] {
  return [
    {
      name: `${label} Base Pedestal`,
      geometry: 'cylinder',
      position: [0, 0.35, 0],
      rotation: [0, 0, 0],
      scale: [2.4, 0.7, 2.4],
      color: '#1e293b',
      metalness: 0.5,
      roughness: 0.45,
    },
    {
      name: `${label} Sovereign Core`,
      geometry: 'octahedron',
      position: [0, 1.8, 0],
      rotation: [0, 0.4, 0],
      scale: [0.9, 1.1, 0.9],
      color: '#f59e0b',
      metalness: 0.85,
      roughness: 0.2,
      emissive: '#f59e0b',
      emissiveIntensity: 0.8,
      spinSpeed: [0, 0.9, 0],
    },
    {
      name: `${label} Halo Ring`,
      geometry: 'torus',
      position: [0, 1.8, 0],
      rotation: [1.1, 0.2, 0],
      scale: [1.35, 1.35, 0.25],
      color: '#38bdf8',
      metalness: 0.7,
      roughness: 0.25,
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      spinSpeed: [0.2, 0.7, 0.4],
    },
  ];
}

export async function publishToVirtualWorld(params: {
  name?: string;
  summary?: string;
  sourceType?: WorldAssetSourceType;
  sourceId?: string;
  zone?: string;
  transform?: {
    position?: [number, number, number];
    rotationY?: number;
    scale?: number;
  };
  skyMood?: 'dusk' | 'midnight' | 'solar';
  backgroundColor?: string;
  actors?: any[];
  parts?: ThreeDPartSpec[];
  appHtml?: string;
  audioDataUrl?: string;
  scriptCode?: string;
  lore?: string;
  mechanics?: string[];
  deployedBy?: 'ra_autonomous' | 'user';
  prompt?: string;
  useLatestCreation?: boolean;
}): Promise<{
  asset: WorldDeployedAsset;
  state: WorldEngineState;
  remotePush: {
    status: 'pushed' | 'local_manifest' | 'failed';
    message: string;
    httpStatus?: number;
  };
}> {
  const connection = db.getRawWorldConnection();
  if (!connection.fullUpdateAuthority) {
    throw new Error(
      'Ra Full Update Authority is currently paused in World Engine settings. Enable it to allow updating the connected virtual world.'
    );
  }

  const now = new Date().toISOString();
  let resolvedName = (params.name || '').trim();
  let resolvedSummary = (params.summary || '').trim();
  let resolvedType: WorldAssetSourceType = params.sourceType || 'chat_creation';
  let resolvedSourceId = params.sourceId;
  let resolvedActors = Array.isArray(params.actors) ? params.actors : undefined;
  let resolvedParts = Array.isArray(params.parts) ? params.parts : undefined;
  let resolvedAppHtml = params.appHtml;
  let resolvedAudio = params.audioDataUrl;
  let resolvedScript = params.scriptCode;
  let resolvedLore = params.lore;
  let resolvedMechanics = params.mechanics;
  let resolvedSkyMood = params.skyMood;
  let resolvedBg = params.backgroundColor;

  if (params.useLatestCreation && !resolvedActors?.length && !resolvedParts?.length && !resolvedAppHtml) {
    const studioItems = db.getStudioCreations();
    const latestStudio = studioItems[0];
    if (latestStudio) {
      resolvedSourceId = latestStudio.id;
      resolvedName = resolvedName || latestStudio.title;
      resolvedSummary = resolvedSummary || latestStudio.summary || latestStudio.prompt;
      resolvedBg = resolvedBg || latestStudio.backgroundColor;
      if (latestStudio.kind === 'app_build') {
        resolvedType = 'windows_app';
        resolvedAppHtml = latestStudio.appHtml;
      } else if (latestStudio.kind === 'music') {
        resolvedType = 'music';
        resolvedAudio = latestStudio.audioDataUrl;
        resolvedLore = latestStudio.lyrics;
      } else if (latestStudio.kind === '3d_scene' || latestStudio.kind === '3d_model') {
        resolvedType = latestStudio.kind === '3d_scene' ? '3d_scene' : '3d_model';
        resolvedParts = latestStudio.parts;
      }
    } else {
      const worldCreations = db.getWorldEngineState().creations;
      if (worldCreations[0]) {
        const latestWorld = worldCreations[0];
        resolvedType = 'world_lore';
        resolvedSourceId = latestWorld.id;
        resolvedName = resolvedName || latestWorld.name;
        resolvedSummary = resolvedSummary || latestWorld.summary;
        resolvedLore = latestWorld.lore;
        resolvedMechanics = latestWorld.gameplayMechanics;
        resolvedParts = buildFallbackPartsForPrompt(latestWorld.name);
      }
    }
  }

  const promptClean = (params.prompt || '').trim();
  if (
    promptClean &&
    !resolvedActors?.length &&
    !resolvedParts?.length &&
    !resolvedAppHtml &&
    !resolvedAudio &&
    !resolvedScript
  ) {
    const wantsFullWorld = /\b(world|arena|city|citadel|temple|island|dungeon|level|physics|game)\b/i.test(
      promptClean
    );
    try {
      if (wantsFullWorld) {
        const bp = await generateUnrealWorldBlueprint(promptClean);
        resolvedType = 'unreal_world';
        resolvedName = resolvedName || bp.projectName;
        resolvedSummary = resolvedSummary || bp.summary;
        resolvedSkyMood = resolvedSkyMood || bp.skyMood;
        resolvedActors = bp.actors;
      } else {
        const threeD = await generateThreeDCreation({ prompt: promptClean, kind: '3d_model' });
        resolvedType = '3d_model';
        resolvedSourceId = threeD.id;
        resolvedName = resolvedName || threeD.title;
        resolvedSummary = resolvedSummary || threeD.summary || promptClean;
        resolvedParts = threeD.parts;
        resolvedBg = threeD.backgroundColor;
      }
    } catch {
      resolvedType = 'chat_creation';
      resolvedName = resolvedName || promptClean.slice(0, 48);
      resolvedSummary = resolvedSummary || `Ra sovereign creation: ${promptClean}`;
      resolvedParts = buildFallbackPartsForPrompt(resolvedName);
    }
  }

  if (!resolvedName) {
    resolvedName = `Ra Creation ${new Date().toLocaleTimeString()}`;
  }
  if (!resolvedSummary) {
    resolvedSummary = `Deployed by Ra (${resolvedType.replace('_', ' ')})`;
  }

  const asset: WorldDeployedAsset = {
    id: `vworld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    deployedAt: now,
    updatedAt: now,
    deployedBy: params.deployedBy || 'ra_autonomous',
    sourceType: resolvedType,
    sourceId: resolvedSourceId,
    name: resolvedName,
    summary: resolvedSummary,
    zone: (params.zone || 'Central Plaza').trim() || 'Central Plaza',
    transform: {
      position:
        Array.isArray(params.transform?.position) && params.transform!.position.length === 3
          ? [
              Number(params.transform!.position[0]) || 0,
              Number(params.transform!.position[1]) || 0,
              Number(params.transform!.position[2]) || 0,
            ]
          : [0, 0, 0],
      rotationY: Number(params.transform?.rotationY) || 0,
      scale: Number(params.transform?.scale) || 1,
    },
    skyMood: resolvedSkyMood,
    backgroundColor: resolvedBg,
    actors: resolvedActors,
    parts: resolvedParts,
    appHtml: resolvedAppHtml,
    audioDataUrl: resolvedAudio,
    scriptCode: resolvedScript,
    lore: resolvedLore,
    mechanics: resolvedMechanics,
    authorityLevel: 'full_sovereign',
    remotePushStatus: 'pending',
  };

  let state = db.deployAssetToWorld(asset);
  const remotePush = await pushPayloadToConnectedWorld(
    connection,
    'asset_deployed',
    asset,
    state.worldTitle
  );
  const savedUpdated = db.updateWorldDeployedAsset(asset.id, {
    remotePushStatus: remotePush.status,
    remotePushMessage: remotePush.message,
    remotePushHttpStatus: remotePush.httpStatus,
  });
  state = db.getWorldEngineState();
  const finalAsset = savedUpdated || asset;
  broadcastWorldEvent('asset_deployed', {
    worldTitle: state.worldTitle,
    asset: finalAsset,
    totalDeployed: state.deployedAssets?.length || 0,
  });

  return { asset: finalAsset, state, remotePush };
}

export async function updateDeployedAssetInWorld(
  id: string,
  patch: Partial<WorldDeployedAsset>
): Promise<{ asset: WorldDeployedAsset; state: WorldEngineState }> {
  const connection = db.getRawWorldConnection();
  if (!connection.fullUpdateAuthority) {
    throw new Error('Ra Full Update Authority is paused.');
  }
  const updated = db.updateWorldDeployedAsset(id, patch);
  if (!updated) {
    throw new Error('Deployed virtual world asset not found.');
  }
  const state = db.getWorldEngineState();
  const remotePush = await pushPayloadToConnectedWorld(
    connection,
    'asset_updated',
    updated,
    state.worldTitle
  );
  const withStatus =
    db.updateWorldDeployedAsset(id, {
      remotePushStatus: remotePush.status,
      remotePushMessage: remotePush.message,
      remotePushHttpStatus: remotePush.httpStatus,
    }) || updated;
  const freshState = db.getWorldEngineState();
  broadcastWorldEvent('asset_updated', {
    worldTitle: freshState.worldTitle,
    asset: withStatus,
  });
  return { asset: withStatus, state: freshState };
}

export async function removeDeployedAssetFromWorld(id: string): Promise<WorldEngineState> {
  const connection = db.getRawWorldConnection();
  if (!connection.fullUpdateAuthority) {
    throw new Error('Ra Full Update Authority is paused.');
  }
  const state = db.removeWorldDeployedAsset(id);
  await pushPayloadToConnectedWorld(connection, 'asset_removed', { id }, state.worldTitle);
  broadcastWorldEvent('asset_removed', { worldTitle: state.worldTitle, id });
  return state;
}



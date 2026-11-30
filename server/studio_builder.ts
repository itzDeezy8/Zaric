import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db } from './db.ts';
import type {
  ProductionKind,
  ProductionProject,
  ProductionScene,
  StudioCreationItem,
  ThreeDGeometryKind,
  ThreeDPartSpec,
} from './types.ts';

const VALID_GEOMETRIES: ThreeDGeometryKind[] = [
  'box',
  'sphere',
  'cylinder',
  'cone',
  'torus',
  'octahedron',
  'dodecahedron',
  'icosahedron',
  'torusknot',
];

function clampNum(val: any, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeVec3(val: any, min: number, max: number, fallback: [number, number, number]): [number, number, number] {
  if (!Array.isArray(val) || val.length < 3) return fallback;
  return [
    clampNum(val[0], min, max, fallback[0]),
    clampNum(val[1], min, max, fallback[1]),
    clampNum(val[2], min, max, fallback[2]),
  ];
}

export async function generateThreeDCreation(params: {
  kind: '3d_model' | '3d_scene';
  prompt: string;
}): Promise<StudioCreationItem> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const cleanPrompt = params.prompt.trim();
  if (cleanPrompt.length < 4) {
    throw new Error('Describe the 3D model or scene you want Ra to build.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const fullPrompt = [
    `Create Mode: ${params.kind === '3d_scene' ? 'Full 3D Diorama Scene' : 'Hero 3D Object / Artifact'}`,
    `User Prompt: "${cleanPrompt}"`,
    '',
    'Design a composite Three.js procedural assembly with 5 to 11 distinct parts:',
    '- Primary silhouette body, secondary structural elements, and fine accent details.',
    '- Ground the base near y = 0 so parts rest naturally together without accidental floating unless intentionally levitating.',
    '- Vary roughness (>= 0.25 contrast between adjacent parts) and metalness for crisp PBR shading.',
    '- Use valid geometries only: box, sphere, cylinder, cone, torus, octahedron, dodecahedron, icosahedron, torusknot.',
    '- Keep coordinates cleanly framed within [-4, 4] on X/Z and [0, 5] on Y.',
  ].join('\n');

  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastErr: unknown = null;

  for (const model of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: fullPrompt,
        config: {
          thinkingConfig:
            model === 'gemini-4-hydrogen'
              ? { thinkingLevel: ThinkingLevel.LOW }
              : { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            'You are a senior Three.js technical artist. Output a cohesive multi-part procedural 3D JSON blueprint with clean spatial alignment and realistic PBR materials.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              backgroundColor: {
                type: Type.STRING,
                description: 'Hex sky/backdrop color like #090b14',
              },
              parts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    geometry: { type: Type.STRING },
                    position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    rotation: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    scale: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    color: { type: Type.STRING },
                    metalness: { type: Type.NUMBER },
                    roughness: { type: Type.NUMBER },
                    emissive: { type: Type.STRING },
                    emissiveIntensity: { type: Type.NUMBER },
                    spinSpeed: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                  },
                  required: ['name', 'geometry', 'position', 'rotation', 'scale', 'color', 'metalness', 'roughness'],
                },
              },
            },
            required: ['title', 'summary', 'backgroundColor', 'parts'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      if (!Array.isArray(parsed?.parts) || parsed.parts.length === 0) {
        throw new Error('Model returned an empty 3D assembly.');
      }

      const cleanParts: ThreeDPartSpec[] = parsed.parts.slice(0, 14).map((p: any, idx: number) => {
        const geom = VALID_GEOMETRIES.includes(p?.geometry) ? p.geometry : 'box';
        return {
          name: String(p?.name || `Part ${idx + 1}`).slice(0, 40),
          geometry: geom,
          position: sanitizeVec3(p?.position, -8, 8, [0, 0.5, 0]),
          rotation: sanitizeVec3(p?.rotation, -6.3, 6.3, [0, 0, 0]),
          scale: sanitizeVec3(p?.scale, 0.08, 6, [1, 1, 1]),
          color: typeof p?.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(p.color) ? p.color : '#f59e0b',
          metalness: clampNum(p?.metalness, 0, 1, 0.4),
          roughness: clampNum(p?.roughness, 0.05, 1, 0.45),
          emissive: typeof p?.emissive === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(p.emissive) ? p.emissive : '#000000',
          emissiveIntensity: clampNum(p?.emissiveIntensity, 0, 3, 0),
          spinSpeed: p?.spinSpeed ? sanitizeVec3(p.spinSpeed, -3, 3, [0, 0, 0]) : undefined,
        };
      });

      const item: StudioCreationItem = {
        id: `studio-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        kind: params.kind,
        title: String(parsed.title || 'Procedural 3D Asset').trim(),
        prompt: cleanPrompt,
        summary: String(parsed.summary || '').trim(),
        backgroundColor:
          typeof parsed.backgroundColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(parsed.backgroundColor)
            ? parsed.backgroundColor
            : '#090b14',
        parts: cleanParts,
        modelUsed: model,
      };

      return db.addStudioCreation(item);
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Failed to generate 3D asset.');
}

export async function planProductionProject(params: {
  title?: string;
  kind: ProductionKind;
  premise: string;
  styleNote?: string;
  sceneCount?: number;
}): Promise<ProductionProject> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const cleanPremise = params.premise.trim();
  if (cleanPremise.length < 6) {
    throw new Error('Describe the story premise or concept to plan your production.');
  }

  const validKinds: ProductionKind[] = ['Movie', 'Anime', 'Trailer', 'Series', 'Album'];
  const targetKind: ProductionKind = validKinds.includes(params.kind) ? params.kind : 'Anime';
  const count = clampNum(params.sceneCount, 2, 8, 4);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const prompt = [
    `Production Format: ${targetKind}`,
    params.title?.trim() ? `Working Title: "${params.title.trim()}"` : '',
    params.styleNote?.trim() ? `Visual / Musical Style: ${params.styleNote.trim()}` : '',
    `Premise: "${cleanPremise}"`,
    `Create an arc of exactly ${count} ordered scenes (for Album, treat scenes as visual tracks/chapters).`,
  ]
    .filter(Boolean)
    .join('\n');

  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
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
            'You are a creative director and showrunner for cinema, anime, series, and concept albums. Return tightly structured visual scene beats ready for image generation and narration.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              synopsis: { type: Type.STRING },
              styleNote: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    visualPrompt: { type: Type.STRING },
                    narration: { type: Type.STRING },
                    cameraNote: { type: Type.STRING },
                    durationSeconds: { type: Type.NUMBER },
                  },
                  required: ['title', 'visualPrompt', 'narration', 'cameraNote', 'durationSeconds'],
                },
              },
            },
            required: ['title', 'synopsis', 'styleNote', 'scenes'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      if (!Array.isArray(parsed?.scenes) || parsed.scenes.length === 0) {
        throw new Error('Model returned no scenes for this production.');
      }

      const now = new Date().toISOString();
      const scenes: ProductionScene[] = parsed.scenes.slice(0, count).map((s: any, idx: number) => ({
        index: idx,
        title: String(s?.title || `Scene ${idx + 1}`).trim(),
        visualPrompt: String(s?.visualPrompt || '').trim(),
        narration: String(s?.narration || '').trim(),
        cameraNote: String(s?.cameraNote || 'Wide cinematic shot').trim(),
        durationSeconds: clampNum(s?.durationSeconds, 3, 20, 6),
        status: 'planned',
      }));

      const project: ProductionProject = {
        id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: now,
        updatedAt: now,
        title: String(params.title?.trim() || parsed.title || 'Untitled Production').trim(),
        kind: targetKind,
        premise: cleanPremise,
        styleNote: String(params.styleNote?.trim() || parsed.styleNote || targetKind).trim(),
        synopsis: String(parsed.synopsis || '').trim(),
        scenes,
        modelUsed: model,
      };

      return db.saveProductionProject(project);
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Failed to plan production.');
}

export async function produceSceneVisual(params: {
  projectId: string;
  sceneIndex: number;
}): Promise<ProductionProject> {
  const project = db.getProductionProjectById(params.projectId);
  if (!project) {
    throw new Error('Production project not found.');
  }
  const scene = project.scenes.find(s => s.index === params.sceneIndex);
  if (!scene) {
    throw new Error('Scene not found.');
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const imagePrompt = `${project.kind} still frame (${project.styleNote}). ${scene.cameraNote}. ${scene.visualPrompt}`;

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite-image',
    contents: imagePrompt,
    config: {
      responseModalities: ['IMAGE', 'TEXT'],
      imageConfig: {
        aspectRatio: '16:9',
      },
    },
  });

  const parts = response.candidates?.[0]?.content?.parts || [];
  const imgPart = parts.find((p: any) => p.inlineData?.data);
  if (!imgPart?.inlineData?.data) {
    throw new Error('Image model returned no image data for this scene.');
  }

  const mime = imgPart.inlineData.mimeType || 'image/png';
  const imageDataUrl = `data:${mime};base64,${imgPart.inlineData.data}`;

  const updated: ProductionProject = {
    ...project,
    updatedAt: new Date().toISOString(),
    scenes: project.scenes.map(s =>
      s.index === params.sceneIndex
        ? { ...s, imageDataUrl, status: 'produced' }
        : s
    ),
  };

  return db.saveProductionProject(updated);
}

export async function generateProjectSoundtrack(params: {
  projectId: string;
  prompt?: string;
}): Promise<ProductionProject> {
  const project = db.getProductionProjectById(params.projectId);
  if (!project) {
    throw new Error('Production project not found.');
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const musicPrompt =
    params.prompt?.trim() ||
    `Cinematic ${project.kind} score for "${project.title}". Style: ${project.styleNote}. Mood: ${project.synopsis}`;

  const response = await ai.models.generateContentStream({
    model: 'lyria-3-clip-preview',
    contents: musicPrompt,
  });

  const audioChunks: Buffer[] = [];
  let lyrics = '';
  let mimeType = 'audio/mpeg';

  for await (const chunk of response) {
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (!parts) continue;
    for (const part of parts) {
      if (part.inlineData?.data) {
        if (audioChunks.length === 0 && part.inlineData.mimeType) {
          mimeType = part.inlineData.mimeType;
        }
        audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
      }
      if (part.text) {
        lyrics += part.text;
      }
    }
  }

  if (audioChunks.length === 0) {
    throw new Error('Soundtrack model returned no audio output.');
  }

  const audioBase64 = Buffer.concat(audioChunks).toString('base64');
  const updated: ProductionProject = {
    ...project,
    updatedAt: new Date().toISOString(),
    soundtrackUrl: `data:${mimeType};base64,${audioBase64}`,
    soundtrackLyrics: lyrics.trim(),
  };

  return db.saveProductionProject(updated);
}

export async function generateForgeAppBuild(params: {
  category: 'game' | 'app';
  prompt: string;
}): Promise<StudioCreationItem> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const cleanPrompt = params.prompt.trim();
  if (cleanPrompt.length < 5) {
    throw new Error('Describe the interactive game or app you want Ra Forge to build.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const directive =
    params.category === 'game'
      ? 'Build a complete, self-contained, immediately playable HTML5 Canvas / WebGL browser game in a single HTML file with keyboard/mouse/touch controls, live score HUD, start/restart state, and crisp dark-mode visuals.'
      : 'Build a complete, self-contained, high-craft single-file interactive web app in clean HTML/CSS/vanilla JS with responsive layout, dark theme aesthetic, and zero external CDN scripts required.';

  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastErr: unknown = null;

  for (const model of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: `${directive}\n\nUser Specification: "${cleanPrompt}"`,
        config: {
          thinkingConfig:
            model === 'gemini-4-hydrogen'
              ? { thinkingLevel: ThinkingLevel.LOW }
              : { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            'You are Ra Forge App & Game Architect. Return valid JSON with a crisp title, short summary, and a single self-contained HTML document string (no external script tags) that works offline inside an iframe sandbox="allow-scripts".',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              appHtml: {
                type: Type.STRING,
                description: 'Complete self-contained <!DOCTYPE html>...</html> document with inline <style> and <script>.',
              },
            },
            required: ['title', 'summary', 'appHtml'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      const rawHtml = String(parsed.appHtml || '').trim();
      if (!rawHtml.toLowerCase().includes('<html') && !rawHtml.toLowerCase().includes('<body')) {
        throw new Error('Model returned invalid app HTML bundle.');
      }

      const item: StudioCreationItem = {
        id: `forge-${params.category}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        kind: 'app_build',
        appCategory: params.category,
        title: String(parsed.title || (params.category === 'game' ? 'Playable Mini-Game' : 'Interactive App')).trim(),
        prompt: cleanPrompt,
        summary: String(parsed.summary || '').trim(),
        appHtml: rawHtml,
        modelUsed: model,
      };

      return db.addStudioCreation(item);
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Failed to build interactive app/game.');
}

export interface GeneratedUnrealActor {
  id: string;
  name: string;
  prefab:
    | 'command_tower'
    | 'cyber_hovercraft'
    | 'mech_turret'
    | 'ramp_platform'
    | 'energy_pylon'
    | 'data_cube';
  position: [number, number, number];
  rotationY: number;
  scale: number;
  color: string;
  metalness: number;
  roughness: number;
  emissiveIntensity: number;
  behavior: 'static' | 'spin' | 'hover' | 'patrol' | 'collectible';
  physics: {
    simulatePhysics: boolean;
    gravityScale: number;
    massKg: number;
    restitution: number;
    linearDamping: number;
    lockPositionX: boolean;
    lockPositionY: boolean;
    lockPositionZ: boolean;
    lockRotation: boolean;
    colliderType: 'box' | 'sphere' | 'capsule';
  };
}

export interface GeneratedUnrealWorld {
  projectName: string;
  summary: string;
  skyMood: 'dusk' | 'midnight' | 'solar';
  actors: GeneratedUnrealActor[];
  modelUsed: string;
}

const VALID_UE_PREFABS = new Set([
  'command_tower',
  'cyber_hovercraft',
  'mech_turret',
  'ramp_platform',
  'energy_pylon',
  'data_cube',
]);

const VALID_UE_BEHAVIORS = new Set(['static', 'spin', 'hover', 'patrol', 'collectible']);
const VALID_COLLIDERS = new Set(['box', 'sphere', 'capsule']);

export async function generateUnrealWorldBlueprint(prompt: string): Promise<GeneratedUnrealWorld> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const cleanPrompt = prompt.trim();
  if (cleanPrompt.length < 3) {
    throw new Error('Describe the 3D virtual world or game level you want Ra to build.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const instruction = [
    `Build a playable 3D Unreal Engine virtual world / game level for: "${cleanPrompt}"`,
    '',
    'Design 6 to 12 actors positioned cleanly inside [-16, 16] on X/Z and [0, 8] on Y:',
    '- Available prefabs: "command_tower", "cyber_hovercraft", "mech_turret", "ramp_platform", "energy_pylon", "data_cube".',
    '- Include "ramp_platform" actors at progressive heights (e.g. y=0.8, y=1.8, y=2.8) so the player can jump & climb.',
    '- Include 3 to 5 "data_cube" actors with behavior "collectible" perched on platforms or landmarks.',
    '- Configure per-actor physics constraints thoughtfully (e.g. set simulatePhysics=true on interactive crates/hovercraft/relics or low/negative gravityScale in zero-g worlds, keeping structural platforms static with simulatePhysics=false).',
    '- Keep skyMood as "dusk", "midnight", or "solar".',
  ].join('\n');

  const modelsToTry = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastErr: unknown = null;

  for (const model of modelsToTry) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: instruction,
        config: {
          thinkingConfig:
            model === 'gemini-4-hydrogen'
              ? { thinkingLevel: ThinkingLevel.LOW }
              : { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            'You are Ra Unreal Level Architect. Generate a cohesive, playable 3D game world blueprint in JSON with grounded coordinates, PBR colors, and physics constraints.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              projectName: { type: Type.STRING },
              summary: { type: Type.STRING },
              skyMood: { type: Type.STRING },
              actors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    prefab: { type: Type.STRING },
                    position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    rotationY: { type: Type.NUMBER },
                    scale: { type: Type.NUMBER },
                    color: { type: Type.STRING },
                    metalness: { type: Type.NUMBER },
                    roughness: { type: Type.NUMBER },
                    emissiveIntensity: { type: Type.NUMBER },
                    behavior: { type: Type.STRING },
                    simulatePhysics: { type: Type.BOOLEAN },
                    gravityScale: { type: Type.NUMBER },
                    massKg: { type: Type.NUMBER },
                    restitution: { type: Type.NUMBER },
                    colliderType: { type: Type.STRING },
                  },
                  required: ['name', 'prefab', 'position', 'color', 'behavior'],
                },
              },
            },
            required: ['projectName', 'summary', 'skyMood', 'actors'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      if (!Array.isArray(parsed?.actors) || parsed.actors.length === 0) {
        throw new Error('Model returned no actors for this Unreal world.');
      }

      const rawProjectName = String(parsed.projectName || 'RaWorld')
        .replace(/[^a-zA-Z0-9_-]+/g, '')
        .slice(0, 36);

      const skyMood: 'dusk' | 'midnight' | 'solar' =
        parsed.skyMood === 'midnight' || parsed.skyMood === 'solar' ? parsed.skyMood : 'dusk';

      const actors: GeneratedUnrealActor[] = parsed.actors.slice(0, 14).map((a: any, idx: number) => {
        const prefab = VALID_UE_PREFABS.has(a?.prefab) ? a.prefab : 'ramp_platform';
        const behavior = VALID_UE_BEHAVIORS.has(a?.behavior)
          ? a.behavior
          : prefab === 'data_cube'
          ? 'collectible'
          : 'static';
        const pos = sanitizeVec3(a?.position, -18, 18, [0, 0, 0]);
        pos[1] = clampNum(pos[1], 0, 12, 0);

        return {
          id: `ra-ue-${Date.now().toString(36)}-${idx}`,
          name: String(a?.name || `Actor ${idx + 1}`).slice(0, 42),
          prefab,
          position: pos,
          rotationY: clampNum(a?.rotationY, -3.14, 3.14, 0),
          scale: clampNum(a?.scale, 0.35, 2.5, 1),
          color: typeof a?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(a.color) ? a.color : '#38bdf8',
          metalness: clampNum(a?.metalness, 0, 1, 0.65),
          roughness: clampNum(a?.roughness, 0.08, 1, 0.3),
          emissiveIntensity: clampNum(a?.emissiveIntensity, 0, 2.5, 1.1),
          behavior,
          physics: {
            simulatePhysics: Boolean(a?.simulatePhysics),
            gravityScale: clampNum(a?.gravityScale, -2, 3, 1),
            massKg: clampNum(a?.massKg, 0.5, 250, 25),
            restitution: clampNum(a?.restitution, 0, 0.95, 0.35),
            linearDamping: 0.08,
            lockPositionX: false,
            lockPositionY: false,
            lockPositionZ: false,
            lockRotation: false,
            colliderType: VALID_COLLIDERS.has(a?.colliderType) ? a.colliderType : 'box',
          },
        };
      });

      return {
        projectName: rawProjectName || 'RaWorld',
        summary: String(parsed.summary || `Playable 3D world generated by Ra for "${cleanPrompt}"`).trim(),
        skyMood,
        actors,
        modelUsed: model,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Failed to generate Unreal virtual world.');
}



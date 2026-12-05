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

function escapeSvgText(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildStylizedSceneSvg(params: {
  title: string;
  kind: string;
  styleNote: string;
  cameraNote: string;
  visualPrompt: string;
  sceneIndex: number;
}): string {
  const seedHash = `${params.title}:${params.visualPrompt}:${params.sceneIndex}`
    .split('')
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const palettes = [
    { skyTop: '#162447', skyMid: '#1f4068', skyLow: '#e43f5a', accent: '#f6c90e', shadow: '#1b1b2f' },
    { skyTop: '#1b262c', skyMid: '#0f4c75', skyLow: '#3282b8', accent: '#bbe1fa', shadow: '#0d1b2a' },
    { skyTop: '#2c1654', skyMid: '#5b2a86', skyLow: '#ff7b54', accent: '#ffd56b', shadow: '#190e36' },
    { skyTop: '#113f3c', skyMid: '#1e6f5c', skyLow: '#29bb89', accent: '#e6dd3b', shadow: '#0d2b29' },
  ];
  const p = palettes[seedHash % palettes.length];
  const sunX = 180 + (seedHash % 600);
  const sunY = 120 + (seedHash % 140);
  const caption = escapeSvgText(params.visualPrompt.slice(0, 88));
  const camera = escapeSvgText(params.cameraNote.slice(0, 64));

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.skyTop}" />
      <stop offset="55%" stop-color="${p.skyMid}" />
      <stop offset="100%" stop-color="${p.skyLow}" />
    </linearGradient>
    <radialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${p.accent}" stop-opacity="0.95" />
      <stop offset="45%" stop-color="${p.accent}" stop-opacity="0.28" />
      <stop offset="100%" stop-color="${p.accent}" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="celRidge" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${p.skyMid}" />
      <stop offset="100%" stop-color="${p.shadow}" />
    </linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#sky)" />
  <circle cx="${sunX}" cy="${sunY}" r="145" fill="url(#sunGlow)" />
  <circle cx="${sunX}" cy="${sunY}" r="38" fill="${p.accent}" opacity="0.92" />
  <path d="M0 370 Q 170 290 340 345 T 690 320 T 960 355 L 960 540 L 0 540 Z" fill="url(#celRidge)" opacity="0.88" />
  <path d="M0 430 Q 220 365 450 415 T 960 390 L 960 540 L 0 540 Z" fill="${p.shadow}" />
  <path d="M430 410 L460 300 L495 305 L515 415 Z" fill="${p.shadow}" stroke="${p.accent}" stroke-width="2" />
  <circle cx="477" cy="274" r="24" fill="${p.shadow}" stroke="${p.accent}" stroke-width="2" />
  <path d="M80 480 L880 480" stroke="${p.accent}" stroke-width="1.5" stroke-opacity="0.45" />
  <rect x="28" y="24" width="220" height="28" rx="6" fill="${p.shadow}" fill-opacity="0.72" stroke="${p.accent}" stroke-opacity="0.5" />
  <text x="42" y="42" fill="${p.accent}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="700" letter-spacing="1">SCENE ${params.sceneIndex + 1} · ${escapeSvgText(params.kind.toUpperCase())}</text>
  <rect x="28" y="446" width="904" height="72" rx="10" fill="${p.shadow}" fill-opacity="0.82" stroke="${p.accent}" stroke-opacity="0.35" />
  <text x="46" y="474" fill="#f4f4f5" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" font-weight="600">${caption}</text>
  <text x="46" y="499" fill="${p.accent}" font-family="ui-monospace, monospace" font-size="11">${camera}</text>
</svg>`;
}

function synthesizeAmbientWavBuffer(seedStr: string, durationSec: number = 8): Buffer {
  const sampleRate = 22050;
  const totalSamples = sampleRate * durationSec;
  const dataSize = totalSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const hash = seedStr.split('').reduce((acc, c) => (acc * 33 + c.charCodeAt(0)) >>> 0, 11);
  const progressions = [
    [220.0, 261.63, 329.63, 392.0],
    [196.0, 246.94, 293.66, 392.0],
    [174.61, 220.0, 261.63, 349.23],
    [246.94, 293.66, 369.99, 440.0],
  ];
  const baseChord = progressions[hash % progressions.length];
  const altChord = progressions[(hash + 1) % progressions.length];

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const progress = t / durationSec;
    const chord = Math.floor(t / 2) % 2 === 0 ? baseChord : altChord;
    const env = Math.min(1, t / 0.4) * Math.min(1, (durationSec - t) / 0.6);
    const pulse = 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.5 * t);
    let sample = 0;
    for (let k = 0; k < chord.length; k++) {
      const freq = chord[k];
      sample += Math.sin(2 * Math.PI * freq * t) * (0.28 / (k + 1));
    }
    const leadFreq = chord[(Math.floor(t * 2) % chord.length)] * 2;
    sample += Math.sin(2 * Math.PI * leadFreq * t) * 0.08 * Math.max(0, Math.sin(Math.PI * ((t * 2) % 1)));
    const clamped = Math.max(-0.95, Math.min(0.95, sample * env * pulse * (0.9 + 0.1 * Math.sin(progress * Math.PI))));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return buffer;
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

  let svgCode = '';
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey.trim()) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Generate a clean standalone stylized anime-inspired SVG artwork (viewBox="0 0 960 540", cel-shaded gradients, warm key light, cool saturated shadows, zero photorealism) depicting: ${scene.visualPrompt}. Camera: ${scene.cameraNote}. Style: ${project.styleNote}. Return ONLY valid <svg ...>...</svg> markup.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      const text = (response.text || '').trim();
      const svgMatch = text.match(/<svg[\s\S]*<\/svg>/i);
      if (svgMatch) {
        svgCode = svgMatch[0];
      }
    } catch {
      // Fall back cleanly to deterministic stylized cel-shaded SVG
    }
  }

  if (!svgCode) {
    svgCode = buildStylizedSceneSvg({
      title: project.title,
      kind: project.kind,
      styleNote: project.styleNote,
      cameraNote: scene.cameraNote,
      visualPrompt: scene.visualPrompt,
      sceneIndex: scene.index,
    });
  }

  const imageDataUrl = `data:image/svg+xml;base64,${Buffer.from(svgCode, 'utf8').toString('base64')}`;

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

  const musicPrompt =
    params.prompt?.trim() ||
    `Cinematic ${project.kind} score for "${project.title}". Style: ${project.styleNote}. Mood: ${project.synopsis}`;

  let lyrics = `Instrumental Score — "${project.title}" (${project.kind})`;
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && apiKey.trim()) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const noteRes = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: `Write short atmospheric score lyrics / liner motif (4-6 lines) for: ${musicPrompt}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      if (noteRes.text?.trim()) {
        lyrics = noteRes.text.trim();
      }
    } catch {
      // keep clean instrumental motif
    }
  }

  const wavBuffer = synthesizeAmbientWavBuffer(`${project.id}:${musicPrompt}`, 8);
  const audioBase64 = wavBuffer.toString('base64');
  const updated: ProductionProject = {
    ...project,
    updatedAt: new Date().toISOString(),
    soundtrackUrl: `data:audio/wav;base64,${audioBase64}`,
    soundtrackLyrics: lyrics,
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



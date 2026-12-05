import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type, type Content, type Part } from '@google/genai';

export type DocumentAnalysisMode = 'summary' | 'structured' | 'qa';

export interface DocumentStructuredOutput {
  documentType: string;
  title: string;
  executiveSummary: string;
  keyPoints: string[];
  entities: string[];
  metricsAndTables: Array<{
    label: string;
    value: string;
    context: string;
  }>;
  actionItems: string[];
}

export interface DocumentQaTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AnalyzeDocumentInput {
  fileName: string;
  mimeType?: string;
  dataUrl: string;
  mode?: DocumentAnalysisMode;
  question?: string;
  history?: DocumentQaTurn[];
  systemRole?: string;
}

export interface AnalyzeDocumentResult {
  success: true;
  fileName: string;
  mimeType: string;
  byteSize: number;
  transport: 'inlineData' | 'filesApi';
  modelId: string;
  mode: DocumentAnalysisMode;
  analysis: string;
  structuredData?: DocumentStructuredOutput;
  latencyMs: number;
}

export const SUPPORTED_DOCUMENT_MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const SUPPORTED_DOCUMENT_MIMES = new Set(Object.values(SUPPORTED_DOCUMENT_MIME_BY_EXT));
const INLINE_DATA_MAX_BYTES = 14 * 1024 * 1024; // 14 MB raw -> safely below 20 MB inline limit
const MAX_UPLOAD_BYTES = 45 * 1024 * 1024; // 45 MB raw

export function resolveSupportedDocumentMime(
  fileName: string,
  providedMime?: string
): { mimeType: string; ext: string } {
  const cleanName = String(fileName || '').trim();
  const ext = path.extname(cleanName).toLowerCase();
  if (ext && SUPPORTED_DOCUMENT_MIME_BY_EXT[ext]) {
    return {
      mimeType: SUPPORTED_DOCUMENT_MIME_BY_EXT[ext],
      ext,
    };
  }

  const normalizedMime = String(providedMime || '').split(';')[0].trim().toLowerCase();
  if (SUPPORTED_DOCUMENT_MIMES.has(normalizedMime)) {
    const matchedExt =
      Object.entries(SUPPORTED_DOCUMENT_MIME_BY_EXT).find(([, mime]) => mime === normalizedMime)?.[0] || '.pdf';
    return {
      mimeType: normalizedMime,
      ext: matchedExt,
    };
  }

  const err: any = new Error(
    'Unsupported file format. Please upload a PDF (.pdf), Word (.docx), Excel (.xlsx), or PowerPoint (.pptx) file.'
  );
  err.statusCode = 400;
  throw err;
}

export function extractBase64FromDataUrl(dataUrlOrBase64: string): string {
  const raw = String(dataUrlOrBase64 || '').trim();
  if (!raw) {
    const err: any = new Error('Uploaded file data is empty.');
    err.statusCode = 400;
    throw err;
  }
  if (raw.startsWith('data:')) {
    const commaIdx = raw.indexOf(',');
    if (commaIdx === -1) {
      const err: any = new Error('Invalid base64 data URL format.');
      err.statusCode = 400;
      throw err;
    }
    return raw.slice(commaIdx + 1).replace(/\s+/g, '');
  }
  return raw.replace(/\s+/g, '');
}

export function createDocsGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err: any = new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in the Settings > Secrets panel.'
    );
    err.statusCode = 400;
    throw err;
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

export async function buildDocumentPartWithCleanup(
  ai: GoogleGenAI,
  params: { fileName: string; mimeType?: string; dataUrl: string }
): Promise<{
  part: Part;
  mimeType: string;
  ext: string;
  byteSize: number;
  transport: 'inlineData' | 'filesApi';
  cleanup: () => Promise<void>;
}> {
  const { mimeType, ext } = resolveSupportedDocumentMime(params.fileName, params.mimeType);
  const base64Data = extractBase64FromDataUrl(params.dataUrl);
  const fileBuffer = Buffer.from(base64Data, 'base64');
  const byteSize = fileBuffer.byteLength;

  if (byteSize === 0) {
    const err: any = new Error('Uploaded document contains 0 bytes.');
    err.statusCode = 400;
    throw err;
  }
  if (byteSize > MAX_UPLOAD_BYTES) {
    const err: any = new Error(
      `Document is ${(byteSize / (1024 * 1024)).toFixed(1)} MB, which exceeds the 45 MB limit.`
    );
    err.statusCode = 413;
    throw err;
  }

  if (byteSize <= INLINE_DATA_MAX_BYTES) {
    return {
      part: {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      },
      mimeType,
      ext,
      byteSize,
      transport: 'inlineData',
      cleanup: async () => {},
    };
  }

  // Large files (>14 MB): upload via Gemini Files API and clean up after generation
  const safeBaseName = path.basename(params.fileName || `document${ext}`).replace(/[^a-zA-Z0-9._-]/g, '_');
  const tempPath = path.join(os.tmpdir(), `zaric-doc-${crypto.randomUUID()}${ext}`);
  await fs.writeFile(tempPath, fileBuffer);

  let uploadedName: string | undefined;
  try {
    let uploaded = await ai.files.upload({
      file: tempPath,
      config: {
        mimeType,
        displayName: safeBaseName,
      },
    });
    uploadedName = uploaded.name;

    const deadline = Date.now() + 30_000;
    while (uploaded.state === 'PROCESSING' && Date.now() < deadline && uploaded.name) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      uploaded = await ai.files.get({ name: uploaded.name });
    }

    if (uploaded.state === 'FAILED' || !uploaded.uri) {
      throw new Error(`Gemini Files API failed to process "${safeBaseName}".`);
    }

    const cleanup = async () => {
      await fs.unlink(tempPath).catch(() => {});
      if (uploadedName) {
        await ai.files.delete({ name: uploadedName }).catch(() => {});
      }
    };

    return {
      part: {
        fileData: {
          fileUri: uploaded.uri,
          mimeType: uploaded.mimeType || mimeType,
        },
      },
      mimeType,
      ext,
      byteSize,
      transport: 'filesApi',
      cleanup,
    };
  } catch (err) {
    await fs.unlink(tempPath).catch(() => {});
    if (uploadedName) {
      await ai.files.delete({ name: uploadedName }).catch(() => {});
    }
    throw err;
  }
}

export function mapGeminiErrorStatus(err: any): { status: number; message: string } {
  const rawMsg = String(err?.message || err || 'Document analysis failed.');
  if (typeof err?.statusCode === 'number') {
    return { status: err.statusCode, message: rawMsg };
  }
  const lower = rawMsg.toLowerCase();
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      message: `Gemini API rejected the key or permission (${rawMsg}). Please verify your API key in the Settings > Secrets panel.`,
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: `Gemini API rate limit or quota reached (${rawMsg}). Wait briefly and try again, or check Settings > Secrets.`,
    };
  }
  if (lower.includes('unsupported') || lower.includes('mime') || lower.includes('400')) {
    return {
      status: 400,
      message: rawMsg,
    };
  }
  return {
    status: 500,
    message: rawMsg,
  };
}

export async function analyzeDocumentWithGemini(
  input: AnalyzeDocumentInput
): Promise<AnalyzeDocumentResult> {
  const startTime = Date.now();
  const mode: DocumentAnalysisMode =
    input.mode === 'structured' || input.mode === 'qa' ? input.mode : 'summary';

  const ai = createDocsGeminiClient();
  const docHandle = await buildDocumentPartWithCleanup(ai, {
    fileName: input.fileName,
    mimeType: input.mimeType,
    dataUrl: input.dataUrl,
  });

  const modelId = 'gemini-4-hydrogen';
  const roleContext =
    typeof input.systemRole === 'string' && input.systemRole.trim()
      ? `\n\nActive Persona / Role Instruction: ${input.systemRole.trim()}`
      : '';

  try {
    if (mode === 'structured') {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: [
          {
            role: 'user',
            parts: [
              docHandle.part,
              {
                text:
                  input.question?.trim() ||
                  `Extract structured data from "${input.fileName}". Return documentType, title, executiveSummary, keyPoints, entities, metricsAndTables, and actionItems grounded strictly in this document.`,
              },
            ],
          },
        ],
        config: {
          systemInstruction:
            `You are a precise document intelligence analyst. Inspect the attached file ("${input.fileName}") thoroughly and extract accurate, factual structured information grounded strictly in its contents. Never invent facts not present in the file.${roleContext}`,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              documentType: {
                type: Type.STRING,
                description: 'Type of document (e.g., Contract, Financial Report, Presentation Deck, Specification).',
              },
              title: {
                type: Type.STRING,
                description: 'Document title or inferred subject heading.',
              },
              executiveSummary: {
                type: Type.STRING,
                description: 'Concise 2-4 sentence executive overview grounded in the document.',
              },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Primary takeaways and critical findings from the file.',
              },
              entities: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Key people, organizations, products, or dates named in the file.',
              },
              metricsAndTables: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    value: { type: Type.STRING },
                    context: { type: Type.STRING },
                  },
                },
                description: 'Extracted numerical figures, table rows, KPIs, or structured key-value items.',
              },
              actionItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Explicit next steps, deadlines, or recommendations found in the file.',
              },
            },
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      let parsed: DocumentStructuredOutput;
      try {
        parsed = JSON.parse(rawJson) as DocumentStructuredOutput;
      } catch {
        parsed = {
          documentType: docHandle.ext.replace('.', '').toUpperCase() || 'Document',
          title: input.fileName,
          executiveSummary: rawJson,
          keyPoints: [],
          entities: [],
          metricsAndTables: [],
          actionItems: [],
        };
      }

      const formattedLines = [
        `## ${parsed.title || input.fileName}`,
        `**Type:** ${parsed.documentType || 'Document'}`,
        '',
        parsed.executiveSummary || '',
        ...(parsed.keyPoints?.length
          ? ['', '### Key Points', ...parsed.keyPoints.map(k => `- ${k}`)]
          : []),
        ...(parsed.metricsAndTables?.length
          ? [
              '',
              '### Extracted Data & Metrics',
              ...parsed.metricsAndTables.map(
                m => `- **${m.label}**: ${m.value}${m.context ? ` (${m.context})` : ''}`
              ),
            ]
          : []),
        ...(parsed.actionItems?.length
          ? ['', '### Action Items', ...parsed.actionItems.map(a => `- ${a}`)]
          : []),
      ].filter(Boolean);

      return {
        success: true,
        fileName: input.fileName,
        mimeType: docHandle.mimeType,
        byteSize: docHandle.byteSize,
        transport: docHandle.transport,
        modelId,
        mode,
        analysis: formattedLines.join('\n'),
        structuredData: parsed,
        latencyMs: Date.now() - startTime,
      };
    }

    const promptText =
      mode === 'qa'
        ? (input.question?.trim() || 'What are the most important details in this document?')
        : (input.question?.trim() ||
            `Summarize the key points, structure, main data/findings, and important takeaways from "${input.fileName}".`);

    const cleanHistory = Array.isArray(input.history)
      ? input.history.filter(
          t => t && (t.role === 'user' || t.role === 'model') && typeof t.text === 'string' && t.text.trim()
        )
      : [];

    const contents: Content[] = [];
    if (cleanHistory.length === 0) {
      contents.push({
        role: 'user',
        parts: [docHandle.part, { text: promptText }],
      });
    } else {
      cleanHistory.forEach((turn, idx) => {
        if (idx === 0 && turn.role === 'user') {
          contents.push({
            role: 'user',
            parts: [docHandle.part, { text: turn.text.trim() }],
          });
        } else {
          contents.push({
            role: turn.role,
            parts: [{ text: turn.text.trim() }],
          });
        }
      });
      if (cleanHistory[0]?.role !== 'user') {
        contents.unshift({
          role: 'user',
          parts: [docHandle.part, { text: `Reference file attached: ${input.fileName}` }],
        });
      }
      contents.push({
        role: 'user',
        parts: [{ text: promptText }],
      });
    }

    const response = await ai.models.generateContent({
      model: modelId,
      contents,
      config: {
        systemInstruction:
          `You are Zaric's document intelligence analyst. Answer strictly based on the uploaded file ("${input.fileName}"). Cite exact sections, slide numbers, sheet names, or figures when present, and clearly state if a question asks for something not in the file.${roleContext}`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    return {
      success: true,
      fileName: input.fileName,
      mimeType: docHandle.mimeType,
      byteSize: docHandle.byteSize,
      transport: docHandle.transport,
      modelId,
      mode,
      analysis: (response.text || '').trim() || 'No text response returned for this document.',
      latencyMs: Date.now() - startTime,
    };
  } finally {
    await docHandle.cleanup();
  }
}

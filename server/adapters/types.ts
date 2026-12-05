import type { GroundingSource, IdentityProfile, MemoryItem, TaskMode } from '../types.ts';

export interface CanonicalAdapterRequest {
  identity: IdentityProfile;
  taskMode: TaskMode;
  taskInstructions: string;
  approvedMemories: MemoryItem[];
  recentMessages: { role: 'user' | 'assistant' | 'system'; content: string }[];
  currentUserMessage: string;
  modelId: string;
  systemPromptCompiled: string;
  availableToolsSummary?: string;
  temperature?: number;
  maxTokens?: number;
  grounding?: { search?: boolean; maps?: boolean };
  imageAttachment?: {
    dataUrl: string;
    mimeType: string;
    name?: string;
  };
  documentAttachment?: {
    dataUrl: string;
    mimeType: string;
    name: string;
  };
}

export interface CanonicalAdapterResponse {
  content: string;
  provider: 'core' | 'gemini' | 'openai' | 'anthropic' | 'local';
  modelId: string;
  latencyMs: number;
  tokensUsed?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  suggestedMemories?: {
    category: 'user_fact' | 'idea' | 'project_decision' | 'verified_research' | 'inference';
    content: string;
    source: string;
  }[];
  proposedToolCalls?: {
    toolName: string;
    parameters: Record<string, any>;
    reasoning?: string;
  }[];
  groundingSources?: GroundingSource[];
  searchQueries?: string[];
  rawResponse?: any;
}

export interface ModelProviderAdapter {
  providerName: 'core' | 'gemini' | 'openai' | 'anthropic' | 'local';
  generate(request: CanonicalAdapterRequest): Promise<CanonicalAdapterResponse>;
  testConnection(modelId?: string): Promise<{ success: boolean; latencyMs: number; message: string }>;
}

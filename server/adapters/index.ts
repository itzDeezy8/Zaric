import type { ProviderType } from '../types.ts';
import type { CanonicalAdapterRequest, CanonicalAdapterResponse, ModelProviderAdapter } from './types.ts';
import { GeminiAdapter } from './gemini.ts';
import { OpenAIAdapter } from './openai.ts';
import { AnthropicAdapter } from './anthropic.ts';
import { LocalModelAdapter } from './local.ts';
import { RaSolarCoreAdapter } from './core.ts';

class AdapterRegistry {
  private adapters: Map<ProviderType, ModelProviderAdapter> = new Map();

  constructor() {
    this.adapters.set('core', new RaSolarCoreAdapter());
    this.adapters.set('gemini', new GeminiAdapter());
    this.adapters.set('openai', new OpenAIAdapter());
    this.adapters.set('anthropic', new AnthropicAdapter());
    this.adapters.set('local', new LocalModelAdapter());
  }

  public getAdapter(provider: ProviderType): ModelProviderAdapter {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      throw new Error(`Unsupported model provider: '${provider}'. Supported: core, gemini, openai, anthropic, local.`);
    }
    return adapter;
  }

  public async generateWithProvider(provider: ProviderType, request: CanonicalAdapterRequest): Promise<CanonicalAdapterResponse> {
    const adapter = this.getAdapter(provider);
    return await adapter.generate(request);
  }

  public async testProviderConnection(provider: ProviderType, modelId?: string): Promise<{ success: boolean; latencyMs: number; message: string }> {
    const adapter = this.getAdapter(provider);
    return await adapter.testConnection(modelId);
  }
}

export const adapterRegistry = new AdapterRegistry();

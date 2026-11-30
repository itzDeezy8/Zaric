import type { CanonicalAdapterRequest, CanonicalAdapterResponse, ModelProviderAdapter } from './types.ts';

export class OpenAIAdapter implements ModelProviderAdapter {
  public providerName: 'openai' = 'openai';

  private getApiKey(): string {
    const key = process.env.OPENAI_API_KEY;
    if (!key) {
      throw new Error('OPENAI_API_KEY is not configured on the server. Please set it in server environment variables.');
    }
    return key;
  }

  public async testConnection(modelId: string = 'gpt-4o'): Promise<{ success: boolean; latencyMs: number; message: string }> {
    const startTime = Date.now();
    try {
      const key = this.getApiKey();
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: modelId,
          messages: [{ role: 'user', content: 'Ping: return single word "PONG".' }],
          max_tokens: 10,
        }),
      });

      const latencyMs = Date.now() - startTime;
      if (!res.ok) {
        const errorText = await res.text();
        return {
          success: false,
          latencyMs,
          message: `OpenAI responded with status ${res.status}: ${errorText}`,
        };
      }

      const data = await res.json();
      const reply = data.choices?.[0]?.message?.content || '';
      return {
        success: true,
        latencyMs,
        message: `OpenAI connection verified. Model: ${modelId}. Response: "${reply.trim()}"`,
      };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      return {
        success: false,
        latencyMs,
        message: `OpenAI connection failed: ${err.message}`,
      };
    }
  }

  public async generate(request: CanonicalAdapterRequest): Promise<CanonicalAdapterResponse> {
    const startTime = Date.now();
    const key = this.getApiKey();
    const model = request.modelId || 'gpt-4o';

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: request.systemPromptCompiled },
    ];

    for (const msg of request.recentMessages) {
      messages.push({
        role: msg.role === 'assistant' ? 'assistant' : msg.role === 'system' ? 'system' : 'user',
        content: msg.content,
      });
    }

    messages.push({
      role: 'user',
      content: request.currentUserMessage,
    });

    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: request.temperature ?? 0.7,
          max_tokens: request.maxTokens ?? 1500,
        }),
      });

      const latencyMs = Date.now() - startTime;

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const msg = errJson.error?.message || (await res.text().catch(() => ''));
        if (res.status === 401) {
          throw new Error('[OpenAI Authentication Error]: Invalid API Key (401). Check OPENAI_API_KEY.');
        } else if (res.status === 429) {
          throw new Error('[OpenAI Quota Exceeded]: Rate limit or quota exceeded (429).');
        }
        throw new Error(`[OpenAI Error ${res.status}]: ${msg}`);
      }

      const data = await res.json();
      const responseContent = data.choices?.[0]?.message?.content || '';

      return {
        content: responseContent,
        provider: 'openai',
        modelId: model,
        latencyMs,
        tokensUsed: {
          promptTokens: data.usage?.prompt_tokens,
          completionTokens: data.usage?.completion_tokens,
          totalTokens: data.usage?.total_tokens,
        },
      };
    } catch (err: any) {
      throw err;
    }
  }
}

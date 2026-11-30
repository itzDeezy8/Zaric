import type { CanonicalAdapterRequest, CanonicalAdapterResponse, ModelProviderAdapter } from './types.ts';

export class AnthropicAdapter implements ModelProviderAdapter {
  public providerName: 'anthropic' = 'anthropic';

  private getApiKey(): string {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) {
      throw new Error('ANTHROPIC_API_KEY is not configured on the server. Please set it in server environment variables.');
    }
    return key;
  }

  public async testConnection(modelId: string = 'claude-3-7-sonnet-20250219'): Promise<{ success: boolean; latencyMs: number; message: string }> {
    const startTime = Date.now();
    try {
      const key = this.getApiKey();
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: modelId,
          max_tokens: 10,
          messages: [{ role: 'user', content: 'Ping: return single word "PONG".' }],
        }),
      });

      const latencyMs = Date.now() - startTime;
      if (!res.ok) {
        const errorText = await res.text();
        return {
          success: false,
          latencyMs,
          message: `Anthropic responded with status ${res.status}: ${errorText}`,
        };
      }

      const data = await res.json();
      const text = data.content?.[0]?.text || '';
      return {
        success: true,
        latencyMs,
        message: `Anthropic connection verified. Model: ${modelId}. Response: "${text.trim()}"`,
      };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      return {
        success: false,
        latencyMs,
        message: `Anthropic connection failed: ${err.message}`,
      };
    }
  }

  public async generate(request: CanonicalAdapterRequest): Promise<CanonicalAdapterResponse> {
    const startTime = Date.now();
    const key = this.getApiKey();
    const model = request.modelId || 'claude-3-7-sonnet-20250219';

    // Anthropic requires strictly alternating user/assistant messages and at least one starting user message
    const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [];

    const pushAlternating = (role: 'user' | 'assistant', content: string) => {
      const clean = (content || '').trim();
      if (!clean) return;
      if (messages.length === 0 && role === 'assistant') {
        messages.push({ role: 'user', content: '[Session resumed]' });
      }
      const last = messages[messages.length - 1];
      if (last && last.role === role) {
        last.content = `${last.content}\n\n${clean}`;
      } else {
        messages.push({ role, content: clean });
      }
    };

    for (const msg of request.recentMessages) {
      if (msg.role === 'system') continue;
      pushAlternating(msg.role === 'assistant' ? 'assistant' : 'user', msg.content);
    }

    pushAlternating('user', request.currentUserMessage);

    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          system: request.systemPromptCompiled,
          messages,
          max_tokens: request.maxTokens ?? 1500,
        }),
      });

      const latencyMs = Date.now() - startTime;

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const msg = errJson.error?.message || (await res.text().catch(() => ''));
        if (res.status === 401) {
          throw new Error('[Anthropic Authentication Error]: Invalid API Key (401). Check ANTHROPIC_API_KEY.');
        } else if (res.status === 429) {
          throw new Error('[Anthropic Quota Exceeded]: Rate limit reached (429).');
        }
        throw new Error(`[Anthropic Error ${res.status}]: ${msg}`);
      }

      const data = await res.json();
      const content = data.content?.[0]?.text || '';

      return {
        content,
        provider: 'anthropic',
        modelId: model,
        latencyMs,
        tokensUsed: {
          promptTokens: data.usage?.input_tokens,
          completionTokens: data.usage?.output_tokens,
          totalTokens: (data.usage?.input_tokens || 0) + (data.usage?.output_tokens || 0),
        },
      };
    } catch (err: any) {
      throw err;
    }
  }
}

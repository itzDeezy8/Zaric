import type { CanonicalAdapterRequest, CanonicalAdapterResponse, ModelProviderAdapter } from './types.ts';

export class LocalModelAdapter implements ModelProviderAdapter {
  public providerName: 'local' = 'local';

  private getEndpointUrl(): string {
    return process.env.RA_LOCAL_MODEL_URL || 'http://localhost:11434/api/generate';
  }

  public async testConnection(modelId: string = 'llama3.2:latest'): Promise<{ success: boolean; latencyMs: number; message: string }> {
    const startTime = Date.now();
    const endpoint = this.getEndpointUrl();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      // Check if it's Ollama or generic endpoint
      const isOllamaGenerate = endpoint.includes('/api/generate');
      const payload = isOllamaGenerate
        ? { model: modelId, prompt: 'ping', stream: false }
        : { model: modelId, messages: [{ role: 'user', content: 'ping' }], max_tokens: 5 };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const latencyMs = Date.now() - startTime;
      if (!res.ok) {
        return {
          success: false,
          latencyMs,
          message: `Local endpoint returned HTTP ${res.status} at ${endpoint}`,
        };
      }

      const data = await res.json();
      const responseText = data.response || data.choices?.[0]?.message?.content || 'OK';
      return {
        success: true,
        latencyMs,
        message: `Local endpoint connected successfully at ${endpoint}. Response: "${responseText.slice(0, 30)}"`,
      };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      const isTimeout = err.name === 'AbortError';
      return {
        success: false,
        latencyMs,
        message: isTimeout
          ? `Local endpoint timed out after 6000ms at ${endpoint}. Make sure your local server (e.g. Ollama, LM Studio) is running.`
          : `Local endpoint unreachable at ${endpoint}: ${err.message}. Ensure Ollama or local LLM server is started.`,
      };
    }
  }

  public async generate(request: CanonicalAdapterRequest): Promise<CanonicalAdapterResponse> {
    const startTime = Date.now();
    const endpoint = this.getEndpointUrl();
    const model = request.modelId || 'llama3.2:latest';

    // Format chat history
    let historyText = '';
    for (const msg of request.recentMessages) {
      historyText += `\n${msg.role === 'assistant' ? 'Ra' : msg.role === 'system' ? 'System' : 'User'}: ${msg.content}`;
    }
    const fullPrompt = `${request.systemPromptCompiled}\n\nCONVERSATION HISTORY:${historyText}\nUser: ${request.currentUserMessage}\nRa:`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 90000); // 90s max for local inference

    try {
      const isOllamaGenerate = endpoint.includes('/api/generate');
      const payload = isOllamaGenerate
        ? {
            model,
            system: request.systemPromptCompiled,
            prompt: `User: ${request.currentUserMessage}\nRa:`,
            stream: false,
            options: { num_predict: request.maxTokens ?? 1000 },
          }
        : {
            model,
            messages: [
              { role: 'system', content: request.systemPromptCompiled },
              ...request.recentMessages.map(m => ({ role: m.role, content: m.content })),
              { role: 'user', content: request.currentUserMessage },
            ],
            max_tokens: request.maxTokens ?? 1000,
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const latencyMs = Date.now() - startTime;
      if (!res.ok) {
        throw new Error(`[Local Endpoint Error]: Server returned status ${res.status}`);
      }

      const data = await res.json();
      const content = data.response || data.choices?.[0]?.message?.content || '';

      return {
        content: content.trim(),
        provider: 'local',
        modelId: model,
        latencyMs,
      };
    } catch (err: any) {
      clearTimeout(timeoutId);
      const isTimeout = err.name === 'AbortError';
      if (isTimeout) {
        throw new Error(`[Local Endpoint Timeout]: Inference exceeded 90s timeout at ${endpoint}.`);
      }
      throw new Error(`[Local Node Offline]: Could not reach local endpoint at ${endpoint} (${err.message}). Switch to Gemini, OpenAI, or Anthropic, or start your local model server.`);
    }
  }
}

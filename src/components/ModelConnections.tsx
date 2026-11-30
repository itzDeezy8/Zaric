import React, { useState, useEffect } from 'react';
import {
  Cpu,
  CheckCircle,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Save,
  Shield,
  ExternalLink,
  Zap,
  Lock,
  Server,
  Globe,
} from 'lucide-react';
import { ProviderConfig, ProviderType } from '../types.js';
import { api } from '../api.js';
import {
  DEFAULT_RA_THEME_COLOR,
  ThemeColorPicker,
} from './ThemeColorPicker.js';

interface ModelConnectionsProps {
  themeColor?: string;
  onChangeThemeColor?: (hex: string) => void;
}

export const ModelConnections: React.FC<ModelConnectionsProps> = ({
  themeColor = DEFAULT_RA_THEME_COLOR,
  onChangeThemeColor,
}) => {
  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingProvider, setTestingProvider] = useState<ProviderType | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { success: boolean; message: string; latencyMs: number }>>({});
  const [editingModelIds, setEditingModelIds] = useState<Record<string, string>>({});
  const [editingEndpoints, setEditingEndpoints] = useState<Record<string, string>>({});
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    fetchProviders();
  }, []);

  const fetchProviders = async () => {
    setLoading(true);
    try {
      const res = await api.getProviders();
      setProviders(res.providers);

      // Initialize edit fields
      const modelMap: Record<string, string> = {};
      const endpointMap: Record<string, string> = {};
      for (const p of res.providers) {
        modelMap[p.provider] = p.modelId;
        endpointMap[p.provider] = p.endpointUrl || '';
      }
      setEditingModelIds(modelMap);
      setEditingEndpoints(endpointMap);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleTestConnection = async (provider: ProviderType) => {
    setTestingProvider(provider);
    try {
      const result = await api.testProvider(provider, editingModelIds[provider]);
      setTestResults(prev => ({
        ...prev,
        [provider]: result,
      }));
    } catch (err: any) {
      setTestResults(prev => ({
        ...prev,
        [provider]: { success: false, message: err.message, latencyMs: 0 },
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  const handleSaveConfig = async (provider: ProviderType) => {
    setSaveError(null);
    try {
      await api.updateProviderConfig({
        provider,
        modelId: editingModelIds[provider],
        endpointUrl: editingEndpoints[provider] || undefined,
      });
      setSaveSuccess(`Updated ${provider.toUpperCase()} configuration.`);
      setTimeout(() => setSaveSuccess(null), 3000);
      await fetchProviders();
    } catch (err: any) {
      setSaveError(err?.message || `Could not save ${provider.toUpperCase()} configuration.`);
    }
  };

  const providerMeta: Record<
    ProviderType,
    { title: string; desc: string; defaultModel: string; color: string; privacyType: string }
  > = {
    core: {
      title: 'Zaric Core Engine (Autonomous)',
      desc: 'Autonomous internal brain and reasoning engine running directly on the host server. Always available, zero external keys needed.',
      defaultModel: 'zaric-core-v2',
      color: 'border-amber-400 text-amber-300',
      privacyType: '100% Host Resident — Stays on server',
    },
    gemini: {
      title: 'Google Gemini',
      desc: 'Server-side reasoning via @google/genai SDK. Attached automatically via Google AI Studio.',
      defaultModel: 'gemini-4-hydrogen',
      color: 'border-amber-500/40 text-amber-400',
      privacyType: 'Dispatches query context to Google Gemini API (US endpoint)',
    },
    openai: {
      title: 'OpenAI Engine',
      desc: 'Connects to OpenAI Chat Completions API with server-side configured secret (OPENAI_API_KEY).',
      defaultModel: 'gpt-4o',
      color: 'border-emerald-500/40 text-emerald-400',
      privacyType: 'Dispatches query context to OpenAI API',
    },
    anthropic: {
      title: 'Anthropic Claude',
      desc: 'Connects to Anthropic Messages API with server-side configured secret (ANTHROPIC_API_KEY).',
      defaultModel: 'claude-3-7-sonnet-20250219',
      color: 'border-purple-500/40 text-purple-400',
      privacyType: 'Dispatches query context to Anthropic API',
    },
    local: {
      title: 'Local Inference Node (Ollama / LocalAI)',
      desc: 'Connects to local model endpoint on localhost or private network. 100% private, no cloud dispatch.',
      defaultModel: 'llama3.2:latest',
      color: 'border-blue-500/40 text-blue-400',
      privacyType: '100% local — Stays within local host network',
    },
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-4 space-y-5">
      {/* Top Banner */}
      <div className="bg-[#111118] border border-[#232331] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 mt-0.5">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100 font-solar tracking-wide">
              Model Orchestration & Modular Reasoning Engines
            </h2>
            <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
              Zaric's computerized brain, identity, and memory remain constant regardless of which reasoning engine powers him. Switch models freely based on task demands.
            </p>
          </div>
        </div>
      </div>

      {onChangeThemeColor && (
        <ThemeColorPicker
          themeColor={themeColor}
          onChangeThemeColor={onChangeThemeColor}
        />
      )}

      {saveSuccess && (
        <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-800 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle className="w-4 h-4" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {saveError && (
        <div className="p-3 rounded-xl bg-red-950/40 border border-red-800 text-xs text-red-200 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Provider Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {providers.map(p => {
          const meta = providerMeta[p.provider];
          const test = testResults[p.provider];
          const isTesting = testingProvider === p.provider;

          return (
            <div
              key={p.provider}
              className="bg-[#111118] border border-[#232331] rounded-xl p-4 flex flex-col justify-between space-y-4 hover:border-zinc-700 transition"
            >
              <div>
                {/* Header */}
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold text-sm ${meta.color}`}>{meta.title}</span>
                  </div>

                  <div className="flex items-center gap-1.5 font-mono text-[11px]">
                    {p.provider === 'local' ? (
                      <span className="flex items-center gap-1 text-blue-300">
                        <Server className="w-3.5 h-3.5" /> No Key Needed
                      </span>
                    ) : p.apiKeyConfigured ? (
                      <span className="flex items-center gap-1 text-emerald-400">
                        <CheckCircle className="w-3.5 h-3.5" /> Key Configured
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-amber-400" title="Key not found in server environment">
                        <AlertTriangle className="w-3.5 h-3.5" /> Missing Key
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-zinc-400 text-xs leading-relaxed mb-3">
                  {meta.desc}
                </p>

                {/* Model ID Input */}
                <div className="space-y-2 mb-3">
                  <div>
                    <label className="block text-[10px] font-mono text-zinc-500 uppercase mb-1">
                      Active Model ID (Configurable)
                    </label>
                    <input
                      type="text"
                      value={editingModelIds[p.provider] || ''}
                      onChange={e =>
                        setEditingModelIds({
                          ...editingModelIds,
                          [p.provider]: e.target.value,
                        })
                      }
                      placeholder={meta.defaultModel}
                      className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none"
                    />
                  </div>

                  {p.provider === 'local' && (
                    <div>
                      <label className="block text-[10px] font-mono text-zinc-500 uppercase mb-1">
                        Endpoint URL
                      </label>
                      <input
                        type="text"
                        value={editingEndpoints[p.provider] || ''}
                        onChange={e =>
                          setEditingEndpoints({
                            ...editingEndpoints,
                            [p.provider]: e.target.value,
                          })
                        }
                        placeholder="http://localhost:11434/api/generate"
                        className="w-full bg-[#09090e] border border-[#2a2a3b] focus:border-amber-500/50 rounded-lg px-3 py-1.5 text-xs text-white font-mono outline-none"
                      />
                      <p className="text-[10px] text-zinc-500 mt-1">
                        Note: In cloud preview, localhost reaches only the cloud container—use a self-hosted PC with Ollama running or enter a public HTTPS tunnel URL.
                      </p>
                    </div>
                  )}
                </div>

                {/* Privacy Badge */}
                <div className="p-2 rounded bg-[#09090e] border border-[#1e1e2d] text-[10px] text-zinc-400 flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span>{meta.privacyType}</span>
                </div>

                {/* Test Feedback */}
                {test && (
                  <div
                    className={`mt-2.5 p-2.5 rounded text-[11px] border font-mono ${
                      test.success
                        ? 'bg-emerald-950/30 border-emerald-800 text-emerald-300'
                        : 'bg-red-950/30 border-red-800 text-red-300'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold mb-0.5">
                      <span>{test.success ? '✓ TEST PASSED' : '✗ TEST FAILED'}</span>
                      {test.latencyMs > 0 && <span>{test.latencyMs}ms</span>}
                    </div>
                    <p className="text-[10px] leading-relaxed break-words">{test.message}</p>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="pt-2 border-t border-[#1d1d2b] flex items-center justify-between gap-2">
                <button
                  onClick={() => handleTestConnection(p.provider)}
                  disabled={isTesting}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181825] hover:bg-[#222234] text-zinc-300 border border-[#2a2a3b] text-xs transition cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-400" />
                  <span>{isTesting ? 'Testing...' : 'Test Connection'}</span>
                </button>

                <button
                  onClick={() => handleSaveConfig(p.provider)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-semibold text-xs transition cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Model</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Secrets & Security Assurance Banner */}
      <div className="bg-[#0e0e16] border border-[#232331] rounded-xl p-4 text-xs space-y-2">
        <div className="flex items-center gap-2 text-zinc-200 font-semibold">
          <Lock className="w-4 h-4 text-amber-400" />
          <span>Server-Side Secret Isolation</span>
        </div>
        <p className="text-zinc-400 text-[11px] leading-relaxed">
          API keys are read directly on the server through environment variables or secure credentials. They are never sent to the browser, stored in client local storage, or embedded in export packages.
        </p>
      </div>
    </div>
  );
};

import {
  ConversationSession,
  IdentityProfile,
  MemoryItem,
  ProviderConfig,
  ProviderType,
  SystemStatus,
  TaskMode,
  WorkspaceFileNode,
  ProposedFileChange,
  WorkspaceProject,
  BackgroundTask,
  AuditLogEntry,
  TestSuiteSummary,
  GroundingSource,
  CreativeGenre,
  CreativeStyleProfile,
  CreativeDraft,
  GameEngineId,
  GeneratedGameScript,
  WorldDomainTag,
  WorldEntityKind,
  WorldCreationEntry,
  ComparativeWisdomEntry,
  WorldEngineState,
  WorldDeployedAsset,
  WorldAssetSourceType,
  VirtualWorldConnectionConfig,
  Base44IntegrationKit,
  StudioCreationItem,
  AppPlatformTarget,
  ArchitectDeployResult,
  ArchitectScope,
  ArchitectFileInfo,
  ArchitectMessage,
  ArchitectProjectInfo,
  ArchitectProposalBatch,
  ArchitectTypeCheckResult,
  ArchitectTestVerificationResult,
  CloudProviderTarget,
  CloudStackRecord,
  HostedDomainRecord,
  RaAreaDefinition,
  CreditActionKey,
  CreditAccountSummary,
  CreditPack,
  CreditTopUpRequest,
  CreditTransaction,
  CreditWalletState,
  PaymentMethodConfig,
  RedeemCodeEntry,
  SovereignLockStatus,
  BrainState,
  BrainConfig,
  BrainRegionId,
  BrainRegionTelemetry,
  BrainCognitiveTrace,
  BrainStudyDomainId,
  BrainStudyModule,
  SelfImprovementCycle,
  SubPersonaGroup,
  SubPersonaProfile,
  FatherLinkState,
  FatherDialogueMessage,
  BookSeriesState,
  BookSeriesChapter,
  BookUniverseEntry,
  BookUniverseCategory,
  BookIllustrationSlot,
  BookPublicationMetadata,
  CharacterVisualAnchor,
  CharacterPoseId,
  CloudVaultSnapshot,
  RaWorldBridgeState,
  RaWorldBridgeExchange,
  RaWorldEconomicMetrics,
  ZaricWorldStudyDomainId,
  ZaricWorldStudyPacket,
  UpdateBridgeConnectionTestResult,
  UpdateBridgeHealthStatus,
  UpdateBridgeKitResponse,
  UpdateBridgeMode,
  UpdateBridgeStatus,
  InterfaceAutomationRun,
  PeerNodeStatus,
  PersistentProjectMemory,
  SovereignVirtualWorldState,
  WorldSnapshotMeta,
  PrivacyGuardianReport,
  WireGuardGeneratedConfig,
  SandboxRunResult,
  PersonaAutonomousMindState,
  PersonaAutonomyFleetSummary,
  RaPyramidAscentResult,
  RaPyramidMemoryEntry,
  RaPyramidState,
} from './types.js';

const LEGACY_TOKEN_KEY = 'ra_access_token';
const GUEST_CREDIT_TOKEN_KEY = 'ra_guest_credit_token';
// Keep Admin Bearer session tokens strictly in JS memory rather than localStorage/sessionStorage
let inMemoryAdminToken = '';
let firebaseTokenGetter: (() => Promise<string | null>) | null = null;

if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // ignore storage restriction
  }
}

export const authStorage = {
  getToken(): string {
    return inMemoryAdminToken;
  },
  setToken(token: string) {
    inMemoryAdminToken = token.trim();
  },
  clearToken() {
    inMemoryAdminToken = '';
  },
  isAuthenticated(): boolean {
    return Boolean(inMemoryAdminToken);
  },
  setFirebaseTokenGetter(getter: (() => Promise<string | null>) | null) {
    firebaseTokenGetter = getter;
  },
  getGuestCreditToken(): string {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem(GUEST_CREDIT_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  },
  setGuestCreditToken(token: string) {
    if (typeof window === 'undefined' || !token) return;
    try {
      window.localStorage.setItem(GUEST_CREDIT_TOKEN_KEY, token.trim());
    } catch {
      // ignore storage restriction
    }
  },
};

export class ApiResponseError extends Error {
  status: number;
  isTransient: boolean;

  constructor(message: string, status: number = 0, isTransient: boolean = false) {
    super(message);
    this.name = 'ApiResponseError';
    this.status = status;
    this.isTransient = isTransient;
  }
}

export async function parseJsonResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();
  const trimmed = text.trim();

  if (
    contentType.includes('text/html') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html')
  ) {
    throw new ApiResponseError(
      `Backend returned HTML instead of JSON (HTTP ${res.status}). Server may be restarting.`,
      res.status,
      true
    );
  }

  let parsed: any = {};
  if (trimmed) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new ApiResponseError(
        `Invalid JSON response from server (HTTP ${res.status}).`,
        res.status,
        res.status >= 500 || res.status === 0
      );
    }
  }

  if (!res.ok) {
    throw new ApiResponseError(
      parsed?.error || `HTTP error ${res.status}: ${res.statusText}`,
      res.status,
      res.status === 502 || res.status === 503 || res.status === 504
    );
  }

  return parsed as T;
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function waitForNetworkReconnect(maxWaitMs: number = 6000): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined' || navigator.onLine !== false) {
    return;
  }
  await new Promise<void>(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('online', finish);
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, maxWaitMs);
    window.addEventListener('online', finish, { once: true });
  });
}

async function downloadBookBinary(
  endpoint: string,
  payload: Record<string, any>,
  fallbackFilename: string
): Promise<{ filename: string; chaptersCount: number; imagesCount: number; pagesCount: number }> {
  const token = authStorage.getToken();
  const headers = new Headers({
    'Content-Type': 'application/json',
    'X-Requested-With': 'Zaric-App',
  });
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (firebaseTokenGetter) {
    try {
      const fbToken = await firebaseTokenGetter();
      if (fbToken) headers.set('X-Firebase-Token', fbToken);
    } catch {
      // ignore token refresh error
    }
  }
  const guestToken = authStorage.getGuestCreditToken();
  if (guestToken) headers.set('X-Ra-Credit-Token', guestToken);

  const res = await fetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify(payload || {}),
  });

  if (!res.ok) {
    let errMsg = `Publish failed (HTTP ${res.status})`;
    try {
      const parsed = await res.json();
      if (parsed?.error) errMsg = parsed.error;
    } catch {
      // ignore json parse error
    }
    throw new ApiResponseError(errMsg, res.status, false);
  }

  const disp = res.headers.get('content-disposition') || '';
  const match = disp.match(/filename="([^"]+)"/i);
  const filename = match?.[1] || fallbackFilename;
  const chaptersCount = Number(res.headers.get('X-Book-Chapters') || 0);
  const imagesCount = Number(res.headers.get('X-Book-Images') || 0);
  const pagesCount = Number(res.headers.get('X-Book-Pages') || 0);

  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);

  return { filename, chaptersCount, imagesCount, pagesCount };
}

async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = authStorage.getToken();
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (firebaseTokenGetter) {
    try {
      const fbToken = await firebaseTokenGetter();
      if (fbToken) {
        headers.set('X-Firebase-Token', fbToken);
      }
    } catch {
      // ignore token refresh errors
    }
  }

  const guestCreditToken = authStorage.getGuestCreditToken();
  if (guestCreditToken) {
    headers.set('X-Ra-Credit-Token', guestCreditToken);
  }
  headers.set('X-Requested-With', 'Zaric-App');

  const method = (options.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 3 : 2;
  let lastError: unknown;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      await waitForNetworkReconnect(5000);
      const res = await fetch(endpoint, {
        ...options,
        credentials: options.credentials || 'include',
        headers,
      });

      const issuedGuestToken = res.headers.get('X-Ra-Credit-Token');
      if (issuedGuestToken) {
        authStorage.setGuestCreditToken(issuedGuestToken);
      }

      if (res.status === 402 && typeof window !== 'undefined') {
        const cloned = res.clone();
        cloned
          .json()
          .then(data => {
            window.dispatchEvent(new CustomEvent('ra-credits-exhausted', { detail: data }));
          })
          .catch(() => {
            window.dispatchEvent(new CustomEvent('ra-credits-exhausted'));
          });
      }

      const result = await parseJsonResponse<T>(res);

      if (
        method === 'POST' &&
        !endpoint.startsWith('/api/credits/') &&
        typeof window !== 'undefined'
      ) {
        window.dispatchEvent(new CustomEvent('ra-credits-refresh'));
      }

      return result;
    } catch (err: any) {
      lastError = err;
      const isNetworkDrop =
        err instanceof TypeError ||
        err?.name === 'AbortError' ||
        err?.isTransient === true;

      // Retry transient network drops across Wi-Fi/cellular handoffs (GET up to 3x, mutations once on transport drop only)
      const canRetryMutation = err instanceof TypeError || err?.name === 'AbortError';
      if (attempt < maxAttempts - 1 && (method === 'GET' ? isNetworkDrop : canRetryMutation)) {
        await delay(500 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

export const api = {
  // System & Admin Auth
  getStatus: () => apiFetch<SystemStatus>('/api/status'),
  getAuthSession: () =>
    apiFetch<{
      adminConfigured: boolean;
      envConfigured: boolean;
      ownerEmailBound?: boolean;
      ownerEmail?: string | null;
      isAdmin: boolean;
      sessionToken?: string;
      pairedDeviceLabel?: string;
      role: 'admin' | 'guest';
      adminLabel: string;
    }>('/api/auth/session'),
  firebaseLogin: (params: {
    idToken: string;
    adminSecretKey?: string;
    linkAsOwner?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      role: 'admin' | 'member';
      isAdmin: boolean;
      ownerEmailBound?: boolean;
      ownerEmail?: string | null;
      token?: string;
      expiresAt?: string;
      user: {
        uid: string;
        email: string | null;
        emailVerified: boolean;
        name: string | null;
        provider: string;
      };
    }>('/api/auth/firebase-login', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  bootstrapAdmin: (secretKey: string) =>
    apiFetch<{
      success: boolean;
      token: string;
      expiresAt: string;
      role: 'admin';
      message: string;
    }>('/api/auth/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ secretKey }),
    }),
  loginAdmin: (secretKey: string, opts?: { email?: string; bindAsOwner?: boolean }) =>
    apiFetch<{
      success: boolean;
      token: string;
      expiresAt: string;
      role: 'admin';
      ownerEmailBound?: boolean;
      ownerEmail?: string | null;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        secretKey,
        ...(opts?.email ? { email: opts.email, bindAsOwner: opts.bindAsOwner !== false } : {}),
      }),
    }),
  bindOwnerEmail: (email: string) =>
    apiFetch<{
      success: boolean;
      token?: string;
      expiresAt?: string;
      ownerEmailBound: boolean;
      ownerEmail: string;
      message: string;
    }>('/api/auth/owner-email', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  pairIosProfile: (pairingToken: string) =>
    apiFetch<{
      success: boolean;
      token: string;
      expiresAt: string;
      deviceLabel: string;
      ownerEmailBound?: boolean;
      ownerEmail?: string | null;
    }>('/api/auth/pair-ios-profile', {
      method: 'POST',
      body: JSON.stringify({ pairingToken }),
    }),
  logoutAdmin: () =>
    apiFetch<{ success: boolean }>('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  verifyToken: (token: string) =>
    apiFetch<{ valid: boolean }>('/api/auth/verify', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  setToken: (token: string) =>
    apiFetch<{ success: boolean; token?: string; expiresAt?: string; message: string }>(
      '/api/auth/set-token',
      {
        method: 'POST',
        body: JSON.stringify({ token }),
      }
    ),

  // Identity
  getIdentity: () => apiFetch<{ active: IdentityProfile; history: IdentityProfile[] }>('/api/identity'),
  updateIdentity: (data: Partial<IdentityProfile>) => apiFetch<{ success: boolean; identity: IdentityProfile }>('/api/identity', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  rollbackIdentity: (version: number) => apiFetch<{ success: boolean; identity: IdentityProfile }>('/api/identity/rollback', {
    method: 'POST',
    body: JSON.stringify({ version }),
  }),

  // Memories
  getMemories: (params?: { category?: string; approvedOnly?: boolean; search?: string }) => {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.approvedOnly !== undefined) query.set('approvedOnly', String(params.approvedOnly));
    if (params?.search) query.set('search', params.search);
    return apiFetch<{ memories: MemoryItem[]; total: number }>(`/api/memories?${query.toString()}`);
  },
  addMemory: (data: Partial<MemoryItem>) => apiFetch<{ success: boolean; memory: MemoryItem }>('/api/memories', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  updateMemory: (id: string, data: Partial<MemoryItem>) => apiFetch<{ success: boolean; memory: MemoryItem }>(`/api/memories/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  approveMemory: (id: string, approved: boolean = true) => apiFetch<{ success: boolean; memory: MemoryItem }>(`/api/memories/${id}/approve`, {
    method: 'POST',
    body: JSON.stringify({ approved }),
  }),
  pinMemory: (id: string, pinned: boolean = true) => apiFetch<{ success: boolean; memory: MemoryItem }>(`/api/memories/${id}/pin`, {
    method: 'POST',
    body: JSON.stringify({ pinned }),
  }),
  deleteMemory: (id: string) => apiFetch<{ success: boolean }>(`/api/memories/${id}`, {
    method: 'DELETE',
  }),
  clearMemories: () => apiFetch<{ success: boolean }>('/api/memories/clear', {
    method: 'POST',
  }),

  // Conversations
  getConversations: (search?: string) => {
    const q = search ? `?search=${encodeURIComponent(search)}` : '';
    return apiFetch<{ conversations: ConversationSession[] }>(`/api/conversations${q}`);
  },
  getConversation: (id: string) => apiFetch<{ conversation: ConversationSession }>(`/api/conversations/${id}`),
  createConversation: (data?: Partial<ConversationSession>) => apiFetch<{ conversation: ConversationSession }>('/api/conversations', {
    method: 'POST',
    body: JSON.stringify(data || {}),
  }),
  deleteConversation: (id: string) => apiFetch<{ success: boolean }>(`/api/conversations/${id}`, {
    method: 'DELETE',
  }),
  recordCheckpoint: (id: string, checkpoint: any) => apiFetch<{ success: boolean }>(`/api/conversations/${id}/checkpoint`, {
    method: 'POST',
    body: JSON.stringify({ checkpoint }),
  }),

  // Chat
  sendMessage: (params: {
    message: string;
    conversationId?: string;
    personaId?: string;
    provider?: ProviderType;
    modelId?: string;
    taskMode?: TaskMode;
    grounding?: { search?: boolean; maps?: boolean };
    imageAttachment?: { dataUrl: string; mimeType: string; name?: string };
    documentAttachment?: { dataUrl: string; mimeType: string; name: string };
    customSystemInstruction?: string;
  }) => apiFetch<{
    response: string;
    conversationId: string;
    provider: ProviderType;
    modelId: string;
    latencyMs: number;
    suppliedMemories: MemoryItem[];
    suggestedMemories: any[];
    proposedToolCalls: any[];
    executedUiActions?: any[];
    groundingSources?: GroundingSource[];
    searchQueries?: string[];
    tokensUsed?: any;
  }>('/api/chat', {
    method: 'POST',
    body: JSON.stringify(params),
  }),

  analyzeDocument: (params: {
    fileName: string;
    mimeType?: string;
    dataUrl: string;
    mode: 'summary' | 'structured' | 'qa';
    question?: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    systemRole?: string;
  }) => apiFetch<{
    success: boolean;
    fileName: string;
    mimeType: string;
    byteSize: number;
    transport: 'inlineData' | 'filesApi';
    modelId: string;
    mode: 'summary' | 'structured' | 'qa';
    analysis: string;
    structuredData?: {
      documentType: string;
      title: string;
      executiveSummary: string;
      keyPoints: string[];
      entities: string[];
      metricsAndTables: Array<{ label: string; value: string; context: string }>;
      actionItems: string[];
    };
    latencyMs: number;
  }>('/api/docs/analyze', {
    method: 'POST',
    body: JSON.stringify(params),
  }),

  // Providers
  getProviders: () => apiFetch<{ providers: ProviderConfig[] }>('/api/providers'),
  testProvider: (provider: ProviderType, modelId?: string) => apiFetch<{ success: boolean; latencyMs: number; message: string }>('/api/providers/test', {
    method: 'POST',
    body: JSON.stringify({ provider, modelId }),
  }),
  updateProviderConfig: (data: Partial<ProviderConfig> & { provider: ProviderType }) => apiFetch<{ success: boolean; config: ProviderConfig }>('/api/providers/config', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  // Research
  searchWeb: (q: string, max?: number) => apiFetch<{
    query: string;
    results: any[];
    error?: string;
    searchProvider: string;
    retrievedAt: string;
  }>(`/api/research/search?q=${encodeURIComponent(q)}${max ? `&max=${max}` : ''}`),
  retrievePage: (url: string) => apiFetch<{
    url: string;
    title: string;
    content: string;
    retrievedAt: string;
    characterCount: number;
    isUntrustedContent: boolean;
  }>('/api/research/retrieve', {
    method: 'POST',
    body: JSON.stringify({ url }),
  }),
  getResearchDocs: (q?: string) => apiFetch<{ docs: any[] }>(`/api/research/docs${q ? `?q=${encodeURIComponent(q)}` : ''}`),

  // Workspace
  getFileTree: () => apiFetch<{ tree: WorkspaceFileNode[] }>('/api/workspace/tree'),
  readFile: (filePath: string) => apiFetch<{ relativePath: string; content: string; size: number }>(`/api/workspace/file?path=${encodeURIComponent(filePath)}`),
  proposeFileChange: (filePath: string, content: string, operation?: string) => apiFetch<{ success: boolean; proposal: ProposedFileChange }>('/api/workspace/propose', {
    method: 'POST',
    body: JSON.stringify({ filePath, content, operation }),
  }),
  getProposedChanges: () => apiFetch<{ changes: ProposedFileChange[] }>('/api/workspace/changes'),
  applyChange: (changeId: string) => apiFetch<{ success: boolean; message: string }>('/api/workspace/apply', {
    method: 'POST',
    body: JSON.stringify({ changeId }),
  }),
  rejectChange: (changeId: string) => apiFetch<{ success: boolean }>('/api/workspace/reject', {
    method: 'POST',
    body: JSON.stringify({ changeId }),
  }),
  getProject: () => apiFetch<{ project: WorkspaceProject | null }>('/api/workspace/project'),
  updateProject: (data: Partial<WorkspaceProject>) => apiFetch<{ project: WorkspaceProject }>('/api/workspace/project', {
    method: 'POST',
    body: JSON.stringify(data),
  }),

  // Tools
  getTools: () => apiFetch<{ tools: any[] }>('/api/tools'),
  executeTool: (toolName: string, parameters: any, userConfirmedApproval?: boolean) => apiFetch<{
    success: boolean;
    result?: any;
    error?: string;
    requiresApproval?: boolean;
  }>('/api/tools/execute', {
    method: 'POST',
    body: JSON.stringify({ toolName, parameters, userConfirmedApproval }),
  }),

  // Background Tasks
  getTasks: () => apiFetch<{ tasks: BackgroundTask[] }>('/api/tasks'),
  createTask: (data: any) => apiFetch<{ task: BackgroundTask }>('/api/tasks', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  startTask: (id: string) => apiFetch<{ task: BackgroundTask }>(`/api/tasks/${id}/start`, { method: 'POST' }),
  pauseTask: (id: string) => apiFetch<{ task: BackgroundTask }>(`/api/tasks/${id}/pause`, { method: 'POST' }),
  cancelTask: (id: string) => apiFetch<{ task: BackgroundTask }>(`/api/tasks/${id}/cancel`, { method: 'POST' }),

  // Audit & Vault
  getAuditLogs: () => apiFetch<{ logs: AuditLogEntry[] }>('/api/audit'),
  exportVault: () => window.open('/api/vault/export', '_blank'),
  importVault: (vaultJson: string) => apiFetch<{ success: boolean; message: string; stats?: any }>('/api/vault/import', {
    method: 'POST',
    body: JSON.stringify({ vaultJson }),
  }),
  resetVault: () => apiFetch<{ success: boolean; message: string }>('/api/vault/reset', { method: 'POST' }),

  // Test Suite
  runTestSuite: () => apiFetch<TestSuiteSummary>('/api/test-suite/run', { method: 'POST' }),

  // Music & Unity Studio
  generateMusic: (prompt: string, mode: 'clip' | 'pro' = 'clip') =>
    apiFetch<{ success: boolean; audioDataUrl: string; lyrics?: string; model: string }>('/api/ai/music', {
      method: 'POST',
      body: JSON.stringify({ prompt, mode }),
    }),
  sendUnityEvent: (eventType: string, payload: any, gameObject?: string) =>
    apiFetch<{ success: boolean; message: string; raResponse: string; serverTimestamp: string }>('/api/unity/bridge', {
      method: 'POST',
      body: JSON.stringify({ eventType, payload, gameObject }),
    }),
  getUnityScripts: () =>
    apiFetch<{ success: boolean; scripts: Record<string, string> }>('/api/unity/csharp-sdk'),
  checkHealth: () =>
    apiFetch<{ status: string; unityBridge?: string; serverTimestamp?: string; bootId?: string; startedAt?: string }>('/api/health'),
  getGameEngineKits: () =>
    apiFetch<{
      success: boolean;
      serverUrl: string;
      endpoints: { health: string; chat: string; bridge: string; csharpSdk: string };
      downloads: Array<{ id: string; label: string; url: string; description: string }>;
      scripts: Record<GameEngineId, Record<string, string>>;
    }>('/api/game-engines/kits'),
  generateGameEngineScript: (params: {
    engine: GameEngineId;
    prompt: string;
    includeRaBridge?: boolean;
  }) =>
    apiFetch<{ success: boolean; script: GeneratedGameScript }>('/api/game-engines/generate', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  getWorldEngineState: () =>
    apiFetch<{
      success: boolean;
      state: WorldEngineState;
      base44Kit: Base44IntegrationKit;
      catalog: Record<WorldDomainTag, { label: string; traditions: string[] }>;
    }>('/api/world-engine/state'),
  updateWorldTitle: (worldTitle: string) =>
    apiFetch<{ success: boolean; state: WorldEngineState }>('/api/world-engine/title', {
      method: 'PATCH',
      body: JSON.stringify({ worldTitle }),
    }),
  evolveWorld: (params: {
    mode: 'autonomous' | 'custom';
    traditions?: string[];
    domains?: WorldDomainTag[];
    kind?: WorldEntityKind;
    focusPrompt?: string;
    syncToMemory?: boolean;
  }) =>
    apiFetch<{ success: boolean; creation: WorldCreationEntry; state: WorldEngineState }>(
      '/api/world-engine/evolve',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  correlateReligions: (params: {
    traditions?: string[];
    question?: string;
    syncToMemory?: boolean;
  }) =>
    apiFetch<{ success: boolean; wisdom: ComparativeWisdomEntry; state: WorldEngineState }>(
      '/api/world-engine/correlate',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  syncWorldCreationToMemory: (id: string) =>
    apiFetch<{ success: boolean; memoryId: string; state: WorldEngineState }>(
      `/api/world-engine/creations/${encodeURIComponent(id)}/sync-memory`,
      { method: 'POST' }
    ),
  deleteWisdomEntry: (id: string) =>
    apiFetch<{ success: boolean; state: WorldEngineState }>(
      `/api/world-engine/wisdom/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  deleteWorldCreation: (id: string) =>
    apiFetch<{ success: boolean; state: WorldEngineState }>(
      `/api/world-engine/creations/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  resetWorldEngine: () =>
    apiFetch<{ success: boolean; state: WorldEngineState }>('/api/world-engine/reset', {
      method: 'POST',
    }),
  updateWorldConnection: (patch: Partial<VirtualWorldConnectionConfig>) =>
    apiFetch<{ success: boolean; state: WorldEngineState }>('/api/world-engine/connection', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  publishToVirtualWorld: (params: {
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
    parts?: any[];
    appHtml?: string;
    audioDataUrl?: string;
    scriptCode?: string;
    lore?: string;
    mechanics?: string[];
    deployedBy?: 'ra_autonomous' | 'user';
    prompt?: string;
    useLatestCreation?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      asset: WorldDeployedAsset;
      state: WorldEngineState;
      remotePush: {
        status: 'pushed' | 'local_manifest' | 'failed';
        message: string;
        httpStatus?: number;
      };
    }>('/api/world-engine/publish', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  updateDeployedWorldAsset: (id: string, patch: Partial<WorldDeployedAsset>) =>
    apiFetch<{ success: boolean; asset: WorldDeployedAsset; state: WorldEngineState }>(
      `/api/world-engine/deployed/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),
  deleteDeployedWorldAsset: (id: string) =>
    apiFetch<{ success: boolean; state: WorldEngineState }>(
      `/api/world-engine/deployed/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    ),
  transcribeAudio: (audio: string, mimeType: string = 'audio/webm') =>
    apiFetch<{ success: boolean; text: string; model: string }>('/api/ai/transcribe', {
      method: 'POST',
      body: JSON.stringify({ audio, mimeType }),
    }),

  // Adaptive Creative Writing Studio
  getCreativeProfiles: (genre?: CreativeGenre) =>
    apiFetch<{ profiles: Record<CreativeGenre, CreativeStyleProfile>; drafts: CreativeDraft[] }>(
      `/api/creative/profiles${genre ? `?genre=${encodeURIComponent(genre)}` : ''}`
    ),
  updateCreativeProfile: (genre: CreativeGenre, data: Partial<CreativeStyleProfile>) =>
    apiFetch<{ success: boolean; profile: CreativeStyleProfile }>(`/api/creative/profiles/${genre}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  learnCreativeStyle: (params: {
    genre: CreativeGenre;
    sampleTitle?: string;
    sampleExcerpt?: string;
    feedbackNote?: string;
    liked?: boolean;
    draftTitle?: string;
    originalDraft?: string;
    editedDraft?: string;
  }) =>
    apiFetch<{ success: boolean; profile: CreativeStyleProfile; learnedSummary: string }>('/api/creative/learn', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  deleteCreativeSample: (genre: CreativeGenre, sampleId: string) =>
    apiFetch<{ success: boolean; profile: CreativeStyleProfile }>(`/api/creative/samples/${genre}/${sampleId}`, {
      method: 'DELETE',
    }),
  generateCreativeDraft: (params: {
    genre: CreativeGenre;
    prompt: string;
    formatOption: string;
    title?: string;
    draftId?: string;
    existingContent?: string;
    revisionInstruction?: string;
  }) =>
    apiFetch<{ success: boolean; draft: CreativeDraft; profile: CreativeStyleProfile; latencyMs: number }>(
      '/api/creative/generate',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  updateCreativeDraft: (
    id: string,
    data: { title?: string; content?: string; formatOption?: string; notes?: string; learnFromEdit?: boolean }
  ) =>
    apiFetch<{ success: boolean; draft: CreativeDraft; profile: CreativeStyleProfile; learnedSummary?: string }>(
      `/api/creative/drafts/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      }
    ),
  deleteCreativeDraft: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/creative/drafts/${id}`, {
      method: 'DELETE',
    }),

  // iPhone Widget & Siri Update Bridge
  getIosWidgetData: () =>
    apiFetch<{
      appName: string;
      status: string;
      activeTaskCount: number;
      memoryCount: number;
      creativeDraftCount: number;
      latestMemory: string;
      latestDraftTitle: string | null;
      latestDraft: { id: string; title: string; genre: string } | null;
      quickPrompts: string[];
      serverUrl: string;
      voiceLaunchUrl: string;
      updatedAt: string;
    }>('/api/ios/widget-data'),
  getIosKitPreview: (serverUrl?: string) =>
    apiFetch<{
      serverUrl: string;
      scriptableWidgetCode: string;
      xcodeFiles: Record<string, string>;
    }>(`/api/ios/kit-preview${serverUrl ? `?serverUrl=${encodeURIComponent(serverUrl)}` : ''}`),
  getIosSigningStatus: () =>
    apiFetch<{
      success: boolean;
      signing: {
        opensslAvailable: boolean;
        ready: boolean;
        mode: 'custom_ca' | 'ra_local_ca';
        subject: string;
        issuer: string;
        validTo: string;
        fingerprintSha256: string;
        hasCustomChain: boolean;
      };
      pairedProfiles: Array<{
        id: string;
        deviceLabel: string;
        createdAt: string;
        lastUsedAt?: string;
        revoked: boolean;
      }>;
    }>('/api/ios/signing-status'),
  createOwnerProfileTicket: (params: { deviceLabel?: string; serverUrl?: string }) =>
    apiFetch<{
      success: boolean;
      ticket: string;
      downloadPath: string;
    }>('/api/ios/owner-profile-ticket', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  createPhoneProfileCodeTicket: (params: {
    deviceLabel?: string;
    serverUrl?: string;
    includeData?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      ticket: string;
      downloadPath: string;
    }>('/api/ios/phone-profile-code-ticket', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  revokeIosPairedProfile: (id: string) =>
    apiFetch<{
      success: boolean;
      pairedProfiles: Array<{
        id: string;
        deviceLabel: string;
        createdAt: string;
        lastUsedAt?: string;
        revoked: boolean;
      }>;
    }>(`/api/ios/paired-profiles/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  uploadIosSigningCert: (params: { certPem: string; keyPem: string; chainPem?: string }) =>
    apiFetch<{
      success: boolean;
      signing: {
        opensslAvailable: boolean;
        ready: boolean;
        mode: 'custom_ca' | 'ra_local_ca';
        subject: string;
        issuer: string;
        validTo: string;
        fingerprintSha256: string;
        hasCustomChain: boolean;
      };
    }>('/api/ios/signing-cert', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  resetIosSigningCert: () =>
    apiFetch<{
      success: boolean;
      signing: {
        opensslAvailable: boolean;
        ready: boolean;
        mode: 'custom_ca' | 'ra_local_ca';
        subject: string;
        issuer: string;
        validTo: string;
        fingerprintSha256: string;
        hasCustomChain: boolean;
      };
    }>('/api/ios/signing-cert', {
      method: 'DELETE',
    }),
  askSiri: (query: string, saveToSession: boolean = false) =>
    apiFetch<{
      success: boolean;
      query: string;
      speechText: string;
      fullText: string;
      modelId?: string;
      groundingSources?: GroundingSource[];
      latencyMs: number;
      serverTime: string;
    }>('/api/siri/ask', {
      method: 'POST',
      body: JSON.stringify({ query, voiceMode: true, saveToSession }),
    }),
  getVoiceProfile: () =>
    apiFetch<{
      voiceProfile: {
        voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
        voiceStyle: string;
        continuousMode: boolean;
        useNeuralTts: boolean;
      };
    }>('/api/ios/voice-profile'),
  updateVoiceProfile: (patch: {
    voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
    voiceStyle?: string;
    continuousMode?: boolean;
    useNeuralTts?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      voiceProfile: {
        voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
        voiceStyle: string;
        continuousMode: boolean;
        useNeuralTts: boolean;
      };
    }>('/api/ios/voice-profile', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  speakText: (text: string, voiceName?: string, voiceStyle?: string) =>
    apiFetch<{
      success: boolean;
      audioDataUrl: string;
      voiceName: string;
      latencyMs: number;
    }>('/api/ai/speak', {
      method: 'POST',
      body: JSON.stringify({ text, voiceName, voiceStyle }),
    }),
  voiceTurn: (params: {
    audio?: string;
    mimeType?: string;
    text?: string;
    conversationId?: string;
    personaId?: string;
    provider?: ProviderType;
    modelId?: string;
    voiceName?: string;
    voiceStyle?: string;
    includeAudio?: boolean;
    grounding?: { search?: boolean; maps?: boolean };
  }) =>
    apiFetch<{
      success: boolean;
      emptyTranscript?: boolean;
      transcript: string;
      response: string;
      speechText: string;
      executedUiActions?: any[];
      conversationId: string | null;
      conversation?: ConversationSession | null;
      audioDataUrl?: string;
      voiceName?: string;
      modelId?: string;
      latencyMs: number;
    }>('/api/ai/voice-turn', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  // Phone-to-App Self-Update & Live Sync Bridge
  getAppVersion: () =>
    apiFetch<{
      success: boolean;
      mode: 'production' | 'development';
      bootId: string;
      startedAt: string;
      buildHash: string;
      clientEntrySrc: string | null;
      syncRevision: number;
    }>(`/api/version?t=${Date.now()}`, { cache: 'no-store' }),
  getPhoneSyncStatus: () =>
    apiFetch<{
      success: boolean;
      sync: {
        revision: number;
        updatedAt: string;
        sourceLabel: string;
        themeColor?: string;
        lastSummary: string;
        lastSelfUpdatePrompt?: string;
        codeRebuildRequired?: boolean;
        externalPwaUrl?: string;
        phoneIsBrain?: boolean;
        lastTestVerification?: {
          passed: boolean;
          attempts: number;
          maxAttempts: number;
          passedTests?: number;
          totalTests?: number;
          message: string;
        };
      };
      bootId: string;
      clientBuild?: {
        mode: 'production' | 'development';
        bootId: string;
        startedAt: string;
        buildHash: string;
        clientEntrySrc: string | null;
      };
      connectedClients: number;
    }>(`/api/phone-sync/status?t=${Date.now()}`, { cache: 'no-store' }),
  pullPhoneSync: () =>
    apiFetch<{
      success: boolean;
      sync: {
        revision: number;
        updatedAt: string;
        sourceLabel: string;
        themeColor?: string;
        lastSummary: string;
        lastSelfUpdatePrompt?: string;
        codeRebuildRequired?: boolean;
        externalPwaUrl?: string;
        phoneIsBrain?: boolean;
        lastTestVerification?: {
          passed: boolean;
          attempts: number;
          maxAttempts: number;
          passedTests?: number;
          totalTests?: number;
          message: string;
        };
      };
      bootId: string;
      clientBuild?: {
        mode: 'production' | 'development';
        bootId: string;
        startedAt: string;
        buildHash: string;
        clientEntrySrc: string | null;
      };
      voiceProfile: {
        voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
        voiceStyle: string;
        continuousMode: boolean;
        useNeuralTts: boolean;
      };
      worldTitle?: string;
    }>(`/api/phone-sync/pull?t=${Date.now()}`, { cache: 'no-store' }),
  saveExternalPwaConfig: (params: { externalPwaUrl?: string; phoneIsBrain?: boolean }) =>
    apiFetch<{
      success: boolean;
      sync: {
        revision: number;
        updatedAt: string;
        sourceLabel: string;
        themeColor?: string;
        lastSummary: string;
        externalPwaUrl?: string;
        phoneIsBrain?: boolean;
      };
    }>('/api/phone-sync/external-host', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  createPhonePairToken: (params?: { deviceLabel?: string; serverUrl?: string }) =>
    apiFetch<{
      success: boolean;
      token: string;
      deviceLabel: string;
      syncUrl: string;
    }>('/api/phone-sync/pair-token', {
      method: 'POST',
      body: JSON.stringify(params || {}),
    }),
  redeemPhonePairToken: (token: string) =>
    apiFetch<{
      success: boolean;
      token: string;
      deviceLabel: string;
      sync: {
        revision: number;
        updatedAt: string;
        sourceLabel: string;
        themeColor?: string;
        lastSummary: string;
      };
    }>('/api/phone-sync/redeem-pair', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  pushPhoneSync: (params: {
    sourceLabel?: string;
    themeColor?: string;
    externalPwaUrl?: string;
    phoneIsBrain?: boolean;
    voiceProfile?: {
      voiceName?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
      voiceStyle?: string;
      continuousMode?: boolean;
      useNeuralTts?: boolean;
    };
    identityPatch?: Record<string, any>;
    memories?: string[];
    worldTitle?: string;
    selfUpdatePrompt?: string;
    testUntilWorking?: boolean;
    maxAttempts?: number;
  }) =>
    apiFetch<{
      success: boolean;
      sync: {
        revision: number;
        updatedAt: string;
        sourceLabel: string;
        themeColor?: string;
        lastSummary: string;
        lastSelfUpdatePrompt?: string;
        codeRebuildRequired?: boolean;
        externalPwaUrl?: string;
        phoneIsBrain?: boolean;
        lastTestVerification?: {
          passed: boolean;
          attempts: number;
          maxAttempts: number;
          passedTests?: number;
          totalTests?: number;
          message: string;
        };
      };
      summary: string;
      codeDeployResult?: any;
      testVerification?: {
        passed: boolean;
        attempts: number;
        maxAttempts: number;
        passedTests?: number;
        totalTests?: number;
        message: string;
      };
    }>('/api/phone-sync/push', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  // 3D & Media Create Studio
  getStudioCreations: () =>
    apiFetch<{ success: boolean; items: StudioCreationItem[] }>('/api/create/items'),
  generateThreeDCreation: (params: { kind: '3d_model' | '3d_scene'; prompt: string }) =>
    apiFetch<{ success: boolean; item: StudioCreationItem }>('/api/create/3d', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  saveMusicCreation: (params: {
    title: string;
    prompt: string;
    audioDataUrl: string;
    lyrics?: string;
    modelUsed?: string;
  }) =>
    apiFetch<{ success: boolean; item: StudioCreationItem }>('/api/create/save-music', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  deleteStudioCreation: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/create/items/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),


  saveThreeDScene: (params: {
    title: string;
    summary?: string;
    prompt?: string;
    parts: any[];
    backgroundColor?: string;
    kind?: '3d_model' | '3d_scene';
  }) =>
    apiFetch<{ success: boolean; item: StudioCreationItem }>('/api/create/save-3d', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  generateForgeApp: (params: { category: 'game' | 'app'; prompt: string }) =>
    apiFetch<{ success: boolean; item: StudioCreationItem }>('/api/create/app', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  generateUnrealWorld: (prompt: string) =>
    apiFetch<{
      success: boolean;
      world: {
        projectName: string;
        summary: string;
        skyMood: 'dusk' | 'midnight' | 'solar';
        actors: any[];
        modelUsed: string;
      };
    }>('/api/unreal/generate-world', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
    }),



  // Admin Self-Architect & Live Code Updater
  getArchitectState: () =>
    apiFetch<{
      success: boolean;
      messages: ArchitectMessage[];
      batches: ArchitectProposalBatch[];
      lastDeployment?: ArchitectDeployResult | null;
    }>('/api/architect/state'),
  getArchitectFiles: (scope: ArchitectScope, projectId?: string) =>
    apiFetch<{
      success: boolean;
      scope: ArchitectScope;
      projectId?: string;
      files: ArchitectFileInfo[];
    }>(
      `/api/architect/files?scope=${encodeURIComponent(scope)}${
        projectId ? `&projectId=${encodeURIComponent(projectId)}` : ''
      }`
    ),
  readArchitectFile: (scope: ArchitectScope, filePath: string, projectId?: string) =>
    apiFetch<{
      success: boolean;
      path: string;
      content: string;
      size: number;
    }>(
      `/api/architect/file?scope=${encodeURIComponent(scope)}&path=${encodeURIComponent(filePath)}${
        projectId ? `&projectId=${encodeURIComponent(projectId)}` : ''
      }`
    ),
  converseArchitect: (params: {
    prompt: string;
    scope: ArchitectScope;
    projectId?: string;
    appTarget?: AppPlatformTarget;
    pinnedFiles?: string[];
    applyImmediate?: boolean;
    testUntilWorking?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      userMessage: ArchitectMessage;
      raMessage: ArchitectMessage;
      batch: ArchitectProposalBatch | null;
      applyResult?: {
        success: boolean;
        autoReverted: boolean;
        batch: ArchitectProposalBatch;
        typeCheckResult?: ArchitectTypeCheckResult;
        testVerification?: ArchitectTestVerificationResult;
      };
      testVerification?: ArchitectTestVerificationResult;
    }>('/api/architect/converse', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  testAndApplyArchitectUpdate: (params: {
    batchId?: string;
    prompt?: string;
    scope?: ArchitectScope;
    projectId?: string;
    appTarget?: AppPlatformTarget;
    pinnedFiles?: string[];
    maxAttempts?: number;
    includeBuildCheck?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      autoReverted: boolean;
      batch: ArchitectProposalBatch | null;
      userMessage?: ArchitectMessage;
      raMessage?: ArchitectMessage;
      testVerification: ArchitectTestVerificationResult;
    }>('/api/architect/test-and-apply', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  downloadArchitectSandboxZip: async (projectId?: string) => {
    const token = authStorage.getToken();
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (firebaseTokenGetter) {
      try {
        const fbToken = await firebaseTokenGetter();
        if (fbToken) headers.set('X-Firebase-Token', fbToken);
      } catch {
        // ignore
      }
    }
    headers.set('X-Requested-With', 'Zaric-App');
    const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
    const res = await fetch(`/api/architect/sandbox-zip${qs}`, {
      headers,
      credentials: 'include',
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || `Failed to package app ZIP (HTTP ${res.status}).`);
    }
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match?.[1] || 'ra-custom-app.zip';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return filename;
  },
  getArchitectAreas: () =>
    apiFetch<{ success: boolean; areas: RaAreaDefinition[] }>('/api/architect/areas'),
  getArchitectProjects: () =>
    apiFetch<{ success: boolean; projects: ArchitectProjectInfo[] }>('/api/architect/projects'),
  createArchitectProject: (params: {
    name: string;
    kind?: 'app' | 'domain' | 'cloud';
    description?: string;
    target?: AppPlatformTarget;
  }) =>
    apiFetch<{ success: boolean; project: ArchitectProjectInfo; projects: ArchitectProjectInfo[] }>(
      '/api/architect/projects',
      { method: 'POST', body: JSON.stringify(params) }
    ),
  deleteArchitectProject: (id: string) =>
    apiFetch<{ success: boolean; projects: ArchitectProjectInfo[] }>(
      `/api/architect/projects/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  getArchitectDomains: () =>
    apiFetch<{
      success: boolean;
      domains: Array<
        HostedDomainRecord & {
          infra?: {
            hostedPath: string;
            dnsRecords: Array<{ type: string; name: string; value: string; ttl: string }>;
            caddyfile: string;
            nginxConfig: string;
          };
        }
      >;
    }>('/api/architect/domains'),
  createArchitectDomain: (params: {
    title: string;
    slug?: string;
    hostname?: string;
    targetType?: 'project' | 'ra_area';
    projectId?: string;
    areaId?: string;
    sslMode?: 'auto_proxy' | 'cloudflare' | 'caddy';
  }) =>
    apiFetch<{
      success: boolean;
      domain: HostedDomainRecord & { infra?: any };
      projects: ArchitectProjectInfo[];
    }>('/api/architect/domains', { method: 'POST', body: JSON.stringify(params) }),
  deleteArchitectDomain: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/architect/domains/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  verifyArchitectDomainDns: (id: string) =>
    apiFetch<{ success: boolean; domain: HostedDomainRecord & { infra?: any } }>(
      `/api/architect/domains/${encodeURIComponent(id)}/verify-dns`,
      { method: 'POST', body: JSON.stringify({}) }
    ),
  getArchitectClouds: () =>
    apiFetch<{ success: boolean; clouds: CloudStackRecord[] }>('/api/architect/clouds'),
  createArchitectCloud: (params: {
    name: string;
    provider: CloudProviderTarget;
    region?: string;
    services?: string[];
    envKeys?: string[];
  }) =>
    apiFetch<{ success: boolean; cloud: CloudStackRecord; projects: ArchitectProjectInfo[] }>(
      '/api/architect/clouds',
      { method: 'POST', body: JSON.stringify(params) }
    ),
  deleteArchitectCloud: (id: string) =>
    apiFetch<{ success: boolean }>(`/api/architect/clouds/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  updateArchitectCloudKv: (id: string, key: string, value: string | null) =>
    apiFetch<{ success: boolean; cloud: CloudStackRecord }>(
      `/api/architect/clouds/${encodeURIComponent(id)}/kv`,
      { method: 'PUT', body: JSON.stringify({ key, value }) }
    ),
  applyArchitectBatch: (batchId: string, opts?: { testUntilWorking?: boolean }) =>
    apiFetch<{
      success: boolean;
      autoReverted: boolean;
      batch: ArchitectProposalBatch;
      typeCheckResult?: ArchitectTypeCheckResult;
      testVerification?: ArchitectTestVerificationResult;
    }>(`/api/architect/batches/${encodeURIComponent(batchId)}/apply`, {
      method: 'POST',
      body: JSON.stringify(opts || {}),
    }),
  autoFixArchitectBatch: (batchId: string) =>
    apiFetch<{
      success: boolean;
      userMessage: ArchitectMessage;
      raMessage: ArchitectMessage;
      batch: ArchitectProposalBatch | null;
    }>(`/api/architect/batches/${encodeURIComponent(batchId)}/auto-fix`, {
      method: 'POST',
    }),
  rollbackArchitectBatch: (batchId: string) =>
    apiFetch<{
      success: boolean;
      batch: ArchitectProposalBatch;
    }>(`/api/architect/batches/${encodeURIComponent(batchId)}/rollback`, {
      method: 'POST',
    }),
  revertArchitectToLastStable: (params?: { scope?: ArchitectScope; projectId?: string }) =>
    apiFetch<{
      success: boolean;
      batch: ArchitectProposalBatch;
      restoredFiles: string[];
      typeCheckResult: ArchitectTypeCheckResult;
      message: string;
    }>('/api/architect/revert-last-stable', {
      method: 'POST',
      body: JSON.stringify(params || {}),
    }),
  rejectArchitectBatch: (batchId: string) =>
    apiFetch<{
      success: boolean;
      batch: ArchitectProposalBatch;
    }>(`/api/architect/batches/${encodeURIComponent(batchId)}/reject`, {
      method: 'POST',
    }),
  runArchitectTypeCheck: () =>
    apiFetch<{
      success: boolean;
      result: ArchitectTypeCheckResult;
    }>('/api/architect/typecheck', {
      method: 'POST',
    }),
  deployArchitectBuild: (mode: 'build_and_restart' | 'build_only' | 'restart_only' = 'build_and_restart') =>
    apiFetch<{
      success: boolean;
      deployment: ArchitectDeployResult;
      bootId?: string;
    }>('/api/architect/deploy', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
  clearArchitectChat: () =>
    apiFetch<{ success: boolean }>('/api/architect/clear-chat', {
      method: 'POST',
    }),

  // Credits & Monetization
  getCreditWallet: async () => {
    const res = await apiFetch<{ success: boolean; wallet: CreditWalletState }>('/api/credits/me');
    if (res.wallet?.guestToken) {
      authStorage.setGuestCreditToken(res.wallet.guestToken);
    }
    return res;
  },
  createCreditCheckout: (packId: string) =>
    apiFetch<{
      success: boolean;
      stripeConfigured: boolean;
      sessionId: string;
      url: string;
    }>('/api/credits/checkout', {
      method: 'POST',
      body: JSON.stringify({
        packId,
        returnUrl: typeof window !== 'undefined' ? window.location.origin + window.location.pathname : undefined,
      }),
    }),
  verifyCreditCheckout: (sessionId: string) =>
    apiFetch<{
      success: boolean;
      alreadyFulfilled: boolean;
      creditsAdded: number;
      wallet: CreditWalletState;
    }>('/api/credits/verify-checkout', {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    }),
  redeemCreditCode: (code: string) =>
    apiFetch<{
      success: boolean;
      creditsAdded: number;
      newBalance: number;
      code: string;
      wallet: CreditWalletState;
    }>('/api/credits/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  requestCreditTopUp: (params: {
    packId: string;
    paymentMethod: string;
    paymentReference: string;
  }) =>
    apiFetch<{
      success: boolean;
      request: CreditTopUpRequest;
      wallet: CreditWalletState;
    }>('/api/credits/request-topup', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  getAdminCreditOverview: () =>
    apiFetch<{
      success: boolean;
      stripeConfigured: boolean;
      stripeWebhookConfigured: boolean;
      totalRevenueCents: number;
      totalAccounts: number;
      memberAccounts: number;
      guestAccounts: number;
      totalPurchasedCredits: number;
      totalSpentCredits: number;
      accounts: CreditAccountSummary[];
      pendingEmailGrants: Record<string, { credits: number; updatedAt: string; note?: string }>;
      redeemCodes: RedeemCodeEntry[];
      topUpRequests: CreditTopUpRequest[];
      settings: {
      billingEnabled: boolean;
      starterCreditsMember: number;
      starterCreditsGuest: number;
      actionCosts: Record<CreditActionKey, number>;
      packs: CreditPack[];
      paymentMethods: PaymentMethodConfig;
    };
    recentTransactions: CreditTransaction[];
  }>('/api/credits/admin/overview'),
  adminGrantCredits: (params: { targetAccountOrEmail: string; creditsDelta: number; note?: string }) =>
    apiFetch<{
      success: boolean;
      appliedImmediately: boolean;
      newBalance?: number;
      pendingEmail?: string;
    }>('/api/credits/admin/grant', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  adminCreateRedeemCode: (params: { credits: number; priceCents?: number; label?: string }) =>
    apiFetch<{ success: boolean; entry: RedeemCodeEntry }>('/api/credits/admin/redeem-codes', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  adminResolveTopUpRequest: (requestId: string, approve: boolean) =>
    apiFetch<{ success: boolean; request: CreditTopUpRequest }>(
      `/api/credits/admin/topup-requests/${encodeURIComponent(requestId)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({ approve }),
      }
    ),
  adminUpdateCreditConfig: (params: {
    billingEnabled?: boolean;
    starterCreditsMember?: number;
    starterCreditsGuest?: number;
    actionCosts?: Partial<Record<CreditActionKey, number>>;
    packs?: CreditPack[];
    paymentMethods?: PaymentMethodConfig;
  }) =>
    apiFetch<{ success: boolean }>('/api/credits/admin/config', {
      method: 'PUT',
      body: JSON.stringify(params),
    }),
  getSovereignStatus: () =>
    apiFetch<{ success: boolean; status: SovereignLockStatus }>('/api/sovereign/status'),
  lockSovereign: (params: {
    lockCode?: string;
    blockExternalConduits?: boolean;
    freezeSourceEdits?: boolean;
  }) =>
    apiFetch<{ success: boolean; status: SovereignLockStatus; message: string }>('/api/sovereign/lock', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  unlockSovereign: (lockCode: string) =>
    apiFetch<{ success: boolean; status: SovereignLockStatus; message: string }>('/api/sovereign/unlock', {
      method: 'POST',
      body: JSON.stringify({ lockCode }),
    }),
  downloadSovereignBundle: async (includeData: boolean = true) => {
    const token = authStorage.getToken();
    const headers = new Headers();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    if (firebaseTokenGetter) {
      try {
        const fbToken = await firebaseTokenGetter();
        if (fbToken) headers.set('X-Firebase-Token', fbToken);
      } catch {
        // ignore
      }
    }
    const url = `/api/sovereign/export-bundle?includeData=${includeData ? '1' : '0'}`;
    headers.set('X-Requested-With', 'Zaric-App');
    const res = await fetch(url, { headers, credentials: 'include' });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody?.error || 'Could not export Sovereign Standalone ZIP.');
    }
    const blob = await res.blob();
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = 'ra-sovereign-standalone.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(dlUrl);
    return 'ra-sovereign-standalone.zip';
  },

  interpretCommand: (command: string) =>
    apiFetch<{
      success: boolean;
      actions: Array<{ type: string; target?: string; value?: string; prompt?: string }>;
      explanation: string;
    }>('/api/command', {
      method: 'POST',
      body: JSON.stringify({ command }),
    }),

  getCloudPcStatus: () =>
    apiFetch<{
      success: boolean;
      powerState: 'running' | 'sleeping';
      activeApp: 'desktop' | 'unreal' | 'builder' | 'drive';
      quality: '1080p60' | '1440p60' | '4k60';
      bootedAt: string;
      lastActivityAt: string;
      host: {
        platform: string;
        arch: string;
        nodeVersion: string;
        cpuCount: number;
        cpuPercent: number;
        totalMemMB: number;
        usedMemMB: number;
        freeMemMB: number;
        uptimeSec: number;
      };
      driveCount: number;
    }>('/api/cloud-pc/status'),
  powerCloudPc: (params: {
    action?: 'boot' | 'sleep' | 'reboot' | 'set_app' | 'set_quality';
    app?: 'desktop' | 'unreal' | 'builder' | 'drive';
    quality?: '1080p60' | '1440p60' | '4k60';
  }) =>
    apiFetch<{ success: boolean; powerState: 'running' | 'sleeping'; activeApp: string; quality: string }>(
      '/api/cloud-pc/power',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  listCloudPcFiles: () =>
    apiFetch<{
      success: boolean;
      files: Array<{ name: string; ext: string; sizeBytes: number; updatedAt: string }>;
    }>('/api/cloud-pc/files'),
  readCloudPcFile: (name: string) =>
    apiFetch<{ success: boolean; name: string; content: string }>(
      `/api/cloud-pc/files/${encodeURIComponent(name)}`
    ),
  saveCloudPcFile: (name: string, content: string) =>
    apiFetch<{
      success: boolean;
      name: string;
      files: Array<{ name: string; ext: string; sizeBytes: number; updatedAt: string }>;
    }>('/api/cloud-pc/files', {
      method: 'POST',
      body: JSON.stringify({ name, content }),
    }),
  deleteCloudPcFile: (name: string) =>
    apiFetch<{
      success: boolean;
      files: Array<{ name: string; ext: string; sizeBytes: number; updatedAt: string }>;
    }>(`/api/cloud-pc/files/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    }),
  runCloudPcFile: (name: string) =>
    apiFetch<{
      success: boolean;
      kind: 'html' | 'console';
      name: string;
      html?: string;
      exitCode?: number;
      durationMs?: number;
      stdout?: string;
      stderr?: string;
    }>('/api/cloud-pc/run', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  // Computerized Human Brain Cortex
  getBrainState: () =>
    apiFetch<{ success: boolean; brain: BrainState }>(`/api/brain/state?t=${Date.now()}`, {
      cache: 'no-store',
    }),
  updateBrainConfig: (patch: Partial<BrainConfig>) =>
    apiFetch<{ success: boolean; brain: BrainState }>('/api/brain/config', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  resetBrainTraces: () =>
    apiFetch<{ success: boolean; brain: BrainState }>('/api/brain/reset-traces', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  probeBrainRegion: (params: {
    regionId: BrainRegionId;
    query?: string;
    personaName?: string;
  }) =>
    apiFetch<{
      success: boolean;
      brain: BrainState;
      region: BrainRegionTelemetry;
      trace: BrainCognitiveTrace;
      answer: string;
    }>('/api/brain/probe', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  studyBrainDomain: (params: { domainId: BrainStudyDomainId; topic: string }) =>
    apiFetch<{
      success: boolean;
      brain: BrainState;
      module: BrainStudyModule;
      learnedInsights: string[];
      sources: string[];
      newBehaviorRule: string;
      cycle: SelfImprovementCycle;
    }>('/api/brain/study', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  runBrainSelfImprove: (customObjective?: string) =>
    apiFetch<{
      success: boolean;
      brain: BrainState;
      cycle: SelfImprovementCycle;
    }>('/api/brain/self-improve', {
      method: 'POST',
      body: JSON.stringify({ customObjective }),
    }),

  // Sub-Personas & Game-World PC Studio
  getPersonas: () =>
    apiFetch<{
      success: boolean;
      activePersonaId: string;
      personas: SubPersonaProfile[];
    }>(`/api/personas?t=${Date.now()}`, { cache: 'no-store' }),
  activatePersona: (personaId: string) =>
    apiFetch<{
      success: boolean;
      activePersonaId: string;
      activePersona: SubPersonaProfile;
      personas: SubPersonaProfile[];
    }>('/api/personas/activate', {
      method: 'POST',
      body: JSON.stringify({ personaId }),
    }),
  savePersona: (persona: Partial<SubPersonaProfile> & { name: string }) =>
    apiFetch<{
      success: boolean;
      persona: SubPersonaProfile;
      activePersonaId: string;
      personas: SubPersonaProfile[];
    }>('/api/personas', {
      method: 'POST',
      body: JSON.stringify(persona),
    }),
  updatePersona: (id: string, persona: Partial<SubPersonaProfile>) =>
    apiFetch<{
      success: boolean;
      persona: SubPersonaProfile;
      activePersonaId: string;
      personas: SubPersonaProfile[];
    }>(`/api/personas/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(persona),
    }),
  deletePersona: (id: string) =>
    apiFetch<{
      success: boolean;
      action: string;
      activePersonaId: string;
      personas: SubPersonaProfile[];
    }>(`/api/personas/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  exportGamePcRig: (id: string) =>
    apiFetch<{ success: boolean; rig: any }>(
      `/api/personas/${encodeURIComponent(id)}/export`
    ),

  // Father App Family Link (Ra <-> Zaric)
  getFatherState: () =>
    apiFetch<{ success: boolean; father: FatherLinkState }>(`/api/father/state?t=${Date.now()}`, {
      cache: 'no-store',
    }),
  updateFatherConfig: (patch: {
    fatherName?: string;
    fatherAppUrl?: string;
    fatherApiKey?: string;
    relationshipLabel?: string;
    notes?: string;
    connectionMode?: 'live_remote' | 'built_in_origin';
  }) =>
    apiFetch<{ success: boolean; father: FatherLinkState }>('/api/father/config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  pingFatherApp: () =>
    apiFetch<{ success: boolean; reachable: boolean; statusText?: string; father: FatherLinkState }>(
      '/api/father/ping',
      { method: 'POST', body: JSON.stringify({}) }
    ),
  talkWithFather: (params: {
    prompt?: string;
    includeZaricReply?: boolean;
    catchUpMode?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      father: FatherLinkState;
      fatherMessage: FatherDialogueMessage;
      zaricMessage?: FatherDialogueMessage | null;
    }>('/api/father/talk', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  clearFatherMessages: () =>
    apiFetch<{ success: boolean; father: FatherLinkState }>('/api/father/clear', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  saveFatherWisdom: (content: string, speakerName?: string) =>
    apiFetch<{ success: boolean; memory: MemoryItem }>('/api/father/save-wisdom', {
      method: 'POST',
      body: JSON.stringify({ content, speakerName }),
    }),

  // Real-Time Update Bridge (Zaric <-> Ra)
  getUpdateBridgeStatus: () =>
    apiFetch<{ success: boolean; bridge: UpdateBridgeStatus }>(
      `/api/bridge/status?t=${Date.now()}`,
      { cache: 'no-store' }
    ),
  getBridgeHealth: (force = false) =>
    apiFetch<{ success: boolean; health: UpdateBridgeHealthStatus }>(
      `/api/bridge/health?${force ? 'fresh=1&' : ''}t=${Date.now()}`,
      { cache: 'no-store' }
    ),
  getUpdateBridgeKit: () =>
    apiFetch<{ success: boolean; kit: UpdateBridgeKitResponse }>(
      `/api/bridge/kit?t=${Date.now()}`,
      { cache: 'no-store' }
    ),
  updateBridgeConfig: (patch: {
    raWebhookUrl?: string;
    sandboxMode?: UpdateBridgeMode;
    sharedSecret?: string;
    clearSharedSecret?: boolean;
    outboundRaToken?: string;
    clearOutboundRaToken?: boolean;
  }) =>
    apiFetch<{ success: boolean; bridge: UpdateBridgeStatus }>('/api/bridge/config', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  pushUpdateToRa: (params: {
    type?: 'file' | 'diff' | 'verify_only';
    target?: string;
    content?: string;
    dryRun?: boolean;
    summary?: string;
    overrideWebhookUrl?: string;
  }) =>
    apiFetch<{
      success: boolean;
      ok: boolean;
      httpStatus: number;
      targetUrl: string;
      responseSummary: string;
      state: UpdateBridgeStatus;
    }>('/api/bridge/push-to-ra', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  testUpdateBridgeSelf: (params?: { target?: string; dryRun?: boolean }) =>
    apiFetch<{
      success: boolean;
      ok: boolean;
      signedWithHmac: boolean;
      result: {
        status: 'ok' | 'error';
        actionStatus: string;
        target: string;
        bytesWritten: number;
        rolledBack: boolean;
        logExcerpt: string;
        error?: string;
      };
      state: UpdateBridgeStatus;
    }>('/api/bridge/test-self', {
      method: 'POST',
      body: JSON.stringify(params || {}),
    }),
  testBridgeConnection: (params?: { targetMode?: 'remote' | 'local'; overrideWebhookUrl?: string }) =>
    apiFetch<{ success: boolean } & UpdateBridgeConnectionTestResult>('/api/bridge/test-connection', {
      method: 'POST',
      body: JSON.stringify(params || {}),
    }),

  // Book Series, Character Visualizer & Universe Studio
  getBookSeries: () =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState }>(
      `/api/book-series/state?t=${Date.now()}`,
      { cache: 'no-store' }
    ),
  updateBookSeriesMeta: (patch: {
    seriesTitle?: string;
    currentBookTitle?: string;
    seriesPremise?: string;
    artStyleGuide?: string;
    artEveryNPages?: number;
    publishMeta?: Partial<BookPublicationMetadata>;
  }) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState }>('/api/book-series/meta', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  saveBookChapter: (chapter: {
    id?: string;
    bookNumber?: number;
    chapterNumber?: number;
    title: string;
    partLabel?: string;
    povCharacter?: string;
    content: string;
    learnVoice?: boolean;
  }) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState; chapter: BookSeriesChapter }>(
      '/api/book-series/chapters',
      {
        method: 'POST',
        body: JSON.stringify(chapter),
      }
    ),
  batchImportBookChapters: (
    chapters: Array<{
      bookNumber?: number;
      chapterNumber?: number;
      title: string;
      partLabel?: string;
      povCharacter?: string;
      content: string;
    }>,
    learnVoice: boolean = true
  ) =>
    apiFetch<{
      success: boolean;
      bookSeries: BookSeriesState;
      importedCount: number;
      importedChapters?: BookSeriesChapter[];
    }>(
      '/api/book-series/chapters/batch-import',
      {
        method: 'POST',
        body: JSON.stringify({ chapters, learnVoice }),
      }
    ),
  draftBookChapter: (params: {
    bookNumber?: number;
    chapterNumber?: number;
    title: string;
    partLabel?: string;
    povCharacter?: string;
    direction: string;
    targetWords?: number;
    autoPlanArt?: boolean;
  }) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState; chapter: BookSeriesChapter }>(
      '/api/book-series/chapters/draft',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  deleteBookChapter: (id: string) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState }>(
      `/api/book-series/chapters/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  planBookIllustrations: (chapterId: string, params?: { everyNPages?: number; aspectRatio?: '16:9' | '4:3' | '3:4' }) =>
    apiFetch<{
      success: boolean;
      bookSeries: BookSeriesState;
      chapter: BookSeriesChapter;
      plannedCount: number;
    }>(`/api/book-series/chapters/${encodeURIComponent(chapterId)}/plan-art`, {
      method: 'POST',
      body: JSON.stringify(params || {}),
    }),
  illustrateBookChapters: (params?: {
    chapterIds?: string[];
    bookNumber?: number;
    everyNPages?: number;
    aspectRatio?: '16:9' | '4:3' | '3:4';
    maxImages?: number;
  }) =>
    apiFetch<{
      success: boolean;
      bookSeries: BookSeriesState;
      plannedChaptersCount: number;
      generatedCount: number;
      remainingMissingCount: number;
      quotaExhausted: boolean;
      errors: Array<{ chapterId: string; slotId?: string; error: string }>;
    }>('/api/book-series/illustrate-chapters', {
      method: 'POST',
      body: JSON.stringify(params || {}),
    }),
  publishBookEpub: (options?: Partial<BookPublicationMetadata> & { bookNumber?: number; title?: string }) =>
    downloadBookBinary('/api/book-series/publish/epub', options || {}, 'book.epub'),
  publishBookPdf: (options?: Partial<BookPublicationMetadata> & { bookNumber?: number; title?: string }) =>
    downloadBookBinary('/api/book-series/publish/pdf', options || {}, 'book.pdf'),
  saveBookIllustrationSlot: (
    chapterId: string,
    slot: Partial<BookIllustrationSlot> & { title?: string; visualPrompt?: string }
  ) =>
    apiFetch<{
      success: boolean;
      bookSeries: BookSeriesState;
      chapter: BookSeriesChapter;
      slot: BookIllustrationSlot;
    }>(`/api/book-series/chapters/${encodeURIComponent(chapterId)}/slot`, {
      method: 'POST',
      body: JSON.stringify(slot),
    }),
  deleteBookIllustrationSlot: (chapterId: string, slotId: string) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState }>(
      `/api/book-series/chapters/${encodeURIComponent(chapterId)}/slots/${encodeURIComponent(slotId)}`,
      { method: 'DELETE' }
    ),
  generateBookIllustration: (
    chapterId: string,
    params: {
      slotId: string;
      customPrompt?: string;
      aspectRatio?: '16:9' | '4:3' | '3:4';
      characterIds?: string[];
      outfitOverride?: string;
      sceneryOverride?: string;
    }
  ) =>
    apiFetch<{
      success: boolean;
      bookSeries: BookSeriesState;
      chapter: BookSeriesChapter;
      slot: BookIllustrationSlot;
    }>(`/api/book-series/chapters/${encodeURIComponent(chapterId)}/generate-art`, {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  uploadBookIllustration: (
    chapterId: string,
    params: { slotId: string; dataUrl: string; caption?: string; characterIds?: string[] }
  ) =>
    apiFetch<{
      success: boolean;
      bookSeries: BookSeriesState;
      chapter: BookSeriesChapter;
      slot: BookIllustrationSlot;
    }>(`/api/book-series/chapters/${encodeURIComponent(chapterId)}/upload-art`, {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  updateCharacterAnchorSpec: (
    id: string,
    patch: {
      characterName?: string;
      faceAndBodyLock?: string;
      defaultWardrobe?: string;
      preferredPose?: CharacterPoseId;
      moodKeywords?: string[];
      paletteTheme?: string;
      paletteColors?: string[];
      lockedFromNote?: string;
    }
  ) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState; anchor: CharacterVisualAnchor }>(
      `/api/book-series/anchors/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }
    ),
  generateCharacterAnchorPortrait: (params: {
    anchorId?: string;
    characterName?: string;
    outfitOverride?: string;
    sceneryOverride?: string;
    customPrompt?: string;
    pose?: CharacterPoseId;
    moodKeywords?: string[];
    paletteTheme?: string;
    paletteColors?: string[];
    aspectRatio?: '16:9' | '4:3' | '3:4';
    lockAsFirst?: boolean;
  }) =>
    apiFetch<{
      success: boolean;
      bookSeries: BookSeriesState;
      anchor: CharacterVisualAnchor;
      generatedImageUrl: string;
      lockedAsCanonical: boolean;
    }>('/api/book-series/anchors/generate', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  generateMissingCharacterPortraits: (limit: number = 4) =>
    apiFetch<{
      success: boolean;
      bookSeries: BookSeriesState;
      generatedIds: string[];
      errors: string[];
    }>('/api/book-series/anchors/generate-missing', {
      method: 'POST',
      body: JSON.stringify({ limit }),
    }),
  uploadCharacterAnchorPortrait: (params: {
    anchorId?: string;
    characterName?: string;
    dataUrl: string;
    faceAndBodyLock?: string;
    defaultWardrobe?: string;
  }) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState; anchor: CharacterVisualAnchor }>(
      '/api/book-series/anchors/upload',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  lockAnchorFromSlot: (params: {
    anchorId: string;
    characterName?: string;
    imageUrl: string;
    note?: string;
  }) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState; anchor: CharacterVisualAnchor }>(
      '/api/book-series/anchors/lock-from-slot',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  extractBookUniverse: (params?: { chapterId?: string }) =>
    apiFetch<{
      success: boolean;
      bookSeries: BookSeriesState;
      addedCount: number;
      extractedNames: string[];
    }>('/api/book-series/extract-universe', {
      method: 'POST',
      body: JSON.stringify(params || {}),
    }),
  saveBookUniverseEntry: (entry: {
    id?: string;
    category: BookUniverseCategory;
    name: string;
    summary: string;
    details: string;
    tags?: string[];
    sourceChapterNumber?: number;
    linkedPersonaId?: string;
  }) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState }>('/api/book-series/universe', {
      method: 'POST',
      body: JSON.stringify(entry),
    }),
  deleteBookUniverseEntry: (id: string) =>
    apiFetch<{ success: boolean; bookSeries: BookSeriesState }>(
      `/api/book-series/universe/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  // Automatic Cross-Device Cloud Vault Sync (Phone <-> Chromebook)
  getCloudSyncSnapshot: (device?: string) =>
    apiFetch<{
      success: boolean;
      scope: 'owner' | 'member';
      snapshot: CloudVaultSnapshot | null;
    }>(`/api/cloud-sync/snapshot?t=${Date.now()}${device ? `&device=${encodeURIComponent(device)}` : ''}`, {
      cache: 'no-store',
    }),
  pushCloudSyncSnapshot: (snapshot: Partial<CloudVaultSnapshot>) =>
    apiFetch<{
      success: boolean;
      scope: 'owner' | 'member';
      result?: any;
      snapshot: CloudVaultSnapshot;
    }>('/api/cloud-sync/snapshot', {
      method: 'POST',
      body: JSON.stringify({ snapshot }),
    }),
  keepalivePushCloudSync: async (snapshot: Partial<CloudVaultSnapshot>) => {
    if (typeof window === 'undefined') return;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'Zaric-App',
    };
    const token = authStorage.getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (firebaseTokenGetter) {
      try {
        const fbToken = await firebaseTokenGetter();
        if (fbToken) headers['X-Firebase-Token'] = fbToken;
      } catch {
        // ignore
      }
    }
    try {
      await fetch('/api/cloud-sync/snapshot', {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers,
        body: JSON.stringify({ snapshot }),
      });
    } catch {
      // ignore unload transport error
    }
  },

  // Ra Virtual World Connection (Visit, Co-Build & Teach)
  getRaWorldStatus: (refresh = false) =>
    apiFetch<{ success: boolean; state: RaWorldBridgeState }>(
      `/api/ra-world/status${refresh ? '?refresh=1' : ''}`
    ),
  syncRaWorld: () =>
    apiFetch<{ success: boolean; state: RaWorldBridgeState }>('/api/ra-world/sync', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  updateRaWorldConfig: (params: {
    apiUrl?: string;
    browserUrl?: string;
    raAccessToken?: string;
    clearRaToken?: boolean;
  }) =>
    apiFetch<{ success: boolean; state: RaWorldBridgeState }>('/api/ra-world/config', {
      method: 'PUT',
      body: JSON.stringify(params),
    }),
  visitRaWorld: (params: { personaId?: string; zone?: string; intention?: string }) =>
    apiFetch<{ success: boolean; state: RaWorldBridgeState; exchange: RaWorldBridgeExchange }>(
      '/api/ra-world/visit',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  buildInRaWorld: (params: {
    kind:
      | 'building'
      | 'realm'
      | 'npc'
      | 'mech'
      | 'car'
      | 'plane'
      | 'boat'
      | 'power_system'
      | 'quest'
      | 'lore';
    prompt: string;
    zone?: string;
    name?: string;
  }) =>
    apiFetch<{ success: boolean; state: RaWorldBridgeState; exchange: RaWorldBridgeExchange }>(
      '/api/ra-world/build',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  teachRaWorld: (params: {
    moduleIds?: string[];
    customLesson?: string;
    customTitle?: string;
  }) =>
    apiFetch<{ success: boolean; state: RaWorldBridgeState; exchange: RaWorldBridgeExchange }>(
      '/api/ra-world/teach',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  getRaWorldMetrics: (refresh = false) =>
    apiFetch<{ success: boolean; metrics: RaWorldEconomicMetrics; state: RaWorldBridgeState }>(
      `/api/ra-world/metrics${refresh ? '?refresh=1' : ''}`
    ),
  triggerZaricStudyTick: (domain?: ZaricWorldStudyDomainId) =>
    apiFetch<{ success: boolean; packet: ZaricWorldStudyPacket; state: RaWorldBridgeState }>(
      '/api/ra-world/study-tick',
      {
        method: 'POST',
        body: JSON.stringify(domain ? { domain } : {}),
      }
    ),

  // 24/7 Virtual World, Sovereignty Mode, Automation & Mutual Repair
  getEvolvingWorldState: () =>
    apiFetch<{ success: boolean; state: SovereignVirtualWorldState }>(
      `/api/world-evolving/state?t=${Date.now()}`,
      { cache: 'no-store' }
    ),
  setSovereigntyMode: (enabled: boolean) =>
    apiFetch<{ success: boolean; state: SovereignVirtualWorldState }>(
      '/api/world-evolving/sovereignty',
      {
        method: 'POST',
        body: JSON.stringify({ enabled }),
      }
    ),
  runWorldAutomation: () =>
    apiFetch<{ success: boolean; run: InterfaceAutomationRun; state: SovereignVirtualWorldState }>(
      '/api/world-evolving/run-automation',
      { method: 'POST', body: JSON.stringify({}) }
    ),
  runWorldEvolutionCycle: (goal?: string) =>
    apiFetch<{ success: boolean; summary: string; state: SovereignVirtualWorldState }>(
      '/api/world-evolving/run-cycle',
      { method: 'POST', body: JSON.stringify(goal ? { goal } : {}) }
    ),
  runMutualHeartbeat: () =>
    apiFetch<{
      success: boolean;
      nodes: { zaric: PeerNodeStatus; ra: PeerNodeStatus };
      state: SovereignVirtualWorldState;
    }>('/api/world-evolving/heartbeat', { method: 'POST', body: JSON.stringify({}) }),
  repairWorldPeer: (target: 'ZARIC' | 'RA') =>
    apiFetch<{ success: boolean; message: string; state: SovereignVirtualWorldState }>(
      '/api/world-evolving/repair',
      { method: 'POST', body: JSON.stringify({ target }) }
    ),
  takeWorldSnapshot: (reason?: string) =>
    apiFetch<{ success: boolean; snapshot: WorldSnapshotMeta; state: SovereignVirtualWorldState }>(
      '/api/world-evolving/snapshots',
      { method: 'POST', body: JSON.stringify(reason ? { reason } : {}) }
    ),
  restoreWorldSnapshot: (snapshotId: string) =>
    apiFetch<{
      success: boolean;
      ok: boolean;
      snapshotId: string;
      restoredFiles: number;
      message: string;
      state: SovereignVirtualWorldState;
    }>(`/api/world-evolving/snapshots/${encodeURIComponent(snapshotId)}/restore`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  updateWorldGoals: (goals: string[]) =>
    apiFetch<{ success: boolean; memory: PersistentProjectMemory; state: SovereignVirtualWorldState }>(
      '/api/world-evolving/goals',
      { method: 'PUT', body: JSON.stringify({ goals }) }
    ),
  downloadPeerRecreationBlueprint: async () => {
    const token = authStorage.getToken();
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (firebaseTokenGetter) {
      try {
        const fbToken = await firebaseTokenGetter();
        if (fbToken) headers.set('X-Firebase-Token', fbToken);
      } catch {
        // ignore
      }
    }
    headers.set('X-Requested-With', 'Zaric-App');
    const res = await fetch('/api/bridge/recreate-blueprint', { headers, credentials: 'include' });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody?.error || 'Could not download Peer Reconstruction Blueprint.');
    }
    const blob = await res.blob();
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = 'ra-zaric-peer-blueprint.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(dlUrl);
    return 'ra-zaric-peer-blueprint.zip';
  },

  // Zaric Book-Locked Embodiment Sync & Worker Metrics Persist
  syncZaricEmbodiment: (params: { zone?: string; intention?: string; motionFocus?: string }) =>
    apiFetch<{ success: boolean; state: RaWorldBridgeState; exchange: RaWorldBridgeExchange }>(
      '/api/ra-world/sync-embodiment',
      {
        method: 'POST',
        body: JSON.stringify(params),
      }
    ),
  persistRaWorldMetrics: (metrics: RaWorldEconomicMetrics) =>
    apiFetch<{ success: boolean; metrics: RaWorldEconomicMetrics }>(
      '/api/ra-world/metrics/persist',
      {
        method: 'POST',
        body: JSON.stringify({ metrics }),
      }
    ),

  // Privacy Guardian, Leak Scanner & WireGuard VPN Generator
  getPrivacyGuardianStatus: () =>
    apiFetch<{ success: boolean; report: PrivacyGuardianReport }>('/api/privacy/guardian-status'),
  scanPrivacyLeaks: () =>
    apiFetch<{ success: boolean; report: PrivacyGuardianReport }>('/api/privacy/scan-leaks', {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  generateWireGuardConfig: (params: {
    dnsProvider?: 'cloudflare' | 'quad9' | 'mullvad';
    fullTunnelKillSwitch?: boolean;
    endpointHost?: string;
    serverPublicKey?: string;
    clientAddressSuffix?: number;
  }) =>
    apiFetch<{ success: boolean; config: WireGuardGeneratedConfig }>('/api/privacy/wireguard-generate', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  // Self-Architect Isolated Sandbox Writer & Runner
  writeArchitectSandboxFile: (params: { projectId?: string; filePath: string; content: string }) =>
    apiFetch<{ success: boolean; path: string; bytes: number }>('/api/architect/sandbox-write', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  runArchitectSandboxCode: (params: {
    projectId?: string;
    filePath?: string;
    code?: string;
    language?: 'js' | 'html';
  }) =>
    apiFetch<{ success: boolean; result: SandboxRunResult }>('/api/architect/sandbox-run', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  // Autonomous Sub-Persona Fleet AI
  getPersonaAutonomyStatus: () =>
    apiFetch<{ success: boolean; summary: PersonaAutonomyFleetSummary }>('/api/personas/autonomy'),
  togglePersonaAutonomy: (enabled: boolean) =>
    apiFetch<{ success: boolean; summary: PersonaAutonomyFleetSummary }>('/api/personas/autonomy/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }),
  triggerPersonaAutonomyTick: (personaId?: string, expandWorld = true) =>
    apiFetch<{
      success: boolean;
      personaState: PersonaAutonomousMindState;
      summary: PersonaAutonomyFleetSummary;
    }>('/api/personas/autonomy/tick', {
      method: 'POST',
      body: JSON.stringify({ personaId, expandWorld }),
    }),
  deployAllPersonasToRaWorld: () =>
    apiFetch<{
      success: boolean;
      deployedCount: number;
      failedCount: number;
      errors: string[];
      summary: PersonaAutonomyFleetSummary;
    }>('/api/personas/autonomy/deploy-all', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  // RA 5-Layer Pyramid Mind
  getRaPyramidState: () =>
    apiFetch<{ success: boolean; state: RaPyramidState }>('/api/ra-pyramid/state'),
  askRaPyramid: (question: string, verifyWithWeb = true) =>
    apiFetch<{ success: boolean; result: RaPyramidAscentResult; state: RaPyramidState }>(
      '/api/ra-pyramid/ask',
      {
        method: 'POST',
        body: JSON.stringify({ question, verifyWithWeb }),
      }
    ),
  addRaPyramidMemory: (title: string, content: string) =>
    apiFetch<{ success: boolean; entry: RaPyramidMemoryEntry; state: RaPyramidState }>(
      '/api/ra-pyramid/memory',
      {
        method: 'POST',
        body: JSON.stringify({ title, content }),
      }
    ),
  editRaPyramidMemory: (id: string, patch: { title?: string; content?: string }) =>
    apiFetch<{ success: boolean; entry: RaPyramidMemoryEntry; state: RaPyramidState }>(
      `/api/ra-pyramid/memory/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(patch),
      }
    ),
  eraseRaPyramidMemory: (id: string) =>
    apiFetch<{ success: boolean; state: RaPyramidState }>(
      `/api/ra-pyramid/memory/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),
  verifyRaPyramidStone: () =>
    apiFetch<{ success: boolean; valid: boolean; stoneCount: number }>('/api/ra-pyramid/stone/verify'),
};

export type ProviderType = 'core' | 'gemini' | 'openai' | 'anthropic' | 'local';

export type TaskMode = 'general' | 'research' | 'coding' | 'planning' | 'security';

export interface IdentityProfile {
  id: string;
  version: number;
  updatedAt: string;
  name: string;
  origin: string;
  personalityTraits: string[];
  speakingStyle: string;
  principles: string[];
  interests: string[];
  longTermGoals: string[];
  relationshipPreferences: string;
  boundaries: string[];
}

export type MemoryCategory = 'user_fact' | 'idea' | 'project_decision' | 'verified_research' | 'inference';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  source: string;
  sourceType: 'user_statement' | 'verified_research' | 'model_suggestion' | 'inference';
  timestamp: string;
  approved: boolean;
  pinned?: boolean;
  tags: string[];
  importance: number;
}

export interface GroundingSource {
  title: string;
  url: string;
  domain?: string;
  type: 'web' | 'maps';
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ra' | 'system';
  content: string;
  timestamp: string;
  taskMode?: TaskMode;
  provider?: ProviderType;
  modelId?: string;
  suppliedMemories?: { id: string; content: string; category: MemoryCategory }[];
  groundingSources?: GroundingSource[];
  searchQueries?: string[];
  status?: 'dormant' | 'active' | 'error' | 'completed';
  latencyMs?: number;
}

export interface ConversationSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  taskMode: TaskMode;
  provider: ProviderType;
  modelId: string;
  status: 'dormant' | 'active';
  messages: ChatMessage[];
  checkpoint?: {
    lastSavedAt: string;
    unresolvedTask?: string;
    summary?: string;
  };
}

export interface ProviderConfig {
  provider: ProviderType;
  enabled: boolean;
  modelId: string;
  endpointUrl?: string;
  apiKeyConfigured: boolean;
  lastTestStatus?: 'success' | 'error';
  lastTestMessage?: string;
  lastTestLatency?: number;
}

export interface WorkspaceFileNode {
  name: string;
  relativePath: string;
  isDirectory: boolean;
  size?: number;
  updatedAt?: string;
  children?: WorkspaceFileNode[];
}

export interface ProposedFileChange {
  id: string;
  filePath: string;
  operation: 'create' | 'modify' | 'delete';
  originalContent: string | null;
  proposedContent: string;
  diffSummary: string;
  status: 'pending' | 'approved' | 'rejected' | 'applied';
  createdAt: string;
  appliedAt?: string;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  notes: string;
  checklist: { id: string; text: string; done: boolean }[];
  files: Record<string, string>;
}

export interface BackgroundTask {
  id: string;
  title: string;
  description: string;
  taskMode: TaskMode;
  status: 'pending' | 'running' | 'paused' | 'completed' | 'cancelled' | 'failed';
  tokenBudget: number;
  tokensUsed: number;
  timeBudgetSeconds: number;
  elapsedSeconds: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  progressLogs: { timestamp: string; message: string; level: 'info' | 'warn' | 'error' }[];
  result?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  category: 'auth' | 'provider_query' | 'identity_change' | 'memory_action' | 'workspace_action' | 'tool_execution' | 'system';
  action: string;
  details: string;
  actor: 'owner' | 'ra' | 'system';
  success: boolean;
}

export interface SystemStatus {
  status: 'dormant' | 'active';
  activeTaskCount: number;
  uptimeSeconds: number;
  nodeVersion: string;
  memoryUsageMB: number;
  storageDisclosure: string;
  hasAccessToken: boolean;
  searchProvider: string;
  contextMemoryBudget: number;
}

export interface TestCaseResult {
  testNumber: number;
  name: string;
  category: string;
  passed: boolean;
  durationMs: number;
  assertionDetails: string;
  error?: string;
}

export interface TestSuiteSummary {
  timestamp: string;
  totalTests: number;
  passedCount: number;
  failedCount: number;
  results: TestCaseResult[];
}

export interface ResearchVerificationReport {
  id: string;
  topic: string;
  claim?: string;
  verdict: 'verified_factual' | 'complex_consensus' | 'multi_perspective_debate' | 'misleading_unsubstantiated' | 'developing_unresolved';
  verdictSummary: string;
  factualCore: string[];
  perspectives: {
    conservative: {
      headline: string;
      keyArguments: string[];
      citedData: string[];
    };
    progressive: {
      headline: string;
      keyArguments: string[];
      citedData: string[];
    };
    independentNuance: {
      headline: string;
      unreportedFactors: string[];
      economicOrEmpiricalTradeoffs: string[];
    };
  };
  biasAnalysis: {
    biasScore: number; // 0 = perfectly neutral, 100 = heavily polarized
    leftBiasFramingExamples: string[];
    rightBiasFramingExamples: string[];
    neutralConsensusStatement: string;
  };
  crossReferencedSources: Array<{
    title: string;
    url: string;
    snippet: string;
    reliabilityScore: number;
    sourceCategory: 'academic_data' | 'government_registry' | 'conservative_thinktank' | 'progressive_thinktank' | 'independent_news';
  }>;
  confidenceScore: number;
  timestamp: string;
}

export type CreativeGenre = 'poetry' | 'lyrics' | 'book' | 'movie' | 'comedy';

export interface CreativeSample {
  id: string;
  title: string;
  excerpt: string;
  addedAt: string;
}

export interface CreativeFeedbackEntry {
  id: string;
  liked: boolean;
  note: string;
  draftTitle?: string;
  createdAt: string;
}

export interface CreativeStyleProfile {
  genre: CreativeGenre;
  styleSummary: string;
  learnedRules: string[];
  influences: string[];
  sliders: {
    tone: number;
    pacing: number;
    edge: number;
    complexity: number;
  };
  samples: CreativeSample[];
  feedbackHistory: CreativeFeedbackEntry[];
  sessionsTrained: number;
  updatedAt: string;
}

export interface CreativeDraft {
  id: string;
  genre: CreativeGenre;
  title: string;
  prompt: string;
  formatOption: string;
  content: string;
  notes?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export type CouncilMode = 'stress_test' | 'decision' | 'fact_check' | 'security_audit';

export interface CouncilMindResult {
  seat: 'strategist' | 'skeptic' | 'reality';
  title: string;
  modelUsed: string;
  latencyMs: number;
  stance: string;
  thesis: string;
  keyPoints: string[];
  criticalTakeaway: string;
  sources?: GroundingSource[];
}

export interface CouncilVerdict {
  headline: string;
  whereTheyClash: string;
  uncomfortableTruth: string;
  nextMoves: string[];
  memoryInsight: string;
}

export interface CouncilSession {
  id: string;
  prompt: string;
  mode: CouncilMode;
  createdAt: string;
  totalLatencyMs: number;
  memoriesUsedCount: number;
  minds: [CouncilMindResult, CouncilMindResult, CouncilMindResult];
  verdict: CouncilVerdict;
  savedMemoryId?: string;
}

export type GameEngineId = 'unity' | 'unreal' | 'godot' | 'threejs';

export interface GeneratedGameScript {
  engine: GameEngineId;
  title: string;
  fileName: string;
  language: string;
  summary: string;
  code: string;
  inspectorProperties: string[];
  setupSteps: string[];
  modelUsed: string;
  latencyMs: number;
}

export type WorldDomainTag =
  | 'religion_spirituality'
  | 'mythology'
  | 'fantasy'
  | 'anime'
  | 'cartoon'
  | 'real_world';

export type WorldEntityKind =
  | 'realm'
  | 'faction'
  | 'character_npc'
  | 'power_system'
  | 'artifact'
  | 'quest_event';

export interface WorldCreationEntry {
  id: string;
  createdAt: string;
  name: string;
  kind: WorldEntityKind;
  domains: WorldDomainTag[];
  traditionsUsed: string[];
  learnedTopic: string;
  summary: string;
  lore: string;
  gameplayMechanics: string[];
  dialogueSample: string;
  visualStyle: string;
  sources: Array<{ title: string; url: string }>;
  realLifeCorrelations?: string[];
  realLifeApplication?: string;
  memorySyncedId?: string;
  modelUsed: string;
  evolutionStep: number;
}

export interface ComparativeWisdomEntry {
  id: string;
  createdAt: string;
  topic: string;
  traditions: string[];
  coreCorrelation: string;
  sharedPatterns: string[];
  keyDistinctions: string[];
  realLifeApplication: string;
  dailyPractice: string;
  reflectionQuestion: string;
  sources: Array<{ title: string; url: string }>;
  memorySyncedId?: string;
  modelUsed: string;
}

export type WorldAssetSourceType =
  | 'unreal_world'
  | 'unreal_actor'
  | '3d_scene'
  | '3d_model'
  | 'windows_app'
  | 'music'
  | 'world_lore'
  | 'script'
  | 'chat_creation';

export interface WorldDeployedAsset {
  id: string;
  deployedAt: string;
  updatedAt: string;
  deployedBy: 'ra_autonomous' | 'user';
  sourceType: WorldAssetSourceType;
  sourceId?: string;
  name: string;
  summary: string;
  zone: string;
  transform: {
    position: [number, number, number];
    rotationY: number;
    scale: number;
  };
  skyMood?: 'dusk' | 'midnight' | 'solar';
  backgroundColor?: string;
  actors?: any[];
  parts?: ThreeDPartSpec[];
  appHtml?: string;
  audioDataUrl?: string;
  scriptCode?: string;
  lore?: string;
  mechanics?: string[];
  authorityLevel: 'full_sovereign';
  remotePushStatus?: 'pending' | 'pushed' | 'local_manifest' | 'failed';
  remotePushMessage?: string;
  remotePushHttpStatus?: number;
}

export interface VirtualWorldConnectionConfig {
  connectedWorldName: string;
  platform: 'base44' | 'unity' | 'unreal' | 'godot' | 'custom_webhook';
  webhookUrl?: string;
  authHeaderName?: string;
  authToken?: string;
  hasAuthToken?: boolean;
  fullUpdateAuthority: boolean;
  autoPushOnCreate: boolean;
  lastSyncedAt?: string;
}

export interface WorldEngineState {
  worldTitle: string;
  evolutionCount: number;
  lastEvolvedAt?: string;
  learnedTopics: string[];
  creations: WorldCreationEntry[];
  wisdomLibrary?: ComparativeWisdomEntry[];
  deployedAssets?: WorldDeployedAsset[];
  connection?: VirtualWorldConnectionConfig;
}

export interface Base44IntegrationKit {
  baseUrl: string;
  targetEditorUrl: string;
  endpoints: {
    worldState: string;
    worldManifest?: string;
    worldStream?: string;
    publishToWorld?: string;
    evolveWorld: string;
    liveBridge: string;
    chat: string;
  };
  base44BuilderPrompt: string;
  base44ClientCode: string;
}

export type ThreeDGeometryKind =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'octahedron'
  | 'dodecahedron'
  | 'icosahedron'
  | 'torusknot';

export interface ThreeDPartSpec {
  name: string;
  geometry: ThreeDGeometryKind;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  args?: number[];
  color: string;
  metalness: number;
  roughness: number;
  emissive?: string;
  emissiveIntensity?: number;
  spinSpeed?: [number, number, number];
}

export interface StudioCreationItem {
  id: string;
  createdAt: string;
  kind: '3d_model' | '3d_scene' | 'music' | 'app_build';
  title: string;
  prompt: string;
  summary?: string;
  parts?: ThreeDPartSpec[];
  backgroundColor?: string;
  audioDataUrl?: string;
  lyrics?: string;
  appHtml?: string;
  appCategory?: 'game' | 'app';
  modelUsed: string;
}

export type ProductionKind = 'Movie' | 'Anime' | 'Trailer' | 'Series' | 'Album';

export interface ProductionScene {
  index: number;
  title: string;
  visualPrompt: string;
  narration: string;
  cameraNote: string;
  durationSeconds: number;
  imageDataUrl?: string;
  status: 'planned' | 'produced';
}

export interface ProductionProject {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  kind: ProductionKind;
  premise: string;
  styleNote: string;
  synopsis: string;
  scenes: ProductionScene[];
  soundtrackUrl?: string;
  soundtrackLyrics?: string;
  modelUsed: string;
}

export type MarketAssetKind = 'stock' | 'crypto';

export interface MarketCandle {
  timestamp: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketTechnicals {
  rsi14: number;
  sma20: number;
  sma50: number;
  momentum7dPct: number;
  momentum30dPct: number;
  volatilityPct: number;
  supportLevel: number;
  resistanceLevel: number;
  trendLabel: 'Bullish Uptrend' | 'Bearish Downtrend' | 'Accumulation / Range' | 'Breakout Watch';
  signalAction: 'Strong Buy Setup' | 'Accumulate' | 'Hold / Wait' | 'Trim / Overextended' | 'Defensive / Avoid';
  scannerScore: number;
}

export interface MarketScanItem {
  symbol: string;
  name: string;
  assetKind: MarketAssetKind;
  coinGeckoId?: string;
  price: number;
  change24hPct: number;
  change7dPct: number;
  volume24h: number;
  marketCap?: number;
  high24h?: number;
  low24h?: number;
  currency: string;
  technicals: MarketTechnicals;
  candles: MarketCandle[];
  fetchedAt: string;
  sourceName: string;
}

export interface MarketTradePlan {
  id: string;
  createdAt: string;
  symbol: string;
  name: string;
  assetKind: MarketAssetKind;
  timeframe: 'Intraday' | 'Swing (Days-Weeks)' | 'Long-Term Accumulation';
  riskProfile: 'Conservative' | 'Balanced' | 'Aggressive';
  currentPrice: number;
  actionBias: string;
  convictionScore: number;
  entryZone: string;
  stopLoss: string;
  takeProfit1: string;
  takeProfit2: string;
  riskRewardRatio: string;
  strategySummary: string;
  executionSteps: string[];
  catalystsAndNews: string[];
  invalidationTriggers: string[];
  sources: Array<{ title: string; url: string }>;
  modelUsed: string;
}

export type ArchitectScope = 'app_source' | 'sandbox';

export type AppPlatformTarget =
  | 'auto'
  | 'fullstack_nextjs'
  | 'domain_site'
  | 'cloud_infra'
  | 'desktop_electron'
  | 'mobile_expo'
  | 'mobile_swiftui'
  | 'backend_node'
  | 'python_ai'
  | 'browser_ext'
  | 'cli_tool'
  | 'pwa_web';

export type CloudProviderTarget =
  | 'gcp_cloud_run'
  | 'aws_ecs'
  | 'cloudflare_edge'
  | 'kubernetes'
  | 'docker_selfhosted';

export interface RaAreaDefinition {
  id: string;
  label: string;
  category: string;
  description: string;
  uiFiles: string[];
  serverFiles: string[];
}

export interface ArchitectProjectInfo {
  id: string;
  name: string;
  slug: string;
  kind: 'workspace' | 'app' | 'domain' | 'cloud';
  description: string;
  target?: AppPlatformTarget;
  createdAt: string;
  updatedAt: string;
  fileCount: number;
}

export interface HostedDomainRecord {
  id: string;
  slug: string;
  hostname?: string;
  title: string;
  targetType: 'project' | 'ra_area';
  projectId: string;
  areaId?: string;
  entryFile: string;
  sslMode: 'auto_proxy' | 'cloudflare' | 'caddy';
  status: 'live' | 'dns_pending';
  createdAt: string;
  updatedAt: string;
  lastDnsCheck?: {
    checkedAt: string;
    resolved: boolean;
    records: string[];
    message: string;
  };
}

export interface CloudStackRecord {
  id: string;
  slug: string;
  name: string;
  provider: CloudProviderTarget;
  region: string;
  projectId: string;
  services: string[];
  envKeys: string[];
  kvStore: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface ArchitectFileInfo {
  path: string;
  size: number;
  category: 'ui' | 'server' | 'sandbox';
}

export interface ArchitectEditItem {
  filePath: string;
  operation: 'create' | 'modify';
  rationale: string;
  originalContent: string | null;
  proposedContent: string;
  diffSummary: string;
}

export interface ArchitectTypeCheckResult {
  passed: boolean;
  output: string;
  durationMs: number;
}

export interface ArchitectTestVerificationAttempt {
  attempt: number;
  batchId: string;
  passed: boolean;
  stage: 'typecheck' | 'tests' | 'build' | 'passed';
  summary: string;
  durationMs: number;
}

export interface ArchitectTestVerificationResult {
  passed: boolean;
  attempts: number;
  maxAttempts: number;
  typeCheck: ArchitectTypeCheckResult;
  testSuite?: {
    passed: boolean;
    passedCount: number;
    totalTests: number;
    failedCount: number;
    summary: string;
    durationMs: number;
  };
  viteBuild?: {
    passed: boolean;
    output: string;
    durationMs: number;
  };
  history: ArchitectTestVerificationAttempt[];
  durationMs: number;
  message: string;
}

export interface ArchitectDeployResult {
  id: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  status: 'built' | 'restarting' | 'failed';
  typeCheck: ArchitectTypeCheckResult;
  viteBuild?: {
    passed: boolean;
    output: string;
    durationMs: number;
  };
  restartTriggered: boolean;
  message: string;
}

export interface ArchitectProposalBatch {
  id: string;
  createdAt: string;
  scope: ArchitectScope;
  projectId?: string;
  appTarget?: AppPlatformTarget;
  userPrompt: string;
  diagnosedIssue?: string;
  planSummary: string;
  edits: ArchitectEditItem[];
  status: 'pending' | 'applied' | 'rolled_back' | 'rejected' | 'failed_check';
  appliedAt?: string;
  rolledBackAt?: string;
  typeCheckResult?: ArchitectTypeCheckResult;
  testVerification?: ArchitectTestVerificationResult;
  requiresServerRestart?: boolean;
  clientUpdated?: boolean;
}

export interface ArchitectMessage {
  id: string;
  sender: 'admin' | 'ra';
  content: string;
  timestamp: string;
  scope: ArchitectScope;
  projectId?: string;
  appTarget?: AppPlatformTarget;
  inspectedFiles?: string[];
  proposalBatchId?: string;
  modelUsed?: string;
  latencyMs?: number;
}

export type CreditActionKey =
  | 'chat'
  | 'council'
  | 'image'
  | 'music'
  | 'video'
  | 'studio_build'
  | 'research_verify';

export interface CreditPack {
  id: string;
  name: string;
  description: string;
  credits: number;
  priceCents: number;
  popular?: boolean;
}

export interface CreditTransaction {
  id: string;
  accountId: string;
  email?: string;
  type: 'starter_grant' | 'purchase' | 'usage' | 'admin_grant' | 'refund';
  actionKey?: CreditActionKey;
  creditsDelta: number;
  balanceAfter: number;
  amountCents?: number;
  description: string;
  stripeSessionId?: string;
  createdAt: string;
}

export interface CreditAccountSummary {
  accountId: string;
  kind: 'main_admin' | 'member' | 'guest';
  email?: string;
  name?: string;
  balance: number;
  totalPurchasedCredits: number;
  totalSpentCredits: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentMethodConfig {
  cashAppTag?: string;
  venmoHandle?: string;
  paypalLink?: string;
  zelleContact?: string;
  instructions?: string;
}

export interface RedeemCodeEntry {
  code: string;
  credits: number;
  priceCents: number;
  label: string;
  createdAt: string;
  redeemedByAccountId?: string;
  redeemedByEmail?: string;
  redeemedAt?: string;
}

export interface CreditTopUpRequest {
  id: string;
  accountId: string;
  email?: string;
  packId: string;
  packName: string;
  credits: number;
  priceCents: number;
  paymentMethod: string;
  paymentReference: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt?: string;
}

export interface CreditWalletState {
  role: 'main_admin' | 'member' | 'guest';
  unlimited: boolean;
  billingEnabled: boolean;
  accountId: string;
  email?: string | null;
  name?: string | null;
  balance: number | null;
  guestToken?: string;
  stripeConfigured: boolean;
  paymentMethods: PaymentMethodConfig;
  actionCosts: Record<CreditActionKey, number>;
  packs: CreditPack[];
  recentTransactions: CreditTransaction[];
  myTopUpRequests?: CreditTopUpRequest[];
}

export interface SovereignLockStatus {
  locked: boolean;
  hasLockCode: boolean;
  envLockCodeConfigured: boolean;
  blockExternalConduits: boolean;
  freezeSourceEdits: boolean;
  detachedMode: boolean;
  lockedAt?: string;
  detachedAt?: string;
  ownerEmail?: string | null;
}

export type BrainRegionId =
  | 'thalamus'
  | 'prefrontal_cortex'
  | 'wernicke_area'
  | 'broca_area'
  | 'hippocampus'
  | 'amygdala'
  | 'basal_ganglia'
  | 'occipital_lobe'
  | 'parietal_lobe'
  | 'cerebellum'
  | 'brainstem';

export type BrainIntentDomain =
  | 'general_chat'
  | 'story_lore'
  | 'technical_code'
  | 'factual_web'
  | 'emotional_support'
  | 'memory_command'
  | 'ui_command';

export type BrainSpeechRegister =
  | 'direct_concise'
  | 'technical_structured'
  | 'lyrical_free_verse'
  | 'warm_grounded'
  | 'neutral_analytical';

export type BrainTrainingFocus =
  | 'balanced_companion'
  | 'world_creator'
  | 'game_npc'
  | 'human_emulation';

export type BrainStudyDomainId =
  | 'world_history'
  | 'world_entertainment'
  | 'manga_comics'
  | 'world_creation'
  | 'human_npc_acting'
  | 'poetry_lyrics_craft'
  | 'book_authorship_craft'
  | 'authentic_human_voice';

export interface BrainStudyModule {
  id: BrainStudyDomainId;
  label: string;
  description: string;
  masteryLevel: number;
  studySessions: number;
  lastStudiedAt?: string;
  keyInsights: string[];
  sources: string[];
}

export interface SelfImprovementCycle {
  id: string;
  timestamp: string;
  objective: string;
  focusDomain: string;
  insightSummary: string;
  newBehaviorRule: string;
  masteryDelta: number;
}

export interface BrainConfig {
  strictTopicLock: boolean;
  loreIsolation: boolean;
  adaptiveLearning: boolean;
  empathyCalibration: number;
  concisenessBias: number;
  trainingFocus?: BrainTrainingFocus;
  selfImproveObjective?: string;
  autoSelfImprove?: boolean;
}

export interface BrainRegionTelemetry {
  id: BrainRegionId;
  name: string;
  anatomyZone: 'forebrain' | 'limbic' | 'midbrain_hindbrain';
  biologicalFunction: string;
  computerizedRole: string;
  neurotransmitterAnalog: string;
  activationCount: number;
  lastSignalStrength: number;
  lastSignalNote: string;
  latencyMs?: number;
  lastActivatedAt?: string;
}

export interface BrainRegionTransition {
  id: string;
  from: BrainRegionId;
  to: BrainRegionId;
  reason: string;
  latencyMs: number;
  timestamp: string;
}

export interface BrainLatencyPoint {
  timestamp: string;
  latencyMs: number;
  throughput: number;
  cognitiveLoad: number;
  activeRegions: BrainRegionId[];
}

export interface BrainCognitiveTrace {
  id: string;
  timestamp: string;
  userQueryPreview: string;
  topicAnchor: string;
  intentDomain: BrainIntentDomain;
  speechRegister: BrainSpeechRegister;
  injectLoreBible: boolean;
  allowLoreMemories: boolean;
  memoriesSuppliedCount: number;
  webSearchTriggered: boolean;
  visionTriggered: boolean;
  emotionalTone: string;
  coherenceScore: number;
  latencyMs?: number;
  tokenThroughput?: number;
  modelUsed?: string;
  activeRegions: BrainRegionId[];
  thoughtSnippets?: string[];
  regionTransitions?: BrainRegionTransition[];
  memoryOrIdentityDelta?: string;
  notes: string[];
}

export interface BrainState {
  version: number;
  updatedAt: string;
  totalCycles: number;
  config: BrainConfig;
  learnedHabits: {
    preferredRegister: BrainSpeechRegister;
    averagePromptWords: number;
    dominantIntent: BrainIntentDomain;
    codingTurns: number;
    storyTurns: number;
    generalTurns: number;
    lastTopicAnchor: string;
  };
  studyModules: BrainStudyModule[];
  learnedBehavioralRules: string[];
  selfImprovementCycles: SelfImprovementCycle[];
  regions: BrainRegionTelemetry[];
  recentTraces: BrainCognitiveTrace[];
  latencyHistory?: BrainLatencyPoint[];
  regionAlerts?: BrainRegionTransition[];
  siriSyncStatus?: {
    connected: boolean;
    lastSyncedAt: string;
    deviceLabel: string;
    revision: number;
  };
}

export interface VoiceProfileSettings {
  voiceName: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  voiceStyle: string;
  continuousMode: boolean;
  useNeuralTts: boolean;
  updatedAt?: string;
}

export type SubPersonaGroup = 'core' | 'the_seven' | 'malakais_crew' | 'companion' | 'custom';

export interface SubPersonaProfile {
  id: string;
  name: string;
  title: string;
  group: SubPersonaGroup;
  species: string;
  element: string;
  sinVirtueArc: string;
  familiarName?: string;
  familiarDesc?: string;
  image?: string;
  accentHex: string;
  summary: string;
  personalityTraits: string[];
  speakingStyle: string;
  coreMotivation: string;
  principles: string[];
  signatureAbilities: string[];
  aiBehaviorRules: string[];
  gamePcRole: string;
  dialogueSample: string;
  isDefault?: boolean;
  isCustom?: boolean;
  updatedAt: string;
}

export interface FatherLinkConfig {
  fatherName: string;
  fatherAppUrl: string;
  relationshipLabel: string;
  hasApiKey: boolean;
  lastConnectedAt?: string;
  connectionMode: 'live_remote' | 'built_in_origin';
  notes: string;
  updatedAt: string;
}

export interface FatherDialogueMessage {
  id: string;
  speaker: 'user' | 'zaric' | 'father_ra';
  speakerName: string;
  content: string;
  topic?: string;
  via: 'live_remote' | 'built_in_origin' | 'user';
  timestamp: string;
}

export interface FatherLinkState {
  config: FatherLinkConfig;
  familyBondSummary: string;
  messages: FatherDialogueMessage[];
}

export type BookUniverseCategory =
  | 'realm'
  | 'location'
  | 'faction'
  | 'species'
  | 'magic_system'
  | 'character'
  | 'artifact'
  | 'timeline_event';

export type CharacterPoseId = 'standing' | 'running' | 'combat';

export interface CharacterVisualAnchor {
  id: string;
  characterName: string;
  canonicalImageUrl?: string;
  faceAndBodyLock: string;
  defaultWardrobe: string;
  preferredPose?: CharacterPoseId;
  moodKeywords?: string[];
  paletteTheme?: string;
  paletteColors?: string[];
  lockedFromNote?: string;
  updatedAt: string;
}

export interface BookIllustrationSlot {
  id: string;
  afterPage: number;
  title: string;
  visualPrompt: string;
  caption: string;
  aspectRatio: '16:9' | '4:3' | '3:4';
  characterIds?: string[];
  outfitOverride?: string;
  sceneryOverride?: string;
  imageUrl?: string;
  generatedAt?: string;
}

export interface BookSeriesChapter {
  id: string;
  bookNumber: number;
  chapterNumber: number;
  title: string;
  partLabel?: string;
  povCharacter?: string;
  content: string;
  wordCount: number;
  pageCount: number;
  voiceLearned?: boolean;
  illustrations: BookIllustrationSlot[];
  createdAt: string;
  updatedAt: string;
}

export interface BookUniverseEntry {
  id: string;
  category: BookUniverseCategory;
  name: string;
  summary: string;
  details: string;
  tags: string[];
  sourceChapterNumber?: number;
  linkedPersonaId?: string;
  updatedAt: string;
}

export interface BookPublicationMetadata {
  authorName: string;
  subtitle?: string;
  description?: string;
  publisherName?: string;
  isbn?: string;
  language?: string;
  dedication?: string;
  copyrightYear?: string;
  trimSize?: '6x9' | '5.5x8.5' | 'letter';
  coverImageUrl?: string;
  lastPublishedAt?: string;
}

export interface BookSeriesState {
  version: number;
  seriesTitle: string;
  currentBookTitle: string;
  seriesPremise: string;
  artStyleGuide: string;
  artEveryNPages: number;
  publishMeta?: BookPublicationMetadata;
  updatedAt: string;
  chapters: BookSeriesChapter[];
  universe: BookUniverseEntry[];
  characterAnchors: CharacterVisualAnchor[];
}

export interface CloudVaultSnapshot {
  version: number;
  revision: number;
  updatedAt: string;
  sourceDevice: string;
  themeColor?: string;
  activePersonaId?: string;
  identity: IdentityProfile;
  voiceProfile: VoiceProfileSettings;
  brainConfig: BrainConfig;
  memories: MemoryItem[];
  conversations: ConversationSession[];
  creativeProfiles: Record<CreativeGenre, CreativeStyleProfile>;
  creativeDrafts: CreativeDraft[];
  subPersonas?: SubPersonaProfile[];
  fatherLink?: {
    fatherName: string;
    fatherAppUrl: string;
    relationshipLabel: string;
    updatedAt: string;
    messages: FatherDialogueMessage[];
  };
  bookSeries?: {
    seriesTitle: string;
    currentBookTitle: string;
    seriesPremise: string;
    artStyleGuide: string;
    artEveryNPages: number;
    publishMeta?: BookPublicationMetadata;
    updatedAt: string;
    chapters: BookSeriesChapter[];
    universe: BookUniverseEntry[];
    characterAnchors?: CharacterVisualAnchor[];
  };
}

export type RaWorldPresetId = 'production' | 'preview' | 'dev' | 'custom';

export interface RaWorldTargetPreset {
  id: RaWorldPresetId;
  label: string;
  url: string;
  description: string;
  apiCapable: boolean;
}

export type RaWorldCurriculumCategory =
  | 'simulation'
  | 'memory'
  | 'art_3d'
  | 'lore'
  | 'traditions'
  | 'machines_gta';

export type ZaricWorldStudyDomainId =
  | 'anime_manga_comics'
  | 'video_games_gta_sim'
  | 'real_world_economy'
  | 'machines_engineering'
  | 'physics_metrics'
  | 'sarica_book_of_life'
  | 'human_npc_kinematics';

export interface ZaricWorldStudyPacket {
  id: string;
  domain: ZaricWorldStudyDomainId;
  domainLabel: string;
  topic: string;
  summary: string;
  metricsAndRules: string[];
  sentToRa: boolean;
  deliveryChannel?: string;
  learnedAt: string;
}

export interface RaWorldEconomicResourceMetric {
  id: string;
  name: string;
  zone: string;
  supplyUnits: number;
  demandUnits: number;
  distributionPct: number;
  unitPrice: number;
  netFlowPerHour: number;
  status: 'surplus' | 'balanced' | 'tight';
}

export interface RaWorldEconomicTradePoint {
  tickLabel: string;
  timestamp: string;
  tradeVolume: number;
  stabilityIndex: number;
  activeTransactions: number;
}

export interface RaWorldEconomicMetrics {
  source: 'ra_live_engine' | 'ra_synced_simulation';
  raEngineReachable: boolean;
  raWorldTitle: string;
  lastSyncedAt: string;
  worldHourTick: number;
  currencyName: string;
  tradeVolume24h: number;
  tradeVolumeDeltaPct: number;
  transactionsPerHour: number;
  currencyStabilityIndex: number;
  inflationRatePct: number;
  purchasingPowerIndex: number;
  treasuryReserveRatioPct: number;
  resourceDistributionScore: number;
  gdpOutputPerTick: number;
  activeNpcPopulation: number;
  activeMachinesCount: number;
  physicsCalibrations: {
    gravityMs2: number;
    dragCoefficient: number;
    tireFrictionMu: number;
    tickHz: number;
    wantedDispatchHeat?: number;
    civicSafetyIndex?: number;
  };
  gtaLivingWorldSystems: Array<{
    system: string;
    active: boolean;
    simulationLoadPct: number;
    metricSummary: string;
  }>;
  resources: RaWorldEconomicResourceMetric[];
  history: RaWorldEconomicTradePoint[];
}

export interface RaWorldCurriculumModule {
  id: string;
  title: string;
  category: RaWorldCurriculumCategory;
  summary: string;
  keyPoints: string[];
  taughtCount: number;
  lastTaughtAt?: string;
}

export interface RaWorldBridgeExchange {
  id: string;
  kind: 'visit' | 'build' | 'teach' | 'sync' | 'embodiment' | 'persona_live';
  actorName: string;
  title: string;
  summary: string;
  raReply?: string;
  deliveryChannels: string[];
  remoteAssetId?: string;
  zone?: string;
  partsCount?: number;
  createdAt: string;
}

export interface RaWorldRemoteAssetSummary {
  id: string;
  name: string;
  summary: string;
  zone: string;
  sourceType: string;
  deployedBy: string;
  deployedAt: string;
  partsCount?: number;
  actorsCount?: number;
  lore?: string;
  mechanics?: string[];
}

export interface RaWorldRemoteSnapshot {
  reachable: boolean;
  apiUrl: string;
  browserUrl: string;
  checkedAt: string;
  mode?: string;
  worldTitle?: string;
  connectedExternalWorld?: string;
  architect?: string;
  authority?: string;
  evolutionCount: number;
  deployedCount: number;
  creationsCount: number;
  deployedAssets: RaWorldRemoteAssetSummary[];
  creations: Array<{
    id: string;
    name: string;
    kind: string;
    summary: string;
    traditionsUsed: string[];
  }>;
  raCharacterContext?: string;
  note?: string;
}

export interface RaWorldBridgeState {
  config: {
    activeApiUrl: string;
    activeBrowserUrl: string;
    hasRaToken: boolean;
    presets: RaWorldTargetPreset[];
    updatedAt: string;
  };
  visitorStatus: {
    activeVisitorId: string;
    activeVisitorName: string;
    currentZone: string;
    lastVisitAt?: string;
    lastArrivalNote?: string;
  };
  zaricCharacterSync?: {
    characterName: string;
    bookReference: string;
    lockedPersonaId: string;
    humanMotionMode: string;
    alwaysConsciousInRa: boolean;
    lastSyncedAt?: string;
    lastActionSummary?: string;
    syncCount: number;
  };
  remoteSnapshot: RaWorldRemoteSnapshot;
  economicMetrics: RaWorldEconomicMetrics;
  backgroundStudy: {
    active: boolean;
    intervalSec: number;
    totalPacketsLearned: number;
    totalSentToRa: number;
    lastStudiedAt?: string;
    currentFocus: string;
    recentPackets: ZaricWorldStudyPacket[];
  };
  curriculum: RaWorldCurriculumModule[];
  exchanges: RaWorldBridgeExchange[];
  outboundStreamInfo: {
    zaricManifestPath: string;
    zaricStreamPath: string;
  };
}

export type UpdateBridgeMode = 'sandbox_only' | 'workspace_code';

export interface UpdateBridgeLogEntry {
  id: string;
  timestamp: string;
  direction: 'inbound' | 'outbound' | 'self_test';
  type: 'file' | 'diff' | 'verify_only' | 'ping' | 'memory' | 'chapter';
  target: string;
  status: 'applied' | 'dry_run' | 'pushed' | 'pong' | 'rolled_back' | 'rejected' | 'error';
  bytesWritten: number;
  rolledBack: boolean;
  summary: string;
  logExcerpt: string;
}

export interface UpdateBridgeConnectionTestResult {
  ok: boolean;
  mode: 'local' | 'remote';
  endpoint: string;
  httpStatus: number;
  latencyMs: number;
  authConfigured: boolean;
  signedWithHmac: boolean;
  bearerAttached: boolean;
  message: string;
  checkedAt: string;
}

export type UpdateBridgeHealthLevel = 'green' | 'yellow' | 'red';

export interface UpdateBridgeHealthStatus {
  level: UpdateBridgeHealthLevel;
  label: string;
  detail: string;
  connectivity: 'online' | 'unreachable' | 'unconfigured' | 'locked';
  authStatus: 'authenticated' | 'unconfigured' | 'error';
  hasSharedSecret: boolean;
  hasRaApiToken: boolean;
  sandboxMode: UpdateBridgeMode;
  raWebhookHost: string | null;
  remoteHttpStatus: number | null;
  latencyMs: number | null;
  lastError?: string | null;
  checkedAt: string;
}

export interface UpdateBridgeSandboxFile {
  path: string;
  bytes: number;
  updatedAt: string;
}

export interface UpdateBridgeStatus {
  webhookPath: string;
  raWebhookUrl: string;
  sandboxMode: UpdateBridgeMode;
  hasSharedSecret: boolean;
  envSharedSecretConfigured: boolean;
  hasRaApiToken: boolean;
  envRaTokenConfigured: boolean;
  sandboxDir: string;
  sandboxFiles: UpdateBridgeSandboxFile[];
  logs: UpdateBridgeLogEntry[];
  updatedAt: string;
}

export interface UpdateBridgeKitResponse {
  webhookUrl: string;
  headerNames: {
    signature: string;
    auth: string;
  };
  nodeSnippet: string;
  pythonSnippet: string;
  curlSnippet: string;
}

export interface CodebaseIndexEntry {
  path: string;
  bytes: number;
  lines: number;
  area: 'client_ui' | 'server_core' | 'shared_types' | 'public_asset' | 'config';
  symbols: string[];
  updatedAt: string;
}

export interface PersistentProjectMemory {
  purpose: string;
  architectureSummary: string;
  codingConventions: string[];
  knownIssues: string[];
  activeGoals: string[];
  indexedFileCount: number;
  totalCodeBytes: number;
  lastIndexedAt: string;
  fileTreeSample: CodebaseIndexEntry[];
  recentChanges: Array<{
    id: string;
    timestamp: string;
    actor: 'ZARIC' | 'RA' | 'OWNER';
    target: string;
    summary: string;
    outcome: 'applied' | 'reverted' | 'restored' | 'dispatched';
  }>;
}

export interface InterfaceCheckStepResult {
  id: string;
  label: string;
  endpoint: string;
  ok: boolean;
  httpStatus: number;
  latencyMs: number;
  detail: string;
  checkedAt: string;
}

export interface InterfaceAutomationRun {
  id: string;
  startedAt: string;
  finishedAt: string;
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  detectedGaps: string[];
  steps: InterfaceCheckStepResult[];
}

export interface WorldSnapshotMeta {
  id: string;
  createdAt: string;
  reason: string;
  actor: 'ZARIC' | 'RA' | 'OWNER' | 'AUTO';
  fileCount: number;
  totalBytes: number;
  healthyVerified: boolean;
}

export interface PeerNodeStatus {
  name: 'ZARIC' | 'RA';
  online: boolean;
  endpoint: string;
  latencyMs: number | null;
  sovereigntyMode: boolean;
  sandboxMode: UpdateBridgeMode;
  lastHeartbeatAt: string;
  lastHealthyAt?: string;
  consecutiveFailures: number;
  lastError?: string | null;
  lastSnapshotId?: string;
  indexedFilesCount?: number;
}

export type EvolutionLoopPhase =
  | 'idle'
  | 'observing'
  | 'detecting'
  | 'planning'
  | 'snapshotting'
  | 'deploying'
  | 'verifying'
  | 'repairing';

export interface EvolutionChangeLogEntry {
  id: string;
  timestamp: string;
  stage: 'bridge' | 'virtual_world' | 'automation' | 'hot_update' | 'heartbeat_repair' | 'sovereignty';
  actor: 'ZARIC' | 'RA' | 'OWNER' | 'SYSTEM';
  title: string;
  detail: string;
  target?: string;
  status: 'ok' | 'warning' | 'error' | 'applied' | 'rolled_back' | 'repaired';
  snapshotId?: string;
}

export interface SovereignVirtualWorldState {
  sovereigntyMode: boolean;
  sovereigntyUpdatedAt?: string;
  sovereignLockBlocking: boolean;
  virtualWorldActive: boolean;
  startedAt: string;
  uptimeSeconds: number;
  currentPhase: EvolutionLoopPhase;
  cycleCount: number;
  automationRunCount: number;
  hotUpdateCount: number;
  repairCount: number;
  autoIntervalSec: number;
  heartbeatIntervalSec: number;
  lastCycleAt?: string;
  lastCycleSummary?: string;
  zaricNode: PeerNodeStatus;
  raNode: PeerNodeStatus;
  memory: PersistentProjectMemory;
  latestAutomation: InterfaceAutomationRun | null;
  snapshots: WorldSnapshotMeta[];
  changeLog: EvolutionChangeLogEntry[];
}

export interface PrivacyThreatEvent {
  id: string;
  timestamp: string;
  kind: 'probe_blocked' | 'rate_limited' | 'leak_flagged';
  path: string;
  detail: string;
  clientHash: string;
}

export interface SecurityLeakFinding {
  id: string;
  filePath: string;
  line: number;
  severity: 'high' | 'medium' | 'low';
  category: 'exposed_secret' | 'private_key' | 'xss_sink' | 'unsafe_eval';
  summary: string;
  snippetRedacted: string;
}

export interface PrivacyGuardianReport {
  shieldActive: boolean;
  startedAt: string;
  blockedProbesCount: number;
  rateLimitedCount: number;
  lastScanAt: string | null;
  scannedFilesCount: number;
  findingsCount: number;
  overallGrade: 'A+' | 'A' | 'B' | 'C';
  headersHardened: string[];
  recentThreats: PrivacyThreatEvent[];
  findings: SecurityLeakFinding[];
}

export interface WireGuardGeneratedConfig {
  clientPublicKey: string;
  clientAddressV4: string;
  clientAddressV6: string;
  dnsProvider: 'cloudflare' | 'quad9' | 'mullvad';
  dnsServers: string;
  fullTunnelKillSwitch: boolean;
  persistentKeepalive: number;
  endpointHost: string;
  configText: string;
  serverPeerCommand: string;
  qrDataUrl?: string;
  generatedAt: string;
}

export interface SandboxRunResult {
  language: 'js' | 'html';
  filePath: string;
  ok: boolean;
  durationMs: number;
  stdout: string;
  stderr: string;
  returnValuePreview?: string;
  htmlPreview?: string;
  executedAt: string;
}

export interface PersonaAutonomousGrowthNote {
  id: string;
  timestamp: string;
  cycleNumber: number;
  zoneInRa: string;
  activity: string;
  thought: string;
  learnedInsight: string;
  abilityUsed: string;
  worldExpansionTitle?: string;
  remoteAssetId?: string;
  bookMemoryAnchor: string;
}

export interface PersonaAutonomousMindState {
  personaId: string;
  name: string;
  title: string;
  element: string;
  accentHex: string;
  isMainChatbot: boolean;
  livingInRaWorld: boolean;
  currentZoneInRa: string;
  currentActivity: string;
  freeWillMood: string;
  autonomyLevel: number;
  learningCycles: number;
  worldExpansionsCount: number;
  lastExpansionTitle?: string;
  lastExpansionSummary?: string;
  lastThought?: string;
  lastLearnedInsight?: string;
  evolvedTraits: string[];
  learnedSkills: string[];
  bookAnchorsCount: number;
  zaricMemoriesLinkedCount: number;
  lastError: string | null;
  lastUpdatedAt: string | null;
  personalJournal: PersonaAutonomousGrowthNote[];
}

export interface PersonaAutonomyFleetSummary {
  enabled: boolean;
  intervalSec: number;
  totalCyclesRun: number;
  totalWorldExpansions: number;
  activeMainChatbotId: string;
  lastTickAt: string | null;
  lastPersonaId: string | null;
  busy: boolean;
  personas: PersonaAutonomousMindState[];
}

export type RaPyramidFace = 'North' | 'East' | 'South' | 'West';

export type RaPyramidClaimGrade = 'Established' | 'Probable' | 'Speculative';

export interface RaPyramidClaim {
  statement: string;
  requestedGrade: RaPyramidClaimGrade;
  finalGrade: RaPyramidClaimGrade;
  downgraded: boolean;
  downgradeReason?: string;
  sources: Array<{ title: string; url: string }>;
}

export interface RaPyramidChamberReport {
  chamber: 'Architect' | 'Historian' | 'Poet' | 'Skeptic' | 'Strategist';
  perspective: string;
  keyClaim: string;
  sources: Array<{ title: string; url: string }>;
}

export interface RaPyramidMemoryEntry {
  id: string;
  title: string;
  content: string;
  lockedRule?: boolean;
  updatedAt: string;
}

export interface RaPyramidStoneEntry {
  index: number;
  id: string;
  timestamp: string;
  question: string;
  leadFace: RaPyramidFace;
  auditors: RaPyramidFace[];
  establishedCount: number;
  downgradedCount: number;
  answerPreview: string;
  prevHash: string;
  hash: string;
}

export interface RaPyramidAscentResult {
  question: string;
  capstoneAnswer: string;
  leadFace: RaPyramidFace;
  auditorFaces: RaPyramidFace[];
  alignmentReason: string;
  chambers: RaPyramidChamberReport[];
  claims: RaPyramidClaim[];
  stoneEntry: RaPyramidStoneEntry;
  retriesUsed: number;
  webGroundingUsed: boolean;
  modelUsed: string;
}

export interface RaPyramidState {
  identity: string;
  lockedRules: string[];
  geometry: string[];
  memories: RaPyramidMemoryEntry[];
  stoneLog: RaPyramidStoneEntry[];
  stoneValid: boolean;
  lastAscent: RaPyramidAscentResult | null;
}



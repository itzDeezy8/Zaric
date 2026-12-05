/// <reference lib="webworker" />

import type {
  RaWorldEconomicMetrics,
  RaWorldEconomicResourceMetric,
  RaWorldEconomicTradePoint,
} from '../types.js';

export interface RaWorldSimInputSnapshot {
  reachable: boolean;
  worldTitle: string;
  evolutionCount: number;
  deployedCount: number;
  creationsCount: number;
  totalPacketsLearned: number;
  deployedAssets: Array<{
    name: string;
    sourceType: string;
    zone: string;
    summary: string;
    partsCount?: number;
    actorsCount?: number;
  }>;
}

export interface RaWorldWorkerPersistedState {
  metrics: RaWorldEconomicMetrics;
  inputSnapshot: RaWorldSimInputSnapshot;
  workerTicks: number;
  minimizedFlushCount: number;
  lastTickAt: string;
  persistedAt: string;
}

export type WorkerInboundMessage =
  | {
      type: 'INIT_OR_SEED';
      metrics?: RaWorldEconomicMetrics;
      inputSnapshot?: RaWorldSimInputSnapshot;
      tickIntervalMs?: number;
    }
  | {
      type: 'UPDATE_INPUTS';
      inputSnapshot?: RaWorldSimInputSnapshot;
      metrics?: RaWorldEconomicMetrics;
    }
  | {
      type: 'TICK_NOW';
      reason?: string;
    }
  | {
      type: 'FLUSH_PERSIST';
      reason?: 'minimized' | 'pagehide' | 'manual' | 'interval';
    }
  | {
      type: 'GET_STATE';
    };

export type WorkerOutboundMessage = {
  type: 'SIM_STATE';
  state: RaWorldWorkerPersistedState;
  reason: string;
  persistedToIndexedDb: boolean;
};

const IDB_NAME = 'zaric_ra_world_sim_db';
const IDB_STORE = 'sim_state';
const IDB_KEY = 'latest';

const DEFAULT_INPUTS: RaWorldSimInputSnapshot = {
  reachable: false,
  worldTitle: 'Omniverse Crossroads',
  evolutionCount: 0,
  deployedCount: 0,
  creationsCount: 0,
  totalPacketsLearned: 0,
  deployedAssets: [],
};

let currentState: RaWorldWorkerPersistedState | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;
let activeTickMs = 5000;
let broadcast: BroadcastChannel | null = null;

try {
  if (typeof BroadcastChannel !== 'undefined') {
    broadcast = new BroadcastChannel('zaric-ra-world-sim');
  }
} catch {
  broadcast = null;
}

function openSimDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable in worker context'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function loadPersistedFromIdb(): Promise<RaWorldWorkerPersistedState | null> {
  try {
    const db = await openSimDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const getReq = store.get(IDB_KEY);
      getReq.onsuccess = () => {
        resolve((getReq.result as RaWorldWorkerPersistedState) || null);
      };
      getReq.onerror = () => reject(getReq.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

async function savePersistedToIdb(state: RaWorldWorkerPersistedState): Promise<boolean> {
  try {
    const db = await openSimDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const putReq = store.put(state, IDB_KEY);
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error);
      tx.oncomplete = () => db.close();
    });
    return true;
  } catch {
    return false;
  }
}

function buildDefaultMetrics(inputs: RaWorldSimInputSnapshot): RaWorldEconomicMetrics {
  const now = new Date().toISOString();
  const initialHistory: RaWorldEconomicTradePoint[] = Array.from({ length: 8 }, (_, idx) => {
    const t = new Date(Date.now() - (7 - idx) * 60 * 60 * 1000);
    const label = `${String(t.getHours()).padStart(2, '0')}:00`;
    return {
      tickLabel: label,
      timestamp: t.toISOString(),
      tradeVolume: 48200 + idx * 1450,
      stabilityIndex: Number((91.4 + (idx % 3) * 0.4).toFixed(1)),
      activeTransactions: 310 + idx * 12,
    };
  });

  return {
    source: 'ra_synced_simulation',
    raEngineReachable: inputs.reachable,
    raWorldTitle: inputs.worldTitle || 'Omniverse Crossroads',
    lastSyncedAt: now,
    worldHourTick: 100,
    currencyName: 'Saric Aureum Marks',
    tradeVolume24h: 58350,
    tradeVolumeDeltaPct: 3.8,
    transactionsPerHour: 394,
    currencyStabilityIndex: 92.2,
    inflationRatePct: 1.6,
    purchasingPowerIndex: 103.4,
    treasuryReserveRatioPct: 38.5,
    resourceDistributionScore: 86.4,
    gdpOutputPerTick: 6420,
    activeNpcPopulation: 148,
    activeMachinesCount: 34,
    physicsCalibrations: {
      gravityMs2: 9.81,
      dragCoefficient: 0.32,
      tireFrictionMu: 0.88,
      tickHz: 60,
      civicSafetyIndex: 94.2,
    },
    gtaLivingWorldSystems: [],
    resources: [],
    history: initialHistory,
  };
}

function computeNextMetrics(
  prev: RaWorldEconomicMetrics,
  inputs: RaWorldSimInputSnapshot
): RaWorldEconomicMetrics {
  const now = new Date().toISOString();
  const assets = inputs.deployedAssets || [];
  const creationsCount = inputs.creationsCount || 0;
  const evoCount = inputs.evolutionCount || 0;
  const totalParts = assets.reduce((acc, a) => acc + (a.partsCount || 2), 0);
  const totalActors = assets.reduce((acc, a) => acc + (a.actorsCount || 0), 0);
  const vehicleAssets = assets.filter(a =>
    /car|plane|boat|mech|skiff|rig|vehicle|transit/i.test(`${a.name} ${a.sourceType} ${a.summary}`)
  ).length;
  const buildingAssets = assets.filter(a =>
    /forge|shrine|market|plaza|building|hall|tower|citadel|house/i.test(`${a.name} ${a.sourceType} ${a.summary}`)
  ).length;

  const studyBoost = Math.min(30, inputs.totalPacketsLearned || 0);
  const nextTick = (prev.worldHourTick || 100) + 1;
  const cycleWave = Math.sin(nextTick * 0.45);
  const microShift = Math.cos(nextTick * 0.72);
  const weatherPulse = Math.sin(nextTick * 0.29);

  const baseVolume =
    42000 +
    assets.length * 1950 +
    creationsCount * 1200 +
    evoCount * 680 +
    studyBoost * 410 +
    totalParts * 85;
  const tradeVolume24h = Math.round(baseVolume + cycleWave * 2150);
  const tradeVolumeDeltaPct = Number(
    (((tradeVolume24h - Math.max(1, prev.tradeVolume24h)) / Math.max(1, prev.tradeVolume24h)) * 100).toFixed(2)
  );
  const transactionsPerHour = Math.max(
    120,
    Math.round(240 + assets.length * 14 + vehicleAssets * 18 + evoCount * 6 + cycleWave * 19)
  );

  const stabilityRaw =
    88.5 +
    (inputs.reachable ? 2.4 : -1.2) +
    Math.min(4.2, buildingAssets * 0.45 + studyBoost * 0.14) +
    microShift * 0.85;
  const currencyStabilityIndex = Number(Math.max(55, Math.min(99.6, stabilityRaw)).toFixed(1));
  const inflationRatePct = Number(
    Math.max(0.4, Math.min(6.5, 2.3 - (currencyStabilityIndex - 88) * 0.14 + Math.abs(cycleWave) * 0.25)).toFixed(2)
  );
  const purchasingPowerIndex = Number((100 + (currencyStabilityIndex - 90) * 1.15).toFixed(1));
  const treasuryReserveRatioPct = Number(
    Math.max(20, Math.min(60, 35.0 + creationsCount * 0.6 + buildingAssets * 0.5 + microShift * 0.7)).toFixed(1)
  );

  const activeNpcPopulation = Math.max(
    64,
    110 + totalActors + buildingAssets * 14 + creationsCount * 6 + Math.round(Math.abs(cycleWave) * 8)
  );
  const activeMachinesCount = Math.max(12, 22 + vehicleAssets * 4 + Math.round(assets.length * 1.4));
  const gdpOutputPerTick = Math.round(tradeVolume24h / 9.2);

  // Real-time Physics Kinematics Calibration (coastal drag, road friction, civic safety)
  const dragCoefficient = Number(Math.max(0.28, Math.min(0.38, 0.32 + weatherPulse * 0.025)).toFixed(3));
  const tireFrictionMu = Number(Math.max(0.76, Math.min(0.94, 0.87 + microShift * 0.035)).toFixed(2));
  const civicSafetyIndex = Number(
    Math.max(82, Math.min(99.4, 92.6 + (inputs.reachable ? 2.1 : 0.4) + Math.min(3, studyBoost * 0.1) + microShift * 1.1)).toFixed(1)
  );

  const zoneAssetCounts = assets.reduce<Record<string, number>>((acc, a) => {
    const z = (a.zone || 'Omniverse Central Plaza').toLowerCase();
    acc[z] = (acc[z] || 0) + 1;
    return acc;
  }, {});

  const resources: RaWorldEconomicResourceMetric[] = [
    {
      id: 'stormlight_cells',
      name: 'Stormlight & Mana Cells',
      zone: 'Creation Forge',
      supplyUnits: Math.round(3600 + (zoneAssetCounts['creation forge'] || 1) * 320 + studyBoost * 35),
      demandUnits: Math.round(3350 + evoCount * 45 + Math.abs(cycleWave) * 180),
      distributionPct: 24.0,
      unitPrice: Number((14.2 - microShift * 0.45).toFixed(2)),
      netFlowPerHour: Math.round(95 + studyBoost * 2 + cycleWave * 28),
      status: 'surplus',
    },
    {
      id: 'forged_alloys',
      name: 'Forged Iron & Machine Alloys',
      zone: 'Ferrothyn Foundry',
      supplyUnits: Math.round(2850 + buildingAssets * 140 + vehicleAssets * 90),
      demandUnits: Math.round(2790 + activeMachinesCount * 16 + evoCount * 30),
      distributionPct: 21.5,
      unitPrice: Number((22.4 + cycleWave * 0.85).toFixed(2)),
      netFlowPerHour: Math.round(24 + microShift * 22),
      status: 'balanced',
    },
    {
      id: 'provisions_goods',
      name: 'Provisions & Street Goods',
      zone: 'Mercy Row Market',
      supplyUnits: Math.round(4800 + activeNpcPopulation * 11 + buildingAssets * 60),
      demandUnits: Math.round(4580 + activeNpcPopulation * 10.2),
      distributionPct: 23.0,
      unitPrice: Number((6.35 + (inflationRatePct - 1.5) * 0.25).toFixed(2)),
      netFlowPerHour: Math.round(62 + cycleWave * 18),
      status: 'balanced',
    },
    {
      id: 'transit_fuel',
      name: 'Transit Fuel & Drive Cores',
      zone: 'Skyharbor Airfield',
      supplyUnits: Math.round(2050 + vehicleAssets * 110 + (zoneAssetCounts['skyharbor airfield'] || 0) * 260),
      demandUnits: Math.round(2120 + activeMachinesCount * 18 + Math.abs(microShift) * 95),
      distributionPct: 15.5,
      unitPrice: Number((19.6 + Math.abs(cycleWave) * 1.1).toFixed(2)),
      netFlowPerHour: Math.round(-18 + microShift * 25),
      status: vehicleAssets > 2 ? 'balanced' : 'tight',
    },
    {
      id: 'civic_scrip',
      name: 'Civic Liquidity & Guild Credit',
      zone: 'Omniverse Central Plaza',
      supplyUnits: Math.round(4400 + (zoneAssetCounts['omniverse central plaza'] || 1) * 240 + evoCount * 65),
      demandUnits: Math.round(4180 + transactionsPerHour * 1.8),
      distributionPct: 16.0,
      unitPrice: 1.0,
      netFlowPerHour: Math.round(54 + cycleWave * 16),
      status: 'surplus',
    },
  ];

  const ratios = resources.map(r => Math.min(1.4, r.supplyUnits / Math.max(1, r.demandUnits)));
  const avgDeviation = ratios.reduce((sum, val) => sum + Math.abs(1.04 - val), 0) / Math.max(1, ratios.length);
  const resourceDistributionScore = Number(Math.max(60, Math.min(98.5, 96 - avgDeviation * 65)).toFixed(1));

  const d = new Date();
  const tickLabel = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
    d.getSeconds()
  ).padStart(2, '0')}`;
  const newPoint: RaWorldEconomicTradePoint = {
    tickLabel,
    timestamp: now,
    tradeVolume: tradeVolume24h,
    stabilityIndex: currencyStabilityIndex,
    activeTransactions: transactionsPerHour,
  };
  const history = [...(prev.history || []), newPoint].slice(-16);

  return {
    source: prev.source === 'ra_live_engine' && inputs.reachable ? 'ra_live_engine' : 'ra_synced_simulation',
    raEngineReachable: inputs.reachable,
    raWorldTitle: inputs.worldTitle || prev.raWorldTitle || 'Omniverse Crossroads',
    lastSyncedAt: now,
    worldHourTick: nextTick,
    currencyName: prev.currencyName || 'Saric Aureum Marks',
    tradeVolume24h,
    tradeVolumeDeltaPct,
    transactionsPerHour,
    currencyStabilityIndex,
    inflationRatePct,
    purchasingPowerIndex,
    treasuryReserveRatioPct,
    resourceDistributionScore,
    gdpOutputPerTick,
    activeNpcPopulation,
    activeMachinesCount,
    physicsCalibrations: {
      gravityMs2: 9.81,
      dragCoefficient,
      tireFrictionMu,
      tickHz: 60,
      civicSafetyIndex,
    },
    gtaLivingWorldSystems: [
      {
        system: 'Embodied NPCs (Full Heads, Faces & 24h Routines)',
        active: true,
        simulationLoadPct: Math.min(82, 24 + Math.round(activeNpcPopulation / 12)),
        metricSummary: `${activeNpcPopulation} full-headed citizens with expressive faces, eyes & 24h social routines`,
      },
      {
        system: 'Dynamic Traffic, Vehicles & Skyharbor Transit',
        active: true,
        simulationLoadPct: Math.min(75, 18 + Math.round(activeMachinesCount / 3)),
        metricSummary: `${activeMachinesCount} cars, speedboats, bikes & skiffs simulated at 60 Hz across districts`,
      },
      {
        system: 'Civic Safety, EMS & Rescue Dispatch',
        active: true,
        simulationLoadPct: 19,
        metricSummary: `Civic safety ${civicSafetyIndex.toFixed(1)}/100 · EMS, fire & peacekeeper assistance active`,
      },
      {
        system: 'District Storefronts, Nightlife & Property Living',
        active: true,
        simulationLoadPct: 28,
        metricSummary: `${transactionsPerHour} tx/hr across shops, cafes, apartments & ${treasuryReserveRatioPct}% reserve`,
      },
      {
        system: 'In-World Phone, Social Feed & Coastal Weather',
        active: true,
        simulationLoadPct: 22,
        metricSummary: `g=9.81 m/s² · Cd=${dragCoefficient.toFixed(3)} · μ=${tireFrictionMu.toFixed(2)} · 60 Hz coastal physics`,
      },
      {
        system: 'Sarica Book of Life Canon Director',
        active: true,
        simulationLoadPct: 30,
        metricSummary: `${inputs.totalPacketsLearned} study packets guiding Five Points & Mercy Row living life`,
      },
    ],
    resources,
    history,
  };
}

function emitState(reason: string, persistedToIndexedDb: boolean) {
  if (!currentState) return;
  const payload: WorkerOutboundMessage = {
    type: 'SIM_STATE',
    state: currentState,
    reason,
    persistedToIndexedDb,
  };
  self.postMessage(payload);
  try {
    broadcast?.postMessage(payload);
  } catch {
    // ignore broadcast failures
  }
}

async function runSimulationStep(reason: string, incrementMinimized = false) {
  if (!currentState) return;
  const nextMetrics = computeNextMetrics(currentState.metrics, currentState.inputSnapshot);
  const now = new Date().toISOString();
  currentState = {
    ...currentState,
    metrics: nextMetrics,
    workerTicks: currentState.workerTicks + 1,
    minimizedFlushCount: currentState.minimizedFlushCount + (incrementMinimized ? 1 : 0),
    lastTickAt: now,
    persistedAt: now,
  };
  const persisted = await savePersistedToIdb(currentState);
  emitState(reason, persisted);
}

function ensureTimer() {
  if (tickTimer !== null) {
    clearInterval(tickTimer);
  }
  tickTimer = setInterval(() => {
    void runSimulationStep('worker_interval');
  }, activeTickMs);
}

self.onmessage = async (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'INIT_OR_SEED') {
    if (typeof msg.tickIntervalMs === 'number' && msg.tickIntervalMs >= 2000) {
      activeTickMs = Math.min(60_000, msg.tickIntervalMs);
    }

    const stored = await loadPersistedFromIdb();
    const seedInputs = msg.inputSnapshot || stored?.inputSnapshot || DEFAULT_INPUTS;
    const seedMetrics = msg.metrics;

    // Prefer whichever has the higher worldHourTick so minimized/background calculations are never overwritten by stale initial state
    const chooseStored =
      stored &&
      (!seedMetrics || (stored.metrics.worldHourTick || 0) >= (seedMetrics.worldHourTick || 0));

    const baseMetrics = chooseStored
      ? stored!.metrics
      : seedMetrics || buildDefaultMetrics(seedInputs);

    const now = new Date().toISOString();
    currentState = {
      metrics: baseMetrics,
      inputSnapshot: seedInputs,
      workerTicks: stored?.workerTicks ?? 0,
      minimizedFlushCount: stored?.minimizedFlushCount ?? 0,
      lastTickAt: stored?.lastTickAt ?? now,
      persistedAt: now,
    };

    const persisted = await savePersistedToIdb(currentState);
    emitState('initialized', persisted);
    ensureTimer();
    return;
  }

  if (msg.type === 'UPDATE_INPUTS') {
    if (!currentState) {
      const inputs = msg.inputSnapshot || DEFAULT_INPUTS;
      const now = new Date().toISOString();
      currentState = {
        metrics: msg.metrics || buildDefaultMetrics(inputs),
        inputSnapshot: inputs,
        workerTicks: 0,
        minimizedFlushCount: 0,
        lastTickAt: now,
        persistedAt: now,
      };
    } else {
      const nextInputs = msg.inputSnapshot || currentState.inputSnapshot;
      const incomingTick = msg.metrics?.worldHourTick ?? -1;
      const useIncomingMetrics =
        msg.metrics && incomingTick > (currentState.metrics.worldHourTick || 0);
      currentState = {
        ...currentState,
        inputSnapshot: nextInputs,
        metrics: useIncomingMetrics ? msg.metrics! : currentState.metrics,
      };
    }
    const persisted = await savePersistedToIdb(currentState);
    emitState('inputs_updated', persisted);
    return;
  }

  if (msg.type === 'TICK_NOW') {
    await runSimulationStep(msg.reason || 'manual_tick');
    return;
  }

  if (msg.type === 'FLUSH_PERSIST') {
    const isMin = msg.reason === 'minimized' || msg.reason === 'pagehide';
    await runSimulationStep(msg.reason || 'flush_persist', isMin);
    return;
  }

  if (msg.type === 'GET_STATE') {
    if (!currentState) {
      const stored = await loadPersistedFromIdb();
      if (stored) currentState = stored;
    }
    if (currentState) {
      emitState('state_snapshot', true);
    }
  }
};

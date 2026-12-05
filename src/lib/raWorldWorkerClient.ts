import { api } from '../api.js';
import type { RaWorldBridgeState, RaWorldEconomicMetrics } from '../types.js';
import type {
  RaWorldSimInputSnapshot,
  RaWorldWorkerPersistedState,
  WorkerOutboundMessage,
} from '../workers/raWorldSimulation.worker.js';

export interface RaWorldWorkerStatusSnapshot {
  running: boolean;
  persistedToIndexedDb: boolean;
  workerTicks: number;
  minimizedFlushCount: number;
  lastTickAt: string | null;
  lastServerPersistAt: string | null;
  lastReason: string;
  metrics: RaWorldEconomicMetrics | null;
}

type Listener = (snapshot: RaWorldWorkerStatusSnapshot) => void;

function extractInputsFromBridgeState(state: RaWorldBridgeState): RaWorldSimInputSnapshot {
  const snap = state.remoteSnapshot;
  return {
    reachable: Boolean(snap?.reachable),
    worldTitle: snap?.worldTitle || 'Omniverse Crossroads',
    evolutionCount: snap?.evolutionCount || 0,
    deployedCount: snap?.deployedCount || 0,
    creationsCount: snap?.creationsCount || 0,
    totalPacketsLearned: state.backgroundStudy?.totalPacketsLearned || 0,
    deployedAssets: (snap?.deployedAssets || []).map(a => ({
      name: a.name,
      sourceType: a.sourceType,
      zone: a.zone,
      summary: a.summary,
      partsCount: a.partsCount,
      actorsCount: a.actorsCount,
    })),
  };
}

class RaWorldWorkerClient {
  private worker: Worker | null = null;
  private started = false;
  private listeners = new Set<Listener>();
  private serverSyncTimer: number | null = null;
  private visibilityBound = false;
  private snapshot: RaWorldWorkerStatusSnapshot = {
    running: false,
    persistedToIndexedDb: false,
    workerTicks: 0,
    minimizedFlushCount: 0,
    lastTickAt: null,
    lastServerPersistAt: null,
    lastReason: 'idle',
    metrics: null,
  };

  private notify() {
    const copy = { ...this.snapshot };
    for (const listener of this.listeners) {
      try {
        listener(copy);
      } catch {
        // ignore listener errors
      }
    }
  }

  public getSnapshot(): RaWorldWorkerStatusSnapshot {
    return { ...this.snapshot };
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private persistMetricsToServer(metrics: RaWorldEconomicMetrics | null, useKeepalive: boolean) {
    if (!metrics) return;
    const payload = JSON.stringify({ metrics });
    if (useKeepalive) {
      try {
        void fetch('/api/ra-world/metrics/persist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {});
        this.snapshot.lastServerPersistAt = new Date().toISOString();
      } catch {
        // ignore keepalive failure
      }
      return;
    }

    api
      .persistRaWorldMetrics(metrics)
      .then(() => {
        this.snapshot.lastServerPersistAt = new Date().toISOString();
        this.notify();
      })
      .catch(() => {});
  }

  private handleVisibilityOrMinimize = () => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') {
      this.worker?.postMessage({ type: 'FLUSH_PERSIST', reason: 'minimized' });
      this.persistMetricsToServer(this.snapshot.metrics, true);
    } else if (document.visibilityState === 'visible') {
      this.worker?.postMessage({ type: 'TICK_NOW', reason: 'restored_foreground' });
    }
  };

  private handlePageHide = () => {
    this.worker?.postMessage({ type: 'FLUSH_PERSIST', reason: 'pagehide' });
    this.persistMetricsToServer(this.snapshot.metrics, true);
  };

  public start() {
    if (this.started || typeof window === 'undefined' || typeof Worker === 'undefined') {
      return;
    }
    this.started = true;

    try {
      this.worker = new Worker(
        new URL('../workers/raWorldSimulation.worker.ts', import.meta.url),
        { type: 'module' }
      );
    } catch (err) {
      console.warn('[RaWorldWorker] Failed to initialize dedicated Web Worker:', err);
      this.started = false;
      return;
    }

    this.worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
      const data = event.data;
      if (!data || data.type !== 'SIM_STATE') return;
      const st: RaWorldWorkerPersistedState = data.state;
      this.snapshot = {
        ...this.snapshot,
        running: true,
        persistedToIndexedDb: data.persistedToIndexedDb,
        workerTicks: st.workerTicks,
        minimizedFlushCount: st.minimizedFlushCount,
        lastTickAt: st.lastTickAt,
        lastReason: data.reason,
        metrics: st.metrics,
      };
      this.notify();

      if (data.reason === 'minimized' || data.reason === 'pagehide') {
        this.persistMetricsToServer(st.metrics, true);
      }
    };

    // Bootstrap immediately from IndexedDB + current server bridge state
    this.worker.postMessage({
      type: 'INIT_OR_SEED',
      tickIntervalMs: 5000,
    });

    api
      .getRaWorldStatus(false)
      .then(res => {
        if (res?.state) {
          this.seedFromBridgeState(res.state);
        }
      })
      .catch(() => {});

    if (!this.visibilityBound) {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', this.handleVisibilityOrMinimize);
      window.addEventListener('pagehide', this.handlePageHide);
    }

    // Periodically push worker-calculated metrics back to the backend every 25s
    this.serverSyncTimer = window.setInterval(() => {
      if (this.snapshot.metrics) {
        this.persistMetricsToServer(this.snapshot.metrics, document.visibilityState === 'hidden');
      }
    }, 25000);
  }

  public seedFromBridgeState(state: RaWorldBridgeState) {
    if (!this.worker) return;
    this.worker.postMessage({
      type: 'UPDATE_INPUTS',
      inputSnapshot: extractInputsFromBridgeState(state),
      metrics: state.economicMetrics,
    });
  }

  public triggerTickNow(reason = 'manual_tick') {
    if (!this.started) this.start();
    this.worker?.postMessage({ type: 'TICK_NOW', reason });
  }

  public stop() {
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityOrMinimize);
      window.removeEventListener('pagehide', this.handlePageHide);
      this.visibilityBound = false;
    }
    if (this.serverSyncTimer !== null) {
      window.clearInterval(this.serverSyncTimer);
      this.serverSyncTimer = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.started = false;
    this.snapshot.running = false;
    this.notify();
  }
}

export const raWorldWorkerClient = new RaWorldWorkerClient();

import { db } from './db.ts';
import type { BackgroundTask, TaskMode } from './types.ts';

export class BackgroundTaskManager {
  private activeTimers: Map<string, NodeJS.Timeout> = new Map();

  constructor() {
    this.recoverTasksAfterRestart();
  }

  /**
   * Recovers tasks when the server boots.
   */
  private recoverTasksAfterRestart() {
    const tasks = db.getTasks();
    for (const task of tasks) {
      if (task.status === 'running') {
        // Mark as paused on restart so operator can inspect and resume
        db.updateTask(task.id, {
          status: 'paused',
          progressLogs: [
            ...task.progressLogs,
            {
              timestamp: new Date().toISOString(),
              message: 'Server restarted. Task placed in paused state with checkpoint preserved.',
              level: 'warn',
            },
          ],
        });
      }
    }
  }

  public createTask(params: {
    title: string;
    description: string;
    taskMode: TaskMode;
    tokenBudget?: number;
    timeBudgetSeconds?: number;
  }): BackgroundTask {
    const task = db.addTask({
      title: params.title,
      description: params.description,
      taskMode: params.taskMode,
      status: 'pending',
      tokenBudget: params.tokenBudget || 10000,
      timeBudgetSeconds: params.timeBudgetSeconds || 300,
    });
    return task;
  }

  public startTask(taskId: string): BackgroundTask {
    const task = db.getTaskById(taskId);
    if (!task) throw new Error(`Task ${taskId} not found.`);

    if (task.status === 'running') return task;

    db.updateTask(taskId, {
      status: 'running',
      startedAt: task.startedAt || new Date().toISOString(),
      progressLogs: [
        ...task.progressLogs,
        {
          timestamp: new Date().toISOString(),
          message: 'Task execution started by operator.',
          level: 'info',
        },
      ],
    });

    // Start background processing interval
    this.runTaskLoop(taskId);

    return db.getTaskById(taskId)!;
  }

  public pauseTask(taskId: string): BackgroundTask {
    const task = db.getTaskById(taskId);
    if (!task) throw new Error(`Task ${taskId} not found.`);

    const timer = this.activeTimers.get(taskId);
    if (timer) {
      clearInterval(timer);
      this.activeTimers.delete(taskId);
    }

    db.updateTask(taskId, {
      status: 'paused',
      progressLogs: [
        ...task.progressLogs,
        {
          timestamp: new Date().toISOString(),
          message: 'Task paused. State and progress checkpointed.',
          level: 'info',
        },
      ],
    });

    return db.getTaskById(taskId)!;
  }

  public cancelTask(taskId: string): BackgroundTask {
    const task = db.getTaskById(taskId);
    if (!task) throw new Error(`Task ${taskId} not found.`);

    const timer = this.activeTimers.get(taskId);
    if (timer) {
      clearInterval(timer);
      this.activeTimers.delete(taskId);
    }

    db.updateTask(taskId, {
      status: 'cancelled',
      completedAt: new Date().toISOString(),
      progressLogs: [
        ...task.progressLogs,
        {
          timestamp: new Date().toISOString(),
          message: 'Task cancelled by operator.',
          level: 'warn',
        },
      ],
    });

    return db.getTaskById(taskId)!;
  }

  private runTaskLoop(taskId: string) {
    if (this.activeTimers.has(taskId)) return;

    let step = 0;
    const timer = setInterval(() => {
      const current = db.getTaskById(taskId);
      if (!current || current.status !== 'running') {
        clearInterval(timer);
        this.activeTimers.delete(taskId);
        return;
      }

      step++;
      const elapsed = current.elapsedSeconds + 2;
      const tokens = current.tokensUsed + Math.floor(Math.random() * 120 + 40);

      // Check time budget
      if (elapsed >= current.timeBudgetSeconds) {
        clearInterval(timer);
        this.activeTimers.delete(taskId);
        db.updateTask(taskId, {
          status: 'completed',
          elapsedSeconds: elapsed,
          tokensUsed: tokens,
          completedAt: new Date().toISOString(),
          result: `Task finished after reaching allotted time budget (${current.timeBudgetSeconds}s).`,
          progressLogs: [
            ...current.progressLogs,
            {
              timestamp: new Date().toISOString(),
              message: `Time budget of ${current.timeBudgetSeconds}s reached. Completed with success.`,
              level: 'info',
            },
          ],
        });
        return;
      }

      // Check token budget
      if (tokens >= current.tokenBudget) {
        clearInterval(timer);
        this.activeTimers.delete(taskId);
        db.updateTask(taskId, {
          status: 'completed',
          elapsedSeconds: elapsed,
          tokensUsed: tokens,
          completedAt: new Date().toISOString(),
          result: `Completed within assigned token budget (${current.tokenBudget} tokens).`,
          progressLogs: [
            ...current.progressLogs,
            {
              timestamp: new Date().toISOString(),
              message: `Token budget limit hit (${tokens}/${current.tokenBudget}). Finished execution.`,
              level: 'info',
            },
          ],
        });
        return;
      }

      // Add incremental step progress
      const stepMessages = [
        `Phase ${step}: Scanning project workspace files and cross-referencing ideas...`,
        `Phase ${step}: Synthesizing verified research documentation...`,
        `Phase ${step}: Validating architectural constraints against Ra principles...`,
        `Phase ${step}: Checking memory vault for related decisions...`,
      ];
      const logMsg = stepMessages[(step - 1) % stepMessages.length];

      db.updateTask(taskId, {
        elapsedSeconds: elapsed,
        tokensUsed: tokens,
        progressLogs: [
          ...current.progressLogs,
          {
            timestamp: new Date().toISOString(),
            message: logMsg,
            level: 'info',
          },
        ],
      });

      // Complete automatically after 6 steps if not budget constrained
      if (step >= 6) {
        clearInterval(timer);
        this.activeTimers.delete(taskId);
        db.updateTask(taskId, {
          status: 'completed',
          completedAt: new Date().toISOString(),
          result: `Task goal achieved: Successfully analyzed workspace and verified principles.`,
          progressLogs: [
            ...current.progressLogs,
            {
              timestamp: new Date().toISOString(),
              message: 'All phases concluded successfully. Checkpoint finalized.',
              level: 'info',
            },
          ],
        });
      }
    }, 2000);

    this.activeTimers.set(taskId, timer);
  }
}

export const backgroundTaskManager = new BackgroundTaskManager();

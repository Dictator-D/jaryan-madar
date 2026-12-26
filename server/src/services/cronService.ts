import cron from 'node-cron';
import type { WorkflowDTO } from '@jaryan-madar/shared';
import { workflowRepo } from '../db/repositories/workflowRepo.js';

type RunHandler = (workflowId: string, triggerPayload: unknown) => Promise<void>;

export function buildCronExpression(cfg: Record<string, unknown>): string {
  const mode = String(cfg.mode || 'interval');
  if (mode === 'custom' && typeof cfg.cronExpression === 'string' && cfg.cronExpression.trim()) {
    return cfg.cronExpression.trim();
  }
  if (mode === 'daily') {
    const time = String(cfg.dailyTime || '09:00');
    const [hh = '9', mm = '0'] = time.split(':');
    const h = Math.max(0, Math.min(23, Number(hh) || 0));
    const m = Math.max(0, Math.min(59, Number(mm) || 0));
    return `${m} ${h} * * *`;
  }
  const value = Math.max(1, Number(cfg.intervalValue || 15));
  const unit = String(cfg.intervalUnit || 'minutes');
  if (unit === 'hours') {
    const h = Math.max(1, Math.min(23, Math.floor(value)));
    return `0 */${h} * * *`;
  }
  const m = Math.max(1, Math.min(59, Math.floor(value)));
  return `*/${m} * * * *`;
}

export function computeNextRunIso(expression: string): string | null {
  if (!cron.validate(expression)) return null;
  // Lightweight next-tick estimator for display (supports standard 5-field cron)
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const now = new Date();
  const candidate = new Date(now.getTime());
  candidate.setSeconds(0, 0);
  candidate.setMinutes(candidate.getMinutes() + 1);

  const matchField = (val: number, field: string): boolean => {
    if (field === '*') return true;
    return field.split(',').some((seg) => {
      if (seg.startsWith('*/')) {
        const step = Number(seg.slice(2));
        return step > 0 && val % step === 0;
      }
      if (seg.includes('-')) {
        const [a, b] = seg.split('-').map(Number);
        return val >= a && val <= b;
      }
      return Number(seg) === val;
    });
  };

  for (let i = 0; i < 60 * 24 * 32; i++) {
    if (
      matchField(candidate.getMinutes(), parts[0]) &&
      matchField(candidate.getHours(), parts[1]) &&
      matchField(candidate.getDate(), parts[2]) &&
      matchField(candidate.getMonth() + 1, parts[3]) &&
      matchField(candidate.getDay(), parts[4])
    ) {
      return candidate.toISOString();
    }
    candidate.setMinutes(candidate.getMinutes() + 1);
  }
  return null;
}

class CronSchedulerService {
  private tasks = new Map<string, cron.ScheduledTask>();
  private runner: RunHandler | null = null;

  init(runner: RunHandler): void {
    this.runner = runner;
    this.syncAll();
  }

  syncAll(): void {
    const activeWorkflows = workflowRepo.listActive();
    const activeIds = new Set(activeWorkflows.map((w) => w.id));

    for (const [wfId, task] of this.tasks.entries()) {
      if (!activeIds.has(wfId)) {
        task.stop();
        this.tasks.delete(wfId);
      }
    }

    for (const wf of activeWorkflows) {
      this.syncWorkflow(wf);
    }
  }

  syncWorkflow(workflow: WorkflowDTO): void {
    const prev = this.tasks.get(workflow.id);
    if (prev) {
      prev.stop();
      this.tasks.delete(workflow.id);
    }
    if (!workflow.active) return;

    const triggerNode = workflow.nodes.find((n) => n.data?.nodeType === 'schedule_trigger');
    if (!triggerNode) return;
    if (triggerNode.data.config?.enabled === false) return;

    const expr = buildCronExpression(triggerNode.data.config || {});
    if (!cron.validate(expr)) return;

    const timezone = String(triggerNode.data.config?.timezone || 'Asia/Tehran');
    const task = cron.schedule(
      expr,
      () => {
        if (!this.runner) return;
        void this.runner(workflow.id, {
          triggeredAt: new Date().toISOString(),
          cronExpression: expr,
          timezone,
          source: 'schedule',
        });
      },
      { timezone }
    );
    this.tasks.set(workflow.id, task);
  }

  removeWorkflow(workflowId: string): void {
    const task = this.tasks.get(workflowId);
    if (task) {
      task.stop();
      this.tasks.delete(workflowId);
    }
  }

  stopAll(): void {
    for (const task of this.tasks.values()) {
      task.stop();
    }
    this.tasks.clear();
  }

  getScheduledCount(): number {
    return this.tasks.size;
  }
}

export const cronService = new CronSchedulerService();

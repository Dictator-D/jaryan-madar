import crypto from 'node:crypto';
import type {
  ExecutionDTO,
  ExecutionStatus,
  ExecutionStepDTO,
  NodeStatus,
} from '@jaryan-madar/shared';
import { getDb } from '../connection.js';

interface ExecutionRow {
  id: string;
  workflow_id: string;
  workflow_name: string;
  trigger_type: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  duration_ms: number;
  error_summary: string | null;
}

interface StepRow {
  id: string;
  execution_id: string;
  node_id: string;
  node_name: string;
  node_type: string;
  status: string;
  attempt: number;
  started_at: string;
  finished_at: string | null;
  duration_ms: number;
  input_json: string | null;
  output_json: string | null;
  output_count: number;
  error_message: string | null;
  http_status: number | null;
  port_used: string | null;
}

function mapExec(row: ExecutionRow): ExecutionDTO {
  return {
    id: row.id,
    workflowId: row.workflow_id,
    workflowName: row.workflow_name,
    triggerType: row.trigger_type as ExecutionDTO['triggerType'],
    status: row.status as ExecutionStatus,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationMs: row.duration_ms,
    errorSummary: row.error_summary,
  };
}

function mapStep(row: StepRow): ExecutionStepDTO {
  return {
    id: row.id,
    executionId: row.execution_id,
    nodeId: row.node_id,
    nodeName: row.node_name,
    nodeType: row.node_type,
    status: row.status as NodeStatus,
    attempt: row.attempt,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    durationMs: row.duration_ms,
    inputJson: row.input_json ? JSON.parse(row.input_json) : null,
    outputJson: row.output_json ? JSON.parse(row.output_json) : null,
    outputCount: row.output_count,
    errorMessage: row.error_message,
    httpStatus: row.http_status,
    portUsed: row.port_used,
  };
}

export const executionRepo = {
  create(input: {
    id?: string;
    workflowId: string;
    workflowName: string;
    triggerType: ExecutionDTO['triggerType'];
  }): ExecutionDTO {
    const db = getDb();
    const id = input.id || crypto.randomUUID();
    const startedAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO executions (id, workflow_id, workflow_name, trigger_type, status, started_at)
       VALUES (?, ?, ?, ?, 'running', ?)`
    ).run(id, input.workflowId, input.workflowName, input.triggerType, startedAt);
    return this.getById(id)!;
  },

  finish(
    id: string,
    patch: { status: ExecutionStatus; durationMs: number; errorSummary?: string | null }
  ): ExecutionDTO | null {
    const db = getDb();
    const finishedAt = new Date().toISOString();
    db.prepare(
      `UPDATE executions
       SET status = ?, finished_at = ?, duration_ms = ?, error_summary = ?
       WHERE id = ?`
    ).run(patch.status, finishedAt, Math.round(patch.durationMs), patch.errorSummary ?? null, id);
    return this.getById(id);
  },

  recordStepStart(input: {
    executionId: string;
    nodeId: string;
    nodeName: string;
    nodeType: string;
    attempt: number;
    inputJson: unknown;
  }): string {
    const db = getDb();
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO execution_steps (id, execution_id, node_id, node_name, node_type, status, attempt, started_at, input_json)
       VALUES (?, ?, ?, ?, ?, 'running', ?, ?, ?)`
    ).run(
      id,
      input.executionId,
      input.nodeId,
      input.nodeName,
      input.nodeType,
      input.attempt,
      new Date().toISOString(),
      JSON.stringify(input.inputJson ?? null)
    );
    return id;
  },

  recordStepFinish(
    stepId: string,
    patch: {
      status: 'success' | 'error' | 'skipped';
      attempt?: number;
      durationMs: number;
      outputJson: Record<string, unknown[]> | null;
      outputCount: number;
      errorMessage?: string | null;
      httpStatus?: number | null;
      portUsed?: string | null;
    }
  ): void {
    const db = getDb();
    db.prepare(
      `UPDATE execution_steps
       SET status = ?, attempt = COALESCE(?, attempt), finished_at = ?, duration_ms = ?, output_json = ?, output_count = ?, error_message = ?, http_status = ?, port_used = ?
       WHERE id = ?`
    ).run(
      patch.status,
      patch.attempt ?? null,
      new Date().toISOString(),
      Math.round(patch.durationMs),
      patch.outputJson ? JSON.stringify(patch.outputJson) : null,
      patch.outputCount,
      patch.errorMessage ?? null,
      patch.httpStatus ?? null,
      patch.portUsed ?? null,
      stepId
    );
  },

  list(limit = 100): ExecutionDTO[] {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM executions ORDER BY started_at DESC LIMIT ?')
      .all(limit) as ExecutionRow[];
    return rows.map(mapExec);
  },

  getById(id: string): ExecutionDTO | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM executions WHERE id = ?').get(id) as
      | ExecutionRow
      | undefined;
    if (!row) return null;
    const steps = db
      .prepare('SELECT * FROM execution_steps WHERE execution_id = ? ORDER BY started_at ASC')
      .all(id) as StepRow[];
    return {
      ...mapExec(row),
      steps: steps.map(mapStep),
    };
  },

  delete(id: string): boolean {
    const db = getDb();
    const info = db.prepare('DELETE FROM executions WHERE id = ?').run(id);
    return info.changes > 0;
  },

  getStats(): {
    totalExecutions: number;
    successRate: number;
    avgDurationMs: number;
  } {
    const db = getDb();
    const agg = db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS succeeded,
          AVG(CASE WHEN duration_ms > 0 THEN duration_ms ELSE NULL END) AS avg_ms
         FROM executions`
      )
      .get() as { total: number; succeeded: number | null; avg_ms: number | null };
    const total = agg.total || 0;
    const succeeded = agg.succeeded || 0;
    return {
      totalExecutions: total,
      successRate: total > 0 ? Math.round((succeeded / total) * 100) : 0,
      avgDurationMs: Math.round(agg.avg_ms || 0),
    };
  },
};

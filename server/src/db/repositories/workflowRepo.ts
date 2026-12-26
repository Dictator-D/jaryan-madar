import crypto from 'node:crypto';
import type { WorkflowDTO, WorkflowNodeDTO, WorkflowEdgeDTO, ExecutionStatus } from '@jaryan-madar/shared';
import { getDb } from '../connection.js';
import { supabaseSync } from '../adapter.js';

interface WorkflowRow {
  id: string;
  name: string;
  description: string;
  active: number;
  nodes_json: string;
  edges_json: string;
  webhook_id: string | null;
  created_at: string;
  updated_at: string;
  last_run_status?: string | null;
  last_run_at?: string | null;
}

function mapRow(row: WorkflowRow): WorkflowDTO {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    active: Boolean(row.active),
    nodes: JSON.parse(row.nodes_json || '[]') as WorkflowNodeDTO[],
    edges: JSON.parse(row.edges_json || '[]') as WorkflowEdgeDTO[],
    webhookId: row.webhook_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastRunStatus: (row.last_run_status as ExecutionStatus | null) ?? null,
    lastRunAt: row.last_run_at ?? null,
  };
}

export const workflowRepo = {
  list(): WorkflowDTO[] {
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT w.*,
          (SELECT e.status FROM executions e WHERE e.workflow_id = w.id ORDER BY e.started_at DESC LIMIT 1) AS last_run_status,
          (SELECT e.started_at FROM executions e WHERE e.workflow_id = w.id ORDER BY e.started_at DESC LIMIT 1) AS last_run_at
         FROM workflows w
         ORDER BY w.updated_at DESC`
      )
      .all() as WorkflowRow[];
    return rows.map(mapRow);
  },

  getById(id: string): WorkflowDTO | null {
    const db = getDb();
    const row = db
      .prepare(
        `SELECT w.*,
          (SELECT e.status FROM executions e WHERE e.workflow_id = w.id ORDER BY e.started_at DESC LIMIT 1) AS last_run_status,
          (SELECT e.started_at FROM executions e WHERE e.workflow_id = w.id ORDER BY e.started_at DESC LIMIT 1) AS last_run_at
         FROM workflows w
         WHERE w.id = ?`
      )
      .get(id) as WorkflowRow | undefined;
    return row ? mapRow(row) : null;
  },

  getByWebhookId(webhookId: string): WorkflowDTO | null {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM workflows WHERE webhook_id = ?')
      .get(webhookId) as WorkflowRow | undefined;
    return row ? mapRow(row) : null;
  },

  create(input: {
    id?: string;
    name: string;
    description?: string;
    active?: boolean;
    nodes?: WorkflowNodeDTO[];
    edges?: WorkflowEdgeDTO[];
    webhookId?: string | null;
  }): WorkflowDTO {
    const db = getDb();
    const id = input.id || crypto.randomUUID();
    const now = new Date().toISOString();
    const webhookId = input.webhookId || `wh_${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      `INSERT INTO workflows (id, name, description, active, nodes_json, edges_json, webhook_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.name,
      input.description || '',
      input.active ? 1 : 0,
      JSON.stringify(input.nodes || []),
      JSON.stringify(input.edges || []),
      webhookId,
      now,
      now
    );
    const created = this.getById(id)!;
    supabaseSync.upsert(
      'workflows',
      {
        id: created.id,
        name: created.name,
        description: created.description,
        active: created.active,
        nodes_json: created.nodes,
        edges_json: created.edges,
        webhook_id: created.webhookId ?? null,
        created_at: created.createdAt,
        updated_at: created.updatedAt,
      },
      'id'
    );
    return created;
  },

  update(
    id: string,
    patch: Partial<{
      name: string;
      description: string;
      active: boolean;
      nodes: WorkflowNodeDTO[];
      edges: WorkflowEdgeDTO[];
    }>
  ): WorkflowDTO | null {
    const existing = this.getById(id);
    if (!existing) return null;
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE workflows
       SET name = ?, description = ?, active = ?, nodes_json = ?, edges_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      patch.name ?? existing.name,
      patch.description ?? existing.description,
      patch.active !== undefined ? (patch.active ? 1 : 0) : existing.active ? 1 : 0,
      JSON.stringify(patch.nodes ?? existing.nodes),
      JSON.stringify(patch.edges ?? existing.edges),
      now,
      id
    );
    const updated = this.getById(id)!;
    supabaseSync.upsert(
      'workflows',
      {
        id: updated.id,
        name: updated.name,
        description: updated.description,
        active: updated.active,
        nodes_json: updated.nodes,
        edges_json: updated.edges,
        webhook_id: updated.webhookId ?? null,
        created_at: updated.createdAt,
        updated_at: updated.updatedAt,
      },
      'id'
    );
    return updated;
  },

  delete(id: string): boolean {
    const db = getDb();
    const info = db.prepare('DELETE FROM workflows WHERE id = ?').run(id);
    if (info.changes > 0) supabaseSync.deleteBy('workflows', 'id', id);
    return info.changes > 0;
  },

  listActive(): WorkflowDTO[] {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM workflows WHERE active = 1').all() as WorkflowRow[];
    return rows.map(mapRow);
  },
};

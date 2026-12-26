import type { WebhookCaptureDTO } from '@jaryan-madar/shared';
import { getDb } from '../db/connection.js';
import { scrubValue } from './scrubService.js';

interface CaptureRow {
  webhook_id: string;
  method: string;
  headers_json: string;
  query_json: string;
  body_json: string | null;
  received_at: string;
}

export const webhookService = {
  recordCapture(input: {
    webhookId: string;
    method: string;
    headers: Record<string, string>;
    query: Record<string, string>;
    body: unknown;
  }): WebhookCaptureDTO {
    const db = getDb();
    const receivedAt = new Date().toISOString();
    const scrubbedHeaders = scrubValue(input.headers) as Record<string, string>;
    db.prepare(
      `INSERT INTO webhook_captures (webhook_id, method, headers_json, query_json, body_json, received_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(webhook_id) DO UPDATE SET
         method = excluded.method,
         headers_json = excluded.headers_json,
         query_json = excluded.query_json,
         body_json = excluded.body_json,
         received_at = excluded.received_at`
    ).run(
      input.webhookId,
      input.method,
      JSON.stringify(scrubbedHeaders),
      JSON.stringify(input.query || {}),
      JSON.stringify(input.body ?? null),
      receivedAt
    );

    return {
      webhookId: input.webhookId,
      method: input.method,
      headers: scrubbedHeaders,
      query: input.query || {},
      body: input.body ?? null,
      receivedAt,
    };
  },

  getLatestCapture(webhookId: string): WebhookCaptureDTO | null {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM webhook_captures WHERE webhook_id = ?')
      .get(webhookId) as CaptureRow | undefined;
    if (!row) return null;
    return {
      webhookId: row.webhook_id,
      method: row.method,
      headers: JSON.parse(row.headers_json || '{}'),
      query: JSON.parse(row.query_json || '{}'),
      body: row.body_json ? JSON.parse(row.body_json) : null,
      receivedAt: row.received_at,
    };
  },
};

import type { KvEntryDTO } from '@jaryan-madar/shared';
import { getDb } from '../connection.js';
import { supabaseSync } from '../adapter.js';

interface KvRow {
  key: string;
  value_json: string;
  updated_at: string;
}

export const kvRepo = {
  get(key: string): KvEntryDTO | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM kv_store WHERE key = ?').get(key) as KvRow | undefined;
    if (!row) return null;
    return {
      key: row.key,
      value: JSON.parse(row.value_json),
      updatedAt: row.updated_at,
    };
  },

  set(key: string, value: unknown): KvEntryDTO {
    const db = getDb();
    const now = new Date().toISOString();
    const encoded = JSON.stringify(value ?? null);
    db.prepare(
      `INSERT INTO kv_store (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    ).run(key, encoded, now);
    supabaseSync.upsert('kv_store', { key, value_json: value ?? null, updated_at: now }, 'key');
    return { key, value: value ?? null, updatedAt: now };
  },

  increment(key: string, delta = 1): KvEntryDTO {
    const current = this.get(key);
    const base = typeof current?.value === 'number' ? current.value : Number(current?.value || 0);
    const next = Number.isFinite(base) ? base + delta : delta;
    return this.set(key, next);
  },

  delete(key: string): boolean {
    const db = getDb();
    const info = db.prepare('DELETE FROM kv_store WHERE key = ?').run(key);
    if (info.changes > 0) supabaseSync.deleteBy('kv_store', 'key', key);
    return info.changes > 0;
  },

  list(prefix = ''): KvEntryDTO[] {
    const db = getDb();
    const rows = prefix
      ? (db
          .prepare('SELECT * FROM kv_store WHERE key LIKE ? ORDER BY updated_at DESC')
          .all(`${prefix}%`) as KvRow[])
      : (db.prepare('SELECT * FROM kv_store ORDER BY updated_at DESC').all() as KvRow[]);
    return rows.map((r) => ({
      key: r.key,
      value: JSON.parse(r.value_json),
      updatedAt: r.updated_at,
    }));
  },

  count(): number {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM kv_store').get() as { cnt: number };
    return row.cnt || 0;
  },
};

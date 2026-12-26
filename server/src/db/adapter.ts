import { getDb } from './connection.js';
import { isSupabaseEnabled, supabaseRequest } from './supabaseClient.js';

export type StorageBackend = 'supabase' | 'sqlite';

export function getStorageBackend(): StorageBackend {
  return isSupabaseEnabled() ? 'supabase' : 'sqlite';
}

export interface StorageHealth {
  backend: StorageBackend;
  ok: boolean;
  message?: string;
}

export async function checkStorageHealth(): Promise<StorageHealth> {
  if (!isSupabaseEnabled()) {
    try {
      const db = getDb();
      db.prepare('SELECT 1 AS ok').get();
      return { backend: 'sqlite', ok: true };
    } catch (err) {
      return {
        backend: 'sqlite',
        ok: false,
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }

  try {
    await supabaseRequest({
      table: 'workflows',
      query: { select: 'id', limit: '1' },
    });
    return { backend: 'supabase', ok: true };
  } catch (err) {
    return {
      backend: 'supabase',
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Best-effort async mirror helpers used by repositories so writes remain fast,
 * synchronous-safe on local SQLite, and replicated to Supabase PostgreSQL when enabled.
 */
export const supabaseSync = {
  upsert(table: string, row: Record<string, unknown>, onConflict?: string): void {
    if (!isSupabaseEnabled()) return;
    const query: Record<string, string> = {};
    if (onConflict) query.on_conflict = onConflict;
    void supabaseRequest({
      method: 'POST',
      table,
      query,
      body: row,
      prefer: 'resolution=merge-duplicates,return=minimal',
    }).catch((err) => {
      console.warn(`[SupabaseSync] upsert ${table} failed:`, err instanceof Error ? err.message : String(err));
    });
  },

  deleteBy(table: string, column: string, value: string): void {
    if (!isSupabaseEnabled()) return;
    void supabaseRequest({
      method: 'DELETE',
      table,
      query: { [column]: `eq.${value}` },
    }).catch((err) => {
      console.warn(`[SupabaseSync] delete ${table} failed:`, err instanceof Error ? err.message : String(err));
    });
  },

  /** Pull workflows, credentials, KV store, and settings from Supabase into local SQLite cache on boot */
  async hydrateLocalCache(): Promise<{ hydrated: boolean; workflows: number; credentials: number; kv: number }> {
    if (!isSupabaseEnabled()) {
      return { hydrated: false, workflows: 0, credentials: 0, kv: 0 };
    }
    const db = getDb();
    let workflowsCount = 0;
    let credentialsCount = 0;
    let kvCount = 0;

    try {
      const wfs = await supabaseRequest<Array<Record<string, unknown>>>({
        table: 'workflows',
        query: { select: '*' },
      });
      if (Array.isArray(wfs)) {
        const stmt = db.prepare(
          `INSERT OR REPLACE INTO workflows (id, name, description, active, nodes_json, edges_json, webhook_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of wfs) {
          stmt.run(
            String(r.id),
            String(r.name),
            String(r.description || ''),
            r.active ? 1 : 0,
            typeof r.nodes_json === 'string' ? r.nodes_json : JSON.stringify(r.nodes_json || []),
            typeof r.edges_json === 'string' ? r.edges_json : JSON.stringify(r.edges_json || []),
            r.webhook_id ? String(r.webhook_id) : null,
            String(r.created_at || new Date().toISOString()),
            String(r.updated_at || new Date().toISOString())
          );
        }
        workflowsCount = wfs.length;
      }

      const creds = await supabaseRequest<Array<Record<string, unknown>>>({
        table: 'credentials',
        query: { select: '*' },
      });
      if (Array.isArray(creds)) {
        const stmt = db.prepare(
          `INSERT OR REPLACE INTO credentials (id, name, type, metadata_json, encrypted_secret, iv, auth_tag, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const r of creds) {
          stmt.run(
            String(r.id),
            String(r.name),
            String(r.type),
            typeof r.metadata_json === 'string' ? r.metadata_json : JSON.stringify(r.metadata_json || {}),
            String(r.encrypted_secret),
            String(r.iv),
            String(r.auth_tag),
            String(r.created_at || new Date().toISOString()),
            String(r.updated_at || new Date().toISOString())
          );
        }
        credentialsCount = creds.length;
      }

      const kvs = await supabaseRequest<Array<Record<string, unknown>>>({
        table: 'kv_store',
        query: { select: '*' },
      });
      if (Array.isArray(kvs)) {
        const stmt = db.prepare(
          `INSERT OR REPLACE INTO kv_store (key, value_json, updated_at) VALUES (?, ?, ?)`
        );
        for (const r of kvs) {
          stmt.run(
            String(r.key),
            typeof r.value_json === 'string' ? r.value_json : JSON.stringify(r.value_json ?? null),
            String(r.updated_at || new Date().toISOString())
          );
        }
        kvCount = kvs.length;
      }

      return { hydrated: true, workflows: workflowsCount, credentials: credentialsCount, kv: kvCount };
    } catch (err) {
      console.warn('[SupabaseSync] Startup hydration warning:', err instanceof Error ? err.message : String(err));
      return { hydrated: false, workflows: 0, credentials: 0, kv: 0 };
    }
  },
};

import crypto from 'node:crypto';
import type { CredentialDTO, CredentialType } from '@jaryan-madar/shared';
import { getDb } from '../connection.js';
import { supabaseSync } from '../adapter.js';
import { decryptSecret, encryptSecret } from '../../services/cryptoService.js';

interface CredentialRow {
  id: string;
  name: string;
  type: string;
  metadata_json: string;
  encrypted_secret: string;
  iv: string;
  auth_tag: string;
  created_at: string;
  updated_at: string;
}

function mapPublic(row: CredentialRow): CredentialDTO {
  return {
    id: row.id,
    name: row.name,
    type: row.type as CredentialType,
    metadata: JSON.parse(row.metadata_json || '{}') as Record<string, string>,
    hasSecret: Boolean(row.encrypted_secret),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const credentialRepo = {
  /** Public list — NEVER exposes secret values or ciphertext to client */
  listPublic(): CredentialDTO[] {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM credentials ORDER BY updated_at DESC')
      .all() as CredentialRow[];
    return rows.map(mapPublic);
  },

  getPublicById(id: string): CredentialDTO | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM credentials WHERE id = ?').get(id) as
      | CredentialRow
      | undefined;
    return row ? mapPublic(row) : null;
  },

  /** Internal server-only secret decryption. Never call from an HTTP response serializer! */
  getDecryptedById(
    id: string
  ): { id: string; name: string; type: CredentialType; metadata: Record<string, string>; secret: Record<string, string> } | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM credentials WHERE id = ?').get(id) as
      | CredentialRow
      | undefined;
    if (!row) return null;
    const raw = decryptSecret({
      ciphertext: row.encrypted_secret,
      iv: row.iv,
      authTag: row.auth_tag,
    });
    let secretObj: Record<string, string> = {};
    try {
      const parsed = JSON.parse(raw);
      secretObj = typeof parsed === 'object' && parsed !== null ? parsed : { value: String(parsed) };
    } catch {
      secretObj = { value: raw };
    }
    return {
      id: row.id,
      name: row.name,
      type: row.type as CredentialType,
      metadata: JSON.parse(row.metadata_json || '{}') as Record<string, string>,
      secret: secretObj,
    };
  },

  /** Collect all raw secret strings for active execution log scrubbing */
  getAllRawSecretStrings(): string[] {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM credentials').all() as CredentialRow[];
    const secrets: string[] = [];
    for (const row of rows) {
      try {
        const decrypted = decryptSecret({
          ciphertext: row.encrypted_secret,
          iv: row.iv,
          authTag: row.auth_tag,
        });
        const parsed = JSON.parse(decrypted) as Record<string, unknown>;
        for (const val of Object.values(parsed)) {
          if (typeof val === 'string' && val.length >= 6) {
            secrets.push(val);
          }
        }
      } catch {
        // Ignore broken key records during scrubbing
      }
    }
    return secrets;
  },

  create(input: {
    name: string;
    type: CredentialType;
    metadata?: Record<string, string>;
    secret: Record<string, string>;
  }): CredentialDTO {
    const db = getDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const enc = encryptSecret(JSON.stringify(input.secret));
    db.prepare(
      `INSERT INTO credentials (id, name, type, metadata_json, encrypted_secret, iv, auth_tag, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.name,
      input.type,
      JSON.stringify(input.metadata || {}),
      enc.ciphertext,
      enc.iv,
      enc.authTag,
      now,
      now
    );
    supabaseSync.upsert(
      'credentials',
      {
        id,
        name: input.name,
        type: input.type,
        metadata_json: input.metadata || {},
        encrypted_secret: enc.ciphertext,
        iv: enc.iv,
        auth_tag: enc.authTag,
        created_at: now,
        updated_at: now,
      },
      'id'
    );
    return this.getPublicById(id)!;
  },

  update(
    id: string,
    patch: {
      name?: string;
      type?: CredentialType;
      metadata?: Record<string, string>;
      secret?: Record<string, string>;
    }
  ): CredentialDTO | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM credentials WHERE id = ?').get(id) as
      | CredentialRow
      | undefined;
    if (!row) return null;
    const now = new Date().toISOString();
    let encCipher = row.encrypted_secret;
    let encIv = row.iv;
    let encTag = row.auth_tag;
    if (patch.secret && Object.keys(patch.secret).length > 0) {
      const enc = encryptSecret(JSON.stringify(patch.secret));
      encCipher = enc.ciphertext;
      encIv = enc.iv;
      encTag = enc.authTag;
    }
    const nextMeta = patch.metadata ?? (JSON.parse(row.metadata_json || '{}') as Record<string, string>);
    db.prepare(
      `UPDATE credentials
       SET name = ?, type = ?, metadata_json = ?, encrypted_secret = ?, iv = ?, auth_tag = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      patch.name ?? row.name,
      patch.type ?? row.type,
      JSON.stringify(nextMeta),
      encCipher,
      encIv,
      encTag,
      now,
      id
    );
    supabaseSync.upsert(
      'credentials',
      {
        id,
        name: patch.name ?? row.name,
        type: patch.type ?? row.type,
        metadata_json: nextMeta,
        encrypted_secret: encCipher,
        iv: encIv,
        auth_tag: encTag,
        created_at: row.created_at,
        updated_at: now,
      },
      'id'
    );
    return this.getPublicById(id);
  },

  delete(id: string): boolean {
    const db = getDb();
    const info = db.prepare('DELETE FROM credentials WHERE id = ?').run(id);
    if (info.changes > 0) supabaseSync.deleteBy('credentials', 'id', id);
    return info.changes > 0;
  },

  count(): number {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM credentials').get() as { cnt: number };
    return row.cnt || 0;
  },
};

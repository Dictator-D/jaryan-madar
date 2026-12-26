import { getDb } from '../connection.js';
import { decryptSecret, encryptSecret } from '../../services/cryptoService.js';

interface SettingRow {
  key: string;
  value_text: string;
  is_encrypted: number;
  iv: string | null;
  auth_tag: string | null;
  updated_at: string;
}

export const settingsRepo = {
  get(key: string): string | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM settings WHERE key = ?').get(key) as
      | SettingRow
      | undefined;
    if (!row) return null;
    if (row.is_encrypted && row.iv && row.auth_tag) {
      try {
        return decryptSecret({
          ciphertext: row.value_text,
          iv: row.iv,
          authTag: row.auth_tag,
        });
      } catch {
        return null;
      }
    }
    return row.value_text;
  },

  set(key: string, value: string, encrypt = false): void {
    const db = getDb();
    const now = new Date().toISOString();
    if (encrypt) {
      const enc = encryptSecret(value);
      db.prepare(
        `INSERT INTO settings (key, value_text, is_encrypted, iv, auth_tag, updated_at)
         VALUES (?, ?, 1, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_text = excluded.value_text, is_encrypted = 1, iv = excluded.iv, auth_tag = excluded.auth_tag, updated_at = excluded.updated_at`
      ).run(key, enc.ciphertext, enc.iv, enc.authTag, now);
    } else {
      db.prepare(
        `INSERT INTO settings (key, value_text, is_encrypted, iv, auth_tag, updated_at)
         VALUES (?, ?, 0, NULL, NULL, ?)
         ON CONFLICT(key) DO UPDATE SET value_text = excluded.value_text, is_encrypted = 0, iv = NULL, auth_tag = NULL, updated_at = excluded.updated_at`
      ).run(key, value, now);
    }
  },

  delete(key: string): void {
    const db = getDb();
    db.prepare('DELETE FROM settings WHERE key = ?').run(key);
  },
};

import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const envPath = path.join(rootDir, '.env');

dotenv.config({ path: envPath });

// Ensure a persistent VAULT_MASTER_KEY exists (accepts 64-char hex or derives 32-byte key from platform-generated secrets)
const rawMasterKey = process.env.VAULT_MASTER_KEY?.trim() || '';
let vaultMasterKey = '';
if (/^[0-9a-fA-F]{64}$/.test(rawMasterKey)) {
  vaultMasterKey = rawMasterKey;
} else if (rawMasterKey.length >= 16) {
  vaultMasterKey = crypto.createHash('sha256').update(rawMasterKey).digest('hex');
} else {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'VAULT_MASTER_KEY must be set in environment (64-char hex or secret string >= 16 chars) for AES-256-GCM encryption.'
    );
  }
  vaultMasterKey = crypto.randomBytes(32).toString('hex');
  try {
    const line = `\nVAULT_MASTER_KEY=${vaultMasterKey}\n`;
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      if (!content.includes('VAULT_MASTER_KEY=')) {
        fs.appendFileSync(envPath, line);
      }
    } else {
      fs.writeFileSync(envPath, `PORT=3001\nNODE_ENV=development\nDATABASE_PATH=./data/jaryan-madar.db${line}`, {
        mode: 0o600,
      });
    }
  } catch {
    // Keep runtime key in memory if file write fails in restricted FS
  }
}

const rawDbPath = process.env.DATABASE_PATH?.trim() || './data/jaryan-madar.db';
const resolvedDbPath = path.isAbsolute(rawDbPath)
  ? rawDbPath
  : path.resolve(rootDir, rawDbPath);

const port = Number(process.env.PORT || 3001);

export const config = {
  port,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  vaultMasterKey,
  dbPath: resolvedDbPath,
  publicWebhookBaseUrl: (
    process.env.PUBLIC_WEBHOOK_BASE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    `http://localhost:${port}`
  ).replace(/\/+$/, ''),
  geminiDefaultModel: process.env.GEMINI_DEFAULT_MODEL || 'gemini-3.1-flash-lite',
  rootDir,
  clientDistPath: path.join(rootDir, 'client/dist'),
};

export const VERIFIED_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

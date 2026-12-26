import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const envPath = path.join(rootDir, '.env');

dotenv.config({ path: envPath });

// Ensure a persistent VAULT_MASTER_KEY exists locally if missing in dev
let vaultMasterKey = process.env.VAULT_MASTER_KEY?.trim() || '';
if (!vaultMasterKey || !/^[0-9a-fA-F]{64}$/.test(vaultMasterKey)) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'VAULT_MASTER_KEY must be set in .env as a 64-character hex string (32 bytes) for AES-256-GCM encryption.'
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

export const config = {
  port: Number(process.env.PORT || 3001),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  vaultMasterKey,
  dbPath: resolvedDbPath,
  publicWebhookBaseUrl:
    process.env.PUBLIC_WEBHOOK_BASE_URL || `http://localhost:${Number(process.env.PORT || 3001)}`,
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

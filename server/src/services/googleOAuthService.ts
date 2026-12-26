import crypto from 'node:crypto';
import { credentialRepo } from '../db/repositories/credentialRepo.js';
import { kvRepo } from '../db/repositories/kvRepo.js';
import { config } from '../config.js';

export const GOOGLE_DEFAULT_SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/userinfo.email',
];

export interface GoogleOAuthTokens {
  access_token: string;
  refresh_token?: string;
  expires_at: number;
  scope?: string;
  token_type?: string;
}

export function buildGoogleAuthUrl(params: {
  credentialName: string;
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  scopes?: string[];
}): { url: string; state: string } {
  const clientId = params.clientId || process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret = params.clientSecret || process.env.GOOGLE_CLIENT_SECRET || '';
  if (!clientId || !clientSecret) {
    throw new Error(
      'Google OAuth2 clientId and clientSecret are required (set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in .env or pass them in the Vault form).'
    );
  }
  const redirectUri =
    params.redirectUri ||
    process.env.GOOGLE_REDIRECT_URI ||
    `${config.publicWebhookBaseUrl}/api/oauth/google/callback`;
  const state = crypto.randomBytes(16).toString('hex');
  kvRepo.set(`oauth_state:${state}`, {
    credentialName: params.credentialName,
    clientId,
    clientSecret,
    redirectUri,
    createdAt: Date.now(),
  });

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', (params.scopes || GOOGLE_DEFAULT_SCOPES).join(' '));
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', state);

  return { url: url.toString(), state };
}

export async function exchangeGoogleCode(code: string, state: string): Promise<string> {
  const stateEntry = kvRepo.get(`oauth_state:${state}`);
  if (!stateEntry || !stateEntry.value || typeof stateEntry.value !== 'object') {
    throw new Error('Invalid or expired OAuth2 state parameter.');
  }
  const st = stateEntry.value as {
    credentialName: string;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  };
  kvRepo.delete(`oauth_state:${state}`);

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: st.clientId,
      client_secret: st.clientSecret,
      redirect_uri: st.redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const data = (await resp.json()) as Record<string, unknown>;
  if (!resp.ok || !data.access_token) {
    throw new Error(`Google OAuth2 token exchange failed: ${String(data.error_description || data.error || resp.status)}`);
  }

  const expiresIn = Number(data.expires_in || 3600);
  const created = credentialRepo.create({
    name: st.credentialName || 'Google Workspace Account',
    type: 'google_oauth',
    metadata: {
      scope: String(data.scope || GOOGLE_DEFAULT_SCOPES.join(' ')),
      expiresAt: String(Date.now() + expiresIn * 1000),
      provider: 'google',
    },
    secret: {
      accessToken: String(data.access_token),
      refreshToken: String(data.refresh_token || ''),
      clientId: st.clientId,
      clientSecret: st.clientSecret,
    },
  });

  return created.id;
}

/**
 * Returns a valid Google OAuth2 access token for the given credentialId,
 * automatically refreshing via refresh_token and re-encrypting in SQLite Vault if expired.
 */
export async function getValidGoogleAccessToken(credentialId: string): Promise<string> {
  const cred = credentialRepo.getDecryptedById(credentialId);
  if (!cred) {
    throw new Error('Google OAuth2 credential not found in Vault.');
  }

  const accessToken = cred.secret.accessToken || cred.secret.token || cred.secret.value || '';
  const expiresAt = Number(cred.metadata.expiresAt || 0);
  const isExpired = expiresAt > 0 && Date.now() > expiresAt - 60_000;

  if (accessToken && !isExpired) {
    return accessToken;
  }

  const refreshToken = cred.secret.refreshToken || '';
  const clientId = cred.secret.clientId || process.env.GOOGLE_CLIENT_ID || '';
  const clientSecret = cred.secret.clientSecret || process.env.GOOGLE_CLIENT_SECRET || '';

  if (!refreshToken || !clientId || !clientSecret) {
    if (accessToken) return accessToken;
    throw new Error('Google OAuth2 access token expired and no refresh_token is available.');
  }

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
    }),
  });

  const data = (await resp.json()) as Record<string, unknown>;
  if (!resp.ok || !data.access_token) {
    throw new Error(`Google OAuth2 refresh failed: ${String(data.error_description || data.error || resp.status)}`);
  }

  const newAccess = String(data.access_token);
  const expiresIn = Number(data.expires_in || 3600);
  credentialRepo.update(credentialId, {
    metadata: {
      ...cred.metadata,
      expiresAt: String(Date.now() + expiresIn * 1000),
    },
    secret: {
      ...cred.secret,
      accessToken: newAccess,
    },
  });

  return newAccess;
}

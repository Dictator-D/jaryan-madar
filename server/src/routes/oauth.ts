import { Router } from 'express';
import { z } from 'zod';
import { buildGoogleAuthUrl, exchangeGoogleCode } from '../services/googleOAuthService.js';

export const oauthRouter = Router();

const initSchema = z.object({
  credentialName: z.string().min(1).max(160).default('Google Workspace'),
  clientId: z.string().optional(),
  clientSecret: z.string().optional(),
  redirectUri: z.string().optional(),
  scopes: z.array(z.string()).optional(),
});

oauthRouter.post('/google/url', (req, res) => {
  const parsed = initSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid OAuth2 request payload' });
  }
  try {
    const out = buildGoogleAuthUrl(parsed.data);
    res.json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

oauthRouter.get('/google/callback', async (req, res) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  if (!code || !state) {
    res.status(400).send('Missing OAuth2 code or state.');
    return;
  }
  try {
    const credentialId = await exchangeGoogleCode(code, state);
    res
      .status(200)
      .type('html')
      .send(`<!doctype html><html lang="fa" dir="rtl"><body style="background:#0C0D10;color:#F3F4F6;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;margin:0"><div style="background:#1A1D24;border:1px solid #262A35;border-radius:16px;padding:28px;text-align:center"><h2>اتصال گوگل با موفقیت انجام شد</h2><p style="color:#9CA3AF">توکن‌ها به‌صورت رمزنگاری‌شده (AES-256-GCM) ذخیره شدند. شناسه: ${credentialId}</p><p><a href="/" style="color:#E85D3F">بازگشت به جریان مدار</a></p></div></body></html>`);
  } catch (err) {
    res
      .status(400)
      .type('text')
      .send(`OAuth2 callback failed: ${err instanceof Error ? err.message : String(err)}`);
  }
});

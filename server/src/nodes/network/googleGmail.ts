import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { getValidGoogleAccessToken } from '../../services/googleOAuthService.js';

export const googleGmailNode: ServerNodeModule = {
  meta: {
    type: 'google_gmail',
    category: 'network',
    nameFa: 'جیمیل (Gmail)',
    nameEn: 'Gmail',
    descriptionFa: 'خواندن، جستجو، ارسال و پاسخ به ایمیل‌ها با Google OAuth2 REST API',
    descriptionEn: 'Read, search, send, and reply to emails via Gmail REST API',
    icon: 'Mail',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'credentialId',
        type: 'credential',
        credentialType: 'google_oauth',
        labelFa: 'حساب گوگل (OAuth2)',
        labelEn: 'Google OAuth2 Credential',
        required: true,
      },
      {
        key: 'operation',
        type: 'select',
        labelFa: 'عملیات',
        labelEn: 'Operation',
        defaultValue: 'list',
        options: [
          { value: 'list', labelFa: 'لیست / جستجوی ایمیل‌ها', labelEn: 'List / Search' },
          { value: 'get', labelFa: 'دریافت یک ایمیل (با ID)', labelEn: 'Get Message' },
          { value: 'send', labelFa: 'ارسال ایمیل جدید', labelEn: 'Send Email' },
          { value: 'reply', labelFa: 'پاسخ در ترد (Reply)', labelEn: 'Reply to Thread' },
        ],
      },
      {
        key: 'query',
        type: 'string',
        labelFa: 'عبارت جستجو (Gmail query)',
        labelEn: 'Search Query',
        supportsExpression: true,
        placeholder: 'is:unread newer_than:7d',
        showWhen: { field: 'operation', values: ['list'] },
      },
      {
        key: 'maxResults',
        type: 'number',
        labelFa: 'حداکثر تعداد',
        labelEn: 'Max Results',
        min: 1,
        max: 50,
        defaultValue: 10,
        showWhen: { field: 'operation', values: ['list'] },
      },
      {
        key: 'messageId',
        type: 'string',
        labelFa: 'شناسه پیام (Message ID)',
        labelEn: 'Message ID',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['get'] },
      },
      {
        key: 'to',
        type: 'string',
        labelFa: 'گیرنده (To)',
        labelEn: 'To',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['send', 'reply'] },
      },
      {
        key: 'subject',
        type: 'string',
        labelFa: 'موضوع (Subject)',
        labelEn: 'Subject',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['send', 'reply'] },
      },
      {
        key: 'threadId',
        type: 'string',
        labelFa: 'شناسه ترد (Thread ID)',
        labelEn: 'Thread ID',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['reply'] },
      },
      {
        key: 'body',
        type: 'textarea',
        labelFa: 'متن پیام',
        labelEn: 'Message Body',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['send', 'reply'] },
      },
    ],
    defaultConfig: {
      operation: 'list',
      query: 'is:unread',
      maxResults: 10,
      to: '',
      subject: '',
      body: '',
    },
  },
  async execute(config, ctx) {
    const credentialId = String(config.credentialId || '').trim();
    if (!credentialId) throw new Error('Google OAuth2 credential is required for Gmail node.');
    const token = await getValidGoogleAccessToken(credentialId);
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const op = String(config.operation || 'list');
    const first = ctx.inputItems[0] || {};
    const base = 'https://gmail.googleapis.com/gmail/v1/users/me';

    if (op === 'list') {
      const q = String(ctx.resolveExpression(config.query || '', first, 0)).trim();
      const maxResults = Math.max(1, Math.min(50, Number(config.maxResults || 10)));
      const url = new URL(`${base}/messages`);
      url.searchParams.set('maxResults', String(maxResults));
      if (q) url.searchParams.set('q', q);

      const resp = await fetch(url.toString(), { headers });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as { messages?: WorkflowItem[]; error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Gmail API ${resp.status}`);
      return { outputs: { main: data.messages || [] }, httpStatus: resp.status };
    }

    if (op === 'get') {
      const messageId = String(ctx.resolveExpression(config.messageId || '', first, 0)).trim();
      if (!messageId) throw new Error('Gmail messageId is required.');
      const resp = await fetch(`${base}/messages/${encodeURIComponent(messageId)}?format=full`, { headers });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as WorkflowItem & { error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Gmail API ${resp.status}`);
      return { outputs: { main: [data] }, httpStatus: resp.status };
    }

    if (op === 'send' || op === 'reply') {
      const to = String(ctx.resolveExpression(config.to || '', first, 0)).trim();
      const subject = String(ctx.resolveExpression(config.subject || '', first, 0));
      const body = String(ctx.resolveExpression(config.body || '', first, 0));
      const threadId = String(ctx.resolveExpression(config.threadId || '', first, 0)).trim();
      if (!to) throw new Error('Recipient email (to) is required.');

      const mime = [
        `To: ${to}`,
        `Subject: ${subject}`,
        'Content-Type: text/plain; charset=utf-8',
        '',
        body,
      ].join('\r\n');
      const raw = Buffer.from(mime, 'utf8')
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      const payload: Record<string, unknown> = { raw };
      if (op === 'reply' && threadId) payload.threadId = threadId;

      const resp = await fetch(`${base}/messages/send`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as WorkflowItem & { error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Gmail API ${resp.status}`);
      return { outputs: { main: [data] }, httpStatus: resp.status };
    }

    throw new Error(`Unsupported Gmail operation: ${op}`);
  },
};

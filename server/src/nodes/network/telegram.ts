import type { ServerNodeModule } from '../../engine/types.js';
import { safeParseJson } from '../helpers.js';

export const telegramNode: ServerNodeModule = {
  meta: {
    type: 'telegram_bot',
    category: 'network',
    nameFa: 'تلگرام (Bot API)',
    nameEn: 'Telegram',
    descriptionFa: 'ارسال پیام متنی، Markdown، تصویر، دکمه‌های شیشه‌ای و دریافت آپدیت‌ها از Telegram Bot API',
    descriptionEn: 'Real Telegram Bot API integration (text, Markdown, photos, inline buttons, getUpdates)',
    icon: 'Send',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'پاسخ تلگرام', labelEn: 'Telegram Response' }],
    fields: [
      {
        key: 'credentialId',
        type: 'credential',
        credentialType: 'telegram_bot',
        labelFa: 'توکن ربات تلگرام (از گاوصندوق)',
        labelEn: 'Telegram Bot Token Credential',
        required: true,
      },
      {
        key: 'operation',
        type: 'select',
        labelFa: 'عملیات',
        labelEn: 'Operation',
        defaultValue: 'sendMessage',
        options: [
          { value: 'sendMessage', labelFa: 'ارسال پیام متنی / Markdown', labelEn: 'Send Message' },
          { value: 'sendPhoto', labelFa: 'ارسال تصویر', labelEn: 'Send Photo' },
          { value: 'getUpdates', labelFa: 'دریافت پیام‌های جدید (getUpdates)', labelEn: 'Get Updates' },
        ],
      },
      {
        key: 'chatId',
        type: 'string',
        labelFa: 'شناسه چت / کانال (Chat ID)',
        labelEn: 'Chat ID',
        supportsExpression: true,
        placeholder: '@mychannel یا 123456789',
        showWhen: { field: 'operation', values: ['sendMessage', 'sendPhoto'] },
      },
      {
        key: 'text',
        type: 'textarea',
        labelFa: 'متن پیام یا کپشن',
        labelEn: 'Message Text / Caption',
        supportsExpression: true,
        defaultValue: '',
        showWhen: { field: 'operation', values: ['sendMessage', 'sendPhoto'] },
      },
      {
        key: 'photoUrl',
        type: 'string',
        labelFa: 'آدرس تصویر (URL)',
        labelEn: 'Photo URL',
        supportsExpression: true,
        showWhen: { field: 'operation', values: ['sendPhoto'] },
      },
      {
        key: 'parseMode',
        type: 'select',
        labelFa: 'قالب متن',
        labelEn: 'Parse Mode',
        defaultValue: 'Markdown',
        showWhen: { field: 'operation', values: ['sendMessage', 'sendPhoto'] },
        options: [
          { value: '', labelFa: 'متن ساده', labelEn: 'Plain Text' },
          { value: 'Markdown', labelFa: 'Markdown', labelEn: 'Markdown' },
          { value: 'HTML', labelFa: 'HTML', labelEn: 'HTML' },
        ],
      },
      {
        key: 'inlineKeyboardJson',
        type: 'json',
        language: 'json',
        labelFa: 'دکمه‌های شیشه‌ای (Inline Keyboard JSON اختیاری)',
        labelEn: 'Inline Keyboard JSON (Optional)',
        defaultValue: '',
        showWhen: { field: 'operation', values: ['sendMessage', 'sendPhoto'] },
      },
    ],
    defaultConfig: {
      operation: 'sendMessage',
      chatId: '',
      text: '',
      parseMode: 'Markdown',
      photoUrl: '',
      inlineKeyboardJson: '',
    },
  },
  async execute(config, ctx) {
    const cred = ctx.getCredential(String(config.credentialId || ''));
    const token = cred?.secret.botToken || cred?.secret.token || cred?.secret.value || '';
    if (!token) throw new Error('Telegram Bot Token credential is missing or empty.');

    const op = String(config.operation || 'sendMessage');
    const apiBase = `https://api.telegram.org/bot${token}`;
    const first = ctx.inputItems[0] || {};

    if (op === 'getUpdates') {
      const resp = await fetch(`${apiBase}/getUpdates?limit=20`);
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as { ok: boolean; description?: string; result?: unknown[] };
      if (!data.ok) throw new Error(data.description || `Telegram API error (${resp.status})`);
      return {
        outputs: {
          main: (data.result || []).map((u) => (u && typeof u === 'object' ? (u as Record<string, unknown>) : { update: u })),
        },
        httpStatus: resp.status,
      };
    }

    const chatId = String(ctx.resolveExpression(config.chatId || '', first, 0)).trim();
    if (!chatId) throw new Error('Telegram chatId is required.');

    const text = String(ctx.resolveExpression(config.text || '', first, 0));
    const parseMode = String(config.parseMode || '');
    const keyboard = config.inlineKeyboardJson
      ? safeParseJson(ctx.resolveExpression(config.inlineKeyboardJson, first, 0), undefined)
      : undefined;

    const payload: Record<string, unknown> = { chat_id: chatId };
    if (parseMode) payload.parse_mode = parseMode;
    if (keyboard) payload.reply_markup = { inline_keyboard: keyboard };

    let endpoint = 'sendMessage';
    if (op === 'sendPhoto') {
      endpoint = 'sendPhoto';
      payload.photo = String(ctx.resolveExpression(config.photoUrl || '', first, 0));
      if (text) payload.caption = text;
    } else {
      payload.text = text;
    }

    const resp = await fetch(`${apiBase}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    ctx.setMeta({ httpStatus: resp.status });
    const data = (await resp.json()) as { ok: boolean; description?: string; result?: Record<string, unknown> };
    if (!data.ok) throw new Error(data.description || `Telegram API error (${resp.status})`);

    return { outputs: { main: [data.result || data] }, httpStatus: resp.status };
  },
};

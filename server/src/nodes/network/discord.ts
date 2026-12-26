import type { ServerNodeModule } from '../../engine/types.js';

export const discordNode: ServerNodeModule = {
  meta: {
    type: 'discord_notify',
    category: 'network',
    nameFa: 'دیسکورد (Webhook / Bot)',
    nameEn: 'Discord',
    descriptionFa: 'ارسال پیام و Embed غنی از طریق Webhook یا Bot API دیسکورد',
    descriptionEn: 'Real Discord Webhook and Bot messaging with rich Embed support',
    icon: 'MessageSquareShare',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'نتیجه', labelEn: 'Result' }],
    fields: [
      {
        key: 'mode',
        type: 'select',
        labelFa: 'حالت ارسال',
        labelEn: 'Delivery Mode',
        defaultValue: 'webhook',
        options: [
          { value: 'webhook', labelFa: 'Discord Webhook', labelEn: 'Webhook' },
          { value: 'bot', labelFa: 'Discord Bot Token (Vault)', labelEn: 'Bot API (Vault)' },
        ],
      },
      {
        key: 'webhookUrl',
        type: 'string',
        labelFa: 'آدرس وب‌هوک دیسکورد',
        labelEn: 'Webhook URL',
        supportsExpression: true,
        showWhen: { field: 'mode', values: ['webhook'] },
      },
      {
        key: 'credentialId',
        type: 'credential',
        credentialType: 'discord_bot',
        labelFa: 'توکن ربات دیسکورد',
        labelEn: 'Discord Bot Token Credential',
        showWhen: { field: 'mode', values: ['bot'] },
      },
      {
        key: 'channelId',
        type: 'string',
        labelFa: 'شناسه کانال (Channel ID)',
        labelEn: 'Channel ID',
        supportsExpression: true,
        showWhen: { field: 'mode', values: ['bot'] },
      },
      {
        key: 'content',
        type: 'textarea',
        labelFa: 'متن پیام',
        labelEn: 'Message Content',
        supportsExpression: true,
        defaultValue: '',
      },
      {
        key: 'embedTitle',
        type: 'string',
        labelFa: 'عنوان Embed (اختیاری)',
        labelEn: 'Embed Title (Optional)',
        supportsExpression: true,
        defaultValue: '',
      },
      {
        key: 'embedDescription',
        type: 'textarea',
        labelFa: 'توضیح Embed (اختیاری)',
        labelEn: 'Embed Description (Optional)',
        supportsExpression: true,
        defaultValue: '',
      },
    ],
    defaultConfig: {
      mode: 'webhook',
      webhookUrl: '',
      channelId: '',
      content: '',
      embedTitle: '',
      embedDescription: '',
    },
  },
  async execute(config, ctx) {
    const first = ctx.inputItems[0] || {};
    const mode = String(config.mode || 'webhook');
    const content = String(ctx.resolveExpression(config.content || '', first, 0));
    const embedTitle = String(ctx.resolveExpression(config.embedTitle || '', first, 0)).trim();
    const embedDescription = String(ctx.resolveExpression(config.embedDescription || '', first, 0)).trim();

    const payload: Record<string, unknown> = { content };
    if (embedTitle || embedDescription) {
      payload.embeds = [
        {
          title: embedTitle || undefined,
          description: embedDescription || undefined,
          color: 0xe85d3f,
        },
      ];
    }

    let url = '';
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    if (mode === 'bot') {
      const cred = ctx.getCredential(String(config.credentialId || ''));
      const token = cred?.secret.botToken || cred?.secret.token || cred?.secret.value || '';
      const channelId = String(ctx.resolveExpression(config.channelId || '', first, 0)).trim();
      if (!token || !channelId) throw new Error('Discord bot token and channelId are required.');
      url = `https://discord.com/api/v10/channels/${encodeURIComponent(channelId)}/messages`;
      headers.Authorization = `Bot ${token}`;
    } else {
      url = String(ctx.resolveExpression(config.webhookUrl || '', first, 0)).trim();
      if (!url) throw new Error('Discord webhook URL is required.');
    }

    const resp = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
    ctx.setMeta({ httpStatus: resp.status });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Discord API ${resp.status}: ${errText.slice(0, 300)}`);
    }

    const text = await resp.text();
    return {
      outputs: { main: [{ delivered: true, status: resp.status, response: text ? JSON.parse(text) : null }] },
      httpStatus: resp.status,
    };
  },
};

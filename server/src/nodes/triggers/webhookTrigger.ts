import type { ServerNodeModule } from '../../engine/types.js';
import { config as appConfig } from '../../config.js';
import { webhookService } from '../../services/webhookService.js';

export const webhookTriggerNode: ServerNodeModule = {
  meta: {
    type: 'webhook_trigger',
    category: 'triggers',
    nameFa: 'دریافت وب‌هوک',
    nameEn: 'Webhook Trigger',
    descriptionFa: 'ایجاد آدرس زنده HTTP برای دریافت GET/POST/PUT با امکان بررسی هدر امنیتی',
    descriptionEn: 'Generates a live backend endpoint (/api/webhooks/:id) with optional secret header check',
    icon: 'Webhook',
    version: 1,
    isTrigger: true,
    inputs: [],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'allowedMethod',
        type: 'select',
        labelFa: 'متد مجاز',
        labelEn: 'HTTP Method',
        defaultValue: 'ANY',
        options: [
          { value: 'ANY', labelFa: 'همه (GET/POST/PUT)', labelEn: 'ANY' },
          { value: 'POST', labelFa: 'POST', labelEn: 'POST' },
          { value: 'GET', labelFa: 'GET', labelEn: 'GET' },
          { value: 'PUT', labelFa: 'PUT', labelEn: 'PUT' },
        ],
      },
      {
        key: 'secretHeaderName',
        type: 'string',
        labelFa: 'نام هدر امنیتی (اختیاری)',
        labelEn: 'Secret Header Name (Optional)',
        placeholder: 'x-webhook-secret',
        defaultValue: '',
      },
      {
        key: 'secretHeaderValue',
        type: 'string',
        labelFa: 'مقدار هدر امنیتی (اختیاری)',
        labelEn: 'Secret Header Value (Optional)',
        placeholder: '••••••••',
        defaultValue: '',
      },
    ],
    defaultConfig: {
      allowedMethod: 'ANY',
      secretHeaderName: '',
      secretHeaderValue: '',
    },
  },
  async execute(_config, ctx) {
    const incoming = ctx.getTriggerPayload();
    if (incoming && typeof incoming === 'object') {
      return {
        outputs: {
          main: [
            {
              webhookUrl: ctx.webhookId
                ? `${appConfig.publicWebhookBaseUrl}/api/webhooks/${ctx.webhookId}`
                : '',
              ...(incoming as Record<string, unknown>),
            },
          ],
        },
      };
    }

    // When manually re-running a webhook workflow, load the latest captured payload if available
    const latest = ctx.webhookId ? webhookService.getLatestCapture(ctx.webhookId) : null;
    if (latest) {
      return {
        outputs: {
          main: [
            {
              webhookUrl: `${appConfig.publicWebhookBaseUrl}/api/webhooks/${ctx.webhookId}`,
              method: latest.method,
              query: latest.query,
              headers: latest.headers,
              body: latest.body,
              receivedAt: latest.receivedAt,
            },
          ],
        },
      };
    }

    return {
      outputs: {
        main: [
          {
            webhookUrl: ctx.webhookId
              ? `${appConfig.publicWebhookBaseUrl}/api/webhooks/${ctx.webhookId}`
              : '',
            method: 'TEST',
            body: {},
            note: 'No webhook request captured yet. Send an HTTP request to webhookUrl.',
          },
        ],
      },
    };
  },
};

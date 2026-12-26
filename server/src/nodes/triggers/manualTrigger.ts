import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { safeParseJson } from '../helpers.js';

export const manualTriggerNode: ServerNodeModule = {
  meta: {
    type: 'manual_trigger',
    category: 'triggers',
    nameFa: 'شروع دستی',
    nameEn: 'Manual Trigger',
    descriptionFa: 'اجرای دستی گردش‌کار با داده JSON اولیه قابل ویرایش',
    descriptionEn: 'Starts workflow execution manually with optional test JSON payload',
    icon: 'PlayCircle',
    version: 1,
    isTrigger: true,
    inputs: [],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'payloadJson',
        type: 'json',
        language: 'json',
        labelFa: 'داده اولیه (JSON)',
        labelEn: 'Initial Test Payload (JSON)',
        descriptionFa: 'آرایه یا آبجکت JSON که به عنوان ورودی اولیه ارسال می‌شود',
        descriptionEn: 'JSON object or array passed to the first downstream node',
        defaultValue: '{\n  "message": "Hello from Jaryan Madar",\n  "user": "ali",\n  "amount": 1250\n}',
      },
    ],
    defaultConfig: {
      payloadJson: '{\n  "message": "Hello from Jaryan Madar",\n  "user": "ali",\n  "amount": 1250\n}',
    },
  },
  async execute(config, ctx) {
    const incomingTrigger = ctx.getTriggerPayload();
    const raw =
      incomingTrigger !== undefined && incomingTrigger !== null
        ? incomingTrigger
        : safeParseJson(config.payloadJson, { triggeredAt: new Date().toISOString() });

    const items: WorkflowItem[] = Array.isArray(raw)
      ? raw.map((x) => (x && typeof x === 'object' ? (x as WorkflowItem) : { value: x }))
      : [raw && typeof raw === 'object' ? (raw as WorkflowItem) : { value: raw }];

    return { outputs: { main: items } };
  },
};

import type { ServerNodeModule } from '../../engine/types.js';

export const stopAndErrorNode: ServerNodeModule = {
  meta: {
    type: 'stop_and_error',
    category: 'logic',
    nameFa: 'توقف و خطا',
    nameEn: 'Stop and Error',
    descriptionFa: 'متوقف کردن عمدی اجرای گردش‌کار همراه با پیام خطای تشخیصی سفارشی',
    descriptionEn: 'Intentionally halts execution with a custom diagnostic error message',
    icon: 'OctagonAlert',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [],
    fields: [
      {
        key: 'message',
        type: 'string',
        labelFa: 'پیام خطا',
        labelEn: 'Error Message',
        required: true,
        supportsExpression: true,
        defaultValue: 'Workflow stopped by validation rule',
      },
      {
        key: 'errorCode',
        type: 'string',
        labelFa: 'کد خطا (اختیاری)',
        labelEn: 'Error Code (Optional)',
        defaultValue: 'ERR_VALIDATION',
      },
    ],
    defaultConfig: {
      message: 'Workflow stopped by validation rule',
      errorCode: 'ERR_VALIDATION',
    },
  },
  async execute(config, ctx) {
    const first = ctx.inputItems[0] || {};
    const msg = String(ctx.resolveExpression(config.message || 'Execution stopped', first, 0));
    const code = String(config.errorCode || '').trim();
    throw new Error(code ? `[${code}] ${msg}` : msg);
  },
};

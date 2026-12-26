import type { ServerNodeModule } from '../../engine/types.js';
import { buildCronExpression, computeNextRunIso } from '../../services/cronService.js';

export const scheduleTriggerNode: ServerNodeModule = {
  meta: {
    type: 'schedule_trigger',
    category: 'triggers',
    nameFa: 'زمان‌بند (Cron)',
    nameEn: 'Schedule Trigger',
    descriptionFa: 'اجرای خودکار در پس‌زمینه با node-cron (بازه زمانی، روزانه یا عبارت Cron)',
    descriptionEn: 'Runs automatically on a real node-cron schedule',
    icon: 'Clock',
    version: 1,
    isTrigger: true,
    inputs: [],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'enabled',
        type: 'boolean',
        labelFa: 'فعال بودن زمان‌بندی',
        labelEn: 'Schedule Enabled',
        defaultValue: true,
      },
      {
        key: 'mode',
        type: 'select',
        labelFa: 'نوع زمان‌بندی',
        labelEn: 'Schedule Mode',
        defaultValue: 'interval',
        options: [
          { value: 'interval', labelFa: 'بازه تکراری (دقیقه/ساعت)', labelEn: 'Interval' },
          { value: 'daily', labelFa: 'روزانه در ساعت مشخص', labelEn: 'Daily Time' },
          { value: 'custom', labelFa: 'عبارت سفارشی Cron', labelEn: 'Custom Cron' },
        ],
      },
      {
        key: 'intervalValue',
        type: 'number',
        labelFa: 'مقدار بازه',
        labelEn: 'Interval Value',
        min: 1,
        max: 59,
        defaultValue: 15,
        showWhen: { field: 'mode', values: ['interval'] },
      },
      {
        key: 'intervalUnit',
        type: 'select',
        labelFa: 'واحد بازه',
        labelEn: 'Interval Unit',
        defaultValue: 'minutes',
        options: [
          { value: 'minutes', labelFa: 'دقیقه', labelEn: 'Minutes' },
          { value: 'hours', labelFa: 'ساعت', labelEn: 'Hours' },
        ],
        showWhen: { field: 'mode', values: ['interval'] },
      },
      {
        key: 'dailyTime',
        type: 'string',
        labelFa: 'ساعت اجرا (HH:MM)',
        labelEn: 'Daily Time (HH:MM)',
        placeholder: '09:00',
        defaultValue: '09:00',
        showWhen: { field: 'mode', values: ['daily'] },
      },
      {
        key: 'cronExpression',
        type: 'string',
        labelFa: 'عبارت Cron',
        labelEn: 'Cron Expression',
        placeholder: '*/5 * * * *',
        defaultValue: '*/15 * * * *',
        showWhen: { field: 'mode', values: ['custom'] },
      },
      {
        key: 'timezone',
        type: 'string',
        labelFa: 'منطقه زمانی',
        labelEn: 'Timezone',
        defaultValue: 'Asia/Tehran',
      },
    ],
    defaultConfig: {
      enabled: true,
      mode: 'interval',
      intervalValue: 15,
      intervalUnit: 'minutes',
      dailyTime: '09:00',
      cronExpression: '*/15 * * * *',
      timezone: 'Asia/Tehran',
    },
  },
  async execute(config, ctx) {
    const expr = buildCronExpression(config);
    const nextRun = computeNextRunIso(expr);
    const triggerPayload = ctx.getTriggerPayload();
    return {
      outputs: {
        main: [
          {
            triggeredAt: new Date().toISOString(),
            cronExpression: expr,
            timezone: String(config.timezone || 'Asia/Tehran'),
            nextRunAt: nextRun,
            ...(triggerPayload && typeof triggerPayload === 'object'
              ? (triggerPayload as Record<string, unknown>)
              : {}),
          },
        ],
      },
    };
  },
};

import type { ServerNodeModule } from '../../engine/types.js';

export const waitDelayNode: ServerNodeModule = {
  meta: {
    type: 'wait_delay',
    category: 'logic',
    nameFa: 'تاخیر (Wait)',
    nameEn: 'Wait / Delay',
    descriptionFa: 'مکث واقعی سمت سرور بین دو نود بر حسب ثانیه یا دقیقه',
    descriptionEn: 'Real server-side async delay between nodes (seconds or minutes)',
    icon: 'Hourglass',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'ادامه', labelEn: 'Out' }],
    fields: [
      {
        key: 'amount',
        type: 'number',
        labelFa: 'مدت زمان',
        labelEn: 'Amount',
        min: 0.1,
        max: 60,
        step: 0.5,
        defaultValue: 2,
      },
      {
        key: 'unit',
        type: 'select',
        labelFa: 'واحد زمان',
        labelEn: 'Unit',
        defaultValue: 'seconds',
        options: [
          { value: 'seconds', labelFa: 'ثانیه', labelEn: 'Seconds' },
          { value: 'minutes', labelFa: 'دقیقه', labelEn: 'Minutes' },
        ],
      },
    ],
    defaultConfig: {
      amount: 2,
      unit: 'seconds',
    },
  },
  async execute(config, ctx) {
    const amount = Math.max(0.05, Number(config.amount || 1));
    const unit = String(config.unit || 'seconds');
    const ms = Math.min(unit === 'minutes' ? amount * 60_000 : amount * 1000, 300_000);
    const signal = ctx.getSignal();

    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      if (signal.aborted) {
        clearTimeout(timer);
        reject(new Error('Wait cancelled'));
        return;
      }
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new Error('Wait cancelled'));
        },
        { once: true }
      );
    });

    return { outputs: { main: ctx.inputItems.length ? ctx.inputItems : [{ waitedMs: ms }] } };
  },
};

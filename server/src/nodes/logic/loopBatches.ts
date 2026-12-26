import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';

export const loopBatchesNode: ServerNodeModule = {
  meta: {
    type: 'loop_batches',
    category: 'logic',
    nameFa: 'حلقه / دسته‌بندی',
    nameEn: 'Loop / Split in Batches',
    descriptionFa: 'تقسیم آرایه آیتم‌ها به دسته‌های کوچک‌تر با دو خروجی حلقه و پایان و محافظ ضد حلقه بی‌نهایت',
    descriptionEn: 'Splits items into batches with Loop and Done outputs plus max-iteration guard',
    icon: 'Repeat',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [
      { id: 'loop', labelFa: 'آیتم حلقه', labelEn: 'Loop', color: '#E5A93B' },
      { id: 'done', labelFa: 'پایان', labelEn: 'Done', color: '#2FB380' },
    ],
    fields: [
      {
        key: 'batchSize',
        type: 'number',
        labelFa: 'اندازه هر دسته',
        labelEn: 'Batch Size',
        min: 1,
        max: 1000,
        defaultValue: 1,
      },
      {
        key: 'maxIterations',
        type: 'number',
        labelFa: 'حداکثر تکرار ایمنی',
        labelEn: 'Max Safety Iterations',
        min: 1,
        max: 2000,
        defaultValue: 100,
      },
    ],
    defaultConfig: {
      batchSize: 1,
      maxIterations: 100,
    },
  },
  async execute(config, ctx) {
    const batchSize = Math.max(1, Number(config.batchSize || 1));
    const maxIterations = Math.max(1, Math.min(2000, Number(config.maxIterations || 100)));

    // Internal batch iteration is orchestrated cleanly by the DAG engine when a cycle connects back.
    // When running standalone or finishing, emit batch metadata on loop items and summary on done.
    const state = ctx.inputItems;
    const batches: WorkflowItem[][] = [];
    for (let i = 0; i < state.length; i += batchSize) {
      batches.push(state.slice(i, i + batchSize));
      if (batches.length >= maxIterations) break;
    }

    if (batches.length === 0) {
      return { outputs: { loop: [], done: [{ completed: true, totalBatches: 0, totalItems: 0 }] } };
    }

    // Engine reads __batchSlice or processes full items sequentially; emit current batch items + done summary
    const enriched = state.slice(0, maxIterations * batchSize).map((item, idx) => ({
      ...item,
      _batchIndex: Math.floor(idx / batchSize),
      _itemIndexInLoop: idx,
    }));

    return {
      outputs: {
        loop: enriched,
        done: [
          {
            completed: true,
            batchSize,
            totalBatches: batches.length,
            totalItems: state.length,
          },
        ],
      },
    };
  },
};

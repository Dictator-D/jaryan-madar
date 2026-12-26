import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { getByPath } from '../../engine/expressionResolver.js';

export const mergeNode: ServerNodeModule = {
  meta: {
    type: 'merge_node',
    category: 'logic',
    nameFa: 'ادغام (Merge)',
    nameEn: 'Merge',
    descriptionFa: 'ترکیب چند شاخه موازی با حالت‌های Append، بر اساس ایندکس، کلید یا انتظار برای همه',
    descriptionEn: 'Combines parallel branches using Append, Combine by Index, Combine by Key, or Wait for All',
    icon: 'Merge',
    version: 1,
    inputs: [
      { id: 'input_a', labelFa: 'ورودی ۱', labelEn: 'Input A' },
      { id: 'input_b', labelFa: 'ورودی ۲', labelEn: 'Input B' },
    ],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'mode',
        type: 'select',
        labelFa: 'حالت ادغام',
        labelEn: 'Merge Mode',
        defaultValue: 'append',
        options: [
          { value: 'append', labelFa: 'الحاق پشت‌سرهم (Append)', labelEn: 'Append' },
          { value: 'combine_index', labelFa: 'ترکیب بر اساس ایندکس', labelEn: 'Combine by Index' },
          { value: 'combine_key', labelFa: 'ترکیب بر اساس کلید', labelEn: 'Combine by Key' },
          { value: 'wait_all', labelFa: 'انتظار برای همه (Wait for All)', labelEn: 'Wait for All' },
        ],
      },
      {
        key: 'matchKey',
        type: 'string',
        labelFa: 'نام فیلد کلید مشترک',
        labelEn: 'Match Key Field',
        placeholder: 'id',
        defaultValue: 'id',
        showWhen: { field: 'mode', values: ['combine_key'] },
      },
    ],
    defaultConfig: {
      mode: 'append',
      matchKey: 'id',
    },
  },
  async execute(config, ctx) {
    const mode = String(config.mode || 'append');
    const items = ctx.inputItems;

    if (mode === 'append' || mode === 'wait_all') {
      return { outputs: { main: items } };
    }

    // If branches tagged via internal __branch property by DAG engine, split them
    const branchA = items.filter((i) => i.__mergeBranch === 'A').map(({ __mergeBranch: _, ...rest }) => rest);
    const branchB = items.filter((i) => i.__mergeBranch === 'B').map(({ __mergeBranch: _, ...rest }) => rest);
    const left = branchA.length || branchB.length ? branchA : items.slice(0, Math.ceil(items.length / 2));
    const right = branchA.length || branchB.length ? branchB : items.slice(Math.ceil(items.length / 2));

    if (mode === 'combine_index') {
      const len = Math.max(left.length, right.length);
      const out: WorkflowItem[] = [];
      for (let i = 0; i < len; i++) {
        out.push({ ...(left[i] || {}), ...(right[i] || {}) });
      }
      return { outputs: { main: out } };
    }

    if (mode === 'combine_key') {
      const key = String(config.matchKey || 'id');
      const rightMap = new Map<string, WorkflowItem>();
      for (const r of right) {
        rightMap.set(String(getByPath(r, key) ?? ''), r);
      }
      const merged: WorkflowItem[] = left.map((l) => {
        const k = String(getByPath(l, key) ?? '');
        const match = rightMap.get(k);
        return match ? { ...l, ...match } : l;
      });
      return { outputs: { main: merged } };
    }

    return { outputs: { main: items } };
  },
};

import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { evaluateRule, type ConditionRule } from '../helpers.js';

export const switchNode: ServerNodeModule = {
  meta: {
    type: 'switch_node',
    category: 'logic',
    nameFa: 'مسیریاب (Switch)',
    nameEn: 'Switch',
    descriptionFa: 'ارسال آیتم‌ها به چندین خروجی بر اساس قوانین تطبیق به‌همراه شاخه پیش‌فرض (Fallback)',
    descriptionEn: 'Routes items across multiple output ports based on rules plus a Fallback branch',
    icon: 'Split',
    version: 1,
    supportsDynamicOutputs: true,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [
      { id: 'case_0', labelFa: 'حالت ۱', labelEn: 'Case 1' },
      { id: 'case_1', labelFa: 'حالت ۲', labelEn: 'Case 2' },
      { id: 'case_2', labelFa: 'حالت ۳', labelEn: 'Case 3' },
      { id: 'fallback', labelFa: 'پیش‌فرض', labelEn: 'Fallback', color: '#646B7D' },
    ],
    fields: [
      {
        key: 'rules',
        type: 'rules',
        labelFa: 'قوانین خروجی (به ترتیب حالت ۱، ۲، ۳)',
        labelEn: 'Branch Rules (Case 1, 2, 3)',
        defaultValue: [
          { field: 'status', operator: 'equals', value: 'active' },
          { field: 'status', operator: 'equals', value: 'pending' },
          { field: 'status', operator: 'equals', value: 'failed' },
        ],
      },
    ],
    defaultConfig: {
      rules: [
        { field: 'status', operator: 'equals', value: 'active' },
        { field: 'status', operator: 'equals', value: 'pending' },
        { field: 'status', operator: 'equals', value: 'failed' },
      ],
    },
  },
  async execute(config, ctx) {
    const rules = (Array.isArray(config.rules) ? config.rules : []) as ConditionRule[];
    const outputs: Record<string, WorkflowItem[]> = {
      case_0: [],
      case_1: [],
      case_2: [],
      fallback: [],
    };
    rules.forEach((_, idx) => {
      const key = `case_${idx}`;
      if (!outputs[key]) outputs[key] = [];
    });

    ctx.inputItems.forEach((item, idx) => {
      let matchedIndex = -1;
      for (let i = 0; i < rules.length; i++) {
        if (evaluateRule(item, rules[i], (v) => ctx.resolveExpression(v, item, idx))) {
          matchedIndex = i;
          break;
        }
      }
      if (matchedIndex >= 0) {
        outputs[`case_${matchedIndex}`].push(item);
      } else {
        outputs.fallback.push(item);
      }
    });

    return { outputs };
  },
};

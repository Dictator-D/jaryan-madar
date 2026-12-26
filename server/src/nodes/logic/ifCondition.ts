import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { evaluateRuleGroup, type ConditionRule } from '../helpers.js';

export const ifConditionNode: ServerNodeModule = {
  meta: {
    type: 'if_condition',
    category: 'logic',
    nameFa: 'شرط (IF)',
    nameEn: 'IF Condition',
    descriptionFa: 'مسیریابی دوگانه (درست / نادرست) با عملگرهای مقایسه و ترکیب AND/OR',
    descriptionEn: 'Two-branch conditional routing (True / False) with AND/OR rule groups',
    icon: 'GitBranch',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [
      { id: 'true', labelFa: 'درست', labelEn: 'True', color: '#2FB380' },
      { id: 'false', labelFa: 'نادرست', labelEn: 'False', color: '#E05252' },
    ],
    fields: [
      {
        key: 'combinator',
        type: 'select',
        labelFa: 'ترکیب شرط‌ها',
        labelEn: 'Combinator',
        defaultValue: 'AND',
        options: [
          { value: 'AND', labelFa: 'همه شرط‌ها (AND)', labelEn: 'AND (All)' },
          { value: 'OR', labelFa: 'حداقل یک شرط (OR)', labelEn: 'OR (Any)' },
        ],
      },
      {
        key: 'rules',
        type: 'rules',
        labelFa: 'قوانین مقایسه',
        labelEn: 'Rules',
        defaultValue: [{ field: 'amount', operator: 'greaterThan', value: '500' }],
      },
    ],
    defaultConfig: {
      combinator: 'AND',
      rules: [{ field: 'amount', operator: 'greaterThan', value: '500' }],
    },
  },
  async execute(config, ctx) {
    const combinator = config.combinator === 'OR' ? 'OR' : 'AND';
    const rules = (Array.isArray(config.rules) ? config.rules : []) as ConditionRule[];
    const trueItems: WorkflowItem[] = [];
    const falseItems: WorkflowItem[] = [];

    ctx.inputItems.forEach((item, idx) => {
      const matched = evaluateRuleGroup(item, rules, combinator, (v) =>
        ctx.resolveExpression(v, item, idx)
      );
      if (matched) trueItems.push(item);
      else falseItems.push(item);
    });

    return { outputs: { true: trueItems, false: falseItems } };
  },
};

import type { ServerNodeModule } from '../../engine/types.js';
import { evaluateRuleGroup, type ConditionRule } from '../helpers.js';

export const filterNode: ServerNodeModule = {
  meta: {
    type: 'filter_node',
    category: 'logic',
    nameFa: 'فیلتر',
    nameEn: 'Filter',
    descriptionFa: 'تنها آیتم‌هایی که با شرط‌های تعیین‌شده مطابقت دارند عبور می‌دهند',
    descriptionEn: 'Passes only items matching the configured conditions',
    icon: 'Filter',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'تأییدشده', labelEn: 'Matched' }],
    fields: [
      {
        key: 'combinator',
        type: 'select',
        labelFa: 'ترکیب شرط‌ها',
        labelEn: 'Combinator',
        defaultValue: 'AND',
        options: [
          { value: 'AND', labelFa: 'همه (AND)', labelEn: 'AND' },
          { value: 'OR', labelFa: 'هرکدام (OR)', labelEn: 'OR' },
        ],
      },
      {
        key: 'rules',
        type: 'rules',
        labelFa: 'شروط فیلتر',
        labelEn: 'Filter Rules',
        defaultValue: [{ field: 'active', operator: 'notEquals', value: 'false' }],
      },
    ],
    defaultConfig: {
      combinator: 'AND',
      rules: [{ field: 'active', operator: 'notEquals', value: 'false' }],
    },
  },
  async execute(config, ctx) {
    const combinator = config.combinator === 'OR' ? 'OR' : 'AND';
    const rules = (Array.isArray(config.rules) ? config.rules : []) as ConditionRule[];
    const matched = ctx.inputItems.filter((item, idx) =>
      evaluateRuleGroup(item, rules, combinator, (v) => ctx.resolveExpression(v, item, idx))
    );
    return { outputs: { main: matched } };
  },
};

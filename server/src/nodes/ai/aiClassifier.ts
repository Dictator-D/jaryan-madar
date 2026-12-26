import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { generateCompletion } from '../../services/llmService.js';

export const aiClassifierNode: ServerNodeModule = {
  meta: {
    type: 'ai_classifier',
    category: 'ai',
    nameFa: 'دسته‌بند و خلاصه‌ساز هوشمند',
    nameEn: 'AI Text Classifier & Summarizer',
    descriptionFa: 'دسته‌بندی متن ورودی به شاخه‌های پویا یا استخراج فیلدهای JSON و خلاصه',
    descriptionEn: 'Classifies text into output branches or extracts structured JSON summary fields',
    icon: 'Tags',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [
      { id: 'cat_0', labelFa: 'دسته ۱', labelEn: 'Category 1' },
      { id: 'cat_1', labelFa: 'دسته ۲', labelEn: 'Category 2' },
      { id: 'cat_2', labelFa: 'دسته ۳', labelEn: 'Category 3' },
      { id: 'other', labelFa: 'سایر / خلاصه', labelEn: 'Other / Summary' },
    ],
    fields: [
      {
        key: 'textField',
        type: 'textarea',
        labelFa: 'متن ورودی',
        labelEn: 'Input Text',
        supportsExpression: true,
        required: true,
        defaultValue: '{{$json.text}}',
      },
      {
        key: 'categories',
        type: 'string',
        labelFa: 'دسته‌ها (جداشده با کاما، حداکثر ۳ دسته)',
        labelEn: 'Categories (comma-separated, up to 3)',
        defaultValue: 'support,sales,spam',
      },
      {
        key: 'extractSummary',
        type: 'boolean',
        labelFa: 'تولید خلاصه یک‌خطی',
        labelEn: 'Generate Concise Summary',
        defaultValue: true,
      },
    ],
    defaultConfig: {
      textField: '{{$json.text}}',
      categories: 'support,sales,spam',
      extractSummary: true,
    },
  },
  async execute(config, ctx) {
    const categories = String(config.categories || 'support,sales,spam')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
    const extractSummary = config.extractSummary !== false;

    const outputs: Record<string, WorkflowItem[]> = {
      cat_0: [],
      cat_1: [],
      cat_2: [],
      other: [],
    };

    for (let idx = 0; idx < ctx.inputItems.length; idx++) {
      const item = ctx.inputItems[idx];
      const text = String(ctx.resolveExpression(config.textField || '', item, idx));
      const res = await generateCompletion({
        systemPrompt: `Classify the text into one of these exact categories: [${categories.join(', ')}, other]. Return ONLY JSON: {"category": "...", "confidence": 0.0-1.0${extractSummary ? ', "summary": "..."' : ''}}`,
        userPrompt: text,
        temperature: 0.1,
        jsonMode: true,
      });

      let parsed: Record<string, unknown> = { category: 'other' };
      try {
        parsed = JSON.parse(res.text) as Record<string, unknown>;
      } catch {
        parsed = { category: 'other', raw: res.text };
      }

      const cat = String(parsed.category || 'other').toLowerCase();
      const matchedIdx = categories.findIndex((c) => c.toLowerCase() === cat);
      const outItem = { ...item, aiClassification: parsed };

      if (matchedIdx >= 0 && matchedIdx <= 2) {
        outputs[`cat_${matchedIdx}`].push(outItem);
      } else {
        outputs.other.push(outItem);
      }
    }

    return { outputs };
  },
};

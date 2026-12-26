import type { ServerNodeModule } from '../../engine/types.js';
import { generateCompletion } from '../../services/llmService.js';

export const aiAgentNode: ServerNodeModule = {
  meta: {
    type: 'ai_agent',
    category: 'ai',
    nameFa: 'عامل هوش مصنوعی (LLM)',
    nameEn: 'AI Agent / LLM',
    descriptionFa: 'اتصال واقعی به Gemini یا API سازگار با OpenAI با حالت JSON ساختاریافته و حافظه گفتگو',
    descriptionEn: 'Real LLM integration (Gemini or OpenAI-compatible) with JSON output mode and optional memory',
    icon: 'BrainCircuit',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'پاسخ', labelEn: 'Response' }],
    fields: [
      {
        key: 'provider',
        type: 'select',
        labelFa: 'سرویس‌دهنده',
        labelEn: 'Provider',
        defaultValue: 'default',
        options: [
          { value: 'default', labelFa: 'پیش‌فرض تنظیمات برنامه', labelEn: 'App Default' },
          { value: 'gemini', labelFa: 'Google Gemini', labelEn: 'Google Gemini' },
          { value: 'openai_compatible', labelFa: 'API سازگار با OpenAI', labelEn: 'OpenAI-Compatible API' },
        ],
      },
      {
        key: 'model',
        type: 'string',
        labelFa: 'نام مدل (خالی = مدل پیش‌فرض)',
        labelEn: 'Model ID (empty = default)',
        placeholder: 'gemini-3.1-flash-lite',
        defaultValue: '',
      },
      {
        key: 'systemPrompt',
        type: 'textarea',
        labelFa: 'دستور سیستمی (System Prompt)',
        labelEn: 'System Prompt',
        supportsExpression: true,
        defaultValue: 'You are a precise, helpful automation assistant.',
      },
      {
        key: 'userPrompt',
        type: 'textarea',
        labelFa: 'پیام کاربر (User Prompt)',
        labelEn: 'User Prompt',
        required: true,
        supportsExpression: true,
        defaultValue: 'Analyze this data: {{$json}}',
      },
      {
        key: 'temperature',
        type: 'number',
        labelFa: 'دما (Temperature)',
        labelEn: 'Temperature',
        min: 0,
        max: 2,
        step: 0.1,
        defaultValue: 0.3,
      },
      {
        key: 'jsonMode',
        type: 'boolean',
        labelFa: 'خروجی ساختاریافته JSON',
        labelEn: 'Structured JSON Output Mode',
        defaultValue: false,
      },
      {
        key: 'memoryKey',
        type: 'string',
        labelFa: 'کلید حافظه گفتگو (اختیاری)',
        labelEn: 'Conversation Memory Key (Optional)',
        placeholder: 'chat_session_1',
        supportsExpression: true,
        defaultValue: '',
      },
      {
        key: 'credentialId',
        type: 'credential',
        credentialType: 'ai_key',
        labelFa: 'کلید اختصاصی از گاوصندوق (اختیاری)',
        labelEn: 'Override API Key Credential (Optional)',
      },
    ],
    defaultConfig: {
      provider: 'default',
      model: '',
      systemPrompt: 'You are a precise, helpful automation assistant.',
      userPrompt: 'Analyze this data: {{$json}}',
      temperature: 0.3,
      jsonMode: false,
      memoryKey: '',
    },
  },
  async execute(config, ctx) {
    const first = ctx.inputItems[0] || {};
    const sys = String(ctx.resolveExpression(config.systemPrompt || '', first, 0));
    const user = String(ctx.resolveExpression(config.userPrompt || '', first, 0));
    if (!user.trim()) throw new Error('User Prompt is required.');

    const memKey = String(ctx.resolveExpression(config.memoryKey || '', first, 0)).trim();
    const rawProvider = String(config.provider || 'default');
    const provider =
      rawProvider === 'gemini' || rawProvider === 'openai_compatible' ? rawProvider : undefined;

    const cred = config.credentialId ? ctx.getCredential(String(config.credentialId)) : null;
    const overrideKey = cred?.secret.apiKey || cred?.secret.token || cred?.secret.value;
    const overrideBaseUrl = cred?.metadata.baseUrl;

    const result = await generateCompletion({
      provider,
      model: String(config.model || '').trim() || undefined,
      baseUrl: overrideBaseUrl || undefined,
      apiKey: overrideKey || undefined,
      systemPrompt: sys,
      userPrompt: user,
      temperature: Number(config.temperature ?? 0.3),
      jsonMode: Boolean(config.jsonMode),
      memoryKey: memKey || undefined,
    });

    let parsedJson: unknown = undefined;
    if (config.jsonMode) {
      try {
        parsedJson = JSON.parse(result.text);
      } catch {
        parsedJson = undefined;
      }
    }

    return {
      outputs: {
        main: [
          {
            text: result.text,
            ...(parsedJson && typeof parsedJson === 'object' ? { data: parsedJson } : {}),
            provider: result.provider,
            model: result.model,
          },
        ],
      },
    };
  },
};

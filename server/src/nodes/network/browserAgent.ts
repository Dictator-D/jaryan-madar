import type { ServerNodeModule } from '../../engine/types.js';
import { kvRepo } from '../../db/repositories/kvRepo.js';

interface PlaywrightLike {
  chromium: {
    launch: (opts: Record<string, unknown>) => Promise<{
      newContext: (opts?: Record<string, unknown>) => Promise<{
        newPage: () => Promise<{
          goto: (url: string, opts?: Record<string, unknown>) => Promise<{ status: () => number } | null>;
          waitForSelector: (sel: string, opts?: Record<string, unknown>) => Promise<unknown>;
          click: (sel: string, opts?: Record<string, unknown>) => Promise<void>;
          fill: (sel: string, val: string, opts?: Record<string, unknown>) => Promise<void>;
          textContent: (sel: string) => Promise<string | null>;
          innerHTML: (sel: string) => Promise<string>;
          content: () => Promise<string>;
          title: () => Promise<string>;
          url: () => string;
          screenshot: (opts?: Record<string, unknown>) => Promise<Buffer>;
          evaluate: (fn: string) => Promise<unknown>;
        }>;
        storageState: () => Promise<Record<string, unknown>>;
        close: () => Promise<void>;
      }>;
      close: () => Promise<void>;
    }>;
  };
}

async function loadPlaywright(): Promise<PlaywrightLike> {
  try {
    // Dynamic import so server boots even when Playwright Chromium is not installed (e.g. free-tier containers)
    const moduleName = 'playwright';
    const mod = (await import(moduleName)) as unknown as PlaywrightLike;
    return mod;
  } catch {
    throw new Error(
      'پکیج Playwright یا مرورگر Chromium روی این سرور نصب نیست. برای فعال‌سازی مرورگر مجازی، دستور `npm install playwright && npx playwright install chromium` را اجرا کنید یا از فایل `Dockerfile.browser` استفاده نمایید.'
    );
  }
}

export const browserAgentNode: ServerNodeModule = {
  meta: {
    type: 'browser_agent',
    category: 'network',
    nameFa: 'مرورگر مجازی (Playwright)',
    nameEn: 'Browser Agent (Playwright)',
    descriptionFa: 'اتوماسیون واقعی مرورگر Chromium با پشتیبانی از ذخیره سشن/کوکی در SQLite، کلیک، تایپ، استخراج و اسکرین‌شات',
    descriptionEn: 'Real Chromium browser automation with persistent SQLite cookie/session profiles, navigation, interaction, extraction, and screenshots',
    icon: 'MonitorSmartphone',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'action',
        type: 'select',
        labelFa: 'عملیات مرورگر',
        labelEn: 'Browser Action',
        defaultValue: 'navigate',
        options: [
          { value: 'navigate', labelFa: 'بازکردن آدرس (Navigate)', labelEn: 'Navigate' },
          { value: 'click', labelFa: 'کلیک روی المنت (Click)', labelEn: 'Click Selector' },
          { value: 'fill', labelFa: 'تایپ در فیلد (Type / Fill)', labelEn: 'Type / Fill' },
          { value: 'extract_text', labelFa: 'استخراج متن (Extract Text)', labelEn: 'Extract Text' },
          { value: 'extract_html', labelFa: 'استخراج HTML (Extract HTML)', labelEn: 'Extract HTML' },
          { value: 'screenshot', labelFa: 'اسکرین‌شات (Base64 PNG)', labelEn: 'Screenshot (Base64 PNG)' },
          { value: 'evaluate_js', labelFa: 'اجرای JS در صفحه', labelEn: 'Evaluate JS' },
        ],
      },
      {
        key: 'url',
        type: 'string',
        labelFa: 'آدرس صفحه (URL)',
        labelEn: 'Target URL',
        required: true,
        supportsExpression: true,
        placeholder: 'https://example.com',
        defaultValue: 'https://example.com',
      },
      {
        key: 'selector',
        type: 'string',
        labelFa: 'انتخابگر CSS (اختیاری)',
        labelEn: 'CSS Selector (Optional)',
        supportsExpression: true,
        placeholder: 'h1, .price, input[name="q"]',
        showWhen: { field: 'action', values: ['navigate', 'click', 'fill', 'extract_text', 'extract_html'] },
      },
      {
        key: 'textValue',
        type: 'string',
        labelFa: 'متن برای تایپ',
        labelEn: 'Text to Fill',
        supportsExpression: true,
        showWhen: { field: 'action', values: ['fill'] },
      },
      {
        key: 'script',
        type: 'code',
        language: 'javascript',
        labelFa: 'کد JavaScript داخل صفحه',
        labelEn: 'JavaScript Expression',
        defaultValue: 'document.title',
        showWhen: { field: 'action', values: ['evaluate_js'] },
      },
      {
        key: 'sessionProfile',
        type: 'string',
        labelFa: 'نام پروفایل سشن (ذخیره کوکی در SQLite)',
        labelEn: 'Session Profile Name (SQLite Cookies)',
        placeholder: 'default',
        defaultValue: 'default',
      },
      {
        key: 'persistSession',
        type: 'boolean',
        labelFa: 'ذخیره و بازیابی خودکار سشن / کوکی‌ها',
        labelEn: 'Persist & Reuse Cookies / Storage State',
        defaultValue: true,
      },
      {
        key: 'fullPage',
        type: 'boolean',
        labelFa: 'اسکرین‌شات تمام‌صفحه',
        labelEn: 'Full Page Screenshot',
        defaultValue: false,
        showWhen: { field: 'action', values: ['screenshot'] },
      },
      {
        key: 'timeoutMs',
        type: 'number',
        labelFa: 'حداکثر زمان انتظار (ms)',
        labelEn: 'Timeout (ms)',
        min: 1000,
        max: 60000,
        defaultValue: 20000,
      },
    ],
    defaultConfig: {
      action: 'navigate',
      url: 'https://example.com',
      selector: '',
      textValue: '',
      script: 'document.title',
      sessionProfile: 'default',
      persistSession: true,
      fullPage: false,
      timeoutMs: 20000,
    },
  },
  async execute(config, ctx) {
    const first = ctx.inputItems[0] || {};
    const url = String(ctx.resolveExpression(config.url || '', first, 0)).trim();
    if (!url) throw new Error('Browser Agent URL is required.');

    const action = String(config.action || 'navigate');
    const selector = String(ctx.resolveExpression(config.selector || '', first, 0)).trim();
    const textValue = String(ctx.resolveExpression(config.textValue || '', first, 0));
    const script = String(config.script || 'document.title');
    const profile = String(config.sessionProfile || 'default').trim() || 'default';
    const persistSession = config.persistSession !== false;
    const timeoutMs = Math.max(1000, Math.min(60000, Number(config.timeoutMs || 20000)));
    const sessionKey = `browser_session:${profile}`;

    const pw = await loadPlaywright();

    let browser;
    try {
      browser = await pw.chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `اجرای مرورگر Chromium ناموفق بود. احتمالاً باینری مرورگر نصب نیست (npx playwright install chromium) یا حافظه RAM سرور محدود است. جزئیات: ${msg.slice(0, 180)}`
      );
    }

    try {
      const savedState = persistSession ? kvRepo.get(sessionKey)?.value : undefined;
      const context = await browser.newContext(
        savedState && typeof savedState === 'object' ? { storageState: savedState } : undefined
      );
      const page = await context.newPage();
      const navResp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
      const status = navResp?.status() ?? null;
      if (status !== null) ctx.setMeta({ httpStatus: status });

      if (selector && action === 'navigate') {
        await page.waitForSelector(selector, { timeout: timeoutMs });
      }

      const result: Record<string, unknown> = {
        action,
        url: page.url(),
        title: await page.title(),
        httpStatus: status,
        sessionProfile: profile,
      };

      if (action === 'click') {
        if (!selector) throw new Error('CSS selector is required for click action.');
        await page.click(selector, { timeout: timeoutMs });
        result.clicked = selector;
      } else if (action === 'fill') {
        if (!selector) throw new Error('CSS selector is required for fill action.');
        await page.fill(selector, textValue, { timeout: timeoutMs });
        result.filled = selector;
      } else if (action === 'extract_text') {
        result.text = selector
          ? await page.textContent(selector)
          : await page.textContent('body');
      } else if (action === 'extract_html') {
        result.html = selector ? await page.innerHTML(selector) : await page.content();
      } else if (action === 'screenshot') {
        const buf = await page.screenshot({ fullPage: Boolean(config.fullPage), type: 'png' });
        result.screenshotBase64 = `data:image/png;base64,${buf.toString('base64')}`;
        result.sizeBytes = buf.byteLength;
      } else if (action === 'evaluate_js') {
        result.evaluated = await page.evaluate(script);
      }

      if (persistSession) {
        const nextState = await context.storageState();
        kvRepo.set(sessionKey, nextState);
        result.sessionSaved = true;
      }

      await context.close();
      return { outputs: { main: [result] }, httpStatus: status };
    } finally {
      await browser.close();
    }
  },
};

import * as cheerio from 'cheerio';
import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';

export const webSearchNode: ServerNodeModule = {
  meta: {
    type: 'web_search',
    category: 'network',
    nameFa: 'جستجوی وب',
    nameEn: 'Web Search',
    descriptionFa: 'جستجوی واقعی وب با خروجی ساختاریافته (عنوان، خلاصه و لینک) بدون نیاز به کلید اجباری',
    descriptionEn: 'Real web search returning structured titles, snippets, and URLs (keyless default + optional API key)',
    icon: 'Search',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'نتایج', labelEn: 'Results' }],
    fields: [
      {
        key: 'query',
        type: 'string',
        labelFa: 'عبارت جستجو',
        labelEn: 'Search Query',
        required: true,
        supportsExpression: true,
        placeholder: 'Node.js workflow automation',
        defaultValue: '',
      },
      {
        key: 'maxResults',
        type: 'number',
        labelFa: 'حداکثر تعداد نتیجه',
        labelEn: 'Max Results',
        min: 1,
        max: 20,
        defaultValue: 5,
      },
      {
        key: 'credentialId',
        type: 'credential',
        credentialType: 'api_key',
        labelFa: 'کلید API اختیاری (جستجوی پیشرفته)',
        labelEn: 'Optional Search API Key (Vault)',
      },
    ],
    defaultConfig: {
      query: '',
      maxResults: 5,
    },
  },
  async execute(config, ctx) {
    const first = ctx.inputItems[0] || {};
    const query = String(ctx.resolveExpression(config.query || '', first, 0)).trim();
    if (!query) throw new Error('Search query is required.');
    const maxResults = Math.max(1, Math.min(20, Number(config.maxResults || 5)));

    // Keyless real search via DuckDuckGo HTML endpoint
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        Accept: 'text/html',
      },
    });
    ctx.setMeta({ httpStatus: resp.status });
    if (!resp.ok) {
      throw new Error(`Web search endpoint returned HTTP ${resp.status}`);
    }

    const html = await resp.text();
    const $ = cheerio.load(html);
    const results: WorkflowItem[] = [];

    $('.result').each((_i, el) => {
      if (results.length >= maxResults) return;
      const anchor = $(el).find('.result__a').first();
      const title = anchor.text().trim();
      let href = anchor.attr('href') || '';
      if (href.startsWith('//duckduckgo.com/l/?')) {
        const parsed = new URL(`https:${href}`);
        href = parsed.searchParams.get('uddg') || href;
      }
      const snippet = $(el).find('.result__snippet').text().trim();
      if (title && href) {
        results.push({ title, url: href, snippet, query });
      }
    });

    return { outputs: { main: results }, httpStatus: resp.status };
  },
};

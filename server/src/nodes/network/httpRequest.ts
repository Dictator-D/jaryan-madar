import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { parseKvEntries, safeParseJson } from '../helpers.js';

export const httpRequestNode: ServerNodeModule = {
  meta: {
    type: 'http_request',
    category: 'network',
    nameFa: 'درخواست HTTP / GraphQL',
    nameEn: 'HTTP / GraphQL Request',
    descriptionFa: 'ارسال درخواست واقعی HTTP/REST/GraphQL سمت سرور بدون مشکل CORS با پشتیبانی از احراز هویت رمزنگاری‌شده',
    descriptionEn: 'Server-side HTTP/REST/GraphQL requests with Vault auth, headers, query params, and timeout',
    icon: 'Globe',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'پاسخ', labelEn: 'Response' }],
    fields: [
      {
        key: 'preset',
        type: 'select',
        labelFa: 'الگوی آماده سرویس',
        labelEn: 'Service Preset',
        defaultValue: 'custom',
        options: [
          { value: 'custom', labelFa: 'درخواست سفارشی', labelEn: 'Custom Request' },
          { value: 'json_api', labelFa: 'REST JSON API', labelEn: 'REST JSON API' },
          { value: 'graphql', labelFa: 'GraphQL Query', labelEn: 'GraphQL Query' },
        ],
      },
      {
        key: 'method',
        type: 'select',
        labelFa: 'متد HTTP',
        labelEn: 'Method',
        defaultValue: 'GET',
        options: [
          { value: 'GET', labelFa: 'GET', labelEn: 'GET' },
          { value: 'POST', labelFa: 'POST', labelEn: 'POST' },
          { value: 'PUT', labelFa: 'PUT', labelEn: 'PUT' },
          { value: 'PATCH', labelFa: 'PATCH', labelEn: 'PATCH' },
          { value: 'DELETE', labelFa: 'DELETE', labelEn: 'DELETE' },
        ],
      },
      {
        key: 'url',
        type: 'string',
        labelFa: 'آدرس (URL)',
        labelEn: 'URL',
        placeholder: 'https://jsonplaceholder.typicode.com/todos/1',
        required: true,
        supportsExpression: true,
        defaultValue: 'https://jsonplaceholder.typicode.com/todos/1',
      },
      {
        key: 'authMode',
        type: 'select',
        labelFa: 'روش احراز هویت',
        labelEn: 'Authentication',
        defaultValue: 'none',
        options: [
          { value: 'none', labelFa: 'بدون احراز هویت', labelEn: 'None' },
          { value: 'bearer', labelFa: 'Bearer Token (از گاوصندوق)', labelEn: 'Bearer Token (Vault)' },
          { value: 'api_key', labelFa: 'API Key Header (از گاوصندوق)', labelEn: 'API Key Header (Vault)' },
          { value: 'basic', labelFa: 'Basic Auth (از گاوصندوق)', labelEn: 'Basic Auth (Vault)' },
        ],
      },
      {
        key: 'credentialId',
        type: 'credential',
        labelFa: 'انتخاب کلید از گاوصندوق',
        labelEn: 'Vault Credential',
        showWhen: { field: 'authMode', values: ['bearer', 'api_key', 'basic'] },
      },
      {
        key: 'queryParams',
        type: 'kv',
        labelFa: 'پارامترهای Query',
        labelEn: 'Query Params',
        supportsExpression: true,
        defaultValue: [],
      },
      {
        key: 'headers',
        type: 'kv',
        labelFa: 'هدرهای سفارشی',
        labelEn: 'Headers',
        supportsExpression: true,
        defaultValue: [],
      },
      {
        key: 'bodyType',
        type: 'select',
        labelFa: 'نوع بدنه (Body)',
        labelEn: 'Body Type',
        defaultValue: 'json',
        showWhen: { field: 'method', values: ['POST', 'PUT', 'PATCH'] },
        options: [
          { value: 'json', labelFa: 'JSON', labelEn: 'JSON' },
          { value: 'form', labelFa: 'Form URL-Encoded', labelEn: 'Form URL-Encoded' },
          { value: 'raw', labelFa: 'متن خام (Raw)', labelEn: 'Raw Text' },
        ],
      },
      {
        key: 'body',
        type: 'json',
        language: 'json',
        labelFa: 'محتوای بدنه',
        labelEn: 'Request Body',
        supportsExpression: true,
        defaultValue: '',
        showWhen: { field: 'method', values: ['POST', 'PUT', 'PATCH'] },
      },
      {
        key: 'graphqlQuery',
        type: 'code',
        language: 'text',
        labelFa: 'کوئری GraphQL',
        labelEn: 'GraphQL Query',
        supportsExpression: true,
        defaultValue: '',
        showWhen: { field: 'preset', values: ['graphql'] },
      },
      {
        key: 'timeoutMs',
        type: 'number',
        labelFa: 'مهلت زمانی (ms)',
        labelEn: 'Timeout (ms)',
        min: 500,
        max: 120000,
        defaultValue: 15000,
      },
      {
        key: 'failOnHttpError',
        type: 'boolean',
        labelFa: 'خطا روی کدهای >= 400',
        labelEn: 'Throw on HTTP >= 400',
        defaultValue: true,
      },
    ],
    defaultConfig: {
      preset: 'json_api',
      method: 'GET',
      url: 'https://jsonplaceholder.typicode.com/todos/1',
      authMode: 'none',
      queryParams: [],
      headers: [],
      bodyType: 'json',
      body: '',
      graphqlQuery: '',
      timeoutMs: 15000,
      failOnHttpError: true,
    },
  },
  async execute(config, ctx) {
    const isGraphql = config.preset === 'graphql';
    const method = isGraphql ? 'POST' : String(config.method || 'GET').toUpperCase();
    const timeoutMs = Math.max(500, Math.min(120000, Number(config.timeoutMs || 15000)));
    const failOnHttpError = config.failOnHttpError !== false;
    const authMode = String(config.authMode || 'none');
    const cred = authMode !== 'none' ? ctx.getCredential(String(config.credentialId || '')) : null;

    const sourceItems = ctx.inputItems.length ? ctx.inputItems : [{}];
    const results: WorkflowItem[] = [];
    let lastStatus: number | null = null;

    for (let idx = 0; idx < sourceItems.length; idx++) {
      const item = sourceItems[idx];
      const rawUrl = String(ctx.resolveExpression(config.url || '', item, idx)).trim();
      if (!rawUrl) throw new Error('HTTP Request URL is required.');

      const targetUrl = new URL(rawUrl);
      for (const qp of parseKvEntries(config.queryParams)) {
        const val = String(ctx.resolveExpression(qp.value, item, idx));
        targetUrl.searchParams.set(qp.key, val);
      }

      const headers: Record<string, string> = {
        Accept: 'application/json, text/plain, */*',
      };
      for (const h of parseKvEntries(config.headers)) {
        headers[h.key] = String(ctx.resolveExpression(h.value, item, idx));
      }

      if (cred) {
        if (authMode === 'bearer') {
          const token = cred.secret.token || cred.secret.apiKey || cred.secret.value || '';
          headers.Authorization = `Bearer ${token}`;
        } else if (authMode === 'api_key') {
          const headerName = cred.metadata.headerName || 'X-API-Key';
          const key = cred.secret.apiKey || cred.secret.token || cred.secret.value || '';
          headers[headerName] = key;
        } else if (authMode === 'basic') {
          const user = cred.metadata.username || cred.secret.username || '';
          const pass = cred.secret.password || cred.secret.value || '';
          headers.Authorization = `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}`;
        }
      }

      let bodyData: string | undefined;
      if (isGraphql) {
        headers['Content-Type'] = 'application/json';
        const query = String(ctx.resolveExpression(config.graphqlQuery || '', item, idx));
        const vars = safeParseJson(ctx.resolveExpression(config.body || '{}', item, idx), {});
        bodyData = JSON.stringify({ query, variables: vars });
      } else if (['POST', 'PUT', 'PATCH'].includes(method)) {
        const bodyType = String(config.bodyType || 'json');
        const resolvedBody = ctx.resolveExpression(config.body ?? '', item, idx);
        if (bodyType === 'json') {
          headers['Content-Type'] = headers['Content-Type'] || 'application/json';
          bodyData =
            typeof resolvedBody === 'string' ? resolvedBody : JSON.stringify(resolvedBody);
        } else if (bodyType === 'form') {
          headers['Content-Type'] = 'application/x-www-form-urlencoded';
          const parsedObj = safeParseJson<Record<string, unknown>>(resolvedBody, {});
          const params = new URLSearchParams();
          Object.entries(parsedObj).forEach(([k, v]) => params.set(k, String(v ?? '')));
          bodyData = params.toString();
        } else {
          bodyData = typeof resolvedBody === 'string' ? resolvedBody : JSON.stringify(resolvedBody);
        }
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const onParentAbort = () => controller.abort();
      ctx.getSignal().addEventListener('abort', onParentAbort, { once: true });

      const resp = await fetch(targetUrl.toString(), {
        method,
        headers,
        body: bodyData,
        signal: controller.signal,
      }).finally(() => {
        clearTimeout(timer);
        ctx.getSignal().removeEventListener('abort', onParentAbort);
      });

      lastStatus = resp.status;
      ctx.setMeta({ httpStatus: resp.status });

      const rawText = await resp.text();
      const parsedBody = safeParseJson(rawText, rawText);
      const responseHeaders: Record<string, string> = {};
      resp.headers.forEach((v, k) => {
        responseHeaders[k] = v;
      });

      if (failOnHttpError && resp.status >= 400) {
        throw new Error(`HTTP ${resp.status} ${resp.statusText}: ${rawText.slice(0, 400)}`);
      }

      results.push({
        status: resp.status,
        statusText: resp.statusText,
        ok: resp.ok,
        headers: responseHeaders,
        body: parsedBody,
      });
    }

    return { outputs: { main: results }, httpStatus: lastStatus };
  },
};

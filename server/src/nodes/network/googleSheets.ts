import type { ServerNodeModule, WorkflowItem } from '../../engine/types.js';
import { getValidGoogleAccessToken } from '../../services/googleOAuthService.js';
import { safeParseJson } from '../helpers.js';

export const googleSheetsNode: ServerNodeModule = {
  meta: {
    type: 'google_sheets',
    category: 'network',
    nameFa: 'گوگل شیت',
    nameEn: 'Google Sheets',
    descriptionFa: 'خواندن محدوده، افزودن ردیف، ویرایش سلول‌ها و لیست شیت‌ها با Sheets v4 API',
    descriptionEn: 'Read ranges, append rows, update cells, and list sheets via Sheets v4 API',
    icon: 'Sheet',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'credentialId',
        type: 'credential',
        credentialType: 'google_oauth',
        labelFa: 'حساب گوگل (OAuth2)',
        labelEn: 'Google OAuth2 Credential',
        required: true,
      },
      {
        key: 'operation',
        type: 'select',
        labelFa: 'عملیات',
        labelEn: 'Operation',
        defaultValue: 'read_range',
        options: [
          { value: 'read_range', labelFa: 'خواندن محدوده (Read Range)', labelEn: 'Read Range' },
          { value: 'append_row', labelFa: 'افزودن ردیف (Append)', labelEn: 'Append Row' },
          { value: 'update_range', labelFa: 'ویرایش سلول‌ها (Update)', labelEn: 'Update Range' },
          { value: 'list_sheets', labelFa: 'لیست شیت‌ها', labelEn: 'List Sheets' },
        ],
      },
      {
        key: 'spreadsheetId',
        type: 'string',
        labelFa: 'شناسه فایل (Spreadsheet ID)',
        labelEn: 'Spreadsheet ID',
        required: true,
        supportsExpression: true,
      },
      {
        key: 'range',
        type: 'string',
        labelFa: 'محدوده (مثلاً Sheet1!A1:D20)',
        labelEn: 'Range (e.g. Sheet1!A1:D20)',
        supportsExpression: true,
        defaultValue: 'Sheet1!A1:D20',
        showWhen: { field: 'operation', values: ['read_range', 'append_row', 'update_range'] },
      },
      {
        key: 'valuesJson',
        type: 'json',
        language: 'json',
        labelFa: 'آرایه مقادیر (JSON 2D Array)',
        labelEn: 'Values (JSON 2D Array)',
        supportsExpression: true,
        defaultValue: '[["Ali", "VIP", 1200]]',
        showWhen: { field: 'operation', values: ['append_row', 'update_range'] },
      },
    ],
    defaultConfig: {
      operation: 'read_range',
      spreadsheetId: '',
      range: 'Sheet1!A1:D20',
      valuesJson: '[["Ali", "VIP", 1200]]',
    },
  },
  async execute(config, ctx) {
    const credentialId = String(config.credentialId || '').trim();
    if (!credentialId) throw new Error('Google OAuth2 credential is required for Sheets node.');
    const token = await getValidGoogleAccessToken(credentialId);
    const first = ctx.inputItems[0] || {};
    const spreadsheetId = String(ctx.resolveExpression(config.spreadsheetId || '', first, 0)).trim();
    if (!spreadsheetId) throw new Error('spreadsheetId is required.');

    const op = String(config.operation || 'read_range');
    const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    if (op === 'list_sheets') {
      const resp = await fetch(`${base}?fields=properties.title,sheets.properties`, { headers });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as {
        sheets?: Array<{ properties?: WorkflowItem }>;
        error?: { message?: string };
      };
      if (!resp.ok) throw new Error(data.error?.message || `Sheets API ${resp.status}`);
      return {
        outputs: { main: (data.sheets || []).map((s) => s.properties || {}) },
        httpStatus: resp.status,
      };
    }

    const range = String(ctx.resolveExpression(config.range || 'Sheet1!A1:D20', first, 0)).trim();

    if (op === 'read_range') {
      const resp = await fetch(`${base}/values/${encodeURIComponent(range)}`, { headers });
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as { values?: unknown[][]; error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Sheets API ${resp.status}`);
      return { outputs: { main: [{ range, values: data.values || [] }] }, httpStatus: resp.status };
    }

    const resolvedVals = ctx.resolveExpression(config.valuesJson || '[]', first, 0);
    const values = safeParseJson<unknown[][]>(resolvedVals, []);

    if (op === 'append_row') {
      const resp = await fetch(
        `${base}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ values }),
        }
      );
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as WorkflowItem & { error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Sheets API ${resp.status}`);
      return { outputs: { main: [data] }, httpStatus: resp.status };
    }

    if (op === 'update_range') {
      const resp = await fetch(
        `${base}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          headers,
          body: JSON.stringify({ values }),
        }
      );
      ctx.setMeta({ httpStatus: resp.status });
      const data = (await resp.json()) as WorkflowItem & { error?: { message?: string } };
      if (!resp.ok) throw new Error(data.error?.message || `Sheets API ${resp.status}`);
      return { outputs: { main: [data] }, httpStatus: resp.status };
    }

    throw new Error(`Unsupported Sheets operation: ${op}`);
  },
};

import type { ServerNodeModule } from '../../engine/types.js';
import { kvRepo } from '../../db/repositories/kvRepo.js';
import { safeParseJson } from '../helpers.js';

export const kvStorageNode: ServerNodeModule = {
  meta: {
    type: 'kv_storage',
    category: 'network',
    nameFa: 'حافظه ماندگار (Key-Value)',
    nameEn: 'Persistent Storage (KV)',
    descriptionFa: 'ذخیره و بازیابی ماندگار داده در SQLite برای نگهداری وضعیت بین اجراهای مختلف',
    descriptionEn: 'SQLite-backed Set, Get, Increment, Delete, and List operations across executions',
    icon: 'Database',
    version: 1,
    inputs: [{ id: 'main', labelFa: 'ورودی', labelEn: 'In' }],
    outputs: [{ id: 'main', labelFa: 'خروجی', labelEn: 'Out' }],
    fields: [
      {
        key: 'operation',
        type: 'select',
        labelFa: 'عملیات',
        labelEn: 'Operation',
        defaultValue: 'get',
        options: [
          { value: 'get', labelFa: 'خواندن (Get)', labelEn: 'Get' },
          { value: 'set', labelFa: 'ذخیره (Set)', labelEn: 'Set' },
          { value: 'increment', labelFa: 'افزایش عددی (Increment)', labelEn: 'Increment' },
          { value: 'delete', labelFa: 'حذف (Delete)', labelEn: 'Delete' },
          { value: 'list', labelFa: 'لیست کلیدها (List)', labelEn: 'List' },
        ],
      },
      {
        key: 'key',
        type: 'string',
        labelFa: 'کلید (یا پیشوند در List)',
        labelEn: 'Key (or prefix for List)',
        supportsExpression: true,
        defaultValue: 'counter',
      },
      {
        key: 'value',
        type: 'textarea',
        labelFa: 'مقدار (رشته، JSON یا عبارت)',
        labelEn: 'Value (text, JSON, or expression)',
        supportsExpression: true,
        defaultValue: '',
        showWhen: { field: 'operation', values: ['set'] },
      },
      {
        key: 'delta',
        type: 'number',
        labelFa: 'مقدار افزایش',
        labelEn: 'Increment Delta',
        defaultValue: 1,
        showWhen: { field: 'operation', values: ['increment'] },
      },
    ],
    defaultConfig: {
      operation: 'set',
      key: 'counter',
      value: '1',
      delta: 1,
    },
  },
  async execute(config, ctx) {
    const op = String(config.operation || 'get');
    const first = ctx.inputItems[0] || {};
    const key = String(ctx.resolveExpression(config.key || '', first, 0)).trim();

    if (op === 'list') {
      const entries = kvRepo.list(key);
      return { outputs: { main: entries.map((e) => ({ key: e.key, value: e.value, updatedAt: e.updatedAt })) } };
    }

    if (!key) throw new Error('KV Storage key is required.');

    if (op === 'get') {
      const entry = kvRepo.get(key);
      return {
        outputs: {
          main: [{ key, value: entry?.value ?? null, exists: Boolean(entry), updatedAt: entry?.updatedAt ?? null }],
        },
      };
    }

    if (op === 'set') {
      const resolved = ctx.resolveExpression(config.value ?? '', first, 0);
      const parsed = typeof resolved === 'string' ? safeParseJson(resolved, resolved) : resolved;
      const saved = kvRepo.set(key, parsed);
      return { outputs: { main: [saved as unknown as Record<string, unknown>] } };
    }

    if (op === 'increment') {
      const delta = Number(config.delta ?? 1);
      const saved = kvRepo.increment(key, Number.isFinite(delta) ? delta : 1);
      return { outputs: { main: [saved as unknown as Record<string, unknown>] } };
    }

    if (op === 'delete') {
      const deleted = kvRepo.delete(key);
      return { outputs: { main: [{ key, deleted }] } };
    }

    throw new Error(`Unsupported KV operation: ${op}`);
  },
};

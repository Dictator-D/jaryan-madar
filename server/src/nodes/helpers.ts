import { getByPath } from '../engine/expressionResolver.js';
import type { WorkflowItem } from '../engine/types.js';

export interface ConditionRule {
  field: string;
  operator:
    | 'equals'
    | 'notEquals'
    | 'contains'
    | 'notContains'
    | 'greaterThan'
    | 'lessThan'
    | 'greaterOrEqual'
    | 'lessOrEqual'
    | 'regex'
    | 'isEmpty'
    | 'isNotEmpty';
  value?: string;
}

export function evaluateRule(
  item: WorkflowItem,
  rule: ConditionRule,
  resolve: (v: string) => unknown
): boolean {
  const fieldRaw = rule.field?.trim() || '';
  const leftVal = fieldRaw.includes('{{')
    ? resolve(fieldRaw)
    : getByPath(item, fieldRaw);
  const rightVal =
    typeof rule.value === 'string' ? resolve(rule.value) : rule.value;

  const leftStr = leftVal === undefined || leftVal === null ? '' : String(leftVal);
  const rightStr = rightVal === undefined || rightVal === null ? '' : String(rightVal);

  switch (rule.operator) {
    case 'equals':
      return leftStr === rightStr || (Number.isFinite(Number(leftVal)) && Number.isFinite(Number(rightVal)) && leftStr !== '' && rightStr !== '' && Number(leftVal) === Number(rightVal));
    case 'notEquals':
      return leftStr !== rightStr;
    case 'contains':
      return leftStr.toLowerCase().includes(rightStr.toLowerCase());
    case 'notContains':
      return !leftStr.toLowerCase().includes(rightStr.toLowerCase());
    case 'greaterThan':
      return Number(leftVal) > Number(rightVal);
    case 'lessThan':
      return Number(leftVal) < Number(rightVal);
    case 'greaterOrEqual':
      return Number(leftVal) >= Number(rightVal);
    case 'lessOrEqual':
      return Number(leftVal) <= Number(rightVal);
    case 'regex':
      try {
        return new RegExp(rightStr, 'i').test(leftStr);
      } catch {
        return false;
      }
    case 'isEmpty':
      return (
        leftVal === undefined ||
        leftVal === null ||
        leftStr.trim() === '' ||
        (Array.isArray(leftVal) && leftVal.length === 0)
      );
    case 'isNotEmpty':
      return !(
        leftVal === undefined ||
        leftVal === null ||
        leftStr.trim() === '' ||
        (Array.isArray(leftVal) && leftVal.length === 0)
      );
    default:
      return false;
  }
}

export function evaluateRuleGroup(
  item: WorkflowItem,
  rules: ConditionRule[],
  combinator: 'AND' | 'OR',
  resolve: (v: string) => unknown
): boolean {
  if (!Array.isArray(rules) || rules.length === 0) return true;
  if (combinator === 'OR') {
    return rules.some((r) => evaluateRule(item, r, resolve));
  }
  return rules.every((r) => evaluateRule(item, r, resolve));
}

export function safeParseJson<T = unknown>(input: unknown, fallback: T): T {
  if (input === undefined || input === null) return fallback;
  if (typeof input !== 'string') return input as T;
  const trimmed = input.trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return fallback;
  }
}

export function parseKvEntries(raw: unknown): Array<{ key: string; value: string }> {
  if (Array.isArray(raw)) {
    return raw
      .filter((x) => x && typeof x === 'object' && 'key' in x)
      .map((x) => ({
        key: String((x as Record<string, unknown>).key ?? ''),
        value: String((x as Record<string, unknown>).value ?? ''),
      }))
      .filter((x) => x.key.trim().length > 0);
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw as Record<string, unknown>).map(([key, value]) => ({
      key,
      value: value === undefined || value === null ? '' : String(value),
    }));
  }
  return [];
}

/** Gregorian to Jalali (Solar Hijri / Persian) calendar conversion */
export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

export function formatDateInTz(date: Date, timeZone: string, calendar: 'gregorian' | 'jalali'): string {
  try {
    if (calendar === 'jalali') {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).formatToParts(date);
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      const [jy, jm, jd] = gregorianToJalali(Number(map.year), Number(map.month), Number(map.day));
      const pad = (n: number) => String(n).padStart(2, '0');
      const hh = map.hour === '24' ? '00' : map.hour;
      return `${jy}/${pad(jm)}/${pad(jd)} ${hh}:${map.minute}:${map.second}`;
    }
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
      .format(date)
      .replace(', ', ' ');
  } catch {
    return date.toISOString();
  }
}

export function csvEscape(value: unknown): string {
  const s = value === undefined || value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function parseCsv(text: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || (ch === '\r' && next === '\n')) {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      if (ch === '\r') i++;
    } else if (ch !== '\r') {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  if (rows.length === 0) return [];
  const headers = rows[0].map((h, idx) => h.trim() || `col_${idx + 1}`);
  return rows
    .slice(1)
    .filter((r) => r.some((c) => c.trim().length > 0))
    .map((r) => {
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => {
        obj[h] = r[i] ?? '';
      });
      return obj;
    });
}

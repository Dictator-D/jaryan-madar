import type { WorkflowItem } from './types.js';

export function getByPath(obj: unknown, rawPath: string): unknown {
  if (obj === null || obj === undefined) return undefined;
  const cleaned = rawPath.trim().replace(/\[(\d+)\]/g, '.$1');
  if (!cleaned) return obj;
  const parts = cleaned.split('.').filter(Boolean);
  let cur: unknown = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined) return undefined;
    if (typeof cur === 'object') {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

export interface ResolverContext {
  json: WorkflowItem;
  itemIndex: number;
  nodeOutputsByName: Map<string, WorkflowItem[]>;
  nowIso: string;
}

function evaluateToken(expr: string, ctx: ResolverContext): unknown {
  const trimmed = expr.trim();

  if (trimmed === '$json') return ctx.json;
  if (trimmed.startsWith('$json.')) {
    return getByPath(ctx.json, trimmed.slice(6));
  }
  if (trimmed === '$itemIndex') return ctx.itemIndex;
  if (trimmed === '$now') return ctx.nowIso;

  // Match $node["NodeName"].json.field or $node['NodeName'].json.field or $node["NodeName"].first().json.field
  const nodeMatch = trimmed.match(
    /^\$node\[(?:"([^"]+)"|'([^']+)')\](?:\.first\(\)|\.item)?\.json(?:\.(.+))?$/
  );
  if (nodeMatch) {
    const nodeName = nodeMatch[1] || nodeMatch[2];
    const subPath = nodeMatch[3] || '';
    const items = ctx.nodeOutputsByName.get(nodeName);
    const first = items && items.length > 0 ? items[0] : undefined;
    if (!first) return undefined;
    return subPath ? getByPath(first, subPath) : first;
  }

  // Fallback shorthand: $node["NodeName"].all()
  const nodeAllMatch = trimmed.match(/^\$node\[(?:"([^"]+)"|'([^']+)')\]\.all\(\)$/);
  if (nodeAllMatch) {
    const nodeName = nodeAllMatch[1] || nodeAllMatch[2];
    return ctx.nodeOutputsByName.get(nodeName) ?? [];
  }

  // Match $json["field with spaces"]
  const bracketJson = trimmed.match(/^\$json\[(?:"([^"]+)"|'([^']+)')\](.*)$/);
  if (bracketJson) {
    const key = bracketJson[1] || bracketJson[2];
    const rest = bracketJson[3]?.startsWith('.') ? bracketJson[3].slice(1) : bracketJson[3] || '';
    const base = ctx.json[key];
    return rest ? getByPath(base, rest) : base;
  }

  // Date/string helpers: $now.slice(0,10) etc. limited safe operations
  if (/^\$json\.[a-zA-Z0-9_.\[\]]+$/.test(trimmed)) {
    return getByPath(ctx.json, trimmed.slice(6));
  }

  // Plain field fallback if written like {{field}}? Only if simple path exists in $json
  if (/^[a-zA-Z_][a-zA-Z0-9_.]*$/.test(trimmed)) {
    return getByPath(ctx.json, trimmed);
  }

  return undefined;
}

export function resolveStringExpression(template: string, ctx: ResolverContext): unknown {
  if (!template.includes('{{')) return template;

  // If the entire string is a single {{ ... }} expression, preserve its native type (object/number/boolean/array)
  const exactMatch = template.match(/^\{\{([^{}]+)\}\}$/);
  if (exactMatch) {
    const val = evaluateToken(exactMatch[1], ctx);
    return val === undefined ? '' : val;
  }

  return template.replace(/\{\{([^{}]+)\}\}/g, (_full, inner: string) => {
    const val = evaluateToken(inner, ctx);
    if (val === undefined || val === null) return '';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  });
}

export function resolveDeep<T>(value: T, ctx: ResolverContext): T {
  if (typeof value === 'string') {
    return resolveStringExpression(value, ctx) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveDeep(item, ctx)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = resolveDeep(v, ctx);
    }
    return out as T;
  }
  return value;
}

export function resolveTemplateString(template: string, ctx: ResolverContext): string {
  const val = resolveStringExpression(template, ctx);
  if (val === undefined || val === null) return '';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

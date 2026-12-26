const SENSITIVE_KEY_PATTERN =
  /(authorization|api[-_]?key|secret|token|password|passwd|cookie|x[-_]?api[-_]?key|smtp[-_]?pass|private[-_]?key|credential)/i;

const BEARER_PATTERN = /(Bearer\s+)[A-Za-z0-9._~+/=-]{6,}/gi;
const GENERIC_KEY_VALUE_PATTERN = /(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{16,}|ghp_[0-9A-Za-z]{20,})/g;

export function scrubString(input: string, extraSecrets: string[] = []): string {
  let out = input
    .replace(BEARER_PATTERN, '$1[REDACTED]')
    .replace(GENERIC_KEY_VALUE_PATTERN, '[REDACTED]');

  for (const secret of extraSecrets) {
    if (secret && secret.length >= 6) {
      out = out.split(secret).join('[REDACTED]');
    }
  }
  return out;
}

export function scrubValue(value: unknown, extraSecrets: string[] = [], depth = 0): unknown {
  if (depth > 12) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    return scrubString(value, extraSecrets);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, extraSecrets, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k) && typeof v === 'string' && v.length > 0) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = scrubValue(v, extraSecrets, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function stripWorkflowSecretsForExport<
  T extends { nodes: Array<{ data: { config: Record<string, unknown> } }> }
>(workflow: T): T {
  const cloned = structuredClone(workflow);
  for (const node of cloned.nodes) {
    const cfg = node.data?.config;
    if (!cfg || typeof cfg !== 'object') continue;
    for (const key of Object.keys(cfg)) {
      if (SENSITIVE_KEY_PATTERN.test(key) && key !== 'credentialId') {
        cfg[key] = '';
      }
      if (key === 'headers' && cfg.headers && typeof cfg.headers === 'object') {
        const hdrs = cfg.headers as Record<string, unknown>;
        for (const hk of Object.keys(hdrs)) {
          if (SENSITIVE_KEY_PATTERN.test(hk)) {
            hdrs[hk] = '';
          }
        }
      }
    }
    // Scrub inline secrets but preserve credentialId? Wait: credentialId is just a local UUID reference, strip raw secret fields.
    if (typeof cfg.secretHeaderValue === 'string') {
      cfg.secretHeaderValue = '';
    }
    if (typeof cfg.customApiKey === 'string') {
      cfg.customApiKey = '';
    }
  }
  return cloned;
}

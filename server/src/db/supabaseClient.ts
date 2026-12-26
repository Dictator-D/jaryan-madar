/**
 * Minimal zero-dependency Supabase PostgREST adapter.
 * Activated strictly when BOTH SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set.
 * Falls back cleanly to local SQLite otherwise.
 */
export interface SupabaseRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  table: string;
  query?: Record<string, string>;
  body?: unknown;
  prefer?: string;
}

export function getSupabaseEnv(): { url: string; serviceRoleKey: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '') || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  if (!url || !serviceRoleKey) return null;
  return { url, serviceRoleKey };
}

export function isSupabaseEnabled(): boolean {
  return Boolean(getSupabaseEnv());
}

export async function supabaseRequest<T = unknown>(opts: SupabaseRequestOptions): Promise<T> {
  const env = getSupabaseEnv();
  if (!env) {
    throw new Error('Supabase is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY).');
  }
  const url = new URL(`${env.url}/rest/v1/${opts.table}`);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      url.searchParams.set(k, v);
    }
  }

  const headers: Record<string, string> = {
    apikey: env.serviceRoleKey,
    Authorization: `Bearer ${env.serviceRoleKey}`,
    'Content-Type': 'application/json',
  };
  if (opts.prefer) {
    headers.Prefer = opts.prefer;
  }

  const resp = await fetch(url.toString(), {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Supabase ${opts.table} HTTP ${resp.status}: ${errText.slice(0, 200)}`);
  }

  const text = await resp.text();
  return (text ? JSON.parse(text) : null) as T;
}

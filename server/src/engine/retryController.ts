import type { NodeErrorConfig } from '@jaryan-madar/shared';
import { DEFAULT_ERROR_CONFIG } from './types.js';

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, Math.max(0, ms));
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        return reject(new Error('Execution aborted'));
      }
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new Error('Execution aborted'));
        },
        { once: true }
      );
    }
  });
}

export interface RetryOutcome<T> {
  ok: boolean;
  value?: T;
  error?: Error;
  attempts: number;
}

export async function runWithRetry<T>(
  fn: (attempt: number) => Promise<T>,
  errorConfig: Partial<NodeErrorConfig> | undefined,
  signal?: AbortSignal,
  onRetryAttempt?: (attempt: number, err: Error) => void
): Promise<RetryOutcome<T>> {
  const cfg: NodeErrorConfig = {
    mode: errorConfig?.mode ?? DEFAULT_ERROR_CONFIG.mode,
    maxRetries: Math.max(0, Math.min(10, Number(errorConfig?.maxRetries ?? 0))),
    retryDelayMs: Math.max(50, Math.min(30000, Number(errorConfig?.retryDelayMs ?? 500))),
  };

  let lastError: Error = new Error('Unknown error');
  const maxAttempts = cfg.maxRetries + 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const value = await fn(attempt);
      return { ok: true, value, attempts: attempt };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < maxAttempts) {
        onRetryAttempt?.(attempt + 1, lastError);
        await sleep(cfg.retryDelayMs, signal);
      }
    }
  }

  return { ok: false, error: lastError, attempts: maxAttempts };
}

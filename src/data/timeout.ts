import { dataError, isRetryableDataError, classifyDataFailure } from './errors.ts';
import type { DataAccessError, DataErrorOptions } from './errors.ts';
import type { Result } from '../shared/result.ts';
import { failure } from '../shared/result.ts';
import type { DataAccessConfig } from '../shared/types.ts';

export interface TimeoutHandle<T> {
  promise: Promise<T>;
  cancel: () => void;
}

export function withTimeout<T>(
  action: () => Promise<T>,
  timeoutMs: number,
  options: DataErrorOptions = {},
): TimeoutHandle<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settled = false;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(dataError('DATA_TIMEOUT', `Operation timed out after ${timeoutMs}ms`, {
        ...options,
        retryable: true,
      }));
    }, timeoutMs);
  });

  const workPromise = (async () => {
    try {
      const value = await action();
      if (settled) {
        return dataError('DATA_TIMEOUT', `Operation timed out after ${timeoutMs}ms`, {
          ...options,
          retryable: true,
        });
      }
      settled = true;
      return value;
    } catch (error) {
      if (settled) throw dataError('DATA_TIMEOUT', `Operation timed out after ${timeoutMs}ms`, options);
      settled = true;
      throw error;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  })();

  return {
    promise: Promise.race([workPromise, timeoutPromise]),
    cancel: () => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}

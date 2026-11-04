import { dataError, classifyDataFailure, toDataError } from './errors.ts';
import type { DataAccessError } from './errors.ts';
import { runWithTimeout, retryDataOperation } from './timeout.ts';
import { ok, failure, type Result } from '../shared/result.ts';
import { toAppError } from '../shared/errors.ts';
import type { DataAccessConfig } from '../shared/types.ts';

export interface CacheEntry<T> {
  value: T;
  storedAt: number;
  version: number;
}

export interface CacheEnvelope<T> {
  format: 'gnct-cache/v1';
  key: string;
  entry: CacheEntry<T>;
}

export interface CacheBackend {
  get(key: string): Promise<string | undefined>;
  set(key: string, serialized: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface CacheStoreOptions {
  config?: DataAccessConfig;
  clock?: () => number;
  now?: () => number;
  logger?: { warn(message: string, meta?: Record<string, unknown>): void };
}

export function serializeCacheEntry<T>(
  key: string,
  value: T,
  config: Pick<DataAccessConfig, 'maxPayloadBytes'>,
  now: number = Date.now(),
): Result<string> {
  const envelope: CacheEnvelope<T> = {
    format: 'gnct-cache/v1',
    key,
    entry: { value, storedAt: now, version: 1 },
  };
  let serialized: string;
  try {
    serialized = JSON.stringify(envelope);
  } catch (error) {
    return failure(dataError('DATA_CORRUPTED', `Cannot serialize cache entry "${key}": ${toAppError(error).message}`, {
      operation: 'cache.serialize',
      key,
      cause: error,
    }));
  }
  if (Buffer.byteLength(serialized, 'utf8') > config.maxPayloadBytes) {
    return failure(
      dataError(
        'DATA_UNAVAILABLE',
        `Cache payload for "${key}" exceeds ${config.maxPayloadBytes} bytes`,
        { operation: 'cache.serialize', key, retryable: false },
      ),
    );
  }
  return ok(serialized);
}

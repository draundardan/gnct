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

export function parseCacheEntry<T>(
  serialized: string,
  key: string,
): Result<CacheEntry<T>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch (error) {
    return failure(
      dataError('DATA_CORRUPTED', `Corrupted cache payload for "${key}": invalid JSON`, {
        operation: 'cache.deserialize',
        key,
        retryable: false,
        cause: error,
      }),
    );
  }
  if (!isCacheEnvelope(parsed) || parsed.key !== key) {
    return failure(
      dataError('DATA_CORRUPTED', `Corrupted cache envelope for "${key}"`, {
        operation: 'cache.deserialize',
        key,
        retryable: false,
      }),
    );
  }
  const entry = parsed.entry;
  if (
    typeof entry.storedAt !== 'number' || !Number.isFinite(entry.storedAt)
    || entry.storedAt < 0
    || typeof entry.version !== 'number' || !Number.isInteger(entry.version)
    || entry.version < 1
  ) {
    return failure(
      dataError('DATA_CORRUPTED', `Corrupted cache metadata for "${key}"`, {
        operation: 'cache.deserialize',
        key,
        retryable: false,
      }),
    );
  }
  return ok({ value: entry.value as T, storedAt: entry.storedAt, version: entry.version });
}

function isCacheEnvelope(value: unknown): value is CacheEnvelope<unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.format !== 'gnct-cache/v1' || typeof candidate.key !== 'string') return false;
  const entry = candidate.entry;
  return typeof entry === 'object' && entry !== null && !Array.isArray(entry)
    && 'value' in entry && 'storedAt' in entry && 'version' in entry;
}


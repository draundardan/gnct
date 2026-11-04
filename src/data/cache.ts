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

export class CacheStore {
  private readonly backend: CacheBackend;
  private readonly config: DataAccessConfig;
  private readonly clock: () => number;
  private readonly logger?: CacheStoreOptions['logger'];

  constructor(backend: CacheBackend, options: CacheStoreOptions = {}) {
    this.backend = backend;
    this.config = options.config ?? {
      timeoutMs: 5_000,
      retries: 0,
      retryDelayMs: 0,
      maxPayloadBytes: 2 * 1024 * 1024,
      degradation: 'fail-fast',
      cacheEnabled: true,
    };
    this.clock = options.clock ?? (() => Date.now());
    this.logger = options.logger;
  }

  async get<T>(key: string): Promise<Result<CacheEntry<T> | undefined>> {
    if (!this.config.cacheEnabled) return ok(undefined);
    const check = validateKey(key);
    if (!check.ok) return check;

    const raw = await runWithTimeout('cache.get', () => this.backend.get(key), this.config, key);
    if (!raw.ok) return this.degrade('cache.get', raw.error, undefined);
    if (raw.value === undefined) return ok(undefined);

    const parsed = parseCacheEntry<T>(raw.value, key);
    if (!parsed.ok) {
      await this.invalidate(key);
      return this.degrade('cache.get', parsed.error, undefined);
    }
    return ok(parsed.value);
  }

  async set<T>(key: string, value: T): Promise<Result<void>> {
    if (!this.config.cacheEnabled) return ok(undefined);
    const check = validateKey(key);
    if (!check.ok) return check;

    const serialized = serializeCacheEntry(key, value, this.config, this.clock());
    if (!serialized.ok) return this.degrade('cache.set', serialized.error, undefined);

    const written = await runWithTimeout(
      'cache.set',
      () => this.backend.set(key, serialized.value),
      this.config,
      key,
    );
    if (!written.ok) return this.degrade('cache.set', written.error, undefined);
    return ok(undefined);
  }

  async delete(key: string): Promise<Result<void>> {
    const check = validateKey(key);
    if (!check.ok) return check;
    const removed = await runWithTimeout('cache.delete', () => this.backend.delete(key), this.config, key);
    if (!removed.ok) return this.degrade('cache.delete', removed.error, undefined);
    return ok(undefined);
  }

  async invalidate(key: string): Promise<void> {
    try {
      await runWithTimeout('cache.invalidate', () => this.backend.delete(key), this.config, key);
    } catch {
      // Best-effort cleanup of a corrupted entry; original error is preserved.
    }
  }

  private degrade<T>(
    operation: string,
    error: DataAccessError,
    fallback: T,
  ): Result<T> {
    const degraded = this.config.degradation !== 'fail-fast';
    this.logger?.warn(`[${error.code}] ${error.message}`, {
      operation,
      key: error.key,
      degraded,
    });
    if (!degraded) {
      return failure(error.withContext({ degraded: false }));
    }
    return ok(fallback);
  }
}

export function validateKey(key: string): Result<string> {
  if (typeof key !== 'string' || key.trim().length === 0) {
    return failure(dataError('INVALID_INPUT', 'Cache key must be a non-empty string', {
      operation: 'cache.key',
      retryable: false,
    }));
  }
  return ok(key);
}

export async function readThroughCache<T>(
  key: string,
  loader: () => Promise<T>,
  cache: CacheStore,
  config: DataAccessConfig,
): Promise<Result<T>> {
  const check = validateKey(key);
  if (!check.ok) return check;

  if (config.cacheEnabled) {
    const cached = await cache.get<T>(key);
    if (cached.ok && cached.value !== undefined) {
      return ok(cached.value.value);
    }
    if (!cached.ok && config.degradation === 'fail-fast') {
      return failure(classifyDataFailure(cached.error, { operation: 'cache.get', key }));
    }
  }

  const loaded = await retryDataOperation('backend.load', loader, config, { key });
  if (!loaded.ok) return loaded;

  if (config.cacheEnabled) {
    const stored = await cache.set(key, loaded.value);
    if (!stored.ok && config.degradation === 'fail-fast') {
      return failure(toDataError(stored.error, 'CACHE_ERROR', { operation: 'cache.set', key }));
    }
  }
  return ok(loaded.value);
}

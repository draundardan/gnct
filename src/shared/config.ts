import {
  CONFIG_LIMITS,
  DEGRADATION_MODES,
  DEFAULT_ADAPTER_CONFIG,
  DEFAULT_CONFIG,
  DEFAULT_DATA_CONFIG,
  DEFAULT_RUNTIME_CONFIG,
  INTEGRATION_LIMITS,
  RUNTIME_LIMITS,
} from './constants.ts';
import { AppError } from './errors.ts';
import { err, ok, type Result } from './result.ts';
import { assertSafeInteger, stripUndefined } from './utils.ts';
import type {
  AdapterConfig,
  AppConfig,
  DataAccessConfig,
  DegradationMode,
  RuntimeConfig,
} from './types.ts';

export {
  DEFAULT_ADAPTER_CONFIG,
  DEFAULT_CONFIG,
  DEFAULT_DATA_CONFIG,
  DEFAULT_RUNTIME_CONFIG,
} from './constants.ts';

export interface ConfigOverrides {
  rootDir?: string;
  batchSize?: number;
  maxFileBytes?: number;
  maxSourceUrls?: number;
  strict?: boolean;
  respectHiddenDirectories?: boolean;
}

export interface DataConfigOverrides {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
  maxPayloadBytes?: number;
  degradation?: DegradationMode;
  cacheEnabled?: boolean;
}

export function validateConfig(config: AppConfig): Result<AppConfig> {
  if (typeof config.rootDir !== 'string' || config.rootDir.trim().length === 0) {
    return err('INVALID_CONFIG', 'rootDir must be a non-empty string');
  }
  try {
    assertSafeInteger(config.batchSize, 'batchSize', CONFIG_LIMITS.batchSize.min, CONFIG_LIMITS.batchSize.max);
    assertSafeInteger(
      config.maxFileBytes,
      'maxFileBytes',
      CONFIG_LIMITS.maxFileBytes.min,
      CONFIG_LIMITS.maxFileBytes.max,
    );
    assertSafeInteger(
      config.maxSourceUrls,
      'maxSourceUrls',
      CONFIG_LIMITS.maxSourceUrls.min,
      CONFIG_LIMITS.maxSourceUrls.max,
    );
  } catch (error) {
    return {
      ok: false,
      error: error instanceof AppError ? error : new AppError('INVALID_CONFIG', String(error), error),
    };
  }
  if (typeof config.strict !== 'boolean' || typeof config.respectHiddenDirectories !== 'boolean') {
    return err('INVALID_CONFIG', 'strict and respectHiddenDirectories must be booleans');
  }
  return ok({ ...config, rootDir: config.rootDir.trim() });
}

export function loadConfig(overrides: ConfigOverrides = {}): Result<AppConfig> {
  return validateConfig({ ...DEFAULT_CONFIG, ...stripUndefined(overrides) });
}

export function validateDataConfig(config: DataAccessConfig): Result<DataAccessConfig> {
  const numericFields: Array<[keyof DataAccessConfig, number]> = [
    ['timeoutMs', CONFIG_LIMITS.timeoutMs.max],
    ['retries', CONFIG_LIMITS.retries.max],
    ['retryDelayMs', CONFIG_LIMITS.retryDelayMs.max],
    ['maxPayloadBytes', CONFIG_LIMITS.maxPayloadBytes.max],
  ];
  for (const [key, max] of numericFields) {
    const limits = CONFIG_LIMITS[key as keyof typeof CONFIG_LIMITS];
    try {
      assertSafeInteger(config[key] as number, key, limits.min, Math.min(max, limits.max));
    } catch (error) {
      return {
        ok: false,
        error: error instanceof AppError
          ? error.withContext({ layer: 'data' })
          : new AppError('INVALID_CONFIG', String(error), error),
      };
    }
  }
  if (!DEGRADATION_MODES.includes(config.degradation)) {
    return err('INVALID_CONFIG', `degradation must be one of: ${DEGRADATION_MODES.join(', ')}`, {
      context: { layer: 'data', field: 'degradation', value: config.degradation },
    });
  }
  if (typeof config.cacheEnabled !== 'boolean') {
    return err('INVALID_CONFIG', 'cacheEnabled must be a boolean', {
      context: { layer: 'data', field: 'cacheEnabled' },
    });
  }
  return ok({ ...config });
}

export function loadDataConfig(overrides: DataConfigOverrides = {}): Result<DataAccessConfig> {
  return validateDataConfig({ ...DEFAULT_DATA_CONFIG, ...stripUndefined(overrides) });
}

export function parseIntegerOption(raw: string | undefined, label: string): Result<number> {
  if (raw === undefined || raw.trim() === '') {
    return err('INVALID_CONFIG', `${label} requires a numeric value`);
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return err('INVALID_CONFIG', `${label} must be a non-negative integer, received "${raw}"`);
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    return err('INVALID_CONFIG', `${label} exceeds the safe integer range`);
  }
  return ok(parsed);
}

export function parseBooleanOption(raw: string | undefined, label: string): Result<boolean> {
  if (raw === undefined) return err('INVALID_CONFIG', `${label} requires a boolean value`);
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return ok(true);
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return ok(false);
  return err('INVALID_CONFIG', `${label} must be true/false, received "${raw}"`);
}

export function resolveConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  overrides: ConfigOverrides = {},
): Result<AppConfig> {
  const envOverrides: ConfigOverrides = {};
  if (env.GNCT_ROOT_DIR !== undefined) envOverrides.rootDir = env.GNCT_ROOT_DIR;

  const integerEnv: Array<[string | undefined, keyof ConfigOverrides]> = [
    [env.GNCT_BATCH_SIZE, 'batchSize'],
    [env.GNCT_MAX_FILE_BYTES, 'maxFileBytes'],
    [env.GNCT_MAX_SOURCE_URLS, 'maxSourceUrls'],
  ];
  for (const [raw, key] of integerEnv) {
    if (raw === undefined) continue;
    const label = `GNCT_${String(key).replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase()}`;
    const parsed = parseIntegerOption(raw, label);
    if (!parsed.ok) return parsed;
    (envOverrides as Record<string, unknown>)[key] = parsed.value;
  }
  if (env.GNCT_STRICT !== undefined) {
    const parsed = parseBooleanOption(env.GNCT_STRICT, 'GNCT_STRICT');
    if (!parsed.ok) return parsed;
    envOverrides.strict = parsed.value;
  }

  return loadConfig({ ...envOverrides, ...stripUndefined(overrides) });
}

const DATA_ENV_KEYS: ReadonlyArray<[string, keyof DataConfigOverrides]> = [
  ['GNCT_DATA_TIMEOUT_MS', 'timeoutMs'],
  ['GNCT_DATA_RETRIES', 'retries'],
  ['GNCT_DATA_RETRY_DELAY_MS', 'retryDelayMs'],
  ['GNCT_DATA_MAX_PAYLOAD_BYTES', 'maxPayloadBytes'],
];

export function resolveDataConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  overrides: DataConfigOverrides = {},
): Result<DataAccessConfig> {
  const dataOverrides: DataConfigOverrides = {};
  for (const [envKey, key] of DATA_ENV_KEYS) {
    const raw = env[envKey];
    if (raw === undefined) continue;
    const parsed = parseIntegerOption(raw, envKey);
    if (!parsed.ok) return parsed;
    dataOverrides[key] = parsed.value;
  }
  if (env.GNCT_DATA_DEGRADATION !== undefined) {
    const parsed = requireDegradationMode(env.GNCT_DATA_DEGRADATION);
    if (!parsed.ok) return parsed;
    dataOverrides.degradation = parsed.value;
  }
  if (env.GNCT_DATA_CACHE_ENABLED !== undefined) {
    const parsed = parseBooleanOption(env.GNCT_DATA_CACHE_ENABLED, 'GNCT_DATA_CACHE_ENABLED');
    if (!parsed.ok) return parsed;
    dataOverrides.cacheEnabled = parsed.value;
  }
  return loadDataConfig({ ...dataOverrides, ...stripUndefined(overrides) });
}

function requireDegradationMode(raw: string): Result<DegradationMode> {
  const value = raw.trim();
  if (DEGRADATION_MODES.includes(value as DegradationMode)) {
    return ok(value as DegradationMode);
  }
  return err('INVALID_CONFIG', `GNCT_DATA_DEGRADATION must be one of: ${DEGRADATION_MODES.join(', ')}`, {
    context: { field: 'degradation', value: raw },
  });
}

export interface AdapterConfigOverrides {
  timeoutMs?: number;
  retry?: Partial<AdapterConfig['retry']>;
  circuitBreaker?: Partial<AdapterConfig['circuitBreaker']>;
  maxConcurrency?: number;
  enabled?: boolean;
}

export interface RuntimeConfigOverrides {
  shutdownTimeoutMs?: number;
  stageTimeoutMs?: number;
  failFast?: boolean;
  continueOnError?: boolean;
  adapter?: AdapterConfigOverrides;
}

function assertBoundedInteger(
  value: unknown,
  field: string,
  bounds: { min: number; max: number },
  layer: string,
): Result<number> {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    return err('INVALID_CONFIG', `${field} must be a safe integer`, {
      context: { layer, field, value: String(value) },
    });
  }
  try {
    assertSafeInteger(value, field, bounds.min, bounds.max);
  } catch (error) {
    return err('INVALID_CONFIG', error instanceof Error ? error.message : String(error), {
      context: { layer, field },
      cause: error,
    });
  }
  return ok(value);
}

export function validateAdapterConfig(config: AdapterConfig): Result<AdapterConfig> {
  const numeric: Array<[string, unknown, { min: number; max: number }]> = [
    ['timeoutMs', config.timeoutMs, INTEGRATION_LIMITS.timeoutMs],
    ['retry.maxRetries', config.retry.maxRetries, INTEGRATION_LIMITS.maxRetries],
    ['retry.baseDelayMs', config.retry.baseDelayMs, INTEGRATION_LIMITS.baseDelayMs],
    ['retry.maxDelayMs', config.retry.maxDelayMs, INTEGRATION_LIMITS.maxDelayMs],
    ['circuitBreaker.failureThreshold', config.circuitBreaker.failureThreshold, INTEGRATION_LIMITS.failureThreshold],
    ['circuitBreaker.successThreshold', config.circuitBreaker.successThreshold, INTEGRATION_LIMITS.successThreshold],
    ['circuitBreaker.resetTimeoutMs', config.circuitBreaker.resetTimeoutMs, INTEGRATION_LIMITS.resetTimeoutMs],
    ['circuitBreaker.halfOpenMaxCalls', config.circuitBreaker.halfOpenMaxCalls, INTEGRATION_LIMITS.halfOpenMaxCalls],
    ['maxConcurrency', config.maxConcurrency, INTEGRATION_LIMITS.maxConcurrency],
  ];
  for (const [field, value, bounds] of numeric) {
    const checked = assertBoundedInteger(value, field, bounds, 'integrations');
    if (!checked.ok) return checked;
  }
  if (typeof config.retry.jitter !== 'number' || !Number.isFinite(config.retry.jitter)
    || config.retry.jitter < INTEGRATION_LIMITS.jitter.min
    || config.retry.jitter > INTEGRATION_LIMITS.jitter.max) {
    return err('INVALID_CONFIG', 'retry.jitter must be a number between 0 and 1', {
      context: { layer: 'integrations', field: 'retry.jitter', value: String(config.retry.jitter) },
    });
  }
  if (typeof config.enabled !== 'boolean') {
    return err('INVALID_CONFIG', 'enabled must be a boolean', {
      context: { layer: 'integrations', field: 'enabled' },
    });
  }
  return ok({
    ...config,
    retry: { ...config.retry },
    circuitBreaker: { ...config.circuitBreaker },
  });
}

export function loadAdapterConfig(overrides: AdapterConfigOverrides = {}): Result<AdapterConfig> {
  const merged: AdapterConfig = {
    ...DEFAULT_ADAPTER_CONFIG,
    ...stripUndefined(overrides),
    retry: { ...DEFAULT_ADAPTER_CONFIG.retry, ...stripUndefined(overrides.retry ?? {}) },
    circuitBreaker: {
      ...DEFAULT_ADAPTER_CONFIG.circuitBreaker,
      ...stripUndefined(overrides.circuitBreaker ?? {}),
    },
  };
  return validateAdapterConfig(merged);
}

export function validateRuntimeConfig(config: RuntimeConfig): Result<RuntimeConfig> {
  for (const [field, bounds] of [
    ['shutdownTimeoutMs', RUNTIME_LIMITS.shutdownTimeoutMs],
    ['stageTimeoutMs', RUNTIME_LIMITS.stageTimeoutMs],
  ] as const) {
    const checked = assertBoundedInteger(config[field], field, bounds, 'runtime');
    if (!checked.ok) return checked;
  }
  if (typeof config.failFast !== 'boolean' || typeof config.continueOnError !== 'boolean') {
    return err('INVALID_CONFIG', 'failFast and continueOnError must be booleans', {
      context: { layer: 'runtime' },
    });
  }
  if (config.adapter !== undefined) {
    const adapter = loadAdapterConfig(config.adapter);
    if (!adapter.ok) return adapter;
    return ok({ ...config, adapter: adapter.value });
  }
  return ok({ ...config });
}

export function loadRuntimeConfig(overrides: RuntimeConfigOverrides = {}): Result<RuntimeConfig> {
  return validateRuntimeConfig({ ...DEFAULT_RUNTIME_CONFIG, ...stripUndefined(overrides) });
}

export function resolveRuntimeConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  overrides: RuntimeConfigOverrides = {},
): Result<RuntimeConfig> {
  const parsed: RuntimeConfigOverrides = {};
  for (const [envKey, key] of [
    ['GNCT_RUNTIME_SHUTDOWN_TIMEOUT_MS', 'shutdownTimeoutMs'],
    ['GNCT_RUNTIME_STAGE_TIMEOUT_MS', 'stageTimeoutMs'],
  ] as const) {
    if (env[envKey] === undefined) continue;
    const value = parseIntegerOption(env[envKey], envKey);
    if (!value.ok) return value;
    parsed[key] = value.value;
  }
  if (env.GNCT_RUNTIME_FAIL_FAST !== undefined) {
    const value = parseBooleanOption(env.GNCT_RUNTIME_FAIL_FAST, 'GNCT_RUNTIME_FAIL_FAST');
    if (!value.ok) return value;
    parsed.failFast = value.value;
  }
  if (env.GNCT_RUNTIME_CONTINUE_ON_ERROR !== undefined) {
    const value = parseBooleanOption(env.GNCT_RUNTIME_CONTINUE_ON_ERROR, 'GNCT_RUNTIME_CONTINUE_ON_ERROR');
    if (!value.ok) return value;
    parsed.continueOnError = value.value;
  }
  return loadRuntimeConfig({ ...parsed, ...stripUndefined(overrides) });
}

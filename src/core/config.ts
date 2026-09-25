import { AppError, err, ok, type Result } from '../shared/errors.ts';
import type { AppConfig } from '../shared/types.ts';

export const DEFAULT_CONFIG: Readonly<AppConfig> = Object.freeze({
  rootDir: '.',
  batchSize: 60,
  maxFileBytes: 512 * 1024,
  maxSourceUrls: 300,
  strict: true,
  respectHiddenDirectories: true,
});

export interface ConfigOverrides {
  rootDir?: string;
  batchSize?: number;
  maxFileBytes?: number;
  maxSourceUrls?: number;
  strict?: boolean;
  respectHiddenDirectories?: boolean;
}

function assertInteger(value: number, label: string, minimum: number, maximum: number): void {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new AppError(
      'INVALID_CONFIG',
      `${label} must be a safe integer between ${minimum} and ${maximum}, received ${String(value)}`,
    );
  }
}

export function validateConfig(config: AppConfig): Result<AppConfig> {
  if (typeof config.rootDir !== 'string' || config.rootDir.trim().length === 0) {
    return err('INVALID_CONFIG', 'rootDir must be a non-empty string');
  }
  try {
    assertInteger(config.batchSize, 'batchSize', 1, 10_000);
    assertInteger(config.maxFileBytes, 'maxFileBytes', 1, 64 * 1024 * 1024);
    assertInteger(config.maxSourceUrls, 'maxSourceUrls', 0, 100_000);
  } catch (error) {
    return { ok: false, error: toConfigAppError(error) };
  }
  if (typeof config.strict !== 'boolean' || typeof config.respectHiddenDirectories !== 'boolean') {
    return err('INVALID_CONFIG', 'strict and respectHiddenDirectories must be booleans');
  }
  return ok({ ...config, rootDir: config.rootDir.trim() });
}

function toConfigAppError(error: unknown): AppError {
  return error instanceof AppError ? error : new AppError('INVALID_CONFIG', String(error), error);
}

export function loadConfig(overrides: ConfigOverrides = {}): Result<AppConfig> {
  const merged: AppConfig = {
    ...DEFAULT_CONFIG,
    ...stripUndefined(overrides),
  };
  return validateConfig(merged);
}

function stripUndefined<T extends object>(input: T): Partial<T> {
  const result: Partial<T> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      (result as Record<string, unknown>)[key] = value;
    }
  }
  return result;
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

  if (env.GNCT_BATCH_SIZE !== undefined) {
    const parsed = parseIntegerOption(env.GNCT_BATCH_SIZE, 'GNCT_BATCH_SIZE');
    if (!parsed.ok) return parsed;
    envOverrides.batchSize = parsed.value;
  }
  if (env.GNCT_MAX_FILE_BYTES !== undefined) {
    const parsed = parseIntegerOption(env.GNCT_MAX_FILE_BYTES, 'GNCT_MAX_FILE_BYTES');
    if (!parsed.ok) return parsed;
    envOverrides.maxFileBytes = parsed.value;
  }
  if (env.GNCT_MAX_SOURCE_URLS !== undefined) {
    const parsed = parseIntegerOption(env.GNCT_MAX_SOURCE_URLS, 'GNCT_MAX_SOURCE_URLS');
    if (!parsed.ok) return parsed;
    envOverrides.maxSourceUrls = parsed.value;
  }
  if (env.GNCT_STRICT !== undefined) {
    const parsed = parseBooleanOption(env.GNCT_STRICT, 'GNCT_STRICT');
    if (!parsed.ok) return parsed;
    envOverrides.strict = parsed.value;
  }

  return loadConfig({ ...envOverrides, ...stripUndefined(overrides) });
}

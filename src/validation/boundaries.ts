import { err, ok, type Result } from '../shared/result.ts';
import type { ErrorContext } from '../shared/types.ts';

export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function mergeContext(
  base: ErrorContext = {},
  extra: ErrorContext = {},
): ErrorContext {
  return { ...base, ...extra };
}

export function requireDefined<T>(
  value: T | null | undefined,
  label: string,
  context: ErrorContext = {},
): Result<T> {
  if (value === null || value === undefined) {
    return err('INVALID_INPUT', `${label} must not be null or undefined`, { context: { field: label, ...context } });
  }
  return ok(value);
}

export function requireString(
  value: unknown,
  label: string,
  context: ErrorContext = {},
): Result<string> {
  if (typeof value !== 'string') {
    return err('INVALID_TYPE', `${label} must be a string`, {
      context: { field: label, receivedType: typeof value, ...context },
    });
  }
  return ok(value);
}

export function requireNonEmptyString(
  value: unknown,
  label: string,
  context: ErrorContext = {},
): Result<string> {
  const checked = requireString(value, label, context);
  if (!checked.ok) return checked;
  if (checked.value.trim().length === 0) {
    return err('INVALID_INPUT', `${label} must be a non-empty string`, {
      context: { field: label, ...context },
    });
  }
  return ok(checked.value);
}

export function requireBoolean(
  value: unknown,
  label: string,
  context: ErrorContext = {},
): Result<boolean> {
  if (typeof value !== 'boolean') {
    return err('INVALID_TYPE', `${label} must be a boolean`, {
      context: { field: label, receivedType: typeof value, ...context },
    });
  }
  return ok(value);
}

export function requireArray<T>(
  value: unknown,
  label: string,
  context: ErrorContext = {},
  guard?: (item: unknown) => item is T,
): Result<T[]> {
  if (!Array.isArray(value)) {
    return err('INVALID_TYPE', `${label} must be an array`, {
      context: { field: label, receivedType: typeof value, ...context },
    });
  }
  if (guard && !value.every(guard)) {
    return err('INVALID_TYPE', `${label} contains an item of an invalid type`, {
      context: { field: label, ...context },
    });
  }
  return ok(value as T[]);
}

export function requireNumber(
  value: unknown,
  label: string,
  context: ErrorContext = {},
): Result<number> {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return err('INVALID_TYPE', `${label} must be a finite number`, {
      context: { field: label, receivedType: typeof value, ...context },
    });
  }
  return ok(value);
}

export function requireIntegerInRange(
  value: unknown,
  label: string,
  minimum: number,
  maximum: number,
  context: ErrorContext = {},
): Result<number> {
  const checked = requireNumber(value, label, context);
  if (!checked.ok) return checked;
  if (!Number.isSafeInteger(checked.value)) {
    return err('OUT_OF_RANGE', `${label} must be a safe integer`, {
      context: { field: label, value: checked.value, ...context },
    });
  }
  if (checked.value < minimum || checked.value > maximum) {
    return err('OUT_OF_RANGE', `${label} must be between ${minimum} and ${maximum}, received ${checked.value}`, {
      context: { field: label, value: checked.value, min: minimum, max: maximum, ...context },
    });
  }
  return ok(checked.value);
}

export function requireEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  label: string,
  context: ErrorContext = {},
): Result<T> {
  if (typeof value !== 'string') {
    return err('INVALID_TYPE', `${label} must be a string enum`, {
      context: { field: label, receivedType: typeof value, ...context },
    });
  }
  if (!allowed.includes(value as T)) {
    return err('INVALID_ENUM', `${label} must be one of: ${allowed.join(', ')}`, {
      context: { field: label, value, allowed: [...allowed], ...context },
    });
  }
  return ok(value as T);
}

export function requireIdempotencyKey(
  key: unknown,
  context: ErrorContext = {},
): Result<string> {
  const checked = requireNonEmptyString(key, 'idempotencyKey', context);
  if (!checked.ok) return checked;
  const trimmed = checked.value.trim();
  if (!IDEMPOTENCY_KEY_PATTERN.test(trimmed)) {
    return err('INVALID_IDEMPOTENCY_KEY', `Invalid idempotencyKey: "${trimmed}"`, {
      context: { field: 'idempotencyKey', pattern: IDEMPOTENCY_KEY_PATTERN.source, ...context },
    });
  }
  return ok(trimmed);
}

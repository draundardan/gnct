import { AppError, type ErrorOptions } from './errors.ts';
import type { ErrorCode, ErrorContext } from './types.ts';

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: AppError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(
  code: ErrorCode,
  message: string,
  options?: ErrorOptions | unknown,
): Result<T> {
  return { ok: false, error: new AppError(code, message, options) };
}

export function failure<T = never>(error: AppError): Result<T> {
  return { ok: false, error };
}

export function isOk<T>(result: Result<T>): result is { ok: true; value: T } {
  return result.ok;
}

export function isErr<T>(result: Result<T>): result is { ok: false; error: AppError } {
  return !result.ok;
}

export function mapResult<T, U>(result: Result<T>, transform: (value: T) => U): Result<U> {
  return result.ok ? ok(transform(result.value)) : result;
}

export function flatMapResult<T, U>(
  result: Result<T>,
  transform: (value: T) => Result<U>,
): Result<U> {
  return result.ok ? transform(result.value) : result;
}

export function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.value;
  throw result.error;
}

export function unwrapOr<T>(result: Result<T>, fallback: T): T {
  return result.ok ? result.value : fallback;
}

export function resultFrom<T>(
  action: () => T,
  code: ErrorCode = 'IO_ERROR',
  context?: string | ErrorContext,
): Result<T> {
  try {
    return ok(action());
  } catch (error) {
    const errorContext = typeof context === 'string' ? { detail: context } : context;
    const message = typeof context === 'string'
      ? `${context}: ${error instanceof Error ? error.message : String(error)}`
      : (error instanceof Error ? error.message : String(error));
    return err(code, message, { context: errorContext ?? {}, cause: error });
  }
}

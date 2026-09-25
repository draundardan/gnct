import type { IssueCode } from './types.ts';

export type ErrorCode = IssueCode | 'CLI_ERROR' | 'REPORT_ERROR';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly cause?: unknown;

  constructor(code: ErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'AppError';
    this.code = code;
    this.cause = cause;
  }
}

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: AppError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(code: ErrorCode, message: string, cause?: unknown): Result<T> {
  return { ok: false, error: new AppError(code, message, cause) };
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function toAppError(value: unknown, fallbackCode: ErrorCode = 'IO_ERROR'): AppError {
  if (isAppError(value)) return value;
  if (value instanceof Error) return new AppError(fallbackCode, value.message, value);
  return new AppError(fallbackCode, String(value));
}

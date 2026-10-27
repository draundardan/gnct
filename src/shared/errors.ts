import type { ErrorCode, ErrorContext } from './types.ts';

export type { ErrorCode, ErrorContext } from './types.ts';

export interface ErrorOptions {
  context?: ErrorContext;
  cause?: unknown;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly context: Readonly<ErrorContext>;
  readonly cause?: unknown;

  constructor(code: ErrorCode, message: string, options: ErrorOptions | unknown = {}) {
    const normalized = isErrorOptions(options) ? options : { cause: options };
    super(message, normalized.cause === undefined ? undefined : { cause: normalized.cause });
    this.name = 'AppError';
    this.code = code;
    this.context = Object.freeze({ ...(normalized.context ?? {}) });
    this.cause = normalized.cause;
  }

  withContext(extra: ErrorContext): AppError {
    return new AppError(this.code, this.message, {
      context: { ...this.context, ...extra },
      cause: this.cause,
    });
  }

  toJSON(): { name: string; code: ErrorCode; message: string; context: ErrorContext } {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      context: { ...this.context },
    };
  }
}

function isErrorOptions(value: unknown): value is ErrorOptions {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && ('context' in value || 'cause' in value)
    && !(value instanceof Error)
    && !('code' in value);
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export function toAppError(
  value: unknown,
  fallbackCode: ErrorCode = 'IO_ERROR',
  context: ErrorContext = {},
): AppError {
  if (isAppError(value)) {
    return Object.keys(context).length > 0 ? value.withContext(context) : value;
  }
  if (value instanceof Error) {
    return new AppError(fallbackCode, value.message, { context, cause: value });
  }
  return new AppError(fallbackCode, String(value), { context });
}

export function formatError(value: unknown, includeStack = false): string {
  const error = toAppError(value);
  const contextKeys = Object.keys(error.context);
  const contextPart = contextKeys.length > 0
    ? ` ${JSON.stringify(error.context)}`
    : '';
  const base = `[${error.code}] ${error.message}${contextPart}`;
  if (includeStack && error.stack) return `${base}\n${error.stack}`;
  return base;
}

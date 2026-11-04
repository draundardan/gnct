import { AppError, toAppError } from '../shared/errors.ts';
import type { DataErrorCode, ErrorContext } from '../shared/types.ts';

export interface DataErrorOptions {
  operation?: string;
  key?: string;
  retryable?: boolean;
  degraded?: boolean;
  context?: ErrorContext;
  cause?: unknown;
}

const RETRYABLE_CODES: ReadonlySet<DataErrorCode> = new Set<DataErrorCode>([
  'DATA_CONNECTION_FAILED',
  'DATA_TIMEOUT',
  'DATA_UNAVAILABLE',
]);

export class DataAccessError extends AppError {
  readonly operation: string;
  readonly key?: string;
  readonly retryable: boolean;
  readonly degraded: boolean;

  constructor(code: DataErrorCode, message: string, options: DataErrorOptions = {}) {
    const context: ErrorContext = {
      ...(options.context ?? {}),
      ...(options.operation === undefined ? {} : { operation: options.operation }),
      ...(options.key === undefined ? {} : { key: options.key }),
      ...(options.retryable === undefined ? {} : { retryable: options.retryable }),
      ...(options.degraded === undefined ? {} : { degraded: options.degraded }),
    };
    super(code, message, {
      context,
      ...(options.cause === undefined ? {} : { cause: options.cause }),
    });
    this.name = 'DataAccessError';
    this.operation = options.operation ?? 'data';
    this.key = options.key;
    this.retryable = options.retryable ?? RETRYABLE_CODES.has(code);
    this.degraded = options.degraded ?? false;
  }

  withContext(extra: ErrorContext): DataAccessError {
    return new DataAccessError(this.code, this.message, {
      operation: this.operation,
      key: this.key,
      retryable: this.retryable,
      degraded: this.degraded,
      context: { ...this.context, ...extra },
      cause: this.cause,
    });
  }
}

export function isDataAccessError(value: unknown): value is DataAccessError {
  return value instanceof DataAccessError;
}

export function dataError(
  code: DataErrorCode,
  message: string,
  options: DataErrorOptions = {},
): DataAccessError {
  return new DataAccessError(code, message, options);
}

export function toDataError(
  value: unknown,
  code: DataErrorCode,
  options: DataErrorOptions = {},
): DataAccessError {
  if (isDataAccessError(value)) {
    return Object.keys(options).length === 0 ? value : value.withContext(options.context ?? {});
  }
  const appError = toAppError(value);
  const candidate = code === 'DATA_CONNECTION_FAILED' && isConnectionFailure(appError)
    ? 'DATA_CONNECTION_FAILED'
    : code;
  return new DataAccessError(candidate, appError.message, {
    ...options,
    cause: value,
  });
}

export function isConnectionFailure(value: unknown): boolean {
  if (value instanceof Error) {
    const name = value.name.toLowerCase();
    const message = value.message.toLowerCase();
    return name.includes('connection')
      || /connection|connect|econnrefused|econnreset|enotfound|socket|offline|network/.test(message);
  }
  return /connection|connect|econnrefused|econnreset|enotfound|socket|offline|network/i.test(String(value));
}

export function isTimeoutFailure(value: unknown): boolean {
  if (value instanceof Error) {
    const name = value.name.toLowerCase();
    const message = value.message.toLowerCase();
    return name.includes('timeout') || /timeout|timed out|deadline|aborted/.test(message);
  }
  return /timeout|timed out|deadline|aborted/i.test(String(value));
}

export function isRetryableDataError(error: DataAccessError): boolean {
  return error.retryable;
}

export function classifyDataFailure(
  value: unknown,
  options: DataErrorOptions = {},
): DataAccessError {
  if (isDataAccessError(value)) return value;
  if (isTimeoutFailure(value)) {
    return dataError('DATA_TIMEOUT', toAppError(value).message, { ...options, cause: value });
  }
  if (isConnectionFailure(value)) {
    return dataError('DATA_CONNECTION_FAILED', toAppError(value).message, { ...options, cause: value });
  }
  return toDataError(value, 'DATA_UNAVAILABLE', options);
}

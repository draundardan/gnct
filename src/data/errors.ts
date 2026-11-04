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


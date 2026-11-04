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


import { AppError, toAppError } from '../shared/errors.ts';
import type { ErrorContext, IntegrationErrorCode } from '../shared/types.ts';

const RETRYABLE_CODES: ReadonlySet<string> = new Set([
  'INTEGRATION_TIMEOUT',
  'INTEGRATION_UNAVAILABLE',
  'INTEGRATION_RATE_LIMITED',
  'DATA_TIMEOUT',
  'DATA_CONNECTION_FAILED',
  'DATA_UNAVAILABLE',
  'IO_ERROR',
]);


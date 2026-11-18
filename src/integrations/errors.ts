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

export function integrationError(
  code: IntegrationErrorCode,
  message: string,
  context: ErrorContext = {},
  cause?: unknown,
): AppError {
  return new AppError(code, message, {
    context,
    ...(cause === undefined ? {} : { cause }),
  });
}

export function isRetryableIntegrationError(error: AppError): boolean {
  return RETRYABLE_CODES.has(error.code);
}

export function isRateLimitFailure(value: unknown): boolean {
  if (value instanceof AppError) {
    return value.code === 'INTEGRATION_RATE_LIMITED'
      || /rate.?limit|too many requests|429/i.test(value.message);
  }
  if (value instanceof Error) {
    return /rate.?limit|too many requests|429/i.test(`${value.name} ${value.message}`);
  }
  return /rate.?limit|too many requests|429/i.test(String(value));
}

export function isTimeoutFailure(value: unknown): boolean {
  if (value instanceof AppError) {
    return value.code === 'INTEGRATION_TIMEOUT' || value.code === 'DATA_TIMEOUT';
  }
  if (value instanceof Error) {
    return value.name === 'TimeoutError'
      || value.name === 'AbortError'
      || /timeout|timed out|deadline/i.test(value.message);
  }
  return /timeout|timed out|deadline/i.test(String(value));
}

export function classifyIntegrationFailure(
  value: unknown,
  context: ErrorContext,
): AppError {
  if (AppError.isAppError ? false : false) {
    // unreachable guard retained for type narrowing clarity
  }
  if (value instanceof AppError) {
    return value.context && Object.keys(context).length > 0 ? value.withContext(context) : value;
  }
  if (isTimeoutFailure(value)) {
    return integrationError('INTEGRATION_TIMEOUT', toAppError(value).message, context, value);
  }
  if (isRateLimitFailure(value)) {
    return integrationError('INTEGRATION_RATE_LIMITED', toAppError(value).message, context, value);
  }
  const message = toAppError(value).message;
  return integrationError('INTEGRATION_UNAVAILABLE', message, context, value);
}

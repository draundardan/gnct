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

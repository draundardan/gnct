import type { AppConfig, ValidationIssue } from '../shared/types.ts';
import {
  DOCUMENT_ID_PATTERN,
  HEADER_COLUMN_PATTERN,
  MIN_DOCUMENT_BYTES,
  SOURCE_LINE_PREFIX,
  UPDATED_AT_PATTERN,
} from '../shared/constants.ts';
import { err, ok, type Result } from '../shared/result.ts';

export const DOCUMENT_ID_PATTERN = /^[a-z]{5}-\d{5}$/;
export const UPDATED_AT_PATTERN = /^更新时间：(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/;
export const HEADER_COLUMN_PATTERN = /^栏目：(.+?) 主题：(.+)$/;
export const SOURCE_LINE_PREFIX = '｜来源：';

export interface UpdatedAtParts {
  dateTime: string;
  datePart: string;
}

export function normalizeLineEndings(input: string): string {
  return input.replace(/\r\n?/g, '\n');
}

export function splitNonEmptyLines(input: string): string[] {
  return normalizeLineEndings(input)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function isValidCalendarDateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): boolean {
  if (month < 1 || month > 12 || hour < 0 || hour > 23 || minute < 0 || minute > 59) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day >= 1 && day <= daysInMonth;
}

export function validateUpdatedAt(
  raw: string | undefined,
  path: string,
): Result<UpdatedAtParts> {
  const match = raw === undefined ? null : UPDATED_AT_PATTERN.exec(raw.trim());
  if (!match) {
    return err('INVALID_UPDATED_AT', `Invalid or missing updatedAt header: ${raw ?? '<missing>'} (${path})`);
  }
  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (!isValidCalendarDateTime(year, month, day, hour, minute)) {
    return err('INVALID_UPDATED_AT', `Out-of-range calendar date: ${raw} (${path})`);
  }
  return ok({
    dateTime: `${yearText}-${monthText}-${dayText} ${hourText}:${minuteText}`,
    datePart: `${yearText}-${monthText}-${dayText}`,
  });
}

export function validateSourceUrl(url: string, path: string): ValidationIssue | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return issue('INVALID_SOURCE_URL', path, `Malformed source URL: ${url.slice(0, 120)}`);
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
    return issue(
      'INVALID_SOURCE_URL',
      path,
      `Source URL must use https with a valid hostname: ${url.slice(0, 120)}`,
    );
  }
  return null;
}

export function validateDocumentSize(
  bytes: number,
  config: AppConfig,
  path: string,
): ValidationIssue | null {
  if (bytes > config.maxFileBytes || bytes <= 0) {
    return issue(
      'FILE_TOO_LARGE',
      path,
      `Document size ${bytes} bytes is outside allowed range (1..${config.maxFileBytes})`,
    );
  }
  return null;
}

export function issue(
  code: ValidationIssue['code'],
  path: string,
  message: string,
  severity: ValidationIssue['severity'] = 'error',
): ValidationIssue {
  return { code, path, message, severity };
}

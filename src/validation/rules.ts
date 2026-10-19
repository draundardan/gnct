import { err, ok, type Result } from '../shared/errors.ts';
import type { AppConfig, ValidationIssue } from '../shared/types.ts';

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


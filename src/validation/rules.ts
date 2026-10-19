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


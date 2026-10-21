import { MARKDOWN_EXTENSION } from './constants.ts';
import { AppError } from './errors.ts';

export function normalizeLineEndings(input: string): string {
  return input.replace(/\r\n?/g, '\n');
}

export function splitNonEmptyLines(input: string): string[] {
  return normalizeLineEndings(input)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function stripUndefined<T extends object>(input: T): Partial<T> {
  const result: Partial<T> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      (result as Record<string, unknown>)[key] = value;
    }
  }
  return result;
}

export function assertSafeInteger(
  value: number,
  label: string,
  minimum: number,
  maximum: number,
): void {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new AppError(
      'INVALID_CONFIG',
      `${label} must be a safe integer between ${minimum} and ${maximum}, received ${String(value)}`,
    );
  }
}

export function truncateText(text: string, maxLength: number, ellipsis = '…'): string {
  if (maxLength <= 0) return '';
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trimEnd()}${ellipsis}`;
}

export function toPosixPath(path: string): string {
  return path.replace(/\\/g, '/');
}

export function hasMarkdownExtension(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(MARKDOWN_EXTENSION);
}

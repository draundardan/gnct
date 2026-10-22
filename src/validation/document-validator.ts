import {
  DOCUMENT_ID_PATTERN,
  SOURCE_LINE_PREFIX,
} from '../shared/constants.ts';
import { err, ok, type Result } from '../shared/result.ts';
import type { AppConfig, DocumentRecord, ValidationIssue } from '../shared/types.ts';
import { extractDocumentLines } from './parse-lines.ts';
import {
  issue,
  validateDocumentSize,
  validateSourceUrl,
  validateUpdatedAt,
} from './rules.ts';

export interface ParsedDocument {
  record: DocumentRecord;
  issues: ValidationIssue[];
}

export interface DocumentInput {
  fileName: string;
  content: string;
  bytes: number;
  path?: string;
}

function normalizePath(input: DocumentInput): string {
  return input.path ?? input.fileName;
}

export function parseDocument(input: DocumentInput, config: AppConfig): Result<ParsedDocument> {
  const path = normalizePath(input);
  const issues: ValidationIssue[] = [];
  const id = input.fileName.replace(/\.md$/i, '');
  if (!DOCUMENT_ID_PATTERN.test(id)) {
    issues.push(
      issue('INVALID_FILE_NAME', path, `Expected ${DOCUMENT_ID_PATTERN.source}, received "${input.fileName}"`),
    );
  }

  const sizeIssue = validateDocumentSize(input.bytes, config, path);
  if (sizeIssue) issues.push(sizeIssue);

  const extracted = extractDocumentLines(input.content);
  const { title, column, topic, summary, sourceUrls } = extracted;
  if (title.length === 0) {
    issues.push(issue('MISSING_TITLE', path, 'Document title line is empty'));
  }

  const updatedAtResult = validateUpdatedAt(extracted.lines[1], path);
  let updatedAt = '';
  if (!updatedAtResult.ok) {
    issues.push(issue(updatedAtResult.error.code as 'INVALID_UPDATED_AT', path, updatedAtResult.error.message));
  } else {
    updatedAt = updatedAtResult.value.dateTime;
  }

  const headerMatch = lines[2] === undefined ? null : HEADER_COLUMN_PATTERN.exec(lines[2]);
  const column = headerMatch?.[1]?.trim() ?? '';
  const topic = headerMatch?.[2]?.trim() ?? '';
  if (column.length === 0) {
    issues.push(issue('MISSING_COLUMN', path, 'Missing "栏目：... 主题：..." metadata line'));
  }

  const summaryIndex = lines.indexOf('摘要');
  const bodyIndex = lines.indexOf('正文');
  let summary = '';
  if (summaryIndex >= 0) {
    const end = bodyIndex > summaryIndex ? bodyIndex : summaryIndex + 5;
    summary = lines.slice(summaryIndex + 1, end).join('\n').trim();
  }
  if (summary.length === 0) {
    issues.push(issue('MISSING_SUMMARY', path, 'Missing or empty 摘要 section'));
  }

  const sourceUrls: string[] = [];
  for (const line of lines) {
    if (!line.startsWith(SOURCE_LINE_PREFIX)) continue;
    const url = line.slice(SOURCE_LINE_PREFIX.length).trim();
    if (url.length > 0) sourceUrls.push(url);
    const urlIssue = validateSourceUrl(url, path);
    if (urlIssue) issues.push(urlIssue);
  }
  if (sourceUrls.length > config.maxSourceUrls) {
    issues.push(
      issue(
        'TOO_MANY_SOURCES',
        path,
        `Found ${sourceUrls.length} source URLs, limit is ${config.maxSourceUrls}`,
      ),
    );
  }

  const record: DocumentRecord = {
    id,
    fileName: input.fileName,
    title,
    updatedAt,
    column,
    topic,
    summary,
    sourceUrls,
    charCount: input.content.length,
  };
  return ok({ record, issues });
}

export function validateDocument(input: DocumentInput, config: AppConfig): Result<DocumentRecord> {
  const parsed = parseDocument(input, config);
  if (!parsed.ok) return parsed;
  const blocking = parsed.value.issues.filter((item) => item.severity === 'error');
  if (blocking.length > 0) {
    return err(blocking[0].code, blocking[0].message);
  }
  return ok(parsed.value.record);
}

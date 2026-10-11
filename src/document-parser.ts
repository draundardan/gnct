import { err, ok, type Result } from '../shared/errors.ts';
import type { DocumentRecord } from '../shared/types.ts';
import {
  HEADER_COLUMN_PATTERN,
  SOURCE_LINE_PREFIX,
  splitNonEmptyLines,
  validateUpdatedAt,
} from '../validation/rules.ts';

export interface ParsedArticle {
  title: string;
  updatedAt: string;
  datePart: string;
  column: string;
  topic: string;
  summary: string;
  body: string;
  sourceUrls: string[];
  sections: string[];
}

export function parseArticle(content: string, fileName = ''): Result<ParsedArticle> {
  const lines = splitNonEmptyLines(content);
  const title = lines[0] ?? '';
  const updated = validateUpdatedAt(lines[1], fileName);
  if (!updated.ok) return updated;

  const header = lines[2] === undefined ? null : HEADER_COLUMN_PATTERN.exec(lines[2]);
  const summaryIndex = lines.indexOf('摘要');
  const bodyIndex = lines.indexOf('正文');
  if (summaryIndex < 0 || bodyIndex <= summaryIndex) {
    return err('MISSING_SUMMARY', `Missing or malformed 摘要/正文 sections (${fileName})`);
  }

  const summary = lines.slice(summaryIndex + 1, bodyIndex).join('\n').trim();
  const bodyLines = lines.slice(bodyIndex + 1);
  const sourceUrls: string[] = [];
  const narrativeLines: string[] = [];
  const sections: string[] = [];

  for (const line of bodyLines) {
    if (line.startsWith(SOURCE_LINE_PREFIX)) {
      const url = line.slice(SOURCE_LINE_PREFIX.length).trim();
      if (url.length > 0) sourceUrls.push(url);
    } else {
      narrativeLines.push(line);
      if (/^[一二三四五六七八九十]+、/.test(line)) sections.push(line);
    }
  }

  return ok({
    title,
    updatedAt: updated.value.dateTime,
    datePart: updated.value.datePart,
    column: header?.[1]?.trim() ?? '',
    topic: header?.[2]?.trim() ?? '',
    summary,
    body: narrativeLines.join('\n').trim(),
    sourceUrls,
    sections,
  });
}

export function toDocumentRecord(fileName: string, content: string): Result<DocumentRecord> {
  const parsed = parseArticle(content, fileName);
  if (!parsed.ok) return parsed;
  const article = parsed.value;
  return ok({
    id: fileName.replace(/\.md$/i, ''),
    fileName,
    title: article.title,
    updatedAt: article.updatedAt,
    column: article.column,
    topic: article.topic,
    summary: article.summary,
    sourceUrls: article.sourceUrls,
    charCount: content.length,
  });
}

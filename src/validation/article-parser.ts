import { err, ok, type Result } from '../shared/result.ts';
import type { DocumentRecord } from '../shared/types.ts';
import { validateUpdatedAt } from './rules.ts';
import { extractDocumentLines } from './parse-lines.ts';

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
  const extracted = extractDocumentLines(content);
  const updated = validateUpdatedAt(extracted.lines[1], fileName);
  if (!updated.ok) return updated;

  if (extracted.summaryIndex < 0 || extracted.bodyIndex <= extracted.summaryIndex) {
    return err('MISSING_SUMMARY', `Missing or malformed 摘要/正文 sections (${fileName})`);
  }

  return ok({
    title: extracted.title,
    updatedAt: updated.value.dateTime,
    datePart: updated.value.datePart,
    column: extracted.column,
    topic: extracted.topic,
    summary: extracted.summary,
    body: extracted.narrativeLines.join('\n').trim(),
    sourceUrls: extracted.sourceUrls,
    sections: extracted.sections,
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

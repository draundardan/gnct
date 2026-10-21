import { err, ok, type Result } from '../shared/result.ts';
import type { DocumentRecord } from '../shared/types.ts';
import {
  COLUMN_LABEL,
  SUMMARY_EXCERPT_LENGTH,
  TOPIC_LABEL,
  UPDATED_AT_LABEL,
} from '../shared/constants.ts';
import { truncateText } from '../shared/utils.ts';
import { parseArticle, type ParsedArticle } from '../validation/article-parser.ts';

export interface ArticleSummary {
  id: string;
  title: string;
  datePart: string;
  column: string;
  topic: string;
  summaryExcerpt: string;
  sourceCount: number;
  sectionCount: number;
}

export interface ArticleIndex {
  byId: Map<string, ArticleSummary>;
  byDate: Map<string, string[]>;
  totalSources: number;
}

export function summarizeArticle(record: DocumentRecord, article: ParsedArticle): ArticleSummary {
  return {
    id: record.id,
    title: article.title,
    datePart: article.datePart,
    column: article.column,
    topic: article.topic,
    summaryExcerpt: truncateText(article.summary, SUMMARY_EXCERPT_LENGTH),
    sourceCount: article.sourceUrls.length,
    sectionCount: article.sections.length,
  };
}

export function buildArticleIndex(records: DocumentRecord[]): Result<ArticleIndex> {
  const byId = new Map<string, ArticleSummary>();
  const byDate = new Map<string, string[]>();
  let totalSources = 0;

  for (const record of records) {
    if (byId.has(record.id)) {
      return err('DUPLICATE_DOCUMENT_ID', `Duplicate document id: ${record.id}`);
    }
    const parsed = parseArticle(record.summary.length > 0 ? buildArticleText(record) : '', record.fileName);
    if (!parsed.ok) return parsed;
    const summary = summarizeArticle(record, parsed.value);
    byId.set(record.id, summary);
    const group = byDate.get(summary.datePart) ?? [];
    group.push(record.id);
    byDate.set(summary.datePart, group);
    totalSources += summary.sourceCount;
  }

  return ok({ byId, byDate, totalSources });
}

function buildArticleText(record: DocumentRecord): string {
  return [
    record.title,
    `${UPDATED_AT_LABEL}${record.updatedAt}`,
    `${COLUMN_LABEL}${record.column} ${TOPIC_LABEL}${record.topic}`,
    '',
    '摘要',
    record.summary,
    '正文',
    ...record.sourceUrls.map((url) => `｜来源：${url}`),
  ].join('\n');
}

export function groupRecordsByDate(records: DocumentRecord[]): Map<string, DocumentRecord[]> {
  const groups = new Map<string, DocumentRecord[]>();
  for (const record of records) {
    const datePart = record.updatedAt.slice(0, 10);
    const group = groups.get(datePart) ?? [];
    group.push(record);
    groups.set(datePart, group);
  }
  return groups;
}

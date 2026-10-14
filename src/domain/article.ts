import { err, ok, type Result } from '../shared/errors.ts';
import type { DocumentRecord } from '../shared/types.ts';
import { parseArticle, type ParsedArticle } from './document-parser.ts';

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
  const excerpt = article.summary.length > 140
    ? `${article.summary.slice(0, 140).trimEnd()}…`
    : article.summary;
  return {
    id: record.id,
    title: article.title,
    datePart: article.datePart,
    column: article.column,
    topic: article.topic,
    summaryExcerpt: excerpt,
    sourceCount: article.sourceUrls.length,
    sectionCount: article.sections.length,
  };
}

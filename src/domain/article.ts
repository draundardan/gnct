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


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

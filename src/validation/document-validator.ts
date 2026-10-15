import { err, ok, type Result } from '../shared/errors.ts';
import type { AppConfig, DocumentRecord, ValidationIssue } from '../shared/types.ts';
import {
  DOCUMENT_ID_PATTERN,
  HEADER_COLUMN_PATTERN,
  SOURCE_LINE_PREFIX,
  issue,
  splitNonEmptyLines,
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

export type ModuleLayer =
  | 'core'
  | 'shared'
  | 'validation'
  | 'domain'
  | 'data'
  | 'integrations'
  | 'runtime';

export type Severity = 'error' | 'warning';

export type IssueCode =
  | 'INVALID_FILE_NAME'
  | 'MISSING_TITLE'
  | 'INVALID_UPDATED_AT'
  | 'MISSING_COLUMN'
  | 'MISSING_SUMMARY'
  | 'TOO_MANY_SOURCES'
  | 'INVALID_SOURCE_URL'
  | 'FILE_TOO_LARGE'
  | 'EMPTY_INVENTORY'
  | 'DUPLICATE_DOCUMENT_ID'
  | 'INVALID_CONFIG'
  | 'IO_ERROR';

export type DataErrorCode =
  | 'DATA_CONNECTION_FAILED'
  | 'DATA_TIMEOUT'
  | 'DATA_CORRUPTED'
  | 'DATA_ROLLBACK_FAILED'
  | 'DATA_UNAVAILABLE'
  | 'DUPLICATE_KEY'
  | 'CACHE_ERROR';

export type ErrorCode =
  | IssueCode
  | DataErrorCode
  | 'INVALID_INPUT'
  | 'INVALID_TYPE'
  | 'OUT_OF_RANGE'
  | 'INVALID_ENUM'
  | 'INVALID_IDEMPOTENCY_KEY'
  | 'IDEMPOTENCY_CONFLICT'
  | 'INVALID_STATE'
  | 'CLI_ERROR'
  | 'REPORT_ERROR';

export type ErrorContext = Record<string, unknown>;

export interface ValidationIssue {
  code: IssueCode;
  path: string;
  message: string;
  severity: Severity;
}

export interface DocumentRecord {
  id: string;
  fileName: string;
  title: string;
  updatedAt: string;
  column: string;
  topic: string;
  summary: string;
  sourceUrls: string[];
  charCount: number;
}

export interface InventoryBatch {
  index: number;
  records: DocumentRecord[];
}

export interface AppConfig {
  rootDir: string;
  batchSize: number;
  maxFileBytes: number;
  maxSourceUrls: number;
  strict: boolean;
  respectHiddenDirectories: boolean;
}

export interface InventoryStats {
  fileCount: number;
  validCount: number;
  batchCount: number;
  totalChars: number;
  sourceUrlCount: number;
  skippedCount: number;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  stats: InventoryStats;
}

export interface BootstrapResult {
  config: AppConfig;
  records: DocumentRecord[];
  batches: InventoryBatch[];
  validation: ValidationResult;
}

import type { AppError } from './errors.ts';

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

export type IntegrationErrorCode =
  | 'INTEGRATION_DISABLED'
  | 'INTEGRATION_NOT_FOUND'
  | 'INTEGRATION_UNAVAILABLE'
  | 'INTEGRATION_TIMEOUT'
  | 'INTEGRATION_RATE_LIMITED'
  | 'INTEGRATION_CIRCUIT_OPEN'
  | 'INTEGRATION_INVALID_RESPONSE'
  | 'INTEGRATION_RESOURCE_EXHAUSTED';

export type RuntimeErrorCode =
  | 'RUNTIME_NOT_STARTED'
  | 'RUNTIME_ALREADY_STARTED'
  | 'RUNTIME_SHUTTING_DOWN'
  | 'RUNTIME_STAGE_FAILED'
  | 'RUNTIME_SHUTDOWN_TIMEOUT'
  | 'RUNTIME_CANCELLED';

export type ErrorCode =
  | IssueCode
  | DataErrorCode
  | IntegrationErrorCode
  | RuntimeErrorCode
  | 'INVALID_INPUT'
  | 'INVALID_TYPE'
  | 'OUT_OF_RANGE'
  | 'INVALID_ENUM'
  | 'INVALID_IDEMPOTENCY_KEY'
  | 'IDEMPOTENCY_CONFLICT'
  | 'INVALID_STATE'
  | 'CLI_ERROR'
  | 'REPORT_ERROR';

export type CircuitState = 'closed' | 'open' | 'half-open';
export type RuntimePhase = 'idle' | 'starting' | 'running' | 'draining' | 'stopped' | 'failed';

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

export type DegradationMode = 'fail-fast' | 'fallback' | 'pass-through';

export interface DataAccessConfig {
  /** Maximum time in milliseconds to wait for a backend or cache operation. */
  timeoutMs: number;
  /** Number of retries after a transient connection or timeout failure. */
  retries: number;
  /** Base delay in milliseconds between retries (doubled each attempt). */
  retryDelayMs: number;
  /** Maximum bytes accepted for a serialized cache payload. */
  maxPayloadBytes: number;
  /** Behavior when a backend fails or returns corrupted data. */
  degradation: DegradationMode;
  /** Whether to bypass the cache and fall back to the primary backend. */
  cacheEnabled: boolean;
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

export interface RetryConfig {
  /** Maximum number of attempts after the initial call (0 disables retries). */
  maxRetries: number;
  /** Initial delay in milliseconds before the first retry. */
  baseDelayMs: number;
  /** Upper bound for computed backoff delays in milliseconds. */
  maxDelayMs: number;
  /** Jitter ratio in [0, 1] applied to computed backoff delays. */
  jitter: number;
}

export interface CircuitBreakerConfig {
  /** Consecutive failures required to open the circuit. */
  failureThreshold: number;
  /** Consecutive successes required to close a half-open circuit. */
  successThreshold: number;
  /** Time in milliseconds an open circuit waits before probing. */
  resetTimeoutMs: number;
  /** Maximum concurrent in-flight probes while half-open. */
  halfOpenMaxCalls: number;
}

export interface AdapterConfig {
  timeoutMs: number;
  retry: RetryConfig;
  circuitBreaker: CircuitBreakerConfig;
  /** Maximum concurrent in-flight calls per adapter. */
  maxConcurrency: number;
  /** Whether the adapter is enabled. */
  enabled: boolean;
}

export interface AdapterRequest {
  operation: string;
  idempotencyKey?: string;
  signal?: AbortSignal;
  metadata?: ErrorContext;
}

export interface AdapterResponse<T> {
  value: T;
  attempts: number;
  durationMs: number;
  adapter: string;
  cached?: boolean;
}

export interface AdapterHealth {
  name: string;
  enabled: boolean;
  circuit: CircuitState;
  consecutiveFailures: number;
  inFlight: number;
  lastFailureAt?: number;
  lastSuccessAt?: number;
}

export interface RuntimeConfig {
  /** Maximum time in milliseconds to wait for in-flight work during shutdown. */
  shutdownTimeoutMs: number;
  /** Maximum time in milliseconds for a single pipeline stage. */
  stageTimeoutMs: number;
  /** Stop scheduling new stages after the first stage failure. */
  failFast: boolean;
  /** Continue draining running stages when one fails. */
  continueOnError: boolean;
  /** Optional adapter settings applied to registered integration adapters. */
  adapter?: Partial<AdapterConfig>;
}

export interface RuntimeStage<TContext = unknown> {
  name: string;
  execute: (context: TContext, signal: AbortSignal) => Promise<void> | void;
  /** Optional cleanup hook invoked during shutdown in reverse stage order. */
  dispose?: (context: TContext) => Promise<void> | void;
  /** Stages with the same priority execute concurrently; lower values run first. */
  priority?: number;
  /** Non-essential stages whose failure does not fail the pipeline. */
  optional?: boolean;
}

export interface StageResult {
  name: string;
  ok: boolean;
  durationMs: number;
  error?: AppError;
  skipped?: boolean;
}

export interface RuntimeSnapshot {
  phase: RuntimePhase;
  startedAt?: number;
  stoppedAt?: number;
  stages: StageResult[];
  activeOperations: number;
}

export interface MetricRecord {
  name: string;
  value: number;
  labels: Record<string, string | number>;
  timestamp: number;
  unit?: 'count' | 'ms' | 'bytes' | 'ratio';
}

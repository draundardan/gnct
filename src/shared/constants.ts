import type {
  AdapterConfig,
  AppConfig,
  DataAccessConfig,
  DegradationMode,
  RuntimeConfig,
} from './types.ts';

export const MARKDOWN_EXTENSION = '.md';
export const UPDATED_AT_LABEL = '更新时间：';
export const COLUMN_LABEL = '栏目：';
export const TOPIC_LABEL = '主题：';
export const SUMMARY_HEADING = '摘要';
export const BODY_HEADING = '正文';
export const SOURCE_LINE_PREFIX = '｜来源：';

export const DOCUMENT_ID_PATTERN = /^[a-z]{5}-\d{5}$/;
export const UPDATED_AT_PATTERN = /^更新时间：(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/;
export const HEADER_COLUMN_PATTERN = /^栏目：(.+?) 主题：(.+)$/;
export const SECTION_HEADING_PATTERN = /^[一二三四五六七八九十]+、/;

export const SUMMARY_EXCERPT_LENGTH = 140;
export const MIN_DOCUMENT_BYTES = 1;

export const CONFIG_LIMITS = {
  batchSize: { min: 1, max: 10_000 },
  maxFileBytes: { min: 1, max: 64 * 1024 * 1024 },
  maxSourceUrls: { min: 0, max: 100_000 },
  timeoutMs: { min: 1, max: 600_000 },
  retries: { min: 0, max: 10 },
  retryDelayMs: { min: 0, max: 30_000 },
  maxPayloadBytes: { min: 1, max: 64 * 1024 * 1024 },
} as const;

export const DEGRADATION_MODES: readonly DegradationMode[] = ['fail-fast', 'fallback', 'pass-through'];

export const INTEGRATION_LIMITS = {
  timeoutMs: { min: 1, max: 600_000 },
  maxRetries: { min: 0, max: 10 },
  baseDelayMs: { min: 0, max: 30_000 },
  maxDelayMs: { min: 1, max: 120_000 },
  jitter: { min: 0, max: 1 },
  failureThreshold: { min: 1, max: 1_000 },
  successThreshold: { min: 1, max: 100 },
  resetTimeoutMs: { min: 1, max: 3_600_000 },
  halfOpenMaxCalls: { min: 1, max: 1_000 },
  maxConcurrency: { min: 1, max: 1_000 },
} as const;

export const RUNTIME_LIMITS = {
  shutdownTimeoutMs: { min: 1, max: 600_000 },
  stageTimeoutMs: { min: 1, max: 600_000 },
  maxStages: { min: 0, max: 1_000 },
} as const;

export const DEFAULT_RETRY_CONFIG = Object.freeze({
  maxRetries: 2,
  baseDelayMs: 25,
  maxDelayMs: 2_000,
  jitter: 0.2,
});

export const DEFAULT_CIRCUIT_BREAKER_CONFIG = Object.freeze({
  failureThreshold: 5,
  successThreshold: 1,
  resetTimeoutMs: 10_000,
  halfOpenMaxCalls: 1,
});

export const DEFAULT_ADAPTER_CONFIG: Readonly<AdapterConfig> = Object.freeze({
  timeoutMs: 5_000,
  retry: DEFAULT_RETRY_CONFIG,
  circuitBreaker: DEFAULT_CIRCUIT_BREAKER_CONFIG,
  maxConcurrency: 16,
  enabled: true,
});

export const DEFAULT_RUNTIME_CONFIG: Readonly<RuntimeConfig> = Object.freeze({
  shutdownTimeoutMs: 5_000,
  stageTimeoutMs: 30_000,
  failFast: true,
  continueOnError: false,
});

export const METRIC_NAMES = Object.freeze({
  adapterCalls: 'gnct.adapter.calls',
  adapterFailures: 'gnct.adapter.failures',
  adapterRetries: 'gnct.adapter.retries',
  adapterDurationMs: 'gnct.adapter.duration_ms',
  circuitStateChanges: 'gnct.circuit.state_changes',
  circuitRejected: 'gnct.circuit.rejected',
  runtimeStages: 'gnct.runtime.stages',
  runtimeStageDurationMs: 'gnct.runtime.stage_duration_ms',
  runtimeShutdown: 'gnct.runtime.shutdown',
  runtimeActiveOperations: 'gnct.runtime.active_operations',
});

export const DEFAULT_DATA_CONFIG: Readonly<DataAccessConfig> = Object.freeze({
  timeoutMs: 5_000,
  retries: 2,
  retryDelayMs: 20,
  maxPayloadBytes: 2 * 1024 * 1024,
  degradation: 'fail-fast',
  cacheEnabled: true,
});

export const DEFAULT_CONFIG: Readonly<AppConfig> = Object.freeze({
  rootDir: '.',
  batchSize: 60,
  maxFileBytes: 512 * 1024,
  maxSourceUrls: 300,
  strict: true,
  respectHiddenDirectories: true,
});

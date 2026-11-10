import type { MetricRecord } from './types.ts';

export interface MetricsSink {
  record(metric: MetricRecord): void;
}

export interface MetricsOptions {
  sink?: MetricsSink;
  clock?: () => number;
  maxHistory?: number;
}


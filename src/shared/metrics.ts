import type { MetricRecord } from './types.ts';

export interface MetricsSink {
  record(metric: MetricRecord): void;
}

export interface MetricsOptions {
  sink?: MetricsSink;
  clock?: () => number;
  maxHistory?: number;
}

export interface MetricsRegistry {
  increment(name: string, labels?: Record<string, string | number>, value?: number, unit?: MetricRecord['unit']): void;
  gauge(name: string, value: number, labels?: Record<string, string | number>, unit?: MetricRecord['unit']): void;
  snapshot(): readonly MetricRecord[];
  clear(): void;
}

function safeLabels(labels: Record<string, string | number> = {}): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(labels)) {
    if (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) {
      result[key] = value;
    }
  }
  return result;
}

export function createMetrics(options: MetricsOptions = {}): MetricsRegistry {
  const maxHistory = options.maxHistory ?? 1_000;
  const clock = options.clock ?? (() => Date.now());
  const history: MetricRecord[] = [];

  function push(
    name: string,
    value: number,
    labels: Record<string, string | number>,
    unit?: MetricRecord['unit'],
  ): void {
    if (!Number.isFinite(value)) return;
    const record: MetricRecord = {
      name,
      value,
      labels: safeLabels(labels),
      timestamp: clock(),
      ...(unit === undefined ? {} : { unit }),
    };
    options.sink?.record(record);
    if (maxHistory <= 0) return;
    history.push(record);
    if (history.length > maxHistory) history.splice(0, history.length - maxHistory);
  }

  return {
    increment(name, labels, value = 1, unit = 'count') {
      push(name, value, labels, unit);
    },
    gauge(name, value, labels, unit = 'count') {
      push(name, value, labels, unit);
    },
    snapshot() {
      return [...history];
    },
    clear() {
      history.length = 0;
    },
  };
}

export const defaultMetrics: MetricsRegistry = createMetrics();

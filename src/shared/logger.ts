export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warn', 'error'];

export interface LogSink {
  write(line: string, level: LogLevel): void;
}

export interface LoggerOptions {
  level?: LogLevel;
  sink?: LogSink;
  scope?: string;
  clock?: () => Date;
}

export interface Logger {
  readonly level: LogLevel;
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  child(scope: string): Logger;
}

function defaultSink(): LogSink {
  return {
    write(line, level) {
      if (level === 'error') console.error(line);
      else if (level === 'warn') console.warn(line);
      else console.log(line);
    },
  };
}

export function shouldLog(level: LogLevel, minimum: LogLevel): boolean {
  return LOG_LEVELS.indexOf(level) >= LOG_LEVELS.indexOf(minimum);
}

export function formatLogEntry(
  level: LogLevel,
  message: string,
  scope = '',
  meta: Record<string, unknown> = {},
  timestamp: Date = new Date(),
): string {
  const parts = [timestamp.toISOString(), level.toUpperCase()];
  if (scope.length > 0) parts.push(`[${scope}]`);
  parts.push(message);
  const keys = Object.keys(meta);
  if (keys.length > 0) {
    parts.push(JSON.stringify(meta));
  }
  return parts.join(' ');
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const minimum = options.level ?? 'info';
  const sink = options.sink ?? defaultSink();
  const scope = options.scope ?? '';
  const clock = options.clock ?? (() => new Date());

  function emit(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    if (!shouldLog(level, minimum)) return;
    sink.write(formatLogEntry(level, message, scope, meta, clock()), level);
  }

  return {
    level: minimum,
    debug: (message, meta) => emit('debug', message, meta),
    info: (message, meta) => emit('info', message, meta),
    warn: (message, meta) => emit('warn', message, meta),
    error: (message, meta) => emit('error', message, meta),
    child: (childScope) => createLogger({
      level: minimum,
      sink,
      scope: scope.length > 0 ? `${scope}:${childScope}` : childScope,
      clock,
    }),
  };
}

export const defaultLogger: Logger = createLogger();

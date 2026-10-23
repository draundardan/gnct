import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AppError,
  CONFIG_LIMITS,
  DEFAULT_CONFIG,
  LOG_LEVELS,
  assertSafeInteger,
  createLogger,
  err,
  flatMapResult,
  formatError,
  formatLogEntry,
  hasMarkdownExtension,
  isAppError,
  isErr,
  isOk,
  loadConfig,
  mapResult,
  normalizeLineEndings,
  ok,
  parseBooleanOption,
  parseIntegerOption,
  resolveConfigFromEnv,
  resultFrom,
  shouldLog,
  splitNonEmptyLines,
  stripUndefined,
  toAppError,
  toPosixPath,
  truncateText,
  unwrap,
  unwrapOr,
  validateConfig,
} from '../src/shared/index.ts';

describe('result helpers', () => {
  it('wraps success and failure values', () => {
    assert.deepEqual(ok(42), { ok: true, value: 42 });
    const failed = err('INVALID_CONFIG', 'bad');
    assert.equal(failed.ok, false);
    assert.equal(failed.error.code, 'INVALID_CONFIG');
    assert.equal(failed.error.message, 'bad');
    assert.equal(isOk(ok(1)), true);
    assert.equal(isErr(failed), true);
  });

  it('maps and flat-maps only successful results, preserving errors', () => {
    assert.deepEqual(mapResult(ok(2), (n) => n * 3), ok(6));
    assert.deepEqual(flatMapResult(ok(2), (n) => ok(n + 1)), ok(3));
    const failed = err('IO_ERROR', 'disk');
    assert.equal(mapResult(failed, () => 1), failed);
    assert.equal(flatMapResult(failed, () => ok(1)), failed);
    assert.equal(flatMapResult(ok(5), () => failed), failed);
  });

  it('unwraps with fallback or throws AppError', () => {
    assert.equal(unwrap(ok('yes')), 'yes');
    assert.throws(() => unwrap(err('IO_ERROR', 'boom')), (error) => error instanceof AppError && error.code === 'IO_ERROR');
    assert.equal(unwrapOr(err('IO_ERROR', 'boom'), 'fallback'), 'fallback');
  });

  it('converts thrown values into typed errors with context', () => {
    const fromString = resultFrom(() => { throw 'broken'; }, 'INVALID_CONFIG', 'parse');
    assert.equal(fromString.ok, false);
    assert.equal(fromString.error.code, 'INVALID_CONFIG');
    assert.match(fromString.error.message, /^parse: broken$/);

    const fromValue = resultFrom(() => 7);
    assert.deepEqual(fromValue, ok(7));
  });
});

describe('error helpers', () => {
  it('preserves AppError and wraps standard errors', () => {
    const original = new AppError('CLI_ERROR', 'bad flag');
    assert.equal(toAppError(original), original);
    const wrapped = toAppError(new Error('oops'), 'REPORT_ERROR');
    assert.equal(wrapped.code, 'REPORT_ERROR');
    assert.equal(wrapped.message, 'oops');
    assert.equal(isAppError(wrapped), true);
    assert.equal(toAppError(123).message, '123');
  });

  it('formats errors with code and optional stack', () => {
    const error = new AppError('IO_ERROR', 'missing file');
    assert.equal(formatError(error), '[IO_ERROR] missing file');
    assert.ok(formatError(error, true).includes('[IO_ERROR] missing file\n'));
  });
});

describe('logger helpers', () => {
  it('filters by level and formats entries with scope and metadata', () => {
    const lines = [];
    const stamp = new Date('2026-10-23T12:00:00.000Z');
    const logger = createLogger({
      level: 'warn',
      clock: () => stamp,
      sink: { write: (line, level) => lines.push(`${level}:${line}`) },
    });
    logger.debug('hidden');
    logger.info('hidden');
    logger.warn('careful', { count: 2 });
    logger.error('failed');
    assert.equal(lines.length, 2);
    assert.equal(
      lines[0],
      'warn:2026-10-23T12:00:00.000Z WARN careful {"count":2}',
    );
    assert.equal(shouldLog('error', 'warn'), true);
    assert.equal(shouldLog('debug', 'info'), false);
    assert.equal(LOG_LEVELS.length, 4);
  });

  it('creates scoped child loggers', () => {
    const lines = [];
    const logger = createLogger({
      level: 'info',
      clock: () => new Date('2026-10-23T00:00:00.000Z'),
      sink: { write: (line) => lines.push(line) },
    });
    logger.child('parser').info('start');
    assert.equal(lines[0], '2026-10-23T00:00:00.000Z INFO [parser] start');
    assert.equal(formatLogEntry('info', 'start', '', {}, stamp), '2026-10-23T12:00:00.000Z INFO start');
  });
});

describe('utility helpers', () => {
  it('normalizes line endings and strips empty lines', () => {
    assert.equal(normalizeLineEndings('a\r\nb\rc'), 'a\nb\nc');
    assert.deepEqual(splitNonEmptyLines(' a \r\n\n  b  \r c '), ['a', 'b', 'c']);
  });

  it('strips undefined keys and trims text', () => {
    assert.deepEqual(stripUndefined({ a: 1, b: undefined, c: 0 }), { a: 1, c: 0 });
    assert.equal(truncateText('abcdef', 3), 'abc…');
    assert.equal(truncateText('ab', 3), 'ab');
    assert.equal(truncateText('abc', 0), '');
  });

  it('handles paths, markdown extensions and integer bounds', () => {
    assert.equal(toPosixPath('a\\b\\c.md'), 'a/b/c.md');
    assert.equal(hasMarkdownExtension('READ.MD'), true);
    assert.equal(hasMarkdownExtension('notes.txt'), false);
    assert.doesNotThrow(() => assertSafeInteger(5, 'limit', 1, 10));
    assert.throws(() => assertSafeInteger(0, 'limit', 1, 10), AppError);
    assert.throws(() => assertSafeInteger(1.5, 'limit', 1, 10), AppError);
  });
});

describe('config loading and validation', () => {
  it('exposes frozen defaults within configured limits', () => {
    assert.equal(Object.isFrozen(DEFAULT_CONFIG), true);
    assert.ok(DEFAULT_CONFIG.batchSize >= CONFIG_LIMITS.batchSize.min);
    assert.deepEqual(loadConfig().value, DEFAULT_CONFIG);
  });

  it('merges overrides and trims rootDir', () => {
    const result = loadConfig({ rootDir: '  ./docs  ', batchSize: 10, strict: false });
    assert.equal(result.ok, true);
    assert.equal(result.value.rootDir, './docs');
    assert.equal(result.value.batchSize, 10);
    assert.equal(result.value.strict, false);
  });

  it('rejects out-of-range and wrong-typed config values', () => {
    assert.equal(loadConfig({ rootDir: '   ' }).error.code, 'INVALID_CONFIG');
    assert.equal(loadConfig({ batchSize: 0 }).error.code, 'INVALID_CONFIG');
    assert.equal(loadConfig({ maxSourceUrls: -1 }).error.code, 'INVALID_CONFIG');
    assert.equal(loadConfig({ maxFileBytes: CONFIG_LIMITS.maxFileBytes.max + 1 }).error.code, 'INVALID_CONFIG');
    assert.equal(validateConfig({ ...DEFAULT_CONFIG, strict: 'yes' }).ok, false);
  });

  it('parses integer and boolean options with strict validation', () => {
    assert.deepEqual(parseIntegerOption(' 12 ', 'OPT'), ok(12));
    assert.equal(parseIntegerOption('-1', 'OPT').ok, false);
    assert.equal(parseIntegerOption('abc', 'OPT').ok, false);
    assert.equal(parseIntegerOption(undefined, 'OPT').ok, false);
    assert.equal(parseIntegerOption('99999999999999999999', 'OPT').ok, false);
    assert.deepEqual(parseBooleanOption('YES', 'OPT'), ok(true));
    assert.deepEqual(parseBooleanOption('0', 'OPT'), ok(false));
    assert.equal(parseBooleanOption('maybe', 'OPT').ok, false);
    assert.equal(parseBooleanOption(undefined, 'OPT').ok, false);
  });

  it('applies env overrides with explicit overrides taking precedence', () => {
    const fromEnv = resolveConfigFromEnv({
      GNCT_ROOT_DIR: '/data',
      GNCT_BATCH_SIZE: '25',
      GNCT_MAX_FILE_BYTES: '1024',
      GNCT_MAX_SOURCE_URLS: '50',
      GNCT_STRICT: 'no',
    });
    assert.equal(fromEnv.ok, true);
    assert.equal(fromEnv.value.rootDir, '/data');
    assert.equal(fromEnv.value.batchSize, 25);
    assert.equal(fromEnv.value.maxFileBytes, 1024);
    assert.equal(fromEnv.value.maxSourceUrls, 50);
    assert.equal(fromEnv.value.strict, false);

    const overridden = resolveConfigFromEnv({ GNCT_BATCH_SIZE: '25' }, { batchSize: 4 });
    assert.equal(overridden.value.batchSize, 4);
    assert.equal(resolveConfigFromEnv({ GNCT_BATCH_SIZE: 'nope' }).ok, false);
    assert.equal(resolveConfigFromEnv({ GNCT_STRICT: 'nope' }).ok, false);
  });
});

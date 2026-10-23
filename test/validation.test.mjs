import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOCUMENT_ID_PATTERN,
  extractDocumentLines,
  isValidCalendarDateTime,
  issue,
  parseArticle,
  parseDocument,
  toDocumentRecord,
  validateDocument,
  validateDocumentSize,
  validateSourceUrl,
  validateUpdatedAt,
} from '../src/validation/index.ts';
import { DEFAULT_CONFIG, loadConfig } from '../src/shared/index.ts';

const validContent = [
  '2026 中国国际数字贸易博览会',
  '更新时间：2026-09-24 20:58',
  '栏目：AI Builders Digest 主题：数字经济赋能开放合作',
  '',
  '摘要',
  '本届展会聚焦数字孪生与跨境数据流通。',
  '正文',
  '当前，世界经济数字化转型步伐加快。',
  '一、国内时政',
  '算力中心建设持续推进。',
  '｜来源：https://example.com/a',
  '二、国际观察',
  '全球规则加速形成。',
  '｜来源：https://example.org/b',
].join('\n');

describe('validation rules', () => {
  it('validates calendar dates including leap years', () => {
    assert.equal(isValidCalendarDateTime(2024, 2, 29, 23, 59), true);
    assert.equal(isValidCalendarDateTime(2026, 2, 29, 0, 0), false);
    assert.equal(isValidCalendarDateTime(2026, 13, 1, 0, 0), false);
    assert.equal(isValidCalendarDateTime(2026, 1, 1, 24, 0), false);
    assert.equal(isValidCalendarDateTime(2026, 1, 1, 0, 60), false);
  });

  it('parses updatedAt and rejects malformed headers', () => {
    assert.deepEqual(validateUpdatedAt('更新时间：2026-09-24 20:58', 'a.md').value, {
      dateTime: '2026-09-24 20:58',
      datePart: '2026-09-24',
    });
    assert.equal(validateUpdatedAt(undefined, 'a.md').error.code, 'INVALID_UPDATED_AT');
    assert.equal(validateUpdatedAt('更新时间：2026-02-30 20:58', 'a.md').error.code, 'INVALID_UPDATED_AT');
  });

  it('requires https source URLs with dotted hostnames', () => {
    assert.equal(validateSourceUrl('https://example.com/a?x=1', 'a.md'), null);
    assert.equal(validateSourceUrl('http://example.com', 'a.md').code, 'INVALID_SOURCE_URL');
    assert.equal(validateSourceUrl('https://localhost/a', 'a.md').code, 'INVALID_SOURCE_URL');
    assert.equal(validateSourceUrl('not-a-url', 'a.md').code, 'INVALID_SOURCE_URL');
  });

  it('rejects zero, negative, NaN and oversized documents', () => {
    assert.equal(validateDocumentSize(100, DEFAULT_CONFIG, 'a.md'), null);
    for (const bytes of [0, -5, Number.NaN, DEFAULT_CONFIG.maxFileBytes + 1]) {
      assert.equal(validateDocumentSize(bytes, DEFAULT_CONFIG, 'a.md').code, 'FILE_TOO_LARGE');
    }
  });

  it('creates issues with default and custom severity', () => {
    assert.deepEqual(issue('MISSING_TITLE', 'a.md', 'empty'), {
      code: 'MISSING_TITLE',
      path: 'a.md',
      message: 'empty',
      severity: 'error',
    });
    assert.equal(issue('MISSING_SUMMARY', 'a.md', 'empty', 'warning').severity, 'warning');
  });
});

describe('line extraction', () => {
  it('extracts header, summary, narrative, sections and source URLs', () => {
    const extracted = extractDocumentLines(validContent.replace(/\n/g, '\r\n'));
    assert.equal(extracted.title, '2026 中国国际数字贸易博览会');
    assert.equal(extracted.column, 'AI Builders Digest');
    assert.equal(extracted.topic, '数字经济赋能开放合作');
    assert.equal(extracted.summary, '本届展会聚焦数字孪生与跨境数据流通。');
    assert.deepEqual(extracted.sourceUrls, ['https://example.com/a', 'https://example.org/b']);
    assert.deepEqual(extracted.sections, ['一、国内时政', '二、国际观察']);
    assert.equal(extracted.body.includes('｜来源：'), false);
  });
});

describe('article parser', () => {
  it('parses a well-formed article into structured data', () => {
    const result = parseArticle(validContent, 'abcde-12345.md');
    assert.equal(result.ok, true);
    assert.equal(result.value.title, '2026 中国国际数字贸易博览会');
    assert.equal(result.value.updatedAt, '2026-09-24 20:58');
    assert.equal(result.value.datePart, '2026-09-24');
    assert.equal(result.value.sourceUrls.length, 2);
    assert.equal(result.value.sections.length, 2);
  });

  it('converts to a DocumentRecord with id, charCount and URLs', () => {
    const result = toDocumentRecord('abcde-12345.md', validContent);
    assert.equal(result.ok, true);
    assert.equal(result.value.id, 'abcde-12345');
    assert.equal(result.value.charCount, validContent.length);
    assert.equal(result.value.sourceUrls.length, 2);
  });

  it('rejects invalid dates and missing 摘要/正文 sections', () => {
    assert.equal(parseArticle('Title\n更新时间：bad\n栏目：A 主题：B\n摘要\nS\n正文\nB', 'x.md').ok, false);
    assert.equal(parseArticle('Title\n更新时间：2026-09-24 20:58\n栏目：A 主题：B\n正文\nB', 'x.md').error.code, 'MISSING_SUMMARY');
    assert.equal(parseArticle('Title\n更新时间：2026-09-24 20:58\n栏目：A 主题：B\n摘要\nS', 'x.md').error.code, 'MISSING_SUMMARY');
  });
});

describe('document validator', () => {
  it('accepts a valid document without issues', () => {
    const config = loadConfig().value;
    const parsed = parseDocument({ fileName: 'abcde-12345.md', content: validContent, bytes: validContent.length }, config);
    assert.equal(parsed.ok, true);
    assert.deepEqual(parsed.value.issues, []);
    assert.equal(DOCUMENT_ID_PATTERN.test(parsed.value.record.id), true);
    assert.deepEqual(validateDocument({ fileName: 'abcde-12345.md', content: validContent, bytes: validContent.length }, config).value, parsed.value.record);
  });

  it('collects multiple issues for malformed documents', () => {
    const config = loadConfig().value;
    const content = '\n更新时间：2026-02-30 20:58\n栏目：  主题：\n摘要\n正文\n｜来源：http://bad.example';
    const parsed = parseDocument({ fileName: 'BAD.md', content, bytes: 0, path: 'docs/BAD.md' }, config);
    const codes = parsed.value.issues.map((item) => item.code);
    assert.deepEqual(codes, [
      'INVALID_FILE_NAME',
      'FILE_TOO_LARGE',
      'MISSING_TITLE',
      'INVALID_UPDATED_AT',
      'MISSING_COLUMN',
      'MISSING_SUMMARY',
      'INVALID_SOURCE_URL',
    ]);
    assert.ok(parsed.value.issues.every((item) => item.path === 'docs/BAD.md'));
    assert.equal(validateDocument({ fileName: 'BAD.md', content, bytes: 0 }, config).error.code, 'INVALID_FILE_NAME');
  });

  it('enforces maxSourceUrls using config limits', () => {
    const config = loadConfig({ maxSourceUrls: 1 }).value;
    const sourceLines = [
      '｜来源：https://example.com/1',
      '｜来源：https://example.com/2',
    ];
    const content = [
      'Title',
      '更新时间：2026-09-24 20:58',
      '栏目：A 主题：B',
      '摘要',
      'Summary',
      '正文',
      ...sourceLines,
    ].join('\n');
    const parsed = parseDocument({ fileName: 'abcde-12345.md', content, bytes: content.length }, config);
    assert.equal(parsed.value.issues[0].code, 'TOO_MANY_SOURCES');
  });
});

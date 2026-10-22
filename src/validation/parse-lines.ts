import {
  BODY_HEADING,
  HEADER_COLUMN_PATTERN,
  SECTION_HEADING_PATTERN,
  SOURCE_LINE_PREFIX,
  SUMMARY_HEADING,
} from '../shared/constants.ts';
import { splitNonEmptyLines } from '../shared/utils.ts';

export interface ExtractedDocumentLines {
  lines: string[];
  title: string;
  column: string;
  topic: string;
  summaryIndex: number;
  bodyIndex: number;
  summary: string;
  sourceUrls: string[];
  narrativeLines: string[];
  sections: string[];
}

export function extractDocumentLines(content: string): ExtractedDocumentLines {
  const lines = splitNonEmptyLines(content);
  const header = lines[2] === undefined ? null : HEADER_COLUMN_PATTERN.exec(lines[2]);
  const summaryIndex = lines.indexOf(SUMMARY_HEADING);
  const bodyIndex = lines.indexOf(BODY_HEADING);
  const endOfSummary = bodyIndex > summaryIndex ? bodyIndex : summaryIndex + 5;
  const summary = summaryIndex >= 0
    ? lines.slice(summaryIndex + 1, endOfSummary).join('\n').trim()
    : '';

  const sourceUrls: string[] = [];
  const narrativeLines: string[] = [];
  const sections: string[] = [];
  const bodyLines = lines.slice(bodyIndex >= 0 ? bodyIndex + 1 : 0);

  for (const line of bodyLines) {
    if (line.startsWith(SOURCE_LINE_PREFIX)) {
      const url = line.slice(SOURCE_LINE_PREFIX.length).trim();
      if (url.length > 0) sourceUrls.push(url);
    } else {
      narrativeLines.push(line);
      if (SECTION_HEADING_PATTERN.test(line)) sections.push(line);
    }
  }

  return {
    lines,
    title: lines[0] ?? '',
    column: header?.[1]?.trim() ?? '',
    topic: header?.[2]?.trim() ?? '',
    summaryIndex,
    bodyIndex,
    summary,
    sourceUrls,
    narrativeLines,
    sections,
  };
}

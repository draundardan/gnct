import { ok, type Result } from '../../shared/errors.ts';
import type { AppConfig, DocumentRecord, InventoryBatch, InventoryStats } from '../../shared/types.ts';

export function createBatches<T>(items: T[], batchSize: number): InventoryBatch<T>[] {
  if (batchSize < 1) return [];
  const batches: InventoryBatch<T>[] = [];
  for (let index = 0, offset = 0; offset < items.length; index += 1, offset += batchSize) {
    batches.push({ index, records: items.slice(offset, offset + batchSize) });
  }
  return batches;
}

export function computeInventoryStats(
  records: DocumentRecord[],
  batches: InventoryBatch<DocumentRecord>[],
  skippedCount = 0,
): InventoryStats {
  let totalChars = 0;
  let sourceUrlCount = 0;
  for (const record of records) {
    totalChars += record.charCount;
    sourceUrlCount += record.sourceUrls.length;
  }
  return {
    fileCount: records.length + skippedCount,
    validCount: records.length,
    batchCount: batches.length,
    totalChars,
    sourceUrlCount,
    skippedCount,
  };
}

export function collectFiles(dir: string, config: AppConfig): Result<string[]> {
  return collectFilesFromFs(dir, config, (path, withFileTypes) => withFileTypes
    ? readdirWithTypes(path)
    : readdirNames(path));
}

type ReaddirFn = (path: string, withFileTypes: boolean) => Result<Array<{ name: string; isDirectory: () => boolean; isFile: () => boolean }>>;

import { readdirSync } from 'node:fs';

function readdirWithTypes(path: string): Result<Array<{ name: string; isDirectory: () => boolean; isFile: () => boolean }>> {
  try {
    return ok(readdirSync(path, { withFileTypes: true }));
  } catch (error) {
    return { ok: false, error: toIoError(error, path) };
  }
}

function readdirNames(path: string): Result<Array<{ name: string; isDirectory: () => boolean; isFile: () => boolean }>> {
  try {
    return ok(readdirSync(path).map((name) => ({
      name,
      isDirectory: () => false,
      isFile: () => true,
    })));
  } catch (error) {
    return { ok: false, error: toIoError(error, path) };
  }
}

function toIoError(error: unknown, path: string) {
  return Object.assign(new Error(`Cannot read directory "${path}": ${String(error)}`), {
    code: 'IO_ERROR' as const,
  });
}

export function collectFilesFromFs(dir: string, config: AppConfig, readdir: ReaddirFn): Result<string[]> {
  const result: string[] = [];
  const stack: string[] = [dir];
  while (stack.length > 0) {
    const current = stack.pop() ?? dir;
    const listing = readdir(current, true);
    if (!listing.ok) return listing;
    for (const entry of listing.value) {
      if (config.respectHiddenDirectories && entry.name.startsWith('.')) continue;
      if (entry.isDirectory()) {
        stack.push(`${current}/${entry.name}`);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        result.push(`${current}/${entry.name}`);
      }
    }
  }
  result.sort((a, b) => a.localeCompare(b, 'en'));
  return ok(result);
}

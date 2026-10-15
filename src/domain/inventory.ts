import { err, ok, type Result } from '../shared/errors.ts';
import type { AppConfig, DocumentRecord, InventoryBatch, InventoryStats } from '../shared/types.ts';

export function createBatches<T>(items: readonly T[], batchSize: number): InventoryBatch<T>[] {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) {
    return [];
  }
  const batches: InventoryBatch<T>[] = [];
  for (let index = 0, offset = 0; offset < items.length; index += 1, offset += batchSize) {
    batches.push({ index, records: items.slice(offset, offset + batchSize) });
  }
  return batches;
}

export function computeInventoryStats(
  records: readonly DocumentRecord[],
  batches: readonly InventoryBatch<DocumentRecord>[],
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

export interface CorpusValidationSummary {
  stats: InventoryStats;
  duplicates: string[];
  batches: InventoryBatch<DocumentRecord>[];
}

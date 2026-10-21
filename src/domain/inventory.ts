import { err, ok, type Result } from '../shared/result.ts';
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

export function summarizeCorpus(
  records: readonly DocumentRecord[],
  config: AppConfig,
  skippedCount = 0,
): Result<CorpusValidationSummary> {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const record of records) {
    if (seen.has(record.id)) duplicates.push(record.id);
    seen.add(record.id);
  }
  if (duplicates.length > 0) {
    return err('DUPLICATE_DOCUMENT_ID', `Duplicate document ids: ${duplicates.slice(0, 5).join(', ')}`);
  }
  const batches = createBatches(records, config.batchSize);
  return ok({
    stats: computeInventoryStats(records, batches, skippedCount),
    duplicates,
    batches,
  });
}

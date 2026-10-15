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

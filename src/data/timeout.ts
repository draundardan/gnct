import { dataError, isRetryableDataError, classifyDataFailure } from './errors.ts';
import type { DataAccessError, DataErrorOptions } from './errors.ts';
import type { Result } from '../shared/result.ts';
import { failure } from '../shared/result.ts';
import type { DataAccessConfig } from '../shared/types.ts';

export interface TimeoutHandle<T> {
  promise: Promise<T>;
  cancel: () => void;
}


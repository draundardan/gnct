import { AppError, err, ok, type Result } from '../shared/errors.ts';
import type { AppConfig } from '../shared/types.ts';

export const DEFAULT_CONFIG: Readonly<AppConfig> = Object.freeze({
  rootDir: '.',
  batchSize: 60,
  maxFileBytes: 512 * 1024,
  maxSourceUrls: 300,
  strict: true,
  respectHiddenDirectories: true,
});

export interface ConfigOverrides {
  rootDir?: string;
  batchSize?: number;
  maxFileBytes?: number;
  maxSourceUrls?: number;
  strict?: boolean;
  respectHiddenDirectories?: boolean;
}


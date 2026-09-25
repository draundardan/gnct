import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { err, ok, type Result } from '../shared/errors.ts';
import type { AppConfig } from '../shared/types.ts';

export interface ScannedFile {
  fileName: string;
  relativePath: string;
  absolutePath: string;
  bytes: number;
}

export type DirectoryLister = (path: string) => Result<string[]>;
export type FileStatGetter = (path: string) => Result<{ isDirectory: boolean; isFile: boolean; bytes: number }>;

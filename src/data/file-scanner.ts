import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { ok, resultFrom, type Result } from '../shared/result.ts';
import type { AppConfig } from '../shared/types.ts';
import { hasMarkdownExtension, toPosixPath, stripUndefined } from '../shared/utils.ts';

export interface ScannedFile {
  fileName: string;
  relativePath: string;
  absolutePath: string;
  bytes: number;
}

export type DirectoryLister = (path: string) => Result<string[]>;
export type FileStatGetter = (path: string) => Result<{ isDirectory: boolean; isFile: boolean; bytes: number }>;
export type ReaddirFn = (
  path: string,
  withFileTypes: boolean,
) => Result<Array<{ name: string; isDirectory: () => boolean; isFile: () => boolean }>>;

export function listDirectoryEntries(path: string): Result<string[]> {
  try {
    return ok(readdirSync(path));
  } catch (error) {
    return err('IO_ERROR', `Cannot read directory "${path}"`, error);
  }
}

export function statPath(path: string): Result<{ isDirectory: boolean; isFile: boolean; bytes: number }> {
  try {
    const stats = statSync(path);
    return ok({ isDirectory: stats.isDirectory(), isFile: stats.isFile(), bytes: stats.size });
  } catch (error) {
    return err('IO_ERROR', `Cannot stat path "${path}"`, error);
  }
}

export function scanMarkdownFiles(
  config: AppConfig,
  deps: { listDirectory?: DirectoryLister; statPath?: FileStatGetter } = {},
): Result<ScannedFile[]> {
  const root = resolve(config.rootDir);
  const listDirectory = deps.listDirectory ?? listDirectoryEntries;
  const statPathFn = deps.statPath ?? statPath;
  const found: ScannedFile[] = [];
  const visited = new Set<string>();
  const stack: string[] = [root];

  while (stack.length > 0) {
    const dir = stack.pop() ?? root;
    if (visited.has(dir)) continue;
    visited.add(dir);

    const listing = listDirectory(dir);
    if (!listing.ok) return listing;

    const names = [...listing.value].sort((a, b) => a.localeCompare(b, 'en'));
    for (const name of names) {
      if (config.respectHiddenDirectories && name.startsWith('.')) continue;
      const fullPath = join(dir, name);
      const info = statPathFn(fullPath);
      if (!info.ok) return info;
      if (info.value.isDirectory) {
        stack.push(fullPath);
      } else if (info.value.isFile && name.toLowerCase().endsWith('.md')) {
        found.push({
          fileName: name,
          relativePath: relative(root, fullPath).split(sep).join('/'),
          absolutePath: fullPath,
          bytes: info.value.bytes,
        });
      }
    }
  }
  return ok(found);
}

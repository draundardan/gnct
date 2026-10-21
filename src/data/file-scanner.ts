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
  return resultFrom(() => readdirSync(path), 'IO_ERROR', `Cannot read directory "${path}"`);
}

export function statPath(path: string): Result<{ isDirectory: boolean; isFile: boolean; bytes: number }> {
  return resultFrom(() => {
    const stats = statSync(path);
    return { isDirectory: stats.isDirectory(), isFile: stats.isFile(), bytes: stats.size };
  }, 'IO_ERROR', `Cannot stat path "${path}"`);
}

function readdirWithTypes(path: string): Result<Array<{ name: string; isDirectory: () => boolean; isFile: () => boolean }>> {
  return resultFrom(
    () => readdirSync(path, { withFileTypes: true }),
    'IO_ERROR',
    `Cannot read directory "${path}"`,
  );
}

function readdirNames(path: string): Result<Array<{ name: string; isDirectory: () => boolean; isFile: () => boolean }>> {
  return resultFrom(
    () => readdirSync(path).map((name) => ({ name, isDirectory: () => false, isFile: () => true })),
    'IO_ERROR',
    `Cannot read directory "${path}"`,
  );
}

export function collectFilesFromFs(
  dir: string,
  config: AppConfig,
  readdir: ReaddirFn,
): Result<string[]> {
  const result: string[] = [];
  const stack: string[] = [dir];
  const visited = new Set<string>();
  while (stack.length > 0) {
    const current = stack.pop() ?? dir;
    if (visited.has(current)) continue;
    visited.add(current);
    const listing = readdir(current, true);
    if (!listing.ok) return listing;
    for (const entry of listing.value) {
      if (config.respectHiddenDirectories && entry.name.startsWith('.')) continue;
      const fullPath = join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && hasMarkdownExtension(entry.name)) {
        result.push(toPosixPath(fullPath));
      }
    }
  }
  result.sort((a, b) => a.localeCompare(b, 'en'));
  return ok(result);
}

export function collectFiles(
  dir: string,
  config: AppConfig,
  readdir: ReaddirFn = (path, withFileTypes) => withFileTypes ? readdirWithTypes(path) : readdirNames(path),
): Result<string[]> {
  return collectFilesFromFs(dir, config, readdir);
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
      } else if (info.value.isFile && hasMarkdownExtension(name)) {
        found.push({
          fileName: name,
          relativePath: toPosixPath(relative(root, fullPath)),
          absolutePath: fullPath,
          bytes: info.value.bytes,
        });
      }
    }
  }
  return ok(found);
}

export function createScannerConfig(
  config: AppConfig,
  overrides: Partial<AppConfig> = {},
): AppConfig {
  return { ...config, ...stripUndefined(overrides) };
}

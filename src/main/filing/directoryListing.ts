import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { DiskFile, FolderRow, MaterialDetail } from '@shared/types/api';
import { isPathInside, pathKey } from '../core/paths';
import { fileExtension } from '../model/naming';

/** 读取归档根目录下真实存在的子文件夹及其中前 5 个示例文件名。 */
export async function readArchiveFolders(archiveRoot: string): Promise<FolderRow[]> {
  if (!archiveRoot) {
    return [];
  }
  const rootInfo = await stat(archiveRoot).catch(() => null);
  if (!rootInfo?.isDirectory()) {
    return [];
  }
  const entries = await readdir(archiveRoot, { withFileTypes: true }).catch(() => []);
  const used = new Set<number>();
  const folders: FolderRow[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const directory = path.join(archiveRoot, entry.name);
    const info = await stat(directory).catch(() => null);
    if (!info?.isDirectory()) {
      continue;
    }
    const nested = await readdir(directory, { withFileTypes: true }).catch(() => []);
    const fileNames = nested.filter((item) => item.isFile()).map((item) => item.name);
    folders.push({
      id: uniqueId(directory, used),
      label: entry.name,
      directory,
      createdAt: Math.round(info.mtimeMs),
      fileCount: fileNames.length,
      sampleFiles: fileNames.slice(0, 5)
    });
  }
  folders.sort((left, right) => left.label.localeCompare(right.label, 'zh-CN'));
  return folders;
}

/** 列出指定目录顶层的所有普通文件，并关联资料库中的 AI 摘要、标签与来源路径。 */
export async function describeDirectory(
  root: string,
  directory: string,
  lookup: (filePath: string) => MaterialDetail | null
): Promise<DiskFile[]> {
  if (!root || !directory || !isPathInside(directory, root)) {
    return [];
  }
  const info = await stat(directory).catch(() => null);
  if (!info?.isDirectory()) {
    return [];
  }
  const label = pathKey(directory) === pathKey(root) ? null : path.basename(directory);
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  const files: DiskFile[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }
    const full = path.join(directory, entry.name);
    const fileInfo = await stat(full).catch(() => null);
    if (!fileInfo?.isFile()) {
      continue;
    }
    const known = lookup(full);
    files.push({
      fileName: entry.name,
      extension: fileExtension(entry.name),
      sizeBytes: fileInfo.size,
      modifiedAt: Math.round(fileInfo.mtimeMs),
      path: full,
      originPath: known?.originPath ?? null,
      folderLabel: label ?? known?.folderLabel ?? null,
      stayReason: known?.stayReason ?? null,
      aiSummary: known?.aiSummary ?? null,
      tags: known?.tags ?? []
    });
  }
  files.sort((left, right) => right.modifiedAt - left.modifiedAt);
  return files;
}

function uniqueId(directory: string, used: Set<number>): number {
  let hash = 7;
  const key = pathKey(directory);
  for (let index = 0; index < key.length; index += 1) {
    hash = Math.imul(hash, 33) + key.charCodeAt(index);
  }
  let id = hash === 0 ? 1 : Math.abs(hash);
  while (used.has(id)) {
    id += 1;
  }
  used.add(id);
  return id;
}

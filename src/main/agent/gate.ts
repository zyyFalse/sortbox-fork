/**
 * 安全移动闸门：所有对用户文件的归档移动与事务撤销必须经此校验。
 * 强制校验目标目录严格位于归档根内，阻止路径穿越与非法文件名。
 */
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { sanitizeFolderLabel, sanitizeSuggestedFileName } from '@shared/filing/decide';
import { isPathInside } from '../core/paths';
import { FileActionError, moveFile, removeDirIfEmpty, restoreFile } from './move';

export interface CommitMoveResult {
  actualPath: string;
  folderDirectory: string;
  folderLabel: string;
  createdFolder: boolean;
  finalFileName: string;
  renamed: boolean;
}

export class MoveGate {
  constructor(private readonly archiveRoot: string) {}

  async commit(
    sourcePath: string,
    rawFolderLabel: string,
    suggestedName?: string | null
  ): Promise<CommitMoveResult> {
    const label = sanitizeFolderLabel(rawFolderLabel);
    if (!label) {
      throw new FileActionError(`不合法的文件夹名称：${rawFolderLabel}`);
    }
    const folderDirectory = path.join(this.archiveRoot, label);
    if (!isPathInside(folderDirectory, this.archiveRoot)) {
      throw new FileActionError('目标文件夹不在归档根目录内');
    }
    const existedBefore = Boolean((await stat(folderDirectory).catch(() => null))?.isDirectory());
    if (!existedBefore) {
      await mkdir(folderDirectory, { recursive: true });
    }
    const originalFileName = path.basename(sourcePath);
    const safeNewName = suggestedName ? sanitizeSuggestedFileName(suggestedName, originalFileName) : null;
    const targetFileName = safeNewName ?? originalFileName;
    const desired = path.join(folderDirectory, targetFileName);
    if (!isPathInside(desired, folderDirectory)) {
      throw new FileActionError('目标文件路径越界');
    }
    const moved = await moveFile(sourcePath, desired);
    return {
      actualPath: moved.actualPath,
      folderDirectory,
      folderLabel: label,
      createdFolder: !existedBefore,
      finalFileName: path.basename(moved.actualPath),
      renamed: Boolean(safeNewName) || moved.renamed
    };
  }

  async undo(currentPath: string, originalPath: string): Promise<{ restoredPath: string }> {
    return restoreFile(currentPath, originalPath);
  }

  async cleanupEmptyFolder(folderDirectory: string): Promise<boolean> {
    if (!isPathInside(folderDirectory, this.archiveRoot) || folderDirectory === this.archiveRoot) {
      return false;
    }
    return removeDirIfEmpty(folderDirectory);
  }
}

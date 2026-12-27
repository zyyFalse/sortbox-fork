/**
 * 唯一允许改动用户磁盘文件位置的模块。
 * 同名不覆盖（自动追加 _2），跨盘复制后核对文件大小再删除源文件；支持事务级安全撤销与空目录清理。
 */
import { copyFile, mkdir, readdir, rename, rmdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { pathKey } from '../core/paths';
import { withSuffix } from '../model/naming';

export class FileActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FileActionError';
  }
}

async function unusedTarget(desiredTargetAbs: string): Promise<string> {
  const directory = path.dirname(desiredTargetAbs);
  const fileName = path.basename(desiredTargetAbs);
  for (let index = 1; index <= 999; index += 1) {
    const candidate = path.join(directory, withSuffix(fileName, index));
    try {
      await stat(candidate);
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? String(error.code) : '';
      if (code === 'ENOENT') {
        return candidate;
      }
      throw error;
    }
  }
  throw new FileActionError('无法生成不冲突的文件名');
}

export async function moveFile(
  sourceAbs: string,
  desiredTargetAbs: string
): Promise<{ actualPath: string; renamed: boolean }> {
  await mkdir(path.dirname(desiredTargetAbs), { recursive: true });
  if (pathKey(sourceAbs) === pathKey(desiredTargetAbs)) {
    throw new FileActionError('目标与源相同');
  }
  const actualPath = await unusedTarget(desiredTargetAbs);
  const renamed = pathKey(actualPath) !== pathKey(desiredTargetAbs);
  try {
    await rename(sourceAbs, actualPath);
    return { actualPath, renamed };
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? String(error.code) : '';
    if (code !== 'EXDEV') {
      throw new FileActionError(error instanceof Error ? error.message : '移动失败');
    }
  }
  try {
    await copyFile(sourceAbs, actualPath);
    const sourceStat = await stat(sourceAbs);
    const targetStat = await stat(actualPath);
    if (sourceStat.size !== targetStat.size) {
      throw new Error('大小不一致');
    }
    await unlink(sourceAbs);
    return { actualPath, renamed };
  } catch (error) {
    try {
      await unlink(actualPath);
    } catch {
      // 半截目标可能尚未写入，源文件仍保留在原处。
    }
    const reason = error instanceof Error ? error.message : '未知原因';
    throw new FileActionError(`跨盘移动失败：${reason}`);
  }
}

/** 安全撤销移动：仅当归档文件仍存在时移回原路径，避免覆盖后来的同名文件。 */
export async function restoreFile(
  currentAbs: string,
  originalAbs: string
): Promise<{ restoredPath: string }> {
  const exists = await stat(currentAbs).catch(() => null);
  if (!exists?.isFile()) {
    throw new FileActionError('归档文件已不存在或已被手动移走');
  }
  const moved = await moveFile(currentAbs, originalAbs);
  return { restoredPath: moved.actualPath };
}

/** 仅当新建的归档目录在撤销后完全为空时才清理该目录。 */
export async function removeDirIfEmpty(dirAbs: string): Promise<boolean> {
  const entries = await readdir(dirAbs).catch(() => null);
  if (!entries || entries.length > 0) {
    return false;
  }
  try {
    await rmdir(dirAbs);
    return true;
  } catch {
    return false;
  }
}

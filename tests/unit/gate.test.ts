import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MoveGate } from '../../src/main/agent/gate';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'sortbox-gate-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('MoveGate transaction and undo', () => {
  it('moves with smart rename, avoids collisions, and undoes cleanly with empty folder cleanup', async () => {
    const root = makeTempDir();
    const inbox = path.join(root, 'inbox');
    const archive = path.join(root, 'archive');
    mkdirSync(inbox, { recursive: true });
    mkdirSync(archive, { recursive: true });

    const src = path.join(inbox, '12345.pdf');
    writeFileSync(src, 'hello-pdf-bytes');

    const gate = new MoveGate(archive);
    const moved = await gate.commit(src, '数据挖掘', '数据挖掘_实验三.pdf');
    expect(moved.createdFolder).toBe(true);
    expect(moved.finalFileName).toBe('数据挖掘_实验三.pdf');
    expect(existsSync(src)).toBe(false);
    expect(existsSync(moved.actualPath)).toBe(true);

    // 碰撞不覆盖，自动追加 _2
    const src2 = path.join(inbox, 'other.pdf');
    writeFileSync(src2, 'second-file');
    const moved2 = await gate.commit(src2, '数据挖掘', '数据挖掘_实验三.pdf');
    expect(moved2.finalFileName).toBe('数据挖掘_实验三_2.pdf');

    // 撤销后还原到原路径
    const restored1 = await gate.undo(moved.actualPath, src);
    expect(restored1.restoredPath).toBe(src);
    expect(readFileSync(src, 'utf8')).toBe('hello-pdf-bytes');
    // 还有另一个文件，目录不能被误删
    expect(await gate.cleanupEmptyFolder(moved.folderDirectory)).toBe(false);

    // 第二个文件也撤销后，空目录被清理
    await gate.undo(moved2.actualPath, src2);
    expect(await gate.cleanupEmptyFolder(moved.folderDirectory)).toBe(true);
    expect(existsSync(moved.folderDirectory)).toBe(false);
  });

  it('rejects illegal folder labels', async () => {
    const root = makeTempDir();
    const gate = new MoveGate(path.join(root, 'archive'));
    const src = path.join(root, 'a.txt');
    writeFileSync(src, 'abc');
    await expect(gate.commit(src, '..')).rejects.toThrow('不合法的文件夹名称');
  });
});

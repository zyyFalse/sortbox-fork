import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { IAgentEngine } from '../../src/main/agent/filingAgent';
import { SortboxBackend } from '../../src/main/app/SortboxBackend';
import { Database } from '../../src/main/storage/sqlite/Database';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'sortbox-workflow-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function createMockAgent(): IAgentEngine {
  return {
    testConnection: () => Promise.resolve({ ok: true, latencyMs: 42, message: '连接正常', modelEcho: 'qwen-plus' }),
    planBatch: (_endpoint, req) =>
      Promise.resolve(
        req.files.map((f) => ({
          filePath: f.filePath,
          action: 'move' as const,
          targetFolder: f.fileName.includes('1') ? '数据挖掘课件' : '数据挖掘原理',
          isNewFolder: true,
          suggestedName: f.fileName === '1.txt' ? '数据挖掘_关联规则笔记.txt' : null,
          applyRename: f.fileName === '1.txt',
          aiSummary: `关于 ${f.fileName} 的数据挖掘学习材料`,
          tags: ['数据挖掘', '笔记'],
          reason: '内容与数据挖掘相关',
          confidence: 0.92
        }))
      ),
    summarizeHabitsFromFeedback: () =>
      Promise.resolve([
        {
          title: '数据挖掘资料统一归档',
          ruleText: '所有数据挖掘相关课件、笔记与 PDF 统一放进「数据挖掘」，不拆分近义子目录。',
          confidence: 0.95
        }
      ]),
    summarizeHabitsFromArchive: () =>
      Promise.resolve([
        {
          title: '按课程主题分类',
          ruleText: '归档目录以课程主题命名，优先复用已有主题目录。',
          confidence: 0.9
        }
      ])
  };
}

describe('SortboxBackend full V2 workflow', () => {
  it('supports plan -> merge -> execute -> library search -> habit learning -> one-click undo', async () => {
    const root = makeTempDir();
    const watchDir = path.join(root, 'inbox');
    const archiveRoot = path.join(root, 'archive');
    mkdirSync(watchDir, { recursive: true });
    mkdirSync(archiveRoot, { recursive: true });
    writeFileSync(path.join(watchDir, '1.txt'), 'Apriori 频繁项集数据挖掘笔记');
    writeFileSync(path.join(watchDir, 'chapter2.txt'), '决策树与信息增益');

    const db = new Database(':memory:');
    const backend = new SortboxBackend(db, createMockAgent(), 0);
    await backend.saveWorkspace('课程下载', watchDir, archiveRoot);
    const savedCfg = await backend.saveConfig({
      provider: 'qwen',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      modelId: 'qwen-plus',
      secret: 'dummy-secret-1234567890',
      readContent: true,
      maxExcerptChars: 600,
      renameMode: 'meaningless_only',
      watchMode: 'plan',
      watchQuietMinutes: 5,
      filingHint: ''
    });
    expect(savedCfg.hasKey).toBe(true);
    expect(savedCfg.maskedKey).not.toContain('1234567890');

    // 1. 生成方案
    const plan = await backend.generatePlan('整理数据挖掘资料');
    expect(plan.totalCount).toBe(2);
    expect(plan.newFolderCount).toBe(2);

    // 2. 合并重复的新建目录
    await backend.mergeNewFolder(plan.id, '数据挖掘课件', '数据挖掘');
    const merged = await backend.mergeNewFolder(plan.id, '数据挖掘原理', '数据挖掘');
    expect(merged.newFolderCount).toBe(1);
    expect(merged.items.every((item) => item.targetFolder === '数据挖掘')).toBe(true);

    // 3. 正式执行
    const round = await backend.executePlan(plan.id, false);
    expect(round.filed).toBe(2);
    expect(existsSync(path.join(archiveRoot, '数据挖掘', '数据挖掘_关联规则笔记.txt'))).toBe(true);
    expect(existsSync(path.join(archiveRoot, '数据挖掘', 'chapter2.txt'))).toBe(true);

    // 4. 资料库按 AI 摘要/标签检索
    const found = await backend.queryMaterials({ keyword: '数据挖掘', status: 'filed', folderLabel: '数据挖掘' });
    expect(found).toHaveLength(2);

    // 5. 自动学习用户习惯
    const learned = await backend.learnFromPlan(plan.id);
    expect(learned.added).toBe(1);
    expect(learned.habits[0]?.title).toBe('数据挖掘资料统一归档');

    const fromArchive = await backend.learnFromArchive();
    expect(fromArchive.added).toBe(1);

    // 6. 一键撤销回原位并清理空目录
    const undone = await backend.undoRound(round.id);
    expect(undone.restored).toBe(2);
    expect(undone.removedFolders).toContain('数据挖掘');
    expect(existsSync(path.join(watchDir, '1.txt'))).toBe(true);
    expect(existsSync(path.join(archiveRoot, '数据挖掘'))).toBe(false);

    db.close();
  });
});

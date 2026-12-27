/**
 * 方案执行器与一键撤销器：通过 MoveGate 执行经用户确认的分拣方案，或将任意历史轮次安全撤销回原位。
 */
import { stat } from 'node:fs/promises';
import path from 'node:path';
import type { PlanDetail, RoundRow, UndoResult } from '@shared/types/api';
import { MoveGate } from '../agent/gate';
import { pathKey } from '../core/paths';
import { fileExtension } from '../model/naming';
import type { FilingRepository } from '../storage/sqlite/FilingRepository';
import type { PlanHabitRepository } from '../storage/sqlite/PlanHabitRepository';
import type { RoundRepository } from '../storage/sqlite/RoundRepository';

export interface ExecutionCallbacks {
  isCancelled(): boolean;
  onProgress(done: number, total: number, fileName: string): void;
}

export class PlanExecutor {
  constructor(
    private readonly repo: FilingRepository,
    private readonly rounds: RoundRepository,
    private readonly planRepo: PlanHabitRepository
  ) {}

  async execute(
    plan: PlanDetail,
    archiveRoot: string,
    dryRun: boolean,
    callbacks: ExecutionCallbacks
  ): Promise<RoundRow> {
    const now = Date.now();
    const roundId = this.rounds.nextRoundId(now);
    const gate = new MoveGate(archiveRoot);
    let scanned = 0;
    let filed = 0;
    let stayed = 0;
    let failed = 0;

    for (const item of plan.items) {
      if (callbacks.isCancelled()) {
        break;
      }
      callbacks.onProgress(scanned, plan.items.length, item.fileName);
      scanned += 1;

      const shouldMove = item.action === 'move' && item.checked && Boolean(item.targetFolder.trim());
      if (!shouldMove) {
        const reason = item.action === 'stay' ? item.reason : '用户取消勾选，保留在原目录';
        this.rounds.insertPreview({
          roundId,
          fileName: item.fileName,
          action: 'stay',
          folderLabel: item.targetFolder,
          suggestedName: null,
          reason,
          createdAt: now
        });
        this.repo.upsertMaterial({
          fileName: item.fileName,
          originPath: item.filePath,
          currentPath: item.filePath,
          pathKey: pathKey(item.filePath),
          extension: item.extension,
          sizeBytes: item.sizeBytes,
          status: 'pending',
          folderLabel: null,
          stayReason: reason,
          aiSummary: item.aiSummary,
          tags: item.tags,
          now
        });
        stayed += 1;
        callbacks.onProgress(scanned, plan.items.length, '');
        continue;
      }

      const targetName = item.applyRename && item.suggestedName ? item.suggestedName : null;
      if (dryRun) {
        this.rounds.insertPreview({
          roundId,
          fileName: item.fileName,
          action: item.isNewFolder ? 'create' : 'hit',
          folderLabel: item.targetFolder,
          suggestedName: targetName,
          reason: `试运行：${item.reason}`,
          createdAt: now
        });
        stayed += 1;
        callbacks.onProgress(scanned, plan.items.length, '');
        continue;
      }

      try {
        const exists = await stat(item.filePath).catch(() => null);
        if (!exists?.isFile()) {
          throw new Error('源文件已不存在或已被移走');
        }
        const moved = await gate.commit(item.filePath, item.targetFolder, targetName);
        const material = this.repo.upsertMaterial({
          fileName: moved.finalFileName,
          originPath: item.filePath,
          currentPath: moved.actualPath,
          pathKey: pathKey(item.filePath),
          extension: fileExtension(moved.finalFileName),
          sizeBytes: exists.size,
          status: 'filed',
          folderLabel: moved.folderLabel,
          stayReason: null,
          aiSummary: item.aiSummary,
          tags: item.tags,
          now
        });
        this.rounds.insertMove({
          roundId,
          materialId: material.id,
          folderLabel: moved.folderLabel,
          outcome: moved.createdFolder ? 'created' : 'hit',
          fromPath: item.filePath,
          toPath: moved.actualPath,
          renamedFrom: moved.finalFileName !== item.fileName ? item.fileName : null,
          renamedTo: moved.finalFileName !== item.fileName ? moved.finalFileName : null,
          createdFolder: moved.createdFolder ? moved.folderDirectory : null,
          createdAt: now
        });
        this.rounds.insertPreview({
          roundId,
          fileName: item.fileName,
          action: moved.createdFolder ? 'created' : 'hit',
          folderLabel: moved.folderLabel,
          suggestedName: moved.finalFileName !== item.fileName ? moved.finalFileName : null,
          reason: item.reason,
          createdAt: now
        });
        filed += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : '移动失败';
        this.rounds.insertPreview({
          roundId,
          fileName: item.fileName,
          action: 'failed',
          folderLabel: item.targetFolder,
          suggestedName: targetName,
          reason: message,
          createdAt: now
        });
        failed += 1;
      }
      callbacks.onProgress(scanned, plan.items.length, '');
    }

    const finishedAt = Date.now();
    this.rounds.insertRound({
      id: roundId,
      workspaceId: plan.workspaceId,
      planId: plan.id,
      startedAt: now,
      finishedAt,
      scanned,
      filed,
      stayed,
      failed,
      dryRun,
      instruction: plan.instruction
    });
    if (!dryRun) {
      this.planRepo.markPlanExecuted(plan.id, roundId);
      this.planRepo.incrementEnabledHabitUsage();
    }
    return this.rounds.getRound(roundId)!;
  }

  async undoRound(roundId: number, archiveRoot: string): Promise<UndoResult> {
    const round = this.rounds.getRound(roundId);
    if (!round) {
      throw new Error('找不到该整理轮次');
    }
    if (round.dryRun) {
      throw new Error('试运行未移动文件，无需撤销');
    }
    if (round.undone) {
      throw new Error('该轮次已经撤销过');
    }
    const moves = this.rounds.listRoundMovesFull(roundId).filter((m) => !m.undone);
    if (moves.length === 0) {
      this.rounds.markRoundUndone(roundId);
      return { roundId, restored: 0, skipped: 0, removedFolders: [], message: '该轮没有可撤销的移动记录' };
    }
    const gate = new MoveGate(archiveRoot);
    const createdDirs = new Set<string>();
    let restored = 0;
    let skipped = 0;
    const now = Date.now();

    for (const move of [...moves].reverse()) {
      try {
        const res = await gate.undo(move.toPath, move.fromPath);
        this.rounds.markMoveUndone(move.id);
        if (move.materialId !== null) {
          this.repo.markMaterialUndone(move.materialId, res.restoredPath, path.basename(res.restoredPath), now);
        }
        if (move.createdFolder) {
          createdDirs.add(move.createdFolder);
        }
        restored += 1;
      } catch {
        skipped += 1;
      }
    }

    const removedFolders: string[] = [];
    for (const dir of createdDirs) {
      if (await gate.cleanupEmptyFolder(dir)) {
        removedFolders.push(path.basename(dir));
      }
    }
    this.rounds.markRoundUndone(roundId);
    const folderNote = removedFolders.length ? `，并清理空目录 ${removedFolders.join('、')}` : '';
    const skipNote = skipped ? `（${skipped} 个文件已不在原归档位，已跳过）` : '';
    return {
      roundId,
      restored,
      skipped,
      removedFolders,
      message: `已撤销回原位 ${restored} 个文件${folderNote}${skipNote}`
    };
  }
}

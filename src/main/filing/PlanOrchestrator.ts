/**
 * AI 规划与习惯学习编排器：负责并发安全的文件探针提取、分批 LLM 规划与习惯提炼。
 */
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { FilingProgress, LearnHabitsResult, PlanDetail } from '@shared/types/api';
import type { ActiveModelEndpoint, BatchFileEvidence, HabitFeedbackEntry, IAgentEngine } from '../agent/filingAgent';
import { readArchiveFolders } from './directoryListing';
import { BUSY_MESSAGE, directoryBusy } from './settle';
import { probeFile } from '../probe/natureProbe';
import type { ModelConfigStore } from '../app/ModelConfigStore';
import type { PlanHabitRepository, NewPlanItemInput } from '../storage/sqlite/PlanHabitRepository';

const BATCH_SIZE = 12;

export class PlanOrchestrator {
  constructor(
    private readonly planRepo: PlanHabitRepository,
    private readonly configStore: ModelConfigStore,
    private readonly agent: IAgentEngine,
    private readonly settleMs: number
  ) {}

  async generatePlan(input: {
    workspaceId: number | null;
    watchDir: string;
    archiveRoot: string;
    instruction: string;
    filingHint: string;
    signal: AbortSignal;
    onProgress: (phase: FilingProgress['phase'], done: number, total: number, fileName: string, message: string) => void;
  }): Promise<number> {
    if (!input.watchDir || !input.archiveRoot) {
      throw new Error('请先配置待整理目录与归档根目录');
    }
    if (await directoryBusy(input.watchDir, this.settleMs)) {
      throw new Error(BUSY_MESSAGE);
    }
    const endpoint = this.requireEndpoint();
    const filePaths = await listTopLevelFiles(input.watchDir);
    if (filePaths.length === 0) {
      throw new Error('待整理目录里当前没有可整理的文件');
    }

    const readContent = this.configStore.readContentEnabled();
    const maxExcerptChars = this.configStore.maxExcerptChars();
    const evidences: BatchFileEvidence[] = [];

    for (let i = 0; i < filePaths.length; i += 1) {
      if (input.signal.aborted) {
        throw new Error('已取消扫描');
      }
      const full = filePaths[i]!;
      const fileName = path.basename(full);
      input.onProgress('probing', i, filePaths.length, fileName, `提取文件内容摘要 (${i + 1}/${filePaths.length})`);
      const info = await stat(full);
      const evidence = await probeFile(full, { readContent, maxExcerptChars });
      evidences.push({
        filePath: full,
        fileName,
        sizeBytes: info.size,
        modifiedAt: Math.round(info.mtimeMs),
        evidence
      });
    }

    const existingFolders = await readArchiveFolders(input.archiveRoot);
    const habits = this.planRepo.listEnabledHabits();
    const renameMode = this.configStore.renameMode();
    const planItems: NewPlanItemInput[] = [];
    const totalBatches = Math.ceil(evidences.length / BATCH_SIZE);

    for (let offset = 0; offset < evidences.length; offset += BATCH_SIZE) {
      if (input.signal.aborted) {
        throw new Error('已取消分析');
      }
      const chunk = evidences.slice(offset, offset + BATCH_SIZE);
      const batchIndex = Math.floor(offset / BATCH_SIZE) + 1;
      input.onProgress(
        'planning',
        offset,
        evidences.length,
        chunk[0]?.fileName ?? '',
        `AI 正在全局规划归宿（第 ${batchIndex}/${totalBatches} 批）`
      );
      const proposals = await this.agent.planBatch(
        endpoint,
        {
          files: chunk,
          existingFolders,
          habits,
          renameMode,
          filingHint: input.filingHint,
          instruction: input.instruction
        },
        input.signal
      );
      for (let idx = 0; idx < chunk.length; idx += 1) {
        const src = chunk[idx]!;
        const prop = proposals[idx]!;
        planItems.push({
          filePath: src.filePath,
          fileName: src.fileName,
          extension: src.evidence.extension,
          sizeBytes: src.sizeBytes,
          modifiedAt: src.modifiedAt,
          aiSummary: prop.aiSummary,
          tags: prop.tags,
          action: prop.action,
          targetFolder: prop.targetFolder,
          isNewFolder: prop.isNewFolder,
          suggestedName: prop.suggestedName,
          applyRename: prop.applyRename,
          reason: prop.reason,
          confidence: prop.confidence
        });
      }
    }

    return this.planRepo.createPlan(input.workspaceId, input.instruction.trim(), planItems, Date.now());
  }

  async learnFromPlan(plan: PlanDetail): Promise<LearnHabitsResult> {
    const entries: HabitFeedbackEntry[] = plan.items
      .filter((item) => item.userEdited || (item.action === 'move' && item.checked))
      .map((item) => ({
        fileName: item.fileName,
        aiSummary: item.aiSummary,
        originalTarget: item.originalTargetFolder,
        finalAction: item.checked ? item.action : 'stay',
        finalTarget: item.targetFolder,
        userEdited: item.userEdited
      }));
    const existing = this.planRepo.listHabits();
    const candidates = await this.agent.summarizeHabitsFromFeedback(this.requireEndpoint(), entries, existing);
    return this.applyHabitCandidates(candidates, 'learned');
  }

  async learnFromArchive(archiveRoot: string): Promise<LearnHabitsResult> {
    const folders = await readArchiveFolders(archiveRoot);
    if (folders.length === 0) {
      throw new Error('归档根目录中还没有可供学习的子文件夹');
    }
    const existing = this.planRepo.listHabits();
    const candidates = await this.agent.summarizeHabitsFromArchive(this.requireEndpoint(), folders, existing);
    return this.applyHabitCandidates(candidates, 'archive');
  }

  private requireEndpoint(): ActiveModelEndpoint {
    const endpoint = this.configStore.resolveEndpoint();
    if (!endpoint.baseUrl || !endpoint.modelId || (endpoint.requiresKey && !endpoint.secret)) {
      throw new Error('尚未配置有效的模型接口或密钥');
    }
    return endpoint;
  }

  private applyHabitCandidates(
    candidates: Array<{ title: string; ruleText: string; confidence: number }>,
    source: 'learned' | 'archive'
  ): LearnHabitsResult {
    let added = 0;
    let updated = 0;
    const now = Date.now();
    for (const item of candidates) {
      const res = this.planRepo.upsertLearnedHabit(item.title, item.ruleText, source, item.confidence, now);
      if (res === 'added') {
        added += 1;
      } else {
        updated += 1;
      }
    }
    const habits = this.planRepo.listHabits();
    const summary =
      added + updated > 0 ? `已提炼 ${added} 条新习惯、更新 ${updated} 条习惯` : '现有习惯已覆盖本次规则，无需新增';
    return { added, updated, habits, summary };
  }
}

async function listTopLevelFiles(directory: string): Promise<string[]> {
  const names = await readdir(directory).catch(() => []);
  const results: string[] = [];
  for (const name of names) {
    const full = path.join(directory, name);
    const info = await stat(full).catch(() => null);
    if (info?.isFile()) {
      results.push(full);
    }
  }
  return results;
}

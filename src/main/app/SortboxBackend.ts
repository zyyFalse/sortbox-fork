/**
 * 主进程业务服务聚合后端：实现 7 个面向接口的业务服务，协调工作区、AI 规划、安全执行、撤销、习惯学习与目录监视。
 */
import type { ModelConfigView, SaveModelConfigInput, TestConnectionResult } from '@shared/filing/models';
import type { IArchiveService, IHabitService, ILibraryService, IModelConfigService, IPlanService, IWatchService, IWorkspaceService } from '@shared/services/interfaces';
import type { DashboardState, DiskFile, FilingProgress, FolderRow, HabitInput, LearnHabitsResult, LibraryQuery, MaterialDetail, MaterialRow, PlanDetail, PlanItemPatch, PlanSummary, RoundDetail, RoundRow, UndoResult, UserHabit, WatchState, WorkspaceProfile } from '@shared/types/api';
import { IDLE_PROGRESS } from '@shared/types/api';
import { OpenAICompatibleAgent, type IAgentEngine } from '../agent/filingAgent';
import { describeDirectory, readArchiveFolders } from '../filing/directoryListing';
import { PlanExecutor } from '../filing/PlanExecutor';
import { PlanOrchestrator } from '../filing/PlanOrchestrator';
import type { Database } from '../storage/sqlite/Database';
import { FilingRepository } from '../storage/sqlite/FilingRepository';
import { PlanHabitRepository } from '../storage/sqlite/PlanHabitRepository';
import { RoundRepository } from '../storage/sqlite/RoundRepository';
import { ModelConfigStore } from './ModelConfigStore';
import { WatchCoordinator } from './WatchCoordinator';
import { WorkspaceManager } from './WorkspaceManager';

export class SortboxBackend
  implements
    IWorkspaceService,
    IPlanService,
    IArchiveService,
    ILibraryService,
    IHabitService,
    IModelConfigService,
    IWatchService
{
  private readonly repo: FilingRepository;
  private readonly rounds: RoundRepository;
  private readonly planRepo: PlanHabitRepository;
  private readonly workspaces: WorkspaceManager;
  private readonly configStore: ModelConfigStore;
  private readonly executor: PlanExecutor;
  private readonly orchestrator: PlanOrchestrator;
  private readonly agent: IAgentEngine;
  private readonly watch: WatchCoordinator;
  private activeAbort: AbortController | null = null;
  private progress: FilingProgress = { ...IDLE_PROGRESS };
  private onNotice: (notice: string) => void = () => undefined;
  private onProgress: (progress: FilingProgress) => void = () => undefined;

  constructor(db: Database, agent?: IAgentEngine, settleMs = 300, quietMsOverride?: number) {
    this.repo = new FilingRepository(db.raw);
    this.rounds = new RoundRepository(db.raw);
    this.planRepo = new PlanHabitRepository(db.raw);
    this.workspaces = new WorkspaceManager(this.repo);
    this.configStore = new ModelConfigStore(this.repo);
    this.agent = agent ?? new OpenAICompatibleAgent();
    this.executor = new PlanExecutor(this.repo, this.rounds, this.planRepo);
    this.orchestrator = new PlanOrchestrator(this.planRepo, this.configStore, this.agent, settleMs);
    this.watch = new WatchCoordinator(
      () => quietMsOverride ?? Math.max(1, this.configStore.watchQuietMinutes()) * 60 * 1000,
      () => this.configStore.watchMode(),
      () => this.configStore.watchQuietMinutes(),
      () => this.onWatchQuietFire()
    );
  }

  setNotifiers(onNotice: (notice: string) => void, onProgress: (progress: FilingProgress) => void): void {
    this.onNotice = onNotice;
    this.onProgress = onProgress;
  }

  stopAll(): void {
    this.watch.stop();
    this.activeAbort?.abort(new Error('应用退出'));
  }

  async getDashboard(): Promise<DashboardState> {
    const { watchDir, archiveRoot } = this.workspaces.activeDirs();
    const [inboxFiles, folders] = await Promise.all([
      watchDir ? describeDirectory(watchDir, watchDir, (p) => this.repo.findMaterialAt(p)) : Promise.resolve([]),
      archiveRoot ? readArchiveFolders(archiveRoot) : Promise.resolve([])
    ]);
    const draftId = this.planRepo.getActiveDraftPlanId();
    const endpoint = this.configStore.resolveEndpoint();
    return {
      ready: Boolean(watchDir && archiveRoot),
      watchDir,
      archiveRoot,
      workspaces: this.workspaces.list(),
      activeWorkspaceId: this.workspaces.activeId(),
      inboxFileCount: inboxFiles.length,
      folderCount: folders.length,
      habitCount: this.planRepo.listEnabledHabits().length,
      indexedCount: this.repo.countMaterials(),
      draftPlan: draftId !== null ? this.planRepo.getPlanSummary(draftId) : null,
      modelReady: this.configStore.isModelReady(),
      modelProvider: endpoint.provider,
      modelId: endpoint.modelId,
      watch: this.watch.status(),
      progress: this.progress,
      rounds: this.rounds.listRounds(8)
    };
  }

  listWorkspaces(): Promise<WorkspaceProfile[]> {
    return Promise.resolve(this.workspaces.list());
  }

  saveWorkspace(name: string, watchDir: string, archiveRoot: string, id?: number): Promise<WorkspaceProfile> {
    const saved = this.workspaces.save(name, watchDir, archiveRoot, id);
    this.watch.restartIfWatching(saved.watchDir);
    return Promise.resolve(saved);
  }

  selectWorkspace(id: number): Promise<void> {
    const selected = this.workspaces.select(id);
    this.watch.restartIfWatching(selected.watchDir);
    return Promise.resolve();
  }

  deleteWorkspace(id: number): Promise<void> {
    const nextDir = this.workspaces.remove(id);
    this.watch.restartIfWatching(nextDir);
    return Promise.resolve();
  }

  pickDirectory(title: string): Promise<string | null> {
    return import('../system/pickDirectory').then((mod) => mod.pickDirectory(title));
  }

  listInboxFiles(): Promise<DiskFile[]> {
    const { watchDir } = this.workspaces.activeDirs();
    return describeDirectory(watchDir, watchDir, (p) => this.repo.findMaterialAt(p));
  }

  revealInExplorer(targetPath: string): Promise<void> {
    return import('../system/pickDirectory').then((mod) => mod.revealInExplorer(targetPath));
  }

  async generatePlan(instruction = ''): Promise<PlanDetail> {
    if (this.activeAbort) {
      throw new Error('已有正在进行的分析或整理任务');
    }
    const { watchDir, archiveRoot } = this.workspaces.activeDirs();
    const abort = new AbortController();
    this.activeAbort = abort;
    try {
      const planId = await this.orchestrator.generatePlan({
        workspaceId: this.workspaces.activeId(),
        watchDir,
        archiveRoot,
        instruction,
        filingHint: this.repo.getPreference('filing_hint') ?? '',
        signal: abort.signal,
        onProgress: (phase, done, total, fileName, message) => this.emitProgress(phase, done, total, fileName, message)
      });
      return (await this.getPlan(planId))!;
    } finally {
      this.activeAbort = null;
      this.emitProgress('idle', 0, 0, '', '');
    }
  }

  async getActivePlan(): Promise<PlanDetail | null> {
    const id = this.planRepo.getActiveDraftPlanId();
    return id === null ? null : this.getPlan(id);
  }

  async getPlan(planId: number): Promise<PlanDetail | null> {
    const summary = this.planRepo.getPlanSummary(planId);
    if (!summary) {
      return null;
    }
    const folders = await readArchiveFolders(this.workspaces.activeDirs().archiveRoot);
    return { ...summary, items: this.planRepo.listPlanItems(planId), existingFolders: folders.map((f) => f.label) };
  }

  listPlans(): Promise<PlanSummary[]> {
    return Promise.resolve(this.planRepo.listPlanSummaries());
  }

  async updatePlanItem(planId: number, itemId: number, patch: PlanItemPatch): Promise<PlanDetail> {
    const folders = await readArchiveFolders(this.workspaces.activeDirs().archiveRoot);
    this.planRepo.updatePlanItem(planId, itemId, patch, new Set(folders.map((f) => f.label)));
    const detail = await this.getPlan(planId);
    if (!detail) {
      throw new Error('分拣方案不存在');
    }
    return detail;
  }

  async mergeNewFolder(planId: number, fromLabel: string, toLabel: string): Promise<PlanDetail> {
    const folders = await readArchiveFolders(this.workspaces.activeDirs().archiveRoot);
    this.planRepo.mergeNewFolder(planId, fromLabel, toLabel, !folders.some((f) => f.label === toLabel));
    return (await this.getPlan(planId))!;
  }

  async setAllChecked(planId: number, checked: boolean): Promise<PlanDetail> {
    this.planRepo.setAllChecked(planId, checked);
    return (await this.getPlan(planId))!;
  }

  async setAllRename(planId: number, applyRename: boolean): Promise<PlanDetail> {
    this.planRepo.setAllRename(planId, applyRename);
    return (await this.getPlan(planId))!;
  }

  async executePlan(planId: number, dryRun = false): Promise<RoundRow> {
    if (this.activeAbort) {
      throw new Error('已有正在进行的任务');
    }
    const { archiveRoot } = this.workspaces.activeDirs();
    if (!archiveRoot) {
      throw new Error('归档根目录未配置');
    }
    const plan = await this.getPlan(planId);
    if (!plan) {
      throw new Error('分拣方案不存在');
    }
    const abort = new AbortController();
    this.activeAbort = abort;
    try {
      return await this.executor.execute(plan, archiveRoot, dryRun, {
        isCancelled: () => abort.signal.aborted,
        onProgress: (done, total, fileName) =>
          this.emitProgress('executing', done, total, fileName, dryRun ? '正在执行试运行…' : `正在安全归档 (${done}/${total})`)
      });
    } finally {
      this.activeAbort = null;
      this.emitProgress('idle', 0, 0, '', '');
      this.watch.noteFinished();
    }
  }

  cancelActiveTask(): Promise<void> {
    this.activeAbort?.abort(new Error('用户取消'));
    return Promise.resolve();
  }

  listFolders(): Promise<FolderRow[]> {
    return readArchiveFolders(this.workspaces.activeDirs().archiveRoot);
  }

  listFolderFiles(directory: string): Promise<DiskFile[]> {
    return describeDirectory(this.workspaces.activeDirs().archiveRoot, directory, (p) => this.repo.findMaterialAt(p));
  }

  listRounds(): Promise<RoundRow[]> {
    return Promise.resolve(this.rounds.listRounds(60));
  }

  getRoundDetail(roundId: number): Promise<RoundDetail | null> {
    const round = this.rounds.getRound(roundId);
    return Promise.resolve(
      round ? { round, items: this.rounds.listRoundPreviews(roundId), moves: this.rounds.listRoundMovesFull(roundId) } : null
    );
  }

  undoRound(roundId: number): Promise<UndoResult> {
    return this.executor.undoRound(roundId, this.workspaces.activeDirs().archiveRoot);
  }

  queryMaterials(query: LibraryQuery): Promise<MaterialRow[]> {
    return Promise.resolve(this.repo.queryMaterials(query));
  }

  getMaterialDetail(id: number): Promise<MaterialDetail | null> {
    return Promise.resolve(this.repo.getMaterial(id));
  }

  findMaterialByPath(filePath: string): Promise<MaterialDetail | null> {
    return Promise.resolve(this.repo.findMaterialAt(filePath));
  }

  listHabits(): Promise<UserHabit[]> {
    return Promise.resolve(this.planRepo.listHabits());
  }

  createHabit(input: HabitInput): Promise<UserHabit> {
    return Promise.resolve(this.planRepo.createHabit(input, 'manual', 1, Date.now()));
  }

  updateHabit(id: number, input: Partial<HabitInput>): Promise<UserHabit> {
    const updated = this.planRepo.updateHabit(id, input, Date.now());
    return updated ? Promise.resolve(updated) : Promise.reject(new Error('习惯条目不存在'));
  }

  deleteHabit(id: number): Promise<void> {
    this.planRepo.deleteHabit(id);
    return Promise.resolve();
  }

  async learnFromPlan(planId: number): Promise<LearnHabitsResult> {
    const plan = await this.getPlan(planId);
    if (!plan) {
      throw new Error('找不到分拣方案');
    }
    return this.orchestrator.learnFromPlan(plan);
  }

  learnFromArchive(): Promise<LearnHabitsResult> {
    return this.orchestrator.learnFromArchive(this.workspaces.activeDirs().archiveRoot);
  }

  getConfig(): Promise<ModelConfigView> {
    return Promise.resolve(this.configStore.readView());
  }

  saveConfig(input: SaveModelConfigInput): Promise<ModelConfigView> {
    const saved = this.configStore.save(input);
    this.watch.restartIfWatching(this.workspaces.activeDirs().watchDir);
    return Promise.resolve(saved);
  }

  testConnection(draft?: Partial<SaveModelConfigInput>): Promise<TestConnectionResult> {
    return this.agent.testConnection(this.configStore.resolveEndpoint(draft?.provider, draft));
  }

  getStatus(): Promise<WatchState> {
    return Promise.resolve(this.watch.status());
  }

  setWatching(on: boolean): Promise<WatchState> {
    if (!on) {
      return Promise.resolve(this.watch.stop());
    }
    const { watchDir, archiveRoot } = this.workspaces.activeDirs();
    if (!watchDir || !archiveRoot) {
      return Promise.reject(new Error('请先配置待整理目录与归档根目录'));
    }
    return Promise.resolve(this.watch.start(watchDir));
  }

  private async onWatchQuietFire(): Promise<void> {
    if (!this.watch.isWatching() || this.activeAbort) {
      return;
    }
    const files = await this.listInboxFiles();
    if (files.length === 0) {
      this.watch.noteFinished();
      return;
    }
    const plan = await this.generatePlan('');
    if (this.configStore.watchMode() === 'auto') {
      const round = await this.executePlan(plan.id, false);
      this.onNotice(`静默监视自动归档完成：归档 ${round.filed}，留下 ${round.stayed}`);
    } else {
      this.onNotice(`静默监视发现 ${plan.totalCount} 个文件，已生成待审核分拣方案`);
    }
    this.watch.noteFinished();
  }

  private emitProgress(phase: FilingProgress['phase'], done: number, total: number, fileName: string, message: string): void {
    this.progress = { phase, running: phase !== 'idle', done, total, fileName, message };
    this.onProgress(this.progress);
  }
}

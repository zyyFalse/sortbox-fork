/**
 * 渲染进程侧的 7 个 IPC 服务实现，分别对应 shared 层 7 个业务接口。
 * View 层禁止直接触碰 ipcRenderer，全部经由 ServiceLocator 获取这些服务实例。
 */
import type { ModelConfigView, SaveModelConfigInput, TestConnectionResult } from '@shared/filing/models';
import type {
  IArchiveService,
  IHabitService,
  ILibraryService,
  IModelConfigService,
  IPlanService,
  IWatchService,
  IWorkspaceService
} from '@shared/services/interfaces';
import type {
  DashboardState,
  DiskFile,
  FolderRow,
  HabitInput,
  LearnHabitsResult,
  LibraryQuery,
  MaterialDetail,
  MaterialRow,
  PlanDetail,
  PlanItemPatch,
  PlanSummary,
  RoundDetail,
  RoundRow,
  UndoResult,
  UserHabit,
  WatchState,
  WorkspaceProfile
} from '@shared/types/api';

export interface InvokeBridge {
  invoke(channel: string, args: unknown[]): Promise<unknown>;
}

export class IpcWorkspaceService implements IWorkspaceService {
  constructor(private readonly bridge: InvokeBridge) {}
  getDashboard(): Promise<DashboardState> {
    return this.bridge.invoke('workspace.getDashboard', []) as Promise<DashboardState>;
  }
  listWorkspaces(): Promise<WorkspaceProfile[]> {
    return this.bridge.invoke('workspace.listWorkspaces', []) as Promise<WorkspaceProfile[]>;
  }
  saveWorkspace(name: string, watchDir: string, archiveRoot: string, id?: number): Promise<WorkspaceProfile> {
    return this.bridge.invoke('workspace.saveWorkspace', [name, watchDir, archiveRoot, id]) as Promise<WorkspaceProfile>;
  }
  selectWorkspace(id: number): Promise<void> {
    return this.bridge.invoke('workspace.selectWorkspace', [id]) as Promise<void>;
  }
  deleteWorkspace(id: number): Promise<void> {
    return this.bridge.invoke('workspace.deleteWorkspace', [id]) as Promise<void>;
  }
  pickDirectory(title: string): Promise<string | null> {
    return this.bridge.invoke('workspace.pickDirectory', [title]) as Promise<string | null>;
  }
  listInboxFiles(): Promise<DiskFile[]> {
    return this.bridge.invoke('workspace.listInboxFiles', []) as Promise<DiskFile[]>;
  }
  revealInExplorer(targetPath: string): Promise<void> {
    return this.bridge.invoke('workspace.revealInExplorer', [targetPath]) as Promise<void>;
  }
}

export class IpcPlanService implements IPlanService {
  constructor(private readonly bridge: InvokeBridge) {}
  generatePlan(instruction?: string): Promise<PlanDetail> {
    return this.bridge.invoke('plan.generatePlan', [instruction ?? '']) as Promise<PlanDetail>;
  }
  getActivePlan(): Promise<PlanDetail | null> {
    return this.bridge.invoke('plan.getActivePlan', []) as Promise<PlanDetail | null>;
  }
  getPlan(planId: number): Promise<PlanDetail | null> {
    return this.bridge.invoke('plan.getPlan', [planId]) as Promise<PlanDetail | null>;
  }
  listPlans(): Promise<PlanSummary[]> {
    return this.bridge.invoke('plan.listPlans', []) as Promise<PlanSummary[]>;
  }
  updatePlanItem(planId: number, itemId: number, patch: PlanItemPatch): Promise<PlanDetail> {
    return this.bridge.invoke('plan.updatePlanItem', [planId, itemId, patch]) as Promise<PlanDetail>;
  }
  mergeNewFolder(planId: number, fromLabel: string, toLabel: string): Promise<PlanDetail> {
    return this.bridge.invoke('plan.mergeNewFolder', [planId, fromLabel, toLabel]) as Promise<PlanDetail>;
  }
  setAllChecked(planId: number, checked: boolean): Promise<PlanDetail> {
    return this.bridge.invoke('plan.setAllChecked', [planId, checked]) as Promise<PlanDetail>;
  }
  setAllRename(planId: number, applyRename: boolean): Promise<PlanDetail> {
    return this.bridge.invoke('plan.setAllRename', [planId, applyRename]) as Promise<PlanDetail>;
  }
  executePlan(planId: number, dryRun?: boolean): Promise<RoundRow> {
    return this.bridge.invoke('plan.executePlan', [planId, dryRun === true]) as Promise<RoundRow>;
  }
  cancelActiveTask(): Promise<void> {
    return this.bridge.invoke('plan.cancelActiveTask', []) as Promise<void>;
  }
}

export class IpcArchiveService implements IArchiveService {
  constructor(private readonly bridge: InvokeBridge) {}
  listFolders(): Promise<FolderRow[]> {
    return this.bridge.invoke('archive.listFolders', []) as Promise<FolderRow[]>;
  }
  listFolderFiles(directory: string): Promise<DiskFile[]> {
    return this.bridge.invoke('archive.listFolderFiles', [directory]) as Promise<DiskFile[]>;
  }
  listRounds(): Promise<RoundRow[]> {
    return this.bridge.invoke('archive.listRounds', []) as Promise<RoundRow[]>;
  }
  getRoundDetail(roundId: number): Promise<RoundDetail | null> {
    return this.bridge.invoke('archive.getRoundDetail', [roundId]) as Promise<RoundDetail | null>;
  }
  undoRound(roundId: number): Promise<UndoResult> {
    return this.bridge.invoke('archive.undoRound', [roundId]) as Promise<UndoResult>;
  }
}

export class IpcLibraryService implements ILibraryService {
  constructor(private readonly bridge: InvokeBridge) {}
  queryMaterials(query: LibraryQuery): Promise<MaterialRow[]> {
    return this.bridge.invoke('library.queryMaterials', [query]) as Promise<MaterialRow[]>;
  }
  getMaterialDetail(id: number): Promise<MaterialDetail | null> {
    return this.bridge.invoke('library.getMaterialDetail', [id]) as Promise<MaterialDetail | null>;
  }
  findMaterialByPath(filePath: string): Promise<MaterialDetail | null> {
    return this.bridge.invoke('library.findMaterialByPath', [filePath]) as Promise<MaterialDetail | null>;
  }
}

export class IpcHabitService implements IHabitService {
  constructor(private readonly bridge: InvokeBridge) {}
  listHabits(): Promise<UserHabit[]> {
    return this.bridge.invoke('habit.listHabits', []) as Promise<UserHabit[]>;
  }
  createHabit(input: HabitInput): Promise<UserHabit> {
    return this.bridge.invoke('habit.createHabit', [input]) as Promise<UserHabit>;
  }
  updateHabit(id: number, input: Partial<HabitInput>): Promise<UserHabit> {
    return this.bridge.invoke('habit.updateHabit', [id, input]) as Promise<UserHabit>;
  }
  deleteHabit(id: number): Promise<void> {
    return this.bridge.invoke('habit.deleteHabit', [id]) as Promise<void>;
  }
  learnFromPlan(planId: number): Promise<LearnHabitsResult> {
    return this.bridge.invoke('habit.learnFromPlan', [planId]) as Promise<LearnHabitsResult>;
  }
  learnFromArchive(): Promise<LearnHabitsResult> {
    return this.bridge.invoke('habit.learnFromArchive', []) as Promise<LearnHabitsResult>;
  }
}

export class IpcModelConfigService implements IModelConfigService {
  constructor(private readonly bridge: InvokeBridge) {}
  getConfig(): Promise<ModelConfigView> {
    return this.bridge.invoke('model.getConfig', []) as Promise<ModelConfigView>;
  }
  saveConfig(input: SaveModelConfigInput): Promise<ModelConfigView> {
    return this.bridge.invoke('model.saveConfig', [input]) as Promise<ModelConfigView>;
  }
  testConnection(draft?: Partial<SaveModelConfigInput>): Promise<TestConnectionResult> {
    return this.bridge.invoke('model.testConnection', [draft]) as Promise<TestConnectionResult>;
  }
}

export class IpcWatchService implements IWatchService {
  constructor(private readonly bridge: InvokeBridge) {}
  getStatus(): Promise<WatchState> {
    return this.bridge.invoke('watch.getStatus', []) as Promise<WatchState>;
  }
  setWatching(on: boolean): Promise<WatchState> {
    return this.bridge.invoke('watch.setWatching', [on]) as Promise<WatchState>;
  }
}

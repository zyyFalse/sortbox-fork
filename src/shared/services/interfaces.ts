/**
 * 面向接口的服务抽象层（8 个业务 Service + 3 个导航 Service）。
 * ViewModel 仅依赖这些接口，通过 ServiceLocator 注入，彻底解耦底层 Electron/SQLite/网络实现。
 */

import type { ModelConfigView, SaveModelConfigInput, TestConnectionResult } from '@shared/filing/models';
import type {
  AlertLevel,
  AlertMessage,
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

/** 1. 工作区与目录管理服务 */
export interface IWorkspaceService {
  getDashboard(): Promise<DashboardState>;
  listWorkspaces(): Promise<WorkspaceProfile[]>;
  saveWorkspace(name: string, watchDir: string, archiveRoot: string, id?: number): Promise<WorkspaceProfile>;
  selectWorkspace(id: number): Promise<void>;
  deleteWorkspace(id: number): Promise<void>;
  pickDirectory(title: string): Promise<string | null>;
  listInboxFiles(): Promise<DiskFile[]>;
  revealInExplorer(targetPath: string): Promise<void>;
}

/** 2. AI 分拣方案规划与执行服务 */
export interface IPlanService {
  generatePlan(instruction?: string): Promise<PlanDetail>;
  getActivePlan(): Promise<PlanDetail | null>;
  getPlan(planId: number): Promise<PlanDetail | null>;
  listPlans(): Promise<PlanSummary[]>;
  updatePlanItem(planId: number, itemId: number, patch: PlanItemPatch): Promise<PlanDetail>;
  mergeNewFolder(planId: number, fromLabel: string, toLabel: string): Promise<PlanDetail>;
  setAllChecked(planId: number, checked: boolean): Promise<PlanDetail>;
  setAllRename(planId: number, applyRename: boolean): Promise<PlanDetail>;
  executePlan(planId: number, dryRun?: boolean): Promise<RoundRow>;
  cancelActiveTask(): Promise<void>;
}

/** 3. 归档目录与事务历史/撤销服务 */
export interface IArchiveService {
  listFolders(): Promise<FolderRow[]>;
  listFolderFiles(directory: string): Promise<DiskFile[]>;
  listRounds(): Promise<RoundRow[]>;
  getRoundDetail(roundId: number): Promise<RoundDetail | null>;
  undoRound(roundId: number): Promise<UndoResult>;
}

/** 4. 本地内容资料库服务 */
export interface ILibraryService {
  queryMaterials(query: LibraryQuery): Promise<MaterialRow[]>;
  getMaterialDetail(id: number): Promise<MaterialDetail | null>;
  findMaterialByPath(filePath: string): Promise<MaterialDetail | null>;
}

/** 5. 整理习惯自学习与记忆服务 */
export interface IHabitService {
  listHabits(): Promise<UserHabit[]>;
  createHabit(input: HabitInput): Promise<UserHabit>;
  updateHabit(id: number, input: Partial<HabitInput>): Promise<UserHabit>;
  deleteHabit(id: number): Promise<void>;
  learnFromPlan(planId: number): Promise<LearnHabitsResult>;
  learnFromArchive(): Promise<LearnHabitsResult>;
}

/** 6. 通用大模型与隐私配置服务 */
export interface IModelConfigService {
  getConfig(): Promise<ModelConfigView>;
  saveConfig(input: SaveModelConfigInput): Promise<ModelConfigView>;
  testConnection(draft?: Partial<SaveModelConfigInput>): Promise<TestConnectionResult>;
}

/** 7. 目录静默监视服务 */
export interface IWatchService {
  getStatus(): Promise<WatchState>;
  setWatching(on: boolean): Promise<WatchState>;
}

/** 8. 全局交互反馈与通知服务 */
export interface IAlertService {
  getMessages(): AlertMessage[];
  subscribe(listener: (messages: AlertMessage[]) => void): () => void;
  notify(level: AlertLevel, title: string, detail?: string): void;
  dismiss(id: number): void;
}

/** ServiceLocator 统一令牌表，杜绝散落的魔法字符串。 */
export const ServiceTokens = {
  WorkspaceService: 'IWorkspaceService',
  PlanService: 'IPlanService',
  ArchiveService: 'IArchiveService',
  LibraryService: 'ILibraryService',
  HabitService: 'IHabitService',
  ModelConfigService: 'IModelConfigService',
  WatchService: 'IWatchService',
  AlertService: 'IAlertService',
  RootNavigation: 'IRootNavigationService',
  MenuNavigation: 'IMenuNavigationService',
  ContentNavigation: 'IContentNavigationService',
  ViewLocator: 'ViewLocator'
} as const;

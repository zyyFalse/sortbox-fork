import { DEFAULT_MODEL_ID, DEFAULT_PROVIDER } from '@shared/filing/models';
import { ContentNavigationConstant, MenuNavigationConstant } from '@shared/navigation/constants';
import type { IContentNavigationService, IMenuNavigationService } from '@shared/navigation/services';
import type {
  IAlertService,
  IArchiveService,
  IPlanService,
  IWatchService,
  IWorkspaceService
} from '@shared/services/interfaces';
import type { DashboardState, FilingProgress } from '@shared/types/api';
import { IDLE_PROGRESS } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface DashViewState extends ViewModelBaseState, DashboardState {
  instruction: string;
  planning: boolean;
  undoingRoundId: number | null;
  addingWorkspace: boolean;
  newWorkspaceName: string;
  newWatchDir: string;
  newArchiveRoot: string;
}

/**
 * 工作台视图模型：管理工作区切换、自然语言整理指令、AI 方案生成、监视状态与最近轮次撤销。
 */
export class DashboardViewModel extends ViewModelBase<void, DashViewState> {
  constructor(
    private readonly workspace: IWorkspaceService,
    private readonly plans: IPlanService,
    private readonly archive: IArchiveService,
    private readonly watch: IWatchService,
    private readonly menuNav: IMenuNavigationService,
    private readonly contentNav: IContentNavigationService,
    private readonly alerts: IAlertService
  ) {
    super({
      loading: true,
      error: null,
      ready: false,
      watchDir: '',
      archiveRoot: '',
      workspaces: [],
      activeWorkspaceId: null,
      inboxFileCount: 0,
      folderCount: 0,
      habitCount: 0,
      indexedCount: 0,
      draftPlan: null,
      modelReady: false,
      modelProvider: DEFAULT_PROVIDER,
      modelId: DEFAULT_MODEL_ID,
      watch: { watching: false, mode: 'plan', quietMinutes: 5, nextCheckAt: null },
      progress: { ...IDLE_PROGRESS },
      rounds: [],
      instruction: '',
      planning: false,
      undoingRoundId: null,
      addingWorkspace: false,
      newWorkspaceName: '',
      newWatchDir: '',
      newArchiveRoot: ''
    });
  }

  async refresh(): Promise<void> {
    try {
      const next = await this.workspace.getDashboard();
      this.setState({ ...next, loading: false, error: null });
    } catch (error) {
      this.captureError(error, '刷新工作台失败');
    }
  }

  setInstruction(instruction: string): void {
    this.setState({ instruction });
  }

  updateProgress(progress: FilingProgress): void {
    this.setState({ progress });
  }

  async chooseDirectory(which: 'watch' | 'archive'): Promise<void> {
    const title = which === 'watch' ? '选择待整理目录' : '选择归档根目录';
    const picked = await this.workspace.pickDirectory(title);
    if (!picked) {
      return;
    }
    const state = this.getState();
    const watchDir = which === 'watch' ? picked : state.watchDir;
    const archiveRoot = which === 'archive' ? picked : state.archiveRoot;
    const active = state.workspaces.find((item) => item.id === state.activeWorkspaceId);
    const name = active?.name ?? (watchDir.split(/[\\/]/).filter(Boolean).pop() || '默认工作区');
    try {
      await this.workspace.saveWorkspace(name, watchDir, archiveRoot, active?.id);
      this.alerts.notify('success', '目录已更新');
      await this.refresh();
    } catch (error) {
      this.alerts.notify('error', '保存目录失败', error instanceof Error ? error.message : undefined);
    }
  }

  toggleAddWorkspace(open: boolean): void {
    this.setState({
      addingWorkspace: open,
      newWorkspaceName: '',
      newWatchDir: '',
      newArchiveRoot: this.getState().archiveRoot
    });
  }

  setNewWorkspaceName(newWorkspaceName: string): void {
    this.setState({ newWorkspaceName });
  }

  async pickNewWorkspaceDir(which: 'watch' | 'archive'): Promise<void> {
    const picked = await this.workspace.pickDirectory(which === 'watch' ? '选择新工作区的待整理目录' : '选择归档根目录');
    if (!picked) {
      return;
    }
    if (which === 'watch') {
      const fallbackName = picked.split(/[\\/]/).filter(Boolean).pop() ?? '新工作区';
      this.setState({
        newWatchDir: picked,
        newWorkspaceName: this.getState().newWorkspaceName || fallbackName
      });
    } else {
      this.setState({ newArchiveRoot: picked });
    }
  }

  async createWorkspace(): Promise<void> {
    const s = this.getState();
    if (!s.newWatchDir.trim() || !s.newArchiveRoot.trim()) {
      this.alerts.notify('warning', '请同时选择待整理目录与归档根目录');
      return;
    }
    try {
      await this.workspace.saveWorkspace(
        s.newWorkspaceName.trim() || '新工作区',
        s.newWatchDir.trim(),
        s.newArchiveRoot.trim()
      );
      this.setState({ addingWorkspace: false });
      this.alerts.notify('success', '已新增并切换工作区');
      await this.refresh();
    } catch (error) {
      this.alerts.notify('error', '新增工作区失败', error instanceof Error ? error.message : undefined);
    }
  }

  async switchWorkspace(id: number): Promise<void> {
    try {
      await this.workspace.selectWorkspace(id);
      await this.refresh();
      this.alerts.notify('info', '已切换当前工作区');
    } catch (error) {
      this.alerts.notify('error', '切换工作区失败', error instanceof Error ? error.message : undefined);
    }
  }

  async generatePlan(): Promise<void> {
    const state = this.getState();
    if (!state.ready) {
      this.alerts.notify('warning', '请先选择待整理目录与归档根目录');
      return;
    }
    if (!state.modelReady) {
      this.alerts.notify('warning', '尚未配置模型接口', '请前往设置页填写 Qwen 或其他兼容接口密钥');
      this.menuNav.navigateMenu(MenuNavigationConstant.SETTINGS);
      return;
    }
    this.setState({ planning: true, error: null });
    try {
      const plan = await this.plans.generatePlan(state.instruction.trim() || undefined);
      this.setState({ planning: false, instruction: '' });
      this.alerts.notify('success', `已生成分拣方案（${plan.totalCount} 个文件）`, '请审核并微调后执行');
      await this.refresh();
      this.menuNav.navigateMenu(MenuNavigationConstant.PLAN_REVIEW);
    } catch (error) {
      const message = error instanceof Error ? error.message : '生成方案失败';
      this.setState({ planning: false, error: message });
      this.alerts.notify('error', '生成分拣方案失败', message);
      await this.refresh();
    }
  }

  async cancelActiveTask(): Promise<void> {
    await this.plans.cancelActiveTask();
    this.alerts.notify('info', '已请求停止当前任务');
  }

  async toggleWatch(): Promise<void> {
    const next = !this.getState().watch.watching;
    try {
      const watch = await this.watch.setWatching(next);
      this.setState({ watch });
      this.alerts.notify(
        'info',
        watch.watching
          ? `已开启静默监视（安静 ${watch.quietMinutes} 分钟后${watch.mode === 'plan' ? '自动生成方案' : '自动归档'}）`
          : '已停止目录监视'
      );
    } catch (error) {
      this.alerts.notify('error', '切换监视失败', error instanceof Error ? error.message : undefined);
    }
  }

  async undoRound(roundId: number): Promise<void> {
    this.setState({ undoingRoundId: roundId });
    try {
      const result = await this.archive.undoRound(roundId);
      this.setState({ undoingRoundId: null });
      this.alerts.notify('success', result.message);
      await this.refresh();
    } catch (error) {
      this.setState({ undoingRoundId: null });
      this.alerts.notify('error', '撤销失败', error instanceof Error ? error.message : undefined);
    }
  }

  openDraftPlan(): void {
    this.menuNav.navigateMenu(MenuNavigationConstant.PLAN_REVIEW);
  }

  openRound(roundId: number): void {
    this.contentNav.pushContent(ContentNavigationConstant.ROUND_DETAIL, roundId);
  }

  openSettings(): void {
    this.menuNav.navigateMenu(MenuNavigationConstant.SETTINGS);
  }

  openHabits(): void {
    this.menuNav.navigateMenu(MenuNavigationConstant.HABITS);
  }

  async reveal(targetPath: string): Promise<void> {
    if (targetPath) {
      await this.workspace.revealInExplorer(targetPath);
    }
  }
}

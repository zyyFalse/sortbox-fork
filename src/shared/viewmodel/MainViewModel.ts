import {
  MenuNavigationConstant,
  RootNavigationConstant
} from '@shared/navigation/constants';
import type {
  ContentStackEntry,
  IContentNavigationService,
  IMenuNavigationService,
  IRootNavigationService
} from '@shared/navigation/services';
import type { IAlertService, IWorkspaceService } from '@shared/services/interfaces';
import type { FilingProgress } from '@shared/types/api';
import { IDLE_PROGRESS } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface ParameterizedViewModel {
  setParameter(param: unknown): void;
}

export interface RefreshableViewModel {
  refresh(): Promise<void>;
}

export interface MainShellState extends ViewModelBaseState {
  root: string;
  menu: string;
  contentStack: ContentStackEntry[];
  draftCount: number;
  watching: boolean;
  progress: FilingProgress;
}

/**
 * 三层导航主视图模型：
 * - 根层：Initialization / Main
 * - 菜单层：切换主功能区并清空详情栈
 * - 内容层：维护真实返回栈 contentStack，入栈时通过 SetParameter 统一注入参数
 */
export class MainViewModel
  extends ViewModelBase<void, MainShellState>
  implements IRootNavigationService, IMenuNavigationService, IContentNavigationService
{
  private readonly parameterTargets = new Map<string, ParameterizedViewModel>();
  private readonly refreshTargets = new Map<string, RefreshableViewModel>();

  constructor(
    private readonly workspace: IWorkspaceService,
    private readonly alerts: IAlertService
  ) {
    super({
      loading: true,
      error: null,
      root: RootNavigationConstant.MAIN,
      menu: MenuNavigationConstant.DASHBOARD,
      contentStack: [],
      draftCount: 0,
      watching: false,
      progress: { ...IDLE_PROGRESS }
    });
  }

  registerParameterTarget(pageKey: string, vm: ParameterizedViewModel): void {
    this.parameterTargets.set(pageKey, vm);
  }

  registerRefreshTarget(pageKey: string, vm: RefreshableViewModel): void {
    this.refreshTargets.set(pageKey, vm);
  }

  activePageKey(): string {
    const state = this.getState();
    if (state.root === RootNavigationConstant.INITIALIZATION) {
      return RootNavigationConstant.INITIALIZATION;
    }
    const top = state.contentStack[state.contentStack.length - 1];
    return top ? top.key : state.menu;
  }

  async bootstrap(): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const dash = await this.workspace.getDashboard();
      const targetRoot = dash.ready
        ? RootNavigationConstant.MAIN
        : RootNavigationConstant.INITIALIZATION;
      this.setState({
        loading: false,
        root: targetRoot,
        draftCount: dash.draftPlan?.totalCount ?? 0,
        watching: dash.watch.watching,
        progress: dash.progress
      });
      await this.refreshCurrentView();
    } catch (error) {
      this.captureError(error, '初始化工作台失败');
    }
  }

  async syncBadges(): Promise<void> {
    try {
      const dash = await this.workspace.getDashboard();
      this.setState({
        draftCount: dash.draftPlan?.totalCount ?? 0,
        watching: dash.watch.watching,
        progress: dash.progress
      });
    } catch {
      // 徽标同步失败不打断当前页面操作
    }
  }

  navigateRoot(key: string): void {
    this.setState({ root: key, contentStack: [] });
    void this.refreshCurrentView();
  }

  navigateMenu(key: string): void {
    this.setState({
      root: RootNavigationConstant.MAIN,
      menu: key,
      contentStack: []
    });
    void this.refreshCurrentView();
    void this.syncBadges();
  }

  pushContent(key: string, parameter?: unknown): void {
    const entry: ContentStackEntry = { key, parameter };
    const nextStack = [...this.getState().contentStack, entry];
    this.setState({
      root: RootNavigationConstant.MAIN,
      contentStack: nextStack
    });
    const target = this.parameterTargets.get(key);
    if (target) {
      target.setParameter(parameter);
    }
  }

  goBack(): void {
    const stack = this.getState().contentStack;
    if (stack.length === 0) {
      return;
    }
    const nextStack = stack.slice(0, -1);
    this.setState({ contentStack: nextStack });
    const top = nextStack[nextStack.length - 1];
    if (top) {
      const target = this.parameterTargets.get(top.key);
      if (target) {
        target.setParameter(top.parameter);
      }
      return;
    }
    void this.refreshCurrentView();
  }

  clearContent(): void {
    if (this.getState().contentStack.length > 0) {
      this.setState({ contentStack: [] });
      void this.refreshCurrentView();
    }
  }

  canGoBack(): boolean {
    return this.getState().contentStack.length > 0;
  }

  noteExternalNotice(notice: string): void {
    if (notice.trim()) {
      this.alerts.notify('info', notice);
    }
    void this.syncBadges();
    void this.refreshCurrentView();
  }

  noteProgress(progress: FilingProgress): void {
    this.setState({ progress });
  }

  async refreshCurrentView(): Promise<void> {
    const key = this.activePageKey();
    const target = this.refreshTargets.get(key);
    if (target) {
      await target.refresh();
    }
  }
}

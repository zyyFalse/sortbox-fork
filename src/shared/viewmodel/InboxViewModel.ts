import { ContentNavigationConstant, MenuNavigationConstant } from '@shared/navigation/constants';
import type { IContentNavigationService, IMenuNavigationService } from '@shared/navigation/services';
import type { IAlertService, IPlanService, IWorkspaceService } from '@shared/services/interfaces';
import type { DiskFile } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface InboxState extends ViewModelBaseState {
  watchDir: string;
  files: DiskFile[];
  keyword: string;
  analyzing: boolean;
}

/**
 * 待整理目录视图模型：实时查看当前整理目录中的磁盘文件。
 */
export class InboxViewModel extends ViewModelBase<void, InboxState> {
  constructor(
    private readonly workspace: IWorkspaceService,
    private readonly plans: IPlanService,
    private readonly menuNav: IMenuNavigationService,
    private readonly contentNav: IContentNavigationService,
    private readonly alerts: IAlertService
  ) {
    super({
      loading: false,
      error: null,
      watchDir: '',
      files: [],
      keyword: '',
      analyzing: false
    });
  }

  async refresh(): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const [dash, files] = await Promise.all([
        this.workspace.getDashboard(),
        this.workspace.listInboxFiles()
      ]);
      this.setState({ watchDir: dash.watchDir, files, loading: false });
    } catch (error) {
      this.captureError(error, '读取待整理目录失败');
    }
  }

  setKeyword(keyword: string): void {
    this.setState({ keyword });
  }

  filteredFiles(): DiskFile[] {
    const q = this.getState().keyword.trim().toLowerCase();
    if (!q) {
      return this.getState().files;
    }
    return this.getState().files.filter(
      (file) =>
        file.fileName.toLowerCase().includes(q) ||
        file.extension.toLowerCase().includes(q)
    );
  }

  openFile(file: DiskFile): void {
    this.contentNav.pushContent(ContentNavigationConstant.FILE_DETAIL, { kind: 'disk', file });
  }

  async reveal(targetPath: string): Promise<void> {
    await this.workspace.revealInExplorer(targetPath);
  }

  async analyzeNow(): Promise<void> {
    this.setState({ analyzing: true });
    try {
      const plan = await this.plans.generatePlan();
      this.setState({ analyzing: false });
      this.alerts.notify('success', `已生成分拣方案（${plan.totalCount} 个文件）`);
      this.menuNav.navigateMenu(MenuNavigationConstant.PLAN_REVIEW);
    } catch (error) {
      this.setState({ analyzing: false });
      this.alerts.notify('error', '分析失败', error instanceof Error ? error.message : undefined);
    }
  }
}

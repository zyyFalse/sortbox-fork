import type { IContentNavigationService } from '@shared/navigation/services';
import type { IAlertService, IArchiveService, IWorkspaceService } from '@shared/services/interfaces';
import type { RoundDetail } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface RoundDetailState extends ViewModelBaseState {
  roundId: number;
  detail: RoundDetail | null;
  undoing: boolean;
}

/**
 * 单轮整理详情视图模型：通过 SetParameter 接收轮次编号，展示每个文件的移动/重命名/理由并支持一键撤销。
 */
export class RoundDetailViewModel extends ViewModelBase<number, RoundDetailState> {
  constructor(
    private readonly archive: IArchiveService,
    private readonly workspace: IWorkspaceService,
    private readonly contentNav: IContentNavigationService,
    private readonly alerts: IAlertService
  ) {
    super({ loading: false, error: null, roundId: 0, detail: null, undoing: false });
  }

  override setParameter(roundId: number): void {
    this.setState({ roundId, loading: true, error: null });
    void this.load(roundId);
  }

  async refresh(): Promise<void> {
    const id = this.getState().roundId;
    if (id > 0) {
      await this.load(id);
    }
  }

  goBack(): void {
    this.contentNav.goBack();
  }

  async undo(): Promise<void> {
    const id = this.getState().roundId;
    if (!id) {
      return;
    }
    this.setState({ undoing: true });
    try {
      const result = await this.archive.undoRound(id);
      this.setState({ undoing: false });
      this.alerts.notify('success', result.message);
      await this.load(id);
    } catch (error) {
      this.setState({ undoing: false });
      this.alerts.notify('error', '撤销失败', error instanceof Error ? error.message : undefined);
    }
  }

  async reveal(targetPath: string): Promise<void> {
    await this.workspace.revealInExplorer(targetPath);
  }

  private async load(roundId: number): Promise<void> {
    try {
      const detail = await this.archive.getRoundDetail(roundId);
      this.setState({ detail, loading: false, error: null });
    } catch (error) {
      this.captureError(error, '读取轮次详情失败');
    }
  }
}

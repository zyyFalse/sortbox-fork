import { ContentNavigationConstant } from '@shared/navigation/constants';
import type { IContentNavigationService } from '@shared/navigation/services';
import type { IAlertService, IArchiveService } from '@shared/services/interfaces';
import type { RoundRow } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface HistoryState extends ViewModelBaseState {
  rounds: RoundRow[];
  undoingRoundId: number | null;
}

/**
 * 处理记录视图模型：按轮次展示整理历史，并支持一键事务撤销。
 */
export class HistoryViewModel extends ViewModelBase<void, HistoryState> {
  constructor(
    private readonly archive: IArchiveService,
    private readonly contentNav: IContentNavigationService,
    private readonly alerts: IAlertService
  ) {
    super({ loading: false, error: null, rounds: [], undoingRoundId: null });
  }

  async refresh(): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const rounds = await this.archive.listRounds();
      this.setState({ rounds, loading: false });
    } catch (error) {
      this.captureError(error, '读取处理记录失败');
    }
  }

  openRound(roundId: number): void {
    this.contentNav.pushContent(ContentNavigationConstant.ROUND_DETAIL, roundId);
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
}

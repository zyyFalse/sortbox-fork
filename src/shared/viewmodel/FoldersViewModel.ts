import { ContentNavigationConstant } from '@shared/navigation/constants';
import type { IContentNavigationService } from '@shared/navigation/services';
import type { IAlertService, IArchiveService, IHabitService, IWorkspaceService } from '@shared/services/interfaces';
import type { FolderRow } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface FoldersState extends ViewModelBaseState {
  archiveRoot: string;
  folders: FolderRow[];
  learning: boolean;
}

/**
 * 归档目录列表视图模型：始终与磁盘实际子目录同步。
 */
export class FoldersViewModel extends ViewModelBase<void, FoldersState> {
  constructor(
    private readonly workspace: IWorkspaceService,
    private readonly archive: IArchiveService,
    private readonly habits: IHabitService,
    private readonly contentNav: IContentNavigationService,
    private readonly alerts: IAlertService
  ) {
    super({ loading: false, error: null, archiveRoot: '', folders: [], learning: false });
  }

  async refresh(): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const [dash, folders] = await Promise.all([
        this.workspace.getDashboard(),
        this.archive.listFolders()
      ]);
      this.setState({ archiveRoot: dash.archiveRoot, folders, loading: false });
    } catch (error) {
      this.captureError(error, '读取归档目录失败');
    }
  }

  openFolder(directory: string): void {
    this.contentNav.pushContent(ContentNavigationConstant.FOLDER_DETAIL, directory);
  }

  async reveal(targetPath: string): Promise<void> {
    await this.workspace.revealInExplorer(targetPath);
  }

  async learnHabitsFromArchive(): Promise<void> {
    this.setState({ learning: true });
    try {
      const res = await this.habits.learnFromArchive();
      this.setState({ learning: false });
      this.alerts.notify('success', '已从现有归档目录归纳习惯', res.summary);
    } catch (error) {
      this.setState({ learning: false });
      this.alerts.notify('error', '归纳习惯失败', error instanceof Error ? error.message : undefined);
    }
  }
}

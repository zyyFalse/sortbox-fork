import { ContentNavigationConstant } from '@shared/navigation/constants';
import type { IContentNavigationService } from '@shared/navigation/services';
import type { IArchiveService, IWorkspaceService } from '@shared/services/interfaces';
import type { DiskFile, FolderRow } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface FolderDetailState extends ViewModelBaseState {
  directory: string;
  folder: FolderRow | null;
  files: DiskFile[];
}

/**
 * 归档文件夹详情视图模型：通过 SetParameter 接收目录路径，支持再下钻文件详情并逐层返回。
 */
export class FolderDetailViewModel extends ViewModelBase<string, FolderDetailState> {
  constructor(
    private readonly archive: IArchiveService,
    private readonly workspace: IWorkspaceService,
    private readonly contentNav: IContentNavigationService
  ) {
    super({ loading: false, error: null, directory: '', folder: null, files: [] });
  }

  override setParameter(directory: string): void {
    this.setState({ directory, loading: true, error: null });
    void this.load(directory);
  }

  async refresh(): Promise<void> {
    const dir = this.getState().directory;
    if (dir) {
      await this.load(dir);
    }
  }

  openFile(file: DiskFile): void {
    this.contentNav.pushContent(ContentNavigationConstant.FILE_DETAIL, { kind: 'disk', file });
  }

  goBack(): void {
    this.contentNav.goBack();
  }

  async reveal(targetPath: string): Promise<void> {
    await this.workspace.revealInExplorer(targetPath);
  }

  private async load(directory: string): Promise<void> {
    try {
      const [folders, files] = await Promise.all([
        this.archive.listFolders(),
        this.archive.listFolderFiles(directory)
      ]);
      const folder = folders.find((item) => item.directory === directory) ?? null;
      this.setState({ folder, files, loading: false, error: null });
    } catch (error) {
      this.captureError(error, '读取文件夹内容失败');
    }
  }
}

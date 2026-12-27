import { ContentNavigationConstant } from '@shared/navigation/constants';
import type { IContentNavigationService } from '@shared/navigation/services';
import type { IArchiveService, ILibraryService, IWorkspaceService } from '@shared/services/interfaces';
import type { FolderRow, LibraryQuery, MaterialRow } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface LibraryState extends ViewModelBaseState {
  query: LibraryQuery;
  materials: MaterialRow[];
  folders: FolderRow[];
}

/**
 * 本地内容资料库视图模型：支持按文件名、AI 摘要、标签、状态和归档目录多维检索。
 */
export class LibraryViewModel extends ViewModelBase<void, LibraryState> {
  constructor(
    private readonly library: ILibraryService,
    private readonly archive: IArchiveService,
    private readonly workspace: IWorkspaceService,
    private readonly contentNav: IContentNavigationService
  ) {
    super({
      loading: false,
      error: null,
      query: { keyword: '', status: 'all', folderLabel: '' },
      materials: [],
      folders: []
    });
  }

  async refresh(): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const [materials, folders] = await Promise.all([
        this.library.queryMaterials(this.getState().query),
        this.archive.listFolders()
      ]);
      this.setState({ materials, folders, loading: false });
    } catch (error) {
      this.captureError(error, '加载资料库失败');
    }
  }

  async setKeyword(keyword: string): Promise<void> {
    const query = { ...this.getState().query, keyword };
    this.setState({ query });
    await this.search(query);
  }

  async setStatus(status: LibraryQuery['status']): Promise<void> {
    const query = { ...this.getState().query, status };
    this.setState({ query });
    await this.search(query);
  }

  async setFolderLabel(folderLabel: string): Promise<void> {
    const query = { ...this.getState().query, folderLabel };
    this.setState({ query });
    await this.search(query);
  }

  openMaterial(id: number): void {
    this.contentNav.pushContent(ContentNavigationConstant.FILE_DETAIL, { kind: 'material', materialId: id });
  }

  async reveal(targetPath: string): Promise<void> {
    await this.workspace.revealInExplorer(targetPath);
  }

  private async search(query: LibraryQuery): Promise<void> {
    try {
      const materials = await this.library.queryMaterials(query);
      this.setState({ materials, error: null });
    } catch (error) {
      this.captureError(error, '搜索资料库失败');
    }
  }
}

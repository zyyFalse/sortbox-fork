import type { IContentNavigationService } from '@shared/navigation/services';
import type { ILibraryService, IWorkspaceService } from '@shared/services/interfaces';
import type { DiskFile, FileDetailParam, MaterialDetail } from '@shared/types/api';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface FileDetailState extends ViewModelBaseState {
  diskFile: DiskFile | null;
  material: MaterialDetail | null;
}

/**
 * 文件详情视图模型：通过统一 SetParameter 同时兼容资料库记录编号与磁盘文件对象。
 */
export class FileDetailViewModel extends ViewModelBase<FileDetailParam, FileDetailState> {
  constructor(
    private readonly library: ILibraryService,
    private readonly workspace: IWorkspaceService,
    private readonly contentNav: IContentNavigationService
  ) {
    super({ loading: false, error: null, diskFile: null, material: null });
  }

  override setParameter(param: FileDetailParam): void {
    if (param.kind === 'material') {
      this.setState({ loading: true, error: null, diskFile: null, material: null });
      void this.loadById(param.materialId);
      return;
    }
    this.setState({ loading: true, error: null, diskFile: param.file, material: null });
    void this.loadByPath(param.file.path);
  }

  goBack(): void {
    this.contentNav.goBack();
  }

  async reveal(): Promise<void> {
    const s = this.getState();
    const target = s.diskFile?.path ?? s.material?.currentPath;
    if (target) {
      await this.workspace.revealInExplorer(target);
    }
  }

  private async loadById(id: number): Promise<void> {
    try {
      const material = await this.library.getMaterialDetail(id);
      this.setState({ material, loading: false, error: null });
    } catch (error) {
      this.captureError(error, '加载文件详情失败');
    }
  }

  private async loadByPath(filePath: string): Promise<void> {
    try {
      const material = await this.library.findMaterialByPath(filePath);
      this.setState({ material, loading: false, error: null });
    } catch {
      this.setState({ loading: false });
    }
  }
}

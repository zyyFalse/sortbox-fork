import { DEFAULT_MODEL_ID, DEFAULT_PROVIDER, presetById, type ModelProviderId, type ProviderPreset } from '@shared/filing/models';
import { RootNavigationConstant } from '@shared/navigation/constants';
import type { IRootNavigationService } from '@shared/navigation/services';
import type { IAlertService, IModelConfigService, IWorkspaceService } from '@shared/services/interfaces';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface InitializationState extends ViewModelBaseState {
  step: 1 | 2;
  workspaceName: string;
  watchDir: string;
  archiveRoot: string;
  provider: ModelProviderId;
  baseUrl: string;
  modelId: string;
  secret: string;
  hasKey: boolean;
  presets: ProviderPreset[];
  testing: boolean;
  testMessage: string;
  testOk: boolean | null;
}

/**
 * 首次使用引导向导视图模型：配置整理目录、归档目录与通用大模型接口。
 */
export class InitializationViewModel extends ViewModelBase<void, InitializationState> {
  constructor(
    private readonly workspace: IWorkspaceService,
    private readonly modelConfig: IModelConfigService,
    private readonly rootNav: IRootNavigationService,
    private readonly alerts: IAlertService
  ) {
    const preset = presetById(DEFAULT_PROVIDER);
    super({
      loading: false,
      error: null,
      step: 1,
      workspaceName: '默认工作区',
      watchDir: '',
      archiveRoot: '',
      provider: DEFAULT_PROVIDER,
      baseUrl: preset.defaultBaseUrl,
      modelId: DEFAULT_MODEL_ID,
      secret: '',
      hasKey: false,
      presets: [],
      testing: false,
      testMessage: '',
      testOk: null
    });
  }

  async refresh(): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const [dash, cfg] = await Promise.all([
        this.workspace.getDashboard(),
        this.modelConfig.getConfig()
      ]);
      this.setState({
        loading: false,
        watchDir: dash.watchDir,
        archiveRoot: dash.archiveRoot,
        provider: cfg.provider,
        baseUrl: cfg.baseUrl,
        modelId: cfg.modelId,
        hasKey: cfg.hasKey,
        presets: cfg.presets
      });
    } catch (error) {
      this.captureError(error, '读取引导配置失败');
    }
  }

  setStep(step: 1 | 2): void {
    this.setState({ step, error: null });
  }

  setWorkspaceName(workspaceName: string): void {
    this.setState({ workspaceName });
  }

  async pickDirectory(which: 'watch' | 'archive'): Promise<void> {
    const title = which === 'watch' ? '选择待整理目录（例如：下载或桌面）' : '选择归档根目录';
    const picked = await this.workspace.pickDirectory(title);
    if (!picked) {
      return;
    }
    if (which === 'watch') {
      const suggestedName = picked.split(/[\\/]/).filter(Boolean).pop() ?? '默认工作区';
      this.setState({
        watchDir: picked,
        workspaceName: this.getState().workspaceName === '默认工作区' ? suggestedName : this.getState().workspaceName
      });
    } else {
      this.setState({ archiveRoot: picked });
    }
  }

  setProvider(provider: ModelProviderId): void {
    const preset = presetById(provider);
    this.setState({
      provider,
      baseUrl: preset.defaultBaseUrl,
      modelId: preset.defaultModel,
      secret: '',
      testMessage: '',
      testOk: null
    });
  }

  setBaseUrl(baseUrl: string): void {
    this.setState({ baseUrl });
  }

  setModelId(modelId: string): void {
    this.setState({ modelId });
  }

  setSecret(secret: string): void {
    this.setState({ secret });
  }

  async testConnection(): Promise<void> {
    const s = this.getState();
    this.setState({ testing: true, testMessage: '正在测试连接…', testOk: null });
    try {
      const result = await this.modelConfig.testConnection({
        provider: s.provider,
        baseUrl: s.baseUrl,
        modelId: s.modelId,
        secret: s.secret.trim() || undefined
      });
      this.setState({
        testing: false,
        testOk: result.ok,
        testMessage: result.ok ? `${result.message}（${result.latencyMs}ms）` : result.message
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '连接测试失败';
      this.setState({ testing: false, testOk: false, testMessage: message });
    }
  }

  async complete(): Promise<void> {
    const s = this.getState();
    if (!s.watchDir.trim() || !s.archiveRoot.trim()) {
      this.setState({ error: '请先选择待整理目录和归档根目录' });
      return;
    }
    this.setState({ loading: true, error: null });
    try {
      await this.workspace.saveWorkspace(
        s.workspaceName.trim() || '默认工作区',
        s.watchDir.trim(),
        s.archiveRoot.trim()
      );
      const current = await this.modelConfig.getConfig();
      await this.modelConfig.saveConfig({
        provider: s.provider,
        baseUrl: s.baseUrl.trim(),
        modelId: s.modelId.trim(),
        secret: s.secret.trim() || undefined,
        readContent: current.readContent,
        maxExcerptChars: current.maxExcerptChars,
        renameMode: current.renameMode,
        watchMode: current.watchMode,
        watchQuietMinutes: current.watchQuietMinutes,
        filingHint: current.filingHint
      });
      this.setState({ loading: false });
      this.alerts.notify('success', '工作区已就绪', '现在可以开始 AI 扫描并生成分拣方案');
      this.rootNav.navigateRoot(RootNavigationConstant.MAIN);
    } catch (error) {
      this.captureError(error, '保存初始设置失败');
    }
  }

  skipToMain(): void {
    this.rootNav.navigateRoot(RootNavigationConstant.MAIN);
  }
}

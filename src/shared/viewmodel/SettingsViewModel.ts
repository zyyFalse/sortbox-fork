import {
  DEFAULT_MODEL_ID,
  DEFAULT_PROVIDER,
  presetById,
  type ModelProviderId,
  type ProviderPreset,
  type RenameMode,
  type WatchMode
} from '@shared/filing/models';
import { RootNavigationConstant } from '@shared/navigation/constants';
import type { IRootNavigationService } from '@shared/navigation/services';
import type { IAlertService, IModelConfigService } from '@shared/services/interfaces';
import { ViewModelBase, type ViewModelBaseState } from './ViewModelBase';

export interface SettingsState extends ViewModelBaseState {
  provider: ModelProviderId;
  baseUrl: string;
  modelId: string;
  secretInput: string;
  hasKey: boolean;
  maskedKey: string;
  readContent: boolean;
  maxExcerptChars: number;
  renameMode: RenameMode;
  watchMode: WatchMode;
  watchQuietMinutes: number;
  filingHint: string;
  presets: ProviderPreset[];
  saving: boolean;
  testing: boolean;
  testOk: boolean | null;
  testMessage: string;
}

/**
 * 通用大模型、隐私摘要、智能重命名与监视策略设置视图模型。
 */
export class SettingsViewModel extends ViewModelBase<void, SettingsState> {
  constructor(
    private readonly modelConfig: IModelConfigService,
    private readonly rootNav: IRootNavigationService,
    private readonly alerts: IAlertService
  ) {
    const preset = presetById(DEFAULT_PROVIDER);
    super({
      loading: false,
      error: null,
      provider: DEFAULT_PROVIDER,
      baseUrl: preset.defaultBaseUrl,
      modelId: DEFAULT_MODEL_ID,
      secretInput: '',
      hasKey: false,
      maskedKey: '',
      readContent: true,
      maxExcerptChars: 600,
      renameMode: 'meaningless_only',
      watchMode: 'plan',
      watchQuietMinutes: 5,
      filingHint: '',
      presets: [],
      saving: false,
      testing: false,
      testOk: null,
      testMessage: ''
    });
  }

  async refresh(): Promise<void> {
    this.setState({ loading: true, error: null });
    try {
      const cfg = await this.modelConfig.getConfig();
      this.setState({
        loading: false,
        provider: cfg.provider,
        baseUrl: cfg.baseUrl,
        modelId: cfg.modelId,
        secretInput: '',
        hasKey: cfg.hasKey,
        maskedKey: cfg.maskedKey,
        readContent: cfg.readContent,
        maxExcerptChars: cfg.maxExcerptChars,
        renameMode: cfg.renameMode,
        watchMode: cfg.watchMode,
        watchQuietMinutes: cfg.watchQuietMinutes,
        filingHint: cfg.filingHint,
        presets: cfg.presets
      });
    } catch (error) {
      this.captureError(error, '读取设置失败');
    }
  }

  selectProvider(provider: ModelProviderId): void {
    const preset = presetById(provider);
    this.setState({
      provider,
      baseUrl: preset.defaultBaseUrl,
      modelId: preset.defaultModel,
      secretInput: '',
      testOk: null,
      testMessage: ''
    });
  }

  setBaseUrl(baseUrl: string): void {
    this.setState({ baseUrl });
  }

  setModelId(modelId: string): void {
    this.setState({ modelId });
  }

  setSecretInput(secretInput: string): void {
    this.setState({ secretInput });
  }

  setReadContent(readContent: boolean): void {
    this.setState({ readContent });
  }

  setMaxExcerptChars(maxExcerptChars: number): void {
    this.setState({ maxExcerptChars: Math.max(200, Math.min(2000, maxExcerptChars)) });
  }

  setRenameMode(renameMode: RenameMode): void {
    this.setState({ renameMode });
  }

  setWatchMode(watchMode: WatchMode): void {
    this.setState({ watchMode });
  }

  setWatchQuietMinutes(watchQuietMinutes: number): void {
    this.setState({ watchQuietMinutes: Math.max(1, Math.min(60, watchQuietMinutes)) });
  }

  setFilingHint(filingHint: string): void {
    this.setState({ filingHint });
  }

  async testConnection(): Promise<void> {
    const s = this.getState();
    this.setState({ testing: true, testOk: null, testMessage: '正在发送探测请求…' });
    try {
      const res = await this.modelConfig.testConnection({
        provider: s.provider,
        baseUrl: s.baseUrl.trim(),
        modelId: s.modelId.trim(),
        secret: s.secretInput.trim() || undefined
      });
      this.setState({
        testing: false,
        testOk: res.ok,
        testMessage: res.ok ? `${res.message}（${res.latencyMs}ms）` : res.message
      });
      if (res.ok) {
        this.alerts.notify('success', '模型接口连接成功', `${s.modelId} · ${res.latencyMs}ms`);
      } else {
        this.alerts.notify('error', '模型接口连接失败', res.message);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '连接测试失败';
      this.setState({ testing: false, testOk: false, testMessage: message });
      this.alerts.notify('error', '连接测试失败', message);
    }
  }

  async save(): Promise<void> {
    const s = this.getState();
    this.setState({ saving: true, error: null });
    try {
      const saved = await this.modelConfig.saveConfig({
        provider: s.provider,
        baseUrl: s.baseUrl.trim(),
        modelId: s.modelId.trim(),
        secret: s.secretInput.trim() || undefined,
        readContent: s.readContent,
        maxExcerptChars: s.maxExcerptChars,
        renameMode: s.renameMode,
        watchMode: s.watchMode,
        watchQuietMinutes: s.watchQuietMinutes,
        filingHint: s.filingHint
      });
      this.setState({
        saving: false,
        secretInput: '',
        hasKey: saved.hasKey,
        maskedKey: saved.maskedKey,
        baseUrl: saved.baseUrl,
        modelId: saved.modelId
      });
      this.alerts.notify('success', '设置已保存');
    } catch (error) {
      const message = error instanceof Error ? error.message : '保存设置失败';
      this.setState({ saving: false, error: message });
      this.alerts.notify('error', '保存设置失败', message);
    }
  }

  openWizard(): void {
    this.rootNav.navigateRoot(RootNavigationConstant.INITIALIZATION);
  }
}

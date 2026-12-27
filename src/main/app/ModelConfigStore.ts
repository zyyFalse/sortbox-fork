/**
 * 通用 OpenAI 兼容模型配置存储。
 * 各提供方独立保存 Base URL、Model ID 与密钥；向渲染层仅返回掩码与就绪状态，不泄露明文密钥。
 */
import {
  maskSecret,
  normalizeProviderId,
  PROVIDER_PRESETS,
  presetById,
  type ModelConfigView,
  type ModelProviderId,
  type RenameMode,
  type SaveModelConfigInput,
  type WatchMode
} from '@shared/filing/models';
import type { ActiveModelEndpoint } from '../agent/filingAgent';
import type { FilingRepository } from '../storage/sqlite/FilingRepository';

interface StoredProviderConfig {
  baseUrl: string;
  modelId: string;
  secret: string;
}

const ENV_KEY_BY_PROVIDER: Record<ModelProviderId, string[]> = {
  qwen: ['DASHSCOPE_API_KEY', 'QWEN_API_KEY'],
  deepseek: ['DEEPSEEK_API_KEY'],
  openai: ['OPENAI_API_KEY'],
  siliconflow: ['SILICONFLOW_API_KEY'],
  ollama: [],
  custom: ['CUSTOM_OPENAI_API_KEY']
};

export class ModelConfigStore {
  constructor(private readonly repo: FilingRepository) {}

  activeProvider(): ModelProviderId {
    return normalizeProviderId(this.repo.getPreference('model_provider'));
  }

  readView(): ModelConfigView {
    const provider = this.activeProvider();
    const endpoint = this.resolveEndpoint(provider);
    return {
      provider,
      baseUrl: endpoint.baseUrl,
      modelId: endpoint.modelId,
      hasKey: !endpoint.requiresKey || Boolean(endpoint.secret),
      maskedKey: maskSecret(endpoint.secret),
      readContent: this.readContentEnabled(),
      maxExcerptChars: this.maxExcerptChars(),
      renameMode: this.renameMode(),
      watchMode: this.watchMode(),
      watchQuietMinutes: this.watchQuietMinutes(),
      filingHint: this.repo.getPreference('filing_hint') ?? '',
      presets: PROVIDER_PRESETS.map((p) => ({ ...p, models: [...p.models] }))
    };
  }

  resolveEndpoint(providerArg?: ModelProviderId, draft?: Partial<SaveModelConfigInput>): ActiveModelEndpoint {
    const provider = normalizeProviderId(draft?.provider ?? providerArg ?? this.activeProvider());
    const preset = presetById(provider);
    const stored = this.readProviderStored(provider);
    const envSecret = this.envSecretFor(provider);
    const baseUrl = (draft?.baseUrl ?? stored.baseUrl ?? preset.defaultBaseUrl).trim() || preset.defaultBaseUrl;
    const modelId = (draft?.modelId ?? stored.modelId ?? preset.defaultModel).trim() || preset.defaultModel;
    const rawSecret =
      draft?.secret === '__CLEAR__'
        ? ''
        : draft?.secret !== undefined && draft.secret.trim() !== ''
          ? draft.secret.trim()
          : stored.secret || envSecret;
    return {
      provider,
      baseUrl,
      modelId,
      secret: rawSecret,
      requiresKey: preset.requiresKey
    };
  }

  isModelReady(): boolean {
    const endpoint = this.resolveEndpoint();
    if (!endpoint.baseUrl || !endpoint.modelId) {
      return false;
    }
    return !endpoint.requiresKey || Boolean(endpoint.secret);
  }

  save(input: SaveModelConfigInput): ModelConfigView {
    const provider = normalizeProviderId(input.provider);
    const preset = presetById(provider);
    const baseUrl = input.baseUrl.trim() || preset.defaultBaseUrl;
    const modelId = input.modelId.trim() || preset.defaultModel;
    if (!baseUrl) {
      throw new Error('接口地址 Base URL 不能为空');
    }
    if (!modelId) {
      throw new Error('模型名称不能为空');
    }
    const existing = this.readProviderStored(provider);
    let nextSecret = existing.secret;
    if (input.secret === '__CLEAR__') {
      nextSecret = '';
    } else if (typeof input.secret === 'string' && input.secret.trim()) {
      nextSecret = input.secret.trim();
    }
    this.repo.setPreference('model_provider', provider);
    this.repo.setPreference(
      `provider_cfg_${provider}`,
      JSON.stringify({ baseUrl, modelId, secret: nextSecret })
    );
    this.repo.setPreference('read_content', input.readContent ? '1' : '0');
    this.repo.setPreference('max_excerpt_chars', String(Math.max(200, Math.min(2000, Math.round(input.maxExcerptChars)))));
    this.repo.setPreference('rename_mode', input.renameMode);
    this.repo.setPreference('watch_mode', input.watchMode);
    this.repo.setPreference('watch_quiet_minutes', String(Math.max(1, Math.min(60, Math.round(input.watchQuietMinutes)))));
    this.repo.setPreference('filing_hint', input.filingHint.trim());
    return this.readView();
  }

  readContentEnabled(): boolean {
    return this.repo.getPreference('read_content') !== '0';
  }

  maxExcerptChars(): number {
    const raw = Number(this.repo.getPreference('max_excerpt_chars') ?? '600');
    return Number.isFinite(raw) && raw >= 200 ? Math.min(2000, raw) : 600;
  }

  renameMode(): RenameMode {
    const raw = this.repo.getPreference('rename_mode');
    if (raw === 'all' || raw === 'off' || raw === 'meaningless_only') {
      return raw;
    }
    return 'meaningless_only';
  }

  watchMode(): WatchMode {
    return this.repo.getPreference('watch_mode') === 'auto' ? 'auto' : 'plan';
  }

  watchQuietMinutes(): number {
    const raw = Number(this.repo.getPreference('watch_quiet_minutes') ?? '5');
    return Number.isFinite(raw) && raw >= 1 ? Math.min(60, raw) : 5;
  }

  private readProviderStored(provider: ModelProviderId): StoredProviderConfig {
    const raw = this.repo.getPreference(`provider_cfg_${provider}`);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<StoredProviderConfig>;
        return {
          baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
          modelId: typeof parsed.modelId === 'string' ? parsed.modelId : '',
          secret: typeof parsed.secret === 'string' ? parsed.secret : ''
        };
      } catch {
        // 损坏 JSON 按空配置回退
      }
    }
    // 兼容 V1 旧版偏好键
    if (provider === 'openai' || provider === 'deepseek') {
      return {
        baseUrl: presetById(provider).defaultBaseUrl,
        modelId: this.repo.getPreference(`${provider}_model`) ?? '',
        secret: this.repo.getPreference(`${provider}_secret`) ?? ''
      };
    }
    return { baseUrl: '', modelId: '', secret: '' };
  }

  private envSecretFor(provider: ModelProviderId): string {
    for (const key of ENV_KEY_BY_PROVIDER[provider]) {
      const value = process.env[key]?.trim();
      if (value) {
        return value;
      }
    }
    return '';
  }
}

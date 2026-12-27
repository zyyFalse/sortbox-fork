/**
 * 通用 OpenAI 兼容模型配置与预设。
 * 默认首选阿里云百炼 Qwen（通义千问），同时支持 DeepSeek、OpenAI、硅基流动、Ollama 及任意兼容接口。
 */

export type ModelProviderId = 'qwen' | 'deepseek' | 'openai' | 'siliconflow' | 'ollama' | 'custom';

export interface ProviderPreset {
  id: ModelProviderId;
  name: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  requiresKey: boolean;
  models: Array<{ id: string; label: string }>;
}

export const PROVIDER_PRESETS: readonly ProviderPreset[] = [
  {
    id: 'qwen',
    name: '通义千问 (Qwen / 阿里云百炼)',
    description: '阿里云百炼 OpenAI 兼容接口，中文语义理解与文件分类效果均衡。',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    requiresKey: true,
    models: [
      { id: 'qwen-plus', label: 'qwen-plus（推荐，速度与分类质量均衡）' },
      { id: 'qwen-turbo', label: 'qwen-turbo（高速、低成本）' },
      { id: 'qwen-max', label: 'qwen-max（复杂语义归纳）' },
      { id: 'qwen3-32b', label: 'qwen3-32b' },
      { id: 'qwen-long', label: 'qwen-long' }
    ]
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    description: 'DeepSeek 官方 OpenAI 兼容接口。',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    requiresKey: true,
    models: [
      { id: 'deepseek-chat', label: 'deepseek-chat（推荐）' },
      { id: 'deepseek-reasoner', label: 'deepseek-reasoner' }
    ]
  },
  {
    id: 'openai',
    name: 'OpenAI',
    description: 'OpenAI 官方接口。',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    requiresKey: true,
    models: [
      { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini（推荐）' },
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
      { id: 'gpt-4.1', label: 'gpt-4.1' }
    ]
  },
  {
    id: 'siliconflow',
    name: '硅基流动 (SiliconFlow)',
    description: '国内聚合 OpenAI 兼容接口，支持 Qwen / DeepSeek 开源系列。',
    defaultBaseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    requiresKey: true,
    models: [
      { id: 'Qwen/Qwen2.5-72B-Instruct', label: 'Qwen2.5-72B-Instruct' },
      { id: 'Qwen/Qwen2.5-7B-Instruct', label: 'Qwen2.5-7B-Instruct' },
      { id: 'deepseek-ai/DeepSeek-V3', label: 'DeepSeek-V3' }
    ]
  },
  {
    id: 'ollama',
    name: 'Ollama（本机离线）',
    description: '连接本机 Ollama 服务，数据完全不出本机，无需密钥。',
    defaultBaseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:7b',
    requiresKey: false,
    models: [
      { id: 'qwen2.5:7b', label: 'qwen2.5:7b' },
      { id: 'qwen3:8b', label: 'qwen3:8b' },
      { id: 'llama3.1:8b', label: 'llama3.1:8b' }
    ]
  },
  {
    id: 'custom',
    name: '自定义 OpenAI 兼容接口',
    description: '填写任意兼容 /chat/completions 的接口地址与模型名称。',
    defaultBaseUrl: '',
    defaultModel: '',
    requiresKey: true,
    models: []
  }
] as const;

export const DEFAULT_PROVIDER: ModelProviderId = 'qwen';
export const DEFAULT_MODEL_ID = 'qwen-plus';

export type RenameMode = 'meaningless_only' | 'all' | 'off';
export type WatchMode = 'plan' | 'auto';

export interface ModelConfigView {
  provider: ModelProviderId;
  baseUrl: string;
  modelId: string;
  hasKey: boolean;
  maskedKey: string;
  readContent: boolean;
  maxExcerptChars: number;
  renameMode: RenameMode;
  watchMode: WatchMode;
  watchQuietMinutes: number;
  filingHint: string;
  presets: ProviderPreset[];
}

export interface SaveModelConfigInput {
  provider: ModelProviderId;
  baseUrl: string;
  modelId: string;
  /** 留空表示保留该提供方已保存的密钥；传入 '__CLEAR__' 表示清空 */
  secret?: string;
  readContent: boolean;
  maxExcerptChars: number;
  renameMode: RenameMode;
  watchMode: WatchMode;
  watchQuietMinutes: number;
  filingHint: string;
}

export interface TestConnectionResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  modelEcho?: string;
}

export function presetById(provider: string): ProviderPreset {
  const found = PROVIDER_PRESETS.find((item) => item.id === provider);
  return found ?? PROVIDER_PRESETS[0]!;
}

export function normalizeProviderId(provider: string | null | undefined): ModelProviderId {
  const found = PROVIDER_PRESETS.find((item) => item.id === provider);
  return found ? found.id : DEFAULT_PROVIDER;
}

export function maskSecret(secret: string): string {
  const trimmed = secret.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.length <= 8) {
    return '••••••••';
  }
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

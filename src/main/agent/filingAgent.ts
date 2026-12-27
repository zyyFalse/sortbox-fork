/**
 * 通用 OpenAI 兼容分拣 Agent（默认适配阿里云百炼 Qwen，支持 DeepSeek / OpenAI / 硅基流动 / Ollama / 自定义接口）。
 */
import type { ModelProviderId, RenameMode, TestConnectionResult } from '@shared/filing/models';
import type { FolderRow, UserHabit } from '@shared/types/api';
import type { NatureEvidence } from '../probe/natureProbe';
import {
  buildPlanSystemPrompt,
  buildPlanUserPrompt,
  extractJsonPayload,
  parseBatchProposals,
  parseHabitCandidates
} from './planPrompts';

export { extractJsonPayload };

export interface ActiveModelEndpoint {
  provider: ModelProviderId;
  baseUrl: string;
  modelId: string;
  secret: string;
  requiresKey: boolean;
}

export interface BatchFileEvidence {
  filePath: string;
  fileName: string;
  sizeBytes: number;
  modifiedAt: number;
  evidence: NatureEvidence;
}

export interface BatchPlanRequest {
  files: BatchFileEvidence[];
  existingFolders: FolderRow[];
  habits: UserHabit[];
  renameMode: RenameMode;
  filingHint: string;
  instruction: string;
}

export interface BatchPlanProposal {
  filePath: string;
  action: 'move' | 'stay';
  targetFolder: string;
  isNewFolder: boolean;
  suggestedName: string | null;
  applyRename: boolean;
  aiSummary: string;
  tags: string[];
  reason: string;
  confidence: number;
}

export interface HabitCandidate {
  title: string;
  ruleText: string;
  confidence: number;
}

export interface HabitFeedbackEntry {
  fileName: string;
  aiSummary: string;
  originalTarget: string;
  finalAction: 'move' | 'stay';
  finalTarget: string;
  userEdited: boolean;
}

export interface IAgentEngine {
  testConnection(endpoint: ActiveModelEndpoint): Promise<TestConnectionResult>;
  planBatch(endpoint: ActiveModelEndpoint, request: BatchPlanRequest, signal?: AbortSignal): Promise<BatchPlanProposal[]>;
  summarizeHabitsFromFeedback(
    endpoint: ActiveModelEndpoint,
    entries: HabitFeedbackEntry[],
    existingHabits: UserHabit[],
    signal?: AbortSignal
  ): Promise<HabitCandidate[]>;
  summarizeHabitsFromArchive(
    endpoint: ActiveModelEndpoint,
    folders: FolderRow[],
    existingHabits: UserHabit[],
    signal?: AbortSignal
  ): Promise<HabitCandidate[]>;
}

const REQUEST_TIMEOUT_MS = 60_000;

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/g, '');
  if (!trimmed) {
    throw new Error('模型接口地址为空，请在设置页填写 Base URL');
  }
  return trimmed.endsWith('/chat/completions') ? trimmed : `${trimmed}/chat/completions`;
}

function buildHeaders(endpoint: ActiveModelEndpoint): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const secret = endpoint.secret.trim();
  if (secret) {
    headers['Authorization'] = `Bearer ${secret}`;
  } else if (endpoint.requiresKey) {
    throw new Error('尚未配置模型密钥，请前往设置页填写');
  }
  return headers;
}

async function callChatCompletion(
  endpoint: ActiveModelEndpoint,
  messages: Array<{ role: 'system' | 'user'; content: string }>,
  options: { maxTokens?: number; temperature?: number; signal?: AbortSignal } = {}
): Promise<{ content: string; model?: string }> {
  const url = normalizeBaseUrl(endpoint.baseUrl);
  const headers = buildHeaders(endpoint);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error('模型请求超时')), REQUEST_TIMEOUT_MS);
  const onExternalAbort = (): void => controller.abort(new Error('已取消'));
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const body: Record<string, unknown> = {
      model: endpoint.modelId.trim(),
      messages,
      temperature: options.temperature ?? 0.2
    };
    if (options.maxTokens) {
      body['max_tokens'] = options.maxTokens;
    }
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(formatHttpError(response.status, text));
    }
    const data = (await response.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const content = data.choices?.[0]?.message?.content ?? '';
    if (!content.trim()) {
      throw new Error('模型返回空内容');
    }
    return { content, model: data.model };
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}

function formatHttpError(status: number, body: string): string {
  if (status === 401 || status === 403) {
    return `鉴权失败（HTTP ${status}）：请检查 API 密钥是否有效或是否有权调用该模型`;
  }
  if (status === 404) {
    return `接口或模型不存在（HTTP 404）：请检查 Base URL 与模型名称`;
  }
  if (status === 429) {
    return '请求过于频繁或额度不足（HTTP 429），请稍后重试';
  }
  const snippet = body.replace(/\s+/g, ' ').trim().slice(0, 140);
  return `接口返回错误（HTTP ${status}）${snippet ? `：${snippet}` : ''}`;
}

export class OpenAICompatibleAgent implements IAgentEngine {
  async testConnection(endpoint: ActiveModelEndpoint): Promise<TestConnectionResult> {
    const started = Date.now();
    try {
      const res = await callChatCompletion(
        endpoint,
        [
          { role: 'system', content: '你是一个连通性检查助手，仅回复 OK。' },
          { role: 'user', content: 'ping' }
        ],
        { maxTokens: 16, temperature: 0 }
      );
      return {
        ok: true,
        latencyMs: Date.now() - started,
        message: '连接正常',
        modelEcho: res.model ?? endpoint.modelId
      };
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: error instanceof Error ? error.message : '连接失败'
      };
    }
  }

  async planBatch(
    endpoint: ActiveModelEndpoint,
    request: BatchPlanRequest,
    signal?: AbortSignal
  ): Promise<BatchPlanProposal[]> {
    const existingSet = new Set(request.existingFolders.map((item) => item.label));
    const response = await callChatCompletion(
      endpoint,
      [
        { role: 'system', content: buildPlanSystemPrompt(request) },
        { role: 'user', content: buildPlanUserPrompt(request) }
      ],
      { temperature: 0.15, signal }
    );
    return parseBatchProposals(response.content, request.files, existingSet, request.renameMode);
  }

  async summarizeHabitsFromFeedback(
    endpoint: ActiveModelEndpoint,
    entries: HabitFeedbackEntry[],
    existingHabits: UserHabit[],
    signal?: AbortSignal
  ): Promise<HabitCandidate[]> {
    if (entries.length === 0) {
      return [];
    }
    const system = [
      '你是分拣匣的习惯总结助手。请从用户刚确认/修改过的整理记录中，提炼 1~3 条简洁、通用、可复用的中文整理习惯。',
      '不要重复已有习惯；若某条已有习惯需要微调，可沿用同一 title 更新其 ruleText。',
      '仅返回 JSON 对象：{"habits":[{"title":"10字以内标题","ruleText":"清晰可执行的分类偏好描述","confidence":0.85}]}'
    ].join('\n');
    const user = JSON.stringify({
      existingHabits: existingHabits.map((h) => ({ title: h.title, ruleText: h.ruleText })),
      recentDecisions: entries.slice(0, 25)
    });
    const res = await callChatCompletion(
      endpoint,
      [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ],
      { temperature: 0.2, signal }
    );
    return parseHabitCandidates(res.content);
  }

  async summarizeHabitsFromArchive(
    endpoint: ActiveModelEndpoint,
    folders: FolderRow[],
    existingHabits: UserHabit[],
    signal?: AbortSignal
  ): Promise<HabitCandidate[]> {
    if (folders.length === 0) {
      return [];
    }
    const system = [
      '你是分拣匣的归档风格分析助手。请根据用户磁盘中已有的归档目录及其示例文件，归纳 2~5 条用户现有的文件分类习惯。',
      '不要重复已有习惯。仅返回 JSON 对象：{"habits":[{"title":"简短标题","ruleText":"清晰的归类原则","confidence":0.85}]}'
    ].join('\n');
    const user = JSON.stringify({
      existingHabits: existingHabits.map((h) => ({ title: h.title, ruleText: h.ruleText })),
      archiveFolders: folders.map((f) => ({ label: f.label, fileCount: f.fileCount, sampleFiles: f.sampleFiles }))
    });
    const res = await callChatCompletion(
      endpoint,
      [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ],
      { temperature: 0.2, signal }
    );
    return parseHabitCandidates(res.content);
  }
}

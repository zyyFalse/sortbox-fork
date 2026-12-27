/**
 * AI 分拣规划的 Prompt 模板、JSON 清洗与响应规范化逻辑。
 */
import {
  builtinCategory,
  looksMeaninglessName,
  sanitizeFolderLabel,
  sanitizeSuggestedFileName
} from '@shared/filing/decide';
import type { RenameMode } from '@shared/filing/models';
import type { BatchFileEvidence, BatchPlanProposal, BatchPlanRequest, HabitCandidate } from './filingAgent';

interface RawPlanItem {
  fileName?: string;
  action?: string;
  targetFolder?: string;
  suggestedName?: string | null;
  summary?: string;
  tags?: unknown;
  reason?: string;
  confidence?: number;
}

/** 提取模型返回文本中的 JSON 主体，兼容 reasoning 标签与 Markdown 代码块。 */
export function extractJsonPayload(raw: string): unknown {
  const stripped = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```json\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  try {
    return JSON.parse(stripped);
  } catch {
    const startObj = stripped.indexOf('{');
    const startArr = stripped.indexOf('[');
    const start =
      startObj >= 0 && startArr >= 0 ? Math.min(startObj, startArr) : Math.max(startObj, startArr);
    if (start < 0) {
      throw new Error('模型返回内容不包含有效 JSON');
    }
    const end = stripped[start] === '[' ? stripped.lastIndexOf(']') : stripped.lastIndexOf('}');
    if (end <= start) {
      throw new Error('模型返回的 JSON 不完整');
    }
    return JSON.parse(stripped.slice(start, end + 1));
  }
}

export function buildPlanSystemPrompt(request: BatchPlanRequest): string {
  const renameRule =
    request.renameMode === 'off'
      ? '重命名策略：关闭，所有 suggestedName 必须为 null。'
      : request.renameMode === 'all'
        ? '重命名策略：为所有命名不够清晰的文件提供简洁规范的中文/英文重命名建议（必须保留原扩展名）。'
        : '重命名策略：仅当原文件名明显无意义（如纯数字、微信图片_xxx、IMG_xxx、新建文本文档、乱码、UUID）时才在 suggestedName 给出清晰新文件名（保留原扩展名）；原文件名已清晰可读时 suggestedName 必须为 null。';

  return [
    '你是桌面应用「分拣匣」的智能文件整理规划助手。你会一次收到一批待整理文件的元信息与少量本地内容摘要，需要统筹全局给出一致、克制、不碎片化的整理方案。',
    '核心原则：',
    '1. 优先复用已有归档文件夹（existingFolders），不要为同一主题创建近义重复目录（例如不要同时建“数据挖掘”和“数据挖掘课件”）。',
    '2. 若这批文件中有多份明显属于同一课程、项目或主题，应统一归入同一个简洁新建文件夹名（单层目录名，不含斜杠和 Windows 非法字符）。',
    '3. 若文件无明显主题但类型明确，可归入常规类型文件夹（如 安装包、压缩包、图片、音频、视频、表格、文档、代码与脚本）。',
    '4. 严格尊重用户的「已学习整理习惯」和「本轮整理指令」。',
    '5. 证据确实不足以判断时使用 action="stay"，并在 reason 说明原因。',
    renameRule,
    '严格仅输出一个 JSON 对象，不要包含额外解释文本，格式如下：',
    '{"items":[{"fileName":"原文件名","action":"move或stay","targetFolder":"目标文件夹名(stay时为空字符串)","suggestedName":"建议新文件名或null","summary":"一句话中文内容摘要(35字以内)","tags":["标签1","标签2"],"reason":"简明分类理由(50字以内)","confidence":0.9}]}'
  ].join('\n');
}

export function buildPlanUserPrompt(request: BatchPlanRequest): string {
  return JSON.stringify({
    existingFolders: request.existingFolders.map((f) => ({
      name: f.label,
      fileCount: f.fileCount,
      sampleFiles: f.sampleFiles.slice(0, 5)
    })),
    learnedHabits: request.habits.map((h) => ({ title: h.title, rule: h.ruleText })),
    permanentHint: request.filingHint.trim() || undefined,
    roundInstruction: request.instruction.trim() || undefined,
    files: request.files.map((f) => ({
      fileName: f.fileName,
      repairedName: f.evidence.repairedName !== f.fileName ? f.evidence.repairedName : undefined,
      extension: f.evidence.extension,
      sizeBytes: f.sizeBytes,
      title: f.evidence.title || undefined,
      contentExcerpt: f.evidence.excerpt || undefined,
      archiveEntries: f.evidence.archiveNames.length ? f.evidence.archiveNames.slice(0, 15) : undefined
    }))
  });
}

export function parseBatchProposals(
  rawContent: string,
  files: BatchFileEvidence[],
  existingFolders: Set<string>,
  renameMode: RenameMode
): BatchPlanProposal[] {
  const parsed = extractJsonPayload(rawContent) as { items?: RawPlanItem[] } | RawPlanItem[];
  const rawItems = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
  const byName = new Map<string, RawPlanItem>();
  for (const item of rawItems) {
    if (item && typeof item.fileName === 'string') {
      byName.set(item.fileName, item);
    }
  }
  return files.map((file) => normalizeProposal(file, byName.get(file.fileName), existingFolders, renameMode));
}

function normalizeProposal(
  file: BatchFileEvidence,
  raw: RawPlanItem | undefined,
  existingFolders: Set<string>,
  renameMode: RenameMode
): BatchPlanProposal {
  const fallbackCategory = builtinCategory(file.evidence.extension);
  if (!raw) {
    if (fallbackCategory) {
      return {
        filePath: file.filePath,
        action: 'move',
        targetFolder: fallbackCategory,
        isNewFolder: !existingFolders.has(fallbackCategory),
        suggestedName: null,
        applyRename: false,
        aiSummary: file.evidence.title ?? `${file.evidence.extension || '未知'} 文件`,
        tags: [fallbackCategory],
        reason: `模型未返回该项，按扩展名归入${fallbackCategory}`,
        confidence: 0.6
      };
    }
    return {
      filePath: file.filePath,
      action: 'stay',
      targetFolder: '',
      isNewFolder: false,
      suggestedName: null,
      applyRename: false,
      aiSummary: file.evidence.title ?? file.fileName,
      tags: [],
      reason: '模型未给出明确归宿，暂留在原目录',
      confidence: 0.3
    };
  }

  const wantsMove = raw.action === 'move';
  const safeFolder = wantsMove ? sanitizeFolderLabel(raw.targetFolder) : null;
  const action: 'move' | 'stay' = wantsMove && safeFolder ? 'move' : 'stay';
  const targetFolder = action === 'move' && safeFolder ? safeFolder : '';
  const isNewFolder = action === 'move' && !existingFolders.has(targetFolder);

  const allowRename =
    renameMode === 'all' || (renameMode === 'meaningless_only' && looksMeaninglessName(file.fileName));
  const suggestedName =
    allowRename && typeof raw.suggestedName === 'string'
      ? sanitizeSuggestedFileName(raw.suggestedName, file.fileName)
      : null;

  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 16))
        .slice(0, 3)
    : [];

  const summary =
    typeof raw.summary === 'string' && raw.summary.trim()
      ? raw.summary.trim().slice(0, 80)
      : file.evidence.title ?? `${file.evidence.extension || '文件'} · ${file.fileName}`;

  const reason =
    typeof raw.reason === 'string' && raw.reason.trim()
      ? raw.reason.trim().slice(0, 140)
      : action === 'move'
        ? `归入${targetFolder}`
        : '证据不足，暂留在原地';

  const confidence =
    typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
      ? Math.max(0, Math.min(1, raw.confidence))
      : 0.8;

  return {
    filePath: file.filePath,
    action,
    targetFolder,
    isNewFolder,
    suggestedName,
    applyRename: Boolean(suggestedName),
    aiSummary: summary,
    tags,
    reason,
    confidence
  };
}

export function parseHabitCandidates(raw: string): HabitCandidate[] {
  const parsed = extractJsonPayload(raw) as { habits?: Array<{ title?: unknown; ruleText?: unknown; confidence?: unknown }> };
  const list = Array.isArray(parsed?.habits) ? parsed.habits : [];
  const results: HabitCandidate[] = [];
  for (const item of list) {
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 24) : '';
    const ruleText = typeof item.ruleText === 'string' ? item.ruleText.trim().slice(0, 160) : '';
    if (!title || !ruleText) {
      continue;
    }
    const confidence =
      typeof item.confidence === 'number' && Number.isFinite(item.confidence)
        ? Math.max(0.3, Math.min(1, item.confidence))
        : 0.85;
    results.push({ title, ruleText, confidence });
  }
  return results.slice(0, 5);
}

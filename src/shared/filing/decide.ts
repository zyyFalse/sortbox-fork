/**
 * 纯领域规则与文件名校验函数。无文件系统与 React 依赖。
 */

export type FolderKind = 'builtin' | 'specific';

export interface KnownFolder {
  id: number;
  label: string;
  kind: FolderKind;
  createdAt: number;
}

export interface FilingEvidence {
  fileName: string;
  extension: string;
  repairedName: string;
  title: string | null;
  excerpt?: string | null;
  archiveNames: string[];
}

export type FilingDecision =
  | { action: 'stay'; reason: string }
  | { action: 'hit'; folderId: number; label: string; reason?: string }
  | { action: 'create'; label: string; kind: FolderKind; reason?: string };

const BUILTIN: Record<string, string> = {
  exe: '安装包',
  msi: '安装包',
  dmg: '安装包',
  apk: '安装包',
  zip: '压缩包',
  '7z': '压缩包',
  rar: '压缩包',
  tar: '压缩包',
  gz: '压缩包',
  png: '图片',
  jpg: '图片',
  jpeg: '图片',
  gif: '图片',
  webp: '图片',
  svg: '图片',
  bmp: '图片',
  mp3: '音频',
  wav: '音频',
  flac: '音频',
  m4a: '音频',
  mp4: '视频',
  mkv: '视频',
  avi: '视频',
  mov: '视频',
  xls: '表格',
  xlsx: '表格',
  csv: '表格',
  pdf: '文档',
  doc: '文档',
  docx: '文档',
  ppt: '文档',
  pptx: '文档',
  txt: '文档',
  md: '文档',
  py: '代码与脚本',
  ts: '代码与脚本',
  tsx: '代码与脚本',
  js: '代码与脚本',
  java: '代码与脚本',
  cpp: '代码与脚本',
  c: '代码与脚本',
  json: '代码与脚本',
  html: '代码与脚本',
  sql: '代码与脚本'
};

const REPEAT_BEFORE_SPECIFIC = 2;
const WINDOWS_ILLEGAL = /[<>:"/\\|?*]/g;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function stripIllegalChars(raw: string): string {
  let out = '';
  for (const ch of raw) {
    out += ch.charCodeAt(0) < 32 ? ' ' : ch;
  }
  return out.replace(WINDOWS_ILLEGAL, ' ');
}

/** 扩展名对应的默认分类。未知扩展名返回 null。 */
export function builtinCategory(extension: string): string | null {
  return BUILTIN[extension.toLowerCase()] ?? null;
}

/** 清洗并校验 Windows/跨平台安全的文件夹名称，不合法返回 null。 */
export function sanitizeFolderLabel(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const cleaned = stripIllegalChars(raw)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..' || cleaned.length > 48) {
    return null;
  }
  if (WINDOWS_RESERVED.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/** 清洗建议的新文件名，强制保留原始扩展名，防止路径穿越和非法字符。 */
export function sanitizeSuggestedFileName(
  raw: string | null | undefined,
  originalFileName: string
): string | null {
  if (!raw) {
    return null;
  }
  const dot = originalFileName.lastIndexOf('.');
  const origExt = dot > 0 ? originalFileName.slice(dot) : '';
  const cleaned = stripIllegalChars(raw)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return null;
  }
  const hasSameExt = origExt && cleaned.toLowerCase().endsWith(origExt.toLowerCase());
  const stem = hasSameExt ? cleaned.slice(0, -origExt.length).trim() : cleaned.replace(/\.[^.]+$/, '').trim();
  if (!stem || WINDOWS_RESERVED.test(stem)) {
    return null;
  }
  const limitedStem = stem.slice(0, 80);
  const finalName = `${limitedStem}${origExt}`;
  return finalName === originalFileName ? null : finalName;
}

/** 判断文件名是否属于无意义、自动生成或难以辨识的名称，适合给出智能重命名建议。 */
export function looksMeaninglessName(fileName: string): boolean {
  const stem = stemOf(fileName).trim();
  if (!stem) {
    return true;
  }
  if (/^\d{1,18}([_-]\d+)*$/.test(stem)) {
    return true;
  }
  if (/^(img|dsc|pxl|wx|mmexport|screenshot|screen|capture|pic|photo|image|doc|document|file|untitled|new|download|temp|tmp|copy)[_\-\s()]*[\d\s\-_()]*$/i.test(stem)) {
    return true;
  }
  if (/^(微信图片|微信截图|新建文本文档|新建\s*microsoft|未命名|下载|截图|副本|最终版|文档|表格|演示文稿)[\d\s_\-()（）]*$/i.test(stem)) {
    return true;
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(stem)) {
    return true;
  }
  if (/^[0-9a-f]{16,}$/i.test(stem)) {
    return true;
  }
  return false;
}

/** 从标题或修复后的文件名里取出至少两个字的名称。 */
export function extractLabels(repairedName: string, title: string | null): string[] {
  const stem = stemOf(repairedName);
  const sources = [title, stem].filter((item): item is string => item !== null && item.trim() !== '');
  const found = new Set<string>();
  for (const source of sources) {
    for (const part of source.split(/[\s_\-.—·,，。()（）[\]]+/u)) {
      const token = part.trim();
      if (Array.from(token).length >= 2 && !/^\d+$/u.test(token)) {
        found.add(token);
      }
    }
  }
  return [...found];
}

function stemOf(fileName: string): string {
  const base = fileName.split(/[/\\]/u).pop() ?? fileName;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

function blob(evidence: FilingEvidence): string {
  return [evidence.fileName, evidence.repairedName, evidence.title ?? '', ...evidence.archiveNames]
    .join('\n')
    .toLowerCase();
}

function earlier(left: KnownFolder, right: KnownFolder): number {
  if (left.createdAt !== right.createdAt) {
    return left.createdAt - right.createdAt;
  }
  return left.id - right.id;
}

function nameHits(folders: KnownFolder[], evidence: FilingEvidence): KnownFolder[] {
  const text = blob(evidence);
  return folders
    .filter((folder) => folder.kind === 'specific' && text.includes(folder.label.toLowerCase()))
    .sort(earlier);
}

/**
 * 本地确定性启发式分类（用于离线演示/单元测试/闸门验证）。
 */
export function decideFiling(input: {
  evidence: FilingEvidence;
  folders: KnownFolder[];
  priorCounts: Record<string, number>;
}): FilingDecision {
  const named = nameHits(input.folders, input.evidence);
  const firstNamed = named[0];
  if (firstNamed) {
    return { action: 'hit', folderId: firstNamed.id, label: firstNamed.label };
  }
  const ready = extractLabels(input.evidence.repairedName, input.evidence.title)
    .filter((label) => (input.priorCounts[label] ?? 0) >= REPEAT_BEFORE_SPECIFIC)
    .filter((label) => !input.folders.some((folder) => folder.label === label))
    .sort((left, right) => right.length - left.length || left.localeCompare(right, 'zh'));
  const specific = ready[0];
  if (specific) {
    return { action: 'create', label: specific, kind: 'specific' };
  }
  const category = builtinCategory(input.evidence.extension);
  if (!category) {
    return { action: 'stay', reason: '证据不足以确定归宿' };
  }
  const coarse = input.folders
    .filter((folder) => folder.kind === 'builtin' && folder.label === category)
    .sort(earlier);
  const existing = coarse[0];
  if (existing) {
    return { action: 'hit', folderId: existing.id, label: existing.label };
  }
  return { action: 'create', label: category, kind: 'builtin' };
}

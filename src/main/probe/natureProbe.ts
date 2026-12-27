/**
 * 本地受控内容探针：提取文件名修复结果、元信息标题、压缩包目录与有字节上限的少量正文摘要。
 * 任何单文件解析失败均安全降级为空证据，绝不阻断整批分拣。
 */
import { open } from 'node:fs/promises';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import iconv from 'iconv-lite';
import yauzl from 'yauzl';
import { fileExtension } from '../model/naming';

const TEXT_HEAD_BYTES = 16_384;
const PDF_HEAD_BYTES = 196_608;
const XML_BYTES = 32_768;
const ENTRY_LIMIT = 40;

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'yaml', 'yml', 'xml', 'html', 'htm',
  'js', 'ts', 'tsx', 'jsx', 'py', 'java', 'c', 'cpp', 'h', 'cs', 'go', 'rs', 'sql', 'sh', 'ps1', 'css', 'ini', 'log'
]);

export interface NatureEvidence {
  fileName: string;
  extension: string;
  repairedName: string;
  title: string | null;
  excerpt: string | null;
  archiveNames: string[];
}

export interface ProbeOptions {
  readContent?: boolean;
  maxExcerptChars?: number;
}

export async function probeFile(filePath: string, options: ProbeOptions = {}): Promise<NatureEvidence> {
  const fileName = path.basename(filePath);
  const extension = fileExtension(fileName);
  const repairedName = repairName(fileName);
  const readContent = options.readContent !== false;
  const maxChars = Math.max(120, Math.min(2000, options.maxExcerptChars ?? 600));

  try {
    if (TEXT_EXTENSIONS.has(extension)) {
      const head = await readHead(filePath, TEXT_HEAD_BYTES);
      const excerpt = readContent ? extractTextExcerpt(head, maxChars) : null;
      return { fileName, extension, repairedName, title: null, excerpt, archiveNames: [] };
    }
    if (extension === 'pdf') {
      const head = await readHead(filePath, readContent ? PDF_HEAD_BYTES : 65_536);
      const title = pdfTitle(head);
      const excerpt = readContent ? pdfTextExcerpt(head, maxChars) : null;
      return { fileName, extension, repairedName, title, excerpt, archiveNames: [] };
    }
    if (extension === 'docx' || extension === 'pptx' || extension === 'xlsx') {
      const office = await probeOffice(filePath, extension, readContent, maxChars);
      return {
        fileName,
        extension,
        repairedName,
        title: office.title,
        excerpt: office.excerpt,
        archiveNames: []
      };
    }
    if (extension === 'zip') {
      const archiveNames = await zipNames(filePath);
      return { fileName, extension, repairedName, title: null, excerpt: null, archiveNames };
    }
    return { fileName, extension, repairedName, title: null, excerpt: null, archiveNames: [] };
  } catch {
    return { fileName, extension, repairedName, title: null, excerpt: null, archiveNames: [] };
  }
}

/** 把按拉丁字母误读的 GBK 文件名试着还原。还原不成则用原名。 */
export function repairName(fileName: string): string {
  const bytes = Buffer.from(fileName, 'latin1');
  const decoded = iconv.decode(bytes, 'gbk');
  if (decoded.includes('\uFFFD') || decoded === fileName) {
    return fileName;
  }
  if (!/[\u4e00-\u9fff]/u.test(decoded)) {
    return fileName;
  }
  return decoded;
}

export function pdfTitle(head: Buffer): string | null {
  const text = head.subarray(0, 65_536).toString('latin1');
  const match = /\/Title\s*\(([^)]{1,200})\)/u.exec(text);
  const value = match?.[1]?.trim();
  if (!value) {
    return null;
  }
  const asUtf8 = Buffer.from(value, 'latin1').toString('utf8');
  return asUtf8.includes('\uFFFD') ? value : asUtf8;
}

export function coreTitle(xml: string): string | null {
  const match = /<dc:title[^>]*>([^<]{1,120})<\/dc:title>/u.exec(xml.slice(0, XML_BYTES));
  const value = match?.[1]?.trim();
  return value && value.length > 0 ? decodeXmlEntities(value) : null;
}

export function stripXmlToText(xml: string, maxChars: number): string | null {
  const cleaned = decodeXmlEntities(
    xml
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
  if (!cleaned) {
    return null;
  }
  return cleaned.slice(0, maxChars);
}

function extractTextExcerpt(head: Buffer, maxChars: number): string | null {
  if (head.length === 0) {
    return null;
  }
  let text = head.toString('utf8');
  if (text.includes('\uFFFD')) {
    const gbk = iconv.decode(head, 'gbk');
    if (!gbk.includes('\uFFFD')) {
      text = gbk;
    }
  }
  const normalized = text.split('\0').join('').replace(/\s+/g, ' ').trim();
  return normalized ? normalized.slice(0, maxChars) : null;
}

function pdfTextExcerpt(head: Buffer, maxChars: number): string | null {
  const chunks: string[] = [];
  const rawLatin = head.toString('latin1');
  collectPdfStrings(rawLatin, chunks, maxChars);

  let offset = 0;
  let inflatedCount = 0;
  while (chunks.join(' ').length < maxChars && inflatedCount < 6) {
    const startIdx = rawLatin.indexOf('stream', offset);
    if (startIdx < 0) {
      break;
    }
    let dataStart = startIdx + 6;
    if (rawLatin[dataStart] === '\r' && rawLatin[dataStart + 1] === '\n') {
      dataStart += 2;
    } else if (rawLatin[dataStart] === '\n' || rawLatin[dataStart] === '\r') {
      dataStart += 1;
    }
    const endIdx = rawLatin.indexOf('endstream', dataStart);
    if (endIdx < 0) {
      break;
    }
    offset = endIdx + 9;
    const slice = head.subarray(dataStart, endIdx);
    if (slice.length > 4 && slice.length <= 65_536) {
      try {
        const inflated = inflateSync(slice);
        inflatedCount += 1;
        collectPdfStrings(inflated.toString('latin1'), chunks, maxChars);
      } catch {
        // 非 FlateDecode 流直接跳过
      }
    }
  }

  const joined = chunks.join(' ').replace(/\s+/g, ' ').trim();
  return joined.length >= 4 ? joined.slice(0, maxChars) : null;
}

function collectPdfStrings(source: string, out: string[], maxChars: number): void {
  const regex = /\(([^()\\]{2,180})\)\s*Tj/g;
  let match: RegExpExecArray | null = regex.exec(source);
  while (match !== null) {
    const candidate = match[1]?.trim() ?? '';
    const printable = candidate.replace(/[^\x20-\x7E\u4e00-\u9fff]/g, '').trim();
    if (printable.length >= 2) {
      out.push(printable);
      if (out.join(' ').length >= maxChars) {
        return;
      }
    }
    match = regex.exec(source);
  }
}

async function readHead(filePath: string, limit: number): Promise<Buffer> {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(limit);
    const result = await handle.read(buffer, 0, limit, 0);
    return buffer.subarray(0, result.bytesRead);
  } finally {
    await handle.close();
  }
}

function zipNames(filePath: string): Promise<string[]> {
  return new Promise((resolve) => {
    yauzl.open(filePath, { lazyEntries: true, autoClose: true }, (error, zip) => {
      if (error || !zip) {
        resolve([]);
        return;
      }
      const names: string[] = [];
      zip.on('entry', (entry: yauzl.Entry) => {
        if (names.length < ENTRY_LIMIT && !entry.fileName.endsWith('/')) {
          names.push(entry.fileName);
        }
        zip.readEntry();
      });
      zip.on('end', () => resolve(names));
      zip.on('error', () => resolve(names));
      zip.readEntry();
    });
  });
}

function readZipEntryText(zip: yauzl.ZipFile, entry: yauzl.Entry, limitBytes: number): Promise<string> {
  return new Promise((resolve) => {
    zip.openReadStream(entry, (streamError, stream) => {
      if (streamError || !stream) {
        resolve('');
        return;
      }
      const chunks: Buffer[] = [];
      let total = 0;
      stream.on('data', (chunk: Buffer) => {
        if (total >= limitBytes) {
          return;
        }
        const piece = chunk.subarray(0, limitBytes - total);
        chunks.push(piece);
        total += piece.length;
      });
      stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      stream.on('error', () => resolve(''));
    });
  });
}

function isOfficeContentEntry(extension: string, name: string): boolean {
  if (extension === 'docx') {
    return name === 'word/document.xml';
  }
  if (extension === 'pptx') {
    return /^ppt\/slides\/slide[1-3]\.xml$/.test(name);
  }
  if (extension === 'xlsx') {
    return name === 'xl/sharedStrings.xml';
  }
  return false;
}

function probeOffice(
  filePath: string,
  extension: string,
  readContent: boolean,
  maxChars: number
): Promise<{ title: string | null; excerpt: string | null }> {
  return new Promise((resolve) => {
    yauzl.open(filePath, { lazyEntries: true, autoClose: true }, (error, zip) => {
      if (error || !zip) {
        resolve({ title: null, excerpt: null });
        return;
      }
      let title: string | null = null;
      const excerpts: string[] = [];
      let settled = false;
      const done = (): void => {
        if (settled) {
          return;
        }
        settled = true;
        const combined = excerpts.join(' ').replace(/\s+/g, ' ').trim();
        resolve({ title, excerpt: combined ? combined.slice(0, maxChars) : null });
      };
      zip.on('entry', (entry: yauzl.Entry) => {
        const wantCore = entry.fileName === 'docProps/core.xml';
        const wantBody = readContent && isOfficeContentEntry(extension, entry.fileName);
        if (!wantCore && !wantBody) {
          zip.readEntry();
          return;
        }
        void readZipEntryText(zip, entry, XML_BYTES).then((xml) => {
          if (wantCore) {
            title = coreTitle(xml);
          } else if (wantBody) {
            const snippet = stripXmlToText(xml, maxChars);
            if (snippet) {
              excerpts.push(snippet);
            }
          }
          zip.readEntry();
        });
      });
      zip.on('end', done);
      zip.on('error', done);
      zip.readEntry();
    });
  });
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

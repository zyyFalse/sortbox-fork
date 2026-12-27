import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { coreTitle, pdfTitle, probeFile, repairName, stripXmlToText } from '../../src/main/probe/natureProbe';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'sortbox-probe-'));
  tempDirs.push(dir);
  return dir;
}

/** 构造合法的最小无压缩 ZIP 缓冲，用于测试 yauzl 解析 ZIP 目录与 DOCX 正文/标题。 */
function buildStoredZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.content, 'utf8');
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length + dataBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc >>> 0, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    dataBuf.copy(local, 30 + nameBuf.length);
    localParts.push(local);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(crc >>> 0, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('local content probe', () => {
  it('extracts text excerpt from markdown/text files and respects privacy toggle', async () => {
    const dir = makeTempDir();
    const file = path.join(dir, 'notes.md');
    writeFileSync(file, '# 数据挖掘实验三\n本实验实现基于 Apriori 算法的频繁项集挖掘与关联规则分析。', 'utf8');

    const withContent = await probeFile(file, { readContent: true, maxExcerptChars: 200 });
    expect(withContent.excerpt).toContain('Apriori');

    const privateMode = await probeFile(file, { readContent: false });
    expect(privateMode.excerpt).toBeNull();
  });

  it('extracts PDF title and FlateDecode text stream snippet safely', async () => {
    const dir = makeTempDir();
    const pdfPath = path.join(dir, 'sample.pdf');
    const compressed = deflateSync(Buffer.from('BT (Data Mining Lecture Notes) Tj ET', 'latin1'));
    const pdfBuffer = Buffer.concat([
      Buffer.from('%PDF-1.4\n1 0 obj << /Title (FullStack Report) >> endobj\n2 0 obj << /Filter /FlateDecode >>\nstream\n', 'latin1'),
      compressed,
      Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1')
    ]);
    writeFileSync(pdfPath, pdfBuffer);

    expect(pdfTitle(pdfBuffer)).toBe('FullStack Report');
    const evidence = await probeFile(pdfPath, { readContent: true, maxExcerptChars: 300 });
    expect(evidence.title).toBe('FullStack Report');
    expect(evidence.excerpt).toContain('Data Mining Lecture Notes');
  });

  it('extracts DOCX core title + document body excerpt and ZIP entry listing', async () => {
    const dir = makeTempDir();
    const docxPath = path.join(dir, 'report.docx');
    writeFileSync(
      docxPath,
      buildStoredZip([
        { name: 'docProps/core.xml', content: '<cp:coreProperties><dc:title>全栈开发期末报告</dc:title></cp:coreProperties>' },
        { name: 'word/document.xml', content: '<w:document><w:body><w:p><w:t>本文设计了基于 MVVM 的分拣匣系统。</w:t></w:p></w:body></w:document>' }
      ])
    );

    const docxEv = await probeFile(docxPath, { readContent: true, maxExcerptChars: 300 });
    expect(docxEv.title).toBe('全栈开发期末报告');
    expect(docxEv.excerpt).toContain('MVVM');

    const zipPath = path.join(dir, 'pack.zip');
    writeFileSync(
      zipPath,
      buildStoredZip([
        { name: 'lecture1.pdf', content: 'pdf' },
        { name: 'dataset.csv', content: 'a,b' }
      ])
    );
    const zipEv = await probeFile(zipPath);
    expect(zipEv.archiveNames).toEqual(['lecture1.pdf', 'dataset.csv']);
  });

  it('parses Office XML helpers and degrades cleanly on corrupt files', async () => {
    expect(coreTitle('<cp:coreProperties><dc:title>软件工程期末设计</dc:title></cp:coreProperties>')).toBe('软件工程期末设计');
    expect(stripXmlToText('<w:p><w:t>第一章 需求分析 &amp; 系统架构</w:t></w:p>', 100)).toBe('第一章 需求分析 & 系统架构');
    expect(repairName('normal.pdf')).toBe('normal.pdf');

    const dir = makeTempDir();
    const brokenZip = path.join(dir, 'broken.zip');
    writeFileSync(brokenZip, 'not a valid zip binary');
    const evidence = await probeFile(brokenZip);
    expect(evidence.archiveNames).toEqual([]);
  });
});

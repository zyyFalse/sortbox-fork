import { describe, expect, it } from 'vitest';
import {
  builtinCategory,
  decideFiling,
  extractLabels,
  looksMeaninglessName,
  sanitizeFolderLabel,
  sanitizeSuggestedFileName
} from '@shared/filing/decide';

describe('domain filing helpers', () => {
  it('maps known extensions including code files to builtin categories', () => {
    expect(builtinCategory('pdf')).toBe('文档');
    expect(builtinCategory('zip')).toBe('压缩包');
    expect(builtinCategory('py')).toBe('代码与脚本');
    expect(builtinCategory('unknown_ext')).toBeNull();
  });

  it('sanitizes Windows illegal folder names and blocks traversal', () => {
    expect(sanitizeFolderLabel('数据挖掘:课件/第1章')).toBe('数据挖掘 课件 第1章');
    expect(sanitizeFolderLabel('..')).toBeNull();
    expect(sanitizeFolderLabel('CON')).toBeNull();
    expect(sanitizeFolderLabel('正常目录.')).toBe('正常目录');
  });

  it('preserves original extension when sanitizing suggested rename', () => {
    expect(sanitizeSuggestedFileName('数据挖掘_实验三报告', '1.pdf')).toBe('数据挖掘_实验三报告.pdf');
    expect(sanitizeSuggestedFileName('数据挖掘_实验三报告.pdf', '1.pdf')).toBe('数据挖掘_实验三报告.pdf');
    expect(sanitizeSuggestedFileName('1.pdf', '1.pdf')).toBeNull();
    expect(sanitizeSuggestedFileName('bad:name?.docx', 'a.pdf')).toBe('bad name .pdf'.replace(/\s+\./, '.'));
  });

  it('detects meaningless filenames suitable for smart rename suggestions', () => {
    expect(looksMeaninglessName('123456.pdf')).toBe(true);
    expect(looksMeaninglessName('微信图片_20261215142301.jpg')).toBe(true);
    expect(looksMeaninglessName('新建文本文档 (2).txt')).toBe(true);
    expect(looksMeaninglessName('IMG_20260312.png')).toBe(true);
    expect(looksMeaninglessName('数据挖掘_第三章决策树.pptx')).toBe(false);
  });

  it('runs deterministic fallback classification cleanly', () => {
    const labels = extractLabels('数据挖掘_期末复习.pdf', '数据挖掘导论');
    expect(labels).toContain('数据挖掘');
    const created = decideFiling({
      evidence: { fileName: 'report.pdf', extension: 'pdf', repairedName: 'report.pdf', title: null, archiveNames: [] },
      folders: [],
      priorCounts: {}
    });
    expect(created).toEqual({ action: 'create', label: '文档', kind: 'builtin' });
    const hit = decideFiling({
      evidence: { fileName: '数据挖掘作业.pdf', extension: 'pdf', repairedName: '数据挖掘作业.pdf', title: null, archiveNames: [] },
      folders: [{ id: 2, label: '数据挖掘', kind: 'specific', createdAt: 1 }],
      priorCounts: {}
    });
    expect(hit).toEqual({ action: 'hit', folderId: 2, label: '数据挖掘' });
  });
});

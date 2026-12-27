/**
 * 架构边界扫描：守护 MVVM 分层、IO 副作用服务化与安全移动闸门。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const violations = [];

function walk(directory) {
  const files = [];
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walk(full));
    } else if (entry.endsWith('.ts') || entry.endsWith('.tsx')) {
      files.push(full);
    }
  }
  return files;
}

function relative(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function findLine(lines, pattern) {
  const hits = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (pattern.test(lines[index])) {
      hits.push(index + 1);
    }
  }
  return hits;
}

function report(file, line, message) {
  violations.push(`${relative(file)}:${line} → ${message}`);
}

function check(file) {
  const rel = relative(file);
  const text = readFileSync(file, 'utf8');
  const lines = text.split('\n');
  if (lines.length > 360) {
    report(file, 361, `单文件超过 360 行（当前 ${lines.length} 行）`);
  }
  if (rel.startsWith('src/shared/')) {
    for (const line of findLine(lines, /from\s+['"]react['"]|from\s+['"]electron['"]|from\s+['"]node:/)) {
      report(file, line, '共享 Library 层禁止依赖 react、electron 或 node:*');
    }
  }
  if (rel.startsWith('src/renderer/views/') || rel.startsWith('src/renderer/components/')) {
    for (const line of findLine(lines, /from\s+['"]node:fs['"]|ipcRenderer/)) {
      report(file, line, 'View 层禁止直接访问文件系统或 ipcRenderer');
    }
  }
  if (rel !== 'src/main/agent/move.ts' && !rel.startsWith('tests/')) {
    for (const line of findLine(lines, /\bunlink\b|copyFile|rmdir/)) {
      report(file, line, '文件移动与删除操作只允许出现在 src/main/agent/move.ts');
    }
  }
  if (rel !== 'src/main/probe/natureProbe.ts' && !rel.startsWith('tests/')) {
    for (const line of findLine(lines, /yauzl|iconv-lite/)) {
      report(file, line, '本地文件内容解析库只能出现在探针模块中');
    }
  }
  if (rel !== 'src/main/agent/watcher.ts' && !rel.startsWith('tests/')) {
    for (const line of findLine(lines, /chokidar/)) {
      report(file, line, 'chokidar 只能出现在 watcher.ts');
    }
  }
  if (rel === 'src/renderer/views/Shell.tsx') {
    if (!text.includes('.resolve(')) {
      report(file, 1, 'Shell 必须通过 ViewLocator.resolve 动态渲染视图');
    }
  }
}

for (const file of walk(path.join(ROOT, 'src')).concat(walk(path.join(ROOT, 'tests')))) {
  check(file);
}

if (violations.length > 0) {
  for (const violation of violations) {
    console.error(violation);
  }
  process.exit(1);
}

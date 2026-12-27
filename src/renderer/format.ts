/** 人类可读的大小、时间与路径格式化。 */

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[idx]}`;
}

export function formatTime(value: number): string {
  if (!value) {
    return '—';
  }
  const d = new Date(value);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function truncatePath(fullPath: string, maxLen = 54): string {
  if (!fullPath || fullPath.length <= maxLen) {
    return fullPath;
  }
  const head = fullPath.slice(0, Math.floor(maxLen * 0.42));
  const tail = fullPath.slice(-Math.floor(maxLen * 0.5));
  return `${head}…${tail}`;
}

import type { LibraryQuery, MaterialDetail, MaterialRow, WorkspaceProfile } from '@shared/types/api';
import type { SqlDatabase } from './sql';

export interface MaterialRecord {
  id: number;
  fileName: string;
  originPath: string;
  currentPath: string;
  extension: string;
  status: 'pending' | 'filed';
  stayReason: string | null;
  folderLabel: string | null;
  sizeBytes: number;
  aiSummary: string | null;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}

interface MaterialRowDb {
  id: number;
  file_name: string;
  origin_path: string;
  current_path: string;
  extension: string;
  status: 'pending' | 'filed';
  stay_reason: string | null;
  folder_label: string | null;
  size_bytes: number;
  ai_summary: string | null;
  tags_json: string | null;
  created_at: number;
  updated_at: number;
}

interface WorkspaceDb {
  id: number;
  name: string;
  watch_dir: string;
  archive_root: string;
  last_used_at: number;
}

/** 偏好、工作区与本地内容资料库仓储。 */
export class FilingRepository {
  constructor(private readonly db: SqlDatabase) {}

  getPreference(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM preference WHERE key = ?').get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  setPreference(key: string, value: string): void {
    this.db
      .prepare('INSERT INTO preference (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, value);
  }

  listWorkspaces(activeId: number | null): WorkspaceProfile[] {
    const rows = this.db
      .prepare('SELECT id, name, watch_dir, archive_root, last_used_at FROM workspace ORDER BY last_used_at DESC, id DESC')
      .all() as WorkspaceDb[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      watchDir: row.watch_dir,
      archiveRoot: row.archive_root,
      active: row.id === activeId,
      lastUsedAt: row.last_used_at
    }));
  }

  saveWorkspace(name: string, watchDir: string, archiveRoot: string, now: number, id?: number): WorkspaceProfile {
    if (typeof id === 'number') {
      this.db
        .prepare('UPDATE workspace SET name = ?, watch_dir = ?, archive_root = ?, last_used_at = ? WHERE id = ?')
        .run(name, watchDir, archiveRoot, now, id);
      return { id, name, watchDir, archiveRoot, active: true, lastUsedAt: now };
    }
    const res = this.db
      .prepare('INSERT INTO workspace (name, watch_dir, archive_root, last_used_at) VALUES (?, ?, ?, ?)')
      .run(name, watchDir, archiveRoot, now);
    return { id: Number(res.lastInsertRowid), name, watchDir, archiveRoot, active: true, lastUsedAt: now };
  }

  touchWorkspace(id: number, now: number): void {
    this.db.prepare('UPDATE workspace SET last_used_at = ? WHERE id = ?').run(now, id);
  }

  deleteWorkspace(id: number): void {
    this.db.prepare('DELETE FROM workspace WHERE id = ?').run(id);
  }

  upsertMaterial(input: {
    fileName: string;
    originPath: string;
    currentPath: string;
    pathKey: string;
    extension: string;
    sizeBytes: number;
    status: 'pending' | 'filed';
    folderLabel: string | null;
    stayReason: string | null;
    aiSummary: string | null;
    tags: string[];
    now: number;
  }): MaterialRecord {
    const existing = this.db.prepare('SELECT * FROM material WHERE path_key = ?').get(input.pathKey) as MaterialRowDb | undefined;
    const tagsJson = JSON.stringify(input.tags);
    if (existing) {
      this.db
        .prepare(
          `UPDATE material
           SET file_name = ?, current_path = ?, extension = ?, size_bytes = ?, status = ?,
               folder_label = ?, stay_reason = ?, ai_summary = COALESCE(?, ai_summary),
               tags_json = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          input.fileName,
          input.currentPath,
          input.extension,
          input.sizeBytes,
          input.status,
          input.folderLabel,
          input.stayReason,
          input.aiSummary,
          tagsJson,
          input.now,
          existing.id
        );
      return this.getMaterial(existing.id)!;
    }
    const res = this.db
      .prepare(
        `INSERT INTO material
         (file_name, origin_path, current_path, path_key, extension, size_bytes, folder_label, status, stay_reason, ai_summary, tags_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.fileName,
        input.originPath,
        input.currentPath,
        input.pathKey,
        input.extension,
        input.sizeBytes,
        input.folderLabel,
        input.status,
        input.stayReason,
        input.aiSummary,
        tagsJson,
        input.now,
        input.now
      );
    return this.getMaterial(Number(res.lastInsertRowid))!;
  }

  getMaterial(id: number): MaterialRecord | null {
    const row = this.db.prepare('SELECT * FROM material WHERE id = ?').get(id) as MaterialRowDb | undefined;
    return row ? toMaterial(row) : null;
  }

  findMaterialAt(filePath: string): MaterialDetail | null {
    const row = this.db
      .prepare('SELECT * FROM material WHERE current_path = ? OR origin_path = ? ORDER BY updated_at DESC, id DESC LIMIT 1')
      .get(filePath, filePath) as MaterialRowDb | undefined;
    return row ? toMaterial(row) : null;
  }

  queryMaterials(query: LibraryQuery): MaterialRow[] {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (query.status !== 'all') {
      clauses.push('status = ?');
      params.push(query.status);
    }
    if (query.folderLabel.trim()) {
      clauses.push('folder_label = ?');
      params.push(query.folderLabel.trim());
    }
    if (query.keyword.trim()) {
      const like = `%${query.keyword.trim()}%`;
      clauses.push('(file_name LIKE ? OR COALESCE(ai_summary, \'\') LIKE ? OR COALESCE(tags_json, \'\') LIKE ? OR COALESCE(folder_label, \'\') LIKE ?)');
      params.push(like, like, like, like);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM material ${where} ORDER BY updated_at DESC, id DESC LIMIT 300`)
      .all(...params) as MaterialRowDb[];
    return rows.map(toMaterial);
  }

  countMaterials(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM material').get() as { n: number };
    return Number(row.n);
  }

  markMaterialUndone(materialId: number, restoredPath: string, restoredName: string, now: number): void {
    this.db
      .prepare(
        `UPDATE material
         SET file_name = ?, current_path = ?, status = 'pending', folder_label = NULL, stay_reason = '已撤销回原位', updated_at = ?
         WHERE id = ?`
      )
      .run(restoredName, restoredPath, now, materialId);
  }
}

function parseTags(raw: string | null): string[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function toMaterial(row: MaterialRowDb): MaterialRecord {
  return {
    id: row.id,
    fileName: row.file_name,
    originPath: row.origin_path,
    currentPath: row.current_path,
    extension: row.extension,
    status: row.status,
    stayReason: row.stay_reason,
    folderLabel: row.folder_label,
    sizeBytes: Number(row.size_bytes),
    aiSummary: row.ai_summary,
    tags: parseTags(row.tags_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

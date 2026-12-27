import type { WorkspaceProfile } from '@shared/types/api';
import type { FilingRepository } from '../storage/sqlite/FilingRepository';

/** 工作区选择、持久化与旧版双目录偏好迁移。 */
export class WorkspaceManager {
  constructor(private readonly repo: FilingRepository) {
    this.migrateLegacyIfNeeded();
  }

  activeId(): number | null {
    const raw = Number(this.repo.getPreference('active_workspace_id') ?? '');
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  }

  activeDirs(): { watchDir: string; archiveRoot: string } {
    return {
      watchDir: this.repo.getPreference('watch_dir') ?? '',
      archiveRoot: this.repo.getPreference('archive_root') ?? ''
    };
  }

  list(): WorkspaceProfile[] {
    return this.repo.listWorkspaces(this.activeId());
  }

  save(name: string, watchDir: string, archiveRoot: string, id?: number): WorkspaceProfile {
    const saved = this.repo.saveWorkspace(name.trim() || '默认工作区', watchDir.trim(), archiveRoot.trim(), Date.now(), id);
    this.activate(saved);
    return saved;
  }

  select(id: number): WorkspaceProfile {
    const found = this.repo.listWorkspaces(null).find((item) => item.id === id);
    if (!found) {
      throw new Error('工作区不存在');
    }
    this.repo.touchWorkspace(id, Date.now());
    this.activate(found);
    return found;
  }

  remove(id: number): string {
    this.repo.deleteWorkspace(id);
    if (this.activeId() === id) {
      const remaining = this.repo.listWorkspaces(null);
      if (remaining[0]) {
        this.activate(remaining[0]);
        return remaining[0].watchDir;
      }
      this.repo.setPreference('active_workspace_id', '');
      this.repo.setPreference('watch_dir', '');
      this.repo.setPreference('archive_root', '');
    }
    return this.activeDirs().watchDir;
  }

  private activate(ws: WorkspaceProfile): void {
    this.repo.setPreference('active_workspace_id', String(ws.id));
    this.repo.setPreference('watch_dir', ws.watchDir);
    this.repo.setPreference('archive_root', ws.archiveRoot);
  }

  private migrateLegacyIfNeeded(): void {
    const existing = this.repo.listWorkspaces(null);
    const { watchDir, archiveRoot } = this.activeDirs();
    if (existing.length === 0 && watchDir && archiveRoot) {
      const name = watchDir.split(/[\\/]/).filter(Boolean).pop() || '默认工作区';
      const created = this.repo.saveWorkspace(name, watchDir, archiveRoot, Date.now());
      this.repo.setPreference('active_workspace_id', String(created.id));
    }
  }
}

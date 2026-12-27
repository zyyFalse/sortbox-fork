import type { RoundMoveRow, RoundPreviewRow, RoundRow } from '@shared/types/api';
import type { SqlDatabase } from './sql';

interface RoundDb {
  id: number;
  plan_id: number | null;
  started_at: number;
  finished_at: number;
  scanned: number;
  filed: number;
  stayed: number;
  failed: number;
  dry_run: number;
  undone: number;
  instruction: string | null;
}

/** 轮次、逐文件明细与磁盘移动审计仓储。 */
export class RoundRepository {
  constructor(private readonly db: SqlDatabase) {}

  nextRoundId(now: number): number {
    const row = this.db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM agent_round').get() as { id: number };
    return Math.max(now, Number(row.id) + 1);
  }

  insertRound(round: {
    id: number;
    workspaceId: number | null;
    planId: number | null;
    startedAt: number;
    finishedAt: number;
    scanned: number;
    filed: number;
    stayed: number;
    failed: number;
    dryRun: boolean;
    instruction: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO agent_round (id, workspace_id, plan_id, started_at, finished_at, scanned, filed, stayed, failed, dry_run, undone, instruction)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(
        round.id,
        round.workspaceId,
        round.planId,
        round.startedAt,
        round.finishedAt,
        round.scanned,
        round.filed,
        round.stayed,
        round.failed,
        round.dryRun ? 1 : 0,
        round.instruction
      );
  }

  markRoundUndone(roundId: number): void {
    this.db.prepare('UPDATE agent_round SET undone = 1 WHERE id = ?').run(roundId);
  }

  listRounds(limit = 50): RoundRow[] {
    const rows = this.db
      .prepare('SELECT * FROM agent_round ORDER BY id DESC LIMIT ?')
      .all(limit) as RoundDb[];
    return rows.map(toRound);
  }

  getRound(id: number): RoundRow | null {
    const row = this.db.prepare('SELECT * FROM agent_round WHERE id = ?').get(id) as RoundDb | undefined;
    return row ? toRound(row) : null;
  }

  insertPreview(input: {
    roundId: number;
    fileName: string;
    action: string;
    folderLabel: string;
    suggestedName: string | null;
    reason: string;
    createdAt: number;
  }): void {
    this.db
      .prepare(
        `INSERT INTO round_preview (round_id, file_name, action, folder_label, suggested_name, reason, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(input.roundId, input.fileName, input.action, input.folderLabel, input.suggestedName, input.reason, input.createdAt);
  }

  listRoundPreviews(roundId: number): RoundPreviewRow[] {
    const rows = this.db
      .prepare('SELECT id, file_name, action, folder_label, suggested_name, reason FROM round_preview WHERE round_id = ? ORDER BY id')
      .all(roundId) as Array<{
      id: number;
      file_name: string;
      action: string;
      folder_label: string;
      suggested_name: string | null;
      reason: string;
    }>;
    return rows.map((row) => ({
      id: row.id,
      fileName: row.file_name,
      action: row.action,
      folderLabel: row.folder_label,
      suggestedName: row.suggested_name,
      reason: row.reason
    }));
  }

  insertMove(input: {
    roundId: number;
    materialId: number;
    folderLabel: string;
    outcome: 'hit' | 'created';
    fromPath: string;
    toPath: string;
    renamedFrom: string | null;
    renamedTo: string | null;
    createdFolder: string | null;
    createdAt: number;
  }): void {
    this.db
      .prepare(
        `INSERT INTO agent_log (round_id, material_id, folder_label, outcome, from_path, to_path, renamed_from, renamed_to, created_folder, undone, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(
        input.roundId,
        input.materialId,
        input.folderLabel,
        input.outcome,
        input.fromPath,
        input.toPath,
        input.renamedFrom,
        input.renamedTo,
        input.createdFolder,
        input.createdAt
      );
  }

  listRoundMovesFull(roundId: number): Array<RoundMoveRow & { materialId: number | null; createdFolder: string | null }> {
    const rows = this.db
      .prepare(
        `SELECT l.id, l.material_id, COALESCE(m.file_name, '') AS file_name, l.folder_label, l.outcome,
                l.from_path, l.to_path, l.renamed_from, l.renamed_to, l.created_folder, l.undone
         FROM agent_log l LEFT JOIN material m ON m.id = l.material_id
         WHERE l.round_id = ? ORDER BY l.id`
      )
      .all(roundId) as Array<{
      id: number;
      material_id: number | null;
      file_name: string;
      folder_label: string;
      outcome: 'hit' | 'created';
      from_path: string;
      to_path: string;
      renamed_from: string | null;
      renamed_to: string | null;
      created_folder: string | null;
      undone: number;
    }>;
    return rows.map((row) => ({
      id: row.id,
      materialId: row.material_id,
      fileName: row.renamed_from ?? (row.file_name || row.from_path.split(/[\\/]/).pop() || ''),
      folderLabel: row.folder_label,
      outcome: row.outcome,
      fromPath: row.from_path,
      toPath: row.to_path,
      renamedFrom: row.renamed_from,
      renamedTo: row.renamed_to,
      createdFolder: row.created_folder,
      undone: Number(row.undone) === 1
    }));
  }

  markMoveUndone(logId: number): void {
    this.db.prepare('UPDATE agent_log SET undone = 1 WHERE id = ?').run(logId);
  }
}

function toRound(row: RoundDb): RoundRow {
  return {
    id: row.id,
    planId: row.plan_id,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    scanned: row.scanned,
    filed: row.filed,
    stayed: row.stayed,
    failed: row.failed,
    dryRun: Number(row.dry_run) === 1,
    undone: Number(row.undone) === 1,
    instruction: row.instruction ?? ''
  };
}

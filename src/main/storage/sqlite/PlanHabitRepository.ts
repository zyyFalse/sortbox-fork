import type {
  HabitInput,
  HabitSource,
  PlanItem,
  PlanItemPatch,
  PlanSummary,
  UserHabit
} from '@shared/types/api';
import type { SqlDatabase } from './sql';

interface PlanDb {
  id: number;
  workspace_id: number | null;
  instruction: string;
  status: 'draft' | 'executed' | 'cancelled';
  created_at: number;
  executed_round_id: number | null;
}

interface PlanItemDb {
  id: number;
  plan_id: number;
  file_path: string;
  file_name: string;
  extension: string;
  size_bytes: number;
  modified_at: number;
  ai_summary: string;
  tags_json: string;
  action: 'move' | 'stay';
  target_folder: string;
  original_target_folder: string;
  is_new_folder: number;
  suggested_name: string | null;
  apply_rename: number;
  reason: string;
  confidence: number;
  checked: number;
  user_edited: number;
}

interface HabitDb {
  id: number;
  title: string;
  rule_text: string;
  source: HabitSource;
  enabled: number;
  confidence: number;
  applied_count: number;
  created_at: number;
  updated_at: number;
}

export interface NewPlanItemInput {
  filePath: string;
  fileName: string;
  extension: string;
  sizeBytes: number;
  modifiedAt: number;
  aiSummary: string;
  tags: string[];
  action: 'move' | 'stay';
  targetFolder: string;
  isNewFolder: boolean;
  suggestedName: string | null;
  applyRename: boolean;
  reason: string;
  confidence: number;
}

export class PlanHabitRepository {
  constructor(private readonly db: SqlDatabase) {}

  createPlan(workspaceId: number | null, instruction: string, items: NewPlanItemInput[], now: number): number {
    this.db.prepare("UPDATE plan SET status = 'cancelled' WHERE status = 'draft'").run();
    const res = this.db
      .prepare("INSERT INTO plan (workspace_id, instruction, status, created_at) VALUES (?, ?, 'draft', ?)")
      .run(workspaceId, instruction, now);
    const planId = Number(res.lastInsertRowid);
    const stmt = this.db.prepare(
      `INSERT INTO plan_item
       (plan_id, file_path, file_name, extension, size_bytes, modified_at, ai_summary, tags_json, action, target_folder, original_target_folder, is_new_folder, suggested_name, apply_rename, reason, confidence, checked, user_edited)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    );
    for (const item of items) {
      stmt.run(
        planId,
        item.filePath,
        item.fileName,
        item.extension,
        item.sizeBytes,
        item.modifiedAt,
        item.aiSummary,
        JSON.stringify(item.tags),
        item.action,
        item.targetFolder,
        item.targetFolder,
        item.isNewFolder ? 1 : 0,
        item.suggestedName,
        item.applyRename ? 1 : 0,
        item.reason,
        item.confidence,
        item.action === 'move' ? 1 : 0
      );
    }
    return planId;
  }

  getActiveDraftPlanId(): number | null {
    const row = this.db
      .prepare("SELECT id FROM plan WHERE status = 'draft' ORDER BY id DESC LIMIT 1")
      .get() as { id: number } | undefined;
    return row ? row.id : null;
  }

  getPlanSummary(planId: number): PlanSummary | null {
    const row = this.db.prepare('SELECT * FROM plan WHERE id = ?').get(planId) as PlanDb | undefined;
    if (!row) {
      return null;
    }
    const items = this.listPlanItems(planId);
    return summarizePlan(row, items);
  }

  listPlanSummaries(limit = 20): PlanSummary[] {
    const rows = this.db.prepare('SELECT * FROM plan ORDER BY id DESC LIMIT ?').all(limit) as PlanDb[];
    return rows.map((row) => summarizePlan(row, this.listPlanItems(row.id)));
  }

  listPlanItems(planId: number): PlanItem[] {
    const rows = this.db
      .prepare('SELECT * FROM plan_item WHERE plan_id = ? ORDER BY id')
      .all(planId) as PlanItemDb[];
    return rows.map(toPlanItem);
  }

  updatePlanItem(planId: number, itemId: number, patch: PlanItemPatch, existingFolders: Set<string>): void {
    const current = this.db
      .prepare('SELECT * FROM plan_item WHERE id = ? AND plan_id = ?')
      .get(itemId, planId) as PlanItemDb | undefined;
    if (!current) {
      return;
    }
    const action = patch.action ?? current.action;
    const targetFolder = patch.targetFolder !== undefined ? patch.targetFolder : current.target_folder;
    const isNewFolder = action === 'move' && targetFolder.trim() !== '' && !existingFolders.has(targetFolder.trim());
    const suggestedName = patch.suggestedName !== undefined ? patch.suggestedName : current.suggested_name;
    const applyRename =
      patch.applyRename !== undefined ? (patch.applyRename && Boolean(suggestedName) ? 1 : 0) : current.apply_rename;
    const checked =
      patch.checked !== undefined
        ? patch.checked
          ? 1
          : 0
        : patch.action === 'stay'
          ? 0
          : patch.action === 'move'
            ? 1
            : current.checked;
    const edited =
      current.user_edited === 1 ||
      patch.action !== undefined ||
      patch.targetFolder !== undefined ||
      patch.suggestedName !== undefined
        ? 1
        : 0;
    this.db
      .prepare(
        `UPDATE plan_item
         SET action = ?, target_folder = ?, is_new_folder = ?, suggested_name = ?, apply_rename = ?, checked = ?, user_edited = ?
         WHERE id = ? AND plan_id = ?`
      )
      .run(action, targetFolder, isNewFolder ? 1 : 0, suggestedName, applyRename, checked, edited, itemId, planId);
  }

  mergeNewFolder(planId: number, fromLabel: string, toLabel: string, isNewFolder: boolean): void {
    this.db
      .prepare(
        `UPDATE plan_item
         SET target_folder = ?, is_new_folder = ?, user_edited = 1
         WHERE plan_id = ? AND target_folder = ? AND action = 'move'`
      )
      .run(toLabel, isNewFolder ? 1 : 0, planId, fromLabel);
  }

  setAllChecked(planId: number, checked: boolean): void {
    this.db
      .prepare("UPDATE plan_item SET checked = ? WHERE plan_id = ? AND action = 'move'")
      .run(checked ? 1 : 0, planId);
  }

  setAllRename(planId: number, applyRename: boolean): void {
    this.db
      .prepare('UPDATE plan_item SET apply_rename = ? WHERE plan_id = ? AND suggested_name IS NOT NULL')
      .run(applyRename ? 1 : 0, planId);
  }

  markPlanExecuted(planId: number, roundId: number): void {
    this.db
      .prepare("UPDATE plan SET status = 'executed', executed_round_id = ? WHERE id = ?")
      .run(roundId, planId);
  }

  listHabits(): UserHabit[] {
    const rows = this.db
      .prepare('SELECT * FROM user_habit ORDER BY enabled DESC, applied_count DESC, updated_at DESC, id DESC')
      .all() as HabitDb[];
    return rows.map(toHabit);
  }

  listEnabledHabits(): UserHabit[] {
    const rows = this.db
      .prepare('SELECT * FROM user_habit WHERE enabled = 1 ORDER BY applied_count DESC, id DESC')
      .all() as HabitDb[];
    return rows.map(toHabit);
  }

  createHabit(input: HabitInput, source: HabitSource, confidence: number, now: number): UserHabit {
    const res = this.db
      .prepare(
        `INSERT INTO user_habit (title, rule_text, source, enabled, confidence, applied_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(input.title, input.ruleText, source, input.enabled === false ? 0 : 1, confidence, now, now);
    return this.getHabit(Number(res.lastInsertRowid))!;
  }

  getHabit(id: number): UserHabit | null {
    const row = this.db.prepare('SELECT * FROM user_habit WHERE id = ?').get(id) as HabitDb | undefined;
    return row ? toHabit(row) : null;
  }

  updateHabit(id: number, input: Partial<HabitInput>, now: number): UserHabit | null {
    const existing = this.getHabit(id);
    if (!existing) {
      return null;
    }
    this.db
      .prepare('UPDATE user_habit SET title = ?, rule_text = ?, enabled = ?, updated_at = ? WHERE id = ?')
      .run(
        input.title ?? existing.title,
        input.ruleText ?? existing.ruleText,
        input.enabled === undefined ? (existing.enabled ? 1 : 0) : input.enabled ? 1 : 0,
        now,
        id
      );
    return this.getHabit(id);
  }

  upsertLearnedHabit(title: string, ruleText: string, source: HabitSource, confidence: number, now: number): 'added' | 'updated' {
    const existing = this.db
      .prepare('SELECT id FROM user_habit WHERE title = ? LIMIT 1')
      .get(title) as { id: number } | undefined;
    if (existing) {
      this.db
        .prepare('UPDATE user_habit SET rule_text = ?, confidence = ?, applied_count = applied_count + 1, updated_at = ? WHERE id = ?')
        .run(ruleText, confidence, now, existing.id);
      return 'updated';
    }
    this.createHabit({ title, ruleText, enabled: true }, source, confidence, now);
    return 'added';
  }

  incrementEnabledHabitUsage(): void {
    this.db.prepare('UPDATE user_habit SET applied_count = applied_count + 1 WHERE enabled = 1').run();
  }

  deleteHabit(id: number): void {
    this.db.prepare('DELETE FROM user_habit WHERE id = ?').run(id);
  }
}

function summarizePlan(row: PlanDb, items: PlanItem[]): PlanSummary {
  const newFolderSet = new Set<string>();
  let moveCount = 0;
  let stayCount = 0;
  let renameCount = 0;
  for (const item of items) {
    if (item.action === 'move' && item.checked) {
      moveCount += 1;
      if (item.isNewFolder && item.targetFolder) {
        newFolderSet.add(item.targetFolder);
      }
      if (item.applyRename && item.suggestedName) {
        renameCount += 1;
      }
    } else {
      stayCount += 1;
    }
  }
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    instruction: row.instruction,
    status: row.status,
    createdAt: row.created_at,
    executedRoundId: row.executed_round_id,
    totalCount: items.length,
    moveCount,
    stayCount,
    newFolderCount: newFolderSet.size,
    renameCount
  };
}

function toPlanItem(row: PlanItemDb): PlanItem {
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(row.tags_json) as unknown;
    if (Array.isArray(parsed)) {
      tags = parsed.filter((t): t is string => typeof t === 'string');
    }
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    planId: row.plan_id,
    filePath: row.file_path,
    fileName: row.file_name,
    extension: row.extension,
    sizeBytes: Number(row.size_bytes),
    modifiedAt: row.modified_at,
    aiSummary: row.ai_summary,
    tags,
    action: row.action,
    targetFolder: row.target_folder,
    originalTargetFolder: row.original_target_folder,
    isNewFolder: Number(row.is_new_folder) === 1,
    suggestedName: row.suggested_name,
    applyRename: Number(row.apply_rename) === 1,
    reason: row.reason,
    confidence: Number(row.confidence),
    checked: Number(row.checked) === 1,
    userEdited: Number(row.user_edited) === 1
  };
}

function toHabit(row: HabitDb): UserHabit {
  return {
    id: row.id,
    title: row.title,
    ruleText: row.rule_text,
    source: row.source,
    enabled: Number(row.enabled) === 1,
    confidence: Number(row.confidence),
    appliedCount: Number(row.applied_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

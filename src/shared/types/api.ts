/**
 * 共享领域数据传输对象（POCO / DTO）。
 */

import type { ModelProviderId, WatchMode } from '@shared/filing/models';

export interface WorkspaceProfile {
  id: number;
  name: string;
  watchDir: string;
  archiveRoot: string;
  active: boolean;
  lastUsedAt: number;
}

export interface FilingProgress {
  phase: 'idle' | 'probing' | 'planning' | 'executing' | 'learning';
  running: boolean;
  done: number;
  total: number;
  fileName: string;
  message: string;
}

export const IDLE_PROGRESS: FilingProgress = {
  phase: 'idle',
  running: false,
  done: 0,
  total: 0,
  fileName: '',
  message: ''
};

export interface DiskFile {
  fileName: string;
  extension: string;
  sizeBytes: number;
  modifiedAt: number;
  path: string;
  originPath: string | null;
  folderLabel: string | null;
  stayReason: string | null;
  aiSummary: string | null;
  tags: string[];
}

export interface FolderRow {
  id: number;
  label: string;
  directory: string;
  createdAt: number;
  fileCount: number;
  sampleFiles: string[];
}

export interface PlanItem {
  id: number;
  planId: number;
  filePath: string;
  fileName: string;
  extension: string;
  sizeBytes: number;
  modifiedAt: number;
  aiSummary: string;
  tags: string[];
  action: 'move' | 'stay';
  targetFolder: string;
  originalTargetFolder: string;
  isNewFolder: boolean;
  suggestedName: string | null;
  applyRename: boolean;
  reason: string;
  confidence: number;
  checked: boolean;
  userEdited: boolean;
}

export interface PlanItemPatch {
  action?: 'move' | 'stay';
  targetFolder?: string;
  suggestedName?: string | null;
  applyRename?: boolean;
  checked?: boolean;
}

export interface PlanSummary {
  id: number;
  workspaceId: number | null;
  instruction: string;
  status: 'draft' | 'executed' | 'cancelled';
  createdAt: number;
  executedRoundId: number | null;
  totalCount: number;
  moveCount: number;
  stayCount: number;
  newFolderCount: number;
  renameCount: number;
}

export interface PlanDetail extends PlanSummary {
  items: PlanItem[];
  existingFolders: string[];
}

export interface RoundRow {
  id: number;
  planId: number | null;
  startedAt: number;
  finishedAt: number;
  scanned: number;
  filed: number;
  stayed: number;
  failed: number;
  dryRun: boolean;
  undone: boolean;
  instruction: string;
}

export interface RoundMoveRow {
  id: number;
  fileName: string;
  outcome: 'hit' | 'created';
  folderLabel: string;
  fromPath: string;
  toPath: string;
  renamedFrom: string | null;
  renamedTo: string | null;
  undone: boolean;
}

export interface RoundPreviewRow {
  id: number;
  fileName: string;
  action: string;
  folderLabel: string;
  suggestedName: string | null;
  reason: string;
}

export interface RoundDetail {
  round: RoundRow;
  items: RoundPreviewRow[];
  moves: RoundMoveRow[];
}

export interface UndoResult {
  roundId: number;
  restored: number;
  skipped: number;
  removedFolders: string[];
  message: string;
}

export interface MaterialRow {
  id: number;
  fileName: string;
  extension: string;
  currentPath: string;
  status: 'pending' | 'filed';
  stayReason: string | null;
  folderLabel: string | null;
  sizeBytes: number;
  aiSummary: string | null;
  tags: string[];
  updatedAt: number;
}

export interface MaterialDetail extends MaterialRow {
  originPath: string;
  createdAt: number;
}

export interface LibraryQuery {
  keyword: string;
  status: 'all' | 'filed' | 'pending';
  folderLabel: string;
}

export type HabitSource = 'learned' | 'archive' | 'manual';

export interface UserHabit {
  id: number;
  title: string;
  ruleText: string;
  source: HabitSource;
  enabled: boolean;
  confidence: number;
  appliedCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface HabitInput {
  title: string;
  ruleText: string;
  enabled?: boolean;
}

export interface LearnHabitsResult {
  added: number;
  updated: number;
  habits: UserHabit[];
  summary: string;
}

export interface WatchState {
  watching: boolean;
  mode: WatchMode;
  quietMinutes: number;
  nextCheckAt: number | null;
}

export interface DashboardState {
  ready: boolean;
  watchDir: string;
  archiveRoot: string;
  workspaces: WorkspaceProfile[];
  activeWorkspaceId: number | null;
  inboxFileCount: number;
  folderCount: number;
  habitCount: number;
  indexedCount: number;
  draftPlan: PlanSummary | null;
  modelReady: boolean;
  modelProvider: ModelProviderId;
  modelId: string;
  watch: WatchState;
  progress: FilingProgress;
  rounds: RoundRow[];
}

export type AlertLevel = 'info' | 'success' | 'warning' | 'error';

export interface AlertMessage {
  id: number;
  level: AlertLevel;
  title: string;
  detail?: string;
}

export type FileDetailParam =
  | { kind: 'material'; materialId: number }
  | { kind: 'disk'; file: DiskFile };

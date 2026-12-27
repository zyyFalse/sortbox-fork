import type { SqlDatabase } from './sql';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS preference (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workspace (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  watch_dir TEXT NOT NULL,
  archive_root TEXT NOT NULL,
  last_used_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS archive_folder (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('builtin', 'specific')),
  directory TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS label_observation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  material_id INTEGER NOT NULL,
  label TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (material_id, label)
);
CREATE TABLE IF NOT EXISTS material (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT NOT NULL,
  origin_path TEXT NOT NULL,
  current_path TEXT NOT NULL,
  path_key TEXT NOT NULL UNIQUE,
  extension TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  folder_id INTEGER REFERENCES archive_folder(id),
  folder_label TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'filed')),
  stay_reason TEXT,
  ai_summary TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS plan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id INTEGER,
  instruction TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('draft', 'executed', 'cancelled')),
  created_at INTEGER NOT NULL,
  executed_round_id INTEGER
);
CREATE TABLE IF NOT EXISTS plan_item (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id INTEGER NOT NULL REFERENCES plan(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  extension TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  modified_at INTEGER NOT NULL,
  ai_summary TEXT NOT NULL DEFAULT '',
  tags_json TEXT NOT NULL DEFAULT '[]',
  action TEXT NOT NULL CHECK (action IN ('move', 'stay')),
  target_folder TEXT NOT NULL DEFAULT '',
  original_target_folder TEXT NOT NULL DEFAULT '',
  is_new_folder INTEGER NOT NULL DEFAULT 0,
  suggested_name TEXT,
  apply_rename INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT '',
  confidence REAL NOT NULL DEFAULT 0.8,
  checked INTEGER NOT NULL DEFAULT 1,
  user_edited INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS agent_round (
  id INTEGER PRIMARY KEY,
  workspace_id INTEGER,
  plan_id INTEGER,
  started_at INTEGER NOT NULL,
  finished_at INTEGER NOT NULL,
  scanned INTEGER NOT NULL,
  filed INTEGER NOT NULL,
  stayed INTEGER NOT NULL,
  failed INTEGER NOT NULL,
  dry_run INTEGER NOT NULL DEFAULT 0,
  undone INTEGER NOT NULL DEFAULT 0,
  instruction TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS round_preview (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  round_id INTEGER NOT NULL,
  file_name TEXT NOT NULL,
  action TEXT NOT NULL,
  folder_label TEXT NOT NULL,
  suggested_name TEXT,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS agent_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  round_id INTEGER NOT NULL,
  material_id INTEGER,
  folder_id INTEGER,
  folder_label TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('hit', 'created')),
  from_path TEXT NOT NULL,
  to_path TEXT NOT NULL,
  renamed_from TEXT,
  renamed_to TEXT,
  created_folder TEXT,
  undone INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS user_habit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  rule_text TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('learned', 'archive', 'manual')),
  enabled INTEGER NOT NULL DEFAULT 1,
  confidence REAL NOT NULL DEFAULT 0.85,
  applied_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tool_trace (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  round_id INTEGER NOT NULL,
  material_id INTEGER,
  kind TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`;

const REQUIRED = [
  'meta',
  'preference',
  'workspace',
  'archive_folder',
  'label_observation',
  'material',
  'plan',
  'plan_item',
  'agent_round',
  'agent_log',
  'round_preview',
  'user_habit',
  'tool_trace'
];

function ensureColumn(db: SqlDatabase, table: string, column: string, definition: string): void {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function applyMigrations(db: SqlDatabase): void {
  db.exec(SCHEMA);
  ensureColumn(db, 'material', 'folder_label', 'TEXT');
  ensureColumn(db, 'material', 'ai_summary', 'TEXT');
  ensureColumn(db, 'material', 'tags_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'agent_round', 'workspace_id', 'INTEGER');
  ensureColumn(db, 'agent_round', 'plan_id', 'INTEGER');
  ensureColumn(db, 'agent_round', 'dry_run', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'agent_round', 'undone', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'agent_round', 'instruction', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'round_preview', 'suggested_name', 'TEXT');
  ensureColumn(db, 'agent_log', 'renamed_from', 'TEXT');
  ensureColumn(db, 'agent_log', 'renamed_to', 'TEXT');
  ensureColumn(db, 'agent_log', 'created_folder', 'TEXT');
  ensureColumn(db, 'agent_log', 'undone', 'INTEGER NOT NULL DEFAULT 0');
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    'version',
    '2'
  );
}

export function assertSchema(db: SqlDatabase): void {
  const rows = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>;
  const names = new Set(rows.map((row) => row.name));
  for (const name of REQUIRED) {
    if (!names.has(name)) {
      throw new Error(`数据库结构缺失表：${name}`);
    }
  }
}

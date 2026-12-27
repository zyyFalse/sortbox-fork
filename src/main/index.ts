import { readFileSync } from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, Menu } from 'electron';
import { SortboxBackend } from './app/SortboxBackend';
import { dataDirFromUserData, dbFileIn } from './core/paths';
import { registerIpc } from './ipc/register';
import { Database } from './storage/sqlite/Database';

const locked = app.requestSingleInstanceLock();
if (!locked) {
  app.quit();
}

app.setName('SortboxFork');

const dataOverride = process.env.SORTBOX_USER_DATA;
if (dataOverride) {
  app.setPath('userData', dataOverride);
}

if (locked) {
  let database: Database | null = null;
  let backend: SortboxBackend | null = null;

  void app.whenReady().then(() => {
    loadProjectEnv();
    Menu.setApplicationMenu(null);
    database = new Database(dbFileIn(dataDirFromUserData(app.getPath('userData'))));
    backend = new SortboxBackend(database);
    registerIpc(backend);

    const win = new BrowserWindow({
      width: 1240,
      height: 800,
      minWidth: 980,
      minHeight: 660,
      title: '分拣匣',
      backgroundColor: '#FAF9F6',
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    backend.setNotifiers(
      (notice) => {
        if (!win.isDestroyed()) {
          win.webContents.send('sortbox:notice', notice);
        }
      },
      (progress) => {
        if (!win.isDestroyed()) {
          win.webContents.send('sortbox:progress', progress);
        }
      }
    );

    const devUrl = process.env['ELECTRON_RENDERER_URL'];
    if (devUrl) {
      void win.loadURL(devUrl);
    } else {
      void win.loadFile(path.join(__dirname, '../renderer/index.html'));
    }
  });

  app.on('will-quit', () => {
    backend?.stopAll();
    database?.close();
  });
}

/** 启动时读取仓库根 .env，已存在的系统环境变量优先。 */
function loadProjectEnv(): void {
  let text = '';
  try {
    text = readFileSync(path.join(process.cwd(), '.env'), 'utf8');
  } catch {
    return;
  }
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const eq = trimmed.indexOf('=');
    if (eq <= 0) {
      continue;
    }
    const name = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[name] === undefined) {
      process.env[name] = value;
    }
  }
}

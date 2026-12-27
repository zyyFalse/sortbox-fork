/**
 * Electron 系统文件夹对话框与在系统文件资源管理器中定位文件。
 */
import { createRequire } from 'node:module';
import { stat } from 'node:fs/promises';

const nodeRequire = createRequire(import.meta.url);

interface OpenResult {
  canceled: boolean;
  filePaths: string[];
}

interface ElectronSystem {
  dialog: {
    showOpenDialog(
      window: unknown,
      options: { title: string; properties: string[] }
    ): Promise<OpenResult>;
  };
  BrowserWindow: {
    getFocusedWindow(): unknown;
    getAllWindows(): unknown[];
  };
  shell: {
    showItemInFolder(fullPath: string): void;
    openPath(fullPath: string): Promise<string>;
  };
}

function electron(): ElectronSystem {
  return nodeRequire('electron') as ElectronSystem;
}

/** 弹出系统文件夹选择框，用户取消时返回 null。 */
export async function pickDirectory(title: string): Promise<string | null> {
  const windows = electron().BrowserWindow;
  const host = windows.getFocusedWindow() ?? windows.getAllWindows()[0];
  const result = await electron().dialog.showOpenDialog(host, {
    title,
    properties: ['openDirectory']
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0] ?? null;
}

/** 在系统资源管理器中打开目录或高亮文件。 */
export async function revealInExplorer(targetPath: string): Promise<void> {
  if (!targetPath) {
    return;
  }
  const info = await stat(targetPath).catch(() => null);
  if (info?.isDirectory()) {
    await electron().shell.openPath(targetPath);
    return;
  }
  electron().shell.showItemInFolder(targetPath);
}

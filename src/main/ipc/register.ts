import { ipcMain } from 'electron';
import type { SaveModelConfigInput } from '@shared/filing/models';
import type { HabitInput, LibraryQuery, PlanItemPatch } from '@shared/types/api';
import type { SortboxBackend } from '../app/SortboxBackend';

type Handler = (args: unknown[]) => Promise<unknown>;

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function registerIpc(backend: SortboxBackend): void {
  const routes: Record<string, Handler> = {
    'workspace.getDashboard': () => backend.getDashboard(),
    'workspace.listWorkspaces': () => backend.listWorkspaces(),
    'workspace.saveWorkspace': (a) =>
      backend.saveWorkspace(str(a[0]), str(a[1]), str(a[2]), typeof a[3] === 'number' ? a[3] : undefined),
    'workspace.selectWorkspace': (a) => backend.selectWorkspace(Number(a[0])),
    'workspace.deleteWorkspace': (a) => backend.deleteWorkspace(Number(a[0])),
    'workspace.pickDirectory': (a) => backend.pickDirectory(str(a[0])),
    'workspace.listInboxFiles': () => backend.listInboxFiles(),
    'workspace.revealInExplorer': (a) => backend.revealInExplorer(str(a[0])),

    'plan.generatePlan': (a) => backend.generatePlan(str(a[0])),
    'plan.getActivePlan': () => backend.getActivePlan(),
    'plan.getPlan': (a) => backend.getPlan(Number(a[0])),
    'plan.listPlans': () => backend.listPlans(),
    'plan.updatePlanItem': (a) => backend.updatePlanItem(Number(a[0]), Number(a[1]), a[2] as PlanItemPatch),
    'plan.mergeNewFolder': (a) => backend.mergeNewFolder(Number(a[0]), str(a[1]), str(a[2])),
    'plan.setAllChecked': (a) => backend.setAllChecked(Number(a[0]), a[1] === true),
    'plan.setAllRename': (a) => backend.setAllRename(Number(a[0]), a[1] === true),
    'plan.executePlan': (a) => backend.executePlan(Number(a[0]), a[1] === true),
    'plan.cancelActiveTask': () => backend.cancelActiveTask(),

    'archive.listFolders': () => backend.listFolders(),
    'archive.listFolderFiles': (a) => backend.listFolderFiles(typeof a[0] === 'string' ? a[0] : ''),
    'archive.listRounds': () => backend.listRounds(),
    'archive.getRoundDetail': (a) => backend.getRoundDetail(Number(a[0])),
    'archive.undoRound': (a) => backend.undoRound(Number(a[0])),

    'library.queryMaterials': (a) => backend.queryMaterials(a[0] as LibraryQuery),
    'library.getMaterialDetail': (a) => backend.getMaterialDetail(Number(a[0])),
    'library.findMaterialByPath': (a) => backend.findMaterialByPath(typeof a[0] === 'string' ? a[0] : ''),

    'habit.listHabits': () => backend.listHabits(),
    'habit.createHabit': (a) => backend.createHabit(a[0] as HabitInput),
    'habit.updateHabit': (a) => backend.updateHabit(Number(a[0]), a[1] as Partial<HabitInput>),
    'habit.deleteHabit': (a) => backend.deleteHabit(Number(a[0])),
    'habit.learnFromPlan': (a) => backend.learnFromPlan(Number(a[0])),
    'habit.learnFromArchive': () => backend.learnFromArchive(),

    'model.getConfig': () => backend.getConfig(),
    'model.saveConfig': (a) => backend.saveConfig(a[0] as SaveModelConfigInput),
    'model.testConnection': (a) => backend.testConnection(a[0] as Partial<SaveModelConfigInput> | undefined),

    'watch.getStatus': () => backend.getStatus(),
    'watch.setWatching': (a) => backend.setWatching(a[0] === true)
  };

  ipcMain.removeHandler('sortbox:invoke');
  ipcMain.handle('sortbox:invoke', async (_event, payload: { channel: string; args: unknown[] }) => {
    const handler = routes[payload.channel];
    if (!handler) {
      throw new Error(`未知服务调用：${payload.channel}`);
    }
    return handler(Array.isArray(payload.args) ? payload.args : []);
  });
}

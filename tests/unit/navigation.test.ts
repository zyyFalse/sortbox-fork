import { describe, expect, it } from 'vitest';
import {
  ContentNavigationConstant,
  MenuNavigationConstant,
  PAGE_KEYS,
  RootNavigationConstant
} from '@shared/navigation/constants';
import { ServiceTokens } from '@shared/services/interfaces';
import type { FolderDetailViewModel } from '@shared/viewmodel/FolderDetailViewModel';
import type { FileDetailViewModel } from '@shared/viewmodel/FileDetailViewModel';
import { bootstrapApp, type ServiceBundle } from '../../src/renderer/AppBootstrap';

function stubBundle(): ServiceBundle {
  return {
    workspace: {
      getDashboard: () =>
        Promise.resolve({
          ready: true,
          watchDir: 'C:/dl',
          archiveRoot: 'D:/archive',
          workspaces: [],
          activeWorkspaceId: 1,
          inboxFileCount: 0,
          folderCount: 1,
          habitCount: 1,
          indexedCount: 1,
          draftPlan: null,
          modelReady: true,
          modelProvider: 'qwen',
          modelId: 'qwen-plus',
          watch: { watching: false, mode: 'plan', quietMinutes: 5, nextCheckAt: null },
          progress: { phase: 'idle', running: false, done: 0, total: 0, fileName: '', message: '' },
          rounds: []
        }),
      listWorkspaces: () => Promise.resolve([]),
      saveWorkspace: () => Promise.resolve({ id: 1, name: '默认', watchDir: 'C:/dl', archiveRoot: 'D:/archive', active: true, lastUsedAt: 1 }),
      selectWorkspace: () => Promise.resolve(),
      deleteWorkspace: () => Promise.resolve(),
      pickDirectory: () => Promise.resolve(null),
      listInboxFiles: () => Promise.resolve([]),
      revealInExplorer: () => Promise.resolve()
    },
    plan: {
      generatePlan: () => Promise.reject(new Error('stub')),
      getActivePlan: () => Promise.resolve(null),
      getPlan: () => Promise.resolve(null),
      listPlans: () => Promise.resolve([]),
      updatePlanItem: () => Promise.reject(new Error('stub')),
      mergeNewFolder: () => Promise.reject(new Error('stub')),
      setAllChecked: () => Promise.reject(new Error('stub')),
      setAllRename: () => Promise.reject(new Error('stub')),
      executePlan: () => Promise.reject(new Error('stub')),
      cancelActiveTask: () => Promise.resolve()
    },
    archive: {
      listFolders: () => Promise.resolve([{ id: 1, label: '数据挖掘', directory: 'D:/archive/数据挖掘', createdAt: 1, fileCount: 1, sampleFiles: ['a.pdf'] }]),
      listFolderFiles: () => Promise.resolve([]),
      listRounds: () => Promise.resolve([]),
      getRoundDetail: () => Promise.resolve(null),
      undoRound: () => Promise.resolve({ roundId: 1, restored: 0, skipped: 0, removedFolders: [], message: '' })
    },
    library: {
      queryMaterials: () => Promise.resolve([]),
      getMaterialDetail: () => Promise.resolve(null),
      findMaterialByPath: () => Promise.resolve(null)
    },
    habit: {
      listHabits: () => Promise.resolve([]),
      createHabit: () => Promise.reject(new Error('stub')),
      updateHabit: () => Promise.reject(new Error('stub')),
      deleteHabit: () => Promise.resolve(),
      learnFromPlan: () => Promise.resolve({ added: 0, updated: 0, habits: [], summary: '' }),
      learnFromArchive: () => Promise.resolve({ added: 0, updated: 0, habits: [], summary: '' })
    },
    modelConfig: {
      getConfig: () =>
        Promise.resolve({
          provider: 'qwen',
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          modelId: 'qwen-plus',
          hasKey: true,
          maskedKey: 'sk-1••••90',
          readContent: true,
          maxExcerptChars: 600,
          renameMode: 'meaningless_only',
          watchMode: 'plan',
          watchQuietMinutes: 5,
          filingHint: '',
          presets: []
        }),
      saveConfig: () => Promise.reject(new Error('stub')),
      testConnection: () => Promise.resolve({ ok: true, latencyMs: 10, message: 'OK' })
    },
    watch: {
      getStatus: () => Promise.resolve({ watching: false, mode: 'plan', quietMinutes: 5, nextCheckAt: null }),
      setWatching: () => Promise.resolve({ watching: true, mode: 'plan', quietMinutes: 5, nextCheckAt: null })
    }
  };
}

describe('MVVM ServiceLocator, ViewLocator, and 3-layer ContentStack navigation', () => {
  it('registers all 12 pages in ViewLocator and all 11 services in ServiceLocator', () => {
    const app = bootstrapApp(stubBundle());
    expect(PAGE_KEYS).toHaveLength(12);
    for (const key of PAGE_KEYS) {
      expect(typeof app.views.resolve(key)).toBe('function');
    }
    expect(app.locator.has(ServiceTokens.WorkspaceService)).toBe(true);
    expect(app.locator.has(ServiceTokens.PlanService)).toBe(true);
    expect(app.locator.has(ServiceTokens.ArchiveService)).toBe(true);
    expect(app.locator.has(ServiceTokens.LibraryService)).toBe(true);
    expect(app.locator.has(ServiceTokens.HabitService)).toBe(true);
    expect(app.locator.has(ServiceTokens.ModelConfigService)).toBe(true);
    expect(app.locator.has(ServiceTokens.WatchService)).toBe(true);
    expect(app.locator.has(ServiceTokens.AlertService)).toBe(true);
    expect(app.locator.has(ServiceTokens.RootNavigation)).toBe(true);
    expect(app.locator.has(ServiceTokens.MenuNavigation)).toBe(true);
    expect(app.locator.has(ServiceTokens.ContentNavigation)).toBe(true);
  });

  it('maintains a multi-level ContentStack and injects parameters via SetParameter', () => {
    const app = bootstrapApp(stubBundle());
    app.mainVm.navigateRoot(RootNavigationConstant.MAIN);
    app.mainVm.navigateMenu(MenuNavigationConstant.FOLDERS);
    expect(app.mainVm.activePageKey()).toBe(MenuNavigationConstant.FOLDERS);

    // 1层入栈：文件夹详情
    app.mainVm.pushContent(ContentNavigationConstant.FOLDER_DETAIL, 'D:/archive/数据挖掘');
    expect(app.mainVm.activePageKey()).toBe(ContentNavigationConstant.FOLDER_DETAIL);
    const folderDetailVm = app.locator.resolve<FolderDetailViewModel>('FolderDetailViewModel');
    expect(folderDetailVm.getState().directory).toBe('D:/archive/数据挖掘');

    // 2层入栈：文件详情
    app.mainVm.pushContent(ContentNavigationConstant.FILE_DETAIL, {
      kind: 'disk',
      file: {
        fileName: 'a.pdf',
        extension: 'pdf',
        sizeBytes: 100,
        modifiedAt: 1,
        path: 'D:/archive/数据挖掘/a.pdf',
        originPath: null,
        folderLabel: '数据挖掘',
        stayReason: null,
        aiSummary: null,
        tags: []
      }
    });
    expect(app.mainVm.activePageKey()).toBe(ContentNavigationConstant.FILE_DETAIL);
    const fileDetailVm = app.locator.resolve<FileDetailViewModel>('FileDetailViewModel');
    expect(fileDetailVm.getState().diskFile?.fileName).toBe('a.pdf');

    // 逐层返回：FileDetail -> FolderDetail -> Folders
    app.mainVm.goBack();
    expect(app.mainVm.activePageKey()).toBe(ContentNavigationConstant.FOLDER_DETAIL);
    app.mainVm.goBack();
    expect(app.mainVm.activePageKey()).toBe(MenuNavigationConstant.FOLDERS);
    expect(app.mainVm.canGoBack()).toBe(false);
  });
});

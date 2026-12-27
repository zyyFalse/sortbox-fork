import { createElement, type ReactElement } from 'react';
import {
  ContentNavigationConstant,
  MenuNavigationConstant,
  RootNavigationConstant
} from '@shared/navigation/constants';
import {
  ServiceTokens,
  type IAlertService,
  type IArchiveService,
  type IHabitService,
  type ILibraryService,
  type IModelConfigService,
  type IPlanService,
  type IWatchService,
  type IWorkspaceService
} from '@shared/services/interfaces';
import { AlertService } from '@shared/viewmodel/AlertService';
import { DashboardViewModel } from '@shared/viewmodel/DashboardViewModel';
import { FileDetailViewModel } from '@shared/viewmodel/FileDetailViewModel';
import { FolderDetailViewModel } from '@shared/viewmodel/FolderDetailViewModel';
import { FoldersViewModel } from '@shared/viewmodel/FoldersViewModel';
import { HabitsViewModel } from '@shared/viewmodel/HabitsViewModel';
import { HistoryViewModel } from '@shared/viewmodel/HistoryViewModel';
import { InboxViewModel } from '@shared/viewmodel/InboxViewModel';
import { InitializationViewModel } from '@shared/viewmodel/InitializationViewModel';
import { LibraryViewModel } from '@shared/viewmodel/LibraryViewModel';
import { MainViewModel } from '@shared/viewmodel/MainViewModel';
import { PlanReviewViewModel } from '@shared/viewmodel/PlanReviewViewModel';
import { RoundDetailViewModel } from '@shared/viewmodel/RoundDetailViewModel';
import { SettingsViewModel } from '@shared/viewmodel/SettingsViewModel';
import {
  IpcArchiveService,
  IpcHabitService,
  IpcLibraryService,
  IpcModelConfigService,
  IpcPlanService,
  IpcWatchService,
  IpcWorkspaceService,
  type InvokeBridge
} from './services/IpcServices';
import { ServiceLocator } from './services/ServiceLocator';
import { ViewLocator } from './services/ViewLocator';
import { DashboardView } from './views/DashboardView';
import { FileDetailView, FolderDetailView, RoundDetailView } from './views/DetailViews';
import { FoldersView } from './views/FoldersView';
import { HabitsView } from './views/HabitsView';
import { HistoryView } from './views/HistoryView';
import { InboxView } from './views/InboxView';
import { InitializationView } from './views/InitializationView';
import { LibraryView } from './views/LibraryView';
import { PlanReviewView } from './views/PlanReviewView';
import { SettingsView } from './views/SettingsView';
import { Shell } from './views/Shell';

export interface ServiceBundle {
  workspace: IWorkspaceService;
  plan: IPlanService;
  archive: IArchiveService;
  library: ILibraryService;
  habit: IHabitService;
  modelConfig: IModelConfigService;
  watch: IWatchService;
  alerts?: IAlertService;
}

export function createIpcBundle(bridge: InvokeBridge): ServiceBundle {
  return {
    workspace: new IpcWorkspaceService(bridge),
    plan: new IpcPlanService(bridge),
    archive: new IpcArchiveService(bridge),
    library: new IpcLibraryService(bridge),
    habit: new IpcHabitService(bridge),
    modelConfig: new IpcModelConfigService(bridge),
    watch: new IpcWatchService(bridge)
  };
}

/**
 * 组合根（Composition Root）：通过 ServiceLocator 与 ViewLocator 装配全部服务、视图模型与 12 个页面视图。
 */
export function bootstrapApp(services: ServiceBundle): {
  locator: ServiceLocator;
  views: ViewLocator;
  mainVm: MainViewModel;
  dashboardVm: DashboardViewModel;
  view: ReactElement;
} {
  const locator = new ServiceLocator();
  const alerts = services.alerts ?? new AlertService();

  locator.register<IWorkspaceService>(ServiceTokens.WorkspaceService, services.workspace);
  locator.register<IPlanService>(ServiceTokens.PlanService, services.plan);
  locator.register<IArchiveService>(ServiceTokens.ArchiveService, services.archive);
  locator.register<ILibraryService>(ServiceTokens.LibraryService, services.library);
  locator.register<IHabitService>(ServiceTokens.HabitService, services.habit);
  locator.register<IModelConfigService>(ServiceTokens.ModelConfigService, services.modelConfig);
  locator.register<IWatchService>(ServiceTokens.WatchService, services.watch);
  locator.register<IAlertService>(ServiceTokens.AlertService, alerts);

  const mainVm = new MainViewModel(services.workspace, alerts);
  locator.register('MainViewModel', mainVm);
  locator.register(ServiceTokens.RootNavigation, mainVm);
  locator.register(ServiceTokens.MenuNavigation, mainVm);
  locator.register(ServiceTokens.ContentNavigation, mainVm);

  const initVm = new InitializationViewModel(services.workspace, services.modelConfig, mainVm, alerts);
  const dashboardVm = new DashboardViewModel(services.workspace, services.plan, services.archive, services.watch, mainVm, mainVm, alerts);
  const planReviewVm = new PlanReviewViewModel(services.plan, services.habit, mainVm, alerts);
  const inboxVm = new InboxViewModel(services.workspace, services.plan, mainVm, mainVm, alerts);
  const foldersVm = new FoldersViewModel(services.workspace, services.archive, services.habit, mainVm, alerts);
  const libraryVm = new LibraryViewModel(services.library, services.archive, services.workspace, mainVm);
  const habitsVm = new HabitsViewModel(services.habit, alerts);
  const historyVm = new HistoryViewModel(services.archive, mainVm, alerts);
  const settingsVm = new SettingsViewModel(services.modelConfig, mainVm, alerts);
  const folderDetailVm = new FolderDetailViewModel(services.archive, services.workspace, mainVm);
  const fileDetailVm = new FileDetailViewModel(services.library, services.workspace, mainVm);
  const roundDetailVm = new RoundDetailViewModel(services.archive, services.workspace, mainVm, alerts);

  locator.register('InitializationViewModel', initVm);
  locator.register('DashboardViewModel', dashboardVm);
  locator.register('PlanReviewViewModel', planReviewVm);
  locator.register('InboxViewModel', inboxVm);
  locator.register('FoldersViewModel', foldersVm);
  locator.register('LibraryViewModel', libraryVm);
  locator.register('HabitsViewModel', habitsVm);
  locator.register('HistoryViewModel', historyVm);
  locator.register('SettingsViewModel', settingsVm);
  locator.register('FolderDetailViewModel', folderDetailVm);
  locator.register('FileDetailViewModel', fileDetailVm);
  locator.register('RoundDetailViewModel', roundDetailVm);

  mainVm.registerParameterTarget(ContentNavigationConstant.FOLDER_DETAIL, folderDetailVm);
  mainVm.registerParameterTarget(ContentNavigationConstant.FILE_DETAIL, fileDetailVm);
  mainVm.registerParameterTarget(ContentNavigationConstant.ROUND_DETAIL, roundDetailVm);
  mainVm.registerParameterTarget(MenuNavigationConstant.PLAN_REVIEW, planReviewVm);

  mainVm.registerRefreshTarget(RootNavigationConstant.INITIALIZATION, initVm);
  mainVm.registerRefreshTarget(MenuNavigationConstant.DASHBOARD, dashboardVm);
  mainVm.registerRefreshTarget(MenuNavigationConstant.PLAN_REVIEW, planReviewVm);
  mainVm.registerRefreshTarget(MenuNavigationConstant.INBOX, inboxVm);
  mainVm.registerRefreshTarget(MenuNavigationConstant.FOLDERS, foldersVm);
  mainVm.registerRefreshTarget(MenuNavigationConstant.LIBRARY, libraryVm);
  mainVm.registerRefreshTarget(MenuNavigationConstant.HABITS, habitsVm);
  mainVm.registerRefreshTarget(MenuNavigationConstant.HISTORY, historyVm);
  mainVm.registerRefreshTarget(MenuNavigationConstant.SETTINGS, settingsVm);
  mainVm.registerRefreshTarget(ContentNavigationConstant.FOLDER_DETAIL, folderDetailVm);
  mainVm.registerRefreshTarget(ContentNavigationConstant.ROUND_DETAIL, roundDetailVm);

  const views = new ViewLocator();
  views.register(RootNavigationConstant.INITIALIZATION, InitializationView);
  views.register(MenuNavigationConstant.DASHBOARD, DashboardView);
  views.register(MenuNavigationConstant.PLAN_REVIEW, PlanReviewView);
  views.register(MenuNavigationConstant.INBOX, InboxView);
  views.register(MenuNavigationConstant.FOLDERS, FoldersView);
  views.register(MenuNavigationConstant.LIBRARY, LibraryView);
  views.register(MenuNavigationConstant.HABITS, HabitsView);
  views.register(MenuNavigationConstant.HISTORY, HistoryView);
  views.register(MenuNavigationConstant.SETTINGS, SettingsView);
  views.register(ContentNavigationConstant.FOLDER_DETAIL, FolderDetailView);
  views.register(ContentNavigationConstant.FILE_DETAIL, FileDetailView);
  views.register(ContentNavigationConstant.ROUND_DETAIL, RoundDetailView);
  locator.register(ServiceTokens.ViewLocator, views);

  void mainVm.bootstrap();

  return {
    locator,
    views,
    mainVm,
    dashboardVm,
    view: createElement(Shell, { locator })
  };
}

import type { ReactElement } from 'react';
import {
  MENU_LABEL,
  MenuNavigationConstant,
  PRIMARY_MENU_ORDER,
  RootNavigationConstant,
  type MenuKey
} from '@shared/navigation/constants';
import { ServiceTokens, type IAlertService } from '@shared/services/interfaces';
import type { MainViewModel } from '@shared/viewmodel/MainViewModel';
import {
  BrandIcon,
  DashboardIcon,
  FolderIcon,
  HabitIcon,
  HistoryIcon,
  InboxIcon,
  LibraryIcon,
  SettingsIcon,
  SparklesIcon
} from '../components/Icons';
import { ToastHost } from '../components/ToastHost';
import { useViewModel } from '../hooks/useViewModel';
import type { ServiceLocator } from '../services/ServiceLocator';
import type { ViewLocator } from '../services/ViewLocator';

function menuIcon(key: MenuKey): ReactElement {
  switch (key) {
    case MenuNavigationConstant.DASHBOARD:
      return <DashboardIcon size={16} />;
    case MenuNavigationConstant.PLAN_REVIEW:
      return <SparklesIcon size={16} />;
    case MenuNavigationConstant.INBOX:
      return <InboxIcon size={16} />;
    case MenuNavigationConstant.FOLDERS:
      return <FolderIcon size={16} />;
    case MenuNavigationConstant.LIBRARY:
      return <LibraryIcon size={16} />;
    case MenuNavigationConstant.HABITS:
      return <HabitIcon size={16} />;
    case MenuNavigationConstant.HISTORY:
      return <HistoryIcon size={16} />;
    case MenuNavigationConstant.SETTINGS:
      return <SettingsIcon size={16} />;
  }
}

/**
 * 主外壳视图：严格通过 ViewLocator.resolve(activeKey) 解析当前页面组件。
 */
export function Shell({ locator }: { locator: ServiceLocator }): ReactElement {
  const mainVm = locator.resolve<MainViewModel>('MainViewModel');
  const viewLocator = locator.resolve<ViewLocator>(ServiceTokens.ViewLocator);
  const alerts = locator.resolve<IAlertService>(ServiceTokens.AlertService);
  const state = useViewModel(mainVm);

  const activeKey = mainVm.activePageKey();
  const ActivePage = viewLocator.resolve(activeKey);

  if (state.root === RootNavigationConstant.INITIALIZATION) {
    return (
      <>
        <ActivePage locator={locator} />
        <ToastHost alerts={alerts} />
      </>
    );
  }

  const pct = state.progress.total > 0 ? Math.round((100 * state.progress.done) / state.progress.total) : 0;

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="主导航">
        <div className="brand-bar">
          <div className="brand-mark">
            <BrandIcon size={17} />
          </div>
          <div>
            <div className="brand-title">分拣匣</div>
            <div className="brand-sub">AI 本地整理工作台</div>
          </div>
        </div>

        <nav className="nav-group">
          {PRIMARY_MENU_ORDER.map((key) => {
            const isActive = state.menu === key && state.contentStack.length === 0;
            return (
              <button
                key={key}
                type="button"
                data-nav={key}
                className={`nav-item ${isActive ? 'active' : ''}`}
                onClick={() => mainVm.navigateMenu(key)}
              >
                {menuIcon(key)}
                <span>{MENU_LABEL[key]}</span>
                {key === MenuNavigationConstant.PLAN_REVIEW && state.draftCount > 0 ? (
                  <span className="nav-badge">{state.draftCount}</span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="nav-spacer" />

        <div className="sidebar-status">
          <span className={`dot ${state.progress.running ? 'busy' : state.watching ? 'live' : ''}`} />
          <span>
            {state.progress.running
              ? 'AI 正在处理任务'
              : state.watching
                ? '目录静默监视中'
                : '手动工作台模式'}
          </span>
        </div>

        <div className="nav-group">
          <button
            type="button"
            data-nav={MenuNavigationConstant.SETTINGS}
            className={`nav-item ${state.menu === MenuNavigationConstant.SETTINGS && state.contentStack.length === 0 ? 'active' : ''}`}
            onClick={() => mainVm.navigateMenu(MenuNavigationConstant.SETTINGS)}
          >
            {menuIcon(MenuNavigationConstant.SETTINGS)}
            <span>{MENU_LABEL.Settings}</span>
          </button>
        </div>
      </aside>

      <div className="main-viewport">
        {state.progress.running ? (
          <div className="progress-banner">
            <SparklesIcon size={15} />
            <strong>{state.progress.message || '正在处理…'}</strong>
            {state.progress.fileName ? <span className="mono">{state.progress.fileName}</span> : null}
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
            <span className="num">
              {state.progress.done}/{state.progress.total}
            </span>
          </div>
        ) : null}

        <main className="main-scroll">
          <ActivePage locator={locator} />
        </main>
      </div>

      <ToastHost alerts={alerts} />
    </div>
  );
}

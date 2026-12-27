/** 根层导航：初次引导向导 vs 主工作台外壳。 */
export const RootNavigationConstant = {
  INITIALIZATION: 'Initialization',
  MAIN: 'Main'
} as const;

/** 左侧主导航菜单（8 个核心功能区）。 */
export const MenuNavigationConstant = {
  DASHBOARD: 'Dashboard',
  PLAN_REVIEW: 'PlanReview',
  INBOX: 'Inbox',
  FOLDERS: 'Folders',
  LIBRARY: 'Library',
  HABITS: 'Habits',
  HISTORY: 'History',
  SETTINGS: 'Settings'
} as const;

/** 内容详情栈页面（支持多层 pushContent / goBack）。 */
export const ContentNavigationConstant = {
  FOLDER_DETAIL: 'FolderDetail',
  FILE_DETAIL: 'FileDetail',
  ROUND_DETAIL: 'RoundDetail'
} as const;

export const PRIMARY_MENU_ORDER = [
  MenuNavigationConstant.DASHBOARD,
  MenuNavigationConstant.PLAN_REVIEW,
  MenuNavigationConstant.INBOX,
  MenuNavigationConstant.FOLDERS,
  MenuNavigationConstant.LIBRARY,
  MenuNavigationConstant.HABITS,
  MenuNavigationConstant.HISTORY
] as const;

export const MENU_ORDER = [...PRIMARY_MENU_ORDER, MenuNavigationConstant.SETTINGS] as const;

export type MenuKey = (typeof MENU_ORDER)[number];

export const MENU_LABEL: Record<MenuKey, string> = {
  Dashboard: '工作台',
  PlanReview: '分拣方案',
  Inbox: '待整理目录',
  Folders: '归档目录',
  Library: '资料库',
  Habits: '整理习惯',
  History: '处理记录',
  Settings: '设置'
};

/** 初始化引导（1）+ 主菜单（8）+ 内容详情（3），共 12 个真实页面入口。 */
export const PAGE_KEYS = [
  RootNavigationConstant.INITIALIZATION,
  ...MENU_ORDER,
  ContentNavigationConstant.FOLDER_DETAIL,
  ContentNavigationConstant.FILE_DETAIL,
  ContentNavigationConstant.ROUND_DETAIL
] as const;

export type PageKey = (typeof PAGE_KEYS)[number];

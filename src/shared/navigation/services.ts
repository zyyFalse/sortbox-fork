/** 三层导航服务接口定义。 */

export interface IRootNavigationService {
  navigateRoot(key: string): void;
}

export interface IMenuNavigationService {
  navigateMenu(key: string): void;
}

export interface ContentStackEntry {
  key: string;
  parameter: unknown;
}

export interface IContentNavigationService {
  pushContent(key: string, parameter?: unknown): void;
  goBack(): void;
  clearContent(): void;
  canGoBack(): boolean;
}

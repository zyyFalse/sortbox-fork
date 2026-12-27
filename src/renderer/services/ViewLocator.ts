import type { FunctionComponent } from 'react';
import type { ServiceLocator } from './ServiceLocator';

export interface PageComponentProps {
  locator: ServiceLocator;
}

/**
 * ViewLocator：按页面键自动解析对应 React 视图组件，解耦 Shell 壳层与具体页面实现。
 */
export class ViewLocator {
  private readonly views = new Map<string, FunctionComponent<PageComponentProps>>();

  register(key: string, view: FunctionComponent<PageComponentProps>): void {
    this.views.set(key, view);
  }

  resolve(key: string): FunctionComponent<PageComponentProps> {
    const view = this.views.get(key);
    if (!view) {
      throw new Error(`未注册的视图：${key}`);
    }
    return view;
  }

  keys(): string[] {
    return [...this.views.keys()];
  }
}

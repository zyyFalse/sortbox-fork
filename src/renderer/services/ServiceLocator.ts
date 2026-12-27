/**
 * 轻量 IoC 容器（ServiceLocator）：集中注册与解析所有业务服务、导航服务与视图模型。
 */
export class ServiceLocator {
  private readonly items = new Map<string, unknown>();

  register<T>(token: string, service: T): void {
    this.items.set(token, service);
  }

  resolve<T>(token: string): T {
    const service = this.items.get(token);
    if (service === undefined) {
      throw new Error(`未注册的服务：${token}`);
    }
    return service as T;
  }

  has(token: string): boolean {
    return this.items.has(token);
  }
}

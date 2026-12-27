import type { IAlertService } from '@shared/services/interfaces';
import type { AlertLevel, AlertMessage } from '@shared/types/api';

/**
 * 响应式交互通知服务实现（无 UI 框架依赖）。
 */
export class AlertService implements IAlertService {
  private messages: AlertMessage[] = [];
  private seq = 0;
  private readonly listeners = new Set<(messages: AlertMessage[]) => void>();

  getMessages(): AlertMessage[] {
    return this.messages;
  }

  subscribe(listener: (messages: AlertMessage[]) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  notify(level: AlertLevel, title: string, detail?: string): void {
    this.seq += 1;
    const next: AlertMessage = { id: this.seq, level, title, detail };
    this.messages = [...this.messages.slice(-3), next];
    this.emit();
  }

  dismiss(id: number): void {
    const filtered = this.messages.filter((item) => item.id !== id);
    if (filtered.length !== this.messages.length) {
      this.messages = filtered;
      this.emit();
    }
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.messages);
    }
  }
}

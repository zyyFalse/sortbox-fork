import { useEffect, useState, type ReactElement } from 'react';
import type { IAlertService } from '@shared/services/interfaces';
import type { AlertMessage } from '@shared/types/api';

/** 全局轻量 Toast 反馈容器，订阅 IAlertService。 */
export function ToastHost({ alerts }: { alerts: IAlertService }): ReactElement | null {
  const [items, setItems] = useState<AlertMessage[]>(() => alerts.getMessages());

  useEffect(() => {
    setItems(alerts.getMessages());
    return alerts.subscribe((next) => setItems(next));
  }, [alerts]);

  useEffect(() => {
    if (items.length === 0) {
      return;
    }
    const timers = items.map((item) =>
      setTimeout(() => alerts.dismiss(item.id), item.level === 'error' ? 6000 : 3800)
    );
    return (): void => {
      for (const t of timers) {
        clearTimeout(t);
      }
    };
  }, [items, alerts]);

  if (items.length === 0) {
    return null;
  }

  return (
    <div className="toast-host" role="status" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className={`toast toast-${item.level}`}>
          <div className="toast-body">
            <strong className="toast-title">{item.title}</strong>
            {item.detail ? <span className="toast-detail">{item.detail}</span> : null}
          </div>
          <button
            type="button"
            className="toast-close"
            onClick={() => alerts.dismiss(item.id)}
            aria-label="关闭通知"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

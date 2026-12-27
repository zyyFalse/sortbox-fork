import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('sortbox', {
  invoke(channel: string, args: unknown[]): Promise<unknown> {
    return ipcRenderer.invoke('sortbox:invoke', { channel, args });
  },
  onNotice(listener: (notice: string) => void): () => void {
    const wrapped = (_event: unknown, notice: string): void => listener(notice);
    ipcRenderer.on('sortbox:notice', wrapped);
    return () => ipcRenderer.removeListener('sortbox:notice', wrapped);
  },
  onProgress(listener: (progress: unknown) => void): () => void {
    const wrapped = (_event: unknown, progress: unknown): void => listener(progress);
    ipcRenderer.on('sortbox:progress', wrapped);
    return () => ipcRenderer.removeListener('sortbox:progress', wrapped);
  }
});

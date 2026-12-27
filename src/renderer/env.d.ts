import type { FilingProgress } from '@shared/types/api';

export interface SortboxBridge {
  invoke(channel: string, args: unknown[]): Promise<unknown>;
  onNotice(listener: (notice: string) => void): () => void;
  onProgress(listener: (progress: FilingProgress) => void): () => void;
}

declare global {
  interface Window {
    sortbox?: SortboxBridge;
  }
}

export {};

import type { WatchMode } from '@shared/filing/models';
import type { WatchState } from '@shared/types/api';
import { DirectoryWatch } from '../agent/watcher';
import { QUIET_WAIT_MS, WatchSession } from '../agent/watchSession';

/** 封装目录静默监视的生命周期与倒计时状态。 */
export class WatchCoordinator {
  private session: WatchSession | null = null;
  private watching = false;
  private nextCheckAt: number | null = null;

  constructor(
    private readonly getWaitMs: () => number,
    private readonly getMode: () => WatchMode,
    private readonly getQuietMinutes: () => number,
    private readonly onFire: () => Promise<void>
  ) {}

  status(): WatchState {
    return {
      watching: this.watching,
      mode: this.getMode(),
      quietMinutes: this.getQuietMinutes(),
      nextCheckAt: this.watching ? this.nextCheckAt : null
    };
  }

  start(watchDir: string): WatchState {
    this.watching = true;
    this.restart(watchDir);
    return this.status();
  }

  stop(): WatchState {
    this.watching = false;
    this.nextCheckAt = null;
    this.session?.stop();
    this.session = null;
    return this.status();
  }

  restartIfWatching(watchDir: string): void {
    if (this.watching && watchDir) {
      this.restart(watchDir);
    }
  }

  noteFinished(): void {
    if (!this.watching) {
      return;
    }
    this.nextCheckAt = Date.now() + this.effectiveWaitMs();
    this.session?.noteFinished();
  }

  isWatching(): boolean {
    return this.watching;
  }

  private effectiveWaitMs(): number {
    return this.getWaitMs() || QUIET_WAIT_MS;
  }

  private restart(watchDir: string): void {
    this.session?.stop();
    const waitMs = this.effectiveWaitMs();
    this.session = new WatchSession(new DirectoryWatch(), () => this.onFire(), waitMs);
    this.session.start(watchDir);
    this.nextCheckAt = Date.now() + waitMs;
  }
}

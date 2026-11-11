export interface LiveRefreshClock {
  setTimer: (callback: () => void, delayMs: number) => number;
  clearTimer: (id: number) => void;
}

export interface LiveRefreshRegistration {
  intervalMs: number;
  refresh: () => Promise<void> | void;
  pause?: () => boolean;
}

const browserClock = (): LiveRefreshClock => ({
  setTimer: (callback, delayMs) => window.setTimeout(callback, delayMs),
  clearTimer: (id) => window.clearTimeout(id),
});

/**
 * Vite sets DEV/PROD. Node tests have neither, and anything that is not a
 * production build should still surface the warning.
 */
const isDevelopment = (): boolean => {
  const env = import.meta.env;
  if (env?.DEV === true) return true;
  if (env?.PROD === true) return false;
  return true;
};

export class LiveRefreshScheduler {
  private registration: (LiveRefreshRegistration & { token: number }) | null =
    null;
  private token = 0;
  private timerId: number | null = null;
  private inFlight = false;
  private visible = true;
  private online = true;
  private readonly clock: LiveRefreshClock;

  constructor(clock?: LiveRefreshClock) {
    this.clock = clock ?? browserClock();
  }

  register(registration: LiveRefreshRegistration): () => void {
    if (this.registration && isDevelopment()) {
      console.warn(
        "Live refresh replaced an active registration. Only one screen should poll at a time.",
      );
    }

    this.token += 1;
    const token = this.token;
    this.clearPendingTimer();
    this.registration = { ...registration, token };
    this.schedule(registration.intervalMs);
    return () => {
      if (this.registration?.token !== token) return;
      this.registration = null;
      this.clearPendingTimer();
    };
  }

  /**
   * Hosts call this when the document visibility or the network changes.
   * The first call that matches the current flags does not fetch: the page's
   * own setup already loaded it.
   */
  setAvailability(visible: boolean, online: boolean): void {
    const wasRunnable = this.visible && this.online;
    this.visible = visible;
    this.online = online;

    if (!this.canSchedule()) {
      this.clearPendingTimer();
      return;
    }

    if (!wasRunnable && this.registration && !this.inFlight) {
      void this.runRefresh();
    }
  }

  private canSchedule(): boolean {
    return this.visible && this.online && this.registration !== null;
  }

  private schedule(delayMs: number): void {
    this.clearPendingTimer();
    if (!this.canSchedule() || !this.registration) return;

    const token = this.registration.token;
    this.timerId = this.clock.setTimer(() => {
      this.timerId = null;
      if (this.registration?.token !== token) return;
      void this.runRefresh();
    }, delayMs);
  }

  private async runRefresh(): Promise<void> {
    const registration = this.registration;
    if (!registration || !this.visible || !this.online) return;
    if (this.inFlight) return;

    if (registration.pause?.()) {
      this.schedule(registration.intervalMs);
      return;
    }

    this.inFlight = true;
    try {
      await registration.refresh();
    } catch (error) {
      console.error("Live refresh failed:", error);
    } finally {
      this.inFlight = false;
    }

    if (
      this.registration?.token === registration.token &&
      this.visible &&
      this.online
    ) {
      this.schedule(registration.intervalMs);
    }
  }

  private clearPendingTimer(): void {
    if (this.timerId === null) return;
    this.clock.clearTimer(this.timerId);
    this.timerId = null;
  }
}

let sharedScheduler: LiveRefreshScheduler | undefined;

export const getLiveRefreshScheduler = (): LiveRefreshScheduler => {
  if (!sharedScheduler) sharedScheduler = new LiveRefreshScheduler();
  return sharedScheduler;
};

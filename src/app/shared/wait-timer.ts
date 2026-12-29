import { computed, signal } from '@angular/core';

/** "30 seconds", "1 second", "4 min 05 s". */
export function waitText(seconds: number): string {
  if (seconds >= 60) return `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`;
  return seconds === 1 ? '1 second' : `${seconds} seconds`;
}

/**
 * Counts down the wait after too many wrong passwords. It goes by the clock, not by its ticks: a tab in the background or
 * a computer that slept still ends on time.
 */
export class WaitTimer {
  private until = 0;
  private ticking?: ReturnType<typeof setInterval>;
  private readonly seconds = signal(0);
  /** Seconds left; 0 when there is no wait. */
  readonly left = this.seconds.asReadonly();
  readonly text = computed(() => waitText(this.seconds()));
  /** The account that waits. */
  readonly who = signal('');

  start(seconds: number, who: string): void {
    this.stop();
    this.who.set(who.trim().toLowerCase());
    this.until = Date.now() + seconds * 1000;
    this.seconds.set(seconds);
    this.ticking = setInterval(() => this.tick(), 250);
  }

  /** This account has to wait (another one may sign in; the server decides). */
  holds(who: string): boolean {
    return this.seconds() > 0 && who.trim().toLowerCase() === this.who();
  }

  stop(): void {
    clearInterval(this.ticking);
    this.seconds.set(0);
  }

  private tick(): void {
    const left = Math.max(0, Math.ceil((this.until - Date.now()) / 1000));
    this.seconds.set(left);
    if (left === 0) clearInterval(this.ticking);
  }
}

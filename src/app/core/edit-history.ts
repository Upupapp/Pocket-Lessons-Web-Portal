import { signal } from '@angular/core';

/**
 * Undo and redo for an editor. The state before each change is kept, up to `limit` steps.
 * Typing in one text box joins one step until the teacher pauses (`pauseMs`) or moves to another box, so Undo
 * takes back a burst of typing rather than one letter. Anything else (a click on a button) is a step of its own.
 */
export class EditHistory<T> {
  private past: T[] = [];
  private future: T[] = [];
  private lastKey: unknown = null;
  private lastAt = 0;
  /** Goes up with every new step, undo and redo: a message's Undo is only for the change it reported. */
  readonly version = signal(0);
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);

  constructor(
    private readonly limit = 100,
    private readonly pauseMs = 1200,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /**
   * Call before a change. `before` gives the state as it is now (only read when a new step starts).
   * `key`: the text box being typed in, or null. Returns false when the change joined the step before.
   */
  record(before: () => T, key: unknown = null): boolean {
    const t = this.now();
    const join = key !== null && key === this.lastKey && t - this.lastAt < this.pauseMs && this.past.length > 0;
    this.lastKey = key;
    this.lastAt = t;
    if (join) return false;
    this.past.push(before());
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    this.changed();
    return true;
  }

  /** The state to go back to (`current` is kept for Redo), or undefined when there is nothing to undo. */
  undo(current: T): T | undefined {
    const s = this.past.pop();
    if (s === undefined) return undefined;
    this.future.push(current);
    this.lastKey = null;
    this.changed();
    return s;
  }

  redo(current: T): T | undefined {
    const s = this.future.pop();
    if (s === undefined) return undefined;
    this.past.push(current);
    this.lastKey = null;
    this.changed();
    return s;
  }

  /** A different document: nothing to undo or redo. */
  reset(): void {
    this.past = [];
    this.future = [];
    this.lastKey = null;
    this.changed();
  }

  private changed(): void {
    this.version.update((v) => v + 1);
    this.canUndo.set(this.past.length > 0);
    this.canRedo.set(this.future.length > 0);
  }
}

import { Injectable, signal } from '@angular/core';

/** What the confirmation pop-up says. */
export interface ConfirmAsk {
  /** The question: "Delete this recording?" */
  title: string;
  /** One or two plain sentences: what is lost, or who is affected. */
  detail?: string;
  /** Things listed under the detail, for example the classes that get a lesson. */
  list?: string[];
  /** A last line that must not be missed: "This cannot be undone." */
  warning?: string;
  /** The confirming button, named after the action: "Delete recording". */
  action: string;
  /** Red for removing or turning something off (the default); green for sending or turning something on. */
  tone?: 'danger' | 'go';
  /** The picture in the corner: a bin (removing), a warning sign (changing something), sending, or a tick (turning on). */
  icon?: 'bin' | 'alert' | 'send' | 'check';
}

/**
 * The second check before deleting and other big actions: a pop-up in the middle of the page with Cancel and a
 * button named after the action. The cursor starts on Cancel, so a stray Enter never deletes anything.
 * The pop-up itself is `pl-confirm` (shared/confirm-dialog.ts), placed once in the app.
 */
@Injectable({ providedIn: 'root' })
export class Confirm {
  /** The question on screen now (null when none). */
  readonly open = signal<ConfirmAsk | null>(null);
  private resolve?: (ok: boolean) => void;

  /** Resolves true for the action's button; false for Cancel, Esc or a click outside. */
  ask(q: ConfirmAsk): Promise<boolean> {
    // A new question replaces one still on screen (that one counts as Cancel).
    this.resolve?.(false);
    return new Promise<boolean>((resolve) => {
      this.resolve = resolve;
      this.open.set(q);
    });
  }

  answer(ok: boolean): void {
    const resolve = this.resolve;
    this.resolve = undefined;
    this.open.set(null);
    resolve?.(ok);
  }
}

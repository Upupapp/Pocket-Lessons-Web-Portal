import { Injectable, signal } from '@angular/core';

/** What a page puts at the edge of the screen: its guides behind "?", and on phones its actions beside it. */
export interface PageBarItems {
  guides(): void;
  /** The guides are open. */
  open(): boolean;
  /** Opens the page's Actions panel from this button. */
  actions(from: HTMLElement): void;
}

/** The administrator's frame shows it (layout/admin-shell.ts), above the footer; the people pages fill it. */
@Injectable({ providedIn: 'root' })
export class PageBar {
  readonly items = signal<PageBarItems | null>(null);
}

import { Component, ElementRef, input, output, viewChild } from '@angular/core';

export type TopMoreAction = 'pages' | 'phone' | 'play' | 'undo' | 'redo';

/**
 * Phones: the editor's top bar keeps Back, the lesson's name and Publish on one row; the rest (the pages list,
 * the phone, Play from start, Undo and Redo) is under "More", a sheet that rises from the bottom of the screen.
 * Wider screens never show it: their top bar has room for every button.
 */
@Component({
  selector: 'pl-top-more',
  template: `
    <button type="button" class="more" popovertarget="pl-top-more-sheet" aria-label="More: pages, phone, play from start, undo and redo">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12h.01M12 12h.01M18.5 12h.01" /></svg>
    </button>
    <div id="pl-top-more-sheet" popover class="sheet" #sheet aria-label="More">
      <p class="state">{{ status() }}</p>
      <button type="button" class="row" (click)="run('pages')">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>Parts and pages
      </button>
      <button type="button" class="row" (click)="run('phone')">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM11 18.5h2" /></svg>The child's phone
      </button>
      <button type="button" class="row" (click)="run('play')" [disabled]="!canPlay()">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5l12 7.5-12 7.5z" /></svg>Play from start
      </button>
      <div class="pair">
        <button type="button" class="row" (click)="run('undo')" [disabled]="!canUndo()">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>Undo
        </button>
        <button type="button" class="row" (click)="run('redo')" [disabled]="!canRedo()">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>Redo
        </button>
      </div>
    </div>
  `,
  styles: `
    :host { display: none; }
    @container (max-width: 599px) { :host { display: contents; } }
    .more {
      flex: none; width: 44px; height: 44px; border-radius: 10px; border: 1px solid var(--line-strong); background: var(--surface);
      color: var(--ink-2); display: grid; place-items: center; padding: 0; cursor: pointer;
    }
    .more path, .row path { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .more path { stroke-width: 3.2; }
    .more:focus-visible, .row:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    /* The sheet: the full width of the screen, rising from the bottom, the page dimmed behind it. */
    .sheet {
      position: fixed; inset: auto 0 0 0; margin: 0; width: 100%; max-width: none; height: auto; max-height: calc(var(--screen-h, 100vh) - 40px);
      border: 0; border-radius: 18px 18px 0 0; padding: 10px 10px calc(14px + env(safe-area-inset-bottom)); background: var(--surface);
      color: var(--ink); box-shadow: 0 -16px 40px -12px rgba(7, 43, 39, .35); overflow: auto;
    }
    .sheet::backdrop { background: rgba(6, 35, 31, .4); }
    .state { margin: 4px 8px 8px; font-size: 13px; font-weight: 700; color: var(--muted); }
    .row {
      display: flex; align-items: center; gap: 14px; width: 100%; min-height: 52px; padding: 0 14px; border: 0; border-radius: 12px;
      background: none; color: var(--ink); font: 700 16px var(--font); text-align: left; cursor: pointer;
    }
    .row svg { flex: none; color: var(--accent); }
    .row:hover:not(:disabled) { background: var(--surface-2); }
    .row:disabled { opacity: .4; cursor: not-allowed; }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; border-top: 1px solid var(--line); margin-top: 6px; padding-top: 6px; }
  `,
})
export class TopMore {
  /** "Draft · Saved", as beside the lesson's name on wider screens. */
  readonly status = input('');
  readonly canPlay = input(true);
  readonly canUndo = input(false);
  readonly canRedo = input(false);
  readonly act = output<TopMoreAction>();
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  /** Closes the sheet, then does what was picked (the page behind shows the result). */
  run(a: TopMoreAction): void {
    const s = this.sheet()?.nativeElement;
    if (s?.matches(':popover-open')) s.hidePopover();
    this.act.emit(a);
  }
}

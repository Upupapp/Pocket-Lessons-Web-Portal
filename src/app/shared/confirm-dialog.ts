import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, effect, inject, viewChild } from '@angular/core';
import { Confirm } from '../core/confirm';

const ICONS = {
  bin: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5',
  alert: 'M12 4.2l8.6 15.3H3.4zM12 10v4.2M12 17h.01',
  send: 'M12 16V4M7 9l5-5 5 5M5 14v5.5h14V14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
};

/**
 * The confirmation pop-up for `Confirm.ask()`: in the middle of the page over a dimmed background, above any other
 * pop-up. Cancel is where the cursor starts; Esc and a click outside also cancel.
 */
@Component({
  selector: 'pl-confirm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The workspace colours, without a box of its own on the page.
  host: { class: 'ws', style: 'display: contents' },
  template: `
    <dialog
      #dlg
      class="cf"
      aria-labelledby="cf-title"
      [attr.aria-describedby]="confirm.open()?.detail ? 'cf-detail' : null"
      (cancel)="$event.preventDefault(); confirm.answer(false)"
      (pointerdown)="pressed($event)"
      (click)="backdrop($event)"
    >
      @if (confirm.open(); as q) {
        <section class="panel" [class.go]="q.tone === 'go'">
          <span class="mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24"><path [attr.d]="icons[q.icon ?? (q.tone === 'go' ? 'send' : 'bin')]" /></svg>
          </span>
          <h2 id="cf-title">{{ q.title }}</h2>
          @if (q.detail) { <p id="cf-detail" class="detail">{{ q.detail }}</p> }
          @if (q.list?.length) {
            <ul class="list">
              @for (x of q.list; track $index) { <li>{{ x }}</li> }
            </ul>
          }
          @if (q.warning) { <p class="warning">{{ q.warning }}</p> }
          <div class="actions">
            <button #cancel type="button" class="btn btn-ghost" (click)="confirm.answer(false)">Cancel</button>
            <button type="button" class="btn" [class.btn-primary]="q.tone === 'go'" [class.do-danger]="q.tone !== 'go'" (click)="confirm.answer(true)">{{ q.action }}</button>
          </div>
        </section>
      }
    </dialog>
  `,
  styles: `
    .cf {
      padding: 0; border: 0; background: transparent; overflow: visible; color: var(--ink);
      width: min(460px, calc(100% - 32px)); max-width: none; max-height: none;
    }
    .cf::backdrop { background: rgba(20, 27, 24, .5); -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px); }
    .cf[open]::backdrop { animation: dim .16s ease-out both; }
    .panel {
      display: grid; gap: 10px; padding: 24px 24px 20px; border-radius: 18px; background: #fff; border: 1px solid var(--line);
      box-shadow: 0 30px 80px -24px rgba(20, 27, 24, .6); animation: pop .2s cubic-bezier(.2, .8, .2, 1) both;
      max-height: min(86vh, 640px); overflow: auto;
    }
    .mark { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; background: var(--bad-bg); color: var(--bad); }
    .go .mark { background: var(--accent-tint); color: var(--accent); }
    .mark path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    h2 { font-family: var(--serif); font-size: 22px; line-height: 1.25; margin: 4px 0 0; color: var(--title); overflow-wrap: anywhere; }
    .detail { margin: 0; font-size: 15px; line-height: 1.5; color: var(--ink-2); }
    .list { margin: 2px 0 0; padding: 0; list-style: none; display: grid; gap: 6px; }
    .list li { padding: 8px 12px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line); font-size: 14px; font-weight: 600; color: var(--ink-2); }
    .warning { margin: 0; font-size: 14px; font-weight: 700; color: var(--bad); }
    .actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
    .do-danger { background: var(--bad); border-color: var(--bad); color: #fff; }
    .do-danger:hover:not(:disabled) { background: #8a2c23; border-color: #8a2c23; }
    .do-danger:focus-visible { outline: 3px solid var(--bad); outline-offset: 2px; }
    /* Phones: a sheet rising from the bottom of the screen, the whole width; the two buttons side by side. */
    @media (max-width: 599px) {
      .cf { width: 100%; margin: auto 0 0; }
      .panel { padding: 20px 18px calc(18px + env(safe-area-inset-bottom)); border-radius: 18px 18px 0 0; max-height: calc(var(--screen-h, 100vh) - 24px); }
      .actions .btn { flex: 1 1 0; }
    }
    @keyframes pop { from { opacity: 0; transform: translateY(12px) scale(.97); } to { opacity: 1; transform: none; } }
    @keyframes dim { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .panel, .cf[open]::backdrop { animation: none; } }
  `,
})
export class ConfirmDialog {
  readonly confirm = inject(Confirm);
  readonly icons = ICONS;
  private readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');
  private readonly cancel = viewChild<ElementRef<HTMLButtonElement>>('cancel');
  private readonly injector = inject(Injector);
  private downOnBackdrop = false;

  constructor() {
    effect(() => {
      const q = this.confirm.open();
      const el = this.dlg()?.nativeElement;
      if (!el) return;
      if (q) {
        if (!el.open) el.showModal();
        // The cursor starts on Cancel once the question is drawn.
        afterNextRender(() => this.cancel()?.nativeElement.focus(), { injector: this.injector });
      } else if (el.open) el.close();
    });
  }

  pressed(e: PointerEvent): void {
    this.downOnBackdrop = e.target === this.dlg()?.nativeElement;
  }

  /** A click on the dimmed page around the question cancels it (not a text selection that ends there). */
  backdrop(e: MouseEvent): void {
    if (this.downOnBackdrop && e.target === this.dlg()?.nativeElement) this.confirm.answer(false);
    this.downOnBackdrop = false;
  }
}

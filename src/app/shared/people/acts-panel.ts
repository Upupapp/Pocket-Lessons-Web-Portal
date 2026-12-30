import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { Ic } from './ic';
import { Act } from './people-model';
import { PHONE, media } from './register';

export interface Panel {
  title: string;
  sub: string;
  acts: Act[];
  /** The heading shows on larger screens too: a person's panel. The page's own needs none there. */
  heading?: boolean;
}

/**
 * The panel behind a burger button: every action with what it does in a few words. It opens under its button, over
 * everything else; on a phone it rises from the bottom. Esc or a click elsewhere closes it, and the arrow keys move in it.
 */
@Component({
  selector: 'pl-acts',
  imports: [Ic],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #box class="acts" popover="auto" role="menu" [attr.aria-label]="what()?.title ?? 'Actions'" (beforetoggle)="toggled($event)" (keydown)="move($event)">
      <span class="grab" aria-hidden="true"></span>
      @if (what(); as w) {
        <header [class.phone-only]="!w.heading">
          <div><strong>{{ w.title }}</strong><span>{{ w.sub }}</span></div>
          <button type="button" class="x" tabindex="-1" aria-label="Close" (click)="close()"><pl-ic n="x" [s]="18" /></button>
        </header>
        @for (a of w.acts; track a.title) {
          <button type="button" class="row" role="menuitem" [class.off]="a.off" [attr.aria-disabled]="a.off || null" (click)="choose(a, $event)">
            <pl-ic [n]="a.icon" /><span><b>{{ a.title }}</b>{{ a.text }}</span>
          </button>
        }
      }
    </div>
  `,
  styles: `
    .acts {
      position: fixed; inset: auto; margin: 0; width: 316px; max-width: calc(100vw - 24px); max-height: calc(100vh - 16px); padding: 6px; overflow: auto; color: var(--ink);
      background: #fff; border: 1px solid var(--line-strong); border-radius: 14px; box-shadow: 0 18px 44px -14px rgba(20, 27, 24, .42);
    }
    .acts:popover-open { animation: open .14s ease-out both; }
    .grab { display: none; }
    header { display: flex; align-items: flex-start; gap: 12px; padding: 9px 12px 10px; border-bottom: 1px solid var(--line); margin-bottom: 6px; }
    header div { margin-right: auto; min-width: 0; }
    header strong { display: block; font-size: 15px; overflow-wrap: anywhere; }
    header span { font-size: 13px; color: var(--muted); }
    header .x, .phone-only { display: none; }
    .row {
      display: flex; align-items: flex-start; gap: 12px; width: 100%; padding: 9px 12px; border: 0; border-radius: 9px; background: none; text-align: left;
      font: 400 13px/1.4 var(--font); color: var(--muted); cursor: pointer; --i: var(--icon);
    }
    .row b { display: block; font-size: 14.5px; color: var(--ink); }
    .row pl-ic { color: var(--i); }
    .row:hover, .row:focus-visible { background: var(--accent-tint); outline: none; }
    .row:focus-visible { box-shadow: inset 0 0 0 2px var(--accent); }
    .row.off { cursor: default; --i: #96a29b; }
    .row.off b { color: var(--muted); }
    .row.off:hover { background: var(--surface-2); }
    @keyframes open { from { opacity: 0; transform: translateY(-6px); } }
    /* Phones: the whole width, from the bottom of the screen. */
    @media (max-width: 599px) {
      .acts { inset: auto 0 0 !important; width: 100%; max-width: none; padding: 10px 8px calc(18px + env(safe-area-inset-bottom)); border: 0; border-radius: 20px 20px 0 0; box-shadow: 0 -12px 40px -12px rgba(0, 0, 0, .35); }
      .acts::backdrop { background: rgba(20, 27, 24, .45); }
      .grab { display: block; width: 40px; height: 4px; margin: 0 auto 12px; border-radius: 9px; background: #cfd6d2; }
      header, .phone-only { display: flex; padding: 0 12px 12px 14px; }
      header strong { font: 700 21px/1.2 var(--serif); letter-spacing: -.01em; color: var(--title); }
      header span { display: block; margin-top: 3px; font-size: 14px; }
      header .x { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--line-strong); background: #fff; color: var(--ink-2); }
      .row { padding: 12px 14px; font-size: 14px; }
      .row b { font-size: 16px; }
      @keyframes open { from { transform: translateY(60%); } }
    }
    @media (prefers-reduced-motion: reduce) { .acts:popover-open { animation: none; } }
  `,
})
export class ActsPanel {
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private readonly injector = inject(Injector);
  private readonly phone = media(PHONE);
  readonly what = signal<Panel | null>(null);
  /** The button it was opened with, while it is open. */
  readonly from = signal<HTMLElement | null>(null);
  private closed: { from: HTMLElement; at: number } | null = null;
  private stop?: () => void;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop?.());
  }

  /** Opens under its button; the same button closes it. */
  toggle(from: HTMLElement, what: Panel): void {
    // A press anywhere else closes the panel first: on its own button, that was the closing.
    if (this.closed?.from === from && performance.now() - this.closed.at < 300) return;
    this.what.set(what);
    afterNextRender(
      () => {
        const el = this.box().nativeElement;
        el.showPopover?.();
        this.from.set(from);
        from.setAttribute('aria-expanded', 'true');
        if (!this.phone()) {
          this.place(el, from);
          this.closeOnScroll(el);
        }
        el.querySelector<HTMLElement>('.row')?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  private closeOnScroll(el: HTMLElement): void {
    const away = (e: Event) => !(e.target instanceof Node && el.contains(e.target)) && this.close();
    addEventListener('scroll', away, true);
    addEventListener('resize', away);
    this.stop = () => {
      removeEventListener('scroll', away, true);
      removeEventListener('resize', away);
      this.stop = undefined;
    };
  }

  /** At the button's right edge, under it; above it when there is no room below. */
  private place(el: HTMLElement, from: HTMLElement): void {
    const b = from.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = el;
    el.style.left = `${Math.round(Math.max(12, Math.min(innerWidth - w - 12, b.right - w)))}px`;
    const below = b.bottom + 6;
    el.style.top = `${Math.round(below + h <= innerHeight - 8 ? below : Math.max(8, b.top - 6 - h >= 8 ? b.top - 6 - h : innerHeight - 8 - h))}px`;
  }

  close(): void {
    this.box().nativeElement.hidePopover?.();
  }

  toggled(e: Event): void {
    if ((e as ToggleEvent).newState !== 'closed') return;
    this.stop?.();
    const from = this.from();
    if (!from) return;
    this.closed = { from, at: performance.now() };
    from.setAttribute('aria-expanded', 'false');
    this.from.set(null);
  }

  /** Closes first, so the window the action opens gives the cursor back to the burger button. */
  choose(a: Act, e: Event): void {
    if (a.off) return;
    const from = this.from();
    this.close();
    from?.focus({ preventScroll: true });
    a.run(e);
  }

  move(e: KeyboardEvent): void {
    const rows = Array.from(this.box().nativeElement.querySelectorAll<HTMLElement>('.row'));
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : null;
    if (to === null || !rows.length) return;
    e.preventDefault();
    rows[(to + rows.length) % rows.length].focus();
  }
}

import { Component, DestroyRef, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { LessonOrUnit } from '../core/data.service';
import { LessonAction, LessonActions, MenuItem } from './lesson-actions';

/**
 * The "⋯" button of a lesson or a story unit, with a small menu of what can be done with it. The menu is in the
 * browser's top layer, so a card never cuts it off; it opens under the button, or above it near the bottom of the
 * screen. Arrow keys move in it; Esc or a click outside closes it.
 *
 * The button takes its look from where it stands: --am-size, --am-bg, --am-ink, --am-bg-on, --am-ink-on.
 */
@Component({
  selector: 'pl-lesson-menu',
  template: `
    <button #btn type="button" class="dots" [attr.aria-label]="label()" [title]="label()" aria-haspopup="menu" [attr.aria-expanded]="open()" (click)="toggle()" (keydown.arrowdown)="$event.preventDefault(); show()">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2.1" /><circle cx="12" cy="12" r="2.1" /><circle cx="19" cy="12" r="2.1" /></svg>
    </button>
    <div #menu popover class="menu" role="menu" [attr.aria-label]="label()" (toggle)="toggled($event)" (keydown)="key($event)">
      @for (i of items(); track i.id) {
        @if (i.danger) { <hr /> }
        <button type="button" role="menuitem" class="item" [class.danger]="i.danger" tabindex="-1" (click)="choose(i)">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="i.icon" /></svg>{{ i.label }}
        </button>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .dots {
      position: relative; width: var(--am-size, 36px); height: var(--am-size, 36px); padding: 0; display: grid; place-items: center; cursor: pointer;
      border: 0; border-radius: 50%; background: var(--am-bg, var(--surface-2)); color: var(--am-ink, var(--ink-2)); transition: background .15s, color .15s;
    }
    .dots circle { fill: currentColor; }
    .dots:hover, .dots[aria-expanded="true"] { background: var(--am-bg-on, #fff); color: var(--am-ink-on, var(--accent)); }
    .dots:focus-visible { outline: 2px solid var(--am-ring, var(--accent)); outline-offset: 2px; }
    .menu {
      position: fixed; inset: auto; margin: 0; width: 232px; padding: 6px; border: 1px solid var(--line); border-radius: 14px; background: #fff;
      color: var(--ink); box-shadow: 0 22px 50px -18px rgba(20, 27, 24, .5); overflow: auto;
    }
    .menu:popover-open { animation: drop-in .14s ease-out both; }
    @keyframes drop-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
    .item {
      display: flex; align-items: center; gap: 10px; width: 100%; min-height: 40px; padding: 8px 10px; border: 0; border-radius: 9px; background: none;
      color: var(--ink); font: 600 14.5px/1.25 var(--font); text-align: left; cursor: pointer;
    }
    .item svg { flex: none; color: var(--accent); }
    .item path { fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .item:hover, .item:focus-visible { background: var(--accent-tint, var(--surface-2)); outline: none; }
    .item:focus-visible { box-shadow: inset 0 0 0 2px var(--accent); }
    hr { margin: 6px 8px; border: 0; border-top: 1px solid var(--line); }
    .item.danger { color: var(--bad); }
    .item.danger svg { color: currentColor; }
    .item.danger:hover, .item.danger:focus-visible { background: var(--bad-bg); }
    @media (pointer: coarse) {
      .dots::after { content: ""; position: absolute; inset: calc((var(--am-size, 36px) - 44px) / 2); border-radius: 50%; }
      .item { min-height: 46px; }
    }
    @media (prefers-reduced-motion: reduce) { .menu:popover-open { animation: none; } }
  `,
})
export class LessonMenu {
  private readonly actions = inject(LessonActions);
  readonly what = input.required<LessonOrUnit>();
  /** What was chosen, and the button (the loader grows out of it). */
  readonly pick = output<{ id: LessonAction; from: HTMLElement }>();
  readonly items = computed(() => this.actions.menu(this.what()));
  /** What the button says to a screen reader and when pointed at. */
  readonly label = computed(() => `More for ${this.actions.name(this.what())}`);
  readonly open = signal(false);
  private readonly btn = viewChild.required<ElementRef<HTMLElement>>('btn');
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  /** A click on the button while the menu is open closes it twice (the browser first): that click opens nothing. */
  private closedAt = 0;
  private readonly hide = () => this.menu().nativeElement.hidePopover();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.watch(false));
  }

  toggle(): void {
    if (Date.now() - this.closedAt > 250) this.show();
  }

  show(): void {
    const m = this.menu().nativeElement;
    m.showPopover();
    const b = this.btn().nativeElement.getBoundingClientRect();
    const { innerWidth: w, innerHeight: h } = window;
    const below = h - b.bottom - 14;
    const up = m.offsetHeight > below && b.top > below;
    m.style.maxHeight = `${Math.max(160, up ? b.top - 14 : below)}px`;
    m.style.left = `${Math.max(8, Math.min(b.right - m.offsetWidth, w - m.offsetWidth - 8))}px`;
    m.style.top = `${up ? b.top - m.offsetHeight - 6 : b.bottom + 6}px`;
    this.entries()[0]?.focus({ preventScroll: true });
  }

  toggled(e: Event): void {
    const on = (e as ToggleEvent).newState === 'open';
    this.open.set(on);
    this.watch(on);
    if (!on) this.closedAt = Date.now();
  }

  /** The page moves under it (a scroll, a turned phone): it closes rather than float away from its button. */
  private watch(on: boolean): void {
    for (const what of ['scroll', 'resize'] as const) {
      if (on) window.addEventListener(what, this.hide, { passive: true });
      else window.removeEventListener(what, this.hide);
    }
  }

  private entries(): HTMLElement[] {
    return [...this.menu().nativeElement.querySelectorAll<HTMLElement>('.item')];
  }

  key(e: KeyboardEvent): void {
    const list = this.entries();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (e.key === 'Tab') this.hide();
    if (to === undefined) return;
    e.preventDefault();
    list[(to + list.length) % list.length]?.focus();
  }

  choose(i: MenuItem): void {
    this.hide();
    const from = this.btn().nativeElement;
    // Back to the button, so the cursor is not lost.
    from.focus({ preventScroll: true });
    this.pick.emit({ id: i.id, from });
  }
}

import { DestroyRef, Directive, ElementRef, afterNextRender, inject, signal } from '@angular/core';

/**
 * A strip that scrolls sideways (the ribbon's tabs and tools on a phone): tells whether more of it is hidden on
 * the left or the right, so the page can show a soft fade and an arrow there, and scrolls it by a step or to
 * a chosen item. When everything fits, both stay false and nothing extra shows.
 */
@Directive({
  selector: '[plScrollEdges]',
  exportAs: 'scrollEdges',
  host: { '(scroll)': 'update()' },
})
export class ScrollEdges {
  private readonly el: HTMLElement = inject(ElementRef).nativeElement;
  /** More is hidden to the left. */
  readonly left = signal(false);
  /** More is hidden to the right. */
  readonly right = signal(false);

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      this.update();
      // Its size changes with the screen; its width of content changes when other buttons show (another tab).
      const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.update());
      const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => this.update());
      ro?.observe(this.el);
      mo?.observe(this.el, { childList: true, subtree: true, characterData: true });
      destroy.onDestroy(() => {
        ro?.disconnect();
        mo?.disconnect();
      });
    });
  }

  update(): void {
    const e = this.el;
    const max = e.scrollWidth - e.clientWidth;
    this.left.set(max > 1 && e.scrollLeft > 1);
    this.right.set(max > 1 && e.scrollLeft < max - 1);
  }

  /** Moves the strip most of its width to the left (-1) or the right (1). */
  by(dir: -1 | 1): void {
    this.el.scrollBy({ left: dir * Math.max(80, this.el.clientWidth * 0.7), behavior: this.motion() });
  }

  /** Brings one of its items fully into view (a little room on the side it came from). */
  show(item: Element | null | undefined): void {
    if (!item) return;
    const s = this.el.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    if (r.left < s.left) this.el.scrollBy({ left: r.left - s.left - 28, behavior: this.motion() });
    else if (r.right > s.right) this.el.scrollBy({ left: r.right - s.right + 28, behavior: this.motion() });
  }

  /** Brings one of its items clear of the fade and the arrow at its edges; in the middle where there is little room. */
  clear(item: Element | null | undefined): void {
    if (!item) return;
    const s = this.el.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    const room = Math.max(0, Math.min(66, (s.width - r.width) / 2));
    if (r.left - s.left < room) this.el.scrollBy({ left: r.left - s.left - room, behavior: this.motion() });
    else if (s.right - r.right < room) this.el.scrollBy({ left: r.right - s.right + room, behavior: this.motion() });
  }

  /** Back to the start (another tab's tools). */
  reset(): void {
    this.el.scrollLeft = 0;
    this.update();
  }

  private motion(): ScrollBehavior {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }
}

import { DestroyRef, Directive, ElementRef, inject, signal } from '@angular/core';

/** The mouse moves this far before a press counts as a drag: a click with a shaky hand stays a click. */
const START = 6;

/**
 * A strip that scrolls sideways can be pulled along with the mouse, from anywhere on it, its buttons too. A press that
 * does not move still clicks; the click at the end of a drag is dropped, so nothing is added by accident. Fingers and
 * pens already scroll it by themselves.
 */
@Directive({
  selector: '[plDragScroll]',
  host: {
    '[class.dragging]': 'dragging()',
    '(pointerdown)': 'down($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'end()',
    '(pointercancel)': 'end()',
    '(lostpointercapture)': 'end()',
    '(dragstart)': '$event.preventDefault()',
  },
})
export class DragScroll {
  private readonly el: HTMLElement = inject(ElementRef).nativeElement;
  readonly dragging = signal(false);
  private from: { x: number; left: number } | null = null;
  private dropClick = false;

  constructor() {
    // Before the buttons hear it.
    const click = (e: Event) => {
      if (!this.dropClick) return;
      this.dropClick = false;
      e.preventDefault();
      e.stopPropagation();
    };
    this.el.addEventListener('click', click, true);
    inject(DestroyRef).onDestroy(() => this.el.removeEventListener('click', click, true));
  }

  protected down(e: PointerEvent): void {
    this.dropClick = false;
    const fits = this.el.scrollWidth - this.el.clientWidth <= 1;
    if (e.pointerType !== 'mouse' || e.button !== 0 || fits || (e.target as Element).closest('select, input, textarea')) return;
    this.from = { x: e.clientX, left: this.el.scrollLeft };
  }

  protected move(e: PointerEvent): void {
    if (!this.from) return;
    // The button was let go outside the strip.
    if (!(e.buttons & 1)) return this.end();
    const dx = e.clientX - this.from.x;
    if (!this.dragging()) {
      if (Math.abs(dx) < START) return;
      this.dragging.set(true);
      // The drag goes on when the mouse leaves the strip.
      this.el.setPointerCapture?.(e.pointerId);
    }
    this.el.scrollLeft = this.from.left - dx;
  }

  protected end(): void {
    this.from = null;
    if (!this.dragging()) return;
    this.dragging.set(false);
    this.dropClick = true;
    // The click, if the browser sends one, comes right after this; a later one is a real click.
    setTimeout(() => (this.dropClick = false));
  }
}

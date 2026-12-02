import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/** A heading never gets smaller than this share of its size; a reading text never smaller than READ_MIN. */
const LINE_MIN = 0.75;
const READ_MIN = 0.6;

/**
 * Keeps text inside its box on the child's phone preview, the same way the app does (widgets/fit_line.dart and
 * widgets/pad_paper.dart):
 * - plFit="line" (headings): on one line, shrinking to fit down to 75% of its size; a longer heading wraps at that size.
 * - plFit="words" (reading text): the size stays (the reading level sets it), and lines wrap as usual. Only a word
 *   too long for the line shrinks the text just enough to fit it, so no word is cut or runs off the paper.
 */
@Directive({ selector: '[plFit]' })
export class FitText {
  readonly plFit = input<'line' | 'words' | ''>('line');
  private readonly el: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    let frame = 0;
    const schedule = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => this.fit());
    };
    // The box can change size (the phone grows with the window) and the words can change (the teacher types).
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    const change = typeof MutationObserver === 'undefined' ? null : new MutationObserver(schedule);
    afterNextRender(() => {
      resize?.observe(this.el);
      change?.observe(this.el, { characterData: true, childList: true, subtree: true });
      // The world's font may arrive after the first drawing: measure again then.
      void document.fonts?.ready.then(schedule);
      schedule();
    });
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(frame);
      resize?.disconnect();
      change?.disconnect();
    });
  }

  private fit(): void {
    const el = this.el;
    el.style.removeProperty('font-size');
    el.style.removeProperty('white-space');
    el.style.removeProperty('overflow-wrap');
    const base = parseFloat(getComputedStyle(el).fontSize);
    const have = el.clientWidth;
    if (!base || !have) return;
    if (this.plFit() !== 'words') {
      el.style.whiteSpace = 'nowrap';
      const need = el.scrollWidth;
      if (need <= have + 0.5) return;
      const scale = (have - 1) / need;
      if (scale >= LINE_MIN) {
        el.style.fontSize = `${base * scale}px`;
      } else {
        el.style.fontSize = `${base * LINE_MIN}px`;
        el.style.whiteSpace = 'normal';
      }
      return;
    }
    // Reading text: lines wrap as usual; only a word wider than the line makes it smaller.
    if (el.scrollWidth <= have + 0.5) return;
    el.style.fontSize = `${base * Math.max(READ_MIN, (have - 1) / el.scrollWidth)}px`;
    if (el.scrollWidth > el.clientWidth + 0.5) el.style.overflowWrap = 'anywhere';
  }
}

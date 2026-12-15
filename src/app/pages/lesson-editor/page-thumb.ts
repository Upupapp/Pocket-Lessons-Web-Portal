import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PageKind } from '../../core/lesson-parts';

/** The drawing each kind of page gets: kinds that look alike on a small page share one. */
type Drawing = 'text' | 'terms' | 'reading' | 'steps' | 'activity' | 'affirm' | 'empty';
const DRAWING: Record<PageKind, Drawing> = {
  reading: 'reading',
  song: 'reading',
  text: 'text',
  route: 'text',
  bullets: 'text',
  terms: 'terms',
  numbers: 'terms',
  steps: 'steps',
  examples: 'steps',
  activity: 'activity',
  affirm: 'affirm',
};

/**
 * A page, small: what a part of a new lesson starts with (a Text Page, Word Cards, a Reading Page …), drawn in the
 * portal's greens. `empty` is a dashed page with a plus: a lesson with no pages yet. Decorative: the label beside it
 * names the page. Its size comes from the parent (58 × 87 by default).
 */
@Component({
  selector: 'pl-page-thumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Not "empty": the portal's global .empty (the dashed empty-state box, with its padding) would squeeze the drawing.
  host: { 'aria-hidden': 'true', '[class.blank-page]': "drawing() === 'empty'" },
  template: `
    <svg viewBox="0 0 60 90" focusable="false">
      <rect x="0.5" y="0.5" width="59" height="89" rx="8" class="page" vector-effect="non-scaling-stroke" />
      @switch (drawing()) {
        @case ('text') {
          <rect x="9" y="11" width="27" height="5" rx="2.5" class="h" />
          <rect x="9" y="23" width="42" height="3" rx="1.5" class="l" />
          <rect x="9" y="30" width="37" height="3" rx="1.5" class="l" />
          <rect x="9" y="37" width="42" height="3" rx="1.5" class="l" />
          <rect x="9" y="44" width="30" height="3" rx="1.5" class="l" />
          <rect x="9" y="55" width="42" height="3" rx="1.5" class="l" />
          <rect x="9" y="62" width="36" height="3" rx="1.5" class="l" />
          <rect x="9" y="69" width="40" height="3" rx="1.5" class="l" />
        }
        @case ('terms') {
          <rect x="7" y="9" width="46" height="33" rx="5" class="soft" />
          <rect x="13" y="16" width="22" height="5" rx="2.5" class="acc" />
          <rect x="13" y="26" width="32" height="3" rx="1.5" class="l" />
          <rect x="13" y="32" width="24" height="3" rx="1.5" class="l" />
          <rect x="7" y="48" width="46" height="33" rx="5" class="soft" />
          <rect x="13" y="55" width="18" height="5" rx="2.5" class="acc" />
          <rect x="13" y="65" width="32" height="3" rx="1.5" class="l" />
          <rect x="13" y="71" width="26" height="3" rx="1.5" class="l" />
        }
        @case ('reading') {
          <rect x="7" y="8" width="46" height="36" rx="4" class="pic" />
          <path d="M7 37 L19 27 L27 33 L37 23 L53 35 V40 A4 4 0 0 1 49 44 H11 A4 4 0 0 1 7 40 Z" class="hill" />
          <circle cx="43" cy="16" r="4" class="sun" />
          <rect x="8" y="52" width="44" height="3" rx="1.5" class="l" />
          <rect x="8" y="59" width="40" height="3" rx="1.5" class="l" />
          <rect x="8" y="66" width="44" height="3" rx="1.5" class="l" />
          <rect x="8" y="73" width="28" height="3" rx="1.5" class="l" />
        }
        @case ('steps') {
          <path d="M14 16 V67" class="rule" />
          <circle cx="14" cy="16" r="4.5" class="acc" />
          <rect x="24" y="11" width="27" height="4" rx="2" class="h" />
          <rect x="24" y="18" width="20" height="3" rx="1.5" class="l" />
          <circle cx="14" cy="33" r="4.5" class="acc" />
          <rect x="24" y="28" width="27" height="4" rx="2" class="h" />
          <rect x="24" y="35" width="20" height="3" rx="1.5" class="l" />
          <circle cx="14" cy="50" r="4.5" class="acc" />
          <rect x="24" y="45" width="27" height="4" rx="2" class="h" />
          <rect x="24" y="52" width="20" height="3" rx="1.5" class="l" />
          <circle cx="14" cy="67" r="4.5" class="acc" />
          <rect x="24" y="62" width="27" height="4" rx="2" class="h" />
          <rect x="24" y="69" width="20" height="3" rx="1.5" class="l" />
        }
        @case ('activity') {
          <rect x="9" y="10" width="38" height="5" rx="2.5" class="h" />
          <rect x="9" y="19" width="28" height="3" rx="1.5" class="l" />
          <rect x="8" y="28" width="21" height="17" rx="3.5" class="box" />
          <rect x="31" y="28" width="21" height="17" rx="3.5" class="pick" />
          <path d="m37 36.5 3 3 5.5-6" class="tick" />
          <rect x="8" y="48" width="21" height="17" rx="3.5" class="box" />
          <rect x="31" y="48" width="21" height="17" rx="3.5" class="box" />
          <rect x="15" y="72" width="30" height="9" rx="4.5" class="acc" />
        }
        @case ('affirm') {
          <path d="M12 12 H48 A6 6 0 0 1 54 18 V42 A6 6 0 0 1 48 48 H26 L18 56 V48 H12 A6 6 0 0 1 6 42 V18 A6 6 0 0 1 12 12 Z" class="soft" />
          <path d="M30 38s-8-4.6-8-10.2a4.4 4.4 0 0 1 8-2.5 4.4 4.4 0 0 1 8 2.5c0 5.6-8 10.2-8 10.2z" class="acc" />
          <circle cx="15" cy="70" r="7" class="pic" />
          <rect x="26" y="66" width="26" height="3" rx="1.5" class="l" />
          <rect x="26" y="73" width="18" height="3" rx="1.5" class="l" />
        }
        @case ('empty') {
          <path d="M30 38v14M23 45h14" class="plus" />
        }
      }
    </svg>
  `,
  styles: `
    :host { display: block; flex: none; width: 58px; height: 87px; filter: drop-shadow(0 5px 7px rgba(20, 27, 24, .1)); }
    :host(.blank-page) { filter: none; }
    svg { display: block; width: 100%; height: 100%; overflow: visible; }
    .page { fill: #fff; stroke: #c3ccc6; stroke-width: 1; }
    :host(.blank-page) .page { fill: rgba(255, 255, 255, .55); stroke: #a9b5ae; stroke-dasharray: 4 3; }
    .h { fill: #a6cab6; }
    .l { fill: #e0e5e1; }
    .pic { fill: #dcebe2; }
    .hill { fill: #b5d4c2; }
    .sun { fill: #fff; }
    .acc { fill: #2f7d6e; }
    .soft { fill: #eef6f1; stroke: #cde1d5; stroke-width: 1; }
    .box { fill: #fff; stroke: #cdd5cf; stroke-width: 1; }
    .pick { fill: #e4f1e9; stroke: #2f7d6e; stroke-width: 1.3; }
    .tick { fill: none; stroke: #2f7d6e; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .rule { fill: none; stroke: #cde1d5; stroke-width: 1.6; }
    .plus { fill: none; stroke: #8a978f; stroke-width: 2.2; stroke-linecap: round; }
    @media (forced-colors: active) { .page { stroke: CanvasText; } }
  `,
})
export class PageThumb {
  readonly kind = input<PageKind | 'empty'>('text');
  readonly drawing = computed<Drawing>(() => {
    const k = this.kind();
    return k === 'empty' ? 'empty' : DRAWING[k];
  });
}

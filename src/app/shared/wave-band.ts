import { ChangeDetectionStrategy, Component, input } from '@angular/core';

let next = 0;

/**
 * The portal's green wave essence (wave-bg.ts) for a short, wide bar: the lesson editor's top bar and its ribbon.
 * The same colours (the --bg-wave-* tokens in styles.scss), drawn along the bar instead of in its corners:
 * - "ribbon": a pale mint wash, a flowing double wave with a fine line along the top edge and a small sweep into the
 *   bottom-right corner. The waves are strongest on the right, where the ribbon has room, and fade out towards the
 *   left, so the tools stay clean.
 * - "bar": on white, a light sweep in from the top-right corner, behind the bar's buttons.
 * The drawing keeps its proportions and stays anchored right, so a phone shows its right-hand part.
 *
 * Put it first inside the bar. The bar must be its own layer (position + z-index, or isolation: isolate): the band
 * sits at z-index -1, above the bar's background and behind its content. Decorative and still.
 */
@Component({
  selector: 'pl-wave-band',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[class.ribbon]': "variant() === 'ribbon'", '[class.bar]': "variant() === 'bar'" },
  template: `
    <!-- Both keep to the top edge: the ribbon's waves along it, the bar's (short and wide) in its top-right corner. -->
    <svg [attr.viewBox]="variant() === 'ribbon' ? '0 0 1440 100' : '0 0 1440 60'" preserveAspectRatio="xMaxYMin slice" focusable="false">
      <defs>
        <linearGradient [attr.id]="id + 'a'" x1="1" y1="0" x2="0.22" y2="0.7">
          <stop offset="0" style="stop-color: var(--bg-wave-1); stop-opacity: var(--bg-wave-o1)" />
          <stop offset="1" style="stop-color: var(--bg-wave-fade-1); stop-opacity: 0" />
        </linearGradient>
        <linearGradient [attr.id]="id + 'b'" x1="1" y1="0" x2="0.3" y2="1">
          <stop offset="0" style="stop-color: var(--bg-wave-2); stop-opacity: var(--bg-wave-o2)" />
          <stop offset="1" style="stop-color: var(--bg-wave-fade-2); stop-opacity: 0" />
        </linearGradient>
        <linearGradient [attr.id]="id + 'c'" x1="1" y1="0" x2="0.45" y2="1">
          <stop offset="0" style="stop-color: var(--bg-wave-3); stop-opacity: var(--bg-wave-o3)" />
          <stop offset="1" style="stop-color: var(--bg-wave-fade-1); stop-opacity: 0" />
        </linearGradient>
        <linearGradient [attr.id]="id + 'l'" x1="1" y1="0" x2="0" y2="0.4">
          <stop offset="0" style="stop-color: var(--bg-wave-4); stop-opacity: var(--bg-wave-o-line)" />
          <stop offset="1" style="stop-color: var(--bg-wave-fade-1); stop-opacity: 0" />
        </linearGradient>
      </defs>
      @if (variant() === 'ribbon') {
        <!-- Along the top edge (the drawing turned upside down and kept shallow, at most 60% of the ribbon's height):
             two waves and a fine line, deepest on the right; a small sweep in the bottom right. -->
        <g transform="translate(0 100) scale(1 -0.6)">
          <path [attr.fill]="url('c')" d="M1440,0 H1150 C1214,10 1268,14 1318,24 C1372,35 1410,50 1440,70 Z" />
        </g>
        <g transform="scale(1 0.7) translate(0 100) scale(1 -1)">
          <path [attr.fill]="url('a')" d="M0,100 V84 C140,80 260,90 420,86 C620,80 760,62 940,64 C1110,66 1220,42 1340,32 C1392,28 1420,20 1440,14 V100 Z" />
          <path [attr.fill]="url('b')" d="M0,100 V94 C180,92 340,98 540,94 C740,90 880,78 1060,80 C1210,82 1320,66 1440,56 V100 Z" />
          <path [attr.stroke]="url('l')" fill="none" stroke-width="1.5" vector-effect="non-scaling-stroke" d="M0,89 C150,85 280,94 440,90 C640,85 780,69 960,71 C1130,73 1240,48 1360,38 C1402,34 1426,28 1440,24" />
        </g>
      } @else {
        <!-- From the top-right corner: a light sweep and a fine line. -->
        <path [attr.fill]="url('a')" d="M1440,0 H1000 C1090,10 1180,16 1262,24 C1344,32 1404,44 1440,60 Z" />
        <path [attr.fill]="url('b')" d="M1440,0 H1190 C1250,8 1306,14 1352,22 C1398,30 1424,42 1440,54 Z" />
        <path [attr.stroke]="url('l')" fill="none" stroke-width="1.4" vector-effect="non-scaling-stroke" d="M920,0 C1030,12 1140,20 1240,28 C1330,35 1400,46 1440,60" />
      }
    </svg>
  `,
  styles: `
    :host { position: absolute; inset: 0; z-index: -1; display: block; overflow: hidden; pointer-events: none; }
    /* The ribbon: a light mint wash under its tools, deepest at the top, near-white at the bottom; its waves a little
       softer than the corner waves on the other pages. */
    :host(.ribbon) {
      background: linear-gradient(180deg, color-mix(in srgb, var(--bg-wave-s1) 65%, var(--surface)), color-mix(in srgb, var(--bg-wave-s2) 40%, var(--surface)));
      --bg-wave-o1: .55; --bg-wave-o2: .42; --bg-wave-o3: .5; --bg-wave-o-line: .42;
    }
    /* The top bar: lighter, on its white. */
    :host(.bar) { --bg-wave-o1: .5; --bg-wave-o2: .36; --bg-wave-o-line: .45; }
    svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    @media print { :host { display: none; } }
  `,
})
export class WaveBand {
  readonly variant = input<'ribbon' | 'bar'>('ribbon');
  /** Each copy names its own colours, so two on a page never share them. */
  readonly id = `pl-band-${++next}-`;
  url(k: string): string {
    return `url(#${this.id}${k})`;
  }
}

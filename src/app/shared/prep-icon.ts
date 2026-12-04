import { Component, input } from '@angular/core';
import { ReadyIcon } from '../core/part-timers';

/**
 * The small pictures on "Handa ka na ba?" (core/part-timers.ts readyLines), as on the phone (child_timer.dart): how
 * the child answers (the number pad, word tiles or three choices), the sound for the teacher's voice, or the notebook /
 * paper to get ready. In the world's colours; decorative (the line beside it says it in words).
 */
@Component({
  selector: 'pl-prep-icon',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      @switch (icon()) {
        @case ('pad') {
          @for (k of pad; track $index) { <rect [attr.x]="k[0]" [attr.y]="k[1]" width="5" height="5" rx="1.2" /> }
        }
        @case ('tiles') {
          <rect x="2.5" y="5" width="10" height="6.5" rx="1.6" /><rect x="14" y="5" width="7.5" height="6.5" rx="1.6" /><rect class="hl" x="5" y="13.5" width="14" height="6.5" rx="1.6" />
        }
        @case ('choices') {
          <rect x="4" y="3.5" width="16" height="4.5" rx="1.4" /><rect class="hl" x="4" y="9.75" width="16" height="4.5" rx="1.4" /><rect x="4" y="16" width="16" height="4.5" rx="1.4" />
        }
        @case ('sound') {
          <path class="fill" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path class="ln" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
        }
        @case ('notebook') {
          <rect x="6" y="3" width="13" height="18" rx="2" /><path class="hl" d="M6 3h3.2v18H6z" /><path class="ln" d="M12 8h4.5M12 11.5h4.5M12 15h3" />
        }
        @case ('sheet') {
          <path d="M6.5 3h8l4 4v14h-12z" /><path class="ln" d="M14.5 3v4h4M9 11h7M9 14.5h7M9 18h4.5" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      flex: none; display: grid; place-items: center; width: calc(var(--u, 1px) * 38); height: calc(var(--u, 1px) * 38);
      border-radius: calc(var(--u, 1px) * 12); background: var(--c-tint, #fff9ed); border: 2px solid var(--c-soft, #e3dccb);
    }
    svg { width: 72%; height: 72%; }
    rect, path { fill: #fff; stroke: var(--c-teal); stroke-width: 1.4; stroke-linejoin: round; }
    .hl { fill: var(--c-sun); }
    .ln { fill: none; stroke: var(--c-deep); stroke-width: 1.8; stroke-linecap: round; }
    .fill { fill: var(--c-deep); stroke: none; }
  `,
})
export class PrepIcon {
  readonly icon = input.required<ReadyIcon>();
  /** The number pad's nine keys. */
  readonly pad = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => [3 + (k % 3) * 6.5, 3 + Math.floor(k / 3) * 6.5]);
}

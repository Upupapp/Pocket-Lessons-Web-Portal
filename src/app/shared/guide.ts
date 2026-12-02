import { Component, computed, input } from '@angular/core';

/** The guide's poses (the pocket from the logo, approved 27 Nov 2026). */
export type GuidePose = 'wave' | 'point' | 'listen' | 'think' | 'cheer' | 'encourage' | 'comfort' | 'celebrate';

/**
 * The lesson guide, as on the phone: it waves at the start, points while the child reads and listens while the
 * teacher's voice plays, thinks with the child, cheers a right answer, encourages a second try, comforts after a
 * miss and celebrates the end. A slow bob while it waits, a soft change between poses and a hop for good news.
 * Decorative: screen readers skip it. With reduced motion it just changes pose.
 */
@Component({
  selector: 'pl-guide',
  template: `
    @for (p of [pose()]; track p) {
      <span class="g" [class.hop]="hop()" [style.--h]="height() || size() + 'px'">
        <img [src]="'guide/' + p + '.webp'" alt="" [attr.height]="size()" draggable="false" />
      </span>
    }
  `,
  styles: `
    :host { display: inline-grid; place-items: end center; pointer-events: none; }
    .g { display: block; height: var(--h); animation: g-in .28s cubic-bezier(.2, .9, .3, 1.2) both, g-bob 2.6s ease-in-out .3s infinite; transform-origin: 50% 100%; }
    .g.hop { animation: g-in .28s cubic-bezier(.2, .9, .3, 1.2) both, g-hop .7s ease-out .1s 2, g-bob 2.6s ease-in-out 1.6s infinite; }
    img { display: block; height: 100%; width: auto; filter: drop-shadow(0 6px 6px rgba(22, 60, 59, .18)); user-select: none; }
    @keyframes g-in { from { opacity: 0; transform: scale(.92) translateY(4px); } to { opacity: 1; transform: none; } }
    @keyframes g-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4%); } }
    @keyframes g-hop { 0% { transform: translateY(0) scale(1, 1); } 25% { transform: translateY(0) scale(1.04, .94); } 55% { transform: translateY(-14%) scale(.98, 1.03); } 100% { transform: translateY(0) scale(1, 1); } }
    @media (prefers-reduced-motion: reduce) { .g, .g.hop { animation: none; } }
  `,
  host: { 'aria-hidden': 'true' },
})
export class Guide {
  readonly pose = input<GuidePose>('wave');
  /** Height in px. */
  readonly size = input(96);
  /** Height as a CSS length instead (on the drawn phone: phone points, so the guide scales with the phone). */
  readonly height = input('');
  /** It hops for good news (a guide that has its moment after SURIIN leaves that to the moment: guide-moment.ts). */
  readonly hops = input(true);
  readonly hop = computed(() => this.hops() && (this.pose() === 'cheer' || this.pose() === 'celebrate'));
}

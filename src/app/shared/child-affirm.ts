import { Component, computed, input } from '@angular/core';
import { affirmDecor, affirmPose, affirmSizes } from '../core/affirm';
import { AffirmBlock } from '../core/models';
import { subjectIcon } from '../core/subjects';
import { Guide } from './guide';

/** A four-point sparkle, 24 × 24. */
const SPARK = 'M12 0C12.9 7.2 16.8 11.1 24 12C16.8 12.9 12.9 16.8 12 24C11.1 16.8 7.2 12.9 0 12C7.2 11.1 11.1 7.2 12 0Z';

/**
 * An Affirmation page as the child sees it (the same screen on the phone: lib/screens/child_affirm.dart): the teacher's
 * heading and message in a white speech bubble from the guide, the closing line with a star beside the guide, and the
 * guide standing below in the pose the teacher chose. Dressed in the lesson's world: its colours, a highlighter stroke
 * in the world's highlight colour under the heading, three of the world's 3D pictures stuck on the bubble's corners,
 * soft glows and sparkles. Lives inside the preview phone and reads its colours (--c-teal, --c-sun, --c-sun-d,
 * --c-deep, --c-soft, --c-pop) and size (--u).
 */
@Component({
  selector: 'pl-child-affirm',
  imports: [Guide],
  template: `
    @let z = sizes();
    <div class="af" [style.--af-h]="z.head" [style.--af-m]="z.msg" [style.--af-c]="z.close">
      <span class="glow g1" aria-hidden="true"></span>
      <span class="glow g2" aria-hidden="true"></span>
      @for (d of dots; track $index) { <i class="dot" [class]="'dot d' + $index" aria-hidden="true"></i> }
      <div class="stage" role="status">
        <div class="bubble-wrap">
          @for (src of decor(); track $index) { <img class="deco" [class]="'deco k' + $index" [src]="src" alt="" aria-hidden="true" /> }
          <svg class="spark s0" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="spark" /></svg>
          <svg class="spark s1" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="spark" /></svg>
          <div class="bubble">
            @if (title(); as t) { <h3 class="head"><span class="mark">{{ t }}</span></h3> }
            @if (text(); as m) {
              <p class="msg">{{ m }}</p>
            } @else if (!title()) {
              <p class="msg empty">Wala pang mensahe sa pahinang ito.</p>
            }
          </div>
          <svg class="tail" viewBox="0 0 46 38" aria-hidden="true"><path d="M0 0H46L35.6 34.4Q34 38 31.8 34.9Z" /></svg>
        </div>
        <div class="ground">
          <p class="close">
            @if (closing(); as c) {
              {{ c }}<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8l3.05 6.2 6.85 1-4.95 4.8 1.17 6.8L12 17.4l-6.12 3.2 1.17-6.8L2.1 9l6.85-1z" /></svg>
            }
          </p>
          <div class="guide">
            <svg class="spark s2" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="spark" /></svg>
            <i class="floor" aria-hidden="true"></i>
            <pl-guide [pose]="pose()" [size]="176" height="calc(var(--u) * 176)" />
          </div>
        </div>
      </div>
    </div>
  `,
  styles: `
    :host { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .af {
      position: relative; isolation: isolate; flex: 1; min-height: 0; display: flex; flex-direction: column; overflow-x: hidden; overflow-y: auto;
      scrollbar-width: none; padding: calc(var(--u) * 34) calc(var(--u) * 20) calc(var(--u) * 4);
    }
    .af::-webkit-scrollbar { display: none; }
    .stage { margin: auto 0; display: grid; gap: calc(var(--u) * 4); }

    /* The world's light: a warm glow where the guide stands, a soft one behind the bubble, and a little confetti. */
    .glow { position: absolute; z-index: -1; border-radius: 50%; pointer-events: none; aspect-ratio: 1; }
    .g1 { width: 82%; right: -24%; bottom: -10%; background: radial-gradient(closest-side, color-mix(in srgb, var(--c-sun) 85%, transparent), transparent); }
    .g2 { width: 78%; left: -28%; top: -6%; background: radial-gradient(closest-side, color-mix(in srgb, var(--c-soft, #fff) 95%, transparent), transparent); }
    .dot { position: absolute; z-index: -1; border-radius: 50%; pointer-events: none; }
    .d0 { width: calc(var(--u) * 9); height: calc(var(--u) * 9); left: 8%; top: calc(var(--u) * 10); background: var(--c-teal); opacity: .35; }
    .d1 { width: calc(var(--u) * 7); height: calc(var(--u) * 7); right: 30%; top: calc(var(--u) * 8); background: var(--c-pop, var(--c-teal)); opacity: .45; }
    .d2 { width: calc(var(--u) * 11); height: calc(var(--u) * 11); left: 5%; bottom: 30%; background: var(--c-sun-d, var(--c-sun)); opacity: .55; }
    .d3 { width: calc(var(--u) * 6); height: calc(var(--u) * 6); right: 6%; top: 46%; background: var(--c-teal); opacity: .3; }

    /* The speech bubble: white, round, its tail pointing down at the guide; one soft shadow around both. */
    .bubble-wrap { position: relative; filter: drop-shadow(0 calc(var(--u) * 10) calc(var(--u) * 14) color-mix(in srgb, var(--c-deep) 16%, transparent)); }
    .bubble {
      position: relative; z-index: 1; display: grid; gap: calc(var(--u) * 12); text-align: center; background: #fff;
      border-radius: calc(var(--u) * 32); padding: calc(var(--u) * 32) calc(var(--u) * 22) calc(var(--u) * 30);
    }
    .tail { position: absolute; z-index: 1; right: 22%; top: calc(100% - 1px); width: calc(var(--u) * 46); height: calc(var(--u) * 38); fill: #fff; }
    /* Sizes from affirmSizes (core/affirm.ts): the length of each text and the page's text size. */
    .head { margin: 0; font: 700 calc(var(--u) * var(--af-h, 36)) / 1.15 var(--c-title); color: var(--c-deep); text-wrap: balance; overflow-wrap: anywhere; }
    /* A highlighter stroke in the world's highlight colour under the heading, line by line. */
    .mark {
      padding: 0 calc(var(--u) * 6); border-radius: calc(var(--u) * 8); -webkit-box-decoration-break: clone; box-decoration-break: clone;
      background: linear-gradient(transparent 58%, color-mix(in srgb, var(--c-sun) 92%, transparent) 58%, color-mix(in srgb, var(--c-sun) 92%, transparent) 90%, transparent 90%);
    }
    .msg { margin: 0; font: 700 calc(var(--u) * var(--af-m, 19)) / 1.45 var(--c-title); color: var(--ink, #1d2622); text-wrap: balance; white-space: pre-line; overflow-wrap: anywhere; }
    .msg.empty { font-weight: 400; color: color-mix(in srgb, var(--c-deep) 55%, #fff); }

    /* The world's 3D pictures, stuck on the bubble's corners, floating gently. */
    .deco { position: absolute; z-index: 2; height: auto; pointer-events: none; filter: drop-shadow(0 calc(var(--u) * 3) calc(var(--u) * 3) rgba(30, 40, 35, .18)); }
    .k0 { width: calc(var(--u) * 52); left: calc(var(--u) * -10); top: calc(var(--u) * -30); rotate: -14deg; }
    .k1 { width: calc(var(--u) * 44); right: calc(var(--u) * -8); top: calc(var(--u) * -32); rotate: 12deg; }
    .k2 { width: calc(var(--u) * 34); left: calc(var(--u) * -14); bottom: calc(var(--u) * 12); rotate: 9deg; }
    .spark { position: absolute; z-index: 2; pointer-events: none; }
    .s0 { width: calc(var(--u) * 17); left: 30%; top: calc(var(--u) * -24); fill: var(--c-sun-d, var(--c-sun)); }
    .s1 { width: calc(var(--u) * 12); right: 9%; bottom: calc(var(--u) * -20); fill: var(--c-teal); }
    .s2 { width: calc(var(--u) * 18); right: 4%; top: calc(var(--u) * 26); fill: var(--c-pop, var(--c-teal)); }

    /* Below the bubble: the closing line with a star on the left, the guide on the right. */
    .ground { display: flex; align-items: center; gap: calc(var(--u) * 8); margin-top: calc(var(--u) * 18); }
    .close { flex: 1; min-width: 0; margin: 0; font: 700 calc(var(--u) * var(--af-c, 25)) / 1.25 var(--c-title); color: var(--c-deep); text-wrap: balance; overflow-wrap: anywhere; }
    .star {
      display: inline-block; width: 1.12em; height: 1.12em; margin-left: .24em; vertical-align: -.16em;
      fill: var(--c-teal); filter: drop-shadow(0 calc(var(--u) * 2) calc(var(--u) * 2) rgba(30, 40, 35, .16));
    }
    .guide { position: relative; flex: none; width: 46%; display: grid; justify-items: center; }
    .floor {
      position: absolute; z-index: -1; left: 10%; right: 10%; bottom: calc(var(--u) * -6); height: calc(var(--u) * 18); border-radius: 50%;
      background: radial-gradient(closest-side, color-mix(in srgb, var(--c-deep) 30%, transparent), transparent);
    }

    /* Coming in: the bubble pops out towards the guide, the words rise in turn, the guide steps in; then the pictures
       float and the sparkles twinkle. Still when the child's device asks for less motion. */
    @media (prefers-reduced-motion: no-preference) {
      .bubble-wrap { transform-origin: 72% 100%; animation: af-pop .55s cubic-bezier(.2, .9, .3, 1.25) both; }
      .head { animation: af-up .45s .18s cubic-bezier(.2, .8, .2, 1) both; }
      .msg { animation: af-up .45s .3s cubic-bezier(.2, .8, .2, 1) both; }
      .close { animation: af-up .45s .5s cubic-bezier(.2, .8, .2, 1) both; }
      .guide { animation: af-guide .6s .08s cubic-bezier(.2, .9, .3, 1.15) both; }
      .deco { animation: af-in .5s .35s cubic-bezier(.2, .9, .3, 1.3) both, af-float 4.6s ease-in-out 1s infinite; }
      .k1 { animation-delay: .45s, 1.6s; }
      .k2 { animation-delay: .55s, 2.2s; }
      .spark { animation: af-twinkle 2.4s ease-in-out .6s infinite both; }
      .s1 { animation-delay: 1.4s; }
      .s2 { animation-delay: 2s; }
    }
    @keyframes af-pop { from { opacity: 0; transform: scale(.8) translateY(calc(var(--u) * 12)); } }
    @keyframes af-up { from { opacity: 0; transform: translateY(calc(var(--u) * 10)); } }
    @keyframes af-guide { from { opacity: 0; transform: translateX(calc(var(--u) * 34)); } }
    @keyframes af-in { from { opacity: 0; scale: .4; } }
    @keyframes af-float { 0%, 100% { translate: 0 0; } 50% { translate: 0 calc(var(--u) * -6); } }
    @keyframes af-twinkle { 0%, 100% { opacity: .3; scale: .65; } 50% { opacity: 1; scale: 1; } }
  `,
})
export class ChildAffirm {
  readonly block = input.required<AffirmBlock>();
  /** The lesson world's six 3D pictures (subjects.ts): three of them decorate the bubble. */
  readonly icons = input<readonly string[]>([]);
  /** The page's ID: which three pictures (the phone picks the same ones). */
  readonly seed = input('');
  /** The page's text size in percent (core/text-size.ts): the words get smaller together. */
  readonly scale = input(100);
  readonly sizes = computed(() => affirmSizes(this.block(), this.scale()));

  readonly spark = SPARK;
  readonly dots = [0, 1, 2, 3];
  readonly title = computed(() => this.block().title?.trim() || '');
  readonly text = computed(() => this.block().text.trim());
  readonly closing = computed(() => this.block().closing?.trim() || '');
  readonly pose = computed(() => affirmPose(this.block()));
  readonly decor = computed(() => affirmDecor(this.icons(), this.seed()).map(subjectIcon));
}

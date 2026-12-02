import { Component, ElementRef, afterNextRender, computed, input, viewChild, viewChildren } from '@angular/core';
import type { GuidePose } from './guide';

/**
 * The guide's moment after the child's answer is checked, as on the phone (agreed 28 Nov 2026; the phone's
 * guide_moment.dart has the same timeline): a right answer sends the guide to the middle of the screen, growing and
 * cheering with sparkles, and it glides back; three right first tries in a row, the same bigger; a first wrong answer,
 * a small step out of its corner to encourage (never over the picture); the second miss, a gentle comfort where it
 * stands. Taps wait while it plays (ChildSet), and what comes next shows when it ends.
 */
export type MomentKind = 'right' | 'streak' | 'retry' | 'reveal';

/** The ways the guide cheers in the middle of the screen; a different one from the last each time. */
export type CheerMove = 'hop' | 'boing' | 'dance';

/** How long each moment lasts; taps wait just as long, with reduced motion too. */
export const MOMENT_MS: Record<MomentKind, number> = { right: 1050, streak: 1500, retry: 700, reveal: 850 };

export interface MomentPlan {
  kind: MomentKind;
  from: GuidePose;
  to: GuidePose;
  move: CheerMove;
  seed: number;
  /** The guide's picture at home (its usual size), in the activity's own space (px). */
  pic: { x: number; y: number; w: number; h: number };
  /** The middle of the phone's screen, and the screen's height (px). */
  middle: { x: number; y: number };
  screenH: number;
  /** One phone point in px (the phone drawing scales). */
  unit: number;
  /** The guide at home is in sight (not scrolled away); if not, the guide fades in and out at the top corner. */
  seen: boolean;
}

/** One frame: the middle of the guide's picture, its size (× its usual size), its lean (rad) and squash (above 0) or
 * stretch (below 0) on its feet, how much of it shows, the light behind it and the two bursts of sparkles (0 to 1). */
export interface MomentFrame {
  x: number;
  y: number;
  k: number;
  tilt: number;
  squash: number;
  alpha: number;
  glow: number;
  burst: number;
  burst2: number;
}

/** A cubic Bézier easing, solved like Flutter's Cubic (so the curves match the phone). */
function cubic(a: number, b: number, c: number, d: number): (x: number) => number {
  const at = (p1: number, p2: number, m: number) => 3 * p1 * (1 - m) * (1 - m) * m + 3 * p2 * (1 - m) * m * m + m * m * m;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 26; i++) {
      const m = (lo + hi) / 2;
      if (at(a, c, m) < x) lo = m;
      else hi = m;
    }
    return at(b, d, (lo + hi) / 2);
  };
}
const easeOutCubic = cubic(0.215, 0.61, 0.355, 1);
const easeInOutCubic = cubic(0.645, 0.045, 0.355, 1);
const easeOutBack = cubic(0.175, 0.885, 0.32, 1.275);
const easeIn = cubic(0.42, 0, 1, 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const span = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const { sin, PI, abs, max, min, hypot } = Math;

/** The moment at time t (0 to 1). */
export function momentFrame(p: MomentPlan, t: number): MomentFrame {
  const { pic, middle } = p;
  const h = pic.h;
  const hx = pic.x + pic.w / 2;
  const hy = pic.y + pic.h / 2;
  const alpha = p.seen ? 1 : span(t, 0, 0.12) * (1 - span(t, 0.88, 1));
  const frame = (x: number, y: number, k: number, tilt = 0, squash = 0, glow = 0, burst = 0, burst2 = 0): MomentFrame => ({ x, y, k, tilt, squash, alpha, glow, burst, burst2 });
  if (p.kind === 'right' || p.kind === 'streak') {
    const big = p.kind === 'streak';
    const out = big ? 0.22 : 0.28;
    const back = big ? 0.78 : 0.74;
    // As tall as about a fifth of the screen (a little more for three in a row).
    const top = min(big ? 220 : 175, max(big ? 150 : 120, (big ? 0.28 : 0.22) * (p.screenH / p.unit))) * p.unit / h;
    const glow = span(t, out - 0.1, out) * (1 - span(t, back - 0.04, back + 0.1));
    const burst = span(t, out - 0.03, out + (big ? 0.34 : 0.44));
    const burst2 = big ? span(t, out + 0.26, out + 0.62) : 0;
    if (t < out) {
      // A leap: up out of the corner, then down into the middle, growing.
      const u = t / out;
      const e = easeOutCubic(u);
      const ax = (hx + middle.x) / 2;
      const ay = min(hy, middle.y) - 0.16 * hypot(middle.x - hx, middle.y - hy);
      const x = (1 - e) * (1 - e) * hx + 2 * (1 - e) * e * ax + e * e * middle.x;
      const y = (1 - e) * (1 - e) * hy + 2 * (1 - e) * e * ay + e * e * middle.y;
      return frame(x, y, lerp(1, top, easeOutBack(u)), 0, 0, glow, burst, burst2);
    }
    if (t < back) {
      const u = (t - out) / (back - out);
      let lift = 0;
      let tilt = 0;
      let squash = 0;
      if (big) {
        // Three happy hops with a sway.
        lift = 0.12 * sin(((u * 3) % 1) * PI);
        tilt = 0.09 * sin(u * 3 * PI);
      } else if (p.move === 'hop') {
        lift = 0.14 * sin(((u * 2) % 1) * PI);
      } else if (p.move === 'boing') {
        // Two springy bounces on the spot.
        const w = sin(u * 4 * PI) * (1 - 0.4 * u);
        squash = 0.12 * w;
        lift = 0.08 * max(0, -w);
      } else {
        // A happy sway: left, right, left, settling.
        tilt = 0.19 * sin(u * 3 * PI) * (1 - 0.3 * u);
        lift = 0.05 * abs(sin(u * 3 * PI));
      }
      return frame(middle.x, middle.y - lift * h * top, top, tilt, squash, glow, burst, burst2);
    }
    // Gliding back home.
    const u = easeInOutCubic((t - back) / (1 - back));
    return frame(lerp(middle.x, hx, u), lerp(middle.y, hy, u), lerp(top, 1, u), 0, 0, glow, burst, burst2);
  }
  const footY = pic.y + pic.h;
  if (p.kind === 'retry') {
    // Out of the corner towards the middle, staying beside the question (it grows upwards, off the picture).
    const out = 0.3;
    const back = 0.7;
    const top = 1.5;
    const tx = lerp(hx, middle.x, 0.45);
    const glow = 0.75 * span(t, 0.1, out) * (1 - span(t, back - 0.05, back + 0.15));
    let fx = tx;
    let fy = footY;
    let k = top;
    let tilt = 0;
    if (t < out) {
      const u = t / out;
      fx = lerp(hx, tx, easeOutCubic(u));
      fy = footY - 0.18 * h * sin(u * PI);
      k = lerp(1, top, easeOutBack(u));
    } else if (t < back) {
      // A nod: leaning in twice.
      const u = (t - out) / (back - out);
      tilt = (tx < hx ? -1 : 1) * 0.11 * abs(sin(u * 2 * PI)) * (1 - 0.3 * u);
    } else {
      const u = easeInOutCubic((t - back) / (1 - back));
      fx = lerp(tx, hx, u);
      k = lerp(top, 1, u);
    }
    return frame(fx, fy - (h * k) / 2, k, tilt, 0, glow);
  }
  // The second miss: where it stands, a little bigger, one slow rock, and back.
  const out = 0.3;
  const back = 0.72;
  const top = 1.32;
  let k = top;
  let tilt = 0;
  if (t < out) k = lerp(1, top, easeOutCubic(t / out));
  else if (t < back) {
    const u = (t - out) / (back - out);
    tilt = 0.07 * sin(u * 2 * PI);
    k = top * (1 + 0.03 * sin(u * PI));
  } else k = lerp(top, 1, easeInOutCubic((t - back) / (1 - back)));
  return frame(hx, footY - (h * k) / 2, k, tilt);
}

/** A cheer move different from the last one. */
export function nextMove(last: CheerMove): CheerMove {
  const moves = (['hop', 'boing', 'dance'] as const).filter((m) => m !== last);
  return moves[Math.floor(Math.random() * moves.length)];
}

/**
 * Where the guide stands (its picture), the middle of the phone's screen, the screen's height and one phone point, in
 * the stage's own space (px; the phone drawing may be scaled). The stage is the positioned element the moment is drawn
 * in; a guide scrolled out of sight is stood in for at the stage's top right corner.
 */
export function momentPlace(stage: HTMLElement, guide: Element | null, scroller: Element | null, screen: Element | null): Pick<MomentPlan, 'pic' | 'middle' | 'screenH' | 'unit' | 'seen'> {
  const r = stage.getBoundingClientRect();
  const scale = stage.offsetWidth && r.width ? r.width / stage.offsetWidth : 1;
  const x = (cx: number) => (cx - r.left) / scale;
  const y = (cy: number) => (cy - r.top) / scale;
  const sr = (screen ?? stage).getBoundingClientRect();
  const screenH = sr.height / scale || 738;
  const unit = screen ? screenH / 738 : 1;
  const g = guide?.getBoundingClientRect();
  const b = scroller?.getBoundingClientRect();
  const h = g?.height ? g.height / scale : 58 * unit;
  const w = h * 0.82;
  const seen = !!g?.height && (!b || (g.top >= b.top - 1 && g.bottom <= b.bottom + 1));
  const pic = seen && g ? { x: x(g.left + g.width / 2) - w / 2, y: y(g.top), w, h } : { x: r.width / scale - 12 * unit - w, y: 8 * unit, w, h };
  return { pic, middle: { x: x(sr.left + sr.width / 2), y: y(sr.top + sr.height / 2) }, screenH, unit, seen };
}

/** The guide's transform for a frame (a box of its usual size at the top left): grown about its middle, squashed on its
 * feet, leaning about its middle, and moved into place. */
export function guideTransform(p: MomentPlan, f: MomentFrame): string {
  const hk = p.pic.h * f.k;
  return (
    `translate(${f.x - p.pic.w / 2}px, ${f.y - p.pic.h / 2}px) rotate(${f.tilt}rad) translateY(${hk / 2}px) ` +
    `scale(${1 + f.squash}, ${1 - f.squash}) translateY(${-hk / 2}px) scale(${f.k})`
  );
}

interface Spark {
  angle: number;
  far: number;
  wait: number;
  size: number;
  dot: boolean;
  color: string;
  second: boolean;
}

/** A small seeded random (the same sparkles for the same moment). */
function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SPARK_COLOURS = ['#f6cc59', 'var(--c-teal)', '#e9806f', '#8cc7e8'];

@Component({
  selector: 'pl-guide-moment',
  template: `
    @let p = plan();
    <div #glow class="glow" [class.soft]="p.kind === 'retry'" [style.width.px]="glowD()" [style.height.px]="glowD()"></div>
    @for (s of sparks(); track $index) {
      <svg #spark class="spark" viewBox="-1 -1 2 2" [style.width.px]="s.size * 2" [style.height.px]="s.size * 2" [style.color]="s.color">
        @if (s.dot) { <circle r=".32" fill="currentColor" /> } @else { <path d="M0-1Q.14-.14 1 0Q.14.14 0 1Q-.14.14-1 0Q-.14-.14 0-1Z" fill="currentColor" /> }
      </svg>
    }
    <div #guide class="guide" [attr.data-pose]="p.to" [style.width.px]="p.pic.w" [style.height.px]="p.pic.h" [style.transform]="start()">
      @if (p.from !== p.to) { <img #was [src]="'guide/' + p.from + '.webp'" alt="" draggable="false" /> }
      <img #now [src]="'guide/' + p.to + '.webp'" alt="" draggable="false" />
    </div>
  `,
  styles: `
    :host { position: absolute; inset: 0; z-index: 30; pointer-events: none; overflow: visible; }
    .guide, .glow, .spark { position: absolute; left: 0; top: 0; transform-origin: 50% 50%; }
    .guide img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; object-position: 50% 100%; filter: drop-shadow(0 6px 6px rgba(22, 60, 59, .18)); user-select: none; }
    .glow { border-radius: 50%; opacity: 0; background: radial-gradient(circle closest-side, color-mix(in srgb, var(--c-sun, #f6cc59) 95%, transparent), color-mix(in srgb, var(--c-sun, #f6cc59) 50%, transparent) 55%, transparent); }
    .glow.soft { background: radial-gradient(circle closest-side, rgba(253, 240, 200, .95), rgba(253, 240, 200, .5) 55%, transparent); }
    .spark { opacity: 0; overflow: visible; }
  `,
  host: { 'aria-hidden': 'true' },
})
export class GuideMoment {
  readonly plan = input.required<MomentPlan>();

  private readonly guide = viewChild.required<ElementRef<HTMLElement>>('guide');
  private readonly glow = viewChild.required<ElementRef<HTMLElement>>('glow');
  private readonly was = viewChild<ElementRef<HTMLElement>>('was');
  private readonly now = viewChild.required<ElementRef<HTMLElement>>('now');
  private readonly sparkEls = viewChildren<ElementRef<SVGElement>>('spark');

  /** Where the guide is before the first frame plays (at home). */
  readonly start = computed(() => guideTransform(this.plan(), momentFrame(this.plan(), 0)));
  /** The light's size at the guide's usual size (it grows with the guide). */
  readonly glowD = computed(() => this.plan().pic.h * 1.32);
  /** The sparkles of a cheer: one burst, two for three in a row. */
  readonly sparks = computed<Spark[]>(() => {
    const p = this.plan();
    if (p.kind !== 'right' && p.kind !== 'streak') return [];
    const count = p.kind === 'streak' ? 16 : 11;
    const out: Spark[] = [];
    for (const second of p.kind === 'streak' ? [false, true] : [false]) {
      const r = seeded(p.seed + (second ? 7 : 0));
      const turn = second ? PI / count : 0;
      for (let i = 0; i < count; i++) {
        const angle = turn + (2 * PI * i) / count + (r() - 0.5) * 0.45;
        const far = 0.8 + r() * 0.45;
        const wait = r() * 0.16;
        const size = (7 + r() * 7) * p.unit;
        out.push({ angle, far, wait, size, dot: i % 3 === 2, color: SPARK_COLOURS[i % SPARK_COLOURS.length], second });
      }
    }
    return out;
  });

  constructor() {
    afterNextRender(() => this.play());
  }

  /** Plays the moment with the Web Animations API, sampled from the same timeline as the phone. */
  private play(): void {
    const g = this.guide().nativeElement;
    if (typeof g.animate !== 'function') return;
    const p = this.plan();
    const ms = MOMENT_MS[p.kind];
    const steps = 48;
    const frames = Array.from({ length: steps + 1 }, (_, i) => momentFrame(p, i / steps));
    const timing: KeyframeAnimationOptions = { duration: ms, fill: 'both', easing: 'linear' };
    g.animate(frames.map((f, i) => ({ offset: i / steps, transform: guideTransform(p, f), opacity: f.alpha })), timing);
    const d = this.glowD();
    this.glow().nativeElement.animate(
      frames.map((f, i) => ({ offset: i / steps, transform: `translate(${f.x - d / 2}px, ${f.y - d / 2}px) scale(${f.k})`, opacity: f.glow * f.alpha })),
      timing,
    );
    // The new pose comes in over the old one at the start, as when the guide changes pose in its place.
    const fade: KeyframeAnimationOptions = { duration: 110, fill: 'both' };
    this.was()?.nativeElement.animate([{ opacity: 1 }, { opacity: 0 }], fade);
    if (this.was()) this.now().nativeElement.animate([{ opacity: 0 }, { opacity: 1 }], fade);
    this.burst(p, ms);
  }

  /** Each sparkle flies out from the middle, turning, growing then shrinking, and fades. */
  private burst(p: MomentPlan, ms: number): void {
    const big = p.kind === 'streak';
    const out = big ? 0.22 : 0.28;
    const reach = p.pic.h * momentFrame(p, out + 0.1).k * 0.95;
    const els = this.sparkEls();
    this.sparks().forEach((s, i) => {
      const el = els[i]?.nativeElement;
      if (!el) return;
      const [t0, t1] = s.second ? [out + 0.26, out + 0.62] : [out - 0.03, out + (big ? 0.34 : 0.44)];
      const begin = t0 + s.wait * (t1 - t0);
      const n = 10;
      const keys = Array.from({ length: n + 1 }, (_, j) => {
        const q = j / n;
        const dist = lerp(reach * 0.32, reach * s.far, easeOutCubic(q));
        const x = p.middle.x + Math.cos(s.angle) * dist;
        const y = p.middle.y + Math.sin(s.angle) * dist;
        const grow = min(1, max(0, sin(PI * min(1, q * 1.4))));
        const k = q < 0.35 ? grow : 1 - 0.4 * (q - 0.35);
        return { offset: q, opacity: 1 - easeIn(q), transform: `translate(${x - s.size}px, ${y - s.size}px) rotate(${s.angle + q * 1.8}rad) scale(${k})` };
      });
      el.animate(keys, { duration: (t1 - begin) * ms, delay: begin * ms, fill: 'both', easing: 'linear' });
    });
  }
}

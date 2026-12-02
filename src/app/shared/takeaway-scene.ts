import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';

/** What flies away (the rest walk off to the side), as on the phone. */
const FLYERS = new Set(['bird', 'butterfly', 'balloon', 'kite']);
/** The story on the phone: 2.2 s, a pause (36 %), then the leaving ones go one after another, each in 45 % of it. */
const STORY = 2200;

/**
 * Take-Away Stories in the teacher's preview, told as the child's phone tells them (child_numbers.dart,
 * _TakeAwayScene): the objects on a branch or shelf, one row of up to 9; after a short pause some leave (they fly or
 * walk away) and a faint outline stays where each one was, so "9, take away 3" stays in sight. Once the story has been
 * told an "Ulitin" chip shows that the picture plays it again (a click or Enter). After a wrong first answer ([hint])
 * it is told once more, slowly: the ones that left come back, go one at a time counted away (−1, −2, …), then the ones
 * that stay are counted (1, 2, …) and keep their numbers. Now and then one of those that stay gives a small hop.
 * With reduce motion nothing moves: the leaving ones go in place, and nobody hops.
 */
@Component({
  selector: 'pl-takeaway-scene',
  template: `
    <!-- Keyed by the story's run: playing it again draws it afresh, so its animations start over. -->
    @for (r of [run()]; track r) {
      <div
        class="ta"
        [class.slow]="hinted()"
        [style.--per]="perRow()"
        role="button"
        tabindex="0"
        aria-label="Ipakita ulit ang kuwento"
        (click)="replay()"
        (keydown.enter)="replay()"
        (keydown.space)="$event.preventDefault(); replay()"
      >
        @for (row of rows(); track $index) {
          <div class="shelf-row">
            <i class="shelf" aria-hidden="true"></i>
            <div class="row">
              @for (o of row; track o) {
                @let j = o - stay();
                <span class="slot" [class.hop]="hopper() === o" [style.--start.ms]="leaveAt(j)" [style.--cstart.ms]="countAt(o)">
                  @if (j >= 0) {
                    <img class="ghost" [src]="src()" alt="" />
                    <img class="o away" [class.fly]="fly()" [src]="src()" alt="" />
                    @if (hinted()) { <b class="minus">−{{ j + 1 }}</b> }
                  } @else {
                    <span class="lift">
                      <img class="o" [src]="src()" alt="" />
                      @if (hinted()) { <b class="count">{{ o + 1 }}</b> }
                    </span>
                  }
                </span>
              }
            </div>
          </div>
        }
        <span class="chip" [style.--end.ms]="hinted() ? plan().end : story" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4.5v4h4" /></svg>
          Ulitin
        </span>
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .ta {
      position: relative; display: grid; gap: calc(var(--u) * 14); padding: calc(var(--u) * 34) calc(var(--u) * 10) calc(var(--u) * 16);
      border-radius: calc(var(--u) * 20); background: linear-gradient(180deg, #fff 0%, var(--c-tint, #fff9ed) 100%);
      border: 2px solid var(--c-soft, var(--line)); cursor: pointer; overflow: hidden; /* they fly out of the picture, as on the phone */
    }
    .ta:focus-visible { outline: 3px solid var(--c-deep, var(--teal)); outline-offset: 2px; }
    /* A wooden shelf (a branch for birds) under each row, as on the phone. */
    .shelf-row { position: relative; }
    .shelf {
      position: absolute; left: calc(var(--u) * -10); right: calc(var(--u) * -10); bottom: calc(var(--u) * -4); height: calc(var(--u) * 9);
      border-radius: calc(var(--u) * 5); background: linear-gradient(180deg, #9a6a3a, #74481f);
    }
    .row { position: relative; display: flex; justify-content: center; }
    /* Each object: up to 44 phone points, with 3 on either side (one row of up to 9). */
    .slot {
      position: relative; flex: none; width: min(calc(var(--u) * 44), calc(100% / var(--per) - var(--u) * 6)); aspect-ratio: 1;
      margin: 0 calc(var(--u) * 3); container-type: inline-size;
    }
    .slot img, .lift { position: absolute; inset: 0; width: 100%; height: 100%; }
    .slot img { object-fit: contain; }
    .ghost { filter: grayscale(1); opacity: 0; animation: ta-ghost-in .99s ease-in var(--start) forwards; }
    .o.away { animation: ta-walk .99s ease-in var(--start) forwards; }
    .o.away.fly { animation-name: ta-fly; }
    /* The slow story: those that left come back, then go one at a time, counted away. */
    .slow .ghost { animation: ta-ghost-out .5s ease-out both, ta-ghost-in .9s ease-in var(--start) forwards; }
    .slow .o.away { animation: ta-back-walk .5s ease-out both, ta-walk .9s ease-in var(--start) forwards; }
    .slow .o.away.fly { animation-name: ta-back-fly, ta-fly; }
    .minus {
      position: absolute; left: 50%; bottom: 104%; height: 55%; padding: 0 14%; display: grid; place-items: center; white-space: nowrap;
      border-radius: 999px; background: #d5553f; border: 2px solid #fff; color: #fff; font: 700 34cqw/1 var(--c-title, var(--font));
      opacity: 0; transform: translateX(-50%); animation: ta-minus .9s ease-out var(--start) forwards;
    }
    .count {
      position: absolute; top: -14%; right: -14%; width: 46%; aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%;
      background: var(--c-deep, var(--teal)); border: 2px solid #fff; color: #fff; font: 700 28cqw/1 var(--c-title, var(--font));
      transform: scale(0); animation: ta-count .22s cubic-bezier(.34, 1.56, .64, 1) var(--cstart) forwards;
    }
    /* Now and then one of those that stay hops (with its number). */
    .slot.hop .lift { animation: ta-hop .46s ease-in-out; }
    .chip {
      position: absolute; top: calc(var(--u) * 6); right: calc(var(--u) * 8); display: inline-flex; align-items: center; gap: calc(var(--u) * 3);
      padding: calc(var(--u) * 4) calc(var(--u) * 11) calc(var(--u) * 4) calc(var(--u) * 8); border-radius: 999px; background: rgba(255, 255, 255, .94);
      border: 2px solid var(--c-soft, var(--line)); color: var(--c-deep, var(--teal)); font: 700 calc(var(--u) * 13) / 1 var(--font);
      opacity: 0; animation: ta-chip .25s ease var(--end) forwards; pointer-events: none;
    }
    .chip svg { width: calc(var(--u) * 16); height: calc(var(--u) * 16); }
    .chip path { fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }

    @keyframes ta-fly { from { transform: none; opacity: 1; } to { transform: translate(calc(var(--u) * 70), calc(var(--u) * -80)) rotate(-20deg); opacity: 0; } }
    @keyframes ta-walk { from { transform: none; opacity: 1; } to { transform: translateX(calc(var(--u) * 120)); opacity: 0; } }
    @keyframes ta-back-fly { from { transform: translate(calc(var(--u) * 70), calc(var(--u) * -80)) rotate(-20deg); opacity: 0; } to { transform: none; opacity: 1; } }
    @keyframes ta-back-walk { from { transform: translateX(calc(var(--u) * 120)); opacity: 0; } to { transform: none; opacity: 1; } }
    @keyframes ta-ghost-in { from { opacity: 0; } to { opacity: .2; } }
    @keyframes ta-ghost-out { from { opacity: .2; } to { opacity: 0; } }
    @keyframes ta-minus {
      0% { opacity: 0; transform: translateX(-50%); }
      15% { opacity: 1; }
      100% { opacity: 0; transform: translate(calc(-50% + var(--u) * 42), calc(var(--u) * -48)); }
    }
    @keyframes ta-count { to { transform: scale(1); } }
    @keyframes ta-hop { 50% { transform: translateY(calc(var(--u) * -5)); } }
    @keyframes ta-chip { to { opacity: 1; } }
    /* Reduce motion: the leaving ones go where they are, the "−1" does not travel, nobody hops (the page's own rule
       shortens the rest). */
    @media (prefers-reduced-motion: reduce) {
      .o.away, .o.away.fly { animation-name: ta-fade; }
      .slow .o.away, .slow .o.away.fly { animation-name: ta-unfade, ta-fade; }
      .minus { animation-name: ta-minus-still; }
      .slot.hop .lift { animation: none; }
    }
    @keyframes ta-fade { from { opacity: 1; } to { opacity: 0; } }
    @keyframes ta-unfade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes ta-minus-still { 0% { opacity: 0; } 15% { opacity: 1; } 100% { opacity: 0; } }
  `,
})
export class TakeawayScene {
  /** The object's picture, and its key (things with wings fly away). */
  readonly src = input.required<string>();
  readonly icon = input('');
  readonly total = input.required<number>();
  readonly take = input.required<number>();
  /** A wrong first answer was given: tell the story again, slowly, and count. */
  readonly hint = input(false);

  readonly story = STORY;
  readonly run = signal(0);
  /** The slow story has been told: it is the one the picture plays again, and its numbers stay. */
  readonly hinted = signal(false);
  /** The one of those that stay that is hopping (−1: none). */
  readonly hopper = signal(-1);

  readonly totalN = computed(() => Math.max(0, Math.min(40, Math.floor(this.total()) || 0)));
  readonly takeN = computed(() => Math.max(0, Math.min(this.totalN(), Math.floor(this.take()) || 0)));
  readonly stay = computed(() => this.totalN() - this.takeN());
  readonly fly = computed(() => FLYERS.has(this.icon()));
  /** As on the phone: one row of up to 9; up to 18 in two rows; more in three. */
  readonly perRow = computed(() => {
    const t = this.totalN();
    return t <= 9 ? Math.max(1, t) : t <= 18 ? Math.ceil(t / 2) : Math.ceil(t / 3);
  });
  readonly rows = computed(() => {
    const per = this.perRow();
    const all = Array.from({ length: this.totalN() }, (_, i) => i);
    const out: number[][] = [];
    for (let i = 0; i < all.length; i += per) out.push(all.slice(i, i + per));
    return out;
  });
  /** The slow story, in milliseconds (the same plan as the phone's). */
  readonly plan = computed(() => {
    const take = this.takeN(), stay = this.stay();
    const back = 500, go = 900;
    const step = Math.min(700, Math.max(250, Math.floor(2800 / Math.max(1, take))));
    const each = Math.min(350, Math.max(150, Math.floor(2400 / Math.max(1, stay))));
    const count = back + Math.max(0, take - 1) * step + go;
    return { back, step, go, count, each, end: count + stay * each + 400 };
  });

  private timers: ReturnType<typeof setTimeout>[] = [];
  private idle: ReturnType<typeof setInterval> | null = null;
  private hops = 0;

  constructor() {
    // A wrong first answer: the slow story, once (its numbers then stay for this question).
    effect(() => {
      if (this.hint() && !untracked(this.hinted)) {
        untracked(() => {
          this.hinted.set(true);
          this.replay();
        });
      }
    });
    this.schedule();
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** When leaving object [j] starts to go (ms after the story starts); none for those that stay. */
  leaveAt(j: number): number | null {
    if (j < 0) return null;
    if (this.hinted()) return this.plan().back + j * this.plan().step;
    const step = Math.min(0.05, 0.18 / Math.max(1, this.takeN()));
    return Math.round(STORY * (0.36 + j * step));
  }

  /** When staying object [o] is counted in the slow story (ms). */
  countAt(o: number): number | null {
    return this.hinted() && o < this.stay() ? this.plan().count + o * this.plan().each : null;
  }

  /** The picture plays the story again (the slow one, once it has been told). */
  replay(): void {
    this.run.update((r) => r + 1);
    this.schedule();
  }

  /** Once the story has been told, those that stay now and then give a small hop (not with reduce motion). */
  private schedule(): void {
    this.stop();
    this.hopper.set(-1);
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const told = this.hinted() ? this.plan().end : STORY;
    this.timers.push(
      setTimeout(() => {
        this.idle = setInterval(() => this.hop(), 4600);
      }, told),
    );
  }

  private hop(): void {
    const stay = this.stay();
    if (!stay) return;
    this.hopper.set(this.hops++ % stay);
    this.timers.push(setTimeout(() => this.hopper.set(-1), 480));
  }

  private stop(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    if (this.idle !== null) clearInterval(this.idle);
    this.idle = null;
  }
}

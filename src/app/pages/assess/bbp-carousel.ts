import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { api } from '../../core/api';
import { AlpBbp } from '../../core/alpabasa';

/**
 * AHA's BBP Assessment Slides, every page as AHA made it, one at a time on a green board (the phone app's chalkboard):
 * ‹ › buttons, the arrow keys, a swipe, a slider and AHA's own section titles as stops. "Show to the child" puts the
 * board on the whole screen. Pages come from the Pocket Lessons server (signed in), kept while the page is open, and
 * the pages either side load ahead so the next one is there at once.
 */
@Component({
  selector: 'pl-bbp-carousel',
  host: { class: 'bbp' },
  template: `
    <div class="board" #board [class.full]="full()" tabindex="0" role="region" aria-roledescription="carousel" [attr.aria-label]="bbp().title" (keydown)="key($event)">
      <div class="frame">
        <div
          class="slide"
          (pointerdown)="down($event)"
          (pointerup)="up($event)"
          (pointercancel)="startX = null"
        >
          <!-- One element per page, so each new page fades in. -->
          @for (p of [page()]; track p) {
            @if (src(p); as s) {
              <img class="in" [src]="s" [alt]="bbp().title + ', page ' + p + ' of ' + bbp().count" draggable="false" />
            } @else if (failed().has(p)) {
              <p class="msg">Page {{ p }} could not be loaded. <button type="button" class="retry" (click)="load(p, true)">Try again</button></p>
            } @else {
              <p class="msg" role="status">Loading page {{ p }}…</p>
            }
          }
          <button type="button" class="nav prev" (click)="go(page() - 1)" [disabled]="page() <= 1" aria-label="Previous page">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button type="button" class="nav next" (click)="go(page() + 1)" [disabled]="page() >= bbp().count" aria-label="Next page">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </div>
      <div class="ledge">
        <span class="count" aria-live="polite"><b>{{ page() }}</b> / {{ bbp().count }}</span>
        <input
          class="scrub"
          type="range"
          min="1"
          [max]="bbp().count"
          [value]="page()"
          (input)="go(+$any($event.target).value)"
          aria-label="Page of the slides"
        />
        <button type="button" class="show" (click)="toggleFull()">
          @if (full()) {
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /></svg>Close
          } @else {
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>Show to the child
          }
        </button>
      </div>
      <nav class="stops" aria-label="Sections of the slides">
        @for (s of bbp().sections; track s.page) {
          <button type="button" [class.on]="section()?.page === s.page" [attr.aria-current]="section()?.page === s.page ? 'true' : null" (click)="go(s.page)">{{ s.title }}</button>
        }
      </nav>
    </div>
  `,
  styles: `
    :host { display: block; }
    /* The board: the phone app's green chalkboard in a wood frame, so the slides read as "what the child looks at". */
    .board {
      --board: #1d5f3a; --board-deep: #164a2d; --wood: #c98f4f; --wood-dark: #a8733b;
      display: grid; gap: 10px; padding: 12px; border-radius: 18px; outline: none;
      background: linear-gradient(180deg, var(--wood) 0%, var(--wood-dark) 100%);
      box-shadow: 0 1px 0 rgba(255, 255, 255, 0.35) inset, 0 14px 30px -18px rgba(20, 40, 28, 0.55);
    }
    .board:focus-visible { box-shadow: 0 0 0 3px var(--surface), 0 0 0 6px var(--accent); }
    .frame { border-radius: 10px; background: var(--board); padding: 10px; box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.18) inset, 0 2px 10px rgba(0, 0, 0, 0.25) inset; }
    .slide {
      position: relative; aspect-ratio: 16 / 9; border-radius: 6px; overflow: hidden; background: var(--board-deep);
      display: grid; place-items: center; touch-action: pan-y; user-select: none;
    }
    .slide img { width: 100%; height: 100%; object-fit: contain; display: block; background: #fff; }
    .slide img.in { animation: bbp-in 220ms cubic-bezier(0.2, 0.7, 0.2, 1); }
    @keyframes bbp-in { from { opacity: 0.35; transform: scale(0.985); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .slide img.in { animation: none; } }
    .msg { margin: 0; color: #e6f1e8; font-size: 15px; text-align: center; padding: 0 16px; }
    .retry { margin-left: 6px; border: 1px solid rgba(255, 255, 255, 0.6); background: none; color: #fff; border-radius: 8px; padding: 4px 10px; font: 600 14px var(--font); cursor: pointer; }
    .nav {
      position: absolute; top: 50%; translate: 0 -50%; width: 46px; height: 46px; border-radius: 50%; border: 0; cursor: pointer;
      display: grid; place-items: center; background: rgba(14, 40, 26, 0.72); color: #fff; transition: background 0.15s, opacity 0.15s;
    }
    .nav svg { width: 22px; height: 22px; }
    .nav svg path, .show svg path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .nav:hover:not(:disabled) { background: rgba(14, 40, 26, 0.92); }
    .nav:disabled { opacity: 0; pointer-events: none; }
    .nav:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
    .prev { left: 10px; }
    .next { right: 10px; }
    .ledge { display: flex; align-items: center; gap: 12px; padding: 0 4px; color: #3b2510; }
    .count { font: 600 14px var(--font); font-variant-numeric: tabular-nums; min-width: 62px; }
    .count b { font: 700 18px var(--serif); }
    .scrub { flex: 1; min-width: 80px; accent-color: var(--board); height: 28px; cursor: pointer; }
    .show {
      display: inline-flex; align-items: center; gap: 7px; border: 0; border-radius: 999px; padding: 8px 14px 8px 12px; cursor: pointer;
      background: var(--board); color: #fff; font: 700 13.5px var(--font); white-space: nowrap; transition: background 0.15s;
    }
    .show svg { width: 16px; height: 16px; }
    .show:hover { background: var(--board-deep); }
    .show:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }
    .stops { display: flex; gap: 6px; overflow-x: auto; padding: 2px 2px 4px; scrollbar-width: thin; }
    .stops button {
      flex: none; border: 1px solid rgba(59, 37, 16, 0.28); background: rgba(255, 248, 236, 0.55); color: #3b2510; cursor: pointer;
      border-radius: 999px; padding: 5px 11px; font: 700 11.5px var(--font); letter-spacing: 0.03em; white-space: nowrap;
    }
    .stops button:hover { background: rgba(255, 248, 236, 0.85); }
    .stops button.on { background: var(--board); border-color: var(--board); color: #fff; }
    .stops button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }

    /* "Show to the child": the board on the whole screen, the slide as large as it fits. */
    .board.full { height: 100%; border-radius: 0; padding: 14px; grid-template-rows: minmax(0, 1fr) auto auto; background: #120f0b; }
    .board.full .frame { display: grid; place-items: center; min-height: 0; background: #120f0b; box-shadow: none; padding: 0; }
    .board.full .slide { height: 100%; max-height: 100%; width: auto; max-width: 100%; aspect-ratio: 16 / 9; }
    .board.full .ledge, .board.full .count { color: #f3e8d6; }
    .board.full .stops button { color: #f3e8d6; background: rgba(255, 255, 255, 0.08); border-color: rgba(255, 255, 255, 0.2); }
    .board.full .stops button.on { background: var(--board); border-color: var(--board); }

    @media (max-width: 640px) {
      .board { padding: 8px; gap: 8px; border-radius: 14px; }
      .frame { padding: 6px; }
      .nav { width: 40px; height: 40px; }
      .show { padding: 8px 10px; }
    }
    @media (pointer: coarse) { .stops button, .show { min-height: 44px; } .nav { width: 48px; height: 48px; } }
  `,
})
export class BbpCarousel {
  readonly bbp = input.required<AlpBbp>();
  /** A page to show, from the marking ("Show the slides" beside a skill). Each new request moves the board. */
  readonly jump = input<{ page: number } | null>(null);

  readonly page = signal(1);
  readonly full = signal(false);
  readonly urls = signal<Map<number, string>>(new Map());
  readonly failed = signal<Set<number>>(new Set());
  /** AHA's section the page belongs to (the last title page at or before it). */
  readonly section = computed(() => [...this.bbp().sections].reverse().find((s) => s.page <= this.page()));

  private readonly board = viewChild.required<ElementRef<HTMLElement>>('board');
  private readonly loading = new Set<number>();
  startX: number | null = null;

  constructor() {
    effect(() => {
      const j = this.jump();
      if (j) untracked(() => this.go(j.page));
    });
    effect(() => {
      const p = this.page();
      untracked(() => [p, p + 1, p - 1, p + 2].forEach((n) => this.load(n)));
    });
    const onFull = () => this.full.set(document.fullscreenElement === this.board().nativeElement);
    document.addEventListener('fullscreenchange', onFull);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('fullscreenchange', onFull);
      this.urls().forEach((u) => URL.revokeObjectURL(u));
    });
  }

  src(n: number): string | null {
    return this.urls().get(n) ?? null;
  }

  go(n: number): void {
    this.page.set(Math.min(this.bbp().count, Math.max(1, Math.round(n) || 1)));
  }

  async load(n: number, retry = false): Promise<void> {
    if (n < 1 || n > this.bbp().count || this.urls().has(n) || this.loading.has(n)) return;
    if (this.failed().has(n) && !retry) return;
    this.loading.add(n);
    this.failed.update((f) => (f.delete(n) ? new Set(f) : f));
    try {
      const f = await api.file(`/alpabasa-tests/slides/${n}`);
      const url = URL.createObjectURL(f.blob);
      this.urls.update((m) => new Map(m).set(n, url));
    } catch {
      this.failed.update((f) => new Set(f).add(n));
    } finally {
      this.loading.delete(n);
    }
  }

  key(e: KeyboardEvent): void {
    if ((e.target as HTMLElement).closest('input')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') this.go(this.page() + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') this.go(this.page() - 1);
    else if (e.key === 'Home') this.go(1);
    else if (e.key === 'End') this.go(this.bbp().count);
    else return;
    e.preventDefault();
  }

  down(e: PointerEvent): void {
    if ((e.target as HTMLElement).closest('button')) return;
    this.startX = e.clientX;
  }

  up(e: PointerEvent): void {
    if (this.startX == null) return;
    const dx = e.clientX - this.startX;
    this.startX = null;
    if (Math.abs(dx) > 40) this.go(this.page() + (dx < 0 ? 1 : -1));
  }

  async toggleFull(): Promise<void> {
    const el = this.board().nativeElement;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await el.requestFullscreen();
    } catch {
      // Fullscreen refused (an older browser or an iframe): the board stays where it is.
    }
    el.focus();
  }

  /** Brings the board into view (after "Show the slides" beside a skill, on screens where it is not beside the marks). */
  reveal(): void {
    const el = this.board().nativeElement;
    const r = el.getBoundingClientRect();
    if (r.bottom < 60 || r.top > innerHeight - 60) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
}

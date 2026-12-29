import { Component, DestroyRef, ElementRef, OnInit, afterNextRender, afterRenderEffect, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { isRightAnswer, tilesFor, typePadOpensOnLetters } from '../core/math-import';
import { Block, LessonPage, SetBlock, SetItem, TermItem } from '../core/models';
import { choiceOptions } from '../core/paper';
import { ReadyInfo, clock, readyLines, readyTime } from '../core/part-timers';
import { PrepIcon } from './prep-icon';
import { media } from '../core/storage';
import { subjectIcon } from '../core/subjects';
import { FitText } from './fit-text';
import { Guide, GuidePose } from './guide';
import { CheerMove, GuideMoment, MOMENT_MS, MomentKind, MomentPlan, momentPlace, nextMove } from './guide-moment';
import { TakeawayScene } from './takeaway-scene';
import { TarlBoard } from './tarl-board';
import { TarlScene } from './tarl-scene';
import { VoiceNote } from './voice-note';
import { VoicePlayer } from './voice-player';
import { SceneKind, answersOnPicture, buildEnds, fitsEnds, isTarl, minutesLabel, shownAnswer, tellsOwnNumber } from '../core/tarl-activities';
import { isBoard, stepRight, stepsOf } from '../core/tarl-boards';
import { kindInfo } from '../core/number-activities';

type Of<T extends Block['type']> = Extract<Block, { type: T }>;

/**
 * What the child did on one part of a page (a block), as the phone's BlockRun (lib/state/lesson_run.dart). Nothing in
 * it is marked right or wrong; it lets the page show what the child did when they come back to it.
 * - `done`: the To-Do lines ticked, the word cards opened, the key points read, the worked examples shown or the steps
 *   seen;
 * - `turned`: the word cards showing their meaning now;
 * - `at`: the open step, or the lit number card (-1: none yet);
 * - `touched`: the child has tapped it (its "Pindutin" hint is gone).
 */
export interface BlockRun {
  done: number[];
  turned: number[];
  at: number;
  touched: boolean;
}

export const NO_RUN: BlockRun = { done: [], turned: [], at: -1, touched: false };

const toggled = (list: number[], i: number): number[] => (list.includes(i) ? list.filter((x) => x !== i) : [...list, i]);
const added = (list: number[], ...xs: number[]): number[] => [...new Set([...list, ...xs])];

/** "Pindutin" (or "Tap" in an English lesson) on a part of the page the child can tap, until their first tap there (as on the phone). */
@Component({
  selector: 'pl-tap-hint',
  host: { 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 24 24"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0v3.5a6 6 0 0 1-6 6h-.6a6 6 0 0 1-4.6-2.2L4.6 15a1.5 1.5 0 0 1 2.3-1.9L9 15.5" /></svg>{{ english() ? 'Tap' : 'Pindutin' }}`,
  styles: `
    :host {
      flex: none; display: inline-flex; align-items: center; gap: calc(var(--u) * 3); padding: calc(var(--u) * 3) calc(var(--u) * 10) calc(var(--u) * 3) calc(var(--u) * 6);
      border-radius: 999px; background: var(--c-sun); border: 1.5px solid var(--c-teal); color: var(--c-deep);
      font: 700 max(10px, calc(var(--u) * 13)) / 1.2 var(--font); white-space: nowrap;
    }
    svg { width: calc(var(--u) * 16); height: calc(var(--u) * 16); fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    @media (prefers-reduced-motion: no-preference) { :host { animation: hint-in .32s cubic-bezier(.34, 1.56, .64, 1) both; } }
    @keyframes hint-in { from { transform: scale(.6); } }
  `,
})
export class TapHint {
  readonly english = input(false);
}

/**
 * The To-Do List, as on the phone: the child ticks each line, like the paper checklist, and unticks it with another
 * tap. On a part's card (`onCard`) the line of the part just finished (`ready`) is lit until it is ticked, and the part
 * starting now (`now`) says so.
 */
@Component({
  selector: 'pl-child-todo',
  imports: [TapHint],
  template: `
    @for (r of items(); track $index; let i = $index) {
      @let on = run().done.includes(i);
      @let lit = ready().includes(i) && !on;
      <button type="button" class="ln" [class.lit]="lit" role="checkbox" [attr.aria-checked]="on" [attr.aria-label]="now().includes(i) ? r + (english() ? ', now' : ', ngayon') : r" (click)="tap(i)">
        <svg class="box" [class.pop]="on && i === popped()" viewBox="0 0 24 24" aria-hidden="true">
          @if (on) {
            <rect class="fill" x="3" y="3" width="18" height="18" rx="4" /><path class="ck" d="M7.5 12.3l3 3 6-6.4" />
          } @else {
            <rect x="4" y="4" width="16" height="16" rx="3.5" />
          }
        </svg>
        <!-- "Ngayon" and "Pindutin" go under the words when the line is too long for them (a long word is never broken). -->
        <span class="lc">
          <span class="tx" [class.sm]="onCard()">{{ r }}</span>
          @if (now().includes(i)) { <span class="now">{{ english() ? 'Now' : 'Ngayon' }}</span> }
          @if (onCard() ? lit : i === 0 && !run().touched) { <pl-tap-hint [english]="english()" /> }
        </span>
      </button>
    }
  `,
  styles: `
    :host { display: grid; gap: calc(var(--u) * 6); min-width: 0; }
    .ln {
      display: flex; align-items: center; gap: calc(var(--u) * 10); min-height: calc(var(--u) * 48); padding: calc(var(--u) * 8) calc(var(--u) * 12); min-width: 0;
      border: 0; border-radius: calc(var(--u) * 14); background: #fff; text-align: left; cursor: pointer; font: inherit; color: inherit; transition: box-shadow .18s;
    }
    .ln.lit { box-shadow: 0 0 0 2.5px var(--c-teal), 0 0 0 calc(2.5px + var(--u) * 3) color-mix(in srgb, var(--c-sun) 90%, transparent); }
    .ln:focus-visible { outline: 3px solid var(--c-teal); outline-offset: 2px; }
    .box { flex: none; width: calc(var(--u) * 26); height: calc(var(--u) * 26); fill: none; stroke: var(--c-teal); stroke-width: 2.2; }
    .box .fill { fill: var(--c-teal); stroke: none; }
    .box .ck { stroke: #fff; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
    .lc { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: calc(var(--u) * 4) calc(var(--u) * 8); }
    .tx { min-width: 0; font: 700 calc(var(--u) * 17) / 1.3 var(--c-title); color: var(--c-deep); overflow-wrap: break-word; }
    .tx.sm { font-size: calc(var(--u) * 16); }
    .now { flex: none; padding: calc(var(--u) * 2) calc(var(--u) * 8); border-radius: 999px; background: var(--c-teal); color: var(--c-on, #fff); font: 700 max(10px, calc(var(--u) * 12)) / 1.3 var(--font); }
    @media (prefers-reduced-motion: no-preference) { .box.pop { animation: pop .28s cubic-bezier(.34, 1.56, .64, 1); } }
    @keyframes pop { from { transform: scale(.5); } }
  `,
})
export class ChildTodo {
  readonly items = input.required<string[]>();
  readonly run = input<BlockRun>(NO_RUN);
  readonly ready = input<number[]>([]);
  readonly now = input<number[]>([]);
  readonly onCard = input(false);
  readonly english = input(false);
  readonly toggle = output<number>();
  /** The line just ticked: its box pops. */
  readonly popped = signal(-1);

  tap(i: number): void {
    if (!this.run().done.includes(i)) this.popped.set(i);
    this.toggle.emit(i);
  }
}

/**
 * The To-Do List under a part's name on its card, as on the phone: "Lagyan ng tsek ang natapos mo!" while the part just
 * finished waits for its tick (TULOY ticks it if the child does not); otherwise the list's heading, or "Mga Gagawin".
 */
@Component({
  selector: 'pl-part-todo',
  imports: [ChildTodo],
  template: `
    <p class="pt-head">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 6.5l1.6 1.6L8.3 5M3.5 12.5l1.6 1.6 3.2-3.1M3.5 18.5l1.6 1.6 3.2-3.1M11.5 6.5H20.5M11.5 12.5H20.5M11.5 18.5H20.5" /></svg>
      {{ ask ? (english() ? 'Tick what you finished!' : 'Lagyan ng tsek ang natapos mo!') : title() || (english() ? 'To-do list' : 'Mga Gagawin') }}
    </p>
    <pl-child-todo [items]="lines()" [run]="run()" [ready]="ready()" [now]="now()" [onCard]="true" [english]="english()" (toggle)="toggle.emit($event)" />
  `,
  styles: `
    :host {
      display: grid; gap: calc(var(--u) * 8); align-self: stretch; padding: calc(var(--u) * 12) calc(var(--u) * 12) calc(var(--u) * 12); text-align: left;
      border-radius: calc(var(--u) * 22); background: var(--c-tint, #fff9ed); border: 2px solid var(--c-soft, var(--line));
    }
    .pt-head { display: flex; align-items: center; gap: calc(var(--u) * 6); margin: 0; font: 700 calc(var(--u) * 18) / 1.25 var(--c-title); color: var(--c-deep); }
    svg { flex: none; width: calc(var(--u) * 22); height: calc(var(--u) * 22); fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class PartTodo implements OnInit {
  readonly lines = input.required<string[]>();
  /** The list's heading (the teacher's, optional). */
  readonly title = input<string | undefined>(undefined);
  readonly run = input<BlockRun>(NO_RUN);
  readonly ready = input<number[]>([]);
  readonly now = input<number[]>([]);
  readonly english = input(false);
  readonly toggle = output<number>();
  /** Asked when the card opens (it stays while the child ticks). */
  ask = false;

  ngOnInit(): void {
    this.ask = this.ready().some((i) => !this.run().done.includes(i));
  }
}

/**
 * Numbered steps, one at a time (as on the phone): big circles on a path, the open step, and Balik / Susunod. A tap on a
 * circle opens that step, and a swipe on the step goes to the next one or the one before. Steps already seen have a
 * tick. The page keeps the open step (`run`); a move is asked for with `go`.
 */
@Component({
  selector: 'pl-child-steps',
  imports: [FitText],
  template: `
    @let b = block();
    @if (b.title) { <p class="ttl" plFit="line">{{ b.title }}</p> }
    <!-- The circles: a tap opens its step (screen readers use Balik and Susunod, as on the phone). -->
    <div class="path" aria-hidden="true">
      @for (s of b.items; track $index; let i = $index) {
        @if (i > 0) { <i [class.d]="seen().has(i - 1) && seen().has(i)"></i> }
        <b [class.d]="seen().has(i) && i !== at()" [class.o]="i === at()" (click)="go.emit(i)">{{ seen().has(i) && i !== at() ? '✓' : i + 1 }}</b>
      }
    </div>
    @if (b.items[at()]; as s) {
      <div class="step" (pointerdown)="down($event)" (pointerup)="up($event)" (pointercancel)="x0 = null">
        <p class="h"><em>{{ at() + 1 }}</em>{{ s.text }}</p>
        @if (s.note) { <p class="note">{{ s.note }}</p> }
        @if (s.chips?.length) {
          <div class="chips">@for (c of s.chips; track $index) { <span>{{ c }}</span> }</div>
        }
      </div>
    }
    <div class="nav">
      <button type="button" (click)="go.emit(at() - 1)" [disabled]="at() === 0">◀ {{ english() ? 'Back' : 'Balik' }}</button>
      <span>{{ english() ? 'Step ' + (at() + 1) + ' of ' + b.items.length : 'Hakbang ' + (at() + 1) + ' ng ' + b.items.length }}</span>
      <button type="button" (click)="go.emit(at() + 1)" [disabled]="at() >= b.items.length - 1">{{ english() ? 'Next' : 'Susunod' }} ▶</button>
    </div>
  `,
  styles: `
    /* min-width 0: a long word never widens the page past the phone's screen. */
    :host { display: grid; gap: calc(var(--u) * 10); min-width: 0; }
    :host > * { min-width: 0; }
    .ttl { font: 700 calc(var(--u) * 20) / 1.2 var(--c-title); color: var(--c-deep); }
    .path { display: flex; align-items: center; justify-content: center; }
    .path i { width: calc(var(--u) * 26); height: calc(var(--u) * 5); background: color-mix(in srgb, var(--c-teal) 30%, #fff); }
    .path i.d { background: var(--c-teal); }
    .path b { flex: none; width: calc(var(--u) * 34); height: calc(var(--u) * 34); border-radius: 50%; display: grid; place-items: center; font: 700 calc(var(--u) * 17) var(--c-title); background: #fff; color: #9c8f78; border: 3px solid color-mix(in srgb, var(--c-teal) 30%, #fff); cursor: pointer; }
    .path b.d { background: var(--c-teal); border-color: var(--c-teal); color: var(--c-on, #fff); }
    .path b.o { width: calc(var(--u) * 44); height: calc(var(--u) * 44); background: var(--c-sun); border-color: var(--c-teal); color: var(--c-deep); }
    .step { display: grid; gap: calc(var(--u) * 8); padding: calc(var(--u) * 14); border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-teal); touch-action: pan-y; user-select: none; }
    .h { display: flex; gap: calc(var(--u) * 10); align-items: flex-start; font: 700 calc(var(--u) * 21) / 1.3 var(--c-title); color: var(--c-deep); }
    .h em { font-style: normal; flex: none; width: calc(var(--u) * 32); height: calc(var(--u) * 32); border-radius: 50%; background: var(--c-teal); color: var(--c-on, #fff); display: grid; place-items: center; font-size: calc(var(--u) * 18); }
    .note { font: 400 calc(var(--u) * 18) / 1.4 var(--c-title); color: var(--ink); }
    .chips { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 6); }
    .chips span { padding: calc(var(--u) * 4) calc(var(--u) * 10); border-radius: calc(var(--u) * 10); background: var(--c-tint, #fff9ed); font: 700 calc(var(--u) * 18) var(--c-title); color: var(--c-deep); }
    .nav { display: flex; justify-content: space-between; align-items: center; font: 700 max(10px, calc(var(--u) * 13)) var(--font); color: var(--c-deep); }
    .nav button { border: 2px solid color-mix(in srgb, var(--c-teal) 30%, #fff); background: #fff; color: var(--c-deep); border-radius: 999px; padding: calc(var(--u) * 6) calc(var(--u) * 12); font: inherit; cursor: pointer; }
    .nav button:disabled { opacity: .4; cursor: default; }
  `,
})
export class ChildSteps {
  readonly block = input.required<Of<'steps'>>();
  readonly run = input<BlockRun>(NO_RUN);
  readonly english = input(false);
  readonly go = output<number>();
  readonly at = computed(() => Math.min(Math.max(0, this.run().at), Math.max(0, this.block().items.length - 1)));
  /** Steps seen (and the open one). */
  readonly seen = computed(() => new Set([...this.run().done, this.at()]));
  /** Where a swipe on the step started. */
  x0: number | null = null;

  down(e: PointerEvent): void {
    this.x0 = e.clientX;
  }

  up(e: PointerEvent): void {
    if (this.x0 === null) return;
    const dx = e.clientX - this.x0;
    this.x0 = null;
    if (dx < -40) this.go.emit(this.at() + 1);
    else if (dx > 40) this.go.emit(this.at() - 1);
  }
}

/**
 * The child-view of a lesson page built from blocks (AHA Math lessons), drawn as on the phone: text on pad-paper
 * lines, the To-Do List, word cards, key points, a step path, number cards and worked examples. The lists answer the
 * child's taps the same way as on the phone (lib/screens/child_blocks.dart): To-Do lines tick, word cards turn over,
 * key points tick off as they are read, the step path moves a step at a time, number cards light up, and worked
 * examples show their answers one at a time. Nothing is marked right or wrong. What the child did comes in as `saved`
 * and goes out as `progress`, so going back to the page shows it. Lives inside the preview phone and reads its colours
 * (--c-teal, --c-sun, --c-deep, --c-tint, --c-soft) and size (--u).
 */
@Component({
  selector: 'pl-child-page',
  imports: [ChildSteps, ChildTodo, FitText, TapHint],
  template: `
    @for (b of page().blocks ?? []; track $index; let k = $index) {
      @let r = run(k);
      @switch (b.type) {
        @case ('text') {
          <div class="paper"><p class="pad" plFit="words" [style.--fs]="size()">{{ b.text }}</p></div>
        }
        @case ('route') {
          @if (b.title; as ttl) { <p class="ttl" plFit="line">{{ ttl }}</p> }
          <pl-child-todo [items]="b.items" [run]="r" [english]="english()" (toggle)="tick(k, $event)" />
        }
        @case ('terms') {
          @if (b.title; as ttl) { <p class="ttl" plFit="line">{{ ttl }}</p> }
          @for (t of b.items; track $index; let i = $index) {
            <div class="wc-row">
            <!-- The teacher saying the word: it plays when the card is opened, and again on the speaker. -->
            @if (t.audioId) { <button type="button" class="hear" [class.on]="voice.playing() === t.audioId" (click)="voice.toggle(t.audioId)" [attr.aria-label]="(english() ? 'Listen: ' : 'Pakinggan: ') + t.term"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="fill" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></svg></button> }
            <!-- A word card turns over on a tap: the word on its front, the meaning (and example) on its back. -->
            <button type="button" class="wc" [class.turned]="r.turned.includes(i)" [attr.aria-label]="cardLabel(t)" [attr.aria-description]="english() ? 'Tap to turn the card over' : 'Pindutin para ibaliktad ang kard'" (click)="turn(k, i, t)">
              <span class="wc-in">
                <!-- The first card says "Pindutin" under its word until the child's first tap. -->
                <span class="face front">
                  <span class="fr">
                    <b class="w">{{ t.term }}</b>
                    @if (i > 0 || r.touched) {
                      @if (r.done.includes(i)) {
                        <span class="tk" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-8.5" /></svg></span>
                      } @else {
                        <svg class="turn" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="turnIcon" /></svg>
                      }
                    }
                  </span>
                  @if (i === 0 && !r.touched) { <pl-tap-hint class="fr-hint" [english]="english()" /> }
                </span>
                <span class="face rear" aria-hidden="true">
                  <span class="bh"><b>{{ t.term }}</b><svg class="turn" viewBox="0 0 24 24"><path [attr.d]="turnIcon" /></svg></span>
                  <span class="m">{{ t.meaning }}</span>
                  @if (t.example) { <span class="ex">{{ t.example }}</span> }
                </span>
              </span>
            </button>
            </div>
          }
        }
        @case ('bullets') {
          @if (b.title; as ttl) { <p class="ttl" plFit="line">{{ ttl }}</p> }
          @let nx = nextPoint(k, b.items.length);
          @for (t of b.items; track $index; let i = $index) {
            <!-- The point to read next is lit; a tap once it is read ticks it, and the light moves on. -->
            <button type="button" class="card point" [class.on]="i === nx" [attr.data-k]="k" role="checkbox" [attr.aria-checked]="r.done.includes(i)" (click)="read(k, i, b.items.length)">
              <span class="lead" aria-hidden="true">
                @if (r.done.includes(i)) {
                  <span class="tk"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-8.5" /></svg></span>
                } @else {
                  <i class="dot"></i>
                }
              </span>
              <span class="pt"><span class="tx">{{ t }}</span>@if (i === nx && !r.touched) { <pl-tap-hint [english]="english()" /> }</span>
            </button>
          }
        }
        @case ('steps') {
          @if (b.items.length) { <pl-child-steps [block]="b" [run]="r" [english]="english()" (go)="goStep(k, $event, b.items.length)" /> }
        }
        @case ('numbers') {
          @if (b.title || !r.touched) {
            <div class="lh">
              @if (b.title; as ttl) { <p class="ttl" plFit="line">{{ ttl }}</p> }
              @if (!r.touched) { <pl-tap-hint [english]="english()" /> }
            </div>
          }
          <div class="grid">
            @for (n of b.items; track $index; let i = $index) {
              <button type="button" class="nc" [class.on]="i === r.at" [attr.aria-pressed]="i === r.at" [attr.aria-label]="n.n + ', ' + n.word" (click)="light(k, i)">
                <b>{{ n.n }}</b><span plFit="words">{{ n.word }}</span>
              </button>
            }
          </div>
        }
        @case ('examples') {
          @if (b.title; as ttl) { <p class="ttl" plFit="line">{{ ttl }}</p> }
          @let fh = firstHidden(k, b.items.length);
          <div class="paper exm">
            @for (n of b.items; track $index; let i = $index) {
              @if (i === 0 || r.done.includes(i)) {
                <p class="pad" [class.fresh]="i > 0" [style.--fs]="22"><b>{{ n.n }}</b> → {{ n.word }}</p>
              } @else {
                <!-- Covered: the number, the arrow and a "?" until the child taps it. -->
                <button type="button" class="ex-row" [attr.aria-label]="n.n + (english() ? ': tap to see the answer' : ': pindutin para makita ang sagot')" (click)="show(k, i)">
                  <span class="pad" [style.--fs]="22"><b>{{ n.n }}</b> → <span class="q">?</span></span>
                  @if (i === fh && !r.touched) { <pl-tap-hint [english]="english()" /> }
                </button>
              }
            }
          </div>
        }
      }
    }
  `,
  styles: `
    /* min-width 0: a long word never widens the page past the phone's screen (it shrinks to fit instead). */
    :host { display: grid; gap: calc(var(--u) * 10); min-width: 0; }
    :host > * { min-width: 0; }
    button { font: inherit; color: inherit; }
    .ttl { font: 700 calc(var(--u) * 20) / 1.2 var(--c-title); color: var(--c-deep); }
    .paper { padding: calc(var(--u) * 12) calc(var(--u) * 14); border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-soft, var(--line)); }
    .pad {
      --row: 1.55em; display: block; position: relative; margin: 0; color: var(--ink);
      font: 400 calc(var(--u) * var(--fs, 30)) / var(--row) var(--c-title); word-spacing: .12em;
    }
    .pad::before {
      content: ""; position: absolute; inset: 0; pointer-events: none; background: color-mix(in srgb, var(--c-teal) 40%, #fff);
      mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='155' viewBox='0 0 18 155' preserveAspectRatio='none'%3E%3Cg stroke='%23000' stroke-width='1.2'%3E%3Cline x1='0' x2='18' y1='42.6' y2='42.6' vector-effect='non-scaling-stroke'/%3E%3Cline x1='0' x2='8' y1='65' y2='65' vector-effect='non-scaling-stroke' stroke-opacity='.8'/%3E%3Cline x1='0' x2='18' y1='119' y2='119' vector-effect='non-scaling-stroke'/%3E%3C/g%3E%3C/svg%3E") 0 0 / 18px var(--row) repeat;
    }
    .exm .pad b { font-weight: 700; }
    /* The tick of a key point read and of a word card opened. */
    .tk { flex: none; width: calc(var(--u) * 22); height: calc(var(--u) * 22); border-radius: 50%; display: grid; place-items: center; background: var(--c-teal); }
    .tk svg { width: calc(var(--u) * 16); height: calc(var(--u) * 16); fill: none; stroke: var(--c-on, #fff); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
    .turn { flex: none; width: calc(var(--u) * 22); height: calc(var(--u) * 22); fill: color-mix(in srgb, var(--c-deep) 55%, transparent); }

    /* ---- Word cards: they turn over (with reduced motion they fade). A card is as tall as its bigger side. ---- */
    .wc-row { display: flex; align-items: center; gap: calc(var(--u) * 9); }
    .wc-row .wc { flex: 1; min-width: 0; }
    .hear { flex: none; width: calc(var(--u) * 46); height: calc(var(--u) * 46); display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%; background: var(--c-teal); color: var(--c-on, #fff); cursor: pointer; }
    .hear svg { width: calc(var(--u) * 26); height: calc(var(--u) * 26); fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
    .hear .fill { fill: currentColor; stroke: none; }
    .hear.on { background: var(--c-sun); color: var(--c-deep); }
    .wc { display: block; width: 100%; padding: 0; border: 0; background: none; text-align: left; cursor: pointer; perspective: calc(var(--u) * 900); }
    .wc-in { display: grid; transform-style: preserve-3d; transition: transform .32s cubic-bezier(.65, 0, .35, 1); }
    .wc.turned .wc-in { transform: rotateY(180deg); }
    .face {
      grid-area: 1 / 1; display: flex; align-items: center; gap: calc(var(--u) * 8); min-width: 0; padding: calc(var(--u) * 14);
      border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-soft, var(--line)); backface-visibility: hidden; -webkit-backface-visibility: hidden;
    }
    .face.rear { transform: rotateY(180deg); flex-direction: column; align-items: stretch; justify-content: center; gap: calc(var(--u) * 4); background: var(--c-tint, #fff9ed); border-color: var(--c-teal); }
    .face.front { flex-direction: column; align-items: stretch; justify-content: center; }
    .fr { display: flex; align-items: center; gap: calc(var(--u) * 8); }
    .fr-hint { align-self: flex-end; margin-top: calc(var(--u) * 8); }
    .front .w { flex: 1; min-width: 0; font: 700 calc(var(--u) * 26) / 1.3 var(--c-title); color: var(--c-deep); overflow-wrap: break-word; }
    .rear .bh { display: flex; align-items: flex-start; gap: calc(var(--u) * 8); }
    .rear .bh b { flex: 1; min-width: 0; font: 700 calc(var(--u) * 19) / 1.3 var(--c-title); color: var(--c-deep); overflow-wrap: anywhere; }
    .rear .m { font: 400 calc(var(--u) * 19) / 1.3 var(--c-title); color: var(--ink); }
    .rear .ex {
      align-self: flex-start; margin-top: calc(var(--u) * 2); padding: 0 calc(var(--u) * 10); border-radius: calc(var(--u) * 10); background: #fff;
      border: 2px solid color-mix(in srgb, var(--c-teal) 45%, #fff); font: 700 calc(var(--u) * 19) / 1.3 var(--c-title); color: var(--ink);
    }
    @media (prefers-reduced-motion: reduce) {
      .wc-in, .wc.turned .wc-in { transform: none; transition: none; }
      .face { backface-visibility: visible; -webkit-backface-visibility: visible; transition: opacity .2s linear; }
      .face.rear { transform: none; opacity: 0; }
      .wc.turned .front { opacity: 0; }
      .wc.turned .rear { opacity: 1; }
    }

    /* ---- Key points: the one to read next is lit ---- */
    .card {
      display: grid; grid-template-columns: calc(var(--u) * 22) 1fr; gap: calc(var(--u) * 10); width: 100%; padding: calc(var(--u) * 14); text-align: left; cursor: pointer;
      border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-soft, var(--line)); transition: border-color .2s, box-shadow .2s;
    }
    .card.on { border: 3px solid var(--c-teal); padding: calc(var(--u) * 14 - 1px); box-shadow: 0 0 0 calc(var(--u) * 3) color-mix(in srgb, var(--c-sun) 80%, transparent); }
    .lead { display: grid; place-items: center; height: calc(var(--u) * 19 * 1.3); }
    .card .dot { width: calc(var(--u) * 12); height: calc(var(--u) * 12); border-radius: 50%; background: var(--c-teal); }
    .pt { display: grid; gap: calc(var(--u) * 8); min-width: 0; }
    .pt pl-tap-hint { justify-self: end; }
    .point .tx { font: 400 calc(var(--u) * 19) / 1.3 var(--c-title); color: var(--ink); }

    /* ---- Number cards: a tap lights one ---- */
    .lh { display: flex; align-items: center; justify-content: flex-end; gap: calc(var(--u) * 8); }
    .lh .ttl { flex: 1; min-width: 0; }
    .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 10); }
    .nc {
      display: grid; place-content: center; text-align: center; min-height: calc(var(--u) * 82); padding: calc(var(--u) * 10) calc(var(--u) * 4); cursor: pointer;
      border-radius: calc(var(--u) * 18); background: #fff; border: 2px solid var(--c-soft, var(--line)); box-shadow: 0 calc(var(--u) * 4) 0 var(--c-soft, var(--line));
      transition: background .16s, border-color .16s, box-shadow .16s, transform .12s;
    }
    .nc:active { transform: scale(.94); }
    .nc.on { border-color: var(--c-teal); background: var(--c-sun); box-shadow: 0 calc(var(--u) * 4) 0 var(--c-teal); }
    .nc b { font: 700 calc(var(--u) * 28) / 1.1 var(--c-title); color: var(--c-deep); }
    /* A long word ("dalawampu") shrinks to fit the card instead of breaking (plFit="words", as on the phone). */
    .nc span { display: block; min-width: 0; font: 400 calc(var(--u) * 16) / 1.2 var(--c-title); color: var(--ink); }
    @media (prefers-reduced-motion: reduce) { .nc:active { transform: none; } }

    /* ---- Worked examples: the first is the model, the others open on a tap ---- */
    .ex-row { display: flex; align-items: center; gap: calc(var(--u) * 8); width: 100%; padding: 0; border: 0; background: none; text-align: left; cursor: pointer; }
    .ex-row .pad { flex: 1; min-width: 0; }
    .q { display: inline-block; min-width: 1.3em; border-radius: calc(var(--u) * 8); background: var(--c-sun); text-align: center; line-height: 1.25; }
    .pad.fresh { animation: ex-in .22s ease-out both; }
    @keyframes ex-in { from { opacity: 0; } }
  `,
})
export class ChildPage implements OnInit {
  readonly page = input.required<LessonPage>();
  /** The story-text size for the lesson's level, in phone points. */
  readonly size = input(30);
  /** What the child already did on this page's blocks (back to it with BALIK), by block. */
  readonly saved = input<Record<number, BlockRun>>({});
  /** The small words on the page ("Pindutin", "Balik") in English, for an English lesson. */
  readonly english = input(false);
  /** Each tap, for the lesson to keep (it comes back as `saved`). */
  readonly progress = output<{ block: number; run: BlockRun }>();

  /** Material's "turn" arrows (autorenew): this card turns over. */
  readonly turnIcon =
    'M12 6v3l4-4-4-4v3c-4.42 0-8 3.58-8 8 0 1.57.46 3.03 1.24 4.26L6.7 14.8A5.87 5.87 0 0 1 6 12c0-3.31 2.69-6 6-6zm6.76 1.74L17.3 9.2c.44.84.7 1.79.7 2.8 0 3.31-2.69 6-6 6v-3l-4 4 4 4v-3c4.42 0 8-3.58 8-8 0-1.57-.46-3.03-1.24-4.26z';

  readonly voice = new VoicePlayer();
  private readonly runs = signal<Record<number, BlockRun>>({});
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  ngOnInit(): void {
    this.runs.set({ ...this.saved() });
  }

  /** What the child did on block `k` of this page. */
  run(k: number): BlockRun {
    return this.runs()[k] ?? NO_RUN;
  }

  private change(k: number, f: (r: BlockRun) => BlockRun): void {
    const r = { ...f(this.run(k)), touched: true };
    this.runs.update((all) => ({ ...all, [k]: r }));
    this.progress.emit({ block: k, run: r });
  }

  /** To-Do List: a tap ticks a line, another unticks it. */
  tick(k: number, i: number): void {
    this.change(k, (r) => ({ ...r, done: toggled(r.done, i) }));
  }

  /** Word cards: a tap turns a card over (and says its word), another turns it back; a card once opened keeps its tick. */
  turn(k: number, i: number, t?: TermItem): void {
    if (t?.audioId && !this.run(k).turned.includes(i)) void this.voice.play(t.audioId);
    this.change(k, (r) => ({ ...r, done: added(r.done, i), turned: toggled(r.turned, i) }));
  }

  /** What a screen reader says for a word card: both of its sides, one sentence after another. */
  cardLabel(t: TermItem): string {
    return [t.term, t.meaning, t.example]
      .map((s) => s?.trim() ?? '')
      .filter(Boolean)
      .reduce((out, s) => (out ? `${out}${/[.!?]$/.test(out) ? '' : '.'} ${s}` : s), '');
  }

  /** Key points: the first one not read yet (-1 when all are read). */
  nextPoint(k: number, n: number): number {
    const done = this.run(k).done;
    for (let i = 0; i < n; i++) if (!done.includes(i)) return i;
    return -1;
  }

  /** A key point read: it is ticked, and the next one (lit now) comes into view if it is below the screen. */
  read(k: number, i: number, n: number): void {
    if (this.run(k).done.includes(i)) return;
    this.change(k, (r) => ({ ...r, done: added(r.done, i) }));
    if (this.nextPoint(k, n) < 0) return;
    setTimeout(() => {
      const el = this.host.querySelector<HTMLElement>(`.point.on[data-k="${k}"]`);
      const body = el?.closest<HTMLElement>('.body');
      if (!el || !body) return;
      const below = el.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom + 8;
      if (below > 0) body.scrollBy({ top: below, behavior: this.still ? 'auto' : 'smooth' });
    });
  }

  /** The step path: open step `i` (a circle, Balik / Susunod or a swipe). */
  goStep(k: number, i: number, n: number): void {
    const at = Math.min(Math.max(0, this.run(k).at), n - 1);
    if (i < 0 || i >= n || i === at) return;
    this.change(k, (r) => ({ ...r, at: i, done: added(r.done, at, i) }));
  }

  /** Number cards: a tap lights one. */
  light(k: number, i: number): void {
    this.change(k, (r) => ({ ...r, at: i }));
  }

  /** Worked examples: the first one still covered (-1 when all are shown; the first example is always shown). */
  firstHidden(k: number, n: number): number {
    const done = this.run(k).done;
    for (let i = 1; i < n; i++) if (!done.includes(i)) return i;
    return -1;
  }

  /** A worked example's answer, shown. */
  show(k: number, i: number): void {
    if (!this.run(k).done.includes(i)) this.change(k, (r) => ({ ...r, done: added(r.done, i) }));
  }
}

/** 'later': a missed ball (Toss the Ball), which comes back after the last one. */
type Feedback = 'good' | 'retry' | 'later' | 'reveal' | null;

/** The answer box's sizes (in --u) with the lines each may take: one line as big as fits, else two (as on the phone).
 * At two lines the box keeps its height. */
const WORD_FIT: [number, number][] = [[30, 1], [28, 1], [26, 1], [24, 1], [22, 1], [21, 2], [19, 2], [17, 2], [15, 2]];
const DIGIT_FIT: [number, number][] = [[40, 1], [36, 1], [32, 1], [28, 1], [24, 1], [21, 2], [19, 2], [17, 2], [15, 2]];

/** How far the child got in a numbered activity (as the phone's SetRun): going back to it shows it as they left it. */
export interface SetProgress {
  at: number;
  tries: number;
  results: { right: boolean; firstTry: boolean; given?: string }[];
  done: boolean;
}

/**
 * A numbered activity as the child does it on the phone: numbered bubbles (the paper worksheet's numbers), one item
 * at a time, answered with the number pad, word tiles or choices, checked against the key with a second try,
 * then a "checked paper" summary.
 */
@Component({
  selector: 'pl-child-set',
  imports: [Guide, GuideMoment, PrepIcon, TakeawayScene, TarlBoard, TarlScene, VoiceNote],
  template: `
    @let s = block();
    @if (s.cheer && !started()) {
      <div class="body">
        <div class="head"><div><p class="kicker">{{ s.title }}@if (minutes(); as m) { <span class="mins">{{ m }}</span> }</p><p class="instr">{{ s.instruction }}</p></div><pl-guide pose="wave" [size]="64" height="calc(var(--u) * 64)" /></div>
        <div class="intro">
          @if (hero(); as h) { <img class="pic" [src]="h" alt="" /> } @else { <span class="hero" aria-hidden="true">★</span> }
          <p>{{ s.cheer }}</p>
        </div>
        @if (readyTimer(); as tm) {
          <!-- The part's time to answer starts with this activity: how long, what to get ready, and that SIMULAN starts
               the clock (in place of the "Handa ka na ba?" card, as on the phone). -->
          <div class="tnote" role="note">
            <div class="tn-top">
              <span class="tn-clock" aria-hidden="true"><svg viewBox="0 0 36 36"><circle class="trk" cx="18" cy="18" r="15" /><circle class="arc" cx="18" cy="18" r="15" /></svg><b>{{ clockText(tm.seconds) }}</b></span>
              <strong>{{ readyTime(tm) }}</strong>
            </div>
            @for (ln of readyLines(tm); track ln.icon) { <p class="tn-prep"><pl-prep-icon [icon]="ln.icon" /><span>{{ ln.text }}</span></p> }
            <p class="tn-start">Magsisimula ang orasan pagpindot mo ng SIMULAN.</p>
          </div>
        }
        <p class="count">{{ s.items.length }} {{ tr('questions', 'tanong') }}</p>
        <div class="bub center" aria-hidden="true">
          @for (it of s.items; track $index; let i = $index) { <span [class.o]="i === 0">{{ it.n }}</span> }
        </div>
      </div>
      <div class="foot">@if (canBack()) { <button type="button" class="back" (click)="back.emit()" aria-label="Balik"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg></button> }<button type="button" class="cta" (click)="started.set(true); begin.emit()">{{ tr('START', 'SIMULAN') }}</button></div>
    } @else if (!summary()) {
      @let it = item();
      <!-- While the guide has its moment (guide-moment.ts) taps wait; it flies from its place beside the title. -->
      <div class="body" [attr.inert]="moment() ? '' : null">
        <div class="head">
          <div><p class="kicker">{{ s.title }}@if (minutes(); as m) { <span class="mins">{{ m }}</span> }</p><p class="instr">{{ s.instruction }}</p></div>
          <pl-guide [pose]="pose()" [size]="58" height="calc(var(--u) * 58)" [hops]="false" [style.visibility]="flying() ? 'hidden' : null" />
        </div>
        <div class="bub" aria-hidden="true">
          @for (x of s.items; track $index; let i = $index) {
            <span [class.d]="i < at()" [class.miss]="i < at() && !results()[i]?.right" [class.o]="i === at()">{{ i < at() && results()[i]?.right ? '✓' : x.n }}</span>
          }
        </div>
        <!-- What the child sees for this question: drawn for each number activity, the words for Quick Practice. -->
        @switch (kind()) {
          @case ('count') {
            <div class="scene">
              <span class="counter">Nabilang: {{ tapped().length }}</span>
              <div class="objs">
                @for (o of range(it.count ?? 0); track o) {
                  <button type="button" class="obj" [class.on]="tapped().includes(o)" (click)="tap(o)" [disabled]="locked()" [attr.aria-label]="'Bilangin ' + (o + 1)">
                    <img [src]="icon(it.icon)" alt="" />
                    @if (tapped().includes(o)) { <b>{{ tapped().indexOf(o) + 1 }}</b> }
                  </button>
                }
              </div>
            </div>
            <p class="ask">{{ it.prompt }}</p>
          }
          @case ('hear') {
            <div class="hear">
              @if (it.audioId) {
                <button type="button" class="big-play" [class.on]="playing()" (click)="playItem()" aria-label="Pakinggan si Teacher">
                  <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
                </button>
                <span class="cap">Boses ni Teacher</span>
              } @else {
                <pl-voice-note [kind]="noSound() ? 'never' : 'later'" [english]="english()" />
              }
              <p class="wf">
                @for (line of lines(it.prompt); track $index) { <span [class.en]="$index > 0">{{ line }}</span> }
              </p>
            </div>
          }
          @case ('bundles') {
            <div class="sticks">
              <div class="col"><span class="lab">SAMPUAN</span><div class="row">@for (b of range(tens(it)); track b) { <i class="bundle"><i></i></i> }</div></div>
              <div class="col ones"><span class="lab">ISAHAN</span><div class="row">@for (b of range(ones(it)); track b) { <i class="stick"></i> }</div></div>
            </div>
            <p class="ask">{{ it.prompt }}</p>
          }
          @case ('between') {
            <p class="ask top">{{ it.prompt }}</p>
            <div class="seq">
              @for (c of seq(it); track $index) {
                <div class="sc" [class.gap]="c.gap" [class.filled]="c.gap && picked() !== null"><b>{{ c.gap ? (picked() !== null ? options()[picked()!] : '?') : c.n }}</b><span>{{ c.label }}</span></div>
              }
            </div>
            <svg class="nline" viewBox="0 0 300 46" aria-hidden="true">
              <line x1="8" y1="16" x2="292" y2="16" stroke="currentColor" stroke-width="2.4" />
              <path d="M8 16l7-5M8 16l7 5M292 16l-7-5M292 16l-7 5" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" />
              @for (t of ticks(it); track t.n; let k = $index) {
                <line [attr.x1]="22 + k * 32" [attr.x2]="22 + k * 32" y1="10" y2="22" stroke="currentColor" stroke-width="2" />
                @if (t.mark) { <circle [attr.cx]="22 + k * 32" cy="16" r="6" [attr.fill]="t.gap ? '#fff' : 'var(--c-sun)'" stroke="currentColor" stroke-width="2" /> }
                <text [attr.x]="22 + k * 32" y="40" text-anchor="middle" [class.b]="t.mark">{{ t.n }}</text>
              }
            </svg>
          }
          @case ('takeaway') {
            <!-- As on the phone: the story, then the picture telling it (drawn afresh for each question); after a
                 wrong first answer it is told again slowly, and counted. -->
            <p class="story">{{ it.prompt }}</p>
            @for (q of [at()]; track q) {
              <pl-takeaway-scene [src]="icon(it.icon)" [icon]="it.icon ?? ''" [total]="it.total ?? 0" [take]="it.take ?? 0" [hint]="tries() >= 1 && feedback() !== 'good' && !moment()" />
            }
            <p class="ask">Ilan ang natira?</p>
          }
          @case ('share') {
            <div class="plates">
              @for (g of range(it.groups ?? 0); track g) {
                <div class="plate">
                  <img class="kid" [src]="icon(g % 2 ? 'boy' : 'girl')" alt="" />
                  <div class="dish">@for (o of range(dealtTo(g, it)); track o) { <img [src]="icon(it.icon)" alt="" /> }</div>
                </div>
              }
            </div>
            <button type="button" class="pile" (click)="deal(it)" [disabled]="locked() || dealt() >= (it.total ?? 0)">
              <img [src]="icon(it.icon)" alt="" /> Nailagay: {{ dealt() }} sa {{ it.total }}
            </button>
            <p class="story">{{ it.prompt }}</p>
            <p class="ask">Ilan ang bawat isa?</p>
          }
          @case ('story') {
            <div class="storycard">
              @if (it.audioId) {
                <button type="button" class="replay" (click)="playItem()" [class.on]="playing()" aria-label="Ulitin">
                  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4.5v4h4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  <span>Ulitin</span>
                </button>
              }
              <p>
                @for (w of storyWords(it.prompt); track $index) { <span [class.num]="w.num">{{ w.t }}</span>{{ ' ' }} }
              </p>
            </div>
            <p class="ask">Sagot:</p>
          }
          @default {
            @if (tarl(); as tk) {
              @if (it.audioId && !readsAlong()) {
                <!-- The word, letter or sentence in the teacher's voice (it plays once when the question opens). -->
                <button type="button" class="say" (click)="playItem()" [class.on]="playing()">
                  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
                  <span>{{ tr('Listen', 'Pakinggan') }}</span>
                </button>
              }
              <!-- AHA's TaRL activities: the picture is drawn afresh for each question and each try. -->
              @if (board(); as bk) {
                <!-- A worked sum keeps what was shared and filled in when a box is tried again. -->
                @for (q of [steps().length ? '' + at() : at() + '-' + attempt()]; track q) {
                  <pl-tarl-board [kind]="bk" [item]="it" [items]="s.items" [at]="at()" [typed]="typed()" [step]="step()" [locked]="locked()" [again]="tries() > 0" [wait]="!!moment()" [english]="english()" [playing]="playing()" (listen)="playItem()" [(value)]="onPicture" />
                }
              } @else if (scene(); as sk) {
               @for (q of [at() + '-' + attempt()]; track q) {
                <pl-tarl-scene [kind]="sk" [item]="it" [items]="s.items" [at]="at()" [typed]="typed()" [locked]="locked()" [right]="feedback() === 'good'" [wait]="!!moment()" [english]="english()" [(value)]="onPicture" />
               }
              }
            } @else {
              <div class="item"><span class="n">{{ it.n }}.</span><span class="q" [class.long]="it.prompt.length > 8">{{ it.prompt }}</span></div>
            }
          }
        }
        @if (picture()) {
          <!-- Answered on the picture itself. -->
        } @else if (s.answer === 'number') {
          <!-- The answer as it is typed (as on the phone): a new letter pops in, an erased one fades where it was, the
               caret blinks right after the last letter, and a space is a clear gap, marked until the next letter. The
               size steps down so the answer fits the box on one line, else two: the box and the keys never move. -->
          <!-- What is typed shows in the picture itself for the charts, frames and the wheel. -->
          @if (!board() || kind() === 'ladder') {
          @if (kind() === 'ladder') { <p class="ask top">{{ it.prompt }}</p> }
          <div class="disp" [class.tpad]="typePad()" [class.bad]="feedback() === 'retry'" [class.done]="locked()">
            <span class="sr">{{ typed() }}</span>
            <p class="txt" [class.words]="wordSize()" aria-hidden="true">@for (w of answerWords(); track $index; let lw = $last, wi = $index) {<span class="w">@for (c of w; track $index) {<span class="c">{{ c }}</span>}@if (lw) {@for (t of [caretTick()]; track t) {<i class="caret"></i>}@for (g of goneChar(); track g.k) {<span class="gone">{{ g.c }}</span>}}</span>@if (!lw) {<span class="s" [class.trail]="!answerWords()[wi + 1].length"></span>}}</p>
          </div>
          }
          @if (onLetters()) {
            <div class="keys abc">
              @for (k of letterKeys; track k) {
                <button type="button" (click)="press(k)" [disabled]="locked()" [class.wide]="k === 'space'" [class.sw]="k === '123'" [class.cap]="k === 'shift'" [class.on]="k === 'shift' && capitals()" [attr.aria-pressed]="k === 'shift' ? capitals() : null" [attr.aria-label]="keyLabel(k)">@if (k === 'space') {<svg class="spc" viewBox="0 0 30 14" aria-hidden="true"><path d="M3 3v7.5h24V3" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" /></svg>} @else if (k === 'shift') {<svg class="shf" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 4 12.5h4.5V20h7v-7.5H20z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" /></svg>} @else {<span>{{ capitals() ? k : k.toLowerCase() }}</span>}</button>
              }
            </div>
          } @else {
            <div class="keys">
              @for (k of keys; track k) {
                <button type="button" (click)="press(k)" [disabled]="locked()" [class.sw]="k === 'ABC'" [attr.aria-label]="keyLabel(k)">{{ k }}</button>
              }
              @if (typePad()) { <button type="button" (click)="press('ABC')" [disabled]="locked()" class="sw" aria-label="Letters">ABC</button> }
            </div>
          }
        } @else if (s.answer === 'words') {
          <div class="slot" [class.bad]="feedback() === 'retry'">
            <span class="lab">{{ tr('Your answer:', 'Sagot mo:') }}</span>
            @for (t of chosenWords(); track $index; let i = $index) { <button type="button" class="tile in" (click)="unpick(i)" [disabled]="locked()">{{ t }}</button> }
          </div>
          <div class="bank">
            @for (t of tiles(); track $index; let i = $index) {
              <button type="button" class="tile" [class.used]="chosen().includes(i)" (click)="pick(i)" [disabled]="locked() || chosen().includes(i)">{{ t }}</button>
            }
          </div>
        } @else if (kind() === 'basket' && !onPicture() && !locked()) {
          <!-- The basket is still going around: the words come once the child has taken a letter. -->
        } @else if (kind() !== 'practice' && kind() !== 'rhyme' && kind() !== 'basket') {
          <!-- Number activities: three big numbers. -->
          <div class="nums" [class.balls]="kind() === 'toss'">
            @for (o of options(); track $index; let i = $index) {
              <button type="button" class="num-opt" [class.sel]="picked() === i" (click)="pickChoice(i)" [disabled]="locked()">{{ o }}</button>
            }
          </div>
        } @else {
          <div class="opts">
            @for (o of options(); track $index; let i = $index) {
              <button type="button" class="opt" [class.sel]="picked() === i" (click)="choose(i)" [disabled]="locked()"><b>{{ 'ABC'[i] }}</b>{{ o }}</button>
            }
          </div>
        }
      </div>
      @if (shown(); as fb) {
        <div class="sheet" [class]="fb" role="status">
          @if (fb === 'good') {
            <strong>✓ {{ s.praise || tr('Great job!', 'Magaling!') }}</strong><span>{{ tr('That is right.', 'Tama ang sagot mo.') }}</span>
            <button type="button" class="cta" (click)="next()">{{ tr('CONTINUE', 'TULOY') }}</button>
          } @else if (fb === 'retry') {
            <strong>{{ tr('Almost! Try again.', 'Halos na! Subukan ulit.') }}</strong><span>{{ lookAgain() }}</span>
            <button type="button" class="cta" (click)="again()">{{ tr('TRY AGAIN', 'SUBUKAN ULIT') }}</button>
          } @else if (fb === 'later') {
            <strong>{{ tr('The ball fell!', 'Nahulog ang bola!') }}</strong><span>{{ tr('It comes back later.', 'Babalik ito mamaya.') }}</span>
            <button type="button" class="cta" (click)="next()">{{ tr('CONTINUE', 'TULOY') }}</button>
          } @else {
            <strong>{{ tr('The right answer:', 'Ang tamang sagot:') }}</strong><span>{{ written(item().answer) }}</span>
            <button type="button" class="cta" (click)="next()">{{ tr('CONTINUE', 'TULOY') }}</button>
          }
        </div>
      } @else {
        <div class="foot" [class.two]="s.answer === 'words' && !picture()" [class.wait]="!!moment()" [attr.inert]="moment() ? '' : null">
          @if (canBack()) { <button type="button" class="back" (click)="back.emit()" aria-label="Balik"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg></button> }
          @if (s.answer === 'words' && !picture()) {
            <button type="button" class="cta ghost" (click)="unpick(chosen().length - 1)" [disabled]="!chosen().length">⌫ {{ tr('ERASE', 'BURA') }}</button>
          }
          <button type="button" class="cta" (click)="check()" [disabled]="!hasAnswer()">{{ tr('CHECK', 'SURIIN') }}</button>
        </div>
      }
      @if (flying()) { <pl-guide-moment [plan]="moment()!" /> }
    } @else {
      <div class="body">
        <div class="head"><p class="kicker">{{ s.title }}</p><pl-guide [pose]="rightCount() >= s.items.length * 0.8 ? 'celebrate' : 'cheer'" [size]="64" height="calc(var(--u) * 64)" /></div>
        <p class="score">{{ tr(rightCount() + ' of ' + s.items.length + ' right!', rightCount() + ' sa ' + s.items.length + ' tama!') }}@if (rightCount() >= s.items.length * 0.8) { {{ s.praise || tr('Great job!', 'Magaling!') }} }</p>
        <div class="sheetlist">
          @for (it of s.items; track $index; let i = $index) {
            <div class="ln">
              <span class="no">{{ it.n }}.</span><span class="p">{{ it.prompt }}</span>
              <span class="a">{{ written(ownAt(i) || it.answer) }}@if (missedAt(i); as g) { <small>{{ tr('Your answer:', 'Sagot mo:') }} {{ written(g) }}</small> }</span>
              <span [class]="results()[i]?.right ? 'ok' : 'ret'">{{ results()[i]?.right ? '✓' : '' }}</span>
            </div>
          }
        </div>
      </div>
      <div class="foot">@if (canBack()) { <button type="button" class="back" (click)="back.emit()" aria-label="Balik"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg></button> }<button type="button" class="cta" (click)="finished.emit()">{{ tr('CONTINUE', 'TULOY') }}</button></div>
    }
  `,
  styles: `
    :host { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; }
    .body { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; display: flex; flex-direction: column; gap: calc(var(--u) * 10); padding: calc(var(--u) * 6) calc(var(--u) * 16) 0; }
    .body::-webkit-scrollbar { display: none; }
    .foot { display: flex; gap: calc(var(--u) * 10); padding: calc(var(--u) * 10) calc(var(--u) * 16) calc(var(--u) * 24); }
    .foot > .cta { flex: 3 1 0; width: auto; }
    .foot.two > .cta.ghost { flex: 2 1 0; }
    /* BALIK, as on the phone: a white button as tall as TULOY, in the world's colour, with an arrow. */
    .back {
      flex: none; width: calc(var(--u) * 54); min-height: calc(var(--u) * 54); display: grid; place-items: center; border: 2px solid var(--c-teal);
      border-radius: calc(var(--u) * 16); background: #fff; color: var(--c-deep); box-shadow: 0 5px 0 var(--c-soft, var(--line)); cursor: pointer;
    }
    .back:active { transform: translateY(4px); box-shadow: 0 1px 0 var(--c-soft, var(--line)); }
    .cta.ghost { background: #fff; color: var(--c-deep); border: 2px solid var(--c-deep); box-shadow: none; }
    .cta.ghost:disabled { opacity: .45; background: #fff; color: var(--c-deep); box-shadow: none; }
    .intro { display: grid; justify-items: center; gap: calc(var(--u) * 10); padding: calc(var(--u) * 16); border-radius: calc(var(--u) * 22); background: #fff; border: 2px solid var(--c-soft, var(--line)); text-align: center; }
    .say {
      align-self: center; display: inline-flex; align-items: center; gap: calc(var(--u) * 8); min-height: calc(var(--u) * 44); padding: 0 calc(var(--u) * 18); border-radius: 999px;
      border: 2px solid var(--c-teal); background: #fff; color: var(--c-deep); font: 700 calc(var(--u) * 16) var(--font); cursor: pointer;
    }
    .say.on { background: var(--c-sun); }
    .say svg { width: calc(var(--u) * 22); height: calc(var(--u) * 22); }
    .intro .hero { display: grid; place-items: center; width: calc(var(--u) * 64); height: calc(var(--u) * 64); border-radius: 50%; background: var(--c-sun); color: var(--c-deep); font-size: calc(var(--u) * 32); }
    .intro .pic { width: calc(var(--u) * 72); height: calc(var(--u) * 72); object-fit: contain; }
    .intro p { font: 400 calc(var(--u) * 20) / 1.4 var(--c-title); color: var(--ink); }
    .count { text-align: center; font: 700 max(10px, calc(var(--u) * 14)) var(--font); color: var(--c-deep); }
    /* The part's timer, when it starts with this activity's SIMULAN. */
    .tnote { display: grid; gap: calc(var(--u) * 8); padding: calc(var(--u) * 12) calc(var(--u) * 14) calc(var(--u) * 14); border-radius: calc(var(--u) * 22); background: #fff; border: 3px solid var(--c-sun); }
    .tn-top { display: flex; align-items: center; gap: calc(var(--u) * 12); }
    .tn-top strong { font: 700 calc(var(--u) * 18) / 1.3 var(--c-title); color: var(--c-deep); }
    .tn-clock { position: relative; flex: none; display: grid; place-items: center; width: calc(var(--u) * 56); height: calc(var(--u) * 56); }
    .tn-clock svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    .tn-clock .trk { fill: none; stroke: color-mix(in srgb, var(--c-teal) 16%, #fff); stroke-width: 4.5; }
    .tn-clock .arc { fill: none; stroke: var(--c-teal); stroke-width: 4.5; }
    .tn-clock b { position: relative; font: 700 calc(var(--u) * 15) / 1 var(--font); font-variant-numeric: tabular-nums; color: var(--c-deep); }
    .tn-prep { display: flex; align-items: center; gap: calc(var(--u) * 10); margin: 0; font: 400 calc(var(--u) * 16) / 1.3 var(--c-title); color: var(--ink); }
    .tn-start { margin: 0; font: 700 max(10px, calc(var(--u) * 14)) / 1.35 var(--font); color: var(--c-deep); }
    .bub.center { justify-content: center; }
    .kicker { font: 700 max(10px, calc(var(--u) * 12)) var(--font); letter-spacing: .07em; text-transform: uppercase; color: var(--c-deep); }
    /* How long AHA's activity guide gives it (only while the part has no timer of its own). */
    .mins { display: inline-block; margin-left: calc(var(--u) * 5); padding: 0 calc(var(--u) * 7); border-radius: 999px; background: #fff; border: 1.5px solid var(--c-soft, var(--line)); letter-spacing: 0; text-transform: none; white-space: nowrap; }
    .instr { font: 700 calc(var(--u) * 15) / 1.3 var(--font); color: var(--c-deep); opacity: .9; }
    .cheer { font: 400 calc(var(--u) * 16) / 1.35 var(--c-title); color: var(--ink); background: #fff; border-radius: calc(var(--u) * 14); padding: calc(var(--u) * 8) calc(var(--u) * 12); }
    .bub { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 4); }
    .bub span { width: calc(var(--u) * 26); height: calc(var(--u) * 26); border-radius: 50%; display: grid; place-items: center; font: 700 max(10px, calc(var(--u) * 12)) var(--font); background: #fff; color: #9c8f78; border: 2px solid color-mix(in srgb, var(--c-teal) 30%, #fff); }
    .bub span.d { background: var(--c-teal); border-color: var(--c-teal); color: var(--c-on, #fff); }
    .bub span.miss { background: #fff; border-color: #d9a92c; color: #8a5a00; }
    .bub span.o { width: calc(var(--u) * 32); height: calc(var(--u) * 32); background: var(--c-sun); border: 3px solid var(--c-deep); color: var(--c-deep); }
    .item { display: flex; align-items: center; gap: calc(var(--u) * 10); padding: calc(var(--u) * 10) calc(var(--u) * 14); border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-soft, var(--line)); }
    .item .n { font: 700 calc(var(--u) * 22) var(--c-title); color: var(--c-deep); }
    .item .q { flex: 1; text-align: center; font: 700 calc(var(--u) * 46) / 1.1 var(--c-title); color: var(--ink); }
    .item .q.long { font-size: calc(var(--u) * 24); line-height: 1.25; }
    /* The answer box keeps its height, so the keys never move: the answer steps down in size to fit one line, else two
       (fitAnswer). Each letter is its own box so it can pop in; a word never breaks between its letters. */
    .disp { position: relative; display: flex; align-items: center; min-height: calc(var(--u) * 62); padding: calc(var(--u) * 3) calc(var(--u) * 12); border-radius: calc(var(--u) * 16); background: #fff; border: 3px solid var(--c-teal); color: var(--ink); }
    .disp .txt { flex: 1; min-width: 0; margin: 0; text-align: center; font: 700 calc(var(--u) * 40) / 1.12 var(--c-title); letter-spacing: .06em; }
    .disp .txt.words { font-size: calc(var(--u) * 30); letter-spacing: .02em; }
    /* Quick Practice's Type pad is written like a line on paper: from the left. */
    .disp.tpad { padding: calc(var(--u) * 3) calc(var(--u) * 14); }
    .disp.tpad .txt { text-align: left; }
    .disp .w { white-space: nowrap; }
    .disp .txt.brk .w { white-space: normal; }
    .disp .c { display: inline-block; }
    /* A space is a clear gap, marked while it is the last thing typed (where the next word starts). */
    .disp .s { position: relative; display: inline-block; width: .5em; }
    .disp .s.trail::before { content: ''; position: absolute; left: .07em; right: .07em; bottom: -.1em; height: .22em; border: 2.5px solid var(--c-teal); border-top: 0; border-radius: 0 0 .12em .12em; opacity: .75; }
    .disp .caret { display: inline-block; width: 3px; height: 1.02em; margin: 0 -4px 0 1px; vertical-align: -.18em; border-radius: 2px; background: var(--c-deep); }
    .disp.done .caret { visibility: hidden; }
    .disp .gone { position: absolute; pointer-events: none; opacity: 0; }
    .disp .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .disp.bad, .slot.bad { border-color: #e9a99d; background: #fdf0ec; }
    @media (prefers-reduced-motion: no-preference) {
      .disp .c, .disp .s.trail::before { animation: key-in .16s cubic-bezier(.3, 1.5, .5, 1) both; }
      .disp .c { transform-origin: 50% 85%; }
      .disp .caret { animation: caret-blink 1.06s steps(1, end) .45s infinite; }
      .disp .gone { animation: key-out .2s ease-in both; }
      .keys button { transition: transform .06s, box-shadow .06s; }
    }
    @keyframes key-in { from { opacity: 0; transform: translateY(.14em) scale(.5); } }
    @keyframes key-out { from { opacity: .9; } to { opacity: 0; transform: translateY(-.22em) scale(.6); } }
    @keyframes caret-blink { 50% { opacity: 0; } }
    .keys { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 7); }
    .keys.abc { grid-template-columns: repeat(7, 1fr); gap: calc(var(--u) * 6) calc(var(--u) * 4); }
    .keys.abc button { height: calc(var(--u) * 38); border-radius: calc(var(--u) * 10); font-size: calc(var(--u) * 19); padding: 0; box-shadow: 0 3px 0 var(--c-soft, var(--line)); }
    .keys.abc button.sw { grid-column: span 2; }
    .keys.abc button.wide { grid-column: span 2; color: var(--c-deep); }
    /* Capitals on or off: the arrow is filled while capitals are on. */
    .keys.abc button.cap { color: var(--c-deep); }
    .keys .shf { display: block; width: calc(var(--u) * 22); height: calc(var(--u) * 22); margin: auto; fill: none; }
    .keys button.cap.on { background: var(--c-tint, #eef6f2); border-color: var(--c-teal); }
    .keys button.cap.on .shf { fill: currentColor; }
    .keys.abc button:last-child { grid-column: span 2; }
    .keys .spc { display: block; width: calc(var(--u) * 34); height: calc(var(--u) * 16); margin: auto; }
    .keys button.sw { background: var(--c-tint, #eef6f2); border-color: var(--c-teal); color: var(--c-deep); font-size: calc(var(--u) * 17); }
    .keys button { height: calc(var(--u) * 46); border-radius: calc(var(--u) * 14); border: 2px solid var(--c-soft, var(--line)); background: #fff; box-shadow: 0 4px 0 var(--c-soft, var(--line)); font: 700 calc(var(--u) * 24) var(--c-title); color: var(--ink); cursor: pointer; }
    /* A key dips as it is pressed. */
    .keys button:active:not(:disabled) { transform: translateY(3px); box-shadow: 0 1px 0 var(--c-soft, var(--line)); }
    .slot { min-height: calc(var(--u) * 58); display: flex; flex-wrap: wrap; gap: calc(var(--u) * 6); align-items: center; padding: calc(var(--u) * 8) calc(var(--u) * 10); border-radius: calc(var(--u) * 16); border: 2px dashed var(--c-teal); background: #fff; }
    .slot .lab { width: 100%; font: 700 max(10px, calc(var(--u) * 12)) var(--font); color: var(--c-deep); }
    .bank { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--u) * 8); }
    .tile { padding: calc(var(--u) * 4) calc(var(--u) * 12); border-radius: calc(var(--u) * 12); border: 2px solid var(--c-soft, var(--line)); background: #fff; box-shadow: 0 3px 0 var(--c-soft, var(--line)); font: 700 calc(var(--u) * 21) var(--c-title); color: var(--ink); cursor: pointer; }
    .tile.in { background: var(--c-sun); border-color: var(--c-teal); }
    .tile.used { opacity: .3; }
    .opts { display: grid; gap: calc(var(--u) * 8); }
    .opt { display: flex; gap: calc(var(--u) * 10); align-items: center; text-align: left; padding: calc(var(--u) * 10) calc(var(--u) * 12); border-radius: calc(var(--u) * 16); border: 2px solid var(--c-soft, var(--line)); background: #fff; font: 700 calc(var(--u) * 20) / 1.25 var(--c-title); color: var(--ink); cursor: pointer; }
    .opt b { flex: none; width: calc(var(--u) * 28); height: calc(var(--u) * 28); border-radius: calc(var(--u) * 8); border: 2px solid var(--c-soft, var(--line)); display: grid; place-items: center; font: 700 max(10px, calc(var(--u) * 13)) var(--font); }
    .opt.sel { border-color: var(--c-teal); background: var(--c-sun); }
    .cta { width: 100%; min-height: calc(var(--u) * 54); border: 0; border-radius: calc(var(--u) * 16); background: var(--c-teal); color: var(--c-on, #fff); font: 700 calc(var(--u) * 17) var(--font); letter-spacing: .08em; box-shadow: 0 5px 0 var(--c-teal-d); cursor: pointer; }
    .cta:disabled { background: #e3dccb; color: #a59d8a; box-shadow: 0 5px 0 #cfc7b4; cursor: not-allowed; }
    .sheet { display: grid; gap: calc(var(--u) * 6); padding: calc(var(--u) * 14) calc(var(--u) * 16) calc(var(--u) * 24); border-radius: calc(var(--u) * 22) calc(var(--u) * 22) 0 0; }
    .sheet strong { font: 700 calc(var(--u) * 18) var(--font); }
    .sheet span { font: 700 calc(var(--u) * 15) var(--c-title); }
    .foot.wait { opacity: .45; transition: opacity .15s; }
    @media (prefers-reduced-motion: no-preference) { .sheet { animation: sheet-in .26s cubic-bezier(.2, .8, .2, 1) both; } }
    @keyframes sheet-in { from { opacity: 0; transform: translateY(30%); } }
    .sheet.good { background: #d9efd3; color: #0d4d45; }
    .sheet.retry { background: #fcefc7; color: #6b4b00; }
    .sheet.reveal { background: #fde3dc; color: #8f3326; }
    .score { font: 700 calc(var(--u) * 22) / 1.2 var(--c-title); color: var(--c-deep); }
    .sheetlist { background: linear-gradient(90deg, transparent calc(var(--u) * 34), #e9a99d calc(var(--u) * 34) calc(var(--u) * 36), transparent calc(var(--u) * 36)), #fff; border-radius: calc(var(--u) * 18); border: 2px solid var(--c-soft, var(--line)); padding: calc(var(--u) * 4) calc(var(--u) * 10) calc(var(--u) * 4) 0; }
    .ln { display: grid; grid-template-columns: calc(var(--u) * 36) auto 1fr calc(var(--u) * 22); gap: calc(var(--u) * 6); align-items: center; min-height: calc(var(--u) * 32); border-bottom: 1px solid color-mix(in srgb, var(--c-teal) 30%, #fff); font: 400 calc(var(--u) * 15) / 1.2 var(--c-title); }
    .ln:last-child { border-bottom: 0; }
    .ln .no { text-align: center; font-weight: 700; color: var(--c-deep); }
    .ln .p { font-weight: 700; }
    .ln .a small { display: block; font-size: max(10px, calc(var(--u) * 12)); color: #8f3326; }
    .ok { width: calc(var(--u) * 20); height: calc(var(--u) * 20); border-radius: 50%; background: #2f8f5b; color: #fff; display: grid; place-items: center; font-size: max(10px, calc(var(--u) * 12)); }
    .ret { width: calc(var(--u) * 20); height: calc(var(--u) * 20); border-radius: 50%; border: 2px solid #d9a92c; }

    /* ---- The guide beside the activity's name ---- */
    .head { display: flex; align-items: flex-end; justify-content: space-between; gap: calc(var(--u) * 8); }
    .head > div { min-width: 0; }
    .head pl-guide { flex: none; margin-bottom: calc(var(--u) * -4); }

    /* ---- Number activities ---- */
    .ask { font: 700 calc(var(--u) * 21) / 1.25 var(--c-title); color: var(--c-deep); }
    .ask.top { font-size: calc(var(--u) * 18); }
    .story { font: 400 calc(var(--u) * 19) / 1.35 var(--c-title); color: var(--ink); }
    .scene { position: relative; padding: calc(var(--u) * 30) calc(var(--u) * 10) calc(var(--u) * 12); border-radius: calc(var(--u) * 20); background: linear-gradient(180deg, #fff 0%, var(--c-tint, #fff9ed) 100%); border: 2px solid var(--c-soft, var(--line)); }
    .counter { position: absolute; top: calc(var(--u) * 8); left: calc(var(--u) * 10); padding: 0 calc(var(--u) * 10); border-radius: 999px; background: #fff; border: 2px solid var(--c-soft, var(--line)); font: 700 max(10px, calc(var(--u) * 13)) / 1.7 var(--font); color: var(--c-deep); }
    .objs { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--u) * 8); }
    .obj { position: relative; width: calc(var(--u) * 54); height: calc(var(--u) * 54); padding: calc(var(--u) * 4); border-radius: 50%; border: 2px solid transparent; background: transparent; cursor: pointer; }
    .obj img { width: 100%; height: 100%; object-fit: contain; }
    .obj.on { background: color-mix(in srgb, var(--c-sun) 45%, #fff); border-color: var(--c-sun); }
    .obj b { position: absolute; top: calc(var(--u) * -6); right: calc(var(--u) * -6); width: calc(var(--u) * 22); height: calc(var(--u) * 22); border-radius: 50%; background: var(--c-deep); color: #fff; display: grid; place-items: center; font: 700 max(10px, calc(var(--u) * 12)) var(--font); }
    .hear { display: grid; justify-items: center; gap: calc(var(--u) * 6); padding: calc(var(--u) * 16) calc(var(--u) * 12); border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-soft, var(--line)); }
    .big-play { width: calc(var(--u) * 70); height: calc(var(--u) * 70); border-radius: 50%; border: 0; background: var(--c-sun); color: var(--c-deep); display: grid; place-items: center; box-shadow: 0 5px 0 color-mix(in srgb, var(--c-sun) 60%, #8a6a00); cursor: pointer; }
    .big-play.on { outline: 4px solid color-mix(in srgb, var(--c-sun) 55%, transparent); }
    .cap { font: 700 max(10px, calc(var(--u) * 12)) var(--font); color: var(--c-deep); }
    .wf { display: grid; justify-items: center; text-align: center; }
    .wf span { font: 700 calc(var(--u) * 30) / 1.15 var(--c-title); color: #6e4b00; }
    .wf span.en { font: 400 calc(var(--u) * 22) / 1.3 var(--c-title); color: var(--ink); }
    .sticks { display: grid; grid-template-columns: 3fr 2fr; border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-soft, var(--line)); overflow: hidden; }
    .sticks .col { display: grid; justify-items: center; gap: calc(var(--u) * 8); padding: calc(var(--u) * 10) calc(var(--u) * 6) calc(var(--u) * 12); }
    .sticks .ones { border-left: 2px dashed color-mix(in srgb, var(--c-teal) 35%, #fff); }
    .sticks .lab { padding: 0 calc(var(--u) * 10); border-radius: 999px; background: var(--c-tint, #fff9ed); font: 700 max(10px, calc(var(--u) * 11)) / 1.8 var(--font); letter-spacing: .06em; color: #8a5a00; }
    .sticks .row { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--u) * 5); min-height: calc(var(--u) * 96); align-items: flex-end; }
    .bundle { position: relative; width: calc(var(--u) * 30); height: calc(var(--u) * 92); border-radius: calc(var(--u) * 4); background: repeating-linear-gradient(90deg, #d9a35a 0 calc(var(--u) * 2.4), #b97a2e calc(var(--u) * 2.4) calc(var(--u) * 3)); }
    .bundle i { position: absolute; left: calc(var(--u) * -2); right: calc(var(--u) * -2); top: 48%; height: calc(var(--u) * 8); border-radius: calc(var(--u) * 3); background: #d6453b; }
    .stick { width: calc(var(--u) * 5); height: calc(var(--u) * 92); border-radius: calc(var(--u) * 3); background: linear-gradient(90deg, #e2ad66, #b97a2e); }
    .seq { display: flex; justify-content: center; gap: calc(var(--u) * 10); }
    .sc { display: grid; justify-items: center; gap: calc(var(--u) * 4); }
    .sc b { width: calc(var(--u) * 74); height: calc(var(--u) * 84); border-radius: calc(var(--u) * 18); display: grid; place-items: center; background: #fff; border: 2px solid var(--c-soft, var(--line)); box-shadow: 0 4px 0 var(--c-soft, var(--line)); font: 700 calc(var(--u) * 44) var(--c-title); color: var(--c-deep); }
    .sc.gap b { border: 3px dashed var(--c-deep); color: #9c8f78; background: var(--c-tint, #fff9ed); box-shadow: none; }
    .sc.gap.filled b { background: color-mix(in srgb, var(--c-sun) 55%, #fff); color: var(--c-deep); }
    .sc span { font: 700 max(10px, calc(var(--u) * 12)) var(--font); color: var(--c-deep); min-height: 1.2em; }
    .nline { width: 100%; color: #6e4b00; }
    .nline text { font: 600 13px var(--font); fill: #8a7a5c; }
    .nline text.b { font-weight: 800; fill: var(--c-deep); }
    .plates { display: flex; justify-content: center; gap: calc(var(--u) * 8); flex-wrap: wrap; }
    .plate { display: grid; justify-items: center; gap: calc(var(--u) * 2); }
    .plate .kid { width: calc(var(--u) * 38); height: calc(var(--u) * 38); }
    .dish { width: calc(var(--u) * 84); min-height: calc(var(--u) * 64); padding: calc(var(--u) * 8); border-radius: 50%; background: #fff; border: 3px solid #e6dcc5; box-shadow: inset 0 0 0 calc(var(--u) * 6) #f6f0e2; display: flex; flex-wrap: wrap; justify-content: center; align-content: center; gap: calc(var(--u) * 2); }
    .dish img { width: calc(var(--u) * 20); height: calc(var(--u) * 20); }
    .pile { justify-self: center; display: inline-flex; align-items: center; gap: calc(var(--u) * 8); padding: calc(var(--u) * 6) calc(var(--u) * 14); border-radius: 999px; border: 2px solid var(--c-soft, var(--line)); background: #fff; font: 700 max(10px, calc(var(--u) * 14)) var(--font); color: var(--c-deep); cursor: pointer; }
    .pile img { width: calc(var(--u) * 24); height: calc(var(--u) * 24); }
    .pile:disabled { opacity: .6; cursor: default; }
    .storycard { position: relative; padding: calc(var(--u) * 14) calc(var(--u) * 14); border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-soft, var(--line)); }
    .storycard p { font: 400 calc(var(--u) * 21) / 1.45 var(--c-title); color: var(--ink); }
    .storycard .num { font-weight: 700; color: var(--c-deep); }
    .replay { float: right; margin: 0 0 calc(var(--u) * 6) calc(var(--u) * 8); display: grid; justify-items: center; gap: 2px; border: 0; background: none; color: var(--c-deep); font: 700 max(10px, calc(var(--u) * 11)) var(--font); cursor: pointer; }
    .replay svg { width: calc(var(--u) * 40); height: calc(var(--u) * 40); padding: calc(var(--u) * 8); border-radius: 50%; background: var(--c-sun); box-sizing: border-box; }
    .nums { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 10); }
    .num-opt { min-height: calc(var(--u) * 84); border-radius: calc(var(--u) * 20); border: 2px solid var(--c-soft, var(--line)); background: #fff; box-shadow: 0 5px 0 var(--c-soft, var(--line)); font: 700 calc(var(--u) * 40) var(--c-title); color: var(--c-deep); cursor: pointer; }
    .num-opt.sel { background: color-mix(in srgb, var(--c-sun) 60%, #fff); border-color: var(--c-deep); }
    /* Toss the Ball: three balls to catch. */
    .nums.balls { justify-items: center; }
    .balls .num-opt { width: calc(var(--u) * 84); border-radius: 50%; border: 4px solid var(--c-teal); }
  `,
})
export class ChildSet implements OnInit {
  readonly block = input.required<SetBlock>();
  /** The subject's 3D picture, shown on the start card. */
  readonly hero = input<string>('');
  /** The part's time to answer starts with this activity: its start card says so, and SIMULAN starts the clock. */
  readonly readyTimer = input<ReadyInfo | null>(null);
  /** SIMULAN: the child started the activity (and with it the part's timer, when [readyTimer] is set). */
  readonly begin = output<void>();
  readonly clockText = clock;
  readonly readyTime = readyTime;
  readonly readyLines = readyLines;
  readonly finished = output<void>();
  /** The child's BALIK shows (there is a screen before this activity); a press asks the lesson to go back. */
  readonly canBack = input(false);
  readonly back = output<void>();
  /** An English lesson: the child's buttons and lines in English, as on the phone (Plan 07, step 1). */
  readonly english = input(false);
  /** The teacher publishes this page without sound: the note about it says so (voice-note.ts). */
  readonly noSound = input(false);
  /** The part this activity is in has a timer: the guide's minutes are not shown beside it. */
  readonly timed = input(false);
  /** What the child already did here (back to it with BALIK): answered questions stay answered, and a finished
   * activity opens on its checked paper (to look at, not to answer again). */
  readonly saved = input<SetProgress | null>(null);
  /** Each step the child takes, for the lesson to keep. */
  readonly progress = output<SetProgress>();
  /** Each item once it is settled (right, or shown after the second try), for the lesson's end screen. */
  readonly answered = output<{ n: number; right: boolean; firstTry: boolean }>();

  readonly keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0'];
  /** The Type pad's letter side (as on the phone): A to Z with Ñ, the hyphen, then 123, space and erase. */
  readonly letterKeys = [...'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ', '-', 'shift', '123', 'space', '⌫'];
  /** Capital letters or small ones, switched at any time (the answer is checked the same either way). */
  readonly capitals = signal(true);
  readonly at = signal(0);
  readonly typed = signal('');
  /** The side the child switched to (null: the side that fits the key). */
  readonly letterSide = signal<boolean | null>(null);
  readonly chosen = signal<number[]>([]);
  readonly picked = signal<number | null>(null);
  readonly feedback = signal<Feedback>(null);
  readonly tries = signal(0);
  /** Per item: right or not, and (for a missed item) what the child gave on the last try. */
  readonly results = signal<{ right: boolean; firstTry: boolean; given?: string }[]>([]);
  readonly summary = signal(false);
  /** An activity with a word of encouragement opens on it (as on the phone). */
  readonly started = signal(false);

  readonly item = computed(() => this.block().items[this.at()]);
  readonly tiles = computed(() => tilesFor(this.block().items, this.at()));
  readonly chosenWords = computed(() => this.chosen().map((i) => this.tiles()[i]));
  /** Quick Practice, or one of the number activities (each drawn its own way). */
  readonly kind = computed(() => this.block().kind ?? 'practice');
  /** Count and Tap: the objects tapped, in order (each gets its number). */
  readonly tapped = signal<number[]>([]);
  /** Fair Sharing: how many have been dealt onto the plates. */
  readonly dealt = signal(0);
  readonly playing = signal(false);
  /** The guide thinks with the child, cheers (celebrates three in a row), encourages a second try and comforts after a
   * miss. */
  readonly pose = computed<GuidePose>(() => {
    const fb = this.feedback();
    if (fb === 'good') return this.big() ? 'celebrate' : 'cheer';
    if (fb === 'retry' || fb === 'later') return 'encourage';
    if (fb === 'reveal') return 'comfort';
    return this.playing() ? 'listen' : 'think';
  });
  readonly icon = (key?: string) => subjectIcon(key || 'star');
  /** One of AHA's TaRL activities, drawn by its own picture (tarl-scene.ts). */
  readonly tarl = computed(() => {
    const k = this.kind();
    return isTarl(k) ? k : null;
  });
  /** Drawn by tarl-board.ts (charts, frames, the floor box, the wheel, the ball and the basket), or by tarl-scene.ts. */
  readonly board = computed(() => {
    const k = this.kind();
    return isBoard(k) ? k : null;
  });
  readonly scene = computed(() => (this.tarl() && !this.board() ? (this.kind() as SceneKind) : null));
  /** A worked sum filled one box at a time (25 × 4, 35 ÷ 4): its boxes, and the one that is open. */
  readonly steps = computed(() => stepsOf(this.kind(), this.item()));
  readonly step = signal(0);
  /** A box was missed on the way, so the question was not right at the first try. */
  private slipped = false;
  /** The numbers of a chart light up along the teacher's voice: the picture has its own button to hear it. */
  readonly readsAlong = computed(() => this.kind() === 'expchart' || this.item().ask === 'read');
  /** Toss the Ball: the missed balls come back after the last one. */
  readonly secondRound = signal(false);
  /** The child answers on the picture itself: what they have answered there so far. */
  readonly picture = computed(() => answersOnPicture(this.kind(), this.item()));
  readonly onPicture = signal('');
  /** A new try at the same question (the picture starts afresh). */
  readonly attempt = signal(0);
  /** "10–15 min", from AHA's activity guide. */
  readonly minutes = computed(() => {
    const m = kindInfo(this.kind()).minutes;
    return m && !this.timed() ? minutesLabel(m) : '';
  });

  tr(en: string, fil: string): string {
    return this.english() ? en : fil;
  }

  /** The list at the end: the child's own number, where the question asked for one (the teacher's is only an example). */
  ownAt(i: number): string {
    const r = this.results()[i];
    return r?.right && tellsOwnNumber(this.kind(), this.block().items[i]) ? (r.given ?? '') : '';
  }

  /** And what the child gave on an item they missed. */
  missedAt(i: number): string {
    const r = this.results()[i];
    return r && !r.right ? (r.given ?? '') : '';
  }

  /** An answer as it is written out: "300 + 20 + 8", "me-sa". */
  written(answer: string): string {
    return shownAnswer(this.kind(), answer);
  }

  /** After a wrong first try: look at the number again; for words, at the question. */
  lookAgain(): string {
    const k = this.kind();
    // Word Building: a word with the right first and last letters that is not on the teacher's list is not "wrong".
    if (k === 'build') {
      const { first, last } = buildEnds(this.item().prompt);
      if (fitsEnds(this.typed(), first, last)) return this.tr('The first and last letters are right. Try another word.', 'Tama ang simula at dulo. Sumubok ng ibang salita.');
    }
    const words = k === 'syllables' || k === 'flip' || k === 'rhyme' || k === 'build' || k === 'correct' || k === 'letterjump' || k === 'basket';
    return words ? this.tr('Look at it again, then answer.', 'Tingnan muli, saka sumagot.') : this.tr('Look at the number again, then answer.', 'Tingnan muli ang numero, saka sumagot.');
  }
  /** Choices: those made with the activity (number activities), else the right answer and two others from it. */
  readonly options = computed(() => choiceOptions(this.block().items, this.at()));
  readonly locked = computed(() => this.feedback() === 'good' || this.feedback() === 'reveal');

  /** The guide's moment after SURIIN (guide-moment.ts): taps wait while it plays, and the sheet shows when it ends. */
  readonly moment = signal<MomentPlan | null>(null);
  /** With reduced motion the guide does not fly (it changes pose where it stands); taps wait just as long. */
  private readonly still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  readonly flying = computed(() => !!this.moment() && !this.still);
  /** The sheet (right, try again, the right answer) once the guide's moment is over. */
  readonly shown = computed<Feedback>(() => (this.moment() ? null : this.feedback()));
  /** Right first tries in a row: every third is celebrated bigger. */
  readonly big = signal(false);
  private streak = 0;
  private lastMove: CheerMove = 'hop';
  private timer?: ReturnType<typeof setTimeout>;
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  readonly hasAnswer = computed(() => (this.picture() ? !!this.onPicture() : this.block().answer === 'number' ? !!this.typed() : this.block().answer === 'words' ? this.chosen().length > 0 : this.picked() !== null));
  readonly rightCount = computed(() => this.results().filter((r) => r?.right).length);
  /** Quick Practice answered by typing has both sides; the number activities keep the digits only. */
  readonly typePad = computed(() => this.block().answer === 'number' && (this.kind() === 'practice' || this.kind() === 'build'));
  readonly onLetters = computed(() => this.typePad() && (this.letterSide() ?? typePadOpensOnLetters(this.item())));
  /** Words are shown a size smaller than numbers (an empty box: the side that is open). */
  readonly wordSize = computed(() => /[a-zñ]/i.test(this.typed()) || (!this.typed() && this.onLetters()));
  /** The answer box's words, letter by letter (a gap between each; the last word is empty right after a space). */
  readonly answerWords = computed(() => this.typed().split(' ').map((w) => [...w]));
  /** Each key that changes the answer: the caret shows steady again, then blinks. */
  readonly caretTick = signal(0);
  /** The letter just erased, fading where it was. */
  readonly goneChar = signal<{ c: string; k: number }[]>([]);
  private goneTimer?: ReturnType<typeof setTimeout>;

  keyLabel(k: string): string {
    return k === '⌫' ? 'Erase' : k === 'shift' ? 'Capital letters' : k === 'space' ? 'Space' : k === 'ABC' ? 'Letters' : k === '123' ? 'Numbers' : k;
  }

  press(k: string): void {
    if (this.moment()) return;
    const before = this.typed();
    if (k === '⌫') this.typed.set(before.slice(0, -1));
    else if (k === 'ABC' || k === '123') this.letterSide.set(k === 'ABC');
    else if (k === 'shift') this.capitals.update((c) => !c);
    else if (before.length < (this.typePad() ? 40 : 6)) {
      const add = k === 'space' ? ' ' : this.capitals() ? k : k.toLowerCase();
      // No space at the start, and never two in a row.
      if (add !== ' ' || (before && !before.endsWith(' '))) this.typed.set(before + add);
    }
    const after = this.typed();
    if (after !== before) {
      this.caretTick.update((n) => n + 1);
      const out = after.length < before.length ? before.slice(-1).trim() : '';
      this.goneChar.set(out ? [{ c: out, k: this.caretTick() }] : []);
      clearTimeout(this.goneTimer);
      if (out) this.goneTimer = setTimeout(() => this.goneChar.set([]), 240);
    }
    if (this.feedback() === 'retry') this.feedback.set(null);
  }

  /** The answer box keeps its height: the biggest size at which the answer fits on one line, else on two (a word
   * breaks between its letters only when it cannot fit a line by itself). Sizes are in --u, as on the phone. */
  private fitAnswer(): void {
    const txt = this.host.querySelector<HTMLElement>('.disp .txt');
    if (!txt) return;
    const steps = this.wordSize() ? WORD_FIT : DIGIT_FIT;
    for (const brk of [false, true]) {
      txt.classList.toggle('brk', brk);
      for (const [n, lines] of steps) {
        txt.style.fontSize = `calc(var(--u) * ${n})`;
        const px = parseFloat(getComputedStyle(txt).fontSize);
        if (!(px > 0)) return;
        if (txt.scrollWidth <= txt.clientWidth + 1 && Math.round(txt.offsetHeight / (px * 1.12)) <= lines) return;
      }
    }
  }

  pick(i: number): void {
    if (this.moment()) return;
    this.chosen.update((c) => [...c, i]);
    if (this.feedback() === 'retry') this.feedback.set(null);
  }

  unpick(at: number): void {
    if (this.moment()) return;
    this.chosen.update((c) => c.filter((_, k) => k !== at));
  }

  /** Quick Practice: a choice. */
  choose(i: number): void {
    if (!this.moment()) this.picked.set(i);
  }

  /** SURIIN: the answer is checked, the guide has its moment, then the sheet shows. Taps wait until it ends. */
  check(): void {
    if (this.moment()) return;
    const before = this.pose();
    const s = this.block();
    const given = this.picture() ? this.onPicture() : s.answer === 'number' ? this.typed() : s.answer === 'words' ? this.chosenWords().join(' ') : this.options()[this.picked() ?? -1] ?? '';
    const step = this.steps()[this.step()];
    const right = step ? stepRight(step, given) : tellsOwnNumber(this.kind(), this.item()) ? /\d/.test(given) : isRightAnswer(s.answer, this.item(), given);
    // A box of a worked sum is right: the next one opens, with two tries of its own.
    if (step && right && this.step() < this.steps().length - 1) {
      if (this.tries()) this.slipped = true;
      this.tries.set(0);
      this.step.update((n) => n + 1);
      this.typed.set('');
      this.feedback.set(null);
      return;
    }
    const tries = this.tries() + 1;
    this.tries.set(tries);
    const first = right && tries === 1 && !this.slipped;
    // A missed ball waits for the second round, where it gets its second try.
    const later = !right && tries === 1 && this.kind() === 'toss' && !this.secondRound() && s.items.length > 1;
    if (right || tries >= 2) {
      this.results.update((r) => {
        const out = [...r];
        out[this.at()] = { right, firstTry: first, ...(right && !tellsOwnNumber(this.kind(), this.item()) ? {} : { given }) };
        return out;
      });
      this.answered.emit({ n: this.item().n, right, firstTry: first });
    }
    if (first) this.streak++;
    else if (!right) this.streak = 0;
    this.big.set(first && this.streak % 3 === 0);
    this.feedback.set(right ? 'good' : tries >= 2 ? 'reveal' : later ? 'later' : 'retry');
    this.report();
    this.play(right ? (this.big() ? 'streak' : 'right') : tries >= 2 ? 'reveal' : 'retry', before, this.pose());
  }

  /** The guide's moment: a different cheer from the last one; the sheet shows when it ends. */
  private play(kind: MomentKind, from: GuidePose, to: GuidePose): void {
    if (kind === 'right') this.lastMove = nextMove(this.lastMove);
    const host = this.host;
    const place = momentPlace(host, host.querySelector('.head pl-guide'), host.querySelector('.body'), host.closest('.screen'));
    this.moment.set({ kind, from, to, move: this.lastMove, seed: Math.floor(Math.random() * 1e6), ...place });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.moment.set(null), MOMENT_MS[kind]);
  }


  again(): void {
    this.feedback.set(null);
    this.onPicture.set('');
    this.attempt.update((n) => n + 1);
    this.typed.set('');
    this.goneChar.set([]);
    this.chosen.set([]);
    this.picked.set(null);
  }

  next(): void {
    this.again();
    this.big.set(false);
    this.tries.set(0);
    this.tapped.set([]);
    this.dealt.set(0);
    this.letterSide.set(null);
    this.stopItem();
    this.step.set(0);
    this.slipped = false;
    const to = this.following(this.at());
    if (to === null) this.summary.set(true);
    else this.at.set(to);
    this.report();
  }

  /** The question after `at`; for the ball, then the missed ones again (they have had their first try). */
  private following(at: number): number | null {
    const items = this.block().items;
    if (this.kind() !== 'toss') return at >= items.length - 1 ? null : at + 1;
    const open = (from: number) => items.findIndex((_, i) => i >= from && !this.results()[i]);
    const ahead = open(at + 1);
    if (ahead >= 0) {
      if (this.secondRound()) this.tries.set(1);
      return ahead;
    }
    const missed = this.secondRound() ? -1 : open(0);
    if (missed < 0) return null;
    this.secondRound.set(true);
    this.tries.set(1);
    return missed;
  }

  ngOnInit(): void {
    const saved = this.saved();
    if (!saved) return;
    const last = this.block().items.length - 1;
    let at = Math.min(Math.max(0, saved.at), last);
    let tries = saved.tries;
    this.results.set([...saved.results]);
    this.started.set(true);
    if (this.kind() === 'toss' && !saved.done) {
      this.secondRound.set(saved.results.length > at + 1);
      const to = saved.results[at] ? this.following(at) : at;
      if (to === null) this.summary.set(true);
      else this.at.set(to);
      if (to === at) this.tries.set(tries);
      return;
    }
    // A question settled before leaving: on to the next one (after the last, the checked paper).
    if (saved.done || saved.results[at]) {
      if (!saved.done && at < last) {
        at++;
        tries = 0;
      } else {
        this.summary.set(true);
      }
    }
    this.at.set(at);
    this.tries.set(tries);
  }

  private report(): void {
    this.progress.emit({ at: this.at(), tries: this.tries(), results: [...this.results()], done: this.summary() });
  }

  // ---------- Number activities ----------

  constructor() {
    // Hear and Find plays the teacher's voice once when a question opens.
    effect(() => {
      const it = this.item();
      const open = this.started() || !this.block().cheer;
      if (open && (this.kind() === 'hear' || this.tarl()) && it?.audioId && !this.summary()) untracked(() => void this.playItem());
    });
    // The answer box is fitted after each change, before it is painted (and again once the lesson font has loaded).
    afterRenderEffect(() => {
      this.typed();
      this.wordSize();
      this.started();
      this.summary();
      this.at();
      this.fitAnswer();
    });
    afterNextRender(() => void document.fonts?.ready.then(() => this.fitAnswer()));
    inject(DestroyRef).onDestroy(() => {
      this.stopItem();
      clearTimeout(this.timer);
      clearTimeout(this.goneTimer);
    });
  }

  range(n: number): number[] {
    return Array.from({ length: Math.max(0, Math.min(40, Math.floor(n) || 0)) }, (_, i) => i);
  }

  lines(text: string): string[] {
    return text.split('\n').filter((l) => l.trim());
  }

  tens(it: SetItem): number {
    return Math.floor((Number(it.answer) || 0) / 10);
  }

  ones(it: SetItem): number {
    return (Number(it.answer) || 0) % 10;
  }

  /** Before, After, Between: the number cards with the gap where the missing number goes. */
  seq(it: SetItem): { n?: number; gap: boolean; label: string }[] {
    const a = Number(it.answer) || 0;
    if (it.ask === 'before') return [{ gap: true, label: 'bago' }, { n: a + 1, gap: false, label: '' }];
    if (it.ask === 'after') return [{ n: a - 1, gap: false, label: '' }, { gap: true, label: 'pagkatapos' }];
    return [{ n: a - 1, gap: false, label: 'bago' }, { gap: true, label: 'pagitan' }, { n: a + 1, gap: false, label: 'pagkatapos' }];
  }

  /** The number line around the answer (never below 0), with the shown numbers marked. */
  ticks(it: SetItem): { n: number; mark: boolean; gap: boolean }[] {
    const a = Number(it.answer) || 0;
    const start = Math.max(0, a - 4);
    const shown = new Set(this.seq(it).map((c) => (c.gap ? a : c.n!)));
    return Array.from({ length: 9 }, (_, k) => start + k).map((n) => ({ n, mark: shown.has(n), gap: n === a }));
  }

  /** Word Problems: the story's words, numbers in bold. */
  storyWords(text: string): { t: string; num: boolean }[] {
    return text
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => ({ t, num: /\d/.test(t) }));
  }

  tap(o: number): void {
    if (this.moment()) return;
    if (!this.tapped().includes(o)) this.tapped.update((t) => [...t, o]);
  }

  deal(it: SetItem): void {
    if (this.moment()) return;
    if (this.dealt() < (it.total ?? 0)) this.dealt.update((d) => d + 1);
  }

  /** Fair Sharing: what is on plate g after dealing one at a time, plate by plate. */
  dealtTo(g: number, it: SetItem): number {
    const groups = Math.max(1, it.groups ?? 1);
    const d = this.dealt();
    return Math.floor(d / groups) + (g < d % groups ? 1 : 0);
  }

  pickChoice(i: number): void {
    if (this.moment()) return;
    this.picked.set(i);
    if (this.feedback() === 'retry') this.feedback.set(null);
  }

  private audio?: HTMLAudioElement;
  private url = '';

  /** The teacher's recording of this question (Hear and Find, Word Problems). */
  async playItem(): Promise<void> {
    const id = this.item()?.audioId;
    if (!id) return;
    this.stopItem();
    const turn = this.turn;
    this.playing.set(true);
    const blob = await media.sound(id);
    if (turn !== this.turn) return; // stopped, or another one was started, while this one was loading
    if (!blob) return this.playing.set(false);
    this.url = URL.createObjectURL(blob);
    const a = new Audio(this.url);
    this.audio = a;
    a.onended = () => this.playing.set(false);
    this.playing.set(true);
    await a.play().catch(() => this.playing.set(false));
  }

  /** Goes up with every stop, so a recording still loading does not start afterwards. */
  private turn = 0;

  private stopItem(): void {
    this.turn++;
    this.audio?.pause();
    this.audio = undefined;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = '';
    this.playing.set(false);
  }
}

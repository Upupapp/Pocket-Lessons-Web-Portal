import { Component, computed, inject, input, output } from '@angular/core';
import { DataService } from '../core/data.service';
import { DAY_MAX_MINUTES, DAY_MIN_MINUTES, classDays, lessonMinutes } from '../core/day-length';
import { Lesson, plural } from '../core/models';
import { todayPh } from '../core/time';

/**
 * The day a lesson is for, and what that makes of the day for each class it goes to: this lesson and the others
 * already published for the same day, against AHA's 20 to 45 minutes a day (core/day-length.ts).
 */
@Component({
  selector: 'pl-day-field',
  template: `
    <div class="top">
      <label for="day-for">The day this lesson is for</label>
      <input id="day-for" class="input" type="date" [value]="day()" [attr.min]="lesson().publishedAt ? null : today" (change)="pick($event)" />
      <p>Children can open it as soon as it reaches the phone. The day is for adding up their minutes.</p>
    </div>
    @for (c of rows(); track c.id) {
      <div class="cls" [class.over]="c.over" [class.few]="c.few">
        <div class="ln">
          <span class="nm"><strong>{{ c.name }}</strong><small>{{ c.children }}</small></span>
          <span class="sum"><b>{{ c.minutes }}</b> of {{ max }} min</span>
        </div>
        <!-- The bar runs to 60 minutes; the pale band on it is AHA's 20 to 45. -->
        <div class="bar" role="img" [attr.aria-label]="c.minutes + ' minutes that day, of the ' + max + ' AHA gives'">
          <i class="band"></i><i class="own" [style.width.%]="c.ownPct"></i><i class="rest" [style.left.%]="c.ownPct" [style.width.%]="c.restPct"></i>
        </div>
        <p class="what">
          This lesson {{ own() }} min@for (o of c.others; track o.id) { + {{ o.title }} {{ o.minutes }} min }
        </p>
        @if (c.over) {
          <p class="say">More than {{ max }} minutes that day. Choose another day, or {{ act() }} it anyway.</p>
        } @else if (c.few) {
          <p class="say">Under {{ min }} minutes so far: there is room for another lesson that day.</p>
        }
      </div>
    }
  `,
  styles: `
    :host { display: grid; gap: 10px; }
    .top { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; align-items: center; }
    .top label { font-weight: 700; color: var(--title); font-size: 14.5px; }
    .top .input { width: auto; min-height: 40px; padding: 6px 10px; font-weight: 700; }
    .top p { grid-column: 1 / -1; margin: 0; font-size: 13px; line-height: 1.45; color: var(--muted); }
    .cls { display: grid; gap: 6px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--white); }
    .ln { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
    .nm { display: flex; flex-wrap: wrap; gap: 0 8px; align-items: baseline; min-width: 0; overflow-wrap: anywhere; }
    .nm small { font-size: 12.5px; color: var(--muted); }
    .sum { flex: none; font-size: 13px; color: var(--ink-2); }
    .sum b { font: 700 19px var(--serif); color: var(--title); }
    .bar { position: relative; height: 10px; border-radius: 5px; background: var(--surface-2, #f4f7f5); overflow: hidden; box-shadow: inset 0 0 0 1px var(--line); }
    .bar i { position: absolute; top: 0; bottom: 0; }
    .band { left: 33.333%; width: 41.667%; background: var(--accent-tint-2); }
    .own { left: 0; background: var(--accent); }
    .rest { background: #6fa79b; border-left: 2px solid #fff; box-sizing: border-box; }
    .rest[style*="width: 0%"] { display: none; }
    .what { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--muted); overflow-wrap: anywhere; }
    .say { margin: 0; font-size: 13px; font-weight: 700; color: var(--ink-2); }
    .over { border-color: #e0b04d; background: var(--warn-bg); }
    .over .sum b, .over .say { color: var(--warn); }
    .over .own { background: #b27a10; }
    .over .rest { background: #d9ab52; }
    .over .what { color: var(--ink-2); }
    @media (max-width: 479px) { .top { grid-template-columns: 1fr; } .top .input { width: 100%; } }
    @media (pointer: coarse) { .top .input { min-height: 44px; } }
  `,
})
export class DayField {
  private readonly data = inject(DataService);
  readonly lesson = input.required<Lesson>();
  /** YYYY-MM-DD. */
  readonly day = input.required<string>();
  readonly dayChange = output<string>();
  /** What the teacher is about to do with it. */
  readonly act = input<'publish' | 'send'>('publish');
  readonly max = DAY_MAX_MINUTES;
  readonly min = DAY_MIN_MINUTES;
  readonly today = todayPh();

  readonly own = computed(() => lessonMinutes(this.lesson()));
  readonly rows = computed(() => {
    const names = new Map(this.data.classes().map((c) => [c.id, c]));
    const pct = (m: number) => Math.min(100, (m / 60) * 100);
    return classDays(this.lesson(), this.data.lessons(), this.day()).map((d) => {
      const c = names.get(d.classId);
      return {
        id: d.classId,
        name: c?.name ?? 'Another class',
        children: c ? plural(c.children, 'child', 'children') : '',
        minutes: d.minutes,
        others: d.others,
        over: d.minutes > DAY_MAX_MINUTES,
        few: d.minutes < DAY_MIN_MINUTES,
        ownPct: pct(this.own()),
        restPct: Math.max(0, pct(d.minutes) - pct(this.own())),
      };
    });
  });

  pick(e: Event): void {
    const v = (e.target as HTMLInputElement).value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) this.dayChange.emit(v);
  }
}

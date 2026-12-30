import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { ScrollEdges } from '../scroll-edges';
import { Ic } from './ic';
import { Filter, Look, NO_LOOK, isSet, valueOf } from './people-model';

/** The search box and filters above the center cards and above a list; a list has the "Show" buttons too. */
@Component({
  selector: 'pl-people-tools',
  imports: [Ic, ScrollEdges],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.list]': 'list()' },
  template: `
    <label class="field find" [style.width.px]="searchWidth()">
      <span>Search</span><pl-ic n="search" [s]="18" />
      <input class="input" type="search" name="q" autocomplete="off" [placeholder]="search()" [value]="look().q" (input)="set({ q: $any($event.target).value })" />
    </label>
    @if (list() && filters().length) {
      <button type="button" class="btn btn-ghost fold" [class.on]="unfolded()" [attr.aria-expanded]="unfolded()" (click)="unfolded.set(!unfolded())">
        <pl-ic n="filter" [s]="18" />Filters{{ setCount() ? ' (' + setCount() + ')' : '' }}
      </button>
    }
    @for (f of view(); track f.key) {
      <label class="field pick" [class.hid]="list() && !unfolded()" [style.width.px]="f.width">
        <span>{{ f.label }}</span>
        <select class="select" [name]="f.key" [class.set]="f.set" (change)="filter(f.key, $any($event.target).value)">
          <option value="" [selected]="!f.value">{{ f.all }}</option>
          @for (o of f.options; track o.value) { <option [value]="o.value" [selected]="o.value === f.value">{{ o.label }}</option> }
        </select>
      </label>
    }
    @if (shows().length) {
      <div class="field show">
        <span id="show-label">Show</span>
        <div class="seg" role="group" aria-labelledby="show-label" plScrollEdges #edges="scrollEdges" [class.more-l]="edges.left()" [class.more-r]="edges.right()">
          @for (s of shows(); track s.key) {
            <button type="button" #b [class.on]="look().show === s.key" [attr.aria-pressed]="look().show === s.key" (click)="set({ show: s.key }); edges.clear(b)">{{ s.label }} <b>{{ s.n }}</b></button>
          }
        </div>
      </div>
    }
    @if (any()) { <button type="button" class="clear" (click)="clear()">{{ list() ? 'Clear filters' : 'Clear search and filters' }}</button> }
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; }
    .field { gap: 5px; max-width: 100%; }
    .field > span { font-size: 13px; }
    .input, .select { min-height: 40px; padding-block: 7px; }
    .find { position: relative; }
    .find pl-ic { color: var(--muted); }
    .find ::ng-deep .i { position: absolute; left: 13px; bottom: 11px; pointer-events: none; }
    .find .input { padding-left: 40px; }
    .select { text-overflow: ellipsis; }
    .select.set { border-color: var(--accent); background-color: var(--accent-tint); font-weight: 700; color: var(--title); }
    .select.set option { font-weight: 400; background: #fff; }
    .fold { display: none; }
    .seg { display: inline-flex; height: 40px; border: 1px solid var(--line-strong); border-radius: 10px; background: #fff; }
    .seg button {
      display: inline-flex; align-items: center; gap: 7px; padding: 0 13px; border: 0; border-right: 1px solid var(--line); background: none;
      font: 400 14px var(--font); color: var(--ink-2); white-space: nowrap; cursor: pointer;
    }
    .seg button:last-child { border-right: 0; }
    .seg button:hover { color: var(--accent); }
    .seg button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 9px; }
    .seg b { font-variant-numeric: tabular-nums; }
    .seg .on { background: var(--accent-tint); color: var(--title); font-weight: 700; box-shadow: inset 0 0 0 1.5px var(--accent); border-radius: 9px; border-right-color: transparent; }
    .clear { margin-left: auto; min-height: 40px; padding: 0; border: 0; background: none; color: var(--accent); font: 700 14px var(--font); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
    .clear:hover { color: var(--accent-strong); }
    @media (pointer: coarse) { .input, .select, .clear { min-height: 44px; } .seg { min-height: 46px; } .find ::ng-deep .i { bottom: 13px; } }
    /* Phones: the search box takes the whole width; a list keeps its filters behind a button, and "Show" as chips. */
    @media (max-width: 599px) {
      :host { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .field { width: auto !important; min-width: 0; }
      .input, .select { min-height: 44px; }
      .find { grid-column: 1 / -1; }
      .find ::ng-deep .i { bottom: 13px; }
      .clear { grid-column: 1 / -1; margin: 0; justify-self: start; }
      :host(.list) { grid-template-columns: 1fr 1fr auto; }
      :host(.list) .find { grid-column: span 2; }
      :host(.list) .find > span, .show > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
      .fold { display: inline-flex; padding: 0 14px; }
      .fold.on { border-color: var(--accent); color: var(--accent); }
      :host(.list) .pick { grid-column: 1 / -1; }
      .hid { display: none; }
      .show { grid-column: 1 / -1; max-width: none; margin: 2px -16px 0; }
      .seg { height: auto; gap: 8px; padding: 2px 16px; border: 0; background: none; overflow-x: auto; scrollbar-width: none; }
      /* A soft fade where more of them are hidden. */
      .seg.more-r { mask-image: linear-gradient(90deg, #000 calc(100% - 48px), transparent); }
      .seg.more-l { mask-image: linear-gradient(270deg, #000 calc(100% - 48px), transparent); }
      .seg.more-l.more-r { mask-image: linear-gradient(90deg, transparent, #000 48px, #000 calc(100% - 48px), transparent); }
      .seg button, .seg button:last-child { flex: none; min-height: 44px; border: 1px solid var(--line-strong); border-radius: 999px; background: #fff; }
      .seg button.on { border-color: var(--accent); background: var(--accent-tint); border-radius: 999px; box-shadow: inset 0 0 0 1px var(--accent); }
    }
  `,
})
export class PeopleTools<T> {
  readonly search = input.required<string>();
  readonly searchWidth = input(340);
  readonly filters = input.required<Filter<T>[]>();
  /** What the choices of the filters come from. */
  readonly rows = input.required<T[]>();
  readonly shows = input<{ key: string; label: string; n: number }[]>([]);
  readonly look = model.required<Look>();
  /** Above a list, not above the cards. */
  readonly list = input(false);
  readonly unfolded = signal(false);

  readonly view = computed(() => {
    const look = this.look();
    return this.filters().map((f) => {
      const value = valueOf(look, f);
      const options = f.options(this.rows());
      // A choice that nobody here has (carried over from the page) still shows as chosen.
      if (value && !options.some((o) => o.value === value)) options.push({ value, label: value });
      return { key: f.key, label: f.label, all: f.all, width: f.width, options, value, set: isSet(look, f) };
    });
  });
  readonly setCount = computed(() => this.view().filter((f) => f.set).length);
  readonly any = computed(() => !!this.look().q.trim() || this.setCount() > 0);

  set(change: Partial<Look>): void {
    this.look.set({ ...this.look(), ...change });
  }

  filter(key: string, value: string): void {
    this.set({ f: { ...this.look().f, [key]: value } });
  }

  /** "Show" stays: it has its own button for everyone. */
  clear(): void {
    this.look.set({ ...NO_LOOK, show: this.look().show });
  }
}

import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Signal, ViewEncapsulation, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { local } from '../../core/storage';
import { Ic } from './ic';
import { Cell, Col, SortBy, SortValue } from './people-model';

/** True while the screen matches ("(max-width: 599px)"). */
export function media(query: string): Signal<boolean> {
  const list = typeof matchMedia === 'undefined' ? null : matchMedia(query);
  const on = signal(!!list?.matches);
  const change = () => on.set(!!list?.matches);
  list?.addEventListener?.('change', change);
  inject(DestroyRef).onDestroy(() => list?.removeEventListener?.('change', change));
  return on.asReadonly();
}
export const PHONE = '(max-width: 599px)';

interface ViewRow<T> {
  id: string;
  row: T;
  name: string;
  cells: Cell[];
}
/** The widths and row heights chosen by dragging, kept in this browser. */
interface Sizes {
  cols: Record<string, number>;
  rows: Record<string, number>;
}
const NO_SIZES: Sizes = { cols: {}, rows: {} };
const clamp = (n: number, low: number, high: number) => Math.round(Math.min(high, Math.max(low, n)));
/** Rows are drawn in steps, so a list of hundreds opens at once; the room of the others is held below them. */
const STEP = 60;
const ROW_GUESS = 52;

/** The rows of a register, on their own: dragging a column's border does not touch them. */
@Component({
  selector: 'tbody[plRows]',
  imports: [Ic, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (r of rows(); track r.id; let i = $index) {
      @let h = heights()[r.id];
      <tr [class.at]="at() === r.id" [style.height.px]="h ?? null">
        <td class="no">
          {{ i + 1 }}
          @if (!phone()) { <span class="rgrip" (pointerdown)="grabRow.emit({ e: $event, id: r.id })" (dblclick)="fitRow.emit(r.id)"></span> }
        </td>
        @for (c of r.cells; track $index) {
          <td [class]="classes()[$index]">
            <div class="in" [class.cut]="h" [style.max-height.px]="h ? h - 17 : null">
              @for (l of c; track $index) {
                <span class="ln" [class.sub]="l.sub" [class.mk]="l.bits[0].tone">
                  @for (b of l.bits; track $index) {
                    @if (b.tone) { <span class="pill pill-{{ b.tone }}">@if (b.icon) { <pl-ic [n]="b.icon" [s]="13" /> }{{ b.text }}</span> }
                    @else if (b.level) { <span class="lvl" [attr.data-level]="b.level">{{ b.text }}</span> }
                    @else if (b.link) { <a [routerLink]="b.link" [queryParams]="b.query" [attr.aria-label]="b.label">{{ b.text }}</a> }
                    @else { <span [class.soft]="b.soft">{{ b.text }}</span> }
                  }
                </span>
              }
            </div>
          </td>
        }
        @if (filler()) { <td class="fill"></td> }
        <td class="act">
          <button type="button" class="bg-btn" [class.on]="open() === r.id" aria-haspopup="menu" [attr.aria-expanded]="open() === r.id" [attr.aria-label]="'Actions for ' + r.name" (click)="act.emit({ row: r.row, from: $any($event.currentTarget) })"><pl-ic n="menu" [s]="19" /></button>
        </td>
      </tr>
    }
  `,
})
export class RegisterRows<T> {
  readonly rows = input.required<ViewRow<T>[]>();
  readonly classes = input.required<string[]>();
  readonly heights = input.required<Record<string, number>>();
  readonly phone = input(false);
  readonly filler = input(false);
  readonly at = input<string | null>(null);
  readonly open = input<string | null>(null);
  readonly act = output<{ row: T; from: HTMLElement }>();
  readonly grabRow = output<{ e: PointerEvent; id: string }>();
  readonly fitRow = output<string>();
}

/**
 * A school register: two rows of headings, the number and the name fixed at the left and the actions at the right while the
 * rest scrolls. A heading sorts. As in a spreadsheet, a border is dragged to make a column wider or a row taller, and a
 * double-click fits it; the sizes are kept in this browser. Rows and columns come from the page (people-model.ts).
 */
@Component({
  selector: 'pl-register',
  imports: [Ic, RegisterRows],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="sheet" #sheet tabindex="0" role="region" [attr.aria-label]="label()" (scroll)="scrolled()">
      <table class="reg" #table [style.width.px]="total()" [style.--pin.px]="pinned() + 12" [style.--l0]="lefts()[0]" [style.--l1]="lefts()[1]" [style.--l2]="lefts()[2]">
        <colgroup>
          <col [style.width.px]="noW()" />
          @for (w of widths(); track $index) { <col [style.width.px]="w" /> }
          @if (rest() > 0) { <col [style.width.px]="rest()" /> }
          <col [style.width.px]="actW()" />
        </colgroup>
        <thead>
          @if (!phone()) {
            <tr class="band">
              <th class="no" [style.z-index]="70"></th>
              @for (b of bands(); track $index) {
                <th [attr.colspan]="b.n" [class]="b.pin ? 'name p0 edge-l' : ''" [style.z-index]="b.pin ? 69 : 20" scope="colgroup"><span>{{ b.label }}</span></th>
              }
              @if (rest() > 0) { <th></th> }
              <th class="act" [style.z-index]="70"></th>
            </tr>
          }
          <tr class="cols">
            <th class="no" [style.z-index]="phone() ? 20 : 70" scope="col">No.</th>
            @for (c of cols(); track c.key; let i = $index) {
              <th [class]="classes()[i]" [style.z-index]="(c.pin ? 68 : 40) - i" scope="col" [attr.aria-sort]="sort().key === c.key ? (sort().desc ? 'descending' : 'ascending') : null">
                @if (c.sort) {
                  <button type="button" (click)="sortBy(c)" (keydown)="nudge($event, c.key)" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight">{{ c.label }}@if (sort().key === c.key) {<pl-ic [n]="sort().desc ? 'down1' : 'up1'" [s]="15" />}</button>
                } @else { {{ c.label }} }
                @if (!phone()) { <span class="grip" (pointerdown)="grabCol($event, c.key)" (dblclick)="fitCol(i)"></span> }
              </th>
            }
            @if (rest() > 0) { <th></th> }
            <th class="act" [style.z-index]="70" scope="col">@if (phone()) { <span class="sr-only">Actions</span> } @else { Actions }</th>
          </tr>
        </thead>
        <tbody plRows [rows]="shown()" [classes]="classes()" [heights]="sizes().rows" [phone]="phone()" [filler]="rest() > 0" [at]="at()" [open]="open()" (act)="act.emit($event)" (grabRow)="grabRow($event.e, $event.id)" (fitRow)="setRow($event, null)"></tbody>
      </table>
      @if (hidden() > 0) { <div [style.height.px]="hidden() * guess"></div> }
      <ng-content />
    </div>
    @if (drag(); as d) {
      <div class="drag-line" [class.across]="d.row" [style.left.px]="d.row ? null : d.at" [style.top.px]="d.row ? d.at : null"></div>
      <div class="drag-tip" [style.left.px]="d.row ? 60 : d.at + (d.at > avail() - 110 ? -96 : 10)" [style.top.px]="d.row ? d.at + 8 : 36">{{ d.row ? 'Height' : 'Width' }} {{ d.size }}</div>
    }
  `,
  styleUrl: './register.scss',
})
export class Register<T> {
  readonly label = input.required<string>();
  readonly columns = input.required<Col<T>[]>();
  readonly rows = input.required<T[]>();
  readonly rowId = input.required<(row: T) => string>();
  readonly rowName = input.required<(row: T) => string>();
  readonly sortFirst = input.required<SortBy>();
  /** The sizes are kept under this name. */
  readonly keep = input.required<string>();
  /** The row whose window is open, and the one whose panel is. */
  readonly at = input<string | null>(null);
  readonly open = input<string | null>(null);
  readonly act = output<{ row: T; from: HTMLElement }>();

  private readonly sheet = viewChild.required<ElementRef<HTMLElement>>('sheet');
  private readonly table = viewChild.required<ElementRef<HTMLTableElement>>('table');
  readonly phone = media(PHONE);
  readonly guess = ROW_GUESS;
  /** The room for the columns. */
  readonly avail = signal(0);
  private readonly drawn = signal(STEP);

  // ---------------------------------------------------------------- rows
  private readonly sorted = signal<SortBy | null>(null);
  readonly sort = computed(() => this.sorted() ?? this.sortFirst());
  readonly cols = computed(() => this.columns().filter((c) => !c.only || (c.only === 'phone') === this.phone()));
  private readonly view = computed<ViewRow<T>[]>(() => {
    const { key, desc } = this.sort();
    const by = this.columns().find((c) => c.key === key)?.sort;
    const list = this.rows().map((row, i) => ({ row, i, v: by?.(row) }));
    if (by) list.sort((a, b) => compare(a.v, b.v, !!desc) || a.i - b.i);
    const cols = this.cols();
    return list.map(({ row }) => ({ id: this.rowId()(row), row, name: this.rowName()(row), cells: cols.map((c) => c.cell(row)) }));
  });
  readonly shown = computed(() => this.view().slice(0, this.drawn()));
  readonly hidden = computed(() => this.view().length - this.shown().length);

  // ---------------------------------------------------------------- columns
  readonly sizes = signal<Sizes>(NO_SIZES);
  readonly changed = computed(() => Object.keys(this.sizes().cols).length + Object.keys(this.sizes().rows).length > 0);
  readonly noW = computed(() => (this.phone() ? 44 : 48));
  readonly actW = computed(() => (this.phone() ? 58 : 78));
  /** On a larger screen the columns share the room, up to a third more; what is still left stays blank before "Actions". */
  readonly widths = computed(() => {
    const cols = this.cols();
    const first = cols.map((c) => (this.phone() && c.phoneW) || c.w);
    const room = this.avail() - this.noW() - this.actW();
    const grow = clamp((1000 * room) / first.reduce((a, b) => a + b, 0), 1000, 1300) / 1000;
    const kept = this.phone() ? {} : this.sizes().cols;
    const out = cols.map((c, i) => kept[c.key] ?? Math.floor(first[i] * grow));
    const spare = room - out.reduce((a, b) => a + b, 0);
    if (spare > 0 && spare < 40 && !kept[cols[cols.length - 1].key]) out[out.length - 1] += spare;
    return out;
  });
  private readonly sum = computed(() => this.noW() + this.actW() + this.widths().reduce((a, b) => a + b, 0));
  readonly rest = computed(() => Math.max(0, this.avail() - this.sum()));
  readonly total = computed(() => this.sum() + this.rest());
  /** Where each fixed name column stands, and where the scrolling ones begin. */
  readonly lefts = computed(() => {
    let x = this.phone() ? 0 : this.noW();
    return this.cols().filter((c) => c.pin).map((_, i) => ((x += i ? this.widths()[i - 1] : 0), `${x}px`));
  });
  readonly pinned = computed(() => (this.phone() ? 0 : this.noW()) + this.cols().reduce((x, c, i) => x + (c.pin ? this.widths()[i] : 0), 0));
  readonly classes = computed(() => {
    const cols = this.cols();
    const last = cols.filter((c) => c.pin).length - 1;
    return cols.map((c, i) => [c.pin ? `name p${i}` : '', c.plain ? 'plain' : '', c.num ? 'num' : '', c.pin && i === last ? 'edge-l' : ''].filter(Boolean).join(' '));
  });
  /** The row of headings above: neighbours with the same group share one. */
  readonly bands = computed(() => {
    const out: { label: string; n: number; pin: boolean }[] = [];
    for (const c of this.cols()) {
      const b = out.at(-1);
      if (b && b.label === c.band && b.pin === !!c.pin) b.n++;
      else out.push({ label: c.band, n: 1, pin: !!c.pin });
    }
    return out;
  });

  constructor() {
    const gone = inject(DestroyRef);
    afterNextRender(() => {
      this.sizes.set({ ...NO_SIZES, ...local.get<Partial<Sizes>>(`register.${this.keep()}`, {}) });
      const el = this.sheet().nativeElement;
      const measure = () => this.avail.set(el.clientWidth);
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const seen = new ResizeObserver(measure);
      seen.observe(el);
      gone.onDestroy(() => seen.disconnect());
    });
  }

  sortBy(c: Col<T>): void {
    const now = this.sort();
    this.sorted.set({ key: c.key, desc: now.key === c.key ? !now.desc : false });
  }

  /** More rows once the end of the drawn ones comes near. */
  scrolled(): void {
    if (!this.hidden()) return;
    const el = this.sheet().nativeElement;
    const short = el.scrollTop + 2 * el.clientHeight - this.table().nativeElement.offsetHeight;
    if (short > 0) this.drawn.update((n) => n + STEP + Math.ceil(short / ROW_GUESS));
  }

  // ---------------------------------------------------------------- sizes
  /** The border being dragged: where its line is, and the size so far. */
  readonly drag = signal<{ at: number; size: number; row: boolean } | null>(null);

  private save(s: Sizes): void {
    this.sizes.set(s);
    local.set(`register.${this.keep()}`, s);
  }
  private setCol(key: string, w: number): void {
    this.save({ ...this.sizes(), cols: { ...this.sizes().cols, [key]: clamp(w, 48, 900) } });
  }
  setRow(id: string, h: number | null): void {
    const { [id]: _was, ...rows } = this.sizes().rows;
    this.save({ ...this.sizes(), rows: h === null ? rows : { ...rows, [id]: h } });
  }
  /** Every column and row as it was at first. */
  reset(): void {
    this.sizes.set(NO_SIZES);
    local.remove(`register.${this.keep()}`);
  }

  grabCol(e: PointerEvent, key: string): void {
    const i = this.cols().findIndex((c) => c.key === key);
    const from = this.widths()[i];
    this.follow(e, false, from, (by) => clamp(from + by, 48, 900), (w) => this.sizes.update((s) => ({ ...s, cols: { ...s.cols, [key]: w } })));
  }

  grabRow(e: PointerEvent, id: string): void {
    const from = (e.target as HTMLElement).closest('tr')!.offsetHeight;
    this.follow(e, true, from, (by) => clamp(from + by, 28, 480), (h) => this.sizes.update((s) => ({ ...s, rows: { ...s.rows, [id]: h } })));
  }

  /** Follows the pointer from a border until it is let go; the sizes are kept then. */
  private follow(e: PointerEvent, row: boolean, from: number, sizeAt: (by: number) => number, set: (size: number) => void): void {
    if (e.button) return;
    e.preventDefault();
    const grip = e.target as HTMLElement;
    const box = this.sheet().nativeElement.getBoundingClientRect();
    const cell = grip.parentElement!.getBoundingClientRect();
    const edge = row ? cell.bottom - box.top : cell.right - box.left;
    const start = row ? e.clientY : e.clientX;
    let size = from;
    let moved = false;
    let frame = 0;
    const show = () => {
      frame = 0;
      if (moved) set(size);
      this.drag.set({ at: Math.round(edge + size - from), size, row });
    };
    const move = (ev: PointerEvent) => {
      size = sizeAt((row ? ev.clientY : ev.clientX) - start);
      moved ||= size !== from;
      frame ||= requestAnimationFrame(show);
    };
    const end = () => {
      grip.removeEventListener('pointermove', move);
      if (frame) cancelAnimationFrame(frame);
      if (moved) {
        set(size);
        this.save(this.sizes());
      }
      this.drag.set(null);
    };
    grip.setPointerCapture?.(e.pointerId);
    grip.addEventListener('pointermove', move);
    grip.addEventListener('lostpointercapture', end, { once: true });
    this.drag.set({ at: Math.round(edge), size: from, row });
  }

  /** As wide as its longest line (double-click on the border). */
  fitCol(i: number): void {
    const probe = document.createElement('div');
    probe.className = 'reg reg-probe';
    // The heading, then every drawn box of the column.
    for (const tr of Array.from(this.table().nativeElement.querySelectorAll('tr.cols, tbody tr'))) {
      const cell = tr.children[i + 1];
      const line = document.createElement('div');
      line.className = cell.className;
      line.append(...Array.from(cell.childNodes).map((n) => n.cloneNode(true)));
      probe.append(line);
    }
    this.sheet().nativeElement.append(probe);
    const w = Math.max(...Array.from(probe.children).map((x) => (x as HTMLElement).offsetWidth));
    probe.remove();
    this.setCol(this.cols()[i].key, Math.min(640, w + 2));
  }

  /** Alt with the arrow keys on a heading: narrower or wider, without a mouse. */
  nudge(e: KeyboardEvent, key: string): void {
    const by = e.key === 'ArrowRight' ? 10 : e.key === 'ArrowLeft' ? -10 : 0;
    if (!by || !e.altKey || this.phone()) return;
    e.preventDefault();
    this.setCol(key, this.widths()[this.cols().findIndex((c) => c.key === key)] + by);
  }
}

const ORDER = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
/** Empty boxes come last, whichever way the column is sorted. */
function compare(a: SortValue, b: SortValue, desc: boolean): number {
  const none = (v: SortValue) => v === null || v === undefined || v === '';
  if (none(a) || none(b)) return Number(none(a)) - Number(none(b));
  const c = typeof a === 'number' && typeof b === 'number' ? a - b : ORDER.compare(String(a), String(b));
  return desc ? -c : c;
}

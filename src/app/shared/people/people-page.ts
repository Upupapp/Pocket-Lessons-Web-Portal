import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { AdminCenter } from '../../core/admin-models';
import { PageBar } from '../../core/page-bar';
import { ActsPanel } from './acts-panel';
import { Guides } from './guides';
import { Ic } from './ic';
import { Look, NO_LOOK, PeopleConfig, Tag, finder, isSet, matchAll } from './people-model';
import { PeopleList } from './people-list';
import { PeopleTools } from './people-tools';

interface CenterCard {
  id: string | null;
  name: string;
  n: string;
  stats: [string, number][];
  news: Tag[];
}

/**
 * A people page (Teachers and staff, Students, Parents and families, Classes): one card per learning center with its
 * numbers and who is new, and a last card for everyone inactive. "Open" shows a center's list over the whole page. The
 * search and filters here go through every center, and into the list that is opened. The page's own actions are behind
 * one burger button, and its guides behind the "?" at the lower right (layout/admin-shell.ts shows it).
 */
@Component({
  selector: 'pl-people',
  imports: [ActsPanel, Guides, Ic, PeopleList, PeopleTools],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let c = cfg();
    <div class="page-head">
      <div>
        <h1>{{ c.title }}</h1>
        <p>Choose a center to open its list.</p>
      </div>
      <button type="button" class="btn btn-ghost" [class.on]="panel.from() === own" #own aria-haspopup="menu" (click)="openActs(own)"><pl-ic n="menu" />Actions</button>
    </div>

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    <pl-people-tools [search]="c.search" [filters]="c.filters" [rows]="active()" [(look)]="look" />

    @if (cards().length) {
      <div class="centers">
        @for (k of cards(); track k.id) {
          <section class="center" [class.off]="!k.id">
            <h2>{{ k.name }}</h2>
            <p class="n">{{ k.n }}</p>
            <dl>@for (s of k.stats; track s[0]) { <div><dt>{{ s[0] }}</dt><dd>{{ s[1] }}</dd></div> }</dl>
            <div class="news">
              @for (t of k.news; track t.text) { <span class="pill pill-{{ t.tone }}">{{ t.text }}</span> } @empty { {{ k.id ? c.quiet : 'Records are kept. Activate again at any time.' }} }
            </div>
            <button type="button" class="btn" [class.btn-sun]="k.id" [class.btn-ghost]="!k.id" [attr.aria-label]="'Open the list: ' + (k.id ? k.name : c.offTitle)" (click)="open(k.id)">Open</button>
          </section>
        }
      </div>
    } @else if (loaded()) {
      <div class="empty">Nothing in any center matches the search and filters.</div>
    } @else if (!error()) {
      <div class="empty">Loading…</div>
    }

    <aside #drawer class="drawer" popover="manual" aria-label="Guides">
      @if (guiding()) { <pl-guides [topics]="c.guides" (closed)="guide(false)" /> }
    </aside>
    <pl-acts #panel />

    @if (list(); as l) {
      <pl-people-list [cfg]="c" [center]="l.center" [centerName]="nameOf(l.center)" [rows]="l.center ? at(active(), l.center) : inactive()" [start]="l.look" (closed)="list.set(null)" />
    }
  `,
  styles: `
    .page-head { align-items: center; margin-bottom: 20px; }
    .page-head .btn.on { background: var(--accent); border-color: var(--accent); color: #fff; }
    .centers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 16px; margin-top: 20px; }
    .empty { margin-top: 20px; }
    /* The cards beside each other share their rows, so the numbers line up when one name takes two lines. */
    .center { display: grid; grid-row: span 5; grid-template-rows: subgrid; margin-bottom: 16px; padding: 18px 20px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; box-shadow: var(--shadow); }
    h2 { font: 700 20px/1.25 var(--serif); letter-spacing: -.01em; }
    .n { color: var(--muted); font-size: 14px; margin-top: 2px; }
    dl { display: grid; grid-template-columns: 1fr 1fr; column-gap: 20px; margin: 13px 0 0; }
    dl div { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 6px 0; border-top: 1px solid var(--line); font-size: 14px; }
    dt { color: var(--ink-2); }
    dd { margin: 0; font-weight: 700; font-variant-numeric: tabular-nums; }
    .news { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-height: 27px; margin: 10px 0 14px; font-size: 13.5px; color: var(--muted); }
    .center .btn { min-height: 40px; }
    .center.off { background: var(--surface-2); border-color: var(--line-strong); }
    @media (pointer: coarse) { .center .btn { min-height: 44px; } }
    /* The guides of the page: a panel at the right of the screen, above everything. */
    .drawer { position: fixed; inset: 84px 40px 24px auto; margin: 0; padding: 0; width: 376px; height: auto; border: 0; background: none; overflow: visible; }
    .drawer:popover-open { display: flex; animation: slide .2s cubic-bezier(.2, .8, .2, 1) both; }
    .drawer pl-guides { flex: 1; box-shadow: 0 18px 44px -14px rgba(20, 27, 24, .42); }
    @container page (max-width: 1080px) { h2 { font-size: 18px; } }
    @container page (max-width: 979px) { h2 { font-size: 19px; } .centers { grid-template-columns: repeat(2, minmax(0, 1fr)); } .drawer { right: 24px; } }
    @container page (max-width: 599px) { h2 { font-size: 20px; } .centers { grid-template-columns: 1fr; } }
    @media (max-width: 599px) {
      .page-head { margin-bottom: 14px; }
      .page-head .btn { display: none; }
      .centers { margin-top: 16px; }
      .center { padding: 16px 18px; }
      .drawer { inset: 0; width: 100%; height: 100%; }
    }
    @keyframes slide { from { opacity: 0; transform: translateX(18px); } }
    @media (prefers-reduced-motion: reduce) { .drawer:popover-open { animation: none; } }
  `,
})
export class PeoplePage<T> {
  readonly cfg = input.required<PeopleConfig<T>>();
  readonly centers = input.required<AdminCenter[]>();
  readonly active = input.required<T[]>();
  readonly inactive = input.required<T[]>();
  readonly loaded = input(false);
  readonly error = input('');

  readonly look = signal<Look>(NO_LOOK);
  /** The list on screen; center null: everyone inactive. */
  readonly list = signal<{ center: string | null; look: Look } | null>(null);
  readonly guiding = signal(false);
  private readonly drawer = viewChild.required<ElementRef<HTMLElement>>('drawer');
  private readonly panel = viewChild.required(ActsPanel);

  readonly cards = computed<CenterCard[]>(() => {
    if (!this.loaded()) return [];
    const c = this.cfg();
    const look = this.look();
    // A filter with a start of its own (the school year) says what is counted; the others say what is looked for.
    const first = c.filters.filter((f) => f.start);
    const rest = c.filters.filter((f) => !f.start);
    const looking = !!look.q.trim() || rest.some((f) => isSet(look, f));
    const has = finder(look.q, c.list.text);
    const some = (n: number, all: number) => `${n} of ${all} ${c.unit[all === 1 ? 0 : 1]}`;
    const out: CenterCard[] = [];
    for (const center of this.centers()) {
      const all = this.at(this.active(), center.id).filter((r) => matchAll(r, look, first));
      const rows = looking ? all.filter((r) => matchAll(r, look, rest) && has(r)) : all;
      if (looking && !rows.length) continue;
      out.push({ id: center.id, name: center.name, n: looking ? some(rows.length, all.length) : c.list.count(all), stats: c.stats(rows), news: c.news(rows) });
    }
    // The inactive ones follow the search, and the filters their own list has.
    const both = c.filters.filter((f) => c.off.filters.some((x) => x.key === f.key));
    const offLooking = !!look.q.trim() || both.some((f) => isSet(look, f));
    const hasOff = finder(look.q, c.off.text);
    const off = this.inactive().filter((r) => matchAll(r, look, both) && hasOff(r));
    if (off.length || !offLooking) {
      const n = this.inactive().length;
      out.push({ id: null, name: 'Inactive', n: `${offLooking ? some(off.length, n) : `${n} ${c.unit[n === 1 ? 0 : 1]}`}, from all centers`, stats: c.offStats(off), news: [] });
    }
    return out;
  });

  constructor() {
    const bar = inject(PageBar);
    const items = { guides: () => this.guide(!this.guiding()), open: this.guiding, actions: (from: HTMLElement) => this.openActs(from) };
    bar.items.set(items);
    inject(DestroyRef).onDestroy(() => bar.items() === items && bar.items.set(null));
  }

  at(rows: T[], centerId: string): T[] {
    return rows.filter((r) => this.cfg().centerId(r) === centerId);
  }

  nameOf(centerId: string | null): string {
    return this.centers().find((c) => c.id === centerId)?.name ?? '';
  }

  /** Opens a center's list (null: the inactive ones) with what is looked for here, or with a look of its own. */
  open(center: string | null, own?: Partial<Look>): void {
    const { q, f } = this.look();
    // The Status box of a page and the "Show" buttons of its lists are the same choice.
    const { show, ...rest } = f;
    this.guide(false);
    this.list.set({ center, look: { q, show: (center && show) || '', f: rest, ...own } });
  }

  openActs(from: HTMLElement): void {
    this.panel().toggle(from, { title: 'Actions', sub: this.cfg().title, acts: this.cfg().acts(null) });
  }

  guide(on: boolean): void {
    if (on === this.guiding()) return;
    this.guiding.set(on);
    const el = this.drawer().nativeElement;
    if (on) el.showPopover?.();
    else el.hidePopover?.();
  }
}

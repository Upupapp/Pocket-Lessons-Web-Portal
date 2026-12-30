import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { ActsPanel } from './acts-panel';
import { Guides } from './guides';
import { Ic } from './ic';
import { Look, PeopleConfig, finder, matchAll } from './people-model';
import { PeopleTools } from './people-tools';
import { PHONE, Register, media } from './register';

let next = 0;

/**
 * The list of one center, or of everyone inactive: a window over the whole page, the side menu too, with a school register,
 * search and filters. The actions of a row are behind its burger button, the list's own behind "Actions", and the guides
 * behind "?". Esc closes the guides first, then the list.
 */
@Component({
  selector: 'pl-people-list',
  imports: [ActsPanel, Guides, Ic, PeopleTools, Register],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  template: `
    @let c = cfg();
    <dialog #dlg class="over" [class.closing]="closing()" [attr.aria-labelledby]="titleId" (cancel)="escape($event)" (close)="closed.emit()" (pointerdown)="pressed($event)" (click)="outside($event)">
      <div class="pop">
        <header class="pop-head">
          <div>
            <h2 [id]="titleId" tabindex="-1" #title>{{ phone() || !center() ? (center() ? c.title : c.offTitle) : c.title + ' of ' + centerName() }}</h2>
            <p>{{ sub() }}</p>
          </div>
          @if (acts().length && !phone()) {
            <button type="button" class="btn btn-ghost" [class.on]="panel.from() === ownBtn" #ownBtn aria-haspopup="menu" (click)="openOwn(ownBtn)"><pl-ic n="menu" />Actions</button>
          }
          <button type="button" class="x" aria-label="Close" (click)="close()"><pl-ic n="x" [s]="18" /></button>
        </header>
        <pl-people-tools [list]="true" [search]="part().search" [searchWidth]="part().searchWidth" [filters]="part().filters" [rows]="rows()" [shows]="shows()" [(look)]="look" />
        <div class="pop-body">
          <pl-register
            [label]="center() ? c.title + ' of ' + centerName() : c.offTitle" [columns]="part().cols" [rows]="found()" [rowId]="c.id" [rowName]="part().name" [sortFirst]="part().sort"
            [keep]="c.key + (center() ? '' : '.inactive')" [at]="at()" [open]="panel.from() && panel.from() !== own() ? at() : null" (act)="openRow($event.row, $event.from)"
          >
            @if (!found().length) { <p class="empty">{{ rows().length ? 'Nothing here matches the search and filters.' : part().empty }}</p> }
          </pl-register>
          @if (guiding()) { <pl-guides [topics]="c.guides" (closed)="guiding.set(false)" /> }
        </div>
        <footer class="pop-foot">
          @if (!phone()) {
            <span><strong>{{ found().length }}</strong> of {{ whole().length }} {{ c.unit[whole().length === 1 ? 0 : 1] }}</span>
            <span class="tip"><pl-ic n="size" [s]="19" />Drag a border to make a column wider or a row taller. Double-click it to fit.</span>
            @if (reg().changed()) { <button type="button" class="reset" (click)="reg().reset()">Original sizes</button> }
          } @else if (acts().length) {
            <button type="button" class="btn btn-ghost" #phoneBtn aria-haspopup="menu" (click)="openOwn(phoneBtn)"><pl-ic n="menu" />Actions</button>
          }
          <button type="button" class="q" [class.on]="guiding()" [attr.aria-expanded]="guiding()" aria-label="Guides" (click)="guiding.set(!guiding())">?</button>
        </footer>
      </div>
      <pl-acts #panel />
    </dialog>
  `,
  styles: `
    .over {
      position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 24px; box-sizing: border-box; border: 0; background: none; color: var(--ink); overflow: hidden;
    }
    .over:not([open]) { display: none; }
    .over::backdrop { background: rgba(20, 27, 24, .45); backdrop-filter: blur(2px); animation: fade .2s ease both; }
    .over.closing::backdrop { animation: fade .17s ease reverse both; }
    .pop {
      position: relative; display: flex; flex-direction: column; height: 100%; background: #fff; border-radius: 18px; box-shadow: 0 24px 60px -20px rgba(0, 0, 0, .45);
      container: pop / inline-size; animation: rise .24s cubic-bezier(.2, .8, .2, 1) both;
    }
    .closing .pop { animation: sink .17s ease-in both; }
    .pop-head { flex: none; display: flex; align-items: center; gap: 12px; padding: 18px 24px 0; }
    .pop-head > div { margin-right: auto; min-width: 0; }
    h2 { font: 700 24px/1.2 var(--serif); letter-spacing: -.01em; color: var(--title); outline: none; overflow-wrap: anywhere; }
    .pop-head p { margin-top: 3px; font-size: 14px; color: var(--muted); }
    .btn { min-height: 40px; }
    .btn.on { background: var(--accent); border-color: var(--accent); color: #fff; }
    .x { flex: none; width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--line-strong); background: #fff; color: var(--ink-2); display: grid; place-items: center; cursor: pointer; }
    .x:hover { border-color: var(--accent); color: var(--accent); }
    .x:focus-visible, .q:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    pl-people-tools { flex: none; padding: 14px 24px; }
    .pop-body { position: relative; flex: 1; min-height: 0; display: flex; gap: 16px; padding: 0 24px; }
    pl-guides { flex: none; width: 376px; }
    .pop-foot { flex: none; display: flex; align-items: center; gap: 18px; min-height: 60px; padding: 0 24px; font-size: 13.5px; color: var(--muted); }
    .pop-foot strong { color: var(--ink); font-variant-numeric: tabular-nums; }
    .tip { display: inline-flex; align-items: center; gap: 8px; }
    .reset { padding: 6px 0; border: 0; background: none; font: 700 13.5px var(--font); color: var(--accent); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
    .q {
      flex: none; margin-left: auto; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 50%; border: 0; background: var(--accent); color: #fff; font: 700 20px/1 var(--font); cursor: pointer;
      box-shadow: 0 1px 2px rgba(20, 27, 24, .2), 0 10px 22px -10px rgba(15, 77, 67, .7);
    }
    .q:hover { background: var(--accent-strong); }
    .q.on { background: #fff; color: var(--accent); box-shadow: inset 0 0 0 2px var(--accent); }
    @media (pointer: coarse) { .btn { min-height: 44px; } .x, .q { width: 44px; height: 44px; } }
    /* Less room: the guides lie over the right side of the list instead of beside it. */
    @container pop (max-width: 1039px) {
      pl-guides { position: absolute; z-index: 95; top: 0; bottom: 0; right: 24px; width: min(376px, calc(100% - 48px)); box-shadow: 0 18px 44px -14px rgba(20, 27, 24, .42); }
      .tip { font-size: 13px; }
    }
    @container pop (max-width: 760px) { .tip { display: none; } }
    /* Phones: the list fills the screen; the actions and the guides are at the bottom. */
    @media (max-width: 599px) {
      .over { padding: 0; }
      .pop { border-radius: 0; animation: up .22s cubic-bezier(.2, .8, .2, 1) both; }
      .pop-head { align-items: flex-start; padding: 12px 14px 12px 16px; }
      h2 { font-size: 21px; }
      .x { width: 44px; height: 44px; }
      pl-people-tools { padding: 0 16px 12px; }
      .pop-body { position: static; padding: 0; }
      pl-guides { inset: 0; width: 100%; padding-top: 4px; }
      .pop-foot { gap: 12px; min-height: 0; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); }
      .pop-foot .btn { flex: 1; min-height: 44px; }
      .q { width: 44px; height: 44px; font-size: 22px; }
    }
    @keyframes rise { from { opacity: 0; transform: translateY(14px) scale(.985); } }
    @keyframes sink { to { opacity: 0; transform: translateY(10px) scale(.99); } }
    @keyframes up { from { opacity: 0; transform: translateY(28px); } }
    @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .pop, .closing .pop, .over::backdrop { animation: none; } }
  `,
})
export class PeopleList<T> {
  readonly cfg = input.required<PeopleConfig<T>>();
  /** Null: everyone inactive, from all centers. */
  readonly center = input<string | null>(null);
  readonly centerName = input('');
  readonly rows = input.required<T[]>();
  /** The search and filters it opens with. */
  readonly start = input.required<Look>();
  readonly closed = output<void>();

  readonly titleId = `people-list-${++next}`;
  readonly phone = media(PHONE);
  readonly closing = signal(false);
  readonly guiding = signal(false);
  readonly look = linkedSignal(() => this.start());
  /** The row last worked with: it stays tinted, so it is easy to find again. */
  readonly at = signal<string | null>(null);
  readonly own = signal<HTMLElement | null>(null);
  readonly panel = viewChild.required(ActsPanel);
  readonly reg = viewChild.required<Register<T>>(Register);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  readonly part = computed(() => (this.center() ? this.cfg().list : this.cfg().off));
  readonly acts = computed(() => (this.center() ? this.cfg().acts(this.center()) : []));
  /** Everyone on the list; for classes, of the school year chosen. */
  readonly whole = computed(() => {
    const first = this.part().filters.filter((f) => f.start);
    return first.length ? this.rows().filter((r) => matchAll(r, this.look(), first)) : this.rows();
  });
  readonly shows = computed(() =>
    this.part()
      .shows.map((s) => ({ key: s.key, label: s.label, rare: s.rare, n: this.whole().filter((r) => s.match(r)).length }))
      .filter((s) => !s.rare || s.n || s.key === this.look().show),
  );
  readonly found = computed(() => {
    const { filters, shows, text } = this.part();
    const look = this.look();
    const has = finder(look.q, text);
    const show = shows.find((s) => s.key === look.show);
    return this.whole().filter((r) => (!show || show.match(r)) && matchAll(r, look, filters) && has(r));
  });
  private readonly less = computed(() => this.found().length < this.whole().length);
  readonly sub = computed(() => {
    const c = this.cfg();
    const n = this.phone() && this.less() ? `${this.found().length} of ${this.whole().length} ${c.unit[this.whole().length === 1 ? 0 : 1]}` : this.part().count(this.whole());
    if (this.phone()) return this.center() ? `${this.centerName()} · ${n}` : `${n}, from all centers`;
    return this.center() ? `${n} · ${c.marked}` : `${n}, from all centers · their records are kept, with no time limit to activate them again`;
  });

  constructor() {
    afterNextRender(() => {
      const el = this.dlg().nativeElement;
      el.showModal();
      this.title().nativeElement.focus({ preventScroll: true });
    });
    inject(DestroyRef).onDestroy(() => {
      const el = this.dlg().nativeElement;
      if (el.open) el.close();
    });
  }

  openRow(row: T, from: HTMLElement): void {
    this.own.set(null);
    this.at.set(this.cfg().id(row));
    const p = this.part();
    this.panel().toggle(from, { title: p.name(row), sub: p.who(row), acts: p.acts(row), heading: true });
  }

  openOwn(from: HTMLElement): void {
    this.own.set(from);
    this.panel().toggle(from, { title: 'Actions', sub: `${this.cfg().title} · ${this.centerName()}`, acts: this.acts() });
  }

  // ---------------------------------------------------------------- closing
  escape(e: Event): void {
    if (e.target !== this.dlg().nativeElement) return;
    e.preventDefault();
    if (this.guiding()) this.guiding.set(false);
    else this.close();
  }

  close(): void {
    if (this.closing()) return;
    const still = typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.closing.set(true);
    setTimeout(() => this.dlg().nativeElement.close(), still ? 0 : 160);
  }

  private downOutside = false;
  pressed(e: PointerEvent): void {
    this.downOutside = e.target === this.dlg().nativeElement;
  }
  /** A click on the dimmed edge of the page closes it (not the end of a drag that began in the list). */
  outside(e: MouseEvent): void {
    if (this.downOutside && e.target === this.dlg().nativeElement) this.close();
    this.downOutside = false;
  }
}

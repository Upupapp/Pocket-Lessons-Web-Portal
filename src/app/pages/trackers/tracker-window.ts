import { Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { api } from '../../core/api';
import { describeError, Processing } from '../../core/processing';
import { clockAt, todayPh } from '../../core/time';
import { PreviewSection, TrackerPreview, TrackerRow, TrackerTypeInfo } from '../../core/tracker-types';
import { downloadBlob } from '../../core/xlsx';
import { FormDialog } from '../../shared/form-dialog';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** The person's own day, as the tracker page counts it (YYYY-MM-DD). */
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayOf = (iso: string) => new Date(`${iso}T00:00:00Z`);
/** The day of an ISO time in the Philippines (YYYY-MM-DD). */
const phDay = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
const daysBefore = (a: string, b: string) => Math.round((+dayOf(b) - +dayOf(a)) / 86_400_000);
/** "today", "yesterday", "Dec 8" (and the year when it is not this year). */
export function savedWhen(iso: string): string {
  const d = phDay(iso), now = todayPh(), gap = daysBefore(d, now);
  if (gap === 0) return 'today';
  if (gap === 1) return 'yesterday';
  const t = dayOf(d);
  return `${MONTHS[t.getUTCMonth()].slice(0, 3)} ${t.getUTCDate()}${d.slice(0, 4) === now.slice(0, 4) ? '' : `, ${d.slice(0, 4)}`}`;
}
/** The tracker's own name: its title up to the first " · " ("TaRL Pagbasa"). */
export const trackerName = (r: { title: string; program: string }) => r.title.split(' · ')[0] || r.program;
/** AHA's colour rule for rates: 75% and up good, 50–74% to watch, below 50% low. */
const rateCls = (v: number) => (v >= 75 ? 'good' : v >= 50 ? 'warn' : 'bad');

const NO_W = 30, CALC_W = 68, DAY_MIN = 42, DAY_MAX = 56, ROWS = 7;

interface Col {
  date: string;
  wd: string;
  dn: number;
  state: PreviewSection['states'][number];
  mstart: boolean;
}
interface Cell {
  cls: string;
  mark: string;
}

/**
 * One tracker open on the Trackers page (13 Dec, the design the user chose): its own sheet, small. The header says the
 * program and its last save; the tabs are its class sheets (Summary opens the tracker's summary); the grid shows the
 * last class days that fit, today's column in green, P / E / A as on the tracker, and each achiever's month so far.
 * The footer says today's marking (or the last class) and the month's rate, with "Continue marking" on a class day.
 */
@Component({
  selector: 'pl-tracker-window',
  imports: [RouterLink, FormDialog],
  template: `
    <header class="win-h">
      <span class="fi" aria-hidden="true">
        <svg class="i" viewBox="0 0 24 24"><path d="M7 3.5h7l4.5 4.5v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8.5h5" /><path d="M8.8 12h6.4v5.2H8.8zM8.8 14.6h6.4M12 12v5.2" /></svg>
      </span>
      <div class="t">
        <h3>{{ name() }}</h3>
        <span class="sub" [title]="subLine()">{{ subLine() }}</span>
      </div>
      <span class="pill saved" [class.pill-teal]="saved().fresh" [class.pill-grey]="!saved().fresh">
        <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="m8.4 12.2 2.5 2.5 4.8-5" /></svg>{{ saved().text }}
      </span>
      @if (row().canTrash) {
        <button type="button" class="wtrash" (click)="trash.emit(row())" title="Move to Trash" [attr.aria-label]="'Move ' + name() + ' to the Trash'">
          <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" /></svg>
        </button>
      }
    </header>

    <nav class="tabs" [attr.aria-label]="'Class sheets of ' + name()">
      <a class="tab" [routerLink]="link()" [queryParams]="{ section: 'sum' }">
        <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-8" /><path d="M12 20V5" /><path d="M19 20v-5" /></svg>Summary
      </a>
      @for (s of preview()?.sections ?? []; track s.key) {
        <button type="button" class="tab" [class.on]="s.key === shown()?.key" [attr.aria-pressed]="s.key === shown()?.key" (click)="pick.set(s.key)">
          {{ s.name }} <span class="n">{{ s.achievers }}</span>
        </button>
      }
    </nav>

    <div class="grid" [attr.aria-busy]="!preview() && !failed()" (click)="openShown()">
      @if (shown(); as s) {
        <table class="ms">
          <caption class="sr-only">{{ s.name }}: {{ cols().length ? 'the last ' + cols().length + ' class days' : 'no class days yet' }}, and each achiever’s {{ monthName() }} so far</caption>
          <colgroup>
            <col [style.width.px]="noW" />
            <col [style.width.px]="nameW()" />
            @for (c of cols(); track c.date) { <col [style.width.px]="dayW()" /> }
            <col [style.width.px]="calcW" />
            @if (fill()) { <col /> }
          </colgroup>
          <thead>
            <tr class="mb">
              <th colspan="2" class="freeze"></th>
              @for (m of band(); track m.key) { <th [attr.colspan]="m.span" [class.mstart]="!$first" scope="colgroup">{{ m.label }}</th> }
              <th class="mstart"></th>
              @if (fill()) { <th></th> }
            </tr>
            <tr class="dh">
              <th colspan="2" class="nh freeze" scope="col">Achiever’s Name</th>
              @for (c of cols(); track c.date) {
                <th class="d" scope="col" [class.today]="c.state === 'today'" [class.off]="c.state === 'off'" [class.mstart]="c.mstart" [title]="dayTitle(c)">
                  <span class="wd">{{ c.wd }}</span><span class="dn">{{ c.dn }}</span>
                </th>
              }
              <th class="ch mstart" scope="col">Present<br />in {{ monthShort() }}</th>
              @if (fill()) { <th class="fill">@if (!cols().length) { <span class="nodays">No class days yet</span> }</th> }
            </tr>
          </thead>
          <tbody>
            @for (r of lines(); track $index) {
              <tr>
                <td class="no">{{ r.no || '' }}</td>
                <td class="nm freeze" [title]="r.name">{{ r.name }}</td>
                @for (c of r.cells; track $index) {
                  <td [class]="c.cls">
                    @switch (c.mark) {
                      @case ('P') { <span class="mk P">P</span> }
                      @case ('E') { <span class="mk E">E</span> }
                      @case ('A') { <span class="mk A">A</span> }
                      @case ('todo') { <span class="mk todo"><span class="sr-only">not marked yet</span></span> }
                    }
                  </td>
                }
                <td class="calc mstart">
                  @if (r.name) {
                    @if (r.n) { {{ r.p }}<span class="of">/{{ r.n }}</span> } @else { <span class="of">–</span> }
                  }
                </td>
                @if (fill()) { <td></td> }
              </tr>
            }
          </tbody>
        </table>
      } @else if (failed()) {
        <p class="state bad" role="alert">This sheet could not be shown: {{ failed() }}</p>
      } @else if (preview()) {
        <p class="state">No class sheets yet. Open the tracker to add the first class.</p>
      } @else {
        <div class="skel" aria-hidden="true">@for (k of skeleton; track k) { <i></i> }</div>
        <span class="sr-only">Opening the sheet…</span>
      }
    </div>

    <footer class="win-f">
      <p class="t">
        @if (shown(); as s) {
          @if (s.today; as td) {
            <b>Today, {{ s.name }}:</b>
            {{ !td.of ? 'no achiever to mark' : td.marked === td.of ? 'all ' + td.of + ' marked' : td.marked + ' of ' + td.of + ' marked' }}
          } @else if (s.last) {
            <b>Last class:</b> {{ longWeekday(s.last) }}
          } @else {
            <b>No class marked yet</b>
          }
          <br />
          @if (s.month.n) {
            {{ monthName() }} so far: <b [class]="rate().cls">{{ rate().text }}</b> present
          } @else {
            No class marked in {{ monthName() }} yet
          }
        } @else {
          <b>{{ row().classes ?? 0 }} {{ row().classes === 1 ? 'section' : 'sections' }}</b> · last saved {{ savedWhenText() }}
        }
      </p>
      <div class="acts">
        @if (marking(); as m) {
          <a class="btn btn-ghost btn-sm" [routerLink]="link()" [queryParams]="{ section: m.key }">Open tracker</a>
          <a class="btn btn-primary btn-sm" [routerLink]="link()" [queryParams]="{ section: m.key, mark: 1 }">
            <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="4" width="15" height="17" rx="2.5" /><path d="M9 3h6v2.5H9z" /><path d="m8.8 13.2 2.2 2.2 4.4-4.6" /></svg>{{ m.started ? 'Continue marking' : 'Mark today' }}
          </a>
        } @else {
          @if (exportable()) {
            <button type="button" class="btn btn-ghost btn-sm" (click)="exportFile($event)">
              <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10.5" /><path d="m7.5 10 4.5 4.5 4.5-4.5" /><path d="M5 19.5h14" /></svg>Export AHA file
            </button>
          }
          <a class="btn btn-primary btn-sm" [routerLink]="link()" [queryParams]="shown() ? { section: shown()!.key } : {}">Open tracker</a>
        }
      </div>
    </footer>

    @if (exportNote(); as n) {
      <pl-form-dialog #xn title="AHA’s file is ready" [lead]="n.name" (closed)="exportNote.set(null)">
        <p class="xn-lead">AHA’s file has no place for these, so they stay in Pocket Lessons:</p>
        <ul class="xn-list">
          @for (l of n.lines; track $index) { <li>{{ l }}</li> }
        </ul>
        <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="xn.close()">OK</button></div>
      </pl-form-dialog>
    }
  `,
  styles: `
    :host {
      --line-soft: #eef1ee; --hatch: repeating-linear-gradient(135deg, #f2f4f2 0 5px, #e6ebe8 5px 10px);
      display: flex; flex-direction: column; min-width: 0; background: var(--surface); border: 1px solid var(--line);
      border-radius: 16px; box-shadow: var(--shadow-raise); overflow: hidden; container-type: inline-size;
    }
    svg.i { width: 18px; height: 18px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }

    .win-h { min-height: 60px; flex: none; display: flex; align-items: center; gap: 12px; padding: 8px 14px; border-bottom: 1px solid var(--line); }
    .fi { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; flex: none; background: var(--accent-tint); color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent-tint-2); }
    .win-h .t { min-width: 0; flex: 1; }
    h3 { margin: 0; font: 700 19px/1.15 var(--serif); color: var(--title); letter-spacing: -0.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .sub { display: block; margin-top: 2px; font-size: 12.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .saved { flex: none; }
    .saved svg.i { width: 14px; height: 14px; stroke-width: 2.4; }
    .wtrash {
      flex: none; width: 34px; height: 34px; margin-right: -4px; border-radius: 9px; border: 1px solid transparent; background: none; padding: 0;
      display: grid; place-items: center; color: var(--icon); cursor: pointer;
    }
    .wtrash svg.i { width: 17px; height: 17px; }
    .wtrash:hover { color: var(--bad); background: var(--bad-bg); border-color: #ecc8c1; }
    .wtrash:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    @media (pointer: coarse) { .wtrash { width: 44px; height: 44px; } }

    .tabs { height: 38px; flex: none; display: flex; align-items: stretch; padding-left: 4px; border-bottom: 1px solid var(--line); overflow-x: auto; scrollbar-width: thin; }
    .tab {
      display: flex; align-items: center; gap: 6px; padding: 0 9px; border: 0; background: none; font: 700 12.5px/1 var(--font); color: var(--muted);
      white-space: nowrap; text-decoration: none; cursor: pointer; flex: none;
    }
    .tab svg.i { width: 14px; height: 14px; color: var(--icon); }
    .tab .n { font-weight: 400; color: var(--faint); }
    .tab:hover { color: var(--title); background: var(--surface-2); }
    .tab.on { color: var(--title); box-shadow: inset 0 -2px 0 var(--accent); }
    .tab:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 4px; }

    .grid { flex: none; cursor: pointer; min-height: 257px; }
    table.ms { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; font-variant-numeric: tabular-nums; }
    .ms th, .ms td { padding: 0; text-align: center; vertical-align: middle; border-bottom: 1px solid var(--line); white-space: nowrap; overflow: hidden; }
    .ms thead th { background: var(--surface-2); font-weight: 700; }
    .ms .mb th { height: 20px; font-size: 11px; color: var(--title); text-align: left; padding-left: 7px; border-bottom-color: var(--line-soft); text-overflow: clip; }
    .ms .mstart { border-left: 1px solid var(--line-strong); }
    .ms .dh th { height: 40px; }
    .ms th.d { line-height: 1.1; }
    .ms th.d .wd { display: block; font-size: 10.5px; font-weight: 400; color: var(--muted); }
    .ms th.d .dn { display: block; margin-top: 1px; font-size: 13.5px; font-weight: 700; color: var(--ink); }
    .ms th.d.today { background: var(--accent); }
    .ms th.d.today .wd, .ms th.d.today .dn { color: #fff; }
    .ms th.d.off, .ms td.off { background: var(--hatch); }
    .ms th.nh { text-align: left; padding: 0 8px 6px; vertical-align: bottom; font-size: 12px; color: var(--ink-2); }
    .ms th.ch { vertical-align: bottom; padding-bottom: 6px; font-size: 11.5px; line-height: 1.15; color: var(--ink-2); }
    .ms th.fill { text-align: left; padding-left: 12px; }
    .nodays { font-size: 12.5px; font-weight: 400; color: var(--muted); }
    .ms td { height: 27px; font-size: 13px; }
    .ms td.no { color: var(--faint); font-size: 11.5px; }
    .ms td.nm { text-align: left; padding: 0 8px; color: var(--ink); text-overflow: ellipsis; }
    .ms .freeze { border-right: 1px solid var(--line-strong); }
    .ms td.today { background: var(--accent-tint); }
    .ms td.out { background: var(--surface-2); }
    .ms td.calc { background: var(--surface-2); font-weight: 700; font-size: 12.5px; color: var(--ink-2); }
    .ms td.calc .of { font-weight: 400; font-size: 11.5px; color: var(--faint); }
    .ms tbody tr:last-child td { border-bottom: 0; }
    .grid:hover .ms td.nm { color: var(--title); }

    /* P / E / A, as on the tracker: present is a quiet letter; excused and absent stand out. */
    .mk { display: inline-grid; place-items: center; width: 24px; height: 19px; border-radius: 6px; font: 700 12px/1 var(--font); }
    .mk.P { color: var(--good); font-weight: 400; font-size: 12.5px; }
    .mk.E { background: var(--warn-bg); color: var(--warn); box-shadow: inset 0 0 0 1px #ecd8a3; }
    .mk.A { background: var(--bad-bg); color: var(--bad); box-shadow: inset 0 0 0 1px #eec4bc; }
    .mk.todo { background: rgba(255, 255, 255, 0.85); box-shadow: inset 0 0 0 1.5px #a9b8b0; }

    .state { margin: 0; padding: 28px 18px; font-size: 14px; color: var(--muted); }
    .state.bad { color: var(--bad); }
    .skel { display: grid; gap: 9px; padding: 18px 16px; }
    .skel i { display: block; height: 14px; border-radius: 6px; background: linear-gradient(90deg, #f0f3f0, #f7f9f7 50%, #f0f3f0); background-size: 200% 100%; animation: shimmer 1.4s ease-in-out infinite; }
    .skel i:nth-child(odd) { width: 86%; }
    @keyframes shimmer { from { background-position: 100% 0; } to { background-position: -100% 0; } }
    @media (prefers-reduced-motion: reduce) { .skel i { animation: none; } }

    .win-f {
      margin-top: auto; min-height: 56px; flex: none; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px;
      padding: 8px 14px 8px 16px; border-top: 1px solid var(--line); background: var(--surface-2);
    }
    .win-f .t { margin: 0; flex: 1 1 200px; min-width: 0; font-size: 13px; line-height: 1.4; color: var(--muted); font-variant-numeric: tabular-nums; }
    .win-f .t b { color: var(--ink); font-weight: 700; }
    .win-f .t b.good { color: var(--good); }
    .win-f .t b.warn { color: var(--warn); }
    .win-f .t b.bad { color: var(--bad); }
    .acts { margin-left: auto; display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
    .acts svg.i { width: 16px; height: 16px; stroke-width: 2.2; }
    /* A narrow window (a phone): the name and its line wrap rather than cut off. */
    @container (max-width: 520px) {
      h3, .sub { white-space: normal; }
      .win-h { align-items: flex-start; }
    }
    .xn-lead { margin: 14px 0 6px; font-weight: 700; color: var(--ink-2); }
    .xn-list { margin: 0; padding-left: 20px; display: grid; gap: 5px; max-height: 46vh; overflow: auto; color: var(--ink-2); font-size: 14px; line-height: 1.45; }
  `,
  host: { role: 'article', '[attr.aria-label]': 'name()' },
})
export class TrackerWindow {
  private readonly processing = inject(Processing);
  private readonly router = inject(Router);
  readonly row = input.required<TrackerRow>();
  readonly type = input.required<TrackerTypeInfo>();
  /** For the Center Lead, M&E Officers and administrators: who keeps it (and the center, with every center shown). */
  readonly wide = input(false);
  readonly showCenter = input(false);
  /** "Move to Trash" (14 Dec): the Trackers page asks first, then moves it. */
  readonly trash = output<TrackerRow>();

  readonly preview = signal<TrackerPreview | null>(null);
  readonly failed = signal('');
  /** The class sheet chosen in the tabs (null: the one the server opens on). */
  readonly pick = signal<string | null>(null);
  readonly width = signal(0);
  readonly exportNote = signal<{ name: string; lines: string[] } | null>(null);
  readonly noW = NO_W;
  readonly calcW = CALC_W;
  readonly skeleton = [0, 1, 2, 3, 4, 5, 6, 7];

  readonly name = computed(() => trackerName(this.row()));
  readonly link = computed(() => ['/trackers', this.row().id]);
  readonly subLine = computed(() => {
    const r = this.row(), n = r.classes ?? 0, a = r.achievers ?? 0;
    const lead = this.wide() ? [r.ownerName, this.showCenter() ? r.center : ''] : [this.type().group ?? ''];
    return [...lead, `${n} ${n === 1 ? 'section' : 'sections'}`, `${a} ${a === 1 ? 'achiever' : 'achievers'}`].filter(Boolean).join(' · ');
  });
  readonly savedWhenText = computed(() => savedWhen(this.row().updatedAt));
  readonly saved = computed(() => {
    const iso = this.row().updatedAt, when = savedWhen(iso);
    return when === 'today' ? { fresh: true, text: `Saved ${clockAt(iso)}` } : { fresh: false, text: `Saved ${when}` };
  });
  readonly shown = computed(() => {
    const p = this.preview();
    if (!p?.sections.length) return null;
    return p.sections.find((s) => s.key === this.pick()) ?? p.sections.find((s) => s.key === p.open) ?? p.sections[0];
  });
  readonly monthName = computed(() => MONTHS[Number((this.preview()?.today ?? localDay()).slice(5, 7)) - 1]);
  readonly monthShort = computed(() => `${this.monthName().slice(0, 3)}.`);

  /** The name column, then as many class days as fit (the latest ones), each between 42 and 56 px. */
  readonly nameW = computed(() => (this.width() && this.width() < 560 ? 148 : 184));
  private readonly room = computed(() => Math.max(0, this.width() - NO_W - this.nameW() - CALC_W - 2));
  readonly cols = computed<Col[]>(() => {
    const s = this.shown();
    if (!s || !this.width()) return [];
    const n = Math.min(s.dates.length, Math.floor(this.room() / DAY_MIN));
    const from = s.dates.length - n;
    return s.dates.slice(from).map((date, k) => {
      const d = dayOf(date);
      return { date, wd: WEEKDAYS[d.getUTCDay()].slice(0, 3), dn: d.getUTCDate(), state: s.states[from + k], mstart: k > 0 && date.slice(0, 7) !== s.dates[from + k - 1].slice(0, 7) };
    });
  });
  /** Days up to 56 px; what is left goes to an empty column at the end, as in a sheet (never a sliver under 24 px). */
  readonly dayW = computed(() => {
    const n = this.cols().length;
    if (!n) return 0;
    return this.room() - n * DAY_MAX >= 24 ? DAY_MAX : Math.floor(this.room() / n);
  });
  readonly fill = computed(() => this.room() - this.cols().length * this.dayW() >= 24);
  /** The month band over the days: "November | December". */
  readonly band = computed(() => {
    const out: { key: string; label: string; span: number }[] = [];
    for (const c of this.cols()) {
      const key = c.date.slice(0, 7), last = out.at(-1);
      if (last?.key === key) last.span++;
      else out.push({ key, label: MONTHS[Number(key.slice(5, 7)) - 1], span: 1 });
    }
    // A month of one or two narrow days says its short name.
    for (const m of out) if (m.span * this.dayW() < 76) m.label = m.label.slice(0, 3);
    return out;
  });
  /** The first achievers (and empty rows up to seven, as a sheet has), with one cell per day shown. */
  readonly lines = computed(() => {
    const s = this.shown(), cols = this.cols();
    if (!s) return [];
    const from = s.dates.length - cols.length;
    const rows = s.rows.map((r) => ({
      no: r.no,
      name: r.name,
      p: r.p,
      n: r.n,
      cells: cols.map((c, k): Cell => {
        const m = r.marks[from + k] ?? '.';
        const cls = [c.state === 'today' ? 'today' : c.state === 'off' ? 'off' : m === '-' ? 'out' : '', c.mstart ? 'mstart' : ''].filter(Boolean).join(' ');
        return { cls, mark: m === '.' ? (c.state === 'today' ? 'todo' : '') : m === '-' ? '' : m };
      }),
    }));
    while (rows.length < ROWS) rows.push({ no: 0, name: '', p: 0, n: 0, cells: cols.map((c) => ({ cls: [c.state === 'today' ? 'today' : c.state === 'off' ? 'off' : '', c.mstart ? 'mstart' : ''].filter(Boolean).join(' '), mark: '' })) });
    return rows;
  });
  readonly rate = computed(() => {
    const m = this.shown()?.month;
    const v = m && m.n ? (m.p / m.n) * 100 : 0;
    return { text: `${v.toFixed(1)}%`, cls: rateCls(v) };
  });
  /** Today is a class day of the sheet shown, with achievers still to mark. */
  readonly marking = computed(() => {
    const s = this.shown();
    return s?.today && s.today.of && s.today.marked < s.today.of ? { key: s.key, started: s.today.marked > 0 } : null;
  });
  /** AHA's file for this program is on the server (Plan 13). */
  readonly exportable = computed(() => this.type().ready && this.type().fileOnServer);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(([e]) => this.width.set(Math.round(e.contentRect.width)));
      ro.observe(host);
      inject(DestroyRef).onDestroy(() => ro.disconnect());
    }
    // A new save (or another tracker) loads the sheet again.
    effect(() => {
      const { id, updatedAt } = this.row();
      untracked(() => void this.load(id, updatedAt));
    });
  }

  private seq = 0;
  private loaded = '';
  private async load(id: string, stamp: string): Promise<void> {
    if (this.loaded === `${id}|${stamp}`) return;
    this.loaded = `${id}|${stamp}`;
    const n = ++this.seq;
    this.failed.set('');
    try {
      const p = await api.get<TrackerPreview>(`/trackers/${encodeURIComponent(id)}/preview?today=${localDay()}`);
      if (n === this.seq) this.preview.set(p);
    } catch (e) {
      if (n === this.seq) this.failed.set(describeError(e));
    }
  }

  /** A click on the sheet opens the tracker at the class shown (the buttons below do the same from the keyboard). */
  openShown(): void {
    const s = this.shown();
    void this.router.navigate(this.link(), s ? { queryParams: { section: s.key } } : {});
  }

  longWeekday(iso: string): string {
    const d = dayOf(iso);
    return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
  }

  dayTitle(c: Col): string {
    const label = this.longWeekday(c.date);
    return c.state === 'today' ? `${label} · today` : c.state === 'off' ? `${label} · class cancelled` : c.state === 'blank' ? `${label} · not marked` : label;
  }

  /** AHA's own file for the tracker's program, made on the server (Plan 13), as on the tracker page. */
  async exportFile(event: Event): Promise<void> {
    const r = this.row();
    let name = '';
    let note: string[] = [];
    const res = await this.processing.run({
      title: 'Exporting AHA’s file',
      detail: r.program,
      from: event,
      errorText: describeError,
      run: async () => {
        const f = await api.file(`/trackers/${encodeURIComponent(r.id)}/export`);
        name = f.name || `${r.title}.xlsx`;
        note = f.note;
        downloadBlob(f.blob, name);
      },
      done: () => ({ title: 'AHA’s file is ready', detail: name, quiet: note.length > 0 }),
    });
    if (res.ok && note.length) this.exportNote.set({ name, lines: note });
  }
}

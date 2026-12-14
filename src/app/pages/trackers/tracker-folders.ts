import { Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FOLDERS, Folder, TrackerRow, TrackerTypeInfo, typeInfo, typeKeyOf } from '../../core/tracker-types';
import { hm } from '../../core/time';
import { TrackerWindow, savedWhen, trackerName } from './tracker-window';

/** Super Parents' volunteering at the chosen center and A.Y., for the General folder. */
export interface VolunteeringSummary {
  parents: number;
  minutes: number;
  label: string;
}

/** A folder shows up to three trackers of a program; "Show all" lists the rest. */
const PER_PROGRAM = 3;

type Item =
  | { kind: 'tracker'; key: string; row: TrackerRow; main: string; sub: string }
  | { kind: 'more'; key: string; type: TrackerTypeInfo; n: number; all: boolean }
  | { kind: 'start' | 'prep'; key: string; type: TrackerTypeInfo; sub: string };

const n = (v: number, one: string, many: string) => `${v} ${v === 1 ? one : many}`;
const joinAnd = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/**
 * The Trackers page (the design the user chose on 13 Dec): every tracker open on the desk as its own small sheet, all the
 * same size, saved last first; two fit side by side (one on a narrow screen) and the arrows by the heading, or a swipe,
 * bring in the rest (14 Dec). AHA's four Drive folders sit side by side below (ACADS, SP, SSS and General), each program in its place.
 * A program with no tracker yet has "Start"; one whose AHA file is not ready yet is "Being prepared". General holds
 * Super Parents' volunteering, which opens the Super Parents page.
 */
@Component({
  selector: 'pl-tracker-folders',
  imports: [RouterLink, TrackerWindow],
  template: `
    <section class="desk" aria-labelledby="desk-h" [attr.aria-roledescription]="paged() ? 'carousel' : null">
      <div class="desk-top">
        <div class="sh">
          <h2 id="desk-h">{{ wide() ? 'Saved last' : 'Your trackers' }}</h2>
          @if (trackers().length) { <span>{{ deskLine() }}</span> }
        </div>
        @if (paged()) {
          <div class="pager">
            <span class="pos" aria-live="polite">{{ position() }}</span>
            <button type="button" class="pg" (click)="go(-1)" [attr.aria-disabled]="atStart()" title="Previous trackers" aria-label="Previous trackers">
              <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6" /></svg>
            </button>
            <button type="button" class="pg" (click)="go(1)" [attr.aria-disabled]="atEnd()" title="Next trackers" aria-label="Next trackers">
              <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" /></svg>
            </button>
          </div>
        }
      </div>
      @if (sorted().length) {
        <div #strip class="wins" [class.one]="sorted().length === 1">
          @for (r of sorted(); track r.id; let i = $index) {
            <div
              class="slide"
              [attr.role]="paged() ? 'group' : null"
              [attr.aria-roledescription]="paged() ? 'slide' : null"
              [attr.aria-label]="paged() ? i + 1 + ' of ' + sorted().length : null"
            >
              <!-- A window opens its sheet when it comes into view (the first two straight away). -->
              @defer (on viewport; when i < 2) {
                <pl-tracker-window [row]="r" [type]="typeOf(r)" [wide]="wide()" [showCenter]="showCenter()" (trash)="trash.emit($event)" />
              } @placeholder {
                <div class="win-ph" aria-hidden="true"></div>
              }
            </div>
          }
        </div>
      } @else {
        <div class="none">
          <span class="fi new" aria-hidden="true">
            <svg class="i" viewBox="0 0 24 24"><path d="M7 3.5h7l4.5 4.5v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8.5h5" /><path d="M12 11.5v6M9 14.5h6" /></svg>
          </span>
          <p>{{ noneText() }}</p>
        </div>
      }
    </section>

    <section class="aha" aria-labelledby="aha-h">
      <div class="sh">
        <h2 id="aha-h">AHA’s folders</h2>
        <span>Every tracker exports as AHA’s own file, with nothing changed.</span>
      </div>
      <div class="drawers">
        @for (f of folders(); track f.key) {
          <section class="drawer" [attr.aria-labelledby]="'fold-' + f.key">
            <header class="drawer-h">
              @if (f.count) {
                <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 17V7a2 2 0 0 1 2-2h3.8a2 2 0 0 1 1.6.8L12 7.5h5.5a2 2 0 0 1 2 2V11" /><path d="M3.6 17.6 6.2 12.2a1.6 1.6 0 0 1 1.45-.95H20.4a1 1 0 0 1 .9 1.42L18.8 18a1.8 1.8 0 0 1-1.62 1H5.2a1.6 1.6 0 0 1-1.6-1.4z" /></svg>
              } @else {
                <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7a2 2 0 0 1 2-2h3.8a2 2 0 0 1 1.6.8L12 7.5h6.5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /></svg>
              }
              <h3 [id]="'fold-' + f.key">{{ f.key }}</h3>
              @if (f.pill; as p) { <span class="pill" [class.pill-teal]="p.teal" [class.pill-grey]="!p.teal">{{ p.text }}</span> }
            </header>
            <p class="holds">{{ f.holds }}</p>
            <ul class="items">
              @for (it of f.items; track it.key) {
                <li>
                  @if (it.kind === 'tracker') {
                    <div class="drow">
                      <a class="ditem" [routerLink]="['/trackers', it.row.id]" [title]="it.main + ' · ' + it.sub">
                        <span class="fi sm sheet" aria-hidden="true">
                          <svg class="i" viewBox="0 0 24 24"><path d="M7 3.5h7l4.5 4.5v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8.5h5" /><path d="M8.8 12h6.4v5.2H8.8zM8.8 14.6h6.4M12 12v5.2" /></svg>
                        </span>
                        <span class="t"><b>{{ it.main }}</b><span>{{ it.sub }}</span></span>
                        <svg class="i go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" /></svg>
                      </a>
                      @if (it.row.canTrash) {
                        <button type="button" class="dtrash" (click)="trash.emit(it.row)" title="Move to Trash" [attr.aria-label]="'Move ' + it.main + ' to the Trash'">
                          <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" /></svg>
                        </button>
                      }
                    </div>
                  } @else if (it.kind === 'more') {
                    <button type="button" class="more" (click)="toggle(it.type.key)" [attr.aria-expanded]="it.all">
                      {{ it.all ? 'Show fewer' : 'Show all ' + it.n + ' ' + it.type.program + ' trackers' }}
                    </button>
                  } @else {
                    <div class="ditem" [class.prep]="it.kind === 'prep'">
                      @if (it.kind === 'start') {
                        <span class="fi sm new" aria-hidden="true">
                          <svg class="i" viewBox="0 0 24 24"><path d="M7 3.5h7l4.5 4.5v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8.5h5" /><path d="M12 11.5v6M9 14.5h6" /></svg>
                        </span>
                      } @else {
                        <span class="fi sm prep" aria-hidden="true">
                          <svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
                        </span>
                      }
                      <span class="t"><b>{{ it.type.program }}</b>@if (it.sub) { <span>{{ it.sub }}</span> }</span>
                      @if (it.kind === 'start' && canCreate()) {
                        <button type="button" class="btn btn-ghost btn-sm start" (click)="start.emit(it.type.key)" [attr.aria-label]="'Start a ' + it.type.program + ' tracker'">
                          <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Start
                        </button>
                      }
                    </div>
                  }
                </li>
              }
              @if (f.key === 'General') {
                <li>
                  <div class="ditem">
                    <span class="fi sm people" aria-hidden="true">
                      <svg class="i" viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" /><circle cx="16.8" cy="9.6" r="2.5" /><path d="M15.8 14.3a4.7 4.7 0 0 1 4.7 4.7" /></svg>
                    </span>
                    <span class="t">
                      <b>Super Parents’ volunteering</b>
                      @if (volunteers(); as v) {
                        <span>{{ parents(v.parents) }} · {{ hm(v.minutes) }}</span>
                      } @else {
                        <span>Hours from the check-ins on the teacher’s phone</span>
                      }
                    </span>
                  </div>
                </li>
              }
            </ul>
            @if (f.key === 'General') {
              <div class="dact">
                <a class="btn btn-ghost btn-sm" [routerLink]="superParentsLink()">
                  <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" /><circle cx="16.8" cy="9.6" r="2.5" /><path d="M15.8 14.3a4.7 4.7 0 0 1 4.7 4.7" /></svg>Open Super Parents
                </a>
              </div>
            }
            @if (f.note) { <p class="dnote" [class.warn]="f.warn">{{ f.note }}</p> }
          </section>
        }
      </div>
    </section>
  `,
  styles: `
    :host {
      --line-soft: #eef1ee; --hatch: repeating-linear-gradient(135deg, #f2f4f2 0 5px, #e6ebe8 5px 10px);
      display: grid; gap: 26px; container-type: inline-size;
    }
    svg.i { width: 18px; height: 18px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .desk, .aha { display: grid; gap: 12px; min-width: 0; }
    .sh { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; }
    h2 { margin: 0; font: 700 22px/1.15 var(--serif); color: var(--title); letter-spacing: -0.01em; }
    .sh span { font-size: 13.5px; color: var(--bg-wave-muted, var(--muted)); }

    /* The desk (14 Dec): every tracker as its own small sheet, all the same size, two side by side (one on a narrow
       screen). The row scrolls sideways, by a swipe or the arrows by the heading; its padding gives the shadows room. */
    .desk-top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
    .desk-top .sh { flex: 1 1 260px; min-width: 0; }
    .pager { margin-left: auto; display: flex; align-items: center; gap: 6px; }
    .pos { margin-right: 6px; font-size: 13.5px; font-weight: 700; color: var(--ink-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .pg {
      width: 36px; height: 36px; padding: 0; display: grid; place-items: center; border-radius: 10px; cursor: pointer;
      border: 1px solid var(--line-strong); background: var(--surface); color: var(--title); box-shadow: var(--shadow);
      transition: background-color 0.15s ease-out, border-color 0.15s ease-out, color 0.15s ease-out;
    }
    .pg svg.i { stroke-width: 2.2; }
    .pg:hover:not([aria-disabled='true']) { background: var(--accent-tint); border-color: var(--accent); color: var(--accent); }
    .pg:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .pg[aria-disabled='true'] { cursor: default; background: var(--surface-2); border-color: var(--line); color: var(--faint); box-shadow: none; }
    @media (pointer: coarse) { .pg { width: 44px; height: 44px; } }
    .wins {
      --per: 2; --gap: 20px;
      display: flex; gap: var(--gap); align-items: stretch; overflow-x: auto; overscroll-behavior-x: contain;
      scroll-snap-type: x mandatory; scroll-padding-inline: 8px; scrollbar-width: none;
      padding: 4px 8px 24px; margin: -4px -8px -24px;
    }
    .wins::-webkit-scrollbar { display: none; }
    .wins.one { --per: 1; }
    .slide { flex: 0 0 calc((100% - (var(--per) - 1) * var(--gap)) / var(--per)); min-width: 0; display: flex; scroll-snap-align: start; }
    .slide > pl-tracker-window, .win-ph { flex: 1 1 auto; min-width: 0; }
    .win-ph { min-height: 416px; border-radius: 16px; border: 1px solid var(--line); background: var(--surface); box-shadow: var(--shadow-raise); }
    .none {
      display: flex; align-items: center; gap: 12px; padding: 18px 18px; border-radius: 16px; border: 1.5px dashed var(--line-strong);
      background: rgba(255, 255, 255, 0.8); color: var(--ink-2); font-size: 14.5px;
    }
    .none p { margin: 0; }

    .fi { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; flex: none; }
    .fi.sm { width: 24px; height: 24px; border-radius: 7px; }
    .fi.sm svg.i { width: 15px; height: 15px; }
    .fi.sheet { background: var(--accent-tint); color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent-tint-2); }
    .fi.new { background: var(--surface); color: var(--accent); box-shadow: inset 0 0 0 1.5px #b9c7c0; }
    .fi.prep { background: var(--hatch); color: var(--faint); box-shadow: inset 0 0 0 1px var(--line); }
    .fi.people { background: #fff6e6; color: #8a5a00; box-shadow: inset 0 0 0 1px #f1dfb9; }

    .drawers { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
    .drawer {
      display: flex; flex-direction: column; min-width: 0; padding: 14px 10px 10px; border-radius: 16px;
      background: rgba(255, 255, 255, 0.92); border: 1px solid var(--line); box-shadow: var(--shadow);
    }
    .drawer-h { display: flex; align-items: center; gap: 10px; padding: 0 4px; }
    .drawer-h svg.i { width: 20px; height: 20px; color: var(--icon); }
    h3 { margin: 0; font: 700 19px/1.1 var(--serif); color: var(--title); }
    .drawer-h .pill { margin-left: auto; }
    .holds { margin: 4px 4px 8px 34px; font-size: 12.5px; line-height: 1.35; color: var(--muted); }
    .items { list-style: none; margin: 0; padding: 0; }
    .ditem { display: flex; align-items: center; gap: 8px; min-height: 48px; padding: 6px; border-top: 1px solid var(--line-soft); color: inherit; text-decoration: none; }
    a.ditem:hover { background: var(--accent-tint); }
    a.ditem:hover .t b { color: var(--title); }
    a.ditem:focus-visible, .more:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; border-radius: 6px; }
    .ditem .t { flex: 1; min-width: 0; }
    .ditem .t b { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 700; color: var(--ink); }
    .ditem .t span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; color: var(--muted); font-variant-numeric: tabular-nums; }
    .ditem .go { width: 17px; height: 17px; color: var(--icon); }
    /* A tracker in a folder, with Move to Trash beside it: shown on hover or focus (always on touch screens). */
    .drow { position: relative; display: flex; align-items: stretch; border-top: 1px solid var(--line-soft); }
    .drow .ditem { flex: 1; min-width: 0; border-top: 0; }
    .dtrash {
      flex: none; width: 34px; margin: 6px 0 6px 2px; border: 1px solid transparent; border-radius: 8px; background: none; padding: 0;
      display: grid; place-items: center; color: var(--icon); cursor: pointer; opacity: 0;
    }
    .dtrash svg.i { width: 16px; height: 16px; }
    .drow:hover .dtrash, .dtrash:focus-visible { opacity: 1; }
    .dtrash:hover { color: var(--bad); background: var(--bad-bg); border-color: #ecc8c1; }
    .dtrash:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    @media (hover: none), (pointer: coarse) { .dtrash { opacity: 1; width: 44px; margin: 2px 0; } }
    .ditem.prep .t b { font-weight: 400; color: var(--ink-2); }
    .start svg.i { width: 15px; height: 15px; stroke-width: 2.3; }
    .more {
      display: block; width: 100%; padding: 10px 6px; border: 0; border-top: 1px solid var(--line-soft); background: none; text-align: left;
      font: 700 13px/1.2 var(--font); color: var(--accent); cursor: pointer;
    }
    .more:hover { background: var(--accent-tint); }
    .dact { padding: 10px 6px 0; border-top: 1px solid var(--line-soft); }
    .dact svg.i { width: 16px; height: 16px; }
    .dnote { margin: auto 0 0; padding: 10px 4px 2px; font-size: 12.5px; line-height: 1.4; color: var(--muted); }
    .dnote.warn { color: var(--warn); font-weight: 700; }

    @container (max-width: 980px) { .wins { --per: 1; } }
    @container (max-width: 1100px) { .drawers { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @container (max-width: 560px) { .drawers { grid-template-columns: minmax(0, 1fr); } }
  `,
})
export class TrackerFolders {
  /** The trackers of the chosen center and A.Y., saved last first. */
  readonly trackers = input.required<TrackerRow[]>();
  readonly types = input.required<TrackerTypeInfo[]>();
  /** Teachers and Center Leads start trackers; administrators and M&E Officers do not. */
  readonly canCreate = input(false);
  /** For the Center Lead, M&E Officers and administrators: the trackers say who keeps them. */
  readonly wide = input(false);
  /** Every center is shown together: each tracker says its center. */
  readonly showCenter = input(false);
  readonly volunteers = input<VolunteeringSummary | null>(null);
  readonly superParentsLink = input('/app/super-parents');
  readonly start = output<string>();
  /** "Move to Trash" on a tracker (14 Dec). */
  readonly trash = output<TrackerRow>();
  readonly hm = hm;
  /** The programs whose folder lists every tracker ("Show all"). */
  readonly expanded = signal<ReadonlySet<string>>(new Set());

  readonly sorted = computed(() => [...this.trackers()].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0)));
  readonly deskLine = computed(() => {
    const rows = this.trackers(), centers = new Set(rows.map((r) => r.center));
    const achievers = rows.reduce((a, r) => a + (r.achievers ?? 0), 0);
    const where = centers.size > 1 ? `across ${centers.size} centers` : centers.size ? `at ${[...centers][0]}` : '';
    return `${n(rows.length, 'tracker', 'trackers')} · ${n(achievers, 'achiever', 'achievers')} ${where}`;
  });

  /** The desk's row (14 Dec): how many windows fit side by side, and the first one in view, read as the row scrolls. */
  readonly perView = signal(2);
  readonly first = signal(0);
  /** More trackers than fit: "1–2 of 6" and the arrows show, and the windows out of view wait to the side. */
  readonly paged = computed(() => this.sorted().length > this.perView());
  readonly atStart = computed(() => this.first() <= 0);
  readonly atEnd = computed(() => this.first() + this.perView() >= this.sorted().length);
  readonly position = computed(() => {
    const total = this.sorted().length, from = Math.min(total, this.first() + 1), to = Math.min(total, this.first() + this.perView());
    return `${from === to ? from : `${from}–${to}`} of ${total}`;
  });
  private readonly strip = viewChild<ElementRef<HTMLElement>>('strip');
  /** One window and the gap after it, in pixels. */
  private stepPx = 0;
  /** Where the arrows are taking the row, so a second click goes on from there. */
  private aim: number | null = null;
  readonly noneText = computed(() => {
    if (this.showCenter()) return 'No tracker yet in this school year.';
    const none = this.wide() ? 'No tracker at this center yet.' : 'No tracker yet.';
    return this.canCreate() ? `${none} Start one from AHA’s folders below.` : none;
  });

  readonly folders = computed(() =>
    FOLDERS.map((f) => {
      const types = this.types().filter((t) => t.folder === (f.key as Folder));
      const anyReady = types.some((t) => t.ready);
      const items: Item[] = [];
      let count = 0;
      for (const t of types) {
        const rows = this.sorted().filter((r) => typeKeyOf(r) === t.key);
        count += rows.length;
        if (rows.length) {
          const all = this.expanded().has(t.key);
          for (const r of all ? rows : rows.slice(0, PER_PROGRAM)) items.push(this.trackerItem(r));
          if (rows.length > PER_PROGRAM) items.push({ kind: 'more', key: `more-${t.key}`, type: t, n: rows.length, all });
        } else if (t.ready) {
          items.push({ kind: 'start', key: `start-${t.key}`, type: t, sub: this.wide() && !this.showCenter() ? 'No tracker yet at this center' : 'No tracker yet' });
        } else {
          items.push({ kind: 'prep', key: `prep-${t.key}`, type: t, sub: anyReady ? 'Being prepared' : '' });
        }
      }
      // A program that can be started, whose AHA file the server does not have yet: its export waits.
      const missing = types.filter((t) => t.ready && !t.fileOnServer).map((t) => t.program);
      const v = this.volunteers();
      if (f.key === 'General') {
        return {
          ...f,
          items,
          count: v?.parents ? 1 : 0,
          pill: v?.parents ? { teal: true, text: this.parents(v.parents) } : null,
          note: `${v ? `${v.label} · exports` : 'Exports'} as AHA’s Volunteering Tracker.`,
          warn: false,
        };
      }
      return {
        ...f,
        items,
        count,
        pill: count ? { teal: true, text: n(count, 'tracker', 'trackers') } : anyReady ? null : { teal: false, text: 'Being prepared' },
        note: !anyReady
          ? 'Their own columns and AHA files come next.'
          : missing.length
            ? `AHA’s ${joinAnd(missing)} ${missing.length === 1 ? 'file is' : 'files are'} not on the server yet, so ${missing.length === 1 ? 'its' : 'their'} export waits.`
            : '',
        warn: anyReady && missing.length > 0,
      };
    }),
  );

  constructor() {
    let el: HTMLElement | undefined, ro: ResizeObserver | undefined, frame = 0, ids = new Set<string>();
    const soon = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        this.measure();
      });
    };
    // A swipe or the wheel takes over from the arrows.
    const handOver = () => {
      this.aim = null;
    };
    const attach = (next: HTMLElement | undefined) => {
      el?.removeEventListener('scroll', soon);
      el?.removeEventListener('pointerdown', handOver);
      el?.removeEventListener('wheel', handOver);
      ro?.disconnect();
      el = next;
      if (!el) return;
      el.addEventListener('scroll', soon, { passive: true });
      el.addEventListener('pointerdown', handOver, { passive: true });
      el.addEventListener('wheel', handOver, { passive: true });
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(soon);
        ro.observe(el);
      }
    };
    effect(() => {
      const next = this.strip()?.nativeElement, rows = this.sorted();
      if (next !== el) attach(next);
      // Another center or A.Y. (no tracker in common): the row starts again at the first tracker.
      if (el && rows.length && !rows.some((r) => ids.has(r.id))) {
        el.scrollLeft = 0;
        this.aim = null;
      }
      ids = new Set(rows.map((r) => r.id));
      soon();
    });
    inject(DestroyRef).onDestroy(() => {
      attach(undefined);
      cancelAnimationFrame(frame);
    });
  }

  /** The arrows: the next (or previous) windows, as many as fit. */
  go(dir: number): void {
    const el = this.strip()?.nativeElement, per = this.perView(), from = this.aim ?? this.first();
    if (!el || !this.stepPx) return;
    const to = Math.max(0, Math.min(this.sorted().length - per, from + dir * per));
    if (to === from) return;
    this.aim = to;
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: to * this.stepPx, behavior: still ? 'auto' : 'smooth' });
  }

  /** Reads the row as it is now: a window's width, how many fit, and the first one in view. */
  private measure(): void {
    const el = this.strip()?.nativeElement, slide = el?.firstElementChild;
    if (!el || !(slide instanceof HTMLElement)) return;
    const cs = getComputedStyle(el), gap = parseFloat(cs.columnGap) || 0, w = slide.getBoundingClientRect().width;
    if (!w) return;
    const inner = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    this.stepPx = w + gap;
    const per = Math.max(1, Math.round((inner + gap) / this.stepPx)), at = Math.round(el.scrollLeft / this.stepPx);
    if (at === this.aim) this.aim = null;
    this.perView.set(per);
    this.first.set(Math.max(0, Math.min(at, this.sorted().length - per)));
  }

  typeOf(r: TrackerRow): TrackerTypeInfo {
    const key = typeKeyOf(r);
    return this.types().find((t) => t.key === key) ?? typeInfo(key);
  }

  parents(v: number): string {
    return n(v, 'parent', 'parents');
  }

  toggle(type: string): void {
    const next = new Set(this.expanded());
    if (next.has(type)) next.delete(type);
    else next.add(type);
    this.expanded.set(next);
  }

  private trackerItem(r: TrackerRow): Item {
    const sections = n(r.classes ?? 0, 'section', 'sections'), when = savedWhen(r.updatedAt);
    if (this.wide()) {
      const sub = [this.showCenter() ? r.center : '', trackerName(r), sections, when].filter(Boolean).join(' · ');
      return { kind: 'tracker', key: r.id, row: r, main: r.ownerName, sub };
    }
    return { kind: 'tracker', key: r.id, row: r, main: trackerName(r), sub: `${sections} · ${n(r.achievers ?? 0, 'achiever', 'achievers')} · ${when}` };
  }
}

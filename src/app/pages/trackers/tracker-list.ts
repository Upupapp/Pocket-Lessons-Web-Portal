import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { api, apiMode } from '../../core/api';
import { AdminService } from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { Confirm } from '../../core/confirm';
import { describeError, Processing } from '../../core/processing';
import { timeApi } from '../../core/time';
import { TrackerMeta, TrackerRow, TrashedTracker, ayLabel, typesWith } from '../../core/tracker-types';
import { WaveBand } from '../../shared/wave-band';
import { WaveBg } from '../../shared/wave-bg';
import { NewTracker } from './new-tracker';
import { TrackerFolders, VolunteeringSummary } from './tracker-folders';
import { TrackerTrash } from './tracker-trash';

/**
 * The Trackers page, for the chosen center and A.Y.: every tracker open as a small sheet in one row (arrows or a swipe), then AHA's Drive
 * folders (Plan 13: ACADS, SP, SSS and General). Teachers open it on its own page (/trackers, like the tracker itself);
 * the Center Lead, M&E Officers and administrators see the same page in their menu's Trackers list, with the trackers
 * their teachers keep (AHA's answer to Q4). Every change in a tracker keeps the person's name in its change history.
 */
@Component({
  selector: 'pl-tracker-list',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, WaveBand, WaveBg, NewTracker, TrackerFolders, TrackerTrash],
  template: `
    @if (studio) {
      <header class="topbar">
        <pl-wave-band variant="bar" />
        <a [routerLink]="back().link" class="tb-back" [title]="'Back to ' + back().label">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg><span class="tb-back-text">{{ back().label }}</span>
        </a>
        <span class="tb-rule" aria-hidden="true"></span>
        <div class="tb-name">
          <h1 class="tb-title">Trackers</h1>
          <span class="tb-sub">{{ scopeLine() }}</span>
        </div>
        @if (apiMode) { <ng-container [ngTemplateOutlet]="trashBtn" /> }
        @if (canCreate() && apiMode) {
          <button type="button" class="btn btn-primary btn-sm tb-new" (click)="startNew('')">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>New tracker
          </button>
        }
      </header>
      <main class="work">
        <pl-wave-bg />
        <div class="scroll"><div class="inner"><ng-container [ngTemplateOutlet]="body" /></div></div>
      </main>
    } @else {
      <div class="page-head">
        <div>
          <p class="eyebrow">Attendance & Assessment</p>
          <h1>Trackers</h1>
          <p>{{ lead() }} Open one to see or edit it: every change keeps your name in its change history.</p>
        </div>
        <div class="head-acts">
          @if (apiMode) { <ng-container [ngTemplateOutlet]="trashBtn" /> }
          @if (canCreate() && apiMode) {
            <button type="button" class="btn btn-primary" (click)="startNew('')">+ New tracker</button>
          }
        </div>
      </div>
      <ng-container [ngTemplateOutlet]="body" />
    }

    <ng-template #body>
      @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }
      @if (!apiMode) {
        <div class="card"><div class="empty">Trackers are kept on the server, so they are not shown in this preview.</div></div>
      } @else if (rows() !== null) {
        @if (centerOptions().length > 1 || yearOptions().length > 1) {
          <div class="card filters">
            <div class="adm-tools">
              @if (centerOptions().length > 1) {
                <label class="field"><span>Center</span>
                  <select class="select" name="c" [ngModel]="center()" (ngModelChange)="center.set($event)">
                    @if (multi()) { <option value="">All centers</option> }
                    @for (c of centerOptions(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                  </select>
                </label>
              }
              @if (yearOptions().length > 1) {
                <label class="field"><span>School year</span>
                  <select class="select" name="y" [ngModel]="year()" (ngModelChange)="year.set($event)">
                    @for (y of yearOptions(); track y) { <option [value]="y">A.Y. {{ ayLabel(y) }}</option> }
                  </select>
                </label>
              }
            </div>
          </div>
        }
        <pl-tracker-folders
          [trackers]="shown()"
          [types]="types()"
          [canCreate]="canCreate()"
          [wide]="wide()"
          [showCenter]="multi() && !center()"
          [volunteers]="volunteers()"
          [superParentsLink]="superParentsLink()"
          (start)="startNew($event)"
          (trash)="moveToTrash($event)"
        />
      } @else if (!error()) {
        <div class="card"><div class="empty">Loading…</div></div>
      }
    </ng-template>

    @if (creating() !== null) {
      <pl-new-tracker [preset]="creating() ?? ''" (cancelled)="creating.set(null)" (created)="afterCreate($event)" />
    }

    <!-- The Trash (14 Dec): trackers moved there wait until they are restored or deleted for good. -->
    <ng-template #trashBtn>
      <button type="button" class="trash-btn" (click)="trashOpen.set(true)" [title]="trashCount() ? 'Trash (' + trashCount() + ')' : 'Trash'"
        [attr.aria-label]="trashCount() ? 'Trash, ' + trashCount() + (trashCount() === 1 ? ' tracker' : ' trackers') : 'Trash, empty'">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" /></svg>
        @if (trashCount()) { <span class="badge">{{ trashCount() > 99 ? '99+' : trashCount() }}</span> }
      </button>
    </ng-template>
    @if (trashOpen()) {
      <pl-tracker-trash [wide]="wide()" (closed)="trashOpen.set(false)" (changed)="afterTrash()" />
    }

    <!-- "Moved to the Trash", with Undo, at the bottom of the page (in the browser's top layer). -->
    <div #msgLayer popover="manual" class="msg-slot" role="status" aria-live="polite">
      @if (message(); as m) {
        <div class="msg">
          <span>{{ m.text }}</span>
          @if (m.undo) { <button type="button" class="msg-undo" (click)="undoMessage()">Undo</button> }
          <button type="button" class="msg-x" (click)="clearMessage()" aria-label="Close the message">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .filters { margin-bottom: 22px; padding: 10px 12px 0; }
    .head-acts { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    /* The Trash: an icon with the number of trackers in it, before "New tracker". */
    .trash-btn {
      position: relative; flex: none; width: 40px; height: 40px; border-radius: 11px; border: 1px solid var(--line-strong); background: var(--surface);
      color: var(--ink-2); cursor: pointer; display: grid; place-items: center; padding: 0;
    }
    .trash-btn path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .trash-btn:hover { border-color: var(--accent); color: var(--accent); }
    .trash-btn:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    @media (pointer: coarse) { .trash-btn { width: 44px; height: 44px; } }
    .badge {
      position: absolute; top: -7px; right: -7px; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; display: grid; place-items: center;
      background: var(--bad); color: #fff; font: 700 11.5px var(--font); box-shadow: 0 0 0 2px var(--surface, #fff);
    }
    .msg-slot {
      position: fixed; inset: auto auto 20px 50%; transform: translateX(-50%); margin: 0; padding: 0; border: 0; background: transparent; overflow: visible;
      width: max-content; max-width: calc(100% - 32px); pointer-events: none;
    }
    .msg {
      pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 16px; border-radius: 12px;
      background: #141b18; color: #fff; font-size: 14px; line-height: 1.35; box-shadow: 0 16px 40px -16px rgba(20, 27, 24, .6);
      animation: msg-in .18s ease-out both;
    }
    .msg-undo { background: none; border: 0; padding: 6px 8px; border-radius: 6px; color: #f6cc59; font: 700 14px var(--font); cursor: pointer; }
    .msg-x { width: 30px; height: 30px; flex: none; border-radius: 50%; border: 0; padding: 0; display: grid; place-items: center; background: rgba(255, 255, 255, .1); color: #fff; cursor: pointer; }
    .msg-x:hover { background: rgba(255, 255, 255, .18); }
    .msg-x svg path { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
    .msg-undo:focus-visible, .msg-x:focus-visible { outline: 3px solid #f6cc59; outline-offset: 2px; }
    @keyframes msg-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .msg { animation: none; } }

    /* On its own page (teachers): the top bar of the tracker page, and the folders on the wave background. */
    :host(.studio) { display: flex; flex-direction: column; height: var(--screen-h, 100vh); min-height: 520px; background: var(--ground); }
    .topbar {
      flex: none; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 16px; flex-wrap: wrap;
      background: var(--surface); border-bottom: 1px solid var(--line); position: relative; z-index: 6;
    }
    .tb-back {
      display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px 6px 8px; border-radius: 10px; border: 1px solid var(--line);
      color: var(--title); font-weight: 700; font-size: 14px; text-decoration: none; white-space: nowrap; position: relative;
    }
    .tb-back svg path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .tb-back:hover { border-color: var(--accent); background: var(--accent-tint); }
    .tb-rule { width: 1px; height: 30px; background: var(--line); }
    .tb-name { display: grid; gap: 1px; flex: 1 1 160px; min-width: 120px; position: relative; }
    .tb-title { margin: 0; font: 700 21px/1.15 var(--serif); color: var(--title); letter-spacing: -0.01em; }
    .tb-sub { font-size: 12.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tb-new { position: relative; display: inline-flex; align-items: center; gap: 6px; }
    .tb-new svg path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; }
    /* The waves stay put behind the folders: only .scroll moves, so the background reaches the bottom however far
       the page scrolls (the waves used to scroll away with the first screen, leaving the General folder on grey). */
    .work { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
    .work > :not(pl-wave-bg) { position: relative; z-index: 1; }
    .scroll { flex: 1; min-height: 0; overflow: auto; }
    /* Wide enough for two open trackers side by side and AHA's four folders in a row. */
    .inner { width: min(1400px, calc(100% - 56px)); margin: 0 auto; padding: 20px 0 40px; }
    @media (max-width: 640px) {
      .topbar { gap: 8px; padding: 6px 8px; }
      .tb-back { width: 44px; height: 44px; padding: 0; justify-content: center; gap: 0; }
      .tb-back-text, .tb-rule { display: none; }
      .inner { width: calc(100% - 20px); padding-top: 16px; }
    }
  `,
  host: { '[class.studio]': 'studio' },
})
export class TrackerList {
  private readonly auth = inject(AuthService);
  private readonly admin = inject(AdminService);
  private readonly router = inject(Router);
  private readonly confirm = inject(Confirm);
  private readonly processing = inject(Processing);
  private readonly msgLayer = viewChild<ElementRef<HTMLElement>>('msgLayer');
  /** On its own page (/trackers) with the tracker page's top bar, or in the menu's page (Center Lead, M&E, admin). */
  readonly studio = !!inject(ActivatedRoute).snapshot.data['studio'];
  readonly apiMode = apiMode;
  readonly ayLabel = ayLabel;
  readonly rows = signal<TrackerRow[] | null>(null);
  readonly meta = signal<TrackerMeta | null>(null);
  readonly error = signal('');
  /** The chosen center ('' is every center, for administrators and M&E Officers) and A.Y. ("2026-2027"). */
  readonly center = signal('');
  readonly year = signal('');
  readonly volunteers = signal<VolunteeringSummary | null>(null);
  /** The "New tracker" pop-up: the program it starts on ('' lets the person choose). */
  readonly creating = signal<string | null>(null);
  /** The Trash (14 Dec): open or not, and how many trackers are in it. */
  readonly trashOpen = signal(false);
  readonly trashCount = signal(0);
  /** The message at the bottom: what went to the Trash, with Undo. */
  readonly message = signal<{ text: string; undo?: () => void } | null>(null);
  private messageTimer?: ReturnType<typeof setTimeout>;
  private readonly adminCenters = signal<{ id: string; name: string }[]>([]);

  private readonly role = computed(() => this.auth.user()?.role ?? 'Teacher');
  readonly isAdmin = computed(() => this.role() === 'Admin');
  readonly wide = computed(() => ['Center Lead', 'M&E Officer', 'Admin'].includes(this.role()));
  /** Administrators and M&E Officers follow more than one center: they may see every center together. */
  readonly multi = computed(() => this.role() === 'Admin' || this.role() === 'M&E Officer');
  /** Administrators and M&E Officers keep no class, so they start no tracker. */
  readonly canCreate = computed(() => this.role() !== 'Admin' && this.role() !== 'M&E Officer');
  readonly types = computed(() => typesWith(this.meta()));
  readonly back = computed(() => (this.isAdmin() ? { link: '/admin', label: 'Dashboard' } : { link: '/app', label: 'Dashboard' }));
  readonly superParentsLink = computed(() => (this.isAdmin() ? '/admin/super-parents' : '/app/super-parents'));
  readonly lead = computed(() => {
    if (this.isAdmin()) return 'Every center’s trackers, set out like AHA’s folders.';
    if (this.role() === 'M&E Officer') return 'The trackers of the centers you follow, set out like AHA’s folders.';
    return `Every tracker at ${this.auth.user()?.center ?? 'your center'}, set out like AHA’s folders.`;
  });

  /** The centers to choose from: every center for administrators, the followed ones for M&E Officers. */
  readonly centerOptions = computed(() => {
    const seen = new Map<string, string>();
    const me = this.auth.user();
    if (this.isAdmin()) {
      for (const c of this.adminCenters()) if (!/head office/i.test(c.name)) seen.set(c.id, c.name);
    } else if (me?.centerId && !/head office/i.test(me.center)) seen.set(me.centerId, me.center);
    for (const t of this.rows() ?? []) seen.set(t.centerId, t.center);
    return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  });
  /** The school years with trackers, and the current one. */
  readonly yearOptions = computed(() => {
    const ys = new Set<string>();
    const now = this.meta()?.schoolYear;
    if (now) ys.add(now);
    for (const t of this.rows() ?? []) if (t.schoolYear) ys.add(t.schoolYear);
    return [...ys].sort().reverse();
  });
  /** A tracker without a school year (made before school years) counts in the current one. */
  readonly shown = computed(() => {
    const c = this.center(), y = this.year(), now = this.meta()?.schoolYear ?? '';
    return (this.rows() ?? []).filter((t) => (!c || t.centerId === c) && (!y || (t.schoolYear ?? now) === y));
  });
  readonly scopeLine = computed(() => {
    const c = this.centerOptions().find((x) => x.id === this.center())?.name ?? (this.center() ? '' : this.multi() ? 'All centers' : (this.auth.user()?.center ?? ''));
    return [c, this.year() ? `A.Y. ${ayLabel(this.year())}` : ''].filter(Boolean).join(' · ');
  });

  constructor() {
    if (!this.multi()) this.center.set(this.auth.user()?.centerId ?? '');
    if (apiMode) void this.load();
    // The message layer is shown only while there is a message.
    effect(() => {
      const on = !!this.message();
      const el = this.msgLayer()?.nativeElement;
      if (!el?.showPopover) return;
      if (on && !el.matches(':popover-open')) el.showPopover();
      if (!on && el.matches(':popover-open')) el.hidePopover();
    });
    // Moved to the Trash from the tracker's own page: say so here, with Undo.
    const state = (this.router.currentNavigation()?.extras.state ?? history.state) as { trashed?: { id: string; title: string } } | null;
    const t = state?.trashed;
    if (t?.id) this.say(`“${t.title}” moved to the Trash.`, () => void this.restore(t.id, t.title));
    inject(DestroyRef).onDestroy(() => clearTimeout(this.messageTimer));
    // Super Parents' volunteering for the General folder follows the chosen center and A.Y.
    effect(() => {
      const c = this.center(), y = this.year();
      if (this.rows() === null || !y) return;
      untracked(() => void this.loadVolunteers(c, y));
    });
  }

  async load(): Promise<void> {
    void this.countTrash();
    try {
      const [rows, meta] = await Promise.all([api.get<TrackerRow[]>('/trackers'), api.get<TrackerMeta>('/trackers/meta')]);
      this.meta.set(meta);
      this.year.set(meta.schoolYear ?? [...new Set(rows.map((r) => r.schoolYear).filter((y): y is string => !!y))].sort().reverse()[0] ?? '');
      this.rows.set(rows);
      if (this.isAdmin()) this.adminCenters.set(await this.admin.centers().catch(() => []));
    } catch (e) {
      this.error.set(describeError(e));
    }
  }

  private async loadVolunteers(center: string, year: string): Promise<void> {
    const me = this.auth.user();
    // Others than administrators see their own center's Super Parents.
    if (!this.isAdmin() && center && center !== me?.centerId) return this.volunteers.set(null);
    if (!this.isAdmin() && !center && this.role() === 'M&E Officer') return this.volunteers.set(null);
    try {
      const v = await timeApi.volunteers({ centerId: this.isAdmin() ? center || undefined : undefined, year: Number(year.slice(0, 4)) });
      if (this.center() !== center || this.year() !== year) return;
      this.volunteers.set({
        parents: v.centers.reduce((a, c) => a + c.parents.filter((p) => p.total > 0).length, 0),
        minutes: v.centers.reduce((a, c) => a + c.total, 0),
        label: v.label,
      });
    } catch {
      this.volunteers.set(null);
    }
  }

  startNew(type: string): void {
    this.creating.set(type);
  }

  // ---------- The Trash (14 Dec) ----------
  private async countTrash(): Promise<void> {
    try {
      this.trashCount.set((await api.get<TrashedTracker[]>('/trackers/trash')).length);
    } catch {
      this.trashCount.set(0);
    }
  }

  /** Asks first, then moves it, with Undo in the message at the bottom. */
  async moveToTrash(r: TrackerRow): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Move this tracker to the Trash?',
      detail: `“${r.title}” leaves the Trackers page, the Assessments page and phone marking. It stays in the Trash until it is restored or deleted for good.`,
      action: 'Move to Trash',
      icon: 'bin',
    });
    if (!ok) return;
    const res = await this.processing.run({
      title: 'Moving to the Trash',
      detail: r.title,
      quick: true,
      errorText: describeError,
      run: () => api.put(`/trackers/${encodeURIComponent(r.id)}/trash`, { trashed: true }),
      done: { title: 'Moved to the Trash', detail: r.title, quiet: true },
    });
    if (!res.ok) return;
    this.rows.set((this.rows() ?? []).filter((x) => x.id !== r.id));
    this.trashCount.update((n) => n + 1);
    this.say(`“${r.title}” moved to the Trash.`, () => void this.restore(r.id, r.title));
  }

  /** Undo: back out of the Trash, exactly as it was. */
  private async restore(id: string, title: string): Promise<void> {
    try {
      await api.put(`/trackers/${encodeURIComponent(id)}/trash`, { trashed: false });
      this.say(`“${title}” is back.`);
      await this.load();
    } catch (e) {
      this.say(describeError(e));
    }
  }

  /** Restored or deleted for good in the Trash: the list and the count follow. */
  afterTrash(): void {
    void this.load();
  }

  private say(text: string, undo?: () => void): void {
    clearTimeout(this.messageTimer);
    this.message.set({ text, undo });
    this.messageTimer = setTimeout(() => this.clearMessage(), 10_000);
  }

  undoMessage(): void {
    this.message()?.undo?.();
    this.clearMessage();
  }

  clearMessage(): void {
    clearTimeout(this.messageTimer);
    this.message.set(null);
  }

  async afterCreate(id: string): Promise<void> {
    this.creating.set(null);
    await this.router.navigate(['/trackers', id]);
  }
}

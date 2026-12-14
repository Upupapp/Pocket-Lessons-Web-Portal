import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { api, apiMode } from '../../core/api';
import { AdminService } from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { describeError } from '../../core/processing';
import { timeApi } from '../../core/time';
import { TrackerMeta, TrackerRow, ayLabel, typesWith } from '../../core/tracker-types';
import { WaveBand } from '../../shared/wave-band';
import { WaveBg } from '../../shared/wave-bg';
import { NewTracker } from './new-tracker';
import { TrackerFolders, VolunteeringSummary } from './tracker-folders';

/**
 * The Trackers page, for the chosen center and A.Y.: the trackers saved last open as small sheets, then AHA's Drive
 * folders (Plan 13: ACADS, SP, SSS and General). Teachers open it on its own page (/trackers, like the tracker itself);
 * the Center Lead, M&E Officers and administrators see the same page in their menu's Trackers list, with the trackers
 * their teachers keep (AHA's answer to Q4). Every change in a tracker keeps the person's name in its change history.
 */
@Component({
  selector: 'pl-tracker-list',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, WaveBand, WaveBg, NewTracker, TrackerFolders],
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
        @if (canCreate() && apiMode) {
          <button type="button" class="btn btn-primary" (click)="startNew('')">+ New tracker</button>
        }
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
        />
      } @else if (!error()) {
        <div class="card"><div class="empty">Loading…</div></div>
      }
    </ng-template>

    @if (creating() !== null) {
      <pl-new-tracker [preset]="creating() ?? ''" (cancelled)="creating.set(null)" (created)="afterCreate($event)" />
    }
  `,
  styles: `
    .filters { margin-bottom: 22px; padding: 10px 12px 0; }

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
    // Super Parents' volunteering for the General folder follows the chosen center and A.Y.
    effect(() => {
      const c = this.center(), y = this.year();
      if (this.rows() === null || !y) return;
      untracked(() => void this.loadVolunteers(c, y));
    });
  }

  async load(): Promise<void> {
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

  async afterCreate(id: string): Promise<void> {
    this.creating.set(null);
    await this.router.navigate(['/trackers', id]);
  }
}

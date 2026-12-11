import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { api, ApiError, apiMode, OFFLINE_MESSAGE } from '../../core/api';
import { AuthService } from '../../core/auth.service';

interface TrackerRow {
  id: string;
  program: string;
  title: string;
  ownerName: string;
  centerId: string;
  center: string;
  /** Its class sheets are linked to classes (Plan 02), and its school year ("2026-2027"). */
  linked?: boolean;
  schoolYear?: string | null;
  updatedAt: string;
}

/**
 * The trackers of a center, for the people AHA lets open them (Q4): the Center Lead (their center), M&E Officers (the
 * centers they follow) and administrators (every center). Each one opens on the tracker page, where every change keeps
 * the person's name in the tracker's change history.
 */
@Component({
  selector: 'pl-tracker-list',
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <p class="eyebrow">Attendance & Assessment</p>
        <h1>Trackers</h1>
        <p>{{ lead() }} Open one to see or edit it: every change keeps your name in its change history.</p>
      </div>
    </div>

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    @if (!apiMode) {
      <div class="card"><div class="empty">Trackers are kept on the server, so they are not shown in this preview.</div></div>
    } @else if (rows(); as list) {
      <div class="card adm-table">
        @if (centers().length > 1) {
          <div class="adm-tools">
            <label class="field"><span>Center</span>
              <select class="select" name="c" [ngModel]="center()" (ngModelChange)="center.set($event)">
                <option value="">All centers</option>
                @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
              </select>
            </label>
          </div>
        }
        @if (shown().length) {
          <table class="table stack-xs">
            <thead><tr><th>Tracker</th><th>Center</th><th>Kept by</th><th>Last saved</th><th></th></tr></thead>
            <tbody>
              @for (t of shown(); track t.id) {
                <tr>
                  <td><strong>{{ t.program }}</strong><span class="adm-sub">{{ t.title }}{{ t.schoolYear ? ' · A.Y. ' + t.schoolYear.replace('-', '–') : '' }}{{ t.linked ? ' · linked to classes' : '' }}</span></td>
                  <td>{{ t.center }}</td>
                  <td>{{ t.ownerName }}</td>
                  <td class="nowrap">{{ t.updatedAt | date: 'd MMM y, h:mm a' }}</td>
                  <td class="acts"><a class="btn btn-ghost btn-sm" [routerLink]="['/trackers', t.id]">Open</a></td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <div class="empty">No trackers {{ center() ? 'at this center' : 'yet' }}. Teachers start a tracker for their class on the Trackers page.</div>
        }
      </div>
    } @else if (!error()) {
      <div class="card"><div class="empty">Loading…</div></div>
    }
  `,
  styles: `
    .nowrap { white-space: nowrap; }
    .acts { text-align: right; }
  `,
})
export class TrackerList {
  private readonly auth = inject(AuthService);
  readonly apiMode = apiMode;
  readonly rows = signal<TrackerRow[] | null>(null);
  readonly error = signal('');
  readonly center = signal('');
  readonly centers = computed(() => {
    const seen = new Map<string, string>();
    for (const t of this.rows() ?? []) seen.set(t.centerId, t.center);
    return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  });
  readonly shown = computed(() => (this.rows() ?? []).filter((t) => !this.center() || t.centerId === this.center()));
  readonly lead = computed(() => {
    const role = this.auth.user()?.role;
    if (role === 'Admin') return 'Every center’s attendance and assessment trackers.';
    if (role === 'M&E Officer') return 'The trackers of the centers you follow.';
    return `Every tracker at ${this.auth.user()?.center ?? 'your center'}.`;
  });

  constructor() {
    if (apiMode) void this.load();
  }

  async load(): Promise<void> {
    try {
      this.rows.set(await api.get<TrackerRow[]>('/trackers'));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminCenter } from '../../core/admin-models';
import { AdminService } from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { Processing, describeError } from '../../core/processing';
import { CheckItem, Review, ReviewTeacher, TimeSession, addMonths, dayLabel, hm, monthLabel, monthNow, monthOnly, span, statusText, timeApi, whenAt } from '../../core/time';
import { exportReview } from '../../core/time-export';
import { FormDialog } from '../../shared/form-dialog';

/**
 * Time logs (AHA's answer to Q10): each teacher's month of sessions held and hours at a center. The Center Lead (their
 * own center) or the administrator (any center) checks what Pocket Lessons flagged, then approves the month, which
 * locks it; only they can reopen it.
 */
@Component({
  selector: 'pl-time-review',
  imports: [FormsModule, FormDialog],
  template: `
    <div class="page-head">
      <div>
        <p class="eyebrow">Implementing Hours · {{ data()?.center?.name ?? auth.user()?.center }}</p>
        <h1>Time logs</h1>
        <p>Approve each teacher's month: it then locks, and only you can reopen it.</p>
      </div>
      <button class="btn btn-ghost" type="button" (click)="export()" [disabled]="!data()?.totals?.sessions">Export (AHA layout)</button>
    </div>

    <div class="card adm-tools-card">
      <div class="adm-tools">
        @if (isAdmin) {
          <label class="field"><span>Center</span>
            <select class="select" name="c" [ngModel]="centerId()" (ngModelChange)="centerId.set($event); load()">
              @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </label>
        }
        <label class="field"><span>Month</span>
          <select class="select" name="m" [ngModel]="month()" (ngModelChange)="month.set($event); load()">
            @for (m of monthChoices; track m) { <option [value]="m">{{ monthLabel(m) }}</option> }
          </select>
        </label>
      </div>
    </div>

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    @if (data(); as d) {
      <div class="adm-stats">
        <div class="adm-stat"><span>Sessions held</span><strong>{{ d.totals.sessions }}</strong>{{ d.teachers.length }} teachers in {{ monthOnly(d.month) }}</div>
        <div class="adm-stat"><span>Teaching hours</span><strong>{{ hm(d.totals.minutes) }}</strong>from the class times</div>
        <div class="adm-stat"><span>Average present</span><strong>{{ d.totals.avgPresent }}</strong>per session</div>
        <div class="adm-stat"><span>To check</span><strong>{{ d.toCheck.length }}</strong>listed under the table</div>
      </div>

      <div class="tabs" role="tablist" aria-label="Views">
        @for (t of tabs; track t.key) {
          <button type="button" role="tab" [class.on]="tab() === t.key" [attr.aria-selected]="tab() === t.key" (click)="tab.set(t.key)">{{ t.label }}</button>
        }
      </div>

      @if (tab() === 'teachers') {
        <div class="card adm-table">
          @if (d.teachers.length) {
            <table class="table stack-xs">
              <thead><tr><th>Teacher</th><th>Classes</th><th class="num">Sessions held</th><th class="num">Hours</th><th class="num">Avg. present</th><th class="num">To check</th><th>{{ monthOnly(d.month) }}</th><th></th></tr></thead>
              <tbody>
                @for (t of d.teachers; track t.id) {
                  <tr>
                    <td><strong>{{ t.name }}</strong></td>
                    <td>{{ t.classes.join(', ') || '—' }}</td>
                    <td class="num">{{ t.sessions }}</td>
                    <td class="num nowrap">{{ hm(t.minutes) }}</td>
                    <td class="num">{{ t.sessions ? t.avgPresent : '—' }}</td>
                    <td class="num">{{ t.toCheck || '—' }}</td>
                    <td><span class="pill" [class.pill-teal]="t.status === 'approved'" [class.pill-sun]="t.status === 'submitted'" [class.pill-grey]="t.status === 'open'">{{ statusText(t.status, 'lead', t.approvedAt, t.approvedBy) }}</span></td>
                    <td class="acts">
                      @if (t.id === me) { <span class="small muted">The administrator approves yours</span> }
                      @else if (t.status === 'submitted') {
                        <button class="btn btn-ghost btn-sm" type="button" (click)="decide(t, 'reopen', $event)" [disabled]="busy()">Send back</button>
                        <button class="btn btn-primary btn-sm" type="button" (click)="decide(t, 'approve', $event)" [disabled]="busy()">Approve</button>
                      } @else if (t.status === 'approved') {
                        <button class="btn btn-ghost btn-sm" type="button" (click)="decide(t, 'reopen', $event)" [disabled]="busy()">Reopen</button>
                      }
                    </td>
                  </tr>
                }
                <tr class="total">
                  <td><strong>All teachers</strong></td><td></td>
                  <td class="num"><strong>{{ d.totals.sessions }}</strong></td>
                  <td class="num nowrap"><strong>{{ hm(d.totals.minutes) }}</strong></td>
                  <td class="num"><strong>{{ d.totals.avgPresent }}</strong></td>
                  <td class="num"><strong>{{ d.toCheck.length }}</strong></td>
                  <td colspan="2">{{ approvedCount() }} of {{ d.teachers.length }} approved</td>
                </tr>
              </tbody>
            </table>
          } @else {
            <div class="empty">No teachers with classes at this center yet.</div>
          }
        </div>
      }

      @if (tab() === 'sessions') {
        <div class="card adm-table">
          @if (d.sessions.length) {
            <table class="table stack-xs">
              <thead><tr><th>Date</th><th>Teacher</th><th>Class</th><th>Class time</th><th class="num">Hours</th><th class="num">Present</th><th>Recorded on</th><th>Notes</th></tr></thead>
              <tbody>
                @for (s of d.sessions; track s.id) {
                  <tr [class.removed]="s.removed">
                    <td class="nowrap">{{ dayLabel(s.date) }}</td>
                    <td>{{ s.teacherName }}</td>
                    <td>{{ s.classLabel }}</td>
                    <td class="nowrap">{{ span(s.start, s.end) }}</td>
                    <td class="num nowrap">{{ hm(s.minutes) }}</td>
                    <td class="num">{{ s.present }}</td>
                    <td>{{ s.recordedOn === 'phone' ? 'Phone' : 'Computer' }}</td>
                    <td class="notes">
                      @if (s.removed) { <span class="pill pill-red">Removed</span> } @else if (s.addedLater) { <span class="pill pill-grey">Added later</span> }
                      @if (s.note) { <span class="small muted">{{ s.note }}</span> }
                      @if (s.changes.length) { <button class="link" type="button" (click)="history.set(s)">History</button> }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          } @else {
            <div class="empty">No sessions logged in {{ monthLabel(d.month) }} yet.</div>
          }
        </div>
      }

      @if (tab() === 'totals') {
        <div class="card adm-table">
          <table class="table">
            <thead><tr><th>Program</th><th class="num">Sessions held</th><th class="num">Hours</th></tr></thead>
            <tbody>
              @for (p of d.programs; track p.program) {
                <tr><td>{{ p.program }}</td><td class="num">{{ p.sessions }}</td><td class="num">{{ hm(p.minutes) }}</td></tr>
              } @empty {
                <tr><td colspan="3" class="muted">No sessions yet.</td></tr>
              }
              <tr class="total"><td><strong>{{ d.center.name }}</strong></td><td class="num"><strong>{{ d.totals.sessions }}</strong></td><td class="num"><strong>{{ hm(d.totals.minutes) }}</strong></td></tr>
            </tbody>
          </table>
        </div>
      }

      <div class="card check">
        <h2 class="adm-card-title">To check before approving <span class="small muted">each one with the teacher's reason · flagged by Pocket Lessons, not by a person</span></h2>
        @for (k of d.toCheck; track k.sessionId + k.kind) {
          <div class="check-row">
            <span class="pill" [class.pill-sun]="k.kind === 'changed' || k.kind === 'twice'" [class.pill-grey]="k.kind === 'added'" [class.pill-red]="k.kind === 'removed'">{{ kindLabel[k.kind] }}</span>
            <div><strong>{{ k.teacherName }}</strong><span class="adm-sub">{{ k.classLabel }} · {{ dayLabel(k.date) }}</span></div>
            <div>{{ k.text }}@if (k.reason) {<span>: “{{ k.reason }}”</span>}</div>
            <button class="link" type="button" (click)="openHistory(k)">History</button>
          </div>
        } @empty {
          <p class="muted">Nothing to check: no session was added later, changed or removed this month.</p>
        }
      </div>
    } @else if (!error()) {
      <div class="card"><div class="empty">Loading…</div></div>
    }

    @if (history(); as s) {
      <pl-form-dialog #hd title="History" [lead]="(s.teacherName ?? '') + ' · ' + dayLabel(s.date) + ' · ' + s.classLabel" (closed)="history.set(null)">
        <ol class="hist">
          @for (h of s.changes; track $index) {
            <li><strong>{{ h.what }}</strong><span class="small muted">{{ h.by }} · {{ whenAt(h.at) }}</span>@if (h.reason) { <span>“{{ h.reason }}”</span> }</li>
          } @empty { <li class="muted">No changes: logged once{{ s.recordedOn === 'phone' ? ' on the phone' : '' }}.</li> }
        </ol>
        <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="hd.close()">Close</button></div>
      </pl-form-dialog>
    }
  `,
  styles: `
    .adm-tools-card { margin-bottom: 18px; }
    .adm-stat span { font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
    .tabs { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 12px; border-bottom: 1px solid var(--line); }
    .tabs button { border: 0; background: none; padding: 10px 12px; font: inherit; font-weight: 700; color: var(--muted); border-bottom: 3px solid transparent; cursor: pointer; min-height: 44px; }
    .tabs button.on { color: var(--teal-dark, var(--ink)); border-bottom-color: currentColor; }
    .num { text-align: right; }
    .nowrap { white-space: nowrap; }
    .acts { white-space: nowrap; text-align: right; }
    .acts .btn + .btn { margin-left: 6px; }
    tr.total td { background: var(--cream-2, #f4f4f0); }
    tr.removed td { color: var(--muted); }
    .notes { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .link { border: 0; background: none; padding: 0; font: inherit; font-weight: 700; color: var(--teal-dark, var(--ink)); cursor: pointer; text-decoration: underline; }
    .check { margin-top: 18px; padding: 18px; }
    .check-row { display: grid; grid-template-columns: 130px minmax(160px, 1fr) 3fr auto; gap: 12px; align-items: center; padding: 12px 0; border-top: 1px solid var(--line); }
    @media (max-width: 760px) { .check-row { grid-template-columns: 1fr; gap: 4px; } }
    .hist { display: grid; gap: 12px; padding-left: 20px; margin: 0 0 8px; }
    .hist li { display: grid; gap: 2px; }
  `,
})
export class TimeReview {
  readonly auth = inject(AuthService);
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  readonly isAdmin = this.auth.isAdmin();
  readonly me = this.auth.user()?.id ?? '';
  readonly centers = signal<AdminCenter[]>([]);
  readonly centerId = signal('');
  readonly month = signal(monthNow());
  readonly monthChoices = Array.from({ length: 13 }, (_, i) => addMonths(monthNow(), -i));
  readonly data = signal<Review | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly tab = signal<'teachers' | 'sessions' | 'totals'>('teachers');
  readonly history = signal<TimeSession | null>(null);
  readonly tabs = [
    { key: 'teachers' as const, label: 'By teacher' },
    { key: 'sessions' as const, label: 'All sessions' },
    { key: 'totals' as const, label: 'Monthly totals' },
  ];
  readonly kindLabel: Record<string, string> = { added: 'Added later', changed: 'Changed', removed: 'Removed', twice: 'Logged twice' };
  readonly approvedCount = computed(() => this.data()?.teachers.filter((t) => t.status === 'approved').length ?? 0);
  readonly hm = hm;
  readonly span = span;
  readonly dayLabel = dayLabel;
  readonly monthLabel = monthLabel;
  readonly monthOnly = monthOnly;
  readonly statusText = statusText;
  readonly whenAt = whenAt;

  constructor() {
    if (this.isAdmin) {
      this.admin.centers().then(
        (c) => {
          this.centers.set(c);
          if (c.length) {
            this.centerId.set(c[0].id);
            void this.load();
          } else this.error.set('Add a center first.');
        },
        (e) => this.error.set(describeError(e)),
      );
    } else void this.load();
  }

  async load(): Promise<void> {
    try {
      this.error.set('');
      this.data.set(await timeApi.review(this.isAdmin ? this.centerId() : undefined, this.month()));
    } catch (e) {
      this.data.set(null);
      this.error.set(describeError(e));
    }
  }

  openHistory(k: CheckItem): void {
    const s = this.data()?.sessions.find((x) => x.id === k.sessionId);
    if (s) this.history.set(s);
  }

  async decide(t: ReviewTeacher, action: 'approve' | 'reopen', event: Event): Promise<void> {
    const d = this.data();
    if (!d) return;
    const first = t.name.split(' ')[0];
    this.busy.set(true);
    await this.processing.run({
      title: action === 'approve' ? `Approving ${first}'s ${monthOnly(d.month)}` : `Reopening ${first}'s ${monthOnly(d.month)}`,
      detail: `${t.sessions} sessions · ${hm(t.minutes)}`,
      from: event,
      errorText: describeError,
      run: async () => {
        await (action === 'approve' ? timeApi.approve(d.month, t.id) : timeApi.reopen(d.month, t.id));
        await this.load();
      },
      done: {
        title: action === 'approve' ? `${monthLabel(d.month)} approved` : `${monthLabel(d.month)} reopened`,
        detail: action === 'approve' ? `${t.name}'s month is locked.` : `${t.name} can change it and submit it again.`,
      },
    });
    this.busy.set(false);
  }

  export(): void {
    const d = this.data();
    if (d) exportReview(d.center.name, d.month, d.sessions, d.teachers, d.toCheck);
  }
}

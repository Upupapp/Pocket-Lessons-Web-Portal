import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminCenter } from '../../core/admin-models';
import { AdminService } from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { Processing, describeError } from '../../core/processing';
import { Visit, Volunteers, clockAt, dayLabel, hm, hours2, monthLabel, monthNow, monthOnly, timeApi, todayPh, whenAt } from '../../core/time';
import { exportVolunteering } from '../../core/time-export';
import { FormDialog } from '../../shared/form-dialog';

/**
 * Super Parents (AHA's answer to Q11): parents check in and out on the teacher's phone when they volunteer at the
 * center. Their hours add up per parent and month over AHA's July-to-June year, with the grand total and ranking of
 * AHA's Volunteering Tracker. Teachers and the Center Lead see their own center; the administrator sees every center.
 */
@Component({
  selector: 'pl-super-parents',
  imports: [FormsModule, FormDialog],
  template: `
    <div class="page-head">
      <div>
        <p class="eyebrow">Volunteering Hours Tracker · {{ data()?.label ?? '' }}</p>
        <h1>Super Parents</h1>
        <p>Parents check in and out on the teacher's phone when they help at the center. Hours add up for each parent and month, from July to June.</p>
      </div>
      <button class="btn btn-ghost" type="button" (click)="export()" [disabled]="!data()">Export (AHA layout)</button>
    </div>

    <div class="card tools-card">
      <div class="adm-tools">
        @if (isAdmin) {
          <label class="field"><span>Center</span>
            <select class="select" name="c" [ngModel]="centerId()" (ngModelChange)="centerId.set($event); load()">
              <option value="">All centers</option>
              @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </label>
        }
        <label class="field"><span>Year</span>
          <select class="select" name="y" [ngModel]="year()" (ngModelChange)="year.set(+$event); load()">
            @for (y of years; track y) { <option [value]="y">July {{ y }} – June {{ y + 1 }}</option> }
          </select>
        </label>
        <label class="field"><span>Check-ins of</span>
          <select class="select" name="m" [ngModel]="month()" (ngModelChange)="month.set($event); load()">
            @for (m of data()?.months ?? []; track m) { <option [value]="m">{{ monthLabel(m) }}</option> }
          </select>
        </label>
      </div>
    </div>

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    @if (data(); as d) {
      <div class="adm-stats">
        <div class="adm-stat"><span>Super Parents</span><strong>{{ parentCount() }}</strong>with time this year</div>
        <div class="adm-stat"><span>Hours this year</span><strong>{{ hm(yearMinutes()) }}</strong>{{ d.label }}</div>
        <div class="adm-stat"><span>{{ monthOnly(month()) }}</span><strong>{{ hm(monthMinutes()) }}</strong>from finished check-outs</div>
        <div class="adm-stat"><span>Still checked in</span><strong>{{ d.open.length }}</strong>{{ d.open.length ? 'listed below' : 'none' }}</div>
      </div>

      @if (d.open.length) {
        <div class="card open">
          <h2 class="adm-card-title">Still checked in</h2>
          @for (v of d.open; track v.id) {
            <div class="open-row">
              <div><strong>{{ v.name }}</strong><span class="adm-sub">{{ centerName(v.centerId) }} · in {{ dayLabel(v.date) }} at {{ clockAt(v.inAt) }}</span></div>
              @if (v.date === today) { <span class="pill pill-teal">Helping now</span> } @else { <span class="pill pill-sun">Not checked out</span> }
              <button class="btn btn-ghost btn-sm" type="button" (click)="openFix(v)">Set check-out</button>
            </div>
          }
        </div>
      }

      @for (c of d.centers; track c.id) {
        <div class="card adm-table ctr">
          <h2 class="adm-card-title">{{ c.name }} <span class="small muted">{{ hm(c.total) }} in all</span></h2>
          @if (c.parents.length) {
            <table class="table hours">
              <thead>
                <tr>
                  <th class="num">Rank</th><th>Super Parent</th>
                  @for (m of d.months; track m) { <th class="num">{{ monthOnly(m).slice(0, 3) }}</th> }
                  <th class="num">Grand total</th>
                </tr>
              </thead>
              <tbody>
                @for (p of c.parents; track p.familyId) {
                  <tr>
                    <td class="num">{{ p.rank }}</td>
                    <td><strong>{{ p.name }}</strong><span class="adm-sub">{{ p.visits }} {{ p.visits === 1 ? 'visit' : 'visits' }}</span></td>
                    @for (m of p.minutes; track $index) { <td class="num" [class.zero]="!m">{{ m ? hours2(m) : '0' }}</td> }
                    <td class="num"><strong>{{ hours2(p.total) }}</strong></td>
                  </tr>
                }
                <tr class="total">
                  <td></td><td><strong>Monthly total</strong></td>
                  @for (m of c.monthTotals; track $index) { <td class="num"><strong>{{ hours2(m) }}</strong></td> }
                  <td class="num"><strong>{{ hours2(c.total) }}</strong></td>
                </tr>
              </tbody>
            </table>
            <p class="small muted foot">Hours, as in AHA's tracker (1.50 = 1 h 30 min).</p>
          } @else {
            <div class="empty">No check-ins in {{ d.label }} yet. Super Parents check in on a teacher's phone (Super Parents today).</div>
          }
        </div>
      }

      <div class="card adm-table">
        <h2 class="adm-card-title">Check-ins in {{ monthLabel(month()) }}</h2>
        @if (d.visits.length) {
          <table class="table stack-xs">
            <thead><tr><th>Date</th><th>Super Parent</th>@if (d.centers.length > 1) { <th>Center</th> }<th>In</th><th>Out</th><th class="num">Time</th><th>Changes</th></tr></thead>
            <tbody>
              @for (v of d.visits; track v.id) {
                <tr>
                  <td class="nowrap">{{ dayLabel(v.date) }}</td>
                  <td>{{ v.name }}</td>
                  @if (d.centers.length > 1) { <td>{{ centerName(v.centerId) }}</td> }
                  <td class="nowrap">{{ clockAt(v.inAt) }}</td>
                  <td class="nowrap">{{ v.outAt ? clockAt(v.outAt) : '—' }}</td>
                  <td class="num nowrap">{{ v.outAt ? hm(v.minutes) : 'still in' }}</td>
                  <td class="notes">
                    @for (h of v.changes; track $index) { <span class="small">{{ h.what }} — {{ h.by }}, {{ whenAt(h.at) }}@if (h.reason) {<span>: “{{ h.reason }}”</span>}</span> }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <div class="empty">No check-ins in {{ monthLabel(month()) }}.</div>
        }
      </div>
    } @else if (!error()) {
      <div class="card"><div class="empty">Loading…</div></div>
    }

    @if (fixing(); as v) {
      <pl-form-dialog #fx [title]="'Set ' + v.name + '’s check-out'" [lead]="'Checked in ' + dayLabel(v.date) + ' at ' + clockAt(v.inAt) + '. The change and your reason stay in the history.'" (closed)="fixing.set(null)">
        <form (ngSubmit)="saveFix(v, $event)" novalidate>
          <div class="dlg-grid">
            <label class="field"><span>Checked out at</span><input class="input" type="time" name="out" [(ngModel)]="fixTime" /></label>
            <label class="field"><span>Why is it set here?</span><input class="input" name="reason" maxlength="300" [(ngModel)]="fixReason" placeholder="For example: forgot to check out" /></label>
          </div>
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="fx.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save check-out</button>
          </div>
        </form>
      </pl-form-dialog>
    }
  `,
  styles: `
    .tools-card { margin-bottom: 18px; }
    .adm-stat span { font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
    .card + .card { margin-top: 16px; }
    .ctr, .open { padding: 16px; }
    .num { text-align: right; }
    .nowrap { white-space: nowrap; }
    .hours td, .hours th { padding-left: 6px; padding-right: 6px; }
    .zero { color: var(--muted); }
    tr.total td { background: var(--cream-2, #f4f4f0); }
    .foot { padding: 8px 4px 0; }
    .open-row { display: grid; grid-template-columns: 1fr auto auto; gap: 12px; align-items: center; padding: 10px 0; border-top: 1px solid var(--line); }
    .notes { display: grid; gap: 2px; }
  `,
})
export class SuperParents {
  readonly auth = inject(AuthService);
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  readonly isAdmin = this.auth.isAdmin();
  readonly today = todayPh();
  readonly centers = signal<AdminCenter[]>([]);
  readonly centerId = signal('');
  private readonly thisYear = Number(this.today.slice(0, 4)) - (Number(this.today.slice(5, 7)) < 7 ? 1 : 0);
  readonly years = [this.thisYear, this.thisYear - 1, this.thisYear - 2];
  readonly year = signal(this.thisYear);
  readonly month = signal(monthNow());
  readonly data = signal<Volunteers | null>(null);
  readonly error = signal('');
  readonly formError = signal('');
  readonly busy = signal(false);
  readonly fixing = signal<Visit | null>(null);
  fixTime = '';
  fixReason = '';
  readonly parentCount = computed(() => this.data()?.centers.reduce((a, c) => a + c.parents.filter((p) => p.total > 0).length, 0) ?? 0);
  readonly yearMinutes = computed(() => this.data()?.centers.reduce((a, c) => a + c.total, 0) ?? 0);
  readonly monthMinutes = computed(() => {
    const d = this.data();
    const i = d?.months.indexOf(this.month()) ?? -1;
    return d && i >= 0 ? d.centers.reduce((a, c) => a + c.monthTotals[i], 0) : 0;
  });
  readonly hm = hm;
  readonly hours2 = hours2;
  readonly dayLabel = dayLabel;
  readonly clockAt = clockAt;
  readonly whenAt = whenAt;
  readonly monthLabel = monthLabel;
  readonly monthOnly = monthOnly;

  constructor() {
    if (this.isAdmin) {
      this.admin.centers().then(
        (c) => this.centers.set(c),
        () => undefined,
      );
    }
    void this.load();
  }

  async load(): Promise<void> {
    try {
      this.error.set('');
      const d = await timeApi.volunteers({ centerId: this.centerId() || undefined, year: this.year(), month: this.month() });
      if (!d.months.includes(this.month())) {
        // A different year: show its last month that has begun.
        const now = monthNow();
        this.month.set([...d.months].reverse().find((m) => m <= now) ?? d.months[0]);
        this.data.set(await timeApi.volunteers({ centerId: this.centerId() || undefined, year: this.year(), month: this.month() }));
      } else this.data.set(d);
    } catch (e) {
      this.data.set(null);
      this.error.set(describeError(e));
    }
  }

  centerName(id: string): string {
    return this.data()?.centers.find((c) => c.id === id)?.name ?? '';
  }

  openFix(v: Visit): void {
    this.formError.set('');
    this.fixTime = '';
    this.fixReason = '';
    this.fixing.set(v);
  }

  async saveFix(v: Visit, event: Event): Promise<void> {
    this.formError.set('');
    if (!this.fixTime) return this.formError.set('Enter the check-out time.');
    if (!this.fixReason.trim()) return this.formError.set('Write why the check-out is set here.');
    // The check-out time on the day of the check-in, in Philippine time.
    const outAt = new Date(`${v.date}T${this.fixTime}:00+08:00`).toISOString();
    this.busy.set(true);
    const r = await this.processing.run({
      title: `Saving ${v.name}'s check-out`,
      detail: dayLabel(v.date),
      from: event,
      errorText: describeError,
      run: async () => {
        await timeApi.checkOut(v.id, outAt, this.fixReason.trim());
        this.fixing.set(null);
        await this.load();
      },
      done: { title: 'Check-out saved', detail: v.name },
    });
    this.busy.set(false);
    if (!r.ok) this.formError.set(r.error);
  }

  export(): void {
    const d = this.data();
    if (d) exportVolunteering(d);
  }
}

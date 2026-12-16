import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { apiMode } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { Processing, describeError } from '../../core/processing';
import { REPORT_LENGTHS, Report, ReportOptions, figure, periodLabel, periodStarts, reportsApi } from '../../core/reports';
import { downloadBlob } from '../../core/xlsx';
import { ReportBody } from './report-body';
import { ReportTargets } from './report-targets';

/**
 * Reports (Plan 06; AHA's answers to Q23 and Q24): the monthly report of a center for AHA's program team, and the
 * quarterly, six-month and yearly ones for the funders, counted from the records the teachers keep. A Center Lead opens
 * their own center's, an M&E Officer the centers they follow, and the administrator every center's and the targets.
 */
@Component({
  selector: 'pl-reports',
  imports: [FormsModule, ReportBody, ReportTargets],
  template: `
    <div class="page-head">
      <div>
        <p class="eyebrow">Monitoring &amp; Evaluation</p>
        <h1>Reports</h1>
        <p>Counted from the trackers, the time logs and the students’ records. Nothing to type in twice.</p>
      </div>
      @if (tab() === 'report') { <button class="btn btn-primary" type="button" (click)="export($event)" [disabled]="!data() || loading()">Download for Excel</button> }
    </div>

    @if (isAdmin) {
      <div class="tabs" role="tablist" aria-label="Reports">
        <button type="button" role="tab" [class.on]="tab() === 'report'" [attr.aria-selected]="tab() === 'report'" (click)="show('report')">Report</button>
        <button type="button" role="tab" [class.on]="tab() === 'targets'" [attr.aria-selected]="tab() === 'targets'" (click)="show('targets')">Targets</button>
      </div>
    }

    @if (tab() === 'targets') {
      <pl-report-targets />
    } @else {
      @if (options(); as o) {
        <div class="card tools">
          <div class="adm-tools">
            <label class="field"><span>Report</span>
              <select class="select" name="n" [ngModel]="months()" (ngModelChange)="setLength(+$event)">
                @for (l of lengths; track l.months) { <option [value]="l.months">{{ l.label }}</option> }
              </select>
            </label>
            <label class="field wide"><span>Period</span>
              <select class="select" name="p" [ngModel]="from()" (ngModelChange)="from.set($event); load()">
                @for (m of starts(); track m) { <option [value]="m">{{ periodLabel(m, months()) }}</option> }
              </select>
            </label>
            @if (o.centers.length > 1) {
              <label class="field wide"><span>Center</span>
                <select class="select" name="c" [ngModel]="centerId()" (ngModelChange)="centerId.set($event); load()">
                  <option value="">All centers</option>
                  @for (c of o.centers; track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                </select>
              </label>
            }
          </div>
        </div>
      }

      @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

      @if (data(); as d) {
        <div class="sheet" [class.busy]="loading()" [attr.aria-busy]="loading()">
          <div class="title"><h2>{{ d.centerName }}</h2><p>{{ d.period }}@if (d.running) { <span class="pill pill-sun">So far: this period is not over yet</span> }</p></div>
          <div class="adm-stats">
            <div class="adm-stat"><span>Active</span><strong>{{ figure(d.figures.active) }}</strong>of {{ figure(d.figures.enrolled) }} enrolled</div>
            <div class="adm-stat"><span>Hours taught</span><strong>{{ figure(d.figures.taught.hours, 'hours') }}</strong>{{ d.figures.targetHours ? 'target ' + figure(d.figures.targetHours, 'hours') : 'no target yet' }}</div>
            <div class="adm-stat"><span>Attendance</span><strong>{{ figure(d.figures.attendance, 'pct') }}</strong>present over enrolled</div>
            <div class="adm-stat"><span>Retention</span><strong>{{ figure(d.figures.retention, 'pct') }}</strong>{{ d.figures.out.total ? figure(d.figures.out.total) + ' left' : 'no one left' }}</div>
            <div class="adm-stat"><span>Moved up</span><strong>{{ figure(d.figures.movedUp.rate, 'pct') }}</strong>{{ figure(d.figures.movedUp.learners) }} of {{ figure(d.figures.movedUp.of) }} learners</div>
          </div>
          @if (d.figures.check.length) {
            <div class="check" role="note">
              <h3>To check before sending</h3>
              <ul>@for (c of d.figures.check; track c) { <li>{{ c }}</li> }</ul>
            </div>
          }
          <pl-report-body [report]="d">
            @if (d.centers.length === 1 && d.months.length === 1) {
              <div class="partners">
                <label class="field"><span>Add a community partner of {{ d.period }}</span>
                  <span class="row"><input class="input" name="partner" [(ngModel)]="partner" maxlength="120" placeholder="For example, Barangay Health Center" (keydown.enter)="addPartner($event)" />
                  <button class="btn btn-ghost" type="button" (click)="addPartner($event)" [disabled]="!partner.trim() || saving()">Add</button></span>
                </label>
                @if (partners().length) {
                  <ul>@for (n of partners(); track n) { <li><span>{{ n }}</span><button type="button" (click)="removePartner(n)" [disabled]="saving()" [attr.aria-label]="'Remove ' + n">Remove</button></li> }</ul>
                }
              </div>
            }
          </pl-report-body>
        </div>
      } @else if (!error()) {
        <div class="card"><div class="empty">Counting the records…</div></div>
      }
    }
  `,
  styles: `
    .tabs { display: flex; gap: 4px; margin-bottom: 16px; border-bottom: 1px solid var(--line); }
    .tabs button { border: 0; background: none; padding: 10px 14px; min-height: 44px; font: inherit; font-weight: 700; color: var(--muted); border-bottom: 3px solid transparent; cursor: pointer; }
    .tabs button.on { color: var(--teal-dark); border-bottom-color: currentColor; }
    .tools { margin-bottom: 20px; }
    .tools .field { margin-bottom: 0; }
    .adm-tools .field { flex: 0 1 200px; }
    .adm-tools .wide { flex: 0 1 300px; }
    .title { margin-bottom: 14px; }
    .title h2 { font-family: var(--serif); font-size: 24px; text-wrap: balance; }
    .title p { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; color: var(--ink-2); }
    .sheet { transition: opacity .15s ease-out; }
    .sheet.busy { opacity: .55; }
    .adm-stat span { font-size: 13px; font-weight: 700; }
    .adm-stat strong { font-variant-numeric: tabular-nums; }
    .check { margin-bottom: 18px; padding: 16px 22px; border-radius: var(--r-lg); background: var(--sun-soft); color: #5a3d00; }
    .check h3 { margin: 0 0 6px; font-size: 16px; }
    .check ul { display: grid; gap: 4px; margin: 0; padding-left: 18px; max-width: 80ch; }
    .partners { margin-top: 14px; }
    .partners .row { display: flex; gap: 8px; }
    .partners .input { flex: 1; min-width: 0; }
    .partners ul { list-style: none; margin: 10px 0 0; padding: 0; }
    .partners li { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 44px; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
    .partners li button { border: 0; background: none; min-height: 44px; font: inherit; font-weight: 700; color: var(--red); cursor: pointer; }
  `,
})
export class Reports {
  private readonly auth = inject(AuthService);
  private readonly processing = inject(Processing);
  readonly isAdmin = this.auth.isAdmin();
  readonly lengths = REPORT_LENGTHS;
  readonly tab = signal<'report' | 'targets'>('report');
  readonly options = signal<ReportOptions | null>(null);
  readonly months = signal(1);
  readonly from = signal('');
  readonly centerId = signal('');
  readonly data = signal<Report | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly starts = computed(() => periodStarts(this.options()?.months.map((m) => m.month) ?? [], this.months()));
  readonly partners = computed(() => this.data()?.partners[this.data()!.months[0]?.month ?? ''] ?? []);
  partner = '';
  private asked = 0;
  readonly figure = figure;
  readonly periodLabel = periodLabel;

  constructor() {
    if (!apiMode) {
      this.error.set('Reports need the server: the sample data of this preview has no reports.');
      return;
    }
    reportsApi.options().then(
      (o) => {
        this.options.set(o);
        if (!o.centers.length) return this.error.set('Add a center first.');
        this.centerId.set(o.centers.length === 1 ? o.centers[0].id : '');
        this.from.set(o.now);
        void this.load();
      },
      (e) => this.error.set(describeError(e)),
    );
  }

  show(tab: 'report' | 'targets'): void {
    // Targets may have changed: the report is counted again.
    if (tab === 'report' && this.tab() === 'targets') void this.load();
    this.tab.set(tab);
  }

  setLength(n: number): void {
    this.months.set(n);
    const starts = this.starts();
    // The period that holds the month shown until now.
    if (!starts.includes(this.from())) this.from.set(starts.find((m) => m <= this.from()) ?? starts[0] ?? this.from());
    void this.load();
  }

  async load(): Promise<void> {
    if (!this.options() || !this.from()) return;
    const mine = ++this.asked;
    this.loading.set(true);
    this.error.set('');
    try {
      const d = await reportsApi.report({ centerId: this.centerId(), from: this.from(), months: this.months() });
      if (mine === this.asked) this.data.set(d);
    } catch (e) {
      if (mine === this.asked) {
        this.data.set(null);
        this.error.set(describeError(e));
      }
    } finally {
      if (mine === this.asked) this.loading.set(false);
    }
  }

  async export(event: Event): Promise<void> {
    const d = this.data();
    if (!d) return;
    let name = '';
    await this.processing.run({
      title: 'Making the Excel file',
      detail: `${d.centerName} · ${d.period}`,
      from: event,
      errorText: describeError,
      run: async () => {
        const f = await reportsApi.exportFile({ centerId: this.centerId(), from: this.from(), months: this.months() });
        name = f.name || `${d.centerName} - Report - ${d.period}.xlsx`;
        downloadBlob(f.blob, name);
      },
      done: () => ({ title: 'The report is ready', detail: name }),
    });
  }

  addPartner(event: Event): void {
    event.preventDefault();
    const name = this.partner.trim();
    if (!name || this.saving()) return;
    if (!this.partners().some((p) => p.toLowerCase() === name.toLowerCase())) void this.savePartners([...this.partners(), name]);
    this.partner = '';
  }

  removePartner(name: string): void {
    void this.savePartners(this.partners().filter((p) => p !== name));
  }

  private async savePartners(names: string[]): Promise<void> {
    const d = this.data();
    if (!d) return;
    this.saving.set(true);
    try {
      await reportsApi.savePartners(d.centers[0].id, d.months[0].month, names);
      await this.load();
    } catch (e) {
      this.error.set(describeError(e));
    } finally {
      this.saving.set(false);
    }
  }
}

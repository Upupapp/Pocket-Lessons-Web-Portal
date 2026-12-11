import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { uid } from '../../core/models';
import { Processing, describeError } from '../../core/processing';
import {
  MyMonth,
  SessionChange,
  TimeSession,
  dayLabel,
  hm,
  minutesBetween,
  monthLabel,
  monthNow,
  monthOnly,
  span,
  statusText,
  timeApi,
  todayPh,
  whenAt,
} from '../../core/time';
import { exportImplementingHours } from '../../core/time-export';
import { FormDialog } from '../../shared/form-dialog';

interface SessionForm {
  id: string;
  isNew: boolean;
  classId: string;
  date: string;
  start: string;
  end: string;
  present: number | null;
  note: string;
  reason: string;
}

/**
 * My time log (AHA's "Implementing Hours", Q9): the sessions a teacher held each month and their hours. No clock-in:
 * the hours come from the class time. She logs each class on her phone after it ends; here she sees the month, adds a
 * missed session or changes one (with a reason the Center Lead sees), and submits the month for approval (Q10).
 */
@Component({
  selector: 'pl-my-time-log',
  imports: [FormsModule, FormDialog],
  template: `
    <div class="page-head">
      <div>
        <p class="eyebrow">Implementing Hours · {{ auth.user()?.center }}</p>
        <h1>My time log</h1>
        <p>The classes you held and their hours. Log each class on your phone after it ends (Log a session); it arrives here when the phone has signal.</p>
      </div>
      <div class="head-actions">
        <button class="btn btn-ghost" type="button" (click)="openAdd()" [disabled]="!data() || locked()">+ Add a missed session</button>
        <button class="btn btn-ghost" type="button" (click)="export()" [disabled]="!data()?.totals?.sessions">Export (AHA layout)</button>
      </div>
    </div>

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    @if (data(); as d) {
      <div class="month-bar">
        <div class="tabs" role="tablist" aria-label="Months">
          @for (m of d.months; track m.month) {
            <button type="button" role="tab" [class.on]="m.month === d.month" [attr.aria-selected]="m.month === d.month" (click)="load(m.month)">
              {{ monthOnly(m.month) }}@if (m.month.slice(0, 4) !== d.month.slice(0, 4)) { {{ ' ' + m.month.slice(0, 4) }} }
            </button>
          }
        </div>
        <div class="status">
          <span class="pill" [class.pill-teal]="d.status === 'approved'" [class.pill-sun]="d.status === 'submitted'" [class.pill-grey]="d.status === 'open'">
            {{ monthOnly(d.month) }}: {{ statusText(d.status, 'me', d.approvedAt, d.approvedBy) }}
          </span>
          @if (d.status === 'open' && d.month <= thisMonth) {
            <button class="btn btn-primary btn-sm" type="button" (click)="submit($event)" [disabled]="busy()">Submit {{ monthOnly(d.month) }} for approval</button>
          }
        </div>
      </div>

      <div class="adm-stats">
        <div class="adm-stat"><span>Sessions held</span><strong>{{ d.totals.sessions }}</strong>in {{ monthOnly(d.month) }}</div>
        <div class="adm-stat"><span>Teaching hours</span><strong>{{ hm(d.totals.minutes) }}</strong>from the class times</div>
        <div class="adm-stat"><span>Average present</span><strong>{{ d.totals.avgPresent }}</strong>per session</div>
        <div class="adm-stat"><span>Changed or added later</span><strong>{{ d.totals.changedOrAdded }}</strong>your Center Lead sees your reasons</div>
      </div>

      <div class="card adm-table">
        @if (d.sessions.length) {
          <table class="table stack-xs">
            <thead>
              <tr><th>Date</th><th>Class</th><th>Class time</th><th class="num">Hours</th><th class="num">Present</th><th>Recorded on</th><th>Notes</th><th></th></tr>
            </thead>
            <tbody>
              @for (s of d.sessions; track s.id) {
                <tr [class.removed]="s.removed">
                  <td class="nowrap">{{ dayLabel(s.date) }}</td>
                  <td>{{ s.classLabel }}</td>
                  <td class="nowrap">{{ span(s.start, s.end) }}</td>
                  <td class="num nowrap">{{ hm(s.minutes) }}</td>
                  <td class="num">{{ s.present }}</td>
                  <td>{{ s.recordedOn === 'phone' ? 'Phone' : 'Computer' }}</td>
                  <td class="notes">
                    @if (s.removed) { <span class="pill pill-red">Removed</span> }
                    @else if (s.addedLater) { <span class="pill pill-grey">Added later</span> }
                    @if (!s.removed && edited(s)) { <span class="pill pill-sun">Changed</span> }
                    @if (lastReason(s); as r) { <span class="why">“{{ r }}”</span> }
                    @if (s.note) { <span class="small muted">{{ s.note }}</span> }
                    @if (s.changes.length) { <button class="link" type="button" (click)="history.set(s)">History</button> }
                  </td>
                  <td class="acts">
                    @if (!s.removed && !locked()) {
                      <button class="btn btn-ghost btn-sm" type="button" (click)="openChange(s)">Change</button>
                      <button class="btn btn-ghost btn-sm" type="button" (click)="removing.set(s); removeReason = ''">Remove</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <p class="foot small muted">Adding a missed session or changing one asks for a reason, and every change stays in the history. Changing a submitted month sends it back to you to submit again.</p>
        } @else {
          <div class="empty">No sessions in {{ monthLabel(d.month) }} yet. After each class, open Pocket Lessons on your phone and tap Log a session.</div>
        }
      </div>
    } @else if (!error()) {
      <div class="card"><div class="empty">Loading…</div></div>
    }

    @if (form(); as f) {
      <pl-form-dialog #fd [title]="f.isNew ? 'Add a missed session' : 'Change this session'" [lead]="f.isNew ? 'For a class you held but did not log on your phone.' : 'Your Center Lead sees what changed and why.'" (closed)="form.set(null)">
        <form (ngSubmit)="save($event)" novalidate>
          <div class="dlg-grid">
            <label class="field"><span>Class</span>
              <select class="select" name="cls" [(ngModel)]="f.classId" (ngModelChange)="fillTimes(f)">
                @for (c of data()?.classes ?? []; track c.id) { <option [value]="c.id">{{ c.label }}</option> }
              </select>
            </label>
            <label class="field"><span>Date</span><input class="input" type="date" name="date" [(ngModel)]="f.date" [max]="today" /></label>
            <label class="field"><span>Class starts</span><input class="input" type="time" name="start" [(ngModel)]="f.start" /></label>
            <label class="field"><span>Class ends</span><input class="input" type="time" name="end" [(ngModel)]="f.end" /></label>
            <label class="field"><span>Number of participants</span><input class="input" type="number" min="0" max="500" name="present" [(ngModel)]="f.present" /></label>
            <label class="field"><span>Note (optional)</span><input class="input" name="note" maxlength="300" [(ngModel)]="f.note" placeholder="For example: read-aloud, games" /></label>
          </div>
          @if (f.start && f.end && minutesBetween(f.start, f.end) > 0) { <p class="dlg-note">= {{ hm(minutesBetween(f.start, f.end)) }}. No clock times are kept: the hours come from the class time, as in AHA's “Implementing Hours” sheet.</p> }
          <label class="field"><span>{{ f.isNew ? 'Why is it added here?' : 'Why is it changed?' }} (your Center Lead sees this)</span>
            <input class="input" name="reason" maxlength="300" [(ngModel)]="f.reason" [placeholder]="f.isNew ? 'For example: phone battery died' : 'For example: wrong class time'" />
          </label>
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ f.isNew ? 'Add session' : 'Save changes' }}</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    @if (removing(); as s) {
      <pl-form-dialog #rd title="Remove this session?" [lead]="dayLabel(s.date) + ' · ' + s.classLabel + '. It stays in the history but is no longer counted.'" (closed)="removing.set(null)">
        <form (ngSubmit)="remove(s, $event)" novalidate>
          <label class="field"><span>Why is it removed? (your Center Lead sees this)</span>
            <input class="input" name="reason" maxlength="300" [(ngModel)]="removeReason" placeholder="For example: logged twice" />
          </label>
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="rd.close()">Cancel</button>
            <button class="btn btn-danger" type="submit" [disabled]="busy()">Remove session</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    @if (history(); as s) {
      <pl-form-dialog #hd title="History" [lead]="dayLabel(s.date) + ' · ' + s.classLabel" (closed)="history.set(null)">
        <ol class="hist">
          @for (h of s.changes; track $index) {
            <li><strong>{{ h.what }}</strong><span class="small muted">{{ h.by }} · {{ whenAt(h.at) }}</span>@if (h.reason) { <span>“{{ h.reason }}”</span> }</li>
          }
        </ol>
        <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="hd.close()">Close</button></div>
      </pl-form-dialog>
    }
  `,
  styles: `
    .head-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .month-bar { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; border-bottom: 1px solid var(--line); }
    .tabs { display: flex; gap: 4px; flex-wrap: wrap; }
    .tabs button { border: 0; background: none; padding: 10px 12px; font: inherit; font-weight: 700; color: var(--muted); border-bottom: 3px solid transparent; cursor: pointer; min-height: 44px; }
    .tabs button.on { color: var(--teal-dark, var(--ink)); border-bottom-color: currentColor; }
    .status { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding-bottom: 8px; }
    .adm-stat span { font-size: 12px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; }
    .num { text-align: right; }
    .nowrap { white-space: nowrap; }
    .notes { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    .why { font-style: italic; }
    .acts { white-space: nowrap; text-align: right; }
    tr.removed td { color: var(--muted); }
    tr.removed td:not(.notes):not(.acts) { text-decoration: line-through; }
    .link { border: 0; background: none; padding: 0; font: inherit; font-weight: 700; color: var(--teal-dark, var(--ink)); cursor: pointer; text-decoration: underline; }
    .foot { padding: 10px 8px 6px; }
    .hist { display: grid; gap: 12px; padding-left: 20px; margin: 0 0 8px; }
    .hist li { display: grid; gap: 2px; }
  `,
})
export class MyTimeLog {
  readonly auth = inject(AuthService);
  private readonly processing = inject(Processing);
  readonly data = signal<MyMonth | null>(null);
  readonly error = signal('');
  readonly formError = signal('');
  readonly busy = signal(false);
  readonly form = signal<SessionForm | null>(null);
  readonly removing = signal<TimeSession | null>(null);
  readonly history = signal<TimeSession | null>(null);
  readonly locked = computed(() => this.data()?.status === 'approved');
  removeReason = '';
  readonly today = todayPh();
  readonly thisMonth = monthNow();
  readonly hm = hm;
  readonly span = span;
  readonly dayLabel = dayLabel;
  readonly monthLabel = monthLabel;
  readonly monthOnly = monthOnly;
  readonly statusText = statusText;
  readonly whenAt = whenAt;
  readonly minutesBetween = minutesBetween;

  constructor() {
    void this.load();
  }

  async load(month?: string): Promise<void> {
    try {
      this.error.set('');
      this.data.set(await timeApi.mine(month ?? this.data()?.month));
    } catch (e) {
      this.error.set(describeError(e));
    }
  }

  edited(s: TimeSession): boolean {
    return s.changes.some((c) => c.what !== 'Added later on a computer' && c.what !== 'Removed');
  }

  lastReason(s: TimeSession): string {
    const withReason = s.changes.filter((c: SessionChange) => c.reason);
    return withReason.length ? withReason[withReason.length - 1].reason! : '';
  }

  openAdd(): void {
    const d = this.data();
    if (!d) return;
    const first = d.classes[0];
    const day = d.month === this.thisMonth ? this.today : `${d.month}-01`;
    this.formError.set('');
    this.form.set({ id: uid('ses'), isNew: true, classId: first?.id ?? '', date: day, start: first?.start ?? '', end: first?.end ?? '', present: null, note: '', reason: '' });
  }

  openChange(s: TimeSession): void {
    this.formError.set('');
    this.form.set({ id: s.id, isNew: false, classId: s.classId, date: s.date, start: s.start, end: s.end, present: s.present, note: s.note, reason: '' });
  }

  fillTimes(f: SessionForm): void {
    const c = this.data()?.classes.find((x) => x.id === f.classId);
    if (f.isNew && c?.start && c.end) {
      f.start = c.start;
      f.end = c.end;
    }
  }

  async save(event: Event): Promise<void> {
    const f = this.form();
    if (!f) return;
    this.formError.set('');
    if (!f.classId) return this.formError.set('Choose the class. Ask your administrator if you have none.');
    if (!f.date || !f.start || !f.end) return this.formError.set('Fill in the date and the class time.');
    if (minutesBetween(f.start, f.end) <= 0) return this.formError.set('The class ends after it starts.');
    if (f.present === null || f.present === undefined || Number(f.present) < 0) return this.formError.set('Enter the number of participants.');
    if (!f.reason.trim()) return this.formError.set(f.isNew ? 'Write why it is added here.' : 'Write why it is changed.');
    this.busy.set(true);
    const r = await this.processing.run({
      title: f.isNew ? 'Adding the session' : 'Saving the session',
      detail: dayLabel(f.date),
      from: event,
      errorText: describeError,
      run: async () => {
        await timeApi.save(f.id, { classId: f.classId, date: f.date, start: f.start, end: f.end, present: Number(f.present), note: f.note.trim(), reason: f.reason.trim() });
        this.form.set(null);
        await this.load(f.date.slice(0, 7));
      },
      done: { title: f.isNew ? 'Session added' : 'Session saved', detail: dayLabel(f.date) },
    });
    this.busy.set(false);
    if (!r.ok) this.formError.set(r.error);
  }

  async remove(s: TimeSession, event: Event): Promise<void> {
    this.formError.set('');
    if (!this.removeReason.trim()) return this.formError.set('Write why it is removed.');
    this.busy.set(true);
    const r = await this.processing.run({
      title: 'Removing the session',
      detail: dayLabel(s.date),
      from: event,
      errorText: describeError,
      run: async () => {
        await timeApi.remove(s.id, this.removeReason.trim());
        this.removing.set(null);
        await this.load();
      },
      done: { title: 'Session removed', detail: 'It stays in the history.' },
    });
    this.busy.set(false);
    if (!r.ok) this.formError.set(r.error);
  }

  async submit(event: Event): Promise<void> {
    const d = this.data();
    if (!d) return;
    this.busy.set(true);
    await this.processing.run({
      title: `Submitting ${monthLabel(d.month)}`,
      detail: `${d.totals.sessions} sessions · ${hm(d.totals.minutes)}`,
      from: event,
      errorText: describeError,
      run: async () => {
        await timeApi.submit(d.month);
        await this.load(d.month);
      },
      done: { title: `${monthLabel(d.month)} submitted`, detail: 'Your Center Lead approves it next.' },
    });
    this.busy.set(false);
  }

  export(): void {
    const d = this.data();
    const me = this.auth.user();
    if (!d || !me) return;
    exportImplementingHours({
      center: me.center,
      month: d.month,
      sessions: d.sessions.map((s) => ({ ...s, teacherName: me.name })),
      teachers: [{ name: me.name, classes: d.classes.map((c) => c.label), sessions: d.totals.sessions, minutes: d.totals.minutes, avgPresent: d.totals.avgPresent, status: d.status, approvedAt: d.approvedAt, approvedBy: d.approvedBy }],
      checks: [],
      scope: me.name,
    });
  }
}

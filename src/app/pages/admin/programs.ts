import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Program, Round, SchoolYear, SchoolYearInput, fmtDate } from '../../core/admin-models';
import { AdminService, adminError } from '../../core/admin.service';
import { Confirm } from '../../core/confirm';
import { Processing } from '../../core/processing';
import { ENGLISH_SECTIONS, SECTIONS, SectionName } from '../../core/math-import';
import { TimerKind, TimeUp } from '../../core/models';
import { MONTH_CHOICES, ROUND_MONTHS, ROUND_NAMES, TRACKER_TYPES } from '../../core/tracker-types';
import { FormDialog } from '../../shared/form-dialog';

/**
 * Programs and school years (Plan 02, AHA's answers to Q19 and Q22). The administrator keeps the program list (each
 * class belongs to one) and AHA's school year: enrollment from June, re-enrollment in January, to March, with a
 * shorter summer in April and May. New classes and trackers take the current year; earlier years stay readable.
 * Each year keeps the months of its programs' rounds (Plan 13, step 16; AHA's answer to Q13), which the trackers show
 * under their Baseline, Midline and Endline headings. Below them, AHA's suggested times for the parts of the AHA Lesson
 * Routine (Plan 07, step 3; AHA's answer to Q34), which teachers apply to a part's timer with one click.
 */
@Component({
  selector: 'pl-admin-programs',
  imports: [FormsModule, RouterLink, FormDialog],
  template: `
    <div class="page-head">
      <div>
        <h1>Programs and school years</h1>
        <p>The programs a class can belong to, and AHA's school year. A child can be in classes of several programs.</p>
      </div>
      <a class="btn btn-ghost" routerLink="/admin/classes">Classes</a>
    </div>

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    @if (renaming(); as p) {
      <pl-form-dialog #rd [title]="'Rename ' + p.name" [lead]="'Its ' + (p.classes ?? 0) + ' classes and their trackers take the new name.'" (closed)="renaming.set(null)">
        <form (ngSubmit)="saveRename(p, $event)" novalidate>
          <label class="field"><span>Program name</span><input class="input" name="rn" [(ngModel)]="renameTo" maxlength="80" autocomplete="off" /></label>
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="rd.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save name</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    @if (yearForm(); as y) {
      <pl-form-dialog #yd [title]="y.id ? 'Change ' + y.label : 'New school year'" lead="AHA's year: enrollment in June, re-enrollment in January, ends by March; summer in April and May." (closed)="yearForm.set(null)">
        <form (ngSubmit)="saveYear($event)" novalidate>
          <div class="dlg-grid">
            <label class="field span"><span>Name</span><input class="input" name="yl" [(ngModel)]="y.label" maxlength="40" placeholder="A.Y. 2027–2028" /></label>
            <label class="field"><span>Starts (enrollment)</span><input class="input" type="date" name="ys" [(ngModel)]="y.startsOn" /></label>
            <label class="field"><span>Ends</span><input class="input" type="date" name="ye" [(ngModel)]="y.endsOn" /></label>
            <label class="field"><span>Re-enrollment</span><input class="input" type="date" name="yr" [(ngModel)]="y.reenrollOn" /></label>
            <span></span>
            <label class="field"><span>Summer from</span><input class="input" type="date" name="yf" [(ngModel)]="y.summerFrom" /></label>
            <label class="field"><span>Summer to</span><input class="input" type="date" name="yt" [(ngModel)]="y.summerTo" /></label>
          </div>
          @if (!y.id) {
            <label class="check"><input type="checkbox" name="yc" [(ngModel)]="y.current" /><span>Make it the current year (new classes and trackers take it)</span></label>
          }
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="yd.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ y.id ? 'Save changes' : 'Add school year' }}</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    @if (roundsFor(); as r) {
      <pl-form-dialog #md [wide]="true" [title]="'Round months · ' + r.label" lead="AHA's usual months: Baseline in June, Midline in September or October, Endline in November or December. They depend on each program's cycle, so they can change here. Trackers show them under the round headings; AHA's files keep their own headings." (closed)="roundsFor.set(null)">
        <form (ngSubmit)="saveRounds($event)" novalidate>
          <div class="table-box">
            <table class="table stack-xs rounds">
              <thead><tr><th>Program</th>@for (f of allRounds; track f) { <th>{{ roundNames[f] }}</th> }</tr></thead>
              <tbody>
                @for (p of roundPrograms; track p.key) {
                  <tr>
                    <td><strong>{{ p.program }}</strong></td>
                    @for (f of allRounds; track f) {
                      <td [attr.data-label]="roundNames[f]">
                        @if (p.rounds?.includes(f)) {
                          <select class="select" [name]="'rm-' + p.key + '-' + f" [(ngModel)]="r.months[p.key][f]" [attr.aria-label]="p.program + ', ' + roundNames[f]">
                            @for (m of monthChoices; track m) { <option [value]="m">{{ m }}</option> }
                          </select>
                        } @else {
                          <span class="muted small" [title]="'AHA’s ' + p.program + ' file has no ' + roundNames[f]">—</span>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <button type="button" class="btn btn-ghost btn-sm usual" (click)="usualMonths()">Use AHA's usual months</button>
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="md.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save round months</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    <section class="card adm-table">
      <div class="sec-head">
        <h2>School years</h2>
        <button type="button" class="btn btn-ghost btn-sm" (click)="newYear()">+ New school year</button>
      </div>
      @if (years().length) {
        <table class="table stack-md">
          <thead><tr><th>Year</th><th>Enrollment</th><th class="hide-xs">Re-enrollment</th><th class="hide-xs">Summer</th><th></th></tr></thead>
          <tbody>
            @for (y of years(); track y.id) {
              <tr>
                <td><strong>{{ y.label }}</strong>@if (y.current) { <span class="pill pill-teal cur">Current</span> }</td>
                <td data-label="Enrollment">{{ fmt(y.startsOn) }} to {{ fmt(y.endsOn) }}</td>
                <td class="hide-xs" data-label="Re-enrollment">{{ y.reenrollOn ? fmt(y.reenrollOn) : '—' }}</td>
                <td class="hide-xs" data-label="Summer">{{ y.summerFrom ? fmt(y.summerFrom) + ' to ' + fmt(y.summerTo) : '—' }}</td>
                <td>
                  <div class="adm-actions">
                    <button type="button" class="btn btn-ghost btn-sm" (click)="editYear(y)" [disabled]="busy()">Change</button>
                    <button type="button" class="btn btn-ghost btn-sm" (click)="editRounds(y)" [disabled]="busy()" title="The months under the Baseline, Midline and Endline headings in each program's tracker">Round months</button>
                    @if (!y.current) { <button type="button" class="btn btn-ghost btn-sm" (click)="makeCurrent(y, $event)" [disabled]="busy()">Make current</button> }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <div class="empty">{{ loaded() ? 'No school year yet.' : 'Loading…' }}</div>
      }
    </section>

    <section class="card adm-table">
      <div class="sec-head">
        <h2>Programs</h2>
        <form class="add" (ngSubmit)="addProgram($event)" novalidate>
          <input class="input" name="np" [(ngModel)]="newName" maxlength="80" placeholder="New program name" aria-label="New program name" />
          <button class="btn btn-primary btn-sm" type="submit" [disabled]="busy() || newName.trim().length < 2">+ Add</button>
        </form>
      </div>
      @if (programs().length) {
        <table class="table stack-md">
          <thead><tr><th>Program</th><th>Classes</th><th>Shown in the class form</th><th></th></tr></thead>
          <tbody>
            @for (p of programs(); track p.id) {
              <tr [class.dim]="!p.active">
                <td><strong>{{ p.name }}</strong></td>
                <td data-label="Classes"><a class="count-link" routerLink="/admin/classes">{{ p.classes ?? 0 }}</a></td>
                <td data-label="Shown">{{ p.active ? 'Yes' : 'No (hidden)' }}</td>
                <td>
                  <div class="adm-actions">
                    <button type="button" class="btn btn-ghost btn-sm" (click)="startRename(p)" [disabled]="busy()">Rename</button>
                    <button type="button" class="btn btn-ghost btn-sm" (click)="toggle(p, $event)" [disabled]="busy()">{{ p.active ? 'Hide' : 'Show again' }}</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <p class="small muted foot">A hidden program stays on its classes; it is not offered for new ones.</p>
      } @else {
        <div class="empty">{{ loaded() ? 'No programs yet.' : 'Loading…' }}</div>
      }
    </section>

    <section class="card adm-table">
      <div class="sec-head">
        <div>
          <h2>Suggested part times · AHA Lesson Routine</h2>
          <p class="small muted lead">AHA's answer to Q34. In the lesson editor a teacher sets a part's timer to this time with one click, then can change it. Leave the minutes empty for no suggestion.</p>
        </div>
      </div>
      <form (ngSubmit)="saveTimes($event)" novalidate>
        <table class="table stack-md times">
          <thead><tr><th>Part (English name)</th><th>Minutes</th><th>Kind</th><th>When the time is up</th></tr></thead>
          <tbody>
            @for (t of times(); track t.part) {
              <tr>
                <td><strong>{{ t.part }}</strong>@if (t.en !== t.part) { <span class="muted"> ({{ t.en }})</span> }</td>
                <td data-label="Minutes"><input class="input min" type="number" min="1" max="60" step="1" [name]="'tm-' + $index" [(ngModel)]="t.minutes" [attr.aria-label]="t.part + ', minutes'" placeholder="—" /></td>
                <td data-label="Kind">
                  <select class="select" [name]="'tk-' + $index" [(ngModel)]="t.kind" [disabled]="!t.minutes" [attr.aria-label]="t.part + ', kind'">
                    <option value="answer">Time to answer</option>
                    <option value="break">Break</option>
                  </select>
                </td>
                <td data-label="When the time is up">
                  @if (t.kind === 'answer') {
                    <select class="select" [name]="'tu-' + $index" [(ngModel)]="t.timeUp" [disabled]="!t.minutes" [attr.aria-label]="t.part + ', when the time is up'">
                      <option value="finish">Let the child finish</option>
                      <option value="move-on">Move on to the next part</option>
                    </select>
                  } @else {
                    <span class="muted small">The child waits until it ends</span>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
        @if (timesError()) { <p class="dlg-error times-msg" role="alert">{{ timesError() }}</p> }
        <div class="times-foot">
          <button class="btn btn-primary btn-sm" type="submit" [disabled]="busy()">Save suggested times</button>
        </div>
      </form>
    </section>
  `,
  styles: `
    section + section { margin-top: 18px; }
    .sec-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 14px 8px; }
    .sec-head h2 { margin: 0; font-size: 18px; }
    .add { display: flex; gap: 8px; align-items: center; }
    .add .input { min-width: 220px; }
    .cur { margin-left: 8px; }
    .foot { padding: 8px 14px 12px; margin: 0; }
    tr.dim td { opacity: .6; }
    .check { display: inline-flex; gap: 8px; align-items: center; min-height: 40px; font-weight: 600; margin-top: 8px; }
    .check input { width: 18px; height: 18px; accent-color: var(--accent); }
    .rounds td { padding: 8px 10px; }
    .rounds select { min-width: 176px; min-height: 40px; padding: 8px 10px; }
    .usual { margin-top: 10px; }
    .lead { margin: 4px 0 0; max-width: 70ch; }
    .times td { padding: 8px 10px; vertical-align: middle; }
    .times .min { width: 90px; min-height: 40px; }
    .times select { min-width: 190px; min-height: 40px; }
    .times-msg { margin: 8px 14px 0; }
    .times-foot { display: flex; justify-content: flex-end; padding: 10px 14px 14px; }
    @media (max-width: 560px) { .add { width: 100%; } .add .input { min-width: 0; flex: 1; } }
  `,
})
export class AdminProgramsPage {
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  readonly programs = signal<Program[]>([]);
  readonly years = signal<SchoolYear[]>([]);
  readonly loaded = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly formError = signal('');
  readonly renaming = signal<Program | null>(null);
  readonly yearForm = signal<(SchoolYearInput & { id?: string }) | null>(null);
  /** The round months being changed (Plan 13, step 16): each program's months in one school year. */
  readonly roundsFor = signal<{ id: string; label: string; months: Record<string, Partial<Record<Round, string>>> } | null>(null);
  readonly roundPrograms = TRACKER_TYPES.filter((t) => t.rounds);
  readonly allRounds: Round[] = ['bl', 'ml', 'el'];
  readonly roundNames = ROUND_NAMES;
  readonly monthChoices = MONTH_CHOICES;
  readonly fmt = fmtDate;
  newName = '';
  renameTo = '';
  /** AHA's suggested part times (Plan 07, step 3), one row per part of the routine; no minutes means no suggestion. */
  readonly times = signal<{ part: SectionName; en: string; minutes: number | null; kind: TimerKind; timeUp: TimeUp }[]>(
    SECTIONS.map((s) => ({ part: s, en: ENGLISH_SECTIONS[s], minutes: null, kind: 'answer', timeUp: 'finish' })),
  );
  readonly timesError = signal('');

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    try {
      const [programs, years, times] = await Promise.all([this.admin.programs(true), this.admin.schoolYears(), this.admin.routineTimes()]);
      this.programs.set(programs);
      this.years.set(years);
      this.setTimes(times);
    } catch (e) {
      this.error.set(adminError(e));
    } finally {
      this.loaded.set(true);
    }
  }

  private async act(title: string, detail: string, run: () => Promise<void>, done: string, event?: Event, onError = (m: string) => this.error.set(m)): Promise<boolean> {
    this.busy.set(true);
    this.error.set('');
    const r = await this.processing.run({ title, detail, from: event, quick: true, errorText: adminError, run, done: { title: done, detail } });
    this.busy.set(false);
    if (!r.ok) onError(r.error);
    return r.ok;
  }

  async addProgram(event?: Event): Promise<void> {
    const name = this.newName.trim();
    if (name.length < 2) return;
    const ok = await this.act('Adding the program', name, async () => {
      const p = await this.admin.addProgram(name);
      this.programs.update((list) => [...list, p]);
    }, 'Program added', event);
    if (ok) this.newName = '';
  }

  startRename(p: Program): void {
    this.renameTo = p.name;
    this.formError.set('');
    this.renaming.set(p);
  }

  async saveRename(p: Program, event?: Event): Promise<void> {
    const name = this.renameTo.trim();
    if (name.length < 2) return this.formError.set('Enter the program name.');
    if (name === p.name) return this.renaming.set(null);
    await this.act('Renaming the program', `${p.name} → ${name}`, async () => {
      const u = await this.admin.updateProgram(p.id, { name });
      this.programs.update((list) => list.map((x) => (x.id === p.id ? u : x)));
      this.renaming.set(null);
    }, 'Program renamed', event, (m) => this.formError.set(m));
  }

  async toggle(p: Program, event?: Event): Promise<void> {
    if (
      p.active &&
      (p.classes ?? 0) > 0 &&
      !(await this.confirm.ask({ title: `Hide ${p.name}?`, detail: `Its ${p.classes} classes keep it. It is not offered for new classes.`, action: 'Hide program' }))
    )
      return;
    await this.act(p.active ? 'Hiding the program' : 'Showing the program', p.name, async () => {
      const u = await this.admin.updateProgram(p.id, { active: !p.active });
      this.programs.update((list) => list.map((x) => (x.id === p.id ? u : x)));
    }, p.active ? 'Program hidden' : 'Program shown again', event);
  }

  newYear(): void {
    // The next AHA year after the latest one: June to March, re-enrollment in January, summer in April and May.
    const last = this.years()[0];
    const y = last ? Number(last.endsOn.slice(0, 4)) : new Date().getFullYear();
    this.formError.set('');
    this.yearForm.set({
      label: `A.Y. ${y}–${y + 1}`,
      startsOn: `${y}-06-01`,
      endsOn: `${y + 1}-03-31`,
      reenrollOn: `${y + 1}-01-04`,
      summerFrom: `${y + 1}-04-01`,
      summerTo: `${y + 1}-05-31`,
      current: false,
    });
  }

  editYear(y: SchoolYear): void {
    this.formError.set('');
    this.yearForm.set({ ...y });
  }

  async saveYear(event?: Event): Promise<void> {
    const y = this.yearForm();
    if (!y) return;
    this.formError.set('');
    if (!y.label.trim() || !y.startsOn || !y.endsOn) return this.formError.set('Fill in the name and the dates.');
    if (y.startsOn >= y.endsOn) return this.formError.set('The school year ends after it starts.');
    const body = {
      label: y.label.trim(),
      startsOn: y.startsOn,
      endsOn: y.endsOn,
      reenrollOn: y.reenrollOn || null,
      summerFrom: y.summerFrom || null,
      summerTo: y.summerTo || null,
    };
    await this.act(y.id ? 'Saving the school year' : 'Adding the school year', body.label, async () => {
      if (y.id) await this.admin.updateSchoolYear(y.id, body);
      else await this.admin.addSchoolYear({ ...body, current: y.current });
      this.years.set(await this.admin.schoolYears());
      this.yearForm.set(null);
    }, y.id ? 'School year saved' : 'School year added', event, (m) => this.formError.set(m));
  }

  editRounds(y: SchoolYear): void {
    this.formError.set('');
    const months: Record<string, Partial<Record<Round, string>>> = {};
    for (const p of this.roundPrograms) months[p.key] = Object.fromEntries((p.rounds ?? []).map((f) => [f, y.rounds?.[p.key]?.[f] ?? ROUND_MONTHS[f]]));
    this.roundsFor.set({ id: y.id, label: y.label, months });
  }

  usualMonths(): void {
    const r = this.roundsFor();
    if (!r) return;
    for (const p of this.roundPrograms) for (const f of p.rounds ?? []) r.months[p.key][f] = ROUND_MONTHS[f];
  }

  async saveRounds(event?: Event): Promise<void> {
    const r = this.roundsFor();
    if (!r) return;
    this.formError.set('');
    await this.act('Saving the round months', r.label, async () => {
      await this.admin.updateSchoolYear(r.id, { rounds: r.months });
      this.years.set(await this.admin.schoolYears());
      this.roundsFor.set(null);
    }, 'Round months saved', event, (m) => this.formError.set(m));
  }

  private setTimes(saved: { part: SectionName; seconds: number; kind: TimerKind; timeUp: TimeUp }[]): void {
    this.times.set(
      SECTIONS.map((s) => {
        const t = saved.find((x) => x.part === s);
        return { part: s, en: ENGLISH_SECTIONS[s], minutes: t ? Math.round(t.seconds / 60) : null, kind: t?.kind ?? 'answer', timeUp: t?.timeUp ?? 'finish' };
      }),
    );
  }

  async saveTimes(event?: Event): Promise<void> {
    this.timesError.set('');
    const rows = this.times().filter((t) => t.minutes !== null && `${t.minutes}` !== '');
    const bad = rows.find((t) => !Number.isInteger(Number(t.minutes)) || Number(t.minutes) < 1 || Number(t.minutes) > 60);
    if (bad) return this.timesError.set(`${bad.part}: a whole number of minutes, 1 to 60.`);
    const body = rows.map((t) => ({ part: t.part, seconds: Number(t.minutes) * 60, kind: t.kind, timeUp: t.timeUp }));
    await this.act('Saving the suggested part times', `${body.length} of ${SECTIONS.length} parts`, async () => {
      this.setTimes(await this.admin.saveRoutineTimes(body));
    }, 'Suggested part times saved', event, (m) => this.timesError.set(m));
  }

  async makeCurrent(y: SchoolYear, event?: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Make ${y.label} the current year?`,
      detail: 'New classes and new trackers take this year. Classes and trackers of earlier years stay as they are and can still be opened.',
      action: 'Make current',
    });
    if (!ok) return;
    await this.act('Changing the current year', y.label, async () => {
      await this.admin.updateSchoolYear(y.id, { current: true });
      this.years.set(await this.admin.schoolYears());
    }, 'Current year changed', event);
  }
}

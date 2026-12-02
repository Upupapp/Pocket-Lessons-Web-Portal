import { Component, computed, HostListener, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api, ApiError, OFFLINE_MESSAGE } from '../../core/api';
import { AuthService } from '../../core/auth.service';

export interface Achiever {
  sur: string;
  first: string;
  mi: string;
}

const PROGRAMS = [
  { name: 'TaRL Pagbasa', note: 'Filipino reading · Beginner to Short Story w/ Comprehension' },
  { name: 'TaRL Reading', note: 'English reading · the same six levels' },
  { name: 'TaRL Numeracy', note: 'Numeracy · Beginner to Word Problem' },
];
const DAYS = [
  { n: 1, s: 'Mon' }, { n: 2, s: 'Tue' }, { n: 3, s: 'Wed' }, { n: 4, s: 'Thu' }, { n: 5, s: 'Fri' }, { n: 6, s: 'Sat' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nice = (s: string) => { const [y, m, d] = s.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

/** One achiever per line: "Surname, First Name, M.I.", "Surname, First Name M.I." or three columns pasted from Excel. */
export function parseAchievers(text: string): Achiever[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      let parts = (line.includes('\t') ? line.split('\t') : line.split(',')).map((p) => p.trim()).filter(Boolean);
      if (parts.length === 1) {
        // "Maria Santos": the last word is the surname.
        const w = parts[0].split(/\s+/);
        if (w.length > 1) parts = [w[w.length - 1], w.slice(0, -1).join(' ')];
      }
      let [sur = '', first = '', mi = ''] = parts;
      if (!mi) {
        const m = first.match(/^(.*\S)\s+([A-Za-zÑñ])\.?$/);
        if (m) [first, mi] = [m[1], m[2]];
      }
      if (/^[A-Za-zÑñ]\.?$/.test(mi)) mi = `${mi.replace('.', '').toUpperCase()}.`;
      return { sur, first, mi };
    })
    .slice(0, 50); // AHA's sheet has 50 achiever rows
}

/** Every class day from the first to the last class on the chosen weekdays (AHA's sheet numbers them 1, 2, 3…). */
export function classDays(first: string, last: string, days: ReadonlySet<number>): string[] {
  if (!first || !last || !days.size) return [];
  const out: string[] = [];
  const d = new Date(`${first}T00:00`), end = new Date(`${last}T00:00`);
  while (d <= end && out.length < 200) {
    if (days.has(d.getDay())) out.push(iso(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/**
 * Starting a tracker: the program, then the class and its schedule, then the achievers. It is created on the server in
 * AHA's layout (one class sheet, every class day as a column, every achiever as a row) and opens right away.
 */
@Component({
  selector: 'pl-new-tracker',
  imports: [FormsModule],
  template: `
    <div class="scrim" (click)="close()"></div>
    <section class="dlg" role="dialog" aria-modal="true" aria-labelledby="nt-h">
      <header class="hd">
        <div class="kick">New attendance &amp; assessment tracker</div>
        <h2 id="nt-h">{{ headings[step() - 1] }}</h2>
        <ol class="steps">
          @for (s of stepNames; track $index) {
            <li [class.on]="step() === $index + 1" [class.done]="step() > $index + 1"><span>{{ step() > $index + 1 ? '✓' : $index + 1 }}</span>{{ s }}</li>
          }
        </ol>
      </header>

      <div class="bd">
        @switch (step()) {
          @case (1) {
            <div class="f">
              <span class="lab">Program</span>
              <div class="progs" role="radiogroup" aria-label="Program">
                @for (p of programs; track p.name) {
                  <button type="button" class="prog" role="radio" [attr.aria-checked]="program() === p.name" [class.on]="program() === p.name" (click)="program.set(p.name)">
                    <b>{{ p.name }}</b><small>{{ p.note }}</small>
                  </button>
                }
              </div>
            </div>
            <div class="row2">
              <label class="f"><span class="lab">Center</span><input [value]="center()" disabled /></label>
              <label class="f">
                <span class="lab">School year</span>
                <select [ngModel]="year()" (ngModelChange)="year.set($event)">
                  @for (y of years; track y) {
                    <option [value]="y">A.Y. {{ y }}</option>
                  }
                </select>
              </label>
            </div>
            <div class="pv">
              <span>The tracker will be called</span>
              <b>{{ title() }}</b>
              <small>It keeps AHA's own layout for {{ program() }}: the same columns, levels and colours as the Excel tracker.</small>
            </div>
          }
          @case (2) {
            <div class="row2">
              <label class="f"><span class="lab">Class name</span><input id="nt-class" [ngModel]="className()" (ngModelChange)="className.set($event)" placeholder="e.g. Sampaguita" maxlength="60" /></label>
              <label class="f"><span class="lab">Teacher</span><input id="nt-teacher" [ngModel]="teacher()" (ngModelChange)="teacher.set($event)" maxlength="80" /></label>
            </div>
            <div class="f">
              <span class="lab">Class days</span>
              <div class="days">
                @for (d of dayList; track d.n) {
                  <button type="button" [class.on]="days().has(d.n)" [attr.aria-pressed]="days().has(d.n)" (click)="toggleDay(d.n)">{{ d.s }}</button>
                }
              </div>
            </div>
            <div class="row2">
              <label class="f"><span class="lab">First class</span><input id="nt-first" type="date" [ngModel]="first()" (ngModelChange)="first.set($event)" /></label>
              <label class="f"><span class="lab">Last class</span><input id="nt-last" type="date" [ngModel]="last()" (ngModelChange)="last.set($event)" /></label>
            </div>
            <div class="pv">
              <span>Session columns</span>
              <b>{{ sessions().length }} class days{{ sessions().length ? ' · ' + range() : '' }}</b>
              <small>Each class day becomes a numbered column (1, 2, 3…), as in AHA's sheet. A class that is cancelled later goes on the CDT list.</small>
            </div>
          }
          @case (3) {
            <label class="f">
              <span class="lab">Achievers · one per line: Surname, First Name, M.I.</span>
              <textarea id="nt-names" rows="6" [ngModel]="namesText()" (ngModelChange)="namesText.set($event)" placeholder="Dela Cruz, Juan, S.&#10;Santos, Maria, A."></textarea>
            </label>
            <p class="hint">Type the names, or paste three columns from Excel (Surname, First Name, M.I.). Baseline levels go in the sheet.</p>
            @if (achievers().length) {
              <div class="tbl">
                <table>
                  <thead><tr><th>No.</th><th>Surname</th><th>First Name</th><th>M.I.</th></tr></thead>
                  <tbody>
                    @for (a of achievers(); track $index) {
                      <tr><td class="no">{{ $index + 1 }}</td><td>{{ a.sur }}</td><td>{{ a.first }}</td><td>{{ a.mi }}</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          }
        }
        @if (error()) {
          <p class="err" role="alert">{{ error() }}</p>
        }
      </div>

      <footer class="ft">
        <span class="sum">{{ summary() }}</span>
        <button type="button" class="btn btn-ghost" (click)="step() === 1 ? close() : step.set(step() - 1)">{{ step() === 1 ? 'Cancel' : 'Back' }}</button>
        @if (step() < 3) {
          <button type="button" class="btn btn-primary" (click)="step.set(step() + 1)" [disabled]="!canNext()">Next</button>
        } @else {
          <button type="button" class="btn btn-primary" (click)="create()" [disabled]="!canNext() || busy()">{{ busy() ? 'Creating…' : 'Create tracker' }}</button>
        }
      </footer>
    </section>
  `,
  styles: `
    .scrim { position: fixed; inset: 0; background: rgba(16, 32, 28, .46); z-index: 60; }
    .dlg {
      position: fixed; z-index: 61; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(700px, calc(100vw - 24px));
      max-height: calc(var(--screen-h, 100vh) - 32px); display: flex; flex-direction: column; background: var(--surface, #fff);
      border-radius: 18px; box-shadow: 0 30px 80px -20px rgba(0, 0, 0, .45);
    }
    .hd { padding: 20px 24px 14px; border-bottom: 1px solid var(--line); }
    .kick { font-size: 11.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
    h2 { margin: 2px 0 12px; font: 700 24px/1.2 var(--serif); color: var(--title); }
    .steps { list-style: none; margin: 0; padding: 0; display: flex; gap: 18px; flex-wrap: wrap; font-size: 13.5px; font-weight: 700; color: var(--muted); }
    .steps li { display: flex; align-items: center; gap: 8px; }
    .steps span { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; border: 2px solid var(--line-strong); font-size: 12px; }
    .steps li.on { color: var(--title); }
    .steps li.on span { background: var(--accent); border-color: var(--accent); color: #fff; }
    .steps li.done span { background: var(--accent-tint); border-color: var(--accent); color: var(--accent); }
    .bd { padding: 18px 24px; overflow: auto; display: grid; gap: 16px; }
    .f { display: grid; gap: 6px; min-width: 0; }
    .lab { font-size: 13px; font-weight: 700; color: var(--ink-2, #34403b); }
    input, select, textarea { font: inherit; font-size: 15px; border: 1px solid var(--line-strong); border-radius: 10px; padding: 9px 12px; background: var(--surface, #fff); color: var(--ink); min-width: 0; }
    input:focus, select:focus, textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-tint); }
    input:disabled { background: var(--surface-2, #f3f5f3); color: var(--muted); }
    textarea { resize: vertical; font-family: "Nunito", var(--font, sans-serif); line-height: 1.5; }
    .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .progs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
    .prog { display: grid; gap: 3px; text-align: left; padding: 12px 14px; border-radius: 12px; border: 1.5px solid var(--line-strong); background: var(--surface, #fff); cursor: pointer; font: inherit; }
    .prog b { font-size: 15px; color: var(--title); }
    .prog small { font-size: 12px; color: var(--muted); line-height: 1.35; }
    .prog.on { border: 2px solid var(--accent); background: var(--accent-tint); }
    .days { display: flex; gap: 8px; flex-wrap: wrap; }
    .days button { min-width: 58px; padding: 8px 12px; border-radius: 99px; border: 1.5px solid var(--line-strong); background: var(--surface, #fff); font: inherit; font-weight: 700; cursor: pointer; color: var(--ink-2, #34403b); }
    .days button.on { background: var(--accent); border-color: var(--accent); color: #fff; }
    .pv { display: grid; gap: 3px; padding: 12px 14px; border-radius: 12px; background: var(--accent-tint); border: 1px solid #cfe3da; }
    .pv span { font-size: 12px; font-weight: 700; color: var(--muted); }
    .pv b { font: 700 17px/1.3 var(--serif); color: var(--title); }
    .pv small { font-size: 12.5px; color: var(--muted); line-height: 1.4; }
    .hint { margin: -6px 0 0; font-size: 12.5px; color: var(--muted); }
    .tbl { max-height: 200px; overflow: auto; border-radius: 10px; border: 1px solid var(--line); }
    table { border-collapse: separate; border-spacing: 0; width: 100%; font-family: "Nunito", var(--font, sans-serif); font-size: 13.5px; }
    th { position: sticky; top: 0; background: #232323; color: #fff; font-weight: 800; text-align: left; padding: 6px 10px; }
    td { padding: 5px 10px; border-bottom: 1px dotted #777; font-weight: 600; }
    td.no { background: #d9d9d9; text-align: center; width: 44px; }
    .err { margin: 0; color: var(--bad); font-weight: 700; }
    .ft { display: flex; align-items: center; gap: 10px; padding: 14px 24px; border-top: 1px solid var(--line); }
    .sum { margin-right: auto; font-size: 13px; color: var(--muted); }
    @media (max-width: 640px) {
      .row2, .progs { grid-template-columns: 1fr; }
      .hd, .bd, .ft { padding-left: 16px; padding-right: 16px; }
    }
  `,
})
export class NewTracker {
  private readonly auth = inject(AuthService);
  readonly cancelled = output<void>();
  readonly created = output<string>();

  readonly programs = PROGRAMS;
  readonly dayList = DAYS;
  readonly years = ['2026–2027', '2027–2028'];
  readonly stepNames = ['Program', 'Class & schedule', 'Achievers'];
  readonly headings = ['Which program is it for?', 'The class and its schedule', 'Who is in the class?'];

  readonly step = signal(1);
  readonly program = signal(PROGRAMS[0].name);
  readonly year = signal('2026–2027');
  readonly className = signal('');
  readonly teacher = signal(this.auth.user()?.name ?? '');
  readonly days = signal<ReadonlySet<number>>(new Set());
  readonly first = signal(iso(new Date()));
  readonly last = signal('2027-03-26');
  readonly namesText = signal('');
  readonly busy = signal(false);
  readonly error = signal('');

  readonly center = computed(() => this.auth.user()?.center ?? '');
  readonly title = computed(() => `${this.program()} · ${this.center()} · A.Y. ${this.year()}`);
  readonly sessions = computed(() => classDays(this.first(), this.last(), this.days()));
  readonly range = computed(() => {
    const s = this.sessions();
    return s.length ? `${nice(s[0])} to ${nice(s[s.length - 1])}` : '';
  });
  readonly achievers = computed(() => parseAchievers(this.namesText()));
  readonly canNext = computed(() => {
    if (this.step() === 1) return !!this.program();
    if (this.step() === 2) return !!this.className().trim() && this.sessions().length > 0;
    return this.achievers().length > 0;
  });
  readonly summary = computed(() => {
    if (this.step() === 1) return 'Step 1 of 3';
    if (this.step() === 2) return this.sessions().length ? `${this.sessions().length} class days` : 'Pick the class days';
    const n = this.achievers().length;
    return n ? `${n} achiever${n > 1 ? 's' : ''}` : 'Add at least one achiever';
  });

  toggleDay(n: number): void {
    const next = new Set(this.days());
    if (next.has(n)) next.delete(n);
    else next.add(n);
    this.days.set(next);
  }

  @HostListener('document:keydown.escape')
  close(): void {
    if (!this.busy()) this.cancelled.emit();
  }

  async create(): Promise<void> {
    if (!this.canNext() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const dates = this.sessions();
    const id = `trk_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const data = {
      center: this.center(),
      program: this.program(),
      source: 'Started in Pocket Lessons',
      asOf: iso(new Date()),
      unused: [],
      sections: {
        cls_1: {
          name: this.className().trim(),
          teacher: this.teacher().trim(),
          dates,
          days: [...this.days()].sort((a, b) => a - b),
          rows: this.achievers().map((a) => ({ ...a, marks: '.'.repeat(dates.length), notes: {}, bl: 'No Assessment', ml: 'No Assessment', el: 'No Assessment', anec: '' })),
        },
      },
      cdt: [],
    };
    try {
      await api.post('/trackers', { id, program: this.program(), title: this.title(), data });
      this.created.emit(id);
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : OFFLINE_MESSAGE);
      this.busy.set(false);
    }
  }
}

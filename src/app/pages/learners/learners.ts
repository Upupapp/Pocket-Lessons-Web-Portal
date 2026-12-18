import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formalName } from '../../core/admin-models';
import { api } from '../../core/api';
import { DataService } from '../../core/data.service';
import { Literacy, levelIn, levelWord, mainProgram } from '../../core/literacy';
import { LEVELS, LEVEL_HINT, Level, daysSince } from '../../core/models';
import { RosterPlace, TrackerRoster } from '../../core/tracker-types';
import { LevelChips } from '../../shared/level-chips';
import { ProgramSwitch } from '../../shared/program-switch';

/**
 * Learners and their groups by level, in Pagbasa or in Reading (WEB-02). The administrator adds children (AHA's Q20); each
 * row shows the tracker the child is on, and the names on the trackers not in Students yet wait for the administrator.
 */
@Component({
  selector: 'pl-learners',
  imports: [FormsModule, RouterLink, LevelChips, ProgramSwitch],
  template: `
    <div class="page-head">
      <div>
        <h1>Learners and reading groups</h1>
        <p>Children are grouped by their level in Pagbasa and in Reading, not by grade. Lessons go to the group.</p>
        <p class="ask">A child missing from the list? Ask your administrator to add them.</p>
      </div>
    </div>

    <div class="by">
      <pl-program-switch [value]="program()" (valueChange)="pickProgram($event)" label="Show the levels of" />
      @if (unplaced()) { <span class="small muted">{{ unplaced() }} not assessed in {{ program() }} yet</span> }
    </div>
    <div class="groups" role="tablist" [attr.aria-label]="program() + ' level groups'">
      <button type="button" role="tab" class="group" [class.on]="level() === ''" (click)="level.set('')">
        <strong>{{ data.learners().length }}</strong><span>All learners</span>
      </button>
      @for (g of groups(); track g.level) {
        <button type="button" role="tab" class="group" [class.on]="level() === g.level" (click)="level.set(g.level)" [title]="levelHint[g.level]">
          <strong>{{ g.count }}</strong><span>{{ word(program(), g.level) }}</span>
        </button>
      }
    </div>

    @if (waiting().length) {
      <section class="card waiting" aria-labelledby="waiting-h">
        <div class="w-head">
          <h2 id="waiting-h">On your trackers, not in Students yet</h2>
          <span class="pill pill-sun">{{ waiting().length }} waiting for the administrator</span>
        </div>
        <p class="small muted">These names are on your trackers but match no child of your center. Your administrator adds them from AHA’s Centralized Database; then they join the list below.</p>
        <ul class="w-list">
          @for (w of waiting(); track w.name) {
            <li>
              <strong>{{ w.name }}</strong>
              <span class="w-places">
                @for (p of w.places; track p.trackerId + p.sheet) {
                  <a [routerLink]="['/trackers', p.trackerId]" [queryParams]="{ section: p.sheet, who: w.name }" [title]="'Open ' + w.name + '’s row in ' + p.title">{{ p.title }} · {{ p.sheetName }}</a>
                }
              </span>
              <span class="pill pill-sun">Waiting for the administrator</span>
            </li>
          }
        </ul>
      </section>
    }

    <div class="card table-card">
      <div class="tools">
        <input class="input" type="search" placeholder="Search by name" [ngModel]="q()" (ngModelChange)="q.set($event)" aria-label="Search learners" />
      </div>
      @if (rows().length) {
        <table class="table">
          <thead><tr><th>Learner</th><th class="hide-xs">Grade</th><th>Level</th><th class="hide-sm">Tracker</th><th>Last check</th><th class="hide-sm">Caregiver</th><th class="hide-xs"></th></tr></thead>
          <tbody>
            @for (r of rows(); track r.l.id) {
              <tr>
                <td><a class="name tap-area" [routerLink]="['/app/learners', r.l.id]">{{ r.full }}</a></td>
                <td class="hide-xs">{{ r.l.grade || '—' }}</td>
                <td><pl-levels [of]="r.l" /></td>
                <td class="hide-sm trk">
                  @if (placesOf(r.l.id); as ps) {
                    @if (ps.length) {
                      <a [routerLink]="['/trackers', ps[0].trackerId]" [queryParams]="{ section: ps[0].sheet, learner: r.l.id }" [title]="'Open ' + r.full + '’s row in ' + ps[0].title">{{ ps[0].title }} · {{ ps[0].sheetName }}</a>
                      @if (ps.length > 1) { <span class="small muted" [title]="others(ps)">+{{ ps.length - 1 }} more</span> }
                    } @else {
                      <span class="small muted">Not on a tracker</span>
                    }
                  }
                </td>
                <td>
                  @if (r.days === null) { <span class="pill pill-red">Never checked</span> }
                  @else if (r.days > 30) { <span class="pill pill-red">{{ r.days }} days ago</span> }
                  @else { <span class="small">{{ r.days === 0 ? 'Today' : r.days + ' days ago' }}</span> }
                </td>
                <td class="hide-sm small muted">{{ r.l.caregiver || '—' }}</td>
                <td class="end hide-xs"><a class="btn btn-ghost btn-sm" routerLink="/assessment" [queryParams]="{ learner: r.l.id }">Assess</a></td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <div class="empty">{{ data.learners().length ? 'No learners match.' : 'No learners yet. Your administrator adds the children of your center.' }}</div>
      }
    </div>
  `,
  styles: `
    .page-head p.ask { margin-top: 4px; font-size: 14px; }
    .by { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-bottom: 12px; }
    /* All, then AHA's six levels. */
    .groups { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; }
    .group { border: 1px solid var(--line); background: var(--white); border-radius: var(--r-md); padding: 12px; text-align: left; cursor: pointer; display: grid; font: 400 13px var(--font); color: var(--muted); }
    .group strong { font: 600 24px var(--font); color: var(--ink); }
    .group.on { border-color: var(--accent); background: var(--accent-tint); color: var(--title); }
    .group.on strong { color: var(--title); }
    .table-card { padding: 8px 8px 4px; overflow-x: auto; }
    .tools { padding: 8px 8px 12px; }
    .tools .input { max-width: 280px; }
    .name { font-weight: 700; text-decoration: none; }
    .end { text-align: right; }
    .trk { font-size: 14px; }
    .trk a { font-weight: 700; text-decoration: none; }
    .trk a:hover { text-decoration: underline; }
    .trk .muted { display: block; }
    .waiting { padding: 16px 18px; margin-bottom: 18px; border-color: #f0d98d; }
    .w-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; }
    .w-head h2 { margin: 0; font-size: 17px; }
    .waiting > p { margin: 6px 0 10px; }
    .w-list { list-style: none; margin: 0; padding: 0; display: grid; }
    .w-list li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 9px 0; border-top: 1px solid var(--line); }
    .w-places { display: flex; flex-wrap: wrap; gap: 4px 10px; flex: 1 1 220px; font-size: 14px; }
    .w-places a { text-decoration: none; }
    .w-places a:hover { text-decoration: underline; }
    @media (max-width: 959px) { .groups { grid-template-columns: repeat(4, minmax(0, 1fr)); } .hide-sm { display: none; } }
  `,
})
export class Learners {
  readonly data = inject(DataService);
  readonly levelHint = LEVEL_HINT;
  readonly word = levelWord;
  /** The program whose levels make the groups: the one picked, else the one most learners have a level in. */
  readonly picked = signal<Literacy | null>(null);
  readonly program = computed(() => this.picked() ?? mainProgram(this.data.learners()));
  readonly groups = computed(() => LEVELS.map((level) => ({ level, count: this.data.learners().filter((l) => levelIn(l, this.program()) === level).length })));
  readonly unplaced = computed(() => this.data.learners().filter((l) => !levelIn(l, this.program())).length);
  readonly level = signal<Level | ''>('');
  readonly q = signal('');
  /** The trackers' side (18 Dec): the class sheets each child is on, and the names not in Students yet. Null until it comes. */
  readonly roster = signal<TrackerRoster | null>(null);
  readonly waiting = computed(() => this.roster()?.waiting ?? []);

  constructor() {
    // Online only; without it the page works as before, without the Tracker column's links.
    api.get<TrackerRoster>('/trackers/roster').then(
      (r) => this.roster.set(r),
      () => undefined,
    );
  }

  /** The class sheets the child is on; null while the trackers are not known. */
  placesOf(id: string): RosterPlace[] | null {
    const r = this.roster();
    return r ? (r.on[id] ?? []) : null;
  }

  others(ps: RosterPlace[]): string {
    return ps
      .slice(1)
      .map((p) => `${p.title} · ${p.sheetName}`)
      .join('\n');
  }

  readonly rows = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.data
      .learners()
      .filter((l) => !this.level() || levelIn(l, this.program()) === this.level())
      .map((l) => {
        const last = this.data.lastCheck().get(l.id);
        return { l, full: formalName(l), days: last ? daysSince(last.date) : null };
      })
      .filter((r) => !q || r.full.toLowerCase().includes(q) || `${r.l.name} ${r.l.surname ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => a.full.localeCompare(b.full));
  });

  pickProgram(p: Literacy): void {
    this.picked.set(p);
    this.level.set('');
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formalName } from '../../core/admin-models';
import { DataService } from '../../core/data.service';
import { Literacy, levelIn, levelWord, mainProgram } from '../../core/literacy';
import { LEVELS, LEVEL_HINT, Level, daysSince } from '../../core/models';
import { LevelChips } from '../../shared/level-chips';
import { ProgramSwitch } from '../../shared/program-switch';

/** Learners and their groups by level, in Pagbasa or in Reading (WEB-02). */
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

    <div class="card table-card">
      <div class="tools">
        <input class="input" type="search" placeholder="Search by name" [ngModel]="q()" (ngModelChange)="q.set($event)" aria-label="Search learners" />
      </div>
      @if (rows().length) {
        <table class="table">
          <thead><tr><th>Learner</th><th class="hide-xs">Grade</th><th>Level</th><th>Last check</th><th class="hide-sm">Caregiver</th><th class="hide-xs"></th></tr></thead>
          <tbody>
            @for (r of rows(); track r.l.id) {
              <tr>
                <td><a class="name tap-area" [routerLink]="['/app/learners', r.l.id]">{{ r.full }}</a></td>
                <td class="hide-xs">{{ r.l.grade || '—' }}</td>
                <td><pl-levels [of]="r.l" /></td>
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

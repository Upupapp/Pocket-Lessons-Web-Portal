import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formalName } from '../../core/admin-models';
import { DataService } from '../../core/data.service';
import { Literacy, levelIn, levelWord, levelsText, mainProgram } from '../../core/literacy';
import { GRADES, LEVELS, LEVEL_HINT, Learner, Level, daysSince, gradeText } from '../../core/models';
import { TypedName } from '../../core/name-check';
import { Processing } from '../../core/processing';
import { FormDialog } from '../../shared/form-dialog';
import { LevelChips } from '../../shared/level-chips';
import { NameCheckBox } from '../../shared/name-check';
import { ProgramSwitch } from '../../shared/program-switch';

type NewLearner = Required<Pick<Learner, 'surname' | 'name' | 'middleInitial' | 'grade' | 'caregiver' | 'pagbasaLevel' | 'readingLevel'>>;
const blank = (): NewLearner => ({ surname: '', name: '', middleInitial: '', grade: 0, caregiver: '', pagbasaLevel: null, readingLevel: null });

/** Learners and their groups by level, in Pagbasa or in Reading (WEB-02). */
@Component({
  selector: 'pl-learners',
  imports: [FormsModule, RouterLink, FormDialog, LevelChips, NameCheckBox, ProgramSwitch],
  template: `
    <div class="page-head">
      <div>
        <h1>Learners and reading groups</h1>
        <p>Children are grouped by their level in Pagbasa and in Reading, not by grade. Lessons go to the group.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="openAdd()">+ Add learner</button>
    </div>

    @if (adding()) {
      <pl-form-dialog #fd title="Add a learner" lead="Children are grouped by level. The TaRL Literacy Assessment sets it: Pagbasa with the Filipino or Cebuano card, Reading with the English one." (closed)="adding.set(false)">
      <form (ngSubmit)="add($event)" novalidate>
        <div class="dlg-grid">
          <div class="name3 span">
            <label class="field"><span>Surname</span><input class="input" name="sn" [(ngModel)]="form.surname" (ngModelChange)="retype()" maxlength="80" autocomplete="off" /></label>
            <label class="field"><span>First name</span><input class="input" name="n" [(ngModel)]="form.name" (ngModelChange)="retype()" required maxlength="60" autocomplete="off" /></label>
            <label class="field"><span>M.I.</span><input class="input" name="mi" [(ngModel)]="form.middleInitial" (ngModelChange)="retype()" maxlength="10" autocomplete="off" /></label>
          </div>
          <pl-name-check [name]="typed()" (matches)="same.set($event)" />
          <label class="field"><span>Grade</span>
            <select class="select" name="g" [(ngModel)]="form.grade">
              <option [ngValue]="0">Not set yet</option>
              @for (g of grades; track g) { <option [ngValue]="g">Grade {{ g }}</option> }
            </select>
          </label>
          <label class="field"><span>Caregiver who holds the phone</span><input class="input" name="c" [(ngModel)]="form.caregiver" placeholder="e.g. Lorna Santos (mother)" maxlength="80" /></label>
          <label class="field"><span>Pagbasa level</span>
            <select class="select" name="lp" [(ngModel)]="form.pagbasaLevel">
              <option [ngValue]="null">Not assessed yet</option>
              @for (lv of levels; track lv) { <option [ngValue]="lv">{{ word('Pagbasa', lv) }}</option> }
            </select>
          </label>
          <label class="field"><span>Reading level</span>
            <select class="select" name="lr" [(ngModel)]="form.readingLevel">
              <option [ngValue]="null">Not assessed yet</option>
              @for (lv of levels; track lv) { <option [ngValue]="lv">{{ word('Reading', lv) }}</option> }
            </select>
          </label>
        </div>
        @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
          <button class="btn btn-primary" type="submit">{{ same() ? 'Add as another child' : 'Add learner' }}</button>
        </div>
      </form>
      </pl-form-dialog>
    }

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
        <div class="empty">No learners match.</div>
      }
    </div>
  `,
  styles: `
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
    .name3 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 84px; gap: 14px; }
    @media (max-width: 599px) { .name3 { grid-template-columns: minmax(0, 1fr) 84px; } .name3 .field:first-child { grid-column: 1 / -1; } }
    .end { text-align: right; }
    @media (max-width: 959px) { .groups { grid-template-columns: repeat(4, minmax(0, 1fr)); } .hide-sm { display: none; } }
  `,
})
export class Learners {
  readonly data = inject(DataService);
  private readonly processing = inject(Processing);
  readonly levels = LEVELS;
  readonly grades = GRADES;
  readonly levelHint = LEVEL_HINT;
  readonly word = levelWord;
  /** The program whose levels make the groups: the one picked, else the one most learners have a level in. */
  readonly picked = signal<Literacy | null>(null);
  readonly program = computed(() => this.picked() ?? mainProgram(this.data.learners()));
  readonly groups = computed(() => LEVELS.map((level) => ({ level, count: this.data.learners().filter((l) => levelIn(l, this.program()) === level).length })));
  readonly unplaced = computed(() => this.data.learners().filter((l) => !levelIn(l, this.program())).length);
  readonly level = signal<Level | ''>('');
  readonly q = signal('');
  readonly adding = signal(false);
  readonly formError = signal('');
  form = blank();
  /** The name in the form, for the name check; and how many children have it, or a similar one. */
  readonly typed = signal<TypedName>({ sur: '', first: '', mi: '' });
  readonly same = signal(0);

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

  retype(): void {
    this.typed.set({ sur: this.form.surname, first: this.form.name, mi: this.form.middleInitial });
  }

  openAdd(): void {
    this.form = blank();
    this.retype();
    this.formError.set('');
    this.adding.set(true);
  }

  async add(event?: Event): Promise<void> {
    if (!this.form.name.trim()) {
      this.formError.set('Enter the child’s first name.');
      return;
    }
    const child = { ...this.form, surname: this.form.surname.trim(), name: this.form.name.trim(), middleInitial: this.form.middleInitial.trim().replace(/\.$/, ''), caregiver: this.form.caregiver.trim() };
    const full = formalName(child);
    this.formError.set('');
    let added = false;
    await this.processing.run({
      title: `Adding ${full}`,
      detail: `${gradeText(child.grade)} · ${levelsText(child)}`,
      from: event,
      run: async () => {
        // Saved in this browser first; the pop-up closes under the loader while it is sent on.
        if (!added) this.data.addLearner(child);
        added = true;
        this.adding.set(false);
        await this.data.flush();
      },
      done: { title: `${full} added`, detail: `${gradeText(child.grade)} · ${levelsText(child)}` },
    });
  }
}

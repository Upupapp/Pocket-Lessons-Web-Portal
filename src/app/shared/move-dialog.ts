import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataService } from '../core/data.service';
import { LADDER, MoveClass, MoveInput, MoveOptions, MoveSaved, Mover, levelText, stepOf } from '../core/literacy';
import { uid } from '../core/models';
import { describeError } from '../core/processing';
import { FormDialog } from './form-dialog';

/** Today in the Philippines, "2026-12-16". */
const today = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);

/**
 * "Record a move" (Plan 14, step 8; AHA's point 7): a child moves up a level, or to another program, with the date, from
 * and to, and a note. One form for a child's page and for a tracker row; the page asks for the options first
 * (DataService.moveOptions) and shows this with them.
 *  - Up a level: Pagbasa and Reading are one way up, so after the last Pagbasa level comes Reading. The next step is
 *    already chosen.
 *  - To another program: the class they leave and the class they join. A tracker row that is not a child in Students yet
 *    can only name the program.
 */
@Component({
  selector: 'pl-move-dialog',
  imports: [FormsModule, FormDialog],
  template: `
    <pl-form-dialog #fd title="Record a move" [lead]="lead()" (closed)="closed.emit()">
      <form (ngSubmit)="save(fd)" novalidate>
        @if (byLevel() && byProgram()) {
          <div class="seg" role="group" aria-label="What kind of move">
            <button type="button" [class.on]="kind() === 'level'" [attr.aria-pressed]="kind() === 'level'" (click)="pickKind('level')">Up a level</button>
            <button type="button" [class.on]="kind() === 'program'" [attr.aria-pressed]="kind() === 'program'" (click)="pickKind('program')">To another program</button>
          </div>
        }
        @if (!byLevel() && !byProgram()) {
          <p class="hint">{{ options().name }} is not in a class here now, so there is no move to record.</p>
        } @else {
          <div class="way" [class.one]="kind() === 'level'">
            @if (kind() === 'level') {
              <label class="field"><span>From</span>
                <select class="select" name="lf" [ngModel]="from()" (ngModelChange)="from.set($event)">
                  @if (from() < 0) { <option [ngValue]="-1" disabled>Choose the level…</option> }
                  @for (g of fromLevels(); track g.program) {
                    <optgroup [label]="g.program">
                      @for (s of g.steps; track s.i) { <option [ngValue]="s.i">{{ s.text }}</option> }
                    </optgroup>
                  }
                </select>
              </label>
              <label class="field"><span>To</span>
                <select class="select" name="lt" [ngModel]="to()" (ngModelChange)="to.set($event)" [disabled]="from() < 0 || !toLevels().length">
                  @if (to() < 0) { <option [ngValue]="-1" disabled>{{ from() < 0 || toLevels().length ? 'Choose the level…' : 'No level above it' }}</option> }
                  @for (g of toLevels(); track g.program) {
                    <optgroup [label]="g.program">
                      @for (s of g.steps; track s.i) { <option [ngValue]="s.i">{{ s.text }}</option> }
                    </optgroup>
                  }
                </select>
              </label>
            } @else {
              @if (options().places.length > 1) {
                <label class="field"><span>From</span>
                  <select class="select" name="cf" [ngModel]="leave()" (ngModelChange)="leave.set($event)">
                    @for (c of options().places; track c.id) { <option [value]="c.id">{{ c.name }} · {{ c.program }}</option> }
                  </select>
                </label>
              } @else {
                <div class="field"><span>From</span><p class="fixed">{{ leaving()?.name ?? place() }}<small>{{ leaving()?.program ?? options().program }}</small></p></div>
              }
              <svg class="to" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" /></svg>
              <label class="field"><span>To</span>
                @if (options().learnerId) {
                  <select class="select" name="ct" [ngModel]="join()" (ngModelChange)="join.set($event)" [disabled]="!joinable().length">
                    <option value="" disabled>{{ joinable().length ? 'Choose the class…' : 'No class of another program' }}</option>
                    @for (g of joinable(); track g.program) {
                      <optgroup [label]="g.program">
                        @for (c of g.classes; track c.id) { <option [value]="c.id">{{ c.name }}{{ c.schedule ? ' · ' + c.schedule : '' }}</option> }
                      </optgroup>
                    }
                  </select>
                } @else {
                  <select class="select" name="pt" [ngModel]="join()" (ngModelChange)="join.set($event)">
                    <option value="" disabled>Choose the program…</option>
                    @for (p of options().toPrograms; track p) { <option [value]="p">{{ p }}</option> }
                  </select>
                }
              </label>
            }
          </div>
          @if (kind() === 'program') {
            <p class="hint under">
              @if (!options().learnerId) {
                They are not in Students yet, so only the program is kept.
              } @else if (!joinable().length) {
                The administrator adds the classes of each program.
              } @else {
                Their row stays in {{ leaving()?.name }}, greyed from that day.
              }
            </p>
          }
          <div class="dlg-grid rest">
            <label class="field"><span>{{ kind() === 'level' ? 'Date' : options().learnerId ? 'First day in the new class' : 'First day in the new program' }}</span>
              <input class="input" type="date" name="d" [(ngModel)]="date" [max]="last" [min]="(kind() === 'program' && leaving()?.from) || null" />
            </label>
            <label class="field span"><span>Note (optional)</span>
              <textarea class="textarea" name="n" rows="2" [(ngModel)]="note" maxlength="300" placeholder="e.g. Reads short paragraphs without help"></textarea>
            </label>
          </div>
        }
        @if (error()) { <p class="dlg-error" role="alert">{{ error() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="fd.close()">{{ byLevel() || byProgram() ? 'Cancel' : 'Close' }}</button>
          @if (byLevel() || byProgram()) {
            <button type="submit" class="btn btn-primary" [disabled]="busy()">{{ busy() ? 'Saving…' : 'Record the move' }}</button>
          }
        </div>
      </form>
    </pl-form-dialog>
  `,
  styles: `
    .seg { display: inline-flex; max-width: 100%; border: 1px solid var(--line); border-radius: 999px; padding: 3px; background: var(--surface); gap: 2px; margin-bottom: 16px; }
    .seg button { border: 0; background: none; border-radius: 999px; padding: 7px 14px; font: 600 14px var(--font); color: var(--muted); cursor: pointer; transition: background .15s, color .15s; }
    .seg button:hover:not(.on) { color: var(--title); background: var(--accent-tint); }
    .seg button.on { background: var(--accent); color: #fff; }
    .seg button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    @media (pointer: coarse) { .seg button { min-height: 44px; } }
    .way { display: grid; grid-template-columns: minmax(0, 1fr) 22px minmax(0, 1fr); gap: 10px; align-items: end; }
    /* Levels have long names ("Pagbasa – Maikling Kwento na may Pang-unawa"): one under the other, so they are read whole. */
    .way.one { grid-template-columns: 1fr; gap: 14px; }
    .to { width: 22px; height: 22px; margin-bottom: 11px; fill: none; stroke: var(--accent); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .fixed { display: flex; flex-wrap: wrap; align-items: center; gap: 0 8px; min-height: 44px; padding: 8px 14px; border-radius: var(--r-md); background: var(--surface-2); font-size: 15px; }
    .fixed small { color: var(--muted); font-size: 13px; }
    .under { margin-top: 10px; }
    .rest { margin-top: 16px; }
    .textarea { min-height: 72px; resize: vertical; }
    @media (max-width: 599px) {
      .way { grid-template-columns: 1fr; gap: 8px; }
      .to { margin: 0 auto; transform: rotate(90deg); }
    }
  `,
})
export class MoveDialog {
  private readonly data = inject(DataService);
  readonly who = input.required<Mover>();
  readonly options = input.required<MoveOptions>();
  /** The class they were opened from (a tracker's class sheet), beside the name. */
  readonly place = input('');
  readonly saved = output<MoveSaved>();
  readonly closed = output<void>();

  readonly lead = computed(() => [this.options().name, this.place()].filter(Boolean).join(' · '));
  readonly byLevel = computed(() => this.options().programs.length > 0);
  readonly byProgram = computed(() => (this.options().learnerId ? this.options().places.length > 0 : this.options().toPrograms.length > 0));
  readonly kind = linkedSignal<'level' | 'program'>(() => (this.byLevel() ? 'level' : 'program'));

  // ---- Up a level: the steps of the programs recorded here, as places on the way up ----
  readonly from = linkedSignal(() => {
    const { levels, programs } = this.options();
    const at = (program: 'Pagbasa' | 'Reading') => (programs.includes(program) ? stepOf({ program, level: levels[program] }) : -1);
    const [pagbasa, reading] = [at('Pagbasa'), at('Reading')];
    // The program they are still in: Reading once Pagbasa is done (or never was), else Pagbasa.
    const done = pagbasa >= 0 && LADDER[pagbasa + 1]?.program === 'Reading';
    return reading >= 0 && (pagbasa < 0 || done) ? reading : pagbasa;
  });
  readonly to = linkedSignal(() => (this.from() < 0 ? -1 : LADDER[this.from() + 1] ? this.from() + 1 : -1));
  readonly fromLevels = computed(() => this.steps(0));
  readonly toLevels = computed(() => this.steps(this.from() + 1));
  private steps(after: number) {
    return this.options()
      .programs.map((program) => ({ program, steps: LADDER.map((s, i) => ({ i, program: s.program, text: levelText(s.program, s.level) })).filter((s) => s.program === program && s.i >= after) }))
      .filter((g) => g.steps.length);
  }

  // ---- To another program ----
  readonly leave = linkedSignal(() => this.options().places[0]?.id ?? '');
  readonly leaving = computed<MoveClass | undefined>(() => this.options().places.find((c) => c.id === this.leave()));
  /** The classes of every other program, by program. */
  readonly joinable = computed(() => {
    const by = new Map<string, MoveClass[]>();
    for (const c of this.options().classes) if (c.program !== this.leaving()?.program) by.set(c.program, [...(by.get(c.program) ?? []), c]);
    return [...by].map(([program, classes]) => ({ program, classes }));
  });
  /** The class they join, or the program for a row that is not a child in Students yet. */
  readonly join = linkedSignal<string, string>({ source: () => this.leave(), computation: () => '' });

  readonly last = today();
  date = today();
  note = '';
  readonly error = signal('');
  readonly busy = signal(false);
  /** One ID for this form: a save whose answer was lost is kept once. */
  private readonly id = uid('mov');

  pickKind(kind: 'level' | 'program'): void {
    this.kind.set(kind);
    this.error.set('');
  }

  private problem(): string {
    if (this.kind() === 'level') {
      if (this.from() < 0) return 'Choose the level they were at.';
      if (this.to() < 0) return this.toLevels().length ? 'Choose the level they moved to.' : 'That is the last level: there is none above it.';
    } else if (!this.join()) return this.options().learnerId ? 'Choose the class they move to.' : 'Choose the program they move to.';
    return this.date ? '' : 'Choose the date.';
  }

  async save(dialog: FormDialog): Promise<void> {
    if (this.busy()) return;
    this.error.set(this.problem());
    if (this.error()) return;
    const body: MoveInput = {
      ...this.who(),
      id: this.id,
      kind: this.kind(),
      date: this.date,
      note: this.note.trim(),
      ...(this.kind() === 'level'
        ? { from: LADDER[this.from()], to: LADDER[this.to()] }
        : this.options().learnerId
          ? { fromClassId: this.leave(), toClassId: this.join() }
          : { toProgram: this.join() }),
    };
    this.busy.set(true);
    try {
      this.saved.emit(await this.data.recordMove(body));
      dialog.close();
    } catch (err) {
      this.error.set(describeError(err));
    } finally {
      this.busy.set(false);
    }
  }
}

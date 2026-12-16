import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Processing, describeError } from '../../core/processing';
import { ProgramTarget, TargetYear, reportsApi } from '../../core/reports';

/**
 * The targets the reports count against (AHA's answer to Q24: active over target, implemented hours over target hours):
 * for each center and program of a school year, how many should be enrolled and the hours of each month.
 */
@Component({
  selector: 'pl-report-targets',
  imports: [FormsModule],
  template: `
    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }
    @if (data(); as d) {
      <div class="card tools"><div class="adm-tools">
        <label class="field"><span>School year</span>
          <select class="select" name="y" [ngModel]="d.schoolYear" (ngModelChange)="load($event)">@for (y of d.years; track y.id) { <option [value]="y.id">{{ y.label }}</option> }</select>
        </label>
        <p class="small muted">A box left empty has no target: the report then leaves that share out.</p>
      </div></div>
      @for (c of d.centers; track c.id) {
        <form class="card center" (ngSubmit)="save(c, $event)">
          <h2 class="adm-card-title">{{ c.name }}</h2>
          <div class="table-scroll">
            <table class="table stack-xs">
              <thead><tr><th>Program</th><th>Target enrollment</th><th>Target hours each month</th></tr></thead>
              <tbody>
                @for (t of c.targets; track t.program; let i = $index) {
                  <tr>
                    <td><strong>{{ t.program }}</strong></td>
                    <td data-label="Enrollment"><input class="input" type="number" min="0" step="1" inputmode="numeric" [name]="'e' + i" [(ngModel)]="t.enrolled" [attr.aria-label]="t.program + ': target enrollment'" (ngModelChange)="touch(c.id)" /></td>
                    <td data-label="Hours"><input class="input" type="number" min="0" step="0.5" inputmode="decimal" [name]="'h' + i" [(ngModel)]="t.hoursMonth" [attr.aria-label]="t.program + ': target hours each month'" (ngModelChange)="touch(c.id)" /></td>
                  </tr>
                } @empty { <tr><td colspan="3" class="muted">No classes or trackers at this center yet. Choose a program below to give it a target.</td></tr> }
              </tbody>
            </table>
          </div>
          <div class="foot">
            <label class="field"><span>Another program</span>
              <select class="select" [name]="'add' + c.id" [ngModel]="''" (ngModelChange)="add(c, $event)">
                <option value="">Choose a program</option>
                @for (p of others(c.targets); track p) { <option [value]="p">{{ p }}</option> }
              </select>
            </label>
            <button class="btn btn-primary" type="submit" [disabled]="!changed().has(c.id)">Save targets</button>
          </div>
        </form>
      }
    } @else if (!error()) { <div class="card"><div class="empty">Loading…</div></div> }
  `,
  styles: `
    .tools { margin-bottom: 18px; }
    .tools .field { flex: 0 1 240px; margin-bottom: 0; }
    .tools p { align-self: center; max-width: 48ch; }
    .center { margin-bottom: 18px; padding: 20px 22px; }
    .center .input { width: 150px; }
    .foot { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 12px; margin-top: 14px; }
    .foot .field { flex: 0 1 260px; }
    @media (max-width: 599px) { .center { padding: 16px 14px; } .center .input { width: 110px; } .foot .btn { flex: 1 1 100%; } }
  `,
})
export class ReportTargets {
  private readonly processing = inject(Processing);
  readonly data = signal<TargetYear | null>(null);
  readonly error = signal('');
  readonly changed = signal<ReadonlySet<string>>(new Set());

  constructor() {
    void this.load();
  }

  async load(year?: string): Promise<void> {
    try {
      this.error.set('');
      this.data.set(await reportsApi.targets(year));
      this.changed.set(new Set());
    } catch (e) {
      this.error.set(describeError(e));
    }
  }

  others(have: ProgramTarget[]): string[] {
    const names = new Set(have.map((t) => t.program.toLowerCase()));
    return (this.data()?.programs ?? []).filter((p) => !names.has(p.toLowerCase()));
  }

  add(c: TargetYear['centers'][number], program: string): void {
    if (!program) return;
    c.targets = [...c.targets, { program, enrolled: null, hoursMonth: null }];
    this.data.update((d) => (d ? { ...d } : d));
  }

  touch(id: string): void {
    this.changed.update((s) => new Set(s).add(id));
  }

  async save(c: TargetYear['centers'][number], event: Event): Promise<void> {
    const year = this.data()?.schoolYear;
    if (!year) return;
    await this.processing.run({
      title: `Saving the targets of ${c.name}`,
      detail: 'For the reports of this school year',
      from: event,
      errorText: describeError,
      run: () => reportsApi.saveTargets({ centerId: c.id, schoolYear: year, targets: c.targets }),
      done: { title: 'Targets saved', detail: c.name },
    });
    this.changed.update((s) => new Set([...s].filter((x) => x !== c.id)));
  }
}

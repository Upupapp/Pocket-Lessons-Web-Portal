import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, input, linkedSignal, output } from '@angular/core';
import type { AdminClass, AdminStaff } from '../../core/admin-models';
import { requestFit, requestSummary } from '../../core/class-request';
import { plural } from '../../core/models';
import { FormDialog } from '../form-dialog';

/** The classes of the teacher's center, the ones that fit what they asked for first. */
export const classesFor = (t: AdminStaff, classes: AdminClass[]): AdminClass[] =>
  classes
    .filter((c) => c.centerId === t.centerId)
    .map((c, i) => ({ c, i, fit: requestFit(c, t.request) }))
    .sort((a, b) => b.fit - a.fit || a.i - b.i)
    .map((x) => x.c);

/** Choose a teacher's classes at their center. Each class keeps its other teachers. */
@Component({
  selector: 'pl-choose-classes',
  imports: [FormDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: contents' },
  template: `
    @let t = teacher();
    <pl-form-dialog #gd [title]="'Choose classes for ' + t.name" [lead]="t.center + '. Each class keeps its other teachers.'" [width]="620" (closed)="closed.emit()">
      <form class="pw" (submit)="go($event)" novalidate>
        @if (wants(); as w) { <p class="asked"><span>{{ t.name }} asked for</span> <strong>{{ w }}</strong></p> }
        @if (list().length) {
          <div class="many tall" role="group" [attr.aria-label]="'Classes at ' + t.center">
            @for (c of list(); track c.id) {
              <label class="tick">
                <input type="checkbox" name="cls" [checked]="picked().has(c.id)" (change)="toggle(c.id)" />
                <span>
                  <b>{{ c.name }}</b> · {{ c.program }}@switch (fit(c)) { @case (2) { <span class="pill pill-teal fits">Fits the request</span> } @case (1) { <span class="pill pill-grey fits">Same program</span> } }
                  <small>{{ line(c) }}</small>
                </span>
              </label>
            }
          </div>
        } @else {
          <p class="note">No classes at {{ t.center }} yet. Make one with {{ t.name }} as its teacher.</p>
        }
        <button type="button" class="btn btn-ghost btn-sm new-with" (click)="make.emit()">+ New class {{ t.request?.name ? '“' + t.request?.name + '” ' : '' }}with {{ t.name }}</button>
        @if (error()) { <p class="dlg-error" role="alert">{{ error() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="gd.close()">Cancel</button>
          <button class="btn btn-primary" type="submit" [disabled]="busy() || !changed()">Save classes</button>
        </div>
      </form>
    </pl-form-dialog>
  `,
  styleUrl: './windows.scss',
  styles: `
    .pw .asked { display: grid; gap: 2px; margin-bottom: 14px; padding: 10px 14px; border-radius: 10px; background: var(--accent-tint); }
    .pw .asked span { font-size: 13px; color: var(--muted); }
    .pw .new-with { margin-top: 14px; }
  `,
})
export class ChooseClasses {
  readonly teacher = input.required<AdminStaff>();
  readonly classes = input.required<AdminClass[]>();
  readonly busy = input(false);
  readonly error = input('');
  readonly send = output<{ classIds: string[]; event: Event }>();
  /** "+ New class with …" */
  readonly make = output<void>();
  readonly closed = output<void>();

  readonly list = computed(() => classesFor(this.teacher(), this.classes()));
  readonly wants = computed(() => requestSummary(this.teacher().request));
  readonly picked = linkedSignal(() => new Set(this.teacher().classIds));
  readonly changed = computed(() => {
    const had = this.teacher().classIds;
    return had.length !== this.picked().size || had.some((id) => !this.picked().has(id));
  });

  fit(c: AdminClass): number {
    return requestFit(c, this.teacher().request);
  }

  line(c: AdminClass): string {
    const others = c.teachers.filter((_, i) => c.teacherIds[i] !== this.teacher().id);
    return [c.level, c.schedule, plural(c.children, 'child', 'children'), others.length ? `with ${others.join(', ')}` : c.teachers.length ? '' : 'no teacher now'].filter(Boolean).join(' · ');
  }

  toggle(id: string): void {
    this.picked.update((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  go(event: Event): void {
    event.preventDefault();
    this.send.emit({ classIds: [...this.picked()], event });
  }
}

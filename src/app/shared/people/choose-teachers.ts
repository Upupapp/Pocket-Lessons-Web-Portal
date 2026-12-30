import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, input, linkedSignal, output } from '@angular/core';
import type { AdminClass, AdminStaff } from '../../core/admin-models';
import { plural } from '../../core/models';
import { FormDialog } from '../form-dialog';

/** "2 classes now", "no class yet" */
export const classCount = (t: AdminStaff): string => (t.classIds.length ? `${plural(t.classIds.length, 'class', 'classes')} now` : 'no class yet');

/** Choose a class's teachers: people of its center, any number, all equal. */
@Component({
  selector: 'pl-choose-teachers',
  imports: [FormDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: contents' },
  template: `
    @let c = group();
    <pl-form-dialog #gd [title]="'Choose teachers for ' + c.name" [lead]="c.program + ' · ' + c.center + '. A class can have several teachers.'" [width]="560" (closed)="closed.emit()">
      <form class="pw" (submit)="go($event)" novalidate>
        @if (list().length) {
          <div class="many tall" role="group" [attr.aria-label]="'Teachers and staff at ' + c.center">
            @for (t of list(); track t.id) {
              <label class="tick">
                <input type="checkbox" name="teacher" [checked]="picked().has(t.id)" (change)="toggle(t.id)" />
                <span><b>{{ t.name }}</b>@if (t.request) { <span class="pill pill-sun fits">Asked for a class</span> }<small>{{ line(t) }}</small></span>
              </label>
            }
          </div>
        } @else {
          <p class="note">Nobody at {{ c.center }} yet. Add a teacher on the Teachers and staff page first.</p>
        }
        @if (error()) { <p class="dlg-error" role="alert">{{ error() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="gd.close()">Cancel</button>
          <button class="btn btn-primary" type="submit" [disabled]="busy() || !changed()">Save teachers</button>
        </div>
      </form>
    </pl-form-dialog>
  `,
  styleUrl: './windows.scss',
})
export class ChooseTeachers {
  readonly group = input.required<AdminClass>();
  /** The active people of its center. */
  readonly people = input.required<AdminStaff[]>();
  readonly busy = input(false);
  readonly error = input('');
  readonly send = output<{ teacherIds: string[]; event: Event }>();
  readonly closed = output<void>();

  /** Its teachers first, then the others by name. */
  readonly list = computed(() => {
    const now = new Set(this.group().teacherIds);
    return [...this.people()].sort((a, b) => +now.has(b.id) - +now.has(a.id) || a.name.localeCompare(b.name));
  });
  readonly picked = linkedSignal(() => new Set(this.group().teacherIds));
  readonly changed = computed(() => {
    const had = this.group().teacherIds;
    return had.length !== this.picked().size || had.some((id) => !this.picked().has(id));
  });

  line(t: AdminStaff): string {
    return `${t.role} · ${classCount(t)}${t.setupPending ? ' · waiting for setup' : ''}`;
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
    this.send.emit({ teacherIds: [...this.picked()], event });
  }
}

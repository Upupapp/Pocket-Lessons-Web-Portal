import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../core/admin.service';
import { requestSummary } from '../../core/class-request';
import { DataService } from '../../core/data.service';
import { LEVELS } from '../../core/models';
import { Processing } from '../../core/processing';
import { FormDialog } from '../../shared/form-dialog';

/**
 * "Ask your administrator" for a class: the teacher says the program (from the administrator's list), the reading level
 * (or "Not sure yet") and the schedule, so the administrator can give the class at once. Opening it again changes the
 * request. The same lists as the administrator's class form, so their New class form fills itself in.
 */
@Component({
  selector: 'pl-class-request',
  imports: [FormsModule, FormDialog],
  template: `
    <pl-form-dialog #fd [title]="asked ? 'Change your request' : 'Ask for a class'" lead="Say what you need. Your administrator sees it on their dashboard and gives you a class." (closed)="closed.emit()">
      <form (ngSubmit)="send(fd, $event)" novalidate>
        @let miss = tried() && !program;
        <div class="dlg-grid">
          <label class="field"><span>Program</span>
            <select #programBox class="select" name="p" [(ngModel)]="program" [class.miss]="miss" [attr.aria-invalid]="miss || null" [attr.aria-describedby]="miss ? 'req-missing' : null">
              <option value="" disabled>{{ programs().length ? 'Choose a program' : 'Loading programs…' }}</option>
              @for (p of programs(); track p) { <option [value]="p">{{ p }}</option> }
            </select>
          </label>
          <label class="field"><span>Reading level</span>
            <select class="select" name="l" [(ngModel)]="level">
              <option value="">Not sure yet</option>
              @for (lv of levels; track lv) { <option [value]="lv">{{ lv }}</option> }
            </select>
          </label>
          <label class="field span"><span>Schedule</span>
            <input class="input" name="s" [(ngModel)]="schedule" placeholder="e.g. Mon to Fri · 1:00 PM" maxlength="80" autocomplete="off" aria-describedby="req-when" />
            <span class="hint" id="req-when">The days and time you can teach. Leave it empty if you are not sure yet.</span>
          </label>
        </div>
        @if (miss) { <p class="dlg-error" role="alert" id="req-missing">Choose a program.</p> }
        @else if (error()) { <p class="dlg-error" role="alert">{{ error() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
          <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ asked ? 'Save request' : 'Send request' }}</button>
        </div>
      </form>
    </pl-form-dialog>
  `,
})
export class ClassRequestDialog {
  private readonly data = inject(DataService);
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  readonly closed = output<void>();
  readonly levels = LEVELS;
  readonly programs = signal<string[]>([]);
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  private readonly programBox = viewChild<ElementRef<HTMLSelectElement>>('programBox');

  /** Asked before: the pop-up opens with what they asked for. */
  readonly asked = !!this.data.settings().classRequestedAt;
  private readonly before = this.data.settings().classRequest;
  program = '';
  level = this.before?.level ?? '';
  schedule = this.before?.schedule ?? '';

  constructor() {
    void this.admin.programs().then(
      (list) => {
        const names = list.map((p) => p.name);
        this.programs.set(names);
        // Their earlier program, if it is still on the list.
        if (this.before?.program && names.includes(this.before.program)) this.program = this.before.program;
      },
      () => this.error.set('Could not load the programs. Check your connection and try again.'),
    );
  }

  async send(fd: FormDialog, event?: Event): Promise<void> {
    this.error.set('');
    if (!this.program) {
      this.tried.set(true);
      this.programBox()?.nativeElement.focus();
      return;
    }
    const request = { program: this.program, level: this.level || null, schedule: this.schedule.trim() || null };
    this.busy.set(true);
    const r = await this.processing.run({
      title: this.asked ? 'Changing your request' : 'Asking your administrator for a class',
      from: event,
      run: () => this.data.requestClass(request),
      done: { title: this.asked ? 'Your request is changed' : 'Your administrator has been asked', detail: requestSummary(request) },
    });
    this.busy.set(false);
    if (r.ok) fd.close();
    else this.error.set(r.error);
  }
}

import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../core/admin.service';
import { askFor, requestSummary } from '../core/class-request';
import { readSchedule, scheduleLine, timesProblem } from '../core/class-schedule';
import { DataService } from '../core/data.service';
import { LEVELS } from '../core/models';
import { Processing } from '../core/processing';
import { FormDialog } from './form-dialog';
import { ScheduleBox, ScheduleField } from './schedule-field';

/** What a request cannot be sent without (AHA, 17 December 2026), in the order of the form. */
type Need = 'name' | 'program' | ScheduleBox;

/**
 * "Ask your administrator" for a class, or for one more: the teacher says its name, the program (from the
 * administrator's list), the reading level (or "Not sure yet"), the days and the time, so the administrator can give
 * it at once. Opening it again changes the request. The same boxes as the administrator's class form, so their New
 * class form fills itself in.
 */
@Component({
  selector: 'pl-class-request',
  imports: [FormsModule, FormDialog, ScheduleField],
  template: `
    <pl-form-dialog #fd [title]="asked ? 'Change your request' : 'Ask for a class'" lead="Say what you need. Your administrator sees it on their dashboard and gives you the class." (closed)="closed.emit()">
      <form (ngSubmit)="send(fd, $event)" novalidate>
        @let miss = missing();
        <div class="dlg-grid">
          <label class="field span"><span>Class name</span>
            <input #nameBox class="input" name="n" [(ngModel)]="name" placeholder="e.g. Group D" maxlength="60" autocomplete="off"
              [class.miss]="miss.includes('name')" [attr.aria-invalid]="miss.includes('name') || null" [attr.aria-describedby]="miss.includes('name') ? 'req-missing' : null" />
          </label>
          <label class="field"><span>Program</span>
            <select #programBox class="select" name="p" [(ngModel)]="program"
              [class.miss]="miss.includes('program')" [attr.aria-invalid]="miss.includes('program') || null" [attr.aria-describedby]="miss.includes('program') ? 'req-missing' : null">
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
          <pl-schedule-field [(times)]="times" [miss]="boxes(miss)" missId="req-missing" />
        </div>
        @if (miss.length) { <p class="dlg-error" role="alert" id="req-missing">{{ missingText(miss) }}</p> }
        @else if (error()) { <p class="dlg-error" role="alert">{{ error() }}</p> }
        <div class="dlg-actions">
          @if (asked) { <button type="button" class="btn btn-danger start" [disabled]="busy()" (click)="takeBack(fd, $event)">Take back request</button> }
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
  /** Set when sending was tried with something missing: from then on the missing boxes show in red until filled. */
  readonly tried = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  private readonly nameBox = viewChild<ElementRef<HTMLInputElement>>('nameBox');
  private readonly programBox = viewChild<ElementRef<HTMLSelectElement>>('programBox');
  private readonly schedule = viewChild(ScheduleField);

  /** Asked before: the pop-up opens with what they asked for. */
  readonly asked = !!this.data.settings().classRequestedAt;
  private readonly before = this.data.settings().classRequest;
  name = this.before?.name ?? '';
  program = '';
  level = this.before?.level ?? '';
  times = readSchedule(this.before?.schedule);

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

  private needs(): Need[] {
    const { days, start, end } = this.times;
    const has: Record<Need, boolean> = { name: !!this.name.trim(), program: !!this.program, days: !!days.length, start: !!start, end: !!end };
    return (Object.keys(has) as Need[]).filter((k) => !has[k]);
  }

  missing(): Need[] {
    return this.tried() ? this.needs() : [];
  }

  boxes(miss: Need[]): ScheduleBox[] {
    return miss.filter((k): k is ScheduleBox => k !== 'name' && k !== 'program');
  }

  missingText(miss: Need[]): string {
    const both = miss.includes('start') && miss.includes('end');
    const asks: Record<Need, string> = {
      name: 'enter the class name',
      program: 'choose a program',
      days: 'choose the days',
      start: both ? 'enter the time it starts and ends' : 'enter the time it starts',
      end: both ? '' : 'enter the time it ends',
    };
    return askFor(miss.map((k) => asks[k]).filter(Boolean));
  }

  async send(fd: FormDialog, event?: Event): Promise<void> {
    this.error.set('');
    const [first] = this.needs();
    if (first) {
      this.tried.set(true);
      if (first === 'name' || first === 'program') (first === 'name' ? this.nameBox() : this.programBox())?.nativeElement.focus();
      else this.schedule()?.focus(first);
      return;
    }
    const problem = timesProblem(this.times);
    if (problem) {
      this.error.set(problem);
      this.schedule()?.focus('end');
      return;
    }
    const request = { name: this.name.trim(), program: this.program, level: this.level || null, schedule: scheduleLine(this.times) };
    await this.run(fd, {
      title: this.asked ? 'Changing your request' : 'Asking your administrator for a class',
      from: event,
      run: () => this.data.requestClass(request),
      done: { title: this.asked ? 'Your request is changed' : 'Your administrator has been asked', detail: requestSummary(request) },
    });
  }

  /** They no longer need it: it leaves the administrator's dashboard. */
  async takeBack(fd: FormDialog, event?: Event): Promise<void> {
    await this.run(fd, {
      title: 'Taking back your request',
      from: event,
      run: () => this.data.takeBackRequest(),
      done: { title: 'Your request is taken back', detail: requestSummary(this.before) },
    });
  }

  private async run(fd: FormDialog, work: Parameters<Processing['run']>[0]): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    const r = await this.processing.run(work);
    this.busy.set(false);
    if (r.ok) fd.close();
    else this.error.set(r.error);
  }
}

import { ChangeDetectionStrategy, Component, ElementRef, ViewEncapsulation, computed, inject, input, model, output, signal } from '@angular/core';
import type { OffInput } from '../../core/admin-models';
import { todayPh } from '../../core/time';
import { FormDialog } from '../form-dialog';
import { Ic, IconName } from './ic';
import { Words } from './words';

export interface Reason {
  key: string;
  title: string;
  text?: string;
  /** The box beside the date: a note that may stay empty, or the reason in a few words, with what is said without it. */
  ask?: string;
  needed?: string;
}
/** Reasons that belong together ("Counted in AHA's monthly report"). */
export interface ReasonGroup {
  label?: string;
  three?: boolean;
  list: Reason[];
}
/** One line of what will happen. "**words**" are bold; a warning is amber. */
export interface Effect {
  icon: IconName;
  text: string;
  sub?: string;
  warn?: boolean;
}

/** Make inactive: the reason, the day, a note, and what will happen. Used for staff, children, families and classes. */
@Component({
  selector: 'pl-off-window',
  imports: [FormDialog, Ic, Words],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { '[attr.title]': 'null', style: 'display: contents' },
  template: `
    <pl-form-dialog #fd [title]="title()" [lead]="lead()" [width]="700" (closed)="closed.emit()">
      <form class="pw" (submit)="go($event)" novalidate>
        <fieldset [class.needed]="tried() && !reason()">
          <legend class="legend">Reason</legend>
          @for (g of groups(); track $index) {
            @if (g.label) { <p class="group">{{ g.label }}</p> }
            <div class="choices" [class.three]="g.three">
              @for (r of g.list; track r.key) {
                <label class="choice"><input type="radio" name="reason" [value]="r.key" [checked]="reason() === r.key" (change)="reason.set(r.key)" /><span><b>{{ r.title }}</b>{{ r.text }}</span></label>
              }
            </div>
          }
        </fieldset>
        <ng-content />
        <div class="two-up">
          <label class="field"><span>Date</span><input class="input" type="date" name="day" [max]="today" [value]="day()" (input)="day.set($any($event.target).value)" /></label>
          <label class="field"><span>{{ chosen()?.ask ?? 'Note (optional)' }}</span><input class="input" name="note" maxlength="200" autocomplete="off" [class.miss]="tried() && noteMissing()" [value]="note()" (input)="note.set($any($event.target).value)" /></label>
        </div>
        @if (list().length) {
          <ul class="after" aria-label="What will happen">
            @for (e of list(); track $index) {
              <li [class.warn]="e.warn"><pl-ic [n]="e.icon" /><span><pl-words [t]="e.text" />@if (e.sub) { <small>{{ e.sub }}</small> }</span></li>
            }
          </ul>
        }
        @if (tried() && problem() || error(); as e) { <p class="dlg-error" role="alert">{{ e }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
          <button type="submit" class="btn btn-primary" [disabled]="busy()">Make inactive</button>
        </div>
      </form>
    </pl-form-dialog>
  `,
  styleUrl: './windows.scss',
})
export class OffWindow {
  readonly title = input.required<string>();
  readonly lead = input('');
  readonly groups = input.required<ReasonGroup[]>();
  /** What will happen, for the reason chosen (empty: none yet). */
  readonly effects = input.required<(reason: string, day: string) => Effect[]>();
  readonly busy = input(false);
  readonly error = input('');
  readonly reason = model('');
  readonly send = output<{ input: OffInput; event: Event }>();
  readonly closed = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly today = todayPh();
  readonly day = signal(this.today);
  readonly note = signal('');
  readonly tried = signal(false);
  readonly chosen = computed(() => this.groups().flatMap((g) => g.list).find((r) => r.key === this.reason()));
  readonly list = computed(() => this.effects()(this.reason(), this.day()));
  readonly noteMissing = computed(() => !!this.chosen()?.needed && !this.note().trim());
  readonly problem = computed(() => {
    if (!this.reason()) return 'Choose the reason.';
    if (!this.day()) return 'Choose the date.';
    if (this.day() > this.today) return 'That day has not come yet.';
    return this.noteMissing() ? this.chosen()!.needed! : '';
  });

  go(event: Event): void {
    event.preventDefault();
    this.tried.set(true);
    if (this.problem()) {
      const box = !this.reason() ? 'reason' : this.noteMissing() && this.day() ? 'note' : 'day';
      return this.host.nativeElement.querySelector<HTMLElement>(`[name=${box}]`)?.focus();
    }
    this.send.emit({ input: { reason: this.reason(), day: this.day(), note: this.note().trim() }, event });
  }
}

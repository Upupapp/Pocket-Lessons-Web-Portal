import { ChangeDetectionStrategy, Component, ElementRef, ViewEncapsulation, computed, inject, input, model, output, signal } from '@angular/core';
import type { AdminCenter } from '../../core/admin-models';
import { fmtDay } from '../../core/people';
import { todayPh } from '../../core/time';
import { FormDialog } from '../form-dialog';
import { Ic } from './ic';
import type { Effect } from './off-window';
import { Words } from './words';

/** Where someone goes on: the center they were at, or another one. */
export type Place = 'old' | 'new';

/**
 * Activate again: back to the old center, or to a new one, with the day and what will happen. The page puts what belongs to
 * each choice inside, marked "old" and "new" (the old classes, the classes there). Ticking something chooses its side.
 */
@Component({
  selector: 'pl-on-window',
  imports: [FormDialog, Ic, Words],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { '[attr.title]': 'null', style: 'display: contents' },
  template: `
    <pl-form-dialog #fd [title]="title()" [lead]="lead()" [width]="860" (closed)="closed.emit()">
      <form class="pw" (submit)="go($event)" novalidate>
        <div class="opts" [class.left]="lean() && place() === 'old'" [class.right]="lean() && place() === 'new'">
          <section class="opt" [class.on]="place() === 'old'" (change)="place.set('old')">
            <label class="opt-head"><input type="radio" name="place" value="old" [checked]="place() === 'old'" /><span><b>Back to the old center</b><small>{{ oldText() || oldCenter() }}</small></span></label>
            <ng-content select="[old]" />
          </section>
          <section class="opt" [class.on]="place() === 'new'" (change)="place.set('new')">
            <label class="opt-head"><input type="radio" name="place" value="new" [checked]="place() === 'new'" /><span><b>To a new center</b><small>{{ newText() }}</small></span></label>
            <label class="field"><span>New center</span>
              <select class="select" name="to" [class.miss]="tried() && place() === 'new' && !to()" (change)="to.set($any($event.target).value)">
                <option value="" disabled [selected]="!to()">Choose a center</option>
                @for (c of others(); track c.id) { <option [value]="c.id" [selected]="c.id === to()">{{ c.name }}</option> }
              </select>
            </label>
            <ng-content select="[new]" />
          </section>
        </div>
        <div class="two-up">
          <label class="field"><span>{{ place() === 'new' ? 'Date of the move' : 'Date' }}</span><input class="input" type="date" name="day" [min]="since() || ''" [max]="today" [value]="day()" (input)="day.set($any($event.target).value)" /></label>
          <div class="field">
            <span>How the list of {{ name() || 'the new center' }} will show it</span>
            <div class="shows">
              @if (place() === 'old') { <span class="pill pill-teal"><pl-ic n="back" [s]="13" />Active again</span><span>{{ fmt(day()) }}</span> }
              @else { <span class="pill pill-info"><pl-ic n="moved" [s]="13" />Moved here</span><span>{{ fmt(day()) }}, from {{ oldCenter() }}</span> }
            </div>
          </div>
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
          <button type="submit" class="btn btn-primary" [disabled]="busy()">{{ action() }} at {{ name() || 'the new center' }}</button>
        </div>
      </form>
    </pl-form-dialog>
  `,
  styleUrl: './windows.scss',
})
export class OnWindow {
  readonly title = input.required<string>();
  readonly lead = input('');
  readonly centers = input.required<AdminCenter[]>();
  readonly oldId = input.required<string>();
  readonly oldCenter = input.required<string>();
  /** Under the two choices: "AHA Sunrise, with the same children". */
  readonly oldText = input('');
  readonly newText = input('');
  /** The chosen side is wider than the other. */
  readonly lean = input(true);
  /** Inactive since this day: not active before it. */
  readonly since = input<string | null | undefined>(null);
  readonly effects = input.required<Effect[]>();
  /** "Activate", "Activate the family" */
  readonly action = input('Activate');
  readonly busy = input(false);
  readonly error = input('');
  readonly place = model<Place>('old');
  /** The new center chosen. */
  readonly to = model('');
  readonly send = output<{ centerId: string; day: string; event: Event }>();
  readonly closed = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly fmt = fmtDay;
  readonly today = todayPh();
  readonly day = signal(this.today);
  readonly tried = signal(false);
  readonly others = computed(() => this.centers().filter((c) => c.id !== this.oldId()));
  readonly name = computed(() => (this.place() === 'old' ? this.oldCenter() : (this.centers().find((c) => c.id === this.to())?.name ?? '')));
  readonly list = computed(() => this.effects());
  readonly problem = computed(() => {
    if (this.place() === 'new' && !this.to()) return 'Choose the new center.';
    if (!this.day()) return 'Choose the date.';
    if (this.day() > this.today) return 'That day has not come yet.';
    const since = this.since();
    return since && this.day() < since ? `Inactive since ${fmtDay(since)}: choose that day or a later one.` : '';
  });

  go(event: Event): void {
    event.preventDefault();
    this.tried.set(true);
    if (this.problem()) return this.host.nativeElement.querySelector<HTMLElement>(`[name=${this.place() === 'new' && !this.to() ? 'to' : 'day'}]`)?.focus();
    this.send.emit({ centerId: this.place() === 'old' ? this.oldId() : this.to(), day: this.day(), event });
  }
}

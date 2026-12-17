import { Component, ElementRef, inject, input, linkedSignal, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ClassTimes, WEEK } from '../core/class-schedule';

/** The boxes of this field: the day buttons, when the class starts and when it ends. */
export type ScheduleBox = 'days' | 'start' | 'end';

/**
 * When a class meets: its days, and the time it starts and ends (AHA, 17 December 2026). The same in a teacher's "Ask
 * for a class" and in the administrator's class form, so a request fills in the new class. Place it in a `.dlg-grid`.
 */
@Component({
  selector: 'pl-schedule-field',
  imports: [FormsModule],
  template: `
    <fieldset class="field">
      <legend class="label">Days</legend>
      <div class="days" [class.miss]="miss().includes('days')">
        @for (d of week; track d.n) {
          <button type="button" [class.on]="times().days.includes(d.n)" [attr.aria-pressed]="times().days.includes(d.n)" [attr.aria-label]="d.name"
            [attr.aria-describedby]="miss().includes('days') ? missId() : null" (click)="toggle(d.n)">{{ d.s }}</button>
        }
      </div>
    </fieldset>
    @for (b of boxes; track b.id) {
      @let needed = miss().includes(b.id);
      <label class="field"><span>{{ b.label }}</span>
        <input class="input" type="time" [attr.name]="b.id" [ngModel]="times()[b.id]" (ngModelChange)="setTime(b.id, $event)"
          [class.miss]="needed" [attr.aria-invalid]="needed || null" [attr.aria-describedby]="needed ? missId() : null" />
      </label>
    }
    @if (older(); as text) {
      <p class="hint">Written before as “{{ text }}”. {{ times().older ? 'It stays until you change the days or the time.' : 'The days and time above replace it.' }}</p>
    }
  `,
  styles: `
    :host { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; grid-column: 1 / -1; }
    fieldset, .hint { grid-column: 1 / -1; margin: 0; }
    fieldset { border: 0; padding: 0; min-width: 0; }
    legend { padding: 0; margin-bottom: 6px; }
    .hint { overflow-wrap: anywhere; }
    .days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
    .days button {
      min-height: 44px; padding: 0; border: 1px solid var(--line-strong); border-radius: 999px; background: #fff; color: var(--ink-2);
      font: 700 14px/1 var(--font); cursor: pointer; transition: background .15s, border-color .15s, color .15s;
    }
    .days button:hover { border-color: var(--accent); color: var(--accent); }
    .days button.on { background: var(--accent); border-color: var(--accent); color: #fff; }
    .days button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .days.miss button { border-color: var(--red); }
    @media (max-width: 599px) { .days { gap: 4px; } }
    @media (prefers-reduced-motion: reduce) { .days button { transition: none; } }
  `,
})
export class ScheduleField {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly times = model.required<ClassTimes>();
  /** The boxes to show in red, and the id of the message that names them. */
  readonly miss = input<readonly ScheduleBox[]>([]);
  readonly missId = input<string>();
  readonly week = WEEK;
  readonly boxes = [
    { id: 'start', label: 'Starts' },
    { id: 'end', label: 'Ends' },
  ] as const;
  /** How it was written before there were boxes: still shown once they replace it. */
  readonly older = linkedSignal<string | undefined, string | undefined>({ source: () => this.times().older, computation: (now, before) => now ?? before?.value });

  toggle(day: number): void {
    const days = this.times().days;
    this.set({ days: days.includes(day) ? days.filter((d) => d !== day) : [...days, day] });
  }

  setTime(box: 'start' | 'end', time: string | null): void {
    this.set({ [box]: time ?? '' });
  }

  private set(change: Partial<ClassTimes>): void {
    const { older: _replaced, ...now } = this.times();
    this.times.set({ ...now, ...change });
  }

  /** Moves the cursor to a box. */
  focus(box: ScheduleBox): void {
    this.host.nativeElement.querySelector<HTMLElement>(box === 'days' ? '.days button' : `[name=${box}]`)?.focus();
  }
}

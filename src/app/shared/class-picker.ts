import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { requestSummary } from '../core/class-request';
import { DataService } from '../core/data.service';
import { plural } from '../core/models';

/**
 * The classes a lesson goes to, as ticks: the teacher's own (administrators and program staff can choose any in the
 * center). A colleague's class that is on the lesson stays on it, and is named under the list. Below it the teacher can
 * ask the administrator for a class: the first one, or one more.
 */
@Component({
  selector: 'pl-class-picker',
  imports: [DatePipe],
  template: `
    @if (sendable().length) {
      <div class="list" role="group" aria-label="Classes">
        @for (c of sendable(); track c.id) {
          <label class="row" [class.on]="picked().includes(c.id)">
            <input type="checkbox" [checked]="picked().includes(c.id)" (change)="toggle(c.id)" />
            <span class="text">
              <strong>{{ c.name }}</strong>
              <span class="small muted">{{ c.program }} · {{ c.level }} · {{ plural(c.children, 'child', 'children') }}</span>
            </span>
          </label>
        }
      </div>
    } @else {
      <p class="small muted">You have no classes yet. Ask your administrator for one: say its name, program, days and time.</p>
    }
    @for (c of others(); track c.id) {
      <p class="small muted">Also sent to {{ c.name }}{{ c.teacherName ? ' (' + c.teacherName + '’s class)' : '' }}.</p>
    }
    <div class="ask">
      @if (settings().classRequestedAt; as at) {
        <p class="small asked">{{ sendable().length ? 'You asked for another class' : 'Asked your administrator' }} on {{ at | date: 'd MMM' }}{{ requestSummary(settings().classRequest) ? ': ' + requestSummary(settings().classRequest) : '' }}.</p>
        <button type="button" class="btn btn-ghost btn-sm" (click)="ask.emit()">Change your request</button>
      } @else {
        @if (sendable().length) { <span class="small muted">Need another class?</span> }
        <button type="button" class="btn btn-ghost btn-sm" (click)="ask.emit()">Ask your administrator</button>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .list { display: grid; gap: 8px; margin: 4px 0 8px; }
    .row { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--white); cursor: pointer; }
    .row input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--accent); flex: none; }
    .row.on { border-color: var(--accent); background: var(--accent-tint, var(--mint)); }
    .row:focus-within { outline: 3px solid var(--accent); outline-offset: 2px; }
    .text { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
    .ask { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 4px; }
    .ask p { margin: 0; }
    .asked { color: var(--good); font-weight: 700; overflow-wrap: anywhere; }
  `,
})
export class ClassPicker {
  private readonly data = inject(DataService);
  readonly picked = input.required<string[]>();
  readonly pickedChange = output<string[]>();
  /** The teacher wants to ask the administrator for a class. */
  readonly ask = output<void>();
  readonly settings = this.data.settings;
  readonly plural = plural;
  readonly requestSummary = requestSummary;

  readonly sendable = computed(() => this.data.classes().filter((c) => c.canSend));
  readonly others = computed(() => this.data.classes().filter((c) => !c.canSend && this.picked().includes(c.id)));

  /** In the order of the list. A class that was removed meanwhile is left out. */
  toggle(id: string): void {
    const set = new Set(this.picked());
    if (!set.delete(id)) set.add(id);
    this.pickedChange.emit(this.data.classes().map((c) => c.id).filter((c) => set.has(c)));
  }
}

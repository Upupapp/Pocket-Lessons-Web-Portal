import { Component, computed, inject, input } from '@angular/core';
import { DataService } from '../core/data.service';
import { Processing } from '../core/processing';

/** "Checked: 4 of 5 right": after checking the child's notebook or sheet, the teacher records how many were right. */
@Component({
  selector: 'pl-paper-check',
  template: `
    <label class="chk">
      Checked:
      <select class="select sm" [value]="checked() ?? ''" (change)="save($event)" [attr.aria-label]="'Right answers in ' + (activity() || 'the paper activity')">
        <option value="">not yet</option>
        @for (n of upTo(); track n) { <option [value]="n" [selected]="checked() === n">{{ n }}</option> }
      </select>
      of {{ items() }} right
    </label>
  `,
  styles: `
    :host { display: inline-flex; align-items: center; align-self: center; }
    .chk { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; font-weight: 700; font-size: 13px; }
    .select.sm { min-height: 30px; padding: 2px 8px; width: auto; }
    @media (pointer: coarse) { .select.sm { min-height: 44px; } }
  `,
})
export class PaperCheck {
  private readonly data = inject(DataService);
  private readonly processing = inject(Processing);
  readonly resultId = input.required<string>();
  readonly page = input.required<string>();
  readonly items = input.required<number>();
  readonly checked = input<number | undefined>(undefined);
  readonly activity = input('');
  readonly upTo = computed(() => Array.from({ length: Math.max(0, this.items()) + 1 }, (_, i) => i));

  async save(event: Event): Promise<void> {
    const v = (event.target as HTMLSelectElement).value;
    const checked = v === '' ? null : Number(v);
    await this.processing.run({
      title: checked === null ? 'Clearing the check' : `Saving: ${checked} right`,
      detail: this.activity() || 'Activity done on paper',
      from: event,
      run: () => this.data.checkPaper(this.resultId(), this.page(), checked),
      done: { title: checked === null ? 'Check cleared' : 'Check saved', detail: checked === null ? 'Not checked yet' : `${checked} of ${this.items()} right` },
    });
  }
}

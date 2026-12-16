import {
  Component,
  input,
  output,
} from '@angular/core';
import {
  MAX_ITEMS,
  MIN_ITEMS,
} from '../../core/boards';
import { Activity } from '../../core/models';

/**
 * Writing the answer board of a question in the lesson editor: put in order, fill in the blanks, tap the picture, drag
 * and drop, dropdown and slider (core/boards.ts). It gives back only what changed; the editor keeps the lesson.
 */
@Component({
  selector: 'pl-question-fields',
  template: `
    @let q = a();
    @switch (q.kind) {
      @case ('order') {
        <fieldset>
          <legend>Items · write them in the right order, the first one on top (the phone mixes them up)</legend>
          @for (c of q.choices; track $index; let j = $index, first = $first, last = $last) {
            <div class="row many">
              <span class="no">{{ j + 1 }}</span>
              <input class="input" [value]="c" (input)="setItem(j, val($event))" [placeholder]="['e.g. Nagising si Ana.', 'e.g. Kumain siya ng almusal.', 'e.g. Pumasok siya sa paaralan.'][j] ?? ''" maxlength="80" [attr.aria-label]="'Item ' + (j + 1)" />
              <button type="button" class="icon" (click)="swap(j, -1)" [disabled]="first" [attr.aria-label]="'Move item ' + (j + 1) + ' up'">↑</button>
              <button type="button" class="icon" (click)="swap(j, 1)" [disabled]="last" [attr.aria-label]="'Move item ' + (j + 1) + ' down'">↓</button>
              <button type="button" class="icon" (click)="removeItem(j)" [disabled]="q.choices.length <= minItems" [attr.aria-label]="'Remove item ' + (j + 1)">✕</button>
            </div>
          }
          @if (q.choices.length < maxItems) { <button type="button" class="link" (click)="addItem()">+ Add item {{ q.choices.length + 1 }}</button> }
        </fieldset>
      }
    }
  `,
  styles: `
    :host { display: grid; gap: 12px; }
    fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 8px; min-width: 0; }
    legend { margin-bottom: 6px; font-weight: 700; font-size: 13.5px; color: var(--ink-2); }
    .row { display: flex; align-items: center; gap: 8px; }
    .row .input { flex: 1 1 130px; min-width: 0; }
    .no { width: 26px; height: 26px; flex: none; border-radius: 8px; display: grid; place-items: center; background: var(--cream-2); font-weight: 700; font-size: 13px; }
    .icon { flex: none; width: 34px; height: 34px; display: grid; place-items: center; padding: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--white); color: var(--ink); font-size: 14px; cursor: pointer; &:disabled { opacity: .35; cursor: not-allowed; } }
    .link { justify-self: start; padding: 4px 0; border: 0; background: none; color: var(--accent); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
    /* As in the editor: 44 px to tap on a touch screen, and on a phone the buttons go under their row. */
    @media (pointer: coarse) { .icon { width: 44px; height: 44px; } }
    @container (max-width: 599px) { .row.many { flex-wrap: wrap; } .row.many .input { flex-basis: calc(100% - 42px); } }
  `,
})
export class QuestionFields {
  readonly a = input.required<Activity>();
  readonly changed = output<Partial<Activity>>();

  readonly minItems = MIN_ITEMS;
  readonly maxItems = MAX_ITEMS;

  val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  // ---------- The items or words (the question's choices) ----------
  setItem(i: number, value: string): void {
    this.changed.emit({ choices: this.a().choices.map((c, j) => (j === i ? value : c)) });
  }

  addItem(): void {
    this.changed.emit({
      choices: [...this.a().choices, ''],
    });
  }

  removeItem(i: number): void {
    this.changed.emit({
      choices: this.a().choices.filter((_, j) => j !== i),
    });
  }

  swap(i: number, by: -1 | 1): void {
    const choices = [...this.a().choices];
    [choices[i], choices[i + by]] = [choices[i + by], choices[i]];
    this.changed.emit({ choices });
  }
}

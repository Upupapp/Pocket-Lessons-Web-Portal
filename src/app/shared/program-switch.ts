import { Component, input, model } from '@angular/core';
import { LITERACY, Literacy } from '../core/literacy';

/** Pagbasa or Reading: the switch on a card that shows the levels of one program at a time. */
@Component({
  selector: 'pl-program-switch',
  template: `
    <div class="seg" role="group" [attr.aria-label]="label()">
      @for (p of programs; track p) {
        <button type="button" [class.on]="value() === p" [attr.aria-pressed]="value() === p" (click)="value.set(p)">{{ p }}</button>
      }
    </div>
  `,
  styles: `
    :host { display: inline-flex; }
    .seg { display: inline-flex; border: 1px solid var(--line); border-radius: 999px; padding: 3px; background: var(--surface); gap: 2px; }
    button { border: 0; background: none; border-radius: 999px; padding: 6px 13px; font: 600 13.5px var(--font); color: var(--muted); cursor: pointer; transition: background .15s, color .15s; }
    button:hover:not(.on) { color: var(--title); background: var(--accent-tint); }
    button.on { background: var(--accent); color: #fff; }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    @media (pointer: coarse) { button { min-height: 44px; } }
  `,
})
export class ProgramSwitch {
  readonly value = model.required<Literacy>();
  readonly label = input('Program');
  readonly programs = LITERACY;
}

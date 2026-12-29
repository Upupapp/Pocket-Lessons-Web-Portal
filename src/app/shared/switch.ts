import { Component, input, output } from '@angular/core';

/** An on/off switch, named by the words beside it (`labelledby`) or on its own (`label`). */
@Component({
  selector: 'pl-switch',
  template: `<button type="button" role="switch" [attr.aria-checked]="on()" [attr.aria-label]="label() || null" [attr.aria-labelledby]="labelledby() || null" (click)="changed.emit(!on())"></button>`,
  styles: `
    :host { flex: none; display: inline-flex; }
    button {
      position: relative; width: 40px; height: 24px; padding: 0; border: 0; border-radius: 999px; background: #7c8a83; cursor: pointer; transition: background-color .16s;
    }
    button::before {
      content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(20, 27, 24, .35);
      transition: transform .18s cubic-bezier(.2, .8, .2, 1);
    }
    /* 44 px to tap. */
    button::after { content: ''; position: absolute; inset: -10px -4px; }
    button[aria-checked='true'] { background: var(--accent); }
    button[aria-checked='true']::before { transform: translateX(16px); }
    button:hover { filter: brightness(.94); }
    button:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    @media (prefers-reduced-motion: reduce) { button, button::before { transition: none; } }
  `,
})
export class Switch {
  readonly on = input.required<boolean>();
  readonly label = input('');
  readonly labelledby = input('');
  readonly changed = output<boolean>();
}

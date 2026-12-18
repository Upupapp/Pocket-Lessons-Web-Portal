import { Component, input, output } from '@angular/core';
import type { RibbonAction } from './ribbon';

/** Something the ribbon adds to the lesson: an activity, a page, a part, or content for a page. */
export interface RibbonTool {
  id: string;
  /** The whole name, and the shorter one on the button. */
  name: string;
  short: string;
  /** An activity's Filipino name (found by the search of the New part pop-up). */
  fil?: string;
  /** What the child does. */
  hint: string;
  /** The AHA levels it suits and the minutes AHA's guide gives it, or where it goes; may be empty. */
  meta: string;
  /** The words on the card's button. */
  add: string;
  disabled?: boolean;
  /** A picture, or a line drawing. */
  icon?: string;
  path?: string;
  action: RibbonAction;
}

/** Where the card stands under the ribbon, in px from its left edge; `tip`: its little arrow, none when the button is out of view. */
export interface CardPlace {
  left: number;
  width: number;
  tip: number | null;
}

/** The card under the button chosen on the ribbon: what it is, and the button that adds it. Nothing is added before that. */
@Component({
  selector: 'pl-ribbon-card',
  host: { id: 'rb-card', role: 'group', 'aria-label': 'What you chose', '[style.left.px]': 'place().left', '[style.width.px]': 'place().width' },
  template: `
    @if (place().tip; as x) { <i class="tip" [style.left.px]="x" aria-hidden="true"></i> }
    @let t = tool();
    <strong>{{ t.name }}</strong>
    <p id="rb-card-what">{{ t.hint }}</p>
    @if (t.meta) { <small>{{ t.meta }}</small> }
    <button type="button" class="btn btn-primary" (click)="add.emit()">{{ t.add }}</button>
  `,
  styles: `
    :host {
      position: absolute; top: calc(100% + 7px); z-index: 1; box-sizing: border-box; display: grid; gap: 4px; padding: 12px 14px 14px;
      background: var(--white); border: 1px solid var(--accent); border-radius: 12px; box-shadow: 0 14px 34px -14px rgba(7, 43, 39, .5); color: var(--ink); animation: in .16s ease-out;
    }
    @keyframes in { from { opacity: 0; transform: translateY(-5px); } }
    .tip {
      position: absolute; top: -7px; width: 12px; height: 12px; margin-left: -7px; box-sizing: border-box; transform: rotate(45deg); background: var(--white);
      border: solid var(--accent); border-width: 1px 0 0 1px; border-radius: 3px 0 0 0;
    }
    strong { font: 700 15px/1.25 var(--font); color: var(--title); }
    p { margin: 0; font-size: 13.5px; line-height: 1.4; }
    small { font-size: 12px; color: var(--ink-2); }
    .btn { margin-top: 7px; width: 100%; min-height: 40px; justify-content: center; }
    @media (pointer: coarse) { .btn { min-height: 44px; } }
    @media (prefers-reduced-motion: reduce) { :host { animation: none; } }
  `,
})
export class RibbonCard {
  readonly tool = input.required<RibbonTool>();
  readonly place = input.required<CardPlace>();
  readonly add = output<void>();
}

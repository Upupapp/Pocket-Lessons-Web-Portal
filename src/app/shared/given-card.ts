import { Component, OnInit, input, output, signal } from '@angular/core';
import { CardMarks, NumMarks } from '../core/aha-cards';
import { AlpMarks } from '../core/alpabasa';
import { api } from '../core/api';
import { GivenCard, ToolKey, editedAt, toolPath } from '../core/assessment-tools';
import { describeError } from '../core/processing';
import { FormDialog } from './form-dialog';
import { ToolCard } from './tool-card';

/** A test already given on one of AHA's cards: which card and version, and what the teacher marked. */
export interface GivenTest {
  title: string;
  sub: string;
  key: ToolKey;
  /** The version of the card it was given on; null: AHA's original. */
  version: string | null;
  marks: CardMarks | NumMarks | AlpMarks | null;
}

/**
 * "See the card" (Plan 14, step 10): the card a child was tested on, with its words and numbers as they were that day,
 * whatever was edited since, and what the teacher marked on it.
 */
@Component({
  selector: 'pl-given-card',
  imports: [FormDialog, ToolCard],
  template: `
    <pl-form-dialog #fd [title]="test().title" [lead]="test().sub" [wide]="true" (closed)="closed.emit()">
      <div class="box" tabindex="0" role="region" aria-label="The card">
        @if (card(); as c) {
          <p class="which">{{ c.name }}: {{ c.edited ? 'version ' + c.edited.no + ', edited by ' + c.edited.by + ' on ' + when(c.edited.at) : 'AHA’s original' }}</p>
          <pl-tool-card [tool]="c.tool" [lang]="c.lang" [heads]="c.heads" [content]="c.content" [marks]="test().marks" />
        } @else if (problem()) {
          <p class="dlg-error" role="alert">{{ problem() }}</p>
        } @else {
          <p class="muted" role="status">Opening the card…</p>
        }
      </div>
      <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="fd.close()">Close</button></div>
    </pl-form-dialog>
  `,
  styles: `
    /* One size, whatever the card: it scrolls inside the pop-up. */
    .box { height: min(600px, calc(var(--screen-h, 100vh) - 270px)); min-height: 220px; overflow: auto; overscroll-behavior: contain; margin: 0 -26px -20px; padding: 14px 26px 22px; background: var(--ground); border-top: 1px solid var(--line); }
    .box:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .which { margin-bottom: 12px; font-size: 14px; color: var(--ink-2); }
    @media (max-width: 599px) { .box { margin: 0 -16px -18px; padding: 14px 16px 20px; } }
  `,
})
export class GivenCardDialog implements OnInit {
  readonly test = input.required<GivenTest>();
  readonly closed = output<void>();
  readonly card = signal<GivenCard | null>(null);
  readonly problem = signal('');
  readonly when = editedAt;

  ngOnInit(): void {
    const t = this.test();
    api.get<GivenCard>(`${toolPath(t.key)}/given${t.version ? `?version=${encodeURIComponent(t.version)}` : ''}`).then(
      (c) => this.card.set(c),
      (err) => this.problem.set(describeError(err)),
    );
  }
}

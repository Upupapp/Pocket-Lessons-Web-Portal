import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Ic } from './ic';
import { Topic } from './people-model';
import { PHONE, media } from './register';
import { Words } from './words';

/** The guides behind the "?" button: one topic open at a time, with numbered steps. */
@Component({
  selector: 'pl-guides',
  imports: [Ic, Words],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header>
      <h2>Guides</h2>
      <button type="button" class="x" aria-label="Close the guides" (click)="closed.emit()"><pl-ic n="x" [s]="16" /></button>
    </header>
    <div class="topics">
      @for (t of list(); track t.title; let i = $index) {
        <button type="button" class="topic" [class.open]="open() === i" [attr.aria-expanded]="open() === i" (click)="open.set(open() === i ? -1 : i)">
          {{ t.title }}<pl-ic [n]="open() === i ? 'up' : 'down'" [s]="17" />
        </button>
        @if (open() === i) {
          <div class="steps">
            @if (t.text) { <p><pl-words [t]="t.text" /></p> }
            @if (t.steps) { <ol>@for (s of t.steps; track $index) { <li><pl-words [t]="s" /></li> }</ol> }
            @if (t.points) { <ul>@for (s of t.points; track $index) { <li><pl-words [t]="s" /></li> }</ul> }
            @if (t.after) { <p><pl-words [t]="t.after" /></p> }
          </div>
        }
      }
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0; border: 1px solid var(--accent-tint-2); border-radius: 12px; background: #fbfdfb; overflow: hidden; color: var(--ink); }
    header { flex: none; display: flex; align-items: center; gap: 10px; padding: 14px 18px 12px; }
    h2 { margin-right: auto; font: 700 20px/1.2 var(--serif); letter-spacing: -.01em; color: var(--title); }
    .x { flex: none; width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--line-strong); background: #fff; color: var(--ink-2); display: grid; place-items: center; cursor: pointer; }
    .x:hover { border-color: var(--accent); color: var(--accent); }
    .topics { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; }
    .topic {
      display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 40px; padding: 8px 18px; border: 0; border-top: 1px solid var(--line); background: none;
      font: 700 14.5px/1.35 var(--font); color: var(--ink-2); text-align: left; cursor: pointer;
    }
    .topic:hover { background: var(--surface-2); }
    .topic pl-ic { color: var(--icon); }
    .topic.open { background: var(--accent-tint); color: var(--title); }
    .topic:focus-visible, .x:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .steps { display: grid; gap: 11px; padding: 11px 18px 15px; font-size: 14.5px; line-height: 1.45; border-top: 1px solid var(--accent-tint-2); background: #fff; }
    .steps ol, .steps ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; counter-reset: s; }
    .steps ol li { display: grid; grid-template-columns: 24px 1fr; gap: 10px; counter-increment: s; }
    .steps ol li::before { content: counter(s); display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--accent); color: #fff; font-weight: 700; font-size: 13px; }
    @media (max-width: 599px) {
      :host { border: 0; border-radius: 0; }
      header { padding: 8px 14px 12px 16px; }
      h2 { font-size: 21px; }
      .x { width: 44px; height: 44px; }
      .topic { min-height: 52px; font-size: 15.5px; }
      .steps { padding: 14px 18px 18px; font-size: 15.5px; }
    }
  `,
})
export class Guides {
  readonly topics = input.required<Topic[]>();
  readonly closed = output<void>();
  /** The first topic is open at first. */
  readonly open = signal(0);
  private readonly phone = media(PHONE);
  readonly list = computed(() => this.topics().filter((t) => !t.only || (t.only === 'phone') === this.phone()));
}

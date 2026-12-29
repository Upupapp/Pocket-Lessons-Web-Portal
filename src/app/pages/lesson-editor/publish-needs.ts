import { Component, input, output } from '@angular/core';
import { Issue } from '../../core/lesson-checks';
import { SUBJECTS, SubjectKey } from '../../core/subjects';
import { ClassPicker } from '../../shared/class-picker';

/** What the publish window asks for: fixed when it opens, so a field never goes away while the teacher types in it. */
export interface Asks {
  source: boolean;
  subject: boolean;
  classes: boolean;
}

let next = 0;

/**
 * What a lesson still needs before it can go out, filled in right where the teacher publishes: where the story comes from
 * (AHA credits every story), its subject and its classes. What cannot be done here (a question without an answer) is
 * listed with "Show me".
 */
@Component({
  selector: 'pl-publish-needs',
  imports: [ClassPicker],
  template: `
    @if (asks().source) {
      <div class="need">
        <label class="h" [attr.for]="id + '-src'">Where does the story come from?</label>
        <div class="line">
          <button type="button" class="btn btn-ghost btn-sm" [class.on]="source() === 'Original'" [attr.aria-pressed]="source() === 'Original'" (click)="sourceChange.emit(source() === 'Original' ? '' : 'Original')">Original story</button>
          <span>or</span>
          <input class="input" [id]="id + '-src'" [value]="source() === 'Original' ? '' : source()" (input)="sourceChange.emit($any($event.target).value)" placeholder="The book’s title and author" maxlength="300" />
        </div>
        <p>{{ note() || 'AHA credits every story. “Original story” means you wrote it.' }}</p>
      </div>
    }
    @if (asks().subject) {
      <div class="need">
        <label class="h" [attr.for]="id + '-sub'">Which subject is it?</label>
        <select class="select" [id]="id + '-sub'" (change)="subjectChange.emit($any($event.target).value)">
          @if (!subject()) { <option value="" disabled selected>Choose a subject</option> }
          @for (s of subjects; track s.key) { <option [value]="s.key" [selected]="s.key === subject()">{{ s.childEn }} · {{ s.world }}</option> }
        </select>
      </div>
    }
    @if (asks().classes) {
      <div class="need">
        <span class="h">Which classes get it?</span>
        @if (classNote()) { <p>{{ classNote() }}</p> }
        <pl-class-picker [picked]="picked()" (pickedChange)="pickedChange.emit($event)" (ask)="ask.emit()" />
      </div>
    }
    @if (others().length) {
      <div class="need">
        <span class="h">Finish these first</span>
        <ul>
          @for (i of others(); track i.id) {
            <li><span><strong>{{ i.where }}</strong><em>{{ i.what }}</em></span><button type="button" class="btn btn-ghost btn-sm" [attr.aria-label]="'Show me ' + i.where" (click)="show.emit(i)">Show me</button></li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    :host { display: grid; gap: 16px; margin-bottom: 18px; }
    .need { display: grid; gap: 7px; min-width: 0; }
    .h { font: 700 15.5px/1.3 var(--font); color: var(--title); }
    .line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; }
    .line > span { font-size: 13.5px; color: var(--muted); }
    .line .input { flex: 1 1 220px; min-width: 0; }
    .btn.on { background: var(--accent-tint); border-color: var(--accent); color: var(--accent); }
    p { margin: 0; font-size: 13px; line-height: 1.45; color: var(--muted); }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 8px 8px 12px; border-radius: 10px; background: var(--bad-bg); }
    li span { display: grid; min-width: 0; font-size: 13.5px; line-height: 1.35; overflow-wrap: anywhere; }
    em { font-style: normal; font-size: 13px; color: var(--ink-2); }
    li .btn { flex: none; background: #fff; }
  `,
})
export class PublishNeeds {
  readonly asks = input.required<Asks>();
  readonly source = input('');
  readonly subject = input<SubjectKey | undefined>(undefined);
  readonly picked = input<string[]>([]);
  /** Needed parts that are finished on their own page. */
  readonly others = input<Issue[]>([]);
  /** Under the story source, in place of the usual line. */
  readonly note = input('');
  /** Above the classes: which parts of a unit they are for. */
  readonly classNote = input('');
  readonly sourceChange = output<string>();
  readonly subjectChange = output<string>();
  readonly pickedChange = output<string[]>();
  /** The teacher wants to ask the administrator for a class. */
  readonly ask = output<void>();
  readonly show = output<Issue>();

  readonly subjects = SUBJECTS;
  readonly id = `pn-${++next}`;
}

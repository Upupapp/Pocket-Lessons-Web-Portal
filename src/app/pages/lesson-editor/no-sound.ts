import { Component, input, output } from '@angular/core';
import { Switch } from '../../shared/switch';

let next = 0;

/** The pages of one part of the lesson that have no recording. */
export interface PartSilence {
  /** The part's name; '' in a lesson without parts (all its pages). */
  title: string;
  ids: string[];
  /** All of them are published without sound. */
  on: boolean;
}

/**
 * "Publish without sound": a switch for a page, a song, an activity or a question that should have the teacher's voice and
 * has no recording (core/lesson-sound.ts). On, nothing is missing there any more, and the child sees a short note. With
 * more such pages in the part, a second switch does the whole part at once. The teacher can turn it off at any time, and
 * a recording turns it off by itself.
 */
@Component({
  selector: 'pl-no-sound',
  imports: [Switch],
  template: `
    <div class="row" [class.on]="on()">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5" /></svg>
      <span class="text">
        <strong [id]="id">Publish this {{ what() }} without sound</strong>
        <span>{{ choices() ? 'The child sees a short note, and a question with a silent answer is not counted.' : 'The child sees a short note there and reads the words.' }}</span>
      </span>
      <pl-switch [on]="on()" [labelledby]="id" (changed)="changed.emit($event)" />
    </div>
    @if (part(); as p) {
      <div class="row whole" [class.on]="p.on">
        <span class="text">
          <strong [id]="id + '-part'">{{ p.title ? 'The whole part “' + p.title + '” without sound' : 'All pages without sound' }}</strong>
          <span>{{ p.ids.length }} pages have no recording.</span>
        </span>
        <pl-switch [on]="p.on" [labelledby]="id + '-part'" (changed)="partChanged.emit($event)" />
      </div>
    }
  `,
  styles: `
    :host { display: block; min-width: 0; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line); overflow: clip; }
    .row { display: flex; align-items: center; gap: 10px; padding: 9px 12px; }
    .row.on { background: var(--accent-tint); }
    .whole { border-top: 1px solid var(--line); padding-left: 42px; }
    svg { flex: none; color: var(--icon); }
    svg path { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .text { flex: 1; min-width: 0; display: grid; gap: 1px; font-size: 13px; line-height: 1.4; color: var(--ink-2); overflow-wrap: anywhere; }
    strong { font-size: 13.5px; color: var(--title); }
  `,
})
export class NoSound {
  readonly on = input.required<boolean>();
  /** What it is, as the teacher calls it: "page", "song", "activity", "question". */
  readonly what = input('page');
  /** Its answers are sounds: without them the question cannot be marked fairly. */
  readonly choices = input(false);
  readonly part = input<PartSilence | null>(null);
  readonly changed = output<boolean>();
  readonly partChanged = output<boolean>();

  readonly id = `ns-${++next}`;
}

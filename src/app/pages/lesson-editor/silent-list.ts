import { Component, computed, input, output } from '@angular/core';
import { SilentPart } from '../../core/lesson-sound';
import { plural } from '../../core/models';
import { Switch } from '../../shared/switch';

/**
 * In the publish window: every part of the lesson with no voice recording. They go out as they are, with a note for the
 * child; the switch says a part will stay without sound, so it is no longer on the What's missing list.
 */
@Component({
  selector: 'pl-silent-list',
  imports: [Switch],
  template: `
    <div class="top">
      <h3>{{ plural(parts().length, 'part') }} with no voice recording</h3>
      @if (parts().length > 1) {
        <button type="button" class="btn btn-ghost btn-sm" (click)="changed.emit({ ids: ids(), on: !allOn() })">{{ allOn() ? 'I will record them later' : 'All without sound' }}</button>
      }
    </div>
    <p>The lesson can go out like this. The child sees a short note there and reads the words.</p>
    <ul>
      @for (s of parts(); track s.id) {
        <li>
          <span class="where"><strong [id]="'sl-' + s.id">{{ s.where }}</strong><em>{{ s.marked ? 'Published without sound' : s.what + ' · you can record it later' }}</em></span>
          <span class="lab" aria-hidden="true">Without sound</span>
          <pl-switch [on]="s.marked" [label]="s.where + ', without sound'" (changed)="changed.emit({ ids: [s.id], on: $event })" />
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; margin-bottom: 18px; }
    .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; }
    h3 { margin: 0; font: 700 15.5px/1.3 var(--font); color: var(--title); }
    p { margin: 3px 0 8px; font-size: 13.5px; line-height: 1.45; color: var(--ink-2); }
    ul { list-style: none; margin: 0; padding: 0 12px; max-height: 236px; overflow: auto; overscroll-behavior: contain; border: 1px solid var(--line); border-radius: 12px; }
    li { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 6px 4px 6px 0; border-top: 1px solid var(--line); }
    li:first-child { border-top: 0; }
    .where { flex: 1; min-width: 0; display: grid; font-size: 13.5px; line-height: 1.35; }
    .where strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink); }
    .where em { font-style: normal; font-size: 12.5px; color: var(--muted); }
    .lab { flex: none; font-size: 12.5px; color: var(--ink-2); }
    @media (max-width: 479px) { .lab { display: none; } }
  `,
})
export class SilentList {
  readonly parts = input.required<SilentPart[]>();
  readonly changed = output<{ ids: string[]; on: boolean }>();

  readonly plural = plural;
  readonly ids = computed(() => this.parts().map((s) => s.id));
  readonly allOn = computed(() => this.parts().every((s) => s.marked));
}

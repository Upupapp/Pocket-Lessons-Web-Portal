import { Component, computed, input } from '@angular/core';
import { Levels, levelWord, levelsOf } from '../core/literacy';

/**
 * A child's levels, each with its program ("Pagbasa – Titik", "Reading – Letter"): the dot has the level's green, and the
 * program is grey so the level stands out. [of] is the child; [program] and [level] show one level, such as a check's.
 */
@Component({
  selector: 'pl-levels',
  template: `
    @for (p of list(); track p.program) {
      <span class="lvl" [attr.data-level]="p.level"
        ><span>@if (p.program) { <span class="prog">{{ p.program }} –</span>&ngsp;}{{ word(p.program, p.level) }}</span></span
      >
    } @empty {
      <span class="none">Not assessed yet</span>
    }
  `,
  styles: `
    :host { display: inline-flex; flex-wrap: wrap; gap: 2px 14px; }
    .lvl { white-space: normal; }
    .prog { font-weight: 500; color: var(--muted); }
    .none { font-size: 13px; color: var(--muted); }
  `,
})
export class LevelChips {
  readonly of = input<Levels>();
  readonly program = input<string | null>(null);
  readonly level = input<string | null>(null);
  readonly list = computed<{ program: string | null; level: string }[]>(() => (this.level() ? [{ program: this.program(), level: this.level()! }] : levelsOf(this.of())));
  readonly word = levelWord;
}

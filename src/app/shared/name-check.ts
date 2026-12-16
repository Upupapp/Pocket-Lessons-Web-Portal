import { Component, computed, effect, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NameCheck, NameMatch, TypedName, aboutMatch, checkNames, checkedAgainst, nameId, sourceOf } from '../core/name-check';

/**
 * Under the name boxes of a form for one child (Plan 14, step 13): children of the center with the same or a similar name,
 * from AHA's Centralized Database or in Students, so nobody is added twice. It only tells; the form decides.
 */
@Component({
  selector: 'pl-name-check',
  imports: [RouterLink],
  template: `
    @if (found(); as f) {
      <div class="box" [class.hit]="f.matches.length" role="status">
        @if (f.matches.length) {
          <strong>{{ f.state === 'similar' ? (f.matches.length === 1 ? 'Is it this child?' : 'Is it one of these children?') : f.matches.length === 1 ? 'A child with this name is here already' : f.matches.length + ' children have this name' }}</strong>
          <ul>
            @for (m of f.matches; track m.id) {
              <li>
                <span class="nm"><b>{{ m.name }}</b><small>{{ source(m) }}{{ about(m) ? ' · ' + about(m) : '' }}</small></span>
                @if (m.left) {
                  <small>Add them to a class list in a tracker to bring them back.</small>
                } @else {
                  <a class="btn btn-ghost btn-sm" [routerLink]="['/app/learners', m.id]">Open</a>
                }
              </li>
            }
          </ul>
        } @else {
          <span>Not found: a new child.</span>
        }
        <small>{{ against(f.center) }}</small>
      </div>
    }
  `,
  styles: `
    :host { display: contents; }
    .box { grid-column: 1 / -1; display: grid; gap: 8px; padding: 12px 14px; border-radius: var(--r-md); border: 1px solid var(--line); background: var(--surface-2); font-size: 14px; }
    .box.hit { border-color: #ecd9a4; background: var(--warn-bg); }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; padding: 8px 10px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); }
    .nm { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
    small { color: var(--muted); font-size: 12.5px; }
  `,
})
export class NameCheckBox {
  readonly name = input.required<TypedName>();
  /** The child whose own details are open: not a match of themselves. */
  readonly except = input('');
  /** The number of children with the same or a similar name, each time the name is checked. */
  readonly matches = output<number>();
  private readonly checked = signal<{ id: string; center: NameCheck['center']; state: string; matches: NameMatch[] } | null>(null);
  /** The last answer, while it is still about the name in the boxes. */
  readonly found = computed(() => {
    const c = this.checked();
    return c && c.id === nameId(this.name()) && (c.matches.length || !this.except()) ? c : null;
  });
  readonly about = aboutMatch;
  readonly source = sourceOf;
  readonly against = checkedAgainst;

  constructor() {
    effect((onCleanup) => {
      const n = this.name(), id = nameId(n), except = this.except();
      this.matches.emit(0);
      if (!n.first.trim()) return;
      const timer = setTimeout(async () => {
        const r = await checkNames([n]);
        if (!r || nameId(this.name()) !== id) return;
        const matches = r.names[0].matches.filter((m) => m.id !== except);
        this.checked.set({ id, center: r.center, state: r.names[0].state, matches });
        this.matches.emit(matches.length);
      }, 450);
      onCleanup(() => clearTimeout(timer));
    });
  }
}

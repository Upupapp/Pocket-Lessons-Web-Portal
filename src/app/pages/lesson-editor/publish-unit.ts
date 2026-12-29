import { Component, computed, inject, input, output, signal } from '@angular/core';
import { DataService } from '../../core/data.service';
import { CheckKey, Issue, failingChecks, lessonIssues, stillNeeded } from '../../core/lesson-checks';
import { silentParts, withoutSound } from '../../core/lesson-sound';
import { Lesson, plural } from '../../core/models';
import { FormDialog } from '../../shared/form-dialog';
import { PublishNeeds } from './publish-needs';

/** What "Publish whole unit" does: the parts that go out, and those that stay drafts, with why. */
export interface UnitPublish {
  publish: { lesson: Lesson; skipped: CheckKey[] }[];
  /** Still drafts, with the story source and classes just filled in. */
  drafts: Lesson[];
  /** "Part 2 needs work on 1 activity" */
  left: string[];
  event: Event;
}

/**
 * Before a whole story unit is published: which parts can go out now, which stay drafts and why, and one place for the
 * story source and the classes of the parts that have none yet.
 */
@Component({
  selector: 'pl-publish-unit',
  imports: [FormDialog, PublishNeeds],
  template: `
    <pl-form-dialog #dlg title="Publish the whole unit" [lead]="'Every part of “' + title() + '” that is ready goes to the family phones at their next check-in, in order.'" (closed)="closed.emit()">
      @if (asks.source || asks.classes) {
        <pl-publish-needs [asks]="asks" [source]="source()" [picked]="classes()" [note]="forParts(asks.count, 'story source')" [classNote]="forParts(asks.noClass, 'class')" (sourceChange)="source.set($event)" (pickedChange)="classes.set($event)" (ask)="ask.emit()" />
      }
      <ul>
        @for (r of rows(); track r.lesson.id) {
          <li [class.draft]="r.needs.length">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="r.needs.length ? 'M12 7v6.5M12 17h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z' : 'M7.5 12.5l3 3 6-6.5M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'" /></svg>
            <span><strong>{{ r.label }}{{ r.lesson.title ? ' · ' + r.lesson.title : '' }}</strong><em>{{ r.note }}</em></span>
            @if (r.issue; as i) { <button type="button" class="btn btn-ghost btn-sm" [attr.aria-label]="'Show me what ' + r.label + ' needs'" (click)="open.emit({ lessonId: r.lesson.id, issue: i })">Show me</button> }
          </li>
        }
      </ul>
      <div class="dlg-actions">
        <button type="button" class="btn btn-ghost" (click)="dlg.close()">Not yet</button>
        <button type="button" class="btn btn-primary" [disabled]="!going().length" (click)="go($event)">{{ going().length ? 'Publish ' + plural(going().length, 'part') : waiting() ? 'No part is ready yet' : 'All published' }}</button>
      </div>
    </pl-form-dialog>
  `,
  styles: `
    ul { list-style: none; margin: 0; padding: 0 14px; border: 1px solid var(--line); border-radius: 12px; }
    li { display: flex; align-items: center; gap: 12px; min-height: 56px; padding: 8px 0; border-top: 1px solid var(--line); }
    li:first-child { border-top: 0; }
    svg { flex: none; color: var(--good); }
    .draft svg { color: var(--warn); }
    path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    span { flex: 1; min-width: 0; display: grid; font-size: 14px; line-height: 1.4; overflow-wrap: anywhere; }
    em { font-style: normal; font-size: 13px; color: var(--ink-2); }
    .draft em { color: var(--warn); }
    .btn-sm { flex: none; }
  `,
})
export class PublishUnit {
  private readonly data = inject(DataService);
  readonly title = input.required<string>();
  /** The unit's parts in order (the open one as it is in the editor). */
  readonly lessons = input.required<Lesson[]>();
  readonly publish = output<UnitPublish>();
  readonly open = output<{ lessonId: string; issue: Issue }>();
  /** The teacher wants to ask the administrator for a class. */
  readonly ask = output<void>();
  readonly closed = output<void>();

  readonly plural = plural;
  /** The story source and the classes for the parts that have none. */
  readonly source = signal('');
  readonly classes = signal<string[]>([]);
  asks = { source: false, subject: false, classes: false, count: 0, noClass: 0 };
  readonly forParts = (n: number, what: string) => `Used for ${n > 1 ? `the ${n} parts` : 'the part'} with no ${what} yet.`;

  ngOnInit(): void {
    const missing = this.lessons().filter((l) => l.status !== 'published').map((l) => this.needs(l).map((i) => i.check));
    const lacking = (k: CheckKey) => missing.filter((m) => m.includes(k)).length;
    this.asks = { source: lacking('source') > 0, subject: false, classes: lacking('class') > 0, count: lacking('source'), noClass: lacking('class') };
  }

  private needs(l: Lesson): Issue[] {
    return lessonIssues(l, this.data.packBytes(l), this.data.classes().some((c) => c.canSend)).filter((i) => i.required);
  }

  /** The part with what was filled in here, where it had nothing. */
  private filled(l: Lesson): Lesson {
    const source = this.source().trim();
    return {
      ...l,
      ...(source && this.needs(l).some((i) => i.check === 'source') ? { storySource: source } : {}),
      ...(this.classes().length && !(l.classIds ?? []).length ? { classIds: this.classes() } : {}),
    };
  }

  readonly rows = computed(() =>
    this.lessons().map((x, i) => {
      const label = x.kind === 'checkpoint' ? 'Checkpoint' : `Part ${i + 1}`;
      if (x.status === 'published') return { lesson: x, label, needs: [] as Issue[], skipped: [] as CheckKey[], published: true, note: 'Published already', issue: undefined };
      const lesson = this.filled(x);
      const needs = this.needs(lesson);
      const skipped = failingChecks(lesson, this.data.packBytes(lesson), this.data.dayMinutes(lesson));
      const quiet = silentParts(lesson).length;
      const later = skipped.filter((k) => k !== 'voice').length;
      const note = needs.length
        ? `Stays a draft: needs ${stillNeeded(needs).join(', ')}`
        : ['Ready', ...(quiet ? [withoutSound(quiet)] : []), ...(later ? [`${plural(later, 'check')} left for later`] : [])].join(' · ');
      // What is asked for above is filled in here; anything else is on the part's own page.
      const issue = needs.find((n) => !(n.check === 'source' && this.asks.source) && !(n.check === 'class' && this.asks.classes));
      return { lesson, label, needs, skipped, published: false, note, issue };
    }),
  );
  readonly going = computed(() => this.rows().filter((r) => !r.published && !r.needs.length));
  readonly waiting = computed(() => this.rows().some((r) => r.needs.length));

  go(event: Event): void {
    const drafts = this.rows().filter((r) => r.needs.length);
    this.publish.emit({
      publish: this.going().map(({ lesson, skipped }) => ({ lesson, skipped })),
      drafts: drafts.map((r) => r.lesson),
      left: drafts.map((r) => `${r.label} needs ${stillNeeded(r.needs).join(', ')}`),
      event,
    });
  }
}

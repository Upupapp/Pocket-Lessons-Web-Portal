import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, output, signal, viewChild } from '@angular/core';
import { apiMode } from '../../core/api';
import { Confirm } from '../../core/confirm';
import { DataService, TrashItem } from '../../core/data.service';
import { TRASH_DAYS, plural } from '../../core/models';
import { Processing } from '../../core/processing';
import { subjectOf } from '../../core/subjects';

/**
 * The Trash on the Lessons page: lessons and units moved there, each with Restore and Delete forever, and
 * Empty Trash at the bottom. In the middle of the page over a dimmed background; Esc, ✕ or a click outside close it.
 * Everything in it is deleted for good 30 days after it was moved there.
 */
@Component({
  selector: 'pl-trash-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dlg class="tp" aria-labelledby="tp-title" (cancel)="$event.preventDefault(); close()" (pointerdown)="pressed($event)" (click)="backdrop($event)">
      <section class="panel">
        <header class="head">
          <span class="head-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24"><path [attr.d]="bin" /></svg>
          </span>
          <div class="head-text">
            <h2 id="tp-title">Trash</h2>
            <p class="sub">Lessons here are deleted for good {{ days }} days after they were moved. Restore brings one back exactly as it was.</p>
          </div>
          <button type="button" class="x" (click)="close()" aria-label="Close the Trash">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <div class="body">
          <p class="said" role="status">{{ said() }}</p>
          @for (t of items(); track t.kind + t.id) {
            <article class="row">
              <div class="what">
                <strong>{{ t.title }}</strong>
                <span class="kind">{{ kindLine(t) }}</span>
                <span class="when">
                  Moved {{ ago(t.trashedAt) }} ·
                  <b [class.soon]="t.daysLeft <= 3">{{ t.daysLeft > 0 ? 'deleted for good in ' + plural(t.daysLeft, 'day') : 'deleted for good today' }}</b>
                </span>
              </div>
              <div class="acts">
                <button type="button" class="btn btn-ghost btn-sm" (click)="restore(t)">
                  <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
                  Restore
                </button>
                <button type="button" class="btn btn-sm forever" (click)="deleteForever(t, $event)">Delete forever</button>
              </div>
            </article>
          } @empty {
            <div class="empty">
              <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="bin" /></svg>
              <strong>The Trash is empty</strong>
              <span>Lessons you move to the Trash wait here for {{ days }} days, in case you need them back.</span>
            </div>
          }
        </div>

        <footer class="foot">
          <span class="count">{{ items().length ? plural(items().length, 'item') + ' in the Trash' : '' }}</span>
          <button type="button" class="btn empty-all" (click)="emptyAll($event)" [disabled]="!items().length">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="bin" /></svg>
            Empty Trash
          </button>
        </footer>
      </section>
    </dialog>
  `,
  styleUrl: './shelf.scss',
})
export class TrashPanel {
  readonly closed = output<void>();
  /** Something came back from the Trash (the Lessons page shows it). */
  readonly restored = output<TrashItem>();

  private readonly data = inject(DataService);
  private readonly confirm = inject(Confirm);
  private readonly processing = inject(Processing);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private downOnBackdrop = false;

  readonly items = this.data.trash;
  readonly said = signal('');
  readonly days = TRASH_DAYS;
  readonly plural = plural;
  readonly bin = 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5';

  constructor() {
    afterNextRender(() => this.dlg().nativeElement.showModal());
    inject(DestroyRef).onDestroy(() => {
      const el = this.dlg().nativeElement;
      if (el.open) el.close();
    });
  }

  close(): void {
    const el = this.dlg().nativeElement;
    if (el.open) el.close();
    this.closed.emit();
  }

  pressed(e: PointerEvent): void {
    this.downOnBackdrop = e.target === this.dlg().nativeElement;
  }

  /** A click on the dimmed page around the panel closes it. */
  backdrop(e: MouseEvent): void {
    if (this.downOnBackdrop && e.target === this.dlg().nativeElement) this.close();
    this.downOnBackdrop = false;
  }

  /** "Lesson · Published v2 · Math · 6 pages", "Unit · 5 lessons · 2 published", "Lesson in “Si Mimi”". */
  kindLine(t: TrashItem): string {
    if (t.kind === 'unit') {
      const live = t.lessons.filter((l) => l.status === 'published').length;
      return `Story unit · ${plural(t.lessons.length, 'lesson')}${live ? ` · ${live} published (they go back to families when restored)` : ''}`;
    }
    const l = t.lessons[0];
    const parts = [t.unitTitle ? `Lesson in “${t.unitTitle}”` : 'Lesson'];
    parts.push(l.archivedAt ? 'From the Archive' : l.status === 'published' ? `Published v${l.version} (goes back to families when restored)` : 'Draft');
    if (l.subject) parts.push(subjectOf(l.subject).childEn);
    parts.push(plural(l.pages.length, 'page'));
    return parts.join(' · ');
  }

  /** "today", "yesterday", "3 days ago". */
  ago(at: string): string {
    const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  }

  restore(t: TrashItem): void {
    this.data.restore(t);
    const live = t.lessons.some((l) => l.status === 'published');
    const archived = t.kind === 'unit' ? this.data.archivedUnits().some((u) => u.id === t.id) : !!t.lessons[0].archivedAt;
    this.said.set(archived ? `“${t.title}” is back in the Archive.` : `“${t.title}” is back in your lessons${live ? ', and goes back to family phones at their next check-in' : ''}.`);
    this.restored.emit(t);
  }

  async deleteForever(t: TrashItem, event: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Delete “${t.title}” forever?`,
      detail:
        t.kind === 'unit'
          ? `The unit and its ${plural(t.lessons.length, 'lesson')} are deleted, with their pictures and recordings.`
          : 'The lesson is deleted, with its pictures and recordings.',
      warning: 'This cannot be undone.',
      action: 'Delete forever',
    });
    if (!ok) return;
    const r = await this.processing.run({
      title: 'Deleting for good',
      detail: t.title,
      from: event,
      quick: true,
      run: async () => {
        await this.data.deleteForever(t);
        await this.data.flush();
      },
      done: { title: 'Deleted for good', detail: t.title },
    });
    if (r.ok) this.said.set(`“${t.title}” was deleted for good.`);
  }

  async emptyAll(event: Event): Promise<void> {
    const list = this.items();
    if (!list.length) return;
    const lessons = list.reduce((n, t) => n + t.lessons.length, 0);
    const ok = await this.confirm.ask({
      title: 'Empty the Trash?',
      detail: `${plural(list.length, 'item')} (${plural(lessons, 'lesson')}) are deleted for good, with their pictures and recordings.`,
      warning: 'This cannot be undone.',
      action: 'Empty Trash',
    });
    if (!ok) return;
    const r = await this.processing.run({
      title: 'Emptying the Trash',
      detail: plural(lessons, 'lesson'),
      from: event,
      steps: [
        { label: `Deleting ${plural(lessons, 'lesson')}`, detail: 'With their pictures and recordings', run: () => this.data.emptyTrash() },
        { label: apiMode ? 'Saving to the Pocket Lessons server' : 'Saving in this browser', run: () => this.data.flush() },
      ],
      done: { title: 'The Trash is empty', detail: `${plural(lessons, 'lesson')} deleted for good` },
    });
    if (r.ok) this.said.set('');
  }
}

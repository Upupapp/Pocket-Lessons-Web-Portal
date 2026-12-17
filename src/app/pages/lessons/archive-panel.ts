import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, output, signal, viewChild } from '@angular/core';
import { DataService, ShelfItem } from '../../core/data.service';
import { plural } from '../../core/models';
import { subjectOf } from '../../core/subjects';
import { ACTION_ICONS, LessonActions } from '../../shared/lesson-actions';

/**
 * The Archive on the Lessons page (AHA, 17 December 2026): lessons and story units put away for as long as the teacher
 * wants, each with Bring back and Move to Trash. The same panel as the Trash (trash-panel.ts).
 */
@Component({
  selector: 'pl-archive-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dlg class="tp" aria-labelledby="ap-title" (cancel)="$event.preventDefault(); close()" (pointerdown)="pressed($event)" (click)="backdrop($event)">
      <section class="panel">
        <header class="head">
          <span class="head-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24"><path [attr.d]="icons.archive" /></svg>
          </span>
          <div class="head-text">
            <h2 id="ap-title">Archive</h2>
            <p class="sub">Lessons you put away, for as long as you want. No family phone has them, and their results stay.</p>
          </div>
          <button type="button" class="x" (click)="close()" aria-label="Close the Archive">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <div class="body">
          <p class="said" role="status">{{ said() }}</p>
          @for (x of items(); track x.kind + x.id) {
            <article class="row">
              <div class="what">
                <strong>{{ x.title }}</strong>
                <span class="kind">{{ kindLine(x) }}</span>
                <span class="when">Archived {{ ago(x.since) }}</span>
              </div>
              <div class="acts">
                <button type="button" class="btn btn-ghost btn-sm" (click)="bringBack(x, $event)">
                  <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
                  Bring back
                </button>
                <button type="button" class="btn btn-sm forever" (click)="toTrash(x)">Move to Trash</button>
              </div>
            </article>
          } @empty {
            <div class="empty">
              <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.archive" /></svg>
              <strong>The Archive is empty</strong>
              <span>Put away a lesson you do not need now with Archive, in its “⋯” menu. It waits here for as long as you want.</span>
            </div>
          }
        </div>
        @if (items().length) {
          <footer class="foot"><span class="count">{{ plural(items().length, 'item') }} in the Archive</span></footer>
        }
      </section>
    </dialog>
  `,
  styleUrl: './shelf.scss',
})
export class ArchivePanel {
  readonly closed = output<void>();
  private readonly data = inject(DataService);
  private readonly actions = inject(LessonActions);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private downOnBackdrop = false;
  readonly items = this.data.archiveItems;
  readonly said = signal('');
  readonly plural = plural;
  readonly icons = ACTION_ICONS;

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

  /** "Story unit · 5 lessons", "Lesson in “Si Mimi” · Math · 6 pages". */
  kindLine(x: ShelfItem): string {
    if (x.kind === 'unit') return `Story unit · ${plural(x.lessons.length, 'lesson')}`;
    const l = x.lessons[0];
    return [x.unitTitle ? `Lesson in “${x.unitTitle}”` : 'Lesson', ...(l.subject ? [subjectOf(l.subject).childEn] : []), plural(l.pages.length, 'page')].join(' · ');
  }

  /** "today", "yesterday", "on 3 November 2026". */
  ago(at: string): string {
    const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
    if (days < 2) return days <= 0 ? 'today' : 'yesterday';
    return days < 30 ? `${days} days ago` : `on ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  }

  async bringBack(x: ShelfItem, event: Event): Promise<void> {
    if (await this.actions.bringBack(x, x.title, event)) this.said.set(`“${x.title}” is back in your lessons, as a draft.`);
  }

  toTrash(x: ShelfItem): void {
    if (x.kind === 'unit') this.data.trashUnit(x.id);
    else this.data.trashLesson(x.id);
    this.said.set(`“${x.title}” is in the Trash now.`);
  }
}

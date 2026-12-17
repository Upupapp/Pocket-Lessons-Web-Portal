import { Injectable, inject } from '@angular/core';
import { Confirm } from '../core/confirm';
import { DataService, LessonOrUnit } from '../core/data.service';
import { Lesson, onPhones, plural } from '../core/models';
import { Processing } from '../core/processing';

/** Line drawings, 24 × 24. */
export const ACTION_ICONS = {
  send: 'M21 3.5 10.5 14M21 3.5l-6.5 17-4-6.5-6.5-4z',
  unpublish: 'M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM9.8 9.8l4.4 4.4M14.2 9.8l-4.4 4.4',
  copy: 'M9 8.5h10a1.5 1.5 0 0 1 1.5 1.5v9.5A1.5 1.5 0 0 1 19 21H9a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 9 8.5zM4.5 15.5h-.2A1.3 1.3 0 0 1 3 14.2V4.8A1.8 1.8 0 0 1 4.8 3h9.4a1.3 1.3 0 0 1 1.3 1.3v.2',
  archive: 'M3 4.5h18v4.2H3zM4.8 8.7V19a1 1 0 0 0 1 1h12.4a1 1 0 0 0 1-1V8.7M9.7 12.5h4.6',
  trash: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5',
};

/** What the "⋯" menu of a lesson or a story unit can ask for (lesson-menu.ts). */
export type LessonAction = 'send' | 'unpublish' | 'copy' | 'archive' | 'trash';

export interface MenuItem {
  id: LessonAction;
  label: string;
  /** A line drawing, 24 × 24. */
  icon: string;
  /** Removing something: shown in red, after a line. */
  danger?: boolean;
}

/**
 * Unpublish, Make a copy and Archive (AHA, 17 December 2026), for one lesson or a whole story unit: the question asked
 * first, the loader and what it says at the end. The Lessons page and the editor use the same ones. "Send to another
 * class" is a pop-up of its own (send-dialog.ts).
 */
@Injectable({ providedIn: 'root' })
export class LessonActions {
  private readonly data = inject(DataService);
  private readonly confirm = inject(Confirm);
  private readonly processing = inject(Processing);

  /** What can be done with it now. */
  menu(what: LessonOrUnit): MenuItem[] {
    const lessons = this.data.lessonsOf(what);
    const items: MenuItem[] = [
      { id: 'send', label: lessons.some((l) => l.status === 'published') ? 'Send to another class' : 'Choose its classes', icon: ACTION_ICONS.send },
      { id: 'unpublish', label: 'Unpublish', icon: ACTION_ICONS.unpublish },
      { id: 'copy', label: 'Make a copy', icon: ACTION_ICONS.copy },
      { id: 'archive', label: 'Archive', icon: ACTION_ICONS.archive },
      { id: 'trash', label: 'Move to Trash', icon: ACTION_ICONS.trash, danger: true },
    ];
    return lessons.some(onPhones) ? items : items.filter((i) => i.id !== 'unpublish');
  }

  name(what: LessonOrUnit): string {
    return (what.kind === 'unit' ? this.data.unit(what.id)?.title : this.data.lesson(what.id)?.title) || 'Untitled lesson';
  }

  /** " leaves the phones of the children in Group A and Group B at their next check-in" (nothing when no phone has it). */
  private leaves(live: Lesson[]): string {
    const classes = this.data.classNames(live.flatMap((l) => l.classIds ?? []));
    return classes ? ` the phones of the children in ${classes} at their next check-in` : '';
  }

  /** Off the family phones, and a draft again. True when it was done. */
  async unpublish(what: LessonOrUnit, from?: Event | Element): Promise<boolean> {
    const name = this.name(what);
    const live = this.data.lessonsOf(what).filter(onPhones);
    const leaves = this.leaves(live);
    const unit = what.kind === 'unit';
    const ok = await this.confirm.ask({
      title: unit ? 'Unpublish this story unit?' : 'Unpublish this lesson?',
      detail: unit
        ? `The ${plural(live.length, 'published lesson')} of “${name}” ${leaves ? `${live.length === 1 ? 'leaves' : 'leave'}${leaves} and ` : ''}${live.length === 1 ? 'goes' : 'go'} back to drafts. What children finished stays. You can publish again at any time.`
        : `“${name}” ${leaves ? `leaves${leaves} and ` : ''}goes back to your drafts. What children finished stays. You can publish it again at any time.`,
      action: 'Unpublish',
      icon: 'alert',
    });
    if (!ok) return false;
    const r = await this.processing.run({
      title: 'Unpublishing',
      detail: name,
      from,
      run: () => this.data.unpublish(what),
      done: { title: `“${name}” is unpublished`, detail: 'It is back in your drafts.' },
    });
    return r.ok;
  }

  /** Into the Archive: off the phones and out of the list. True when it was done. */
  async archive(what: LessonOrUnit, from?: Event | Element): Promise<boolean> {
    const name = this.name(what);
    const lessons = this.data.lessonsOf(what);
    const leaves = this.leaves(lessons.filter(onPhones));
    const ok = await this.confirm.ask({
      title: what.kind === 'unit' ? 'Archive this story unit?' : 'Archive this lesson?',
      detail:
        `“${name}”${what.kind === 'unit' ? ` and its ${plural(lessons.length, 'lesson')} leave` : ' leaves'} your lessons list${leaves ? `, and${leaves}` : ''}. ` +
        `It waits in the Archive for as long as you want${leaves ? ', and what children finished stays' : ''}. You can bring it back at any time, as a draft.`,
      action: 'Archive',
      icon: 'alert',
    });
    if (!ok) return false;
    const r = await this.processing.run({
      title: 'Moving to the Archive',
      detail: name,
      from,
      run: () => this.data.archive(what, true),
      done: { title: `“${name}” is in the Archive`, detail: 'Find it with the Archive button on the Lessons page.' },
    });
    return r.ok;
  }

  /** Out of the Archive, back in the list as a draft. */
  async bringBack(what: LessonOrUnit, name: string, from?: Event | Element): Promise<boolean> {
    const r = await this.processing.run({
      title: 'Bringing it back',
      detail: name,
      from,
      run: () => this.data.archive(what, false),
      done: { title: `“${name}” is back in your lessons`, detail: 'As a draft: publish it again to send it to the family phones.' },
    });
    return r.ok;
  }

  /** A new draft with its own pictures and recordings. Returns the copy, or null when it could not be made. */
  async copy(what: LessonOrUnit, from?: Event | Element): Promise<LessonOrUnit | null> {
    const name = this.name(what);
    let made: (LessonOrUnit & { title: string }) | null = null;
    const r = await this.processing.run({
      title: 'Making a copy',
      detail: name,
      from,
      run: async () => {
        made ??= await this.data.copy(what);
      },
      done: () => ({ title: `“${made?.title}” is ready`, detail: 'A new draft with its own pictures and recordings.' }),
    });
    return r.ok ? made : null;
  }
}

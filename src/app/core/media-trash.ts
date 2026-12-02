import { Injectable } from '@angular/core';
import { media } from './storage';

const KEY = 'pl-media-trash';
/** Enough for any session; older entries go first. */
const MAX_KEPT = 400;

/** A file taken out of a lesson, with the lesson it came from. */
interface Held {
  id: string;
  lesson: string;
}

/**
 * Pictures and recordings taken out of a lesson. While the lesson editor is open they are kept, so Undo can bring
 * them back; when it closes, the ones no lesson uses any more are deleted. Outside the editor they are deleted at
 * once. The list is kept in this browser, so files left behind by a closed tab are cleaned up next time, but only
 * by someone whose lessons include the lesson they came from.
 */
@Injectable({ providedIn: 'root' })
export class MediaTrash {
  private holds = 0;
  private lessonOf: () => string | undefined = () => undefined;
  private held: Held[] = read();

  /** The editor keeps removed files until it lets go (call the function it returns). `lesson`: the lesson open now. */
  hold(lesson: () => string | undefined): () => void {
    this.holds++;
    this.lessonOf = lesson;
    let done = false;
    return () => {
      if (done) return;
      done = true;
      this.holds--;
      if (!this.holds) this.lessonOf = () => undefined;
    };
  }

  /** A file the lesson no longer uses. */
  async drop(id: string | undefined): Promise<void> {
    if (!id) return;
    if (this.holds > 0) {
      this.held.push({ id, lesson: this.lessonOf() ?? '' });
      write(this.held);
      return;
    }
    await media.delete(id).catch(() => undefined);
  }

  /**
   * Deletes the kept files nothing uses now.
   * `inLessons`: every file the teacher's lessons use. `waiting`: files to keep for now (the copied page).
   * `known`: the teacher's lessons; files from other lessons (another account on this browser) are left alone.
   */
  async purge(inLessons: Set<string>, waiting: Set<string>, known: Set<string>): Promise<void> {
    const keep: Held[] = [];
    const gone: string[] = [];
    for (const h of this.held) {
      if (inLessons.has(h.id)) continue; // back in a lesson (Undo): nothing to delete
      if (waiting.has(h.id) || !known.has(h.lesson)) keep.push(h);
      else gone.push(h.id);
    }
    this.held = keep.slice(-MAX_KEPT);
    write(this.held);
    for (const id of new Set(gone)) await media.delete(id).catch(() => undefined);
  }
}

function read(): Held[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.filter((x): x is Held => !!x && typeof x.id === 'string' && typeof x.lesson === 'string');
  } catch {
    return [];
  }
}

function write(list: Held[]): void {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the files are kept */
  }
}

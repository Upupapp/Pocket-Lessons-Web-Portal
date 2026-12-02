import { pageMediaIds } from './math-builder';
import { LessonPage, uid } from './models';

const KEY = 'pl-page-clipboard';

/** A page copied with Ctrl+C or Ctrl+X, kept in this browser so it can be pasted into any lesson. */
export interface ClipPage {
  page: LessonPage;
  /** The lesson it was copied from. */
  from: string;
}

export function readClip(): ClipPage | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as ClipPage | null;
    return c && c.page && typeof c.page.id === 'string' ? c : null;
  } catch {
    return null;
  }
}

/** False when this browser cannot keep it (storage blocked or full). */
export function writeClip(page: LessonPage, from: string): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ page, from } satisfies ClipPage));
    return true;
  } catch {
    return false;
  }
}

/** The pictures and recordings the copied page uses (they are kept while it waits to be pasted). */
export function clipMediaIds(): string[] {
  const c = readClip();
  return c ? pageMediaIds(c.page) : [];
}

type Voiced = { audioId?: string; audioBytes?: number; audioSeconds?: number };

/**
 * A pasted page: a new page id, and its picture and recordings under the new names in `renamed` (old → new), since
 * every page keeps its own files (deleting one copy never breaks the other). A file that could not be copied is left
 * out, with what belongs to it (the word timing goes with the recording).
 */
export function pastedPage(page: LessonPage, renamed: Record<string, string>): LessonPage {
  const copy = structuredClone(page);
  copy.id = uid('pg');
  const swap = (x: Voiced): boolean => {
    if (!x.audioId) return true;
    const n = renamed[x.audioId];
    if (n) {
      x.audioId = n;
      return true;
    }
    delete x.audioId;
    delete x.audioBytes;
    delete x.audioSeconds;
    return false;
  };
  if (!swap(copy)) {
    delete copy.timings;
    delete copy.voice;
  }
  if (copy.pictureId) {
    const n = renamed[copy.pictureId];
    if (n) copy.pictureId = n;
    else {
      delete copy.pictureId;
      delete copy.pictureBytes;
    }
  }
  for (const b of copy.blocks ?? []) if (b.type === 'set') b.items.forEach(swap);
  return copy;
}

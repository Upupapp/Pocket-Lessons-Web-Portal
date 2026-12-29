import { questionHolders } from './lesson-files';
import { pageMediaIds } from './math-builder';
import { Activity, Lesson, LessonPage, uid } from './models';
import { media } from './storage';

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

/** Copies of these files under new names (old → new). One that cannot be found is not in the answer. */
export async function copyFiles(ids: string[]): Promise<Record<string, string>> {
  const renamed: Record<string, string> = {};
  for (const id of new Set(ids)) {
    const blob = await media.get(id);
    if (!blob) continue;
    const copy = uid(id.startsWith('img') ? 'img' : 'aud');
    await media.put(copy, blob);
    renamed[id] = copy;
  }
  return renamed;
}

type Voiced = { audioId?: string; audioBytes?: number; audioSeconds?: number };
type Pictured = { pictureId?: string; pictureBytes?: number };

/** Its recording under the new name; false when there is no copy of it (it is then left out). */
function ownAudio(x: Voiced, renamed: Record<string, string>): boolean {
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
}

function ownPicture(x: Pictured, renamed: Record<string, string>): void {
  if (!x.pictureId) return;
  const n = renamed[x.pictureId];
  if (n) x.pictureId = n;
  else {
    delete x.pictureId;
    delete x.pictureBytes;
  }
}

/** A question copied: a new id, and its own files on it, its choices and its pairs. */
function ownQuestion(a: Activity, renamed: Record<string, string>): void {
  a.id = uid('act');
  for (const x of questionHolders(a)) {
    ownAudio(x, renamed);
    ownPicture(x, renamed);
  }
}

/**
 * A pasted page: a new page id, and its picture and recordings under the new names in `renamed` (old → new), since
 * every page keeps its own files (deleting one copy never breaks the other). A file that could not be copied is left
 * out, with what belongs to it (the word timing goes with the recording). A page published without sound stays one.
 */
export function pastedPage(page: LessonPage, renamed: Record<string, string>): LessonPage {
  const copy = structuredClone(page);
  copy.id = uid('pg');
  if (!ownAudio(copy, renamed)) {
    delete copy.timings;
    if (copy.voice !== 'none') delete copy.voice;
  }
  ownPicture(copy, renamed);
  for (const b of copy.blocks ?? []) {
    if (b.type === 'terms') b.items.forEach((it) => ownAudio(it, renamed));
    if (b.type !== 'set') continue;
    for (const it of b.items) {
      ownAudio(it, renamed);
      if (it.q) ownQuestion(it.q, renamed);
    }
  }
  return copy;
}

/** A whole lesson copied the same way: new ids for the lesson, its pages and its questions, and its own files. */
export function copiedLesson(lesson: Lesson, renamed: Record<string, string>): Lesson {
  const copy = structuredClone(lesson);
  for (const a of copy.activities) ownQuestion(a, renamed);
  return { ...copy, id: uid('lsn'), pages: lesson.pages.map((p) => pastedPage(p, renamed)) };
}

import type { Activity, Block, Lesson, LessonPage } from './models';

/**
 * The pictures and recordings of a lesson, wherever it keeps them: on its pages, on the questions and word cards inside
 * them, and on its questions, their choices and their pairs. Keep in step with the server (teaching/pack-checks.ts).
 */
export interface LessonFile {
  id: string;
  bytes: number;
}

interface Holder {
  audioId?: string;
  audioBytes?: number;
  pictureId?: string;
  pictureBytes?: number;
}

const of = (...holders: Holder[]): LessonFile[] =>
  holders.flatMap((x) => [...(x.audioId ? [{ id: x.audioId, bytes: x.audioBytes ?? 0 }] : []), ...(x.pictureId ? [{ id: x.pictureId, bytes: x.pictureBytes ?? 0 }] : [])]);

/** Everything on a question that can have a file: the question itself, its choices and its pairs. */
export const questionHolders = (a: Activity): Holder[] => [a, ...(a.choiceMedia ?? []), ...(a.pairs ?? [])];

export const questionFiles = (a: Activity): LessonFile[] => of(...questionHolders(a));

export function blockFiles(b: Block): LessonFile[] {
  if (b.type === 'terms') return of(...b.items);
  if (b.type === 'set') return b.items.flatMap((it) => [...of(it), ...(it.q ? questionFiles(it.q) : [])]);
  return [];
}

export const pageFiles = (page: LessonPage): LessonFile[] => [...of(page), ...(page.blocks ?? []).flatMap(blockFiles)];

export const lessonFiles = (l: Pick<Lesson, 'pages' | 'activities'>): LessonFile[] => [...l.pages.flatMap(pageFiles), ...l.activities.flatMap(questionFiles)];

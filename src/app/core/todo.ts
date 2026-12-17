import { LessonPage } from './models';

/**
 * The lesson's To-Do List and the parts it names, as on the phone (lib/data/play_lesson.dart LessonTodo). AHA's
 * checklist lists the parts of the lesson ("Magic Word", "Bata Break", …). When some of its lines name parts of the
 * lesson, the list follows the lesson: each part's card shows it, with the part just finished ready to tick. A line in
 * the teacher's own words ("Kwento Time: Makinig sa kuwento") can be given its part (`parts`).
 */

/**
 * A name as the To-Do List and the parts are matched: what comes before a colon ("#OOTD: Output of the Day" is
 * "#OOTD"), in small letters, letters and digits only, without a plural "s" ("Magic Words" is "Magic Word").
 */
export function todoKey(name: string | null | undefined): string {
  const key = (name ?? '').split(':')[0].toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return key.length > 1 && key.endsWith('s') ? key.slice(0, -1) : key;
}

/**
 * The part each line of a To-Do List belongs to, as the teacher sees and changes it: the one they chose, or the one the
 * line names. '' for a line that belongs to none.
 */
export function todoParts(list: { items: string[]; parts?: string[] }, sections: string[]): string[] {
  const by = new Map(sections.map((s) => [todoKey(s), s]));
  return list.items.map((line, i) => by.get(todoKey(list.parts ? list.parts[i] : line)) ?? '');
}

export interface LessonTodo {
  /** Its page (an index into the pages given), that page's id, and its place among the page's blocks. */
  page: number;
  pageId: string;
  block: number;
  /** The list's heading, if the teacher gave it one. */
  title?: string;
  lines: string[];
  /** Some line names a part of the lesson. */
  followsParts: boolean;
  /** The lines naming the part `section`. */
  linesNaming(section: string | null | undefined): number[];
}

/** The first To-Do List in `pages` with at least one line, matched against the lesson's part `sections`. */
export function lessonTodo(pages: LessonPage[], sections: (string | null | undefined)[]): LessonTodo | null {
  for (let p = 0; p < pages.length; p++) {
    const blocks = pages[p].blocks ?? [];
    for (let b = 0; b < blocks.length; b++) {
      const block = blocks[b];
      if (block.type !== 'route' || !block.items.length) continue;
      const keys = block.items.map((line, i) => todoKey(block.parts ? block.parts[i] : line));
      const parts = new Set(sections.map(todoKey).filter(Boolean));
      return {
        page: p,
        pageId: pages[p].id,
        block: b,
        title: block.title?.trim() || undefined,
        lines: block.items,
        followsParts: keys.some((k) => !!k && parts.has(k)),
        linesNaming: (section) => {
          const k = todoKey(section);
          return k ? keys.flatMap((x, i) => (x === k ? [i] : [])) : [];
        },
      };
    }
  }
  return null;
}

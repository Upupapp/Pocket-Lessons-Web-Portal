import { SECTIONS } from './math-import';
import { mathStarter, newPage } from './math-builder';
import { partName } from './lesson-parts';
import { LessonPage } from './models';
import type { SubjectKey } from './subjects';

/**
 * One kind of lesson for everything (27–28 Nov 2026): a lesson is parts the teacher names, holding pages. A new
 * lesson starts from a template, and everything in it can be renamed, moved or removed.
 */

export type TemplateKey = 'blank' | 'aha' | 'story';

export const TEMPLATES: { key: TemplateKey; title: string; detail: string }[] = [
  { key: 'blank', title: 'Empty lesson', detail: 'Nothing in it yet. Add parts, pages and activities from the ribbon, in any order.' },
  {
    key: 'aha',
    title: 'AHA lesson routine',
    detail: 'The 7 parts of AHA’s routine, already named: Gawain Checklist, Magic Word, Bata Break, Kwentalakayan, #OOTD, Pabaong Ensayo and Hugot of the Day. Remove the parts you don’t need.',
  },
  { key: 'story', title: 'Story lesson', detail: 'A part called Kuwento with three reading pages for a short story, each with its picture and your voice.' },
];

/** The templates in the order that suits the subject: for Math, AHA's numeracy routine comes first. */
export function templatesFor(subject: SubjectKey | null | undefined): typeof TEMPLATES {
  if (subject !== 'math') return TEMPLATES;
  return [...TEMPLATES.filter((t) => t.key === 'aha'), ...TEMPLATES.filter((t) => t.key !== 'aha')];
}

/** The pages and part notes a template starts with (an empty lesson has none). */
export function templateLesson(key: TemplateKey): { pages: LessonPage[]; partNotes?: Record<string, string> } {
  if (key === 'aha') {
    const partNotes: Record<string, string> = {};
    for (const s of SECTIONS) partNotes[s] = partName(s).fil;
    return { pages: mathStarter(SECTIONS), partNotes };
  }
  if (key === 'story') {
    return { pages: [1, 2, 3].map(() => newPage('reading', 'Kuwento')), partNotes: { Kuwento: 'Basahin natin ang kuwento.' } };
  }
  return { pages: [] };
}

/** The line under a part's name on the child's card: the teacher's note, AHA's own line for its parts, or none. */
export function partNote(section: string | null | undefined, notes: Record<string, string> | undefined): string {
  const s = section?.trim();
  if (!s) return '';
  if (notes && s in notes) return notes[s];
  return partName(s).description === 'Lesson Part' ? '' : partName(s).fil;
}

/** A part's pages get a new name (and its note moves with it). */
export function renamePart(
  pages: LessonPage[],
  notes: Record<string, string> | undefined,
  from: string | null,
  range: [number, number],
  to: string,
  note: string,
): { pages: LessonPage[]; partNotes: Record<string, string> | undefined } {
  const name = to.trim();
  const next = pages.map((p, i) => (i >= range[0] && i <= range[1] ? { ...p, section: name || undefined } : p));
  const out = { ...(notes ?? {}) };
  // The old name keeps its note only while other pages still use it.
  if (from && from !== name && !next.some((p) => p.section?.trim() === from)) delete out[from];
  if (name) {
    if (note.trim()) out[name] = note.trim();
    else delete out[name];
  }
  return { pages: next, partNotes: Object.keys(out).length ? out : undefined };
}

/** Moves a whole part (its pages, in order) one place up or down among the parts. */
export function movePartPages(pages: LessonPage[], parts: { from: number; to: number }[], index: number, delta: -1 | 1): LessonPage[] {
  const other = index + delta;
  if (other < 0 || other >= parts.length) return pages;
  const [a, b] = delta < 0 ? [parts[other], parts[index]] : [parts[index], parts[other]];
  return [...pages.slice(0, a.from), ...pages.slice(b.from, b.to + 1), ...pages.slice(a.from, a.to + 1), ...pages.slice(b.to + 1)];
}

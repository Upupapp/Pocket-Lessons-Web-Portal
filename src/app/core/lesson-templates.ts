import { ENGLISH_SECTIONS, SECTIONS } from './math-import';
import { mathStarter, newPage } from './math-builder';
import { partName } from './lesson-parts';
import { LessonPage } from './models';
import type { SubjectKey } from './subjects';

/**
 * One kind of lesson for everything (27–28 Nov 2026): a lesson is parts the teacher names, holding pages. A new
 * lesson starts from a template, and everything in it can be renamed, moved or removed.
 */

export type TemplateKey = 'blank' | 'aha' | 'aha-en' | 'story';

/** AHA's routine comes first and is the one chosen (AHA's answer to Q36). */
export const TEMPLATES: { key: TemplateKey; title: string; detail: string }[] = [
  {
    key: 'aha',
    title: 'AHA Lesson Routine',
    detail: 'The 7 parts of AHA’s routine, already named: Gawain Checklist, Magic Word, Bata Break, Kwentalakayan, #OOTD, Pabaong Ensayo and Hugot of the Day. Remove the parts you don’t need.',
  },
  {
    key: 'aha-en',
    title: 'AHA Lesson Routine, English names',
    detail: 'The same 7 parts with AHA’s English names for English and Math: Check List, Magic Word, Bata Break, Story Discussion, Challenge, Exit Ticket and Affirmation.',
  },
  { key: 'story', title: 'Story lesson', detail: 'A part called Kuwento with three reading pages for a short story, each with its picture and your voice.' },
  { key: 'blank', title: 'Empty lesson', detail: 'Nothing in it yet. Add parts, pages and activities from the ribbon, in any order.' },
];

/** AHA's routine template, with the Filipino or the English part names. */
export const isRoutineTemplate = (key: TemplateKey) => key === 'aha' || key === 'aha-en';

/**
 * The templates, AHA Lesson Routine first for every subject (AHA's answer to Q36). English and Math lessons start with
 * AHA's English part names (Q31), and the Filipino names stay next to them; other subjects keep the Filipino names.
 */
export function templatesFor(subject?: SubjectKey | null): typeof TEMPLATES {
  const by = (k: TemplateKey) => TEMPLATES.find((t) => t.key === k)!;
  if (subject === 'english' || subject === 'math') return [by('aha-en'), by('aha'), by('story'), by('blank')];
  return TEMPLATES.filter((t) => t.key !== 'aha-en');
}

/** The pages and part notes a template starts with (an empty lesson has none). */
export function templateLesson(key: TemplateKey): { pages: LessonPage[]; partNotes?: Record<string, string> } {
  if (key === 'aha') {
    const partNotes: Record<string, string> = {};
    for (const s of SECTIONS) partNotes[s] = partName(s).fil;
    return { pages: mathStarter(SECTIONS), partNotes };
  }
  if (key === 'aha-en') {
    // English lessons show English on the phone (Q30), so the line under each part's name is in English too.
    const partNotes: Record<string, string> = {};
    for (const s of SECTIONS) partNotes[ENGLISH_SECTIONS[s]] = partName(s).description;
    return { pages: mathStarter(SECTIONS, true), partNotes };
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

/** A part's pages get a new name (its note moves with it, and the To-Do List's line for it follows). */
export function renamePart(
  pages: LessonPage[],
  notes: Record<string, string> | undefined,
  from: string | null,
  range: [number, number],
  to: string,
  note: string,
): { pages: LessonPage[]; partNotes: Record<string, string> | undefined } {
  const name = to.trim();
  let next = pages.map((p, i) => (i >= range[0] && i <= range[1] ? { ...p, section: name || undefined } : p));
  const out = { ...(notes ?? {}) };
  // The old name keeps its note only while other pages still use it.
  if (from && from !== name && !next.some((p) => p.section?.trim() === from)) {
    delete out[from];
    next = next.map((p) =>
      p.blocks?.some((b) => b.type === 'route' && b.parts?.includes(from))
        ? { ...p, blocks: p.blocks.map((b) => (b.type === 'route' && b.parts ? { ...b, parts: b.parts.map((x) => (x === from ? name : x)) } : b)) }
        : p,
    );
  }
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

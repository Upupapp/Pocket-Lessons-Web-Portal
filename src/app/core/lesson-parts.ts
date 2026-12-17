import { ANSWER_TYPES, blocksText } from './math-import';
import { AffirmBlock, AnswerType, LessonPage, SetBlock, SetKind } from './models';
import { questionTypeLabel } from './boards';
import { questionsOf } from './child-tasks';
import { kindInfo } from './number-activities';

/**
 * The parts of a lesson for teachers: pages built from an AHA worksheet carry the part of AHA's routine they come
 * from ("Magic Word", "Kwentalakayan", …). The editor groups them under that part's formal name, labels each page by
 * what the child sees, and lets the teacher preview a part, a page or an activity on its own.
 */

/** Line icons (24 × 24, drawn with a 1.8 stroke) for each part of the routine. */
const ICONS = {
  checklist:
    'M9 3.5h6a1 1 0 0 1 1 1V6H8V4.5a1 1 0 0 1 1-1zM8 5H6.5A1.5 1.5 0 0 0 5 6.5v13A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 17.5 5H16M8.5 11.5l1.6 1.6 3.4-3.4M8.5 16.5l1.6 1.6 3.4-3.4',
  words: 'M4 20.5 14.5 10M13 4.5v3M11.5 6h3M18.5 9v2.5M17.25 10.25h2.5M17 3.5v1.6M16.2 4.3h1.6M12.5 12l1.5 1.5',
  story: 'M3 6.5C5.5 5 8.5 5 12 7c3.5-2 6.5-2 9-.5V19c-2.5-1.5-5.5-1.5-9 .5-3.5-2-6.5-2-9-.5zM12 7v12.5',
  discuss: 'M4 4.5h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-3.5 3v-3H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zM18.5 8.5h.5a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-1v2.5L15 17.5h-3',
  output: 'M4 20h4L18.5 9.5a2.12 2.12 0 0 0-3-3L5 17zM14 8l3 3',
  practice: 'M6 9.5a2.5 2.5 0 0 1 2.5-2.5h7A2.5 2.5 0 0 1 18 9.5V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM9 7V5.5a3 3 0 0 1 6 0V7M9.5 13.5h5',
  reflect: 'M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z',
  feeling: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM8.4 14a4.4 4.4 0 0 0 7.2 0M9 9.4v.6M15 9.4v.6',
  other: 'M12 3.5l8.5 4.3L12 12 3.5 7.8zM3.5 12.2 12 16.5l8.5-4.3M3.5 16.2 12 20.5l8.5-4.3',
};

interface PartName {
  title: string;
  description: string;
  /** The description on the child's part opening card (Filipino drafts, for AHA to check). */
  fil: string;
  icon: string;
}

/** The first part of AHA's lesson format (its document of 17 December 2026), before the parts of the lesson routine. */
export const CHECK_IN_PART = 'Emotional Well Being Check-in';

/** AHA's lesson routine, in order: each part's own name and a formal description of what it is for. */
const PART_NAMES: Record<string, PartName> = {
  [CHECK_IN_PART]: { title: CHECK_IN_PART, description: 'How the Child Feels', fil: 'Kumustahan', icon: ICONS.feeling },
  'Gawain Checklist': { title: 'Gawain Checklist', description: 'Lesson Goals and To-Do List', fil: 'Mga Layunin at Gagawin', icon: ICONS.checklist },
  'Magic Word': { title: 'Magic Word', description: 'New Words and Meanings', fil: 'Mga Bagong Salita at Kahulugan', icon: ICONS.words },
  'Bata Break': { title: 'Bata Break', description: 'Story and Warm-up Activity', fil: 'Kuwento at Panimulang Gawain', icon: ICONS.story },
  Kwentalakayan: { title: 'Kwentalakayan', description: 'Lesson Discussion', fil: 'Talakayan ng Aralin', icon: ICONS.discuss },
  '#OOTD': { title: '#OOTD: Output of the Day', description: 'Main Activity', fil: 'Pangunahing Gawain', icon: ICONS.output },
  'Pabaong Ensayo': { title: 'Pabaong Ensayo', description: 'Practice Activity', fil: 'Pagsasanay', icon: ICONS.practice },
  'Hugot of the Day': { title: 'Hugot of the Day', description: 'Reflection', fil: 'Pagninilay', icon: ICONS.reflect },
  // AHA's English names for the same parts, for English and Math lessons (Q31).
  'Check List': { title: 'Check List', description: 'Lesson Goals and To-Do List', fil: 'Mga Layunin at Gagawin', icon: ICONS.checklist },
  'Story Discussion': { title: 'Story Discussion', description: 'Lesson Discussion', fil: 'Talakayan ng Aralin', icon: ICONS.discuss },
  Challenge: { title: 'Challenge', description: 'Main Activity', fil: 'Pangunahing Gawain', icon: ICONS.output },
  'Exit Ticket': { title: 'Exit Ticket', description: 'Practice Activity', fil: 'Pagsasanay', icon: ICONS.practice },
  Affirmation: { title: 'Affirmation', description: 'Reflection', fil: 'Pagninilay', icon: ICONS.reflect },
};

export function partName(section: string | null | undefined): PartName {
  const s = section?.trim();
  if (!s) return { title: 'Other Pages', description: 'Pages added outside the lesson routine', fil: 'Iba pang Pahina', icon: ICONS.other };
  return PART_NAMES[s] ?? { title: s, description: 'Lesson Part', fil: 'Bahagi ng Aralin', icon: ICONS.other };
}

/** One part of a lesson: a run of pages from the same part of the routine. Page numbers are 0-based and inclusive. */
export interface LessonPart extends PartName {
  section: string | null;
  from: number;
  to: number;
  pages: number;
  /** Numbered-activity questions in this part. */
  questions: number;
}

/** Whether the lesson's pages carry parts of the routine (lessons made from an AHA worksheet). */
export function hasParts(pages: LessonPage[]): boolean {
  return pages.some((p) => !!p.section?.trim());
}

/** The lesson's parts in page order: pages next to each other from the same part of the routine form one part. */
export function lessonParts(pages: LessonPage[]): LessonPart[] {
  const parts: LessonPart[] = [];
  pages.forEach((p, i) => {
    const section = p.section?.trim() || null;
    const last = parts[parts.length - 1];
    const questions = setOf(p)?.items.length ?? 0;
    if (last && last.section === section) {
      last.to = i;
      last.pages++;
      last.questions += questions;
      return;
    }
    parts.push({ ...partName(section), section, from: i, to: i, pages: 1, questions });
  });
  return parts;
}

/** What the child sees on a page, for its label in the editor. */
export type PageKind = 'reading' | 'song' | 'text' | 'route' | 'terms' | 'bullets' | 'steps' | 'numbers' | 'examples' | 'activity' | 'affirm';

export const PAGE_KIND_LABEL: Record<PageKind, string> = {
  reading: 'Reading Page',
  song: 'Sing-Along Page',
  text: 'Text Page',
  route: 'To-Do List',
  terms: 'Word Cards',
  bullets: 'Key Points',
  steps: 'Step-by-Step',
  numbers: 'Number Cards',
  examples: 'Worked Examples',
  activity: 'Activity',
  affirm: 'Affirmation',
};

/**
 * A reading page: words, a picture and the teacher's voice, the words lighting up as they are read. Only reading
 * pages take the lesson's display style (Pad Paper, Storybook, Focus Card); a page built from blocks keeps its own
 * look. The same rule on the phone (child_blocks.dart) and the server (src/teaching/pack-checks.ts).
 */
export function isReadingPage(page: LessonPage): boolean {
  return !page.blocks?.length;
}

/**
 * A Sing-Along Page: a reading page that holds a song (its verses, the Chorus again after each verse below it). It needs
 * the teacher's voice like a reading page, but it shows verse by verse, not in the lesson's display style.
 */
export function isSongPage(page: LessonPage): boolean {
  return isReadingPage(page) && !!page.song;
}

/** A reading page the lesson's display style applies to (not a song). */
export function takesDisplayStyle(page: LessonPage): boolean {
  return isReadingPage(page) && !page.song;
}

/**
 * Pages that need the teacher's recorded voice: reading pages, where the child reads along as each word lights up.
 * Lists, cards, steps and activities don't (Hear and Find and Word Problems have a recording per question instead).
 * Keep in step with the server (src/teaching/pack-checks.ts).
 */
export function needsVoice(page: LessonPage): boolean {
  return isReadingPage(page);
}

/** A Text Page: built only of Text blocks. Words on pad-paper lines, without a picture, a recording or the display style. */
export function isTextPage(page: LessonPage): boolean {
  const blocks = page.blocks ?? [];
  return blocks.length > 0 && blocks.every((b) => b.type === 'text');
}

/** A Text Page made a reading page: the same words (its paragraphs one after another). Other pages stay as they are. */
export function asReadingPage(page: LessonPage): LessonPage {
  if (!isTextPage(page)) return page;
  const { blocks, ...rest } = page;
  return { ...rest, text: blocksText(blocks!) };
}

/** The numbered activity on a page, if it has one. */
export function setOf(page: LessonPage): SetBlock | null {
  return (page.blocks ?? []).find((b): b is SetBlock => b.type === 'set') ?? null;
}

/** The Affirmation on a page, if it is an Affirmation page (it is always on a page of its own). */
export function affirmOf(page: LessonPage): AffirmBlock | null {
  return (page.blocks ?? []).find((b): b is AffirmBlock => b.type === 'affirm') ?? null;
}

/**
 * A page is named after the most telling thing on it: no blocks is a reading page; otherwise an activity first, then
 * an Affirmation, then a list, else (only Text blocks) a Text Page. The name follows how the phone shows the page.
 */
export function pageKind(page: LessonPage): PageKind {
  const blocks = page.blocks ?? [];
  if (!blocks.length) return page.song ? 'song' : 'reading';
  if (blocks.some((b) => b.type === 'set')) return 'activity';
  if (blocks.some((b) => b.type === 'affirm')) return 'affirm';
  for (const kind of ['steps', 'numbers', 'examples', 'terms', 'bullets', 'route'] as const) {
    if (blocks.some((b) => b.type === kind)) return kind;
  }
  return 'text';
}

export function answerTypeLabel(type: AnswerType): string {
  return ANSWER_TYPES.find((a) => a.key === type)?.label ?? type;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What an activity counts: "3 statements", "8 lines", "5 questions". */
const ITEMS: Partial<Record<SetKind, [string, string]>> = { rating: ['statement', 'statements'], role: ['line', 'lines'], speak: ['thing to say', 'things to say'] };

/** The detail beside a page's label: "10 questions · Word tiles", "4 steps", "38 words". */
export function pageDetail(page: LessonPage): string {
  const kind = pageKind(page);
  const blocks = page.blocks ?? [];
  const items = (type: string) => blocks.reduce((n, b) => n + (b.type === type && 'items' in b ? b.items.length : 0), 0);
  switch (kind) {
    case 'activity': {
      // A number activity is named by its kind; Quick Practice by how the child answers.
      const s = setOf(page)!;
      const types = [...new Set(questionsOf(s).map((q) => questionTypeLabel(q.kind)))];
      const how = types.length ? (types.length === 1 ? types[0] : 'Mixed types') : s.kind && s.kind !== 'practice' ? kindInfo(s.kind).label : answerTypeLabel(s.answer);
      return `${count(s.items.length, ...(ITEMS[s.kind ?? 'practice'] ?? (['question', 'questions'] as [string, string])))} · ${how}`;
    }
    case 'steps':
      return count(items('steps'), 'step', 'steps');
    case 'numbers':
      return count(items('numbers'), 'number', 'numbers');
    case 'examples':
      return count(items('examples'), 'example', 'examples');
    case 'terms':
      return count(items('terms'), 'word', 'words');
    case 'bullets':
      return count(items('bullets'), 'point', 'points');
    case 'route':
      return count(items('route'), 'item', 'items');
    case 'affirm': {
      // Its heading, else how long the message is.
      const a = affirmOf(page)!;
      const words = a.text.split(/\s+/).filter(Boolean).length;
      return a.title?.trim() ? `“${a.title.trim()}”` : words ? count(words, 'word', 'words') : 'No words yet';
    }
    case 'song': {
      const verses = page.song?.verses ?? [];
      const sung = verses.filter((v) => !v.koro && v.lines.some((l) => l.trim())).length;
      const koro = verses.some((v) => v.koro && v.lines.some((l) => l.trim()));
      return sung || koro ? `${count(sung, 'verse', 'verses')}${koro ? ' · Chorus' : ''}` : 'No words yet';
    }
    default: {
      const words = page.text.split(/\s+/).filter(Boolean).length;
      return words ? count(words, 'word', 'words') : 'No words yet';
    }
  }
}

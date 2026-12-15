import { SECTIONS, SectionName, routineSection, sectionLabel, usesEnglishNames } from './math-import';
import { partName } from './lesson-parts';
import { Block, BlockType, LessonPage, uid } from './models';
import { emptySong } from './song';

/**
 * Building a Math lesson by hand (not from a worksheet file): the parts of AHA's lesson routine, each with a first
 * page to fill in, and the kinds of page and block a teacher can add. The phone already shows every block.
 */

/**
 * Each kind of block: its icon, name and what it holds, and what the child does with it on the phone (shown under the
 * block in the editor as "On the phone: …", and in the preview's notes). The phone and the preview behave the same
 * way (lib/screens/child_blocks.dart, shared/child-page.ts).
 */
export const BLOCK_INFO: Record<BlockType, { icon: string; label: string; hint: string; phone: string }> = {
  text: { icon: '¶', label: 'Text', hint: 'On pad-paper lines', phone: 'words on pad-paper lines, to read. There is nothing to tap.' },
  route: {
    icon: '☑',
    label: 'To-Do List',
    hint: 'The parts of the lesson, in order',
    phone: 'the child ticks each line. When a part of the lesson ends, the next part’s card shows the list so the child can tick the part just finished.',
  },
  terms: {
    icon: 'Aa',
    label: 'Word Cards',
    hint: 'A word and its meaning on each card',
    phone: 'each card shows its word; the child taps it to turn it over and see the meaning.',
  },
  bullets: {
    icon: '•',
    label: 'Key Points',
    hint: 'Short points, one card each',
    phone: 'the point to read next is lit; the child taps it once read, and the light moves on to the next point.',
  },
  steps: {
    icon: '1.',
    label: 'Step-by-Step',
    hint: 'One step at a time on a path',
    phone: 'one step at a time; the child taps Susunod or a step’s circle, or swipes the step.',
  },
  numbers: { icon: '12', label: 'Number Cards', hint: 'A number and its name: 40 · forty', phone: 'the child taps a card to light it up.' },
  examples: {
    icon: '→',
    label: 'Worked Examples',
    hint: 'A number and its word form',
    phone: 'the first example is shown in full; the child taps each of the others to see its answer.',
  },
  set: { icon: '✎', label: 'Activity', hint: 'Numbered questions, checked on the phone against your key', phone: '' },
  affirm: {
    icon: '★',
    label: 'Affirmation',
    hint: 'Your words of encouragement, on a page of their own',
    phone:
      'your heading and message in a speech bubble from the guide, in the middle of the screen, in the colours and 3D pictures of the lesson’s subject. The child reads it and taps TULOY.',
  },
};

/** The order blocks are offered in on a page (an Affirmation is not: it goes on a page of its own, from the ribbon). */
export const BLOCK_TYPES: BlockType[] = ['text', 'terms', 'bullets', 'steps', 'numbers', 'examples', 'route', 'set'];

/**
 * The kinds of page a teacher can add to a part. "reading" is a plain page: words, a picture and the teacher's voice;
 * "song" is a Sing-Along Page (a reading page that holds a song, see core/song.ts).
 */
export type PageTemplate = 'reading' | 'song' | Exclude<BlockType, 'route'>;

export const PAGE_TEMPLATES: { key: PageTemplate; label: string; hint: string }[] = [
  { key: 'reading', label: 'Reading Page', hint: 'Words to read, a picture and your voice' },
  { key: 'song', label: 'Sing-Along Page', hint: 'A song the child sings along with your voice, verse by verse' },
  { key: 'terms', label: BLOCK_INFO.terms.label, hint: BLOCK_INFO.terms.hint },
  { key: 'bullets', label: BLOCK_INFO.bullets.label, hint: BLOCK_INFO.bullets.hint },
  { key: 'steps', label: BLOCK_INFO.steps.label, hint: BLOCK_INFO.steps.hint },
  { key: 'numbers', label: BLOCK_INFO.numbers.label, hint: BLOCK_INFO.numbers.hint },
  { key: 'examples', label: BLOCK_INFO.examples.label, hint: BLOCK_INFO.examples.hint },
  { key: 'text', label: 'Text Page', hint: 'Words on pad-paper lines, no picture' },
  { key: 'set', label: BLOCK_INFO.set.label, hint: BLOCK_INFO.set.hint },
];

/** The most blocks a page can hold (the server's limit). */
export const MAX_BLOCKS = 12;

/** The lists that carry a heading of their own (shown above their cards, on one line). */
export const HEADED_BLOCKS: readonly BlockType[] = ['terms', 'bullets', 'steps', 'numbers', 'examples', 'route'];

/**
 * A Text block that is really a title: one short line (up to 5 words, no full stop) right above a list whose
 * heading is still empty. That list is returned; the editor offers to make the line its heading.
 */
export function headingTarget(blocks: Block[], k: number): Block | null {
  const b = blocks[k];
  const next = blocks[k + 1];
  if (b?.type !== 'text' || !next || !HEADED_BLOCKS.includes(next.type)) return null;
  const t = b.text.trim();
  if (!t || /\n/.test(t) || t.length > 48 || t.split(/\s+/).length > 5 || /[.!?…]$/.test(t)) return null;
  if ('title' in next && next.title?.trim()) return null;
  return next;
}

/** The title moves into the list below it as its heading, and the Text block goes. */
export function moveIntoHeading(blocks: Block[], k: number): Block[] {
  const next = headingTarget(blocks, k);
  const b = blocks[k];
  if (!next || b?.type !== 'text') return blocks;
  const title = b.text.trim();
  return blocks.flatMap((x, i) => (i === k ? [] : i === k + 1 ? [{ ...next, title } as Block] : [x]));
}

/** An empty block of a kind, ready to fill in. An activity starts with three numbered questions. */
export function emptyBlock(type: BlockType, title = ''): Block {
  switch (type) {
    case 'text':
      return { type, text: '' };
    case 'route':
      return { type, items: [''] };
    case 'terms':
      return { type, items: [{ term: '', meaning: '' }] };
    case 'bullets':
      return { type, items: [''] };
    case 'steps':
      return { type, items: [{ text: '' }] };
    case 'numbers':
    case 'examples':
      return { type, items: [{ n: '', word: '' }] };
    case 'set':
      return { type, title: title || 'Activity', instruction: '', answer: 'number', items: [1, 2, 3].map((n) => ({ n, prompt: '', answer: '' })) };
    case 'affirm':
      return { type, text: '' };
  }
}

/** A new page of a kind in a part of the routine. */
export function newPage(template: PageTemplate, section: string | undefined, title = ''): LessonPage {
  const page: LessonPage = { id: uid('pg'), text: '' };
  if (section) page.section = section;
  if (template === 'song') page.song = emptySong();
  else if (template !== 'reading') page.blocks = [emptyBlock(template, title)];
  return page;
}

/** What each part of the routine starts with when it is added. */
const FIRST_PAGE: Record<SectionName, PageTemplate> = {
  'Gawain Checklist': 'text',
  'Magic Word': 'terms',
  'Bata Break': 'reading',
  Kwentalakayan: 'steps',
  '#OOTD': 'set',
  'Pabaong Ensayo': 'set',
  // AHA's last part, "Affirmation" in AHA's English names (Q31): it starts with an Affirmation page (the speech bubble
  // from the guide, on a page of its own).
  'Hugot of the Day': 'affirm',
};

/** The activity names a new part starts with (the teacher can rename them). */
const SET_TITLE: Partial<Record<SectionName, string>> = { '#OOTD': 'Output of the Day', 'Pabaong Ensayo': 'Practice' };

/**
 * The first page of a part. The Gawain Checklist (Check List) page lists the lesson's other parts as its to-do list,
 * as on AHA's worksheets. With [english], the parts carry AHA's English names (Q31).
 */
export function starterPage(section: SectionName, parts: readonly string[], english = false): LessonPage {
  const name = sectionLabel(section, english);
  if (section === 'Gawain Checklist') {
    const items = parts
      .map((p) => routineSection(p) ?? p)
      .filter((p) => p !== 'Gawain Checklist')
      .map((p) => (english && routineSection(p) ? sectionLabel(routineSection(p)!, true) : partName(p).title));
    return { id: uid('pg'), text: items.join('. '), section: name, blocks: [{ type: 'route', items: items.length ? items : [''] }] };
  }
  return newPage(FIRST_PAGE[section], name, SET_TITLE[section]);
}

/** The pages of a new lesson from AHA's routine: the chosen parts in the routine's order, one page each to start. */
export function mathStarter(parts: readonly SectionName[], english = false): LessonPage[] {
  const chosen = SECTIONS.filter((s) => parts.includes(s));
  return chosen.map((s) => starterPage(s, chosen, english));
}

/** Where a part comes in AHA's routine, by its Filipino or English name (other parts go last). */
export function routineIndex(section: string | null | undefined): number {
  const r = routineSection(section);
  return r ? SECTIONS.indexOf(r) : SECTIONS.length;
}

/**
 * The lesson's pages with a part added in its place in the routine (after the parts that come before it), named in
 * the lesson's own set of names (English when its routine parts already use AHA's English names).
 */
export function insertPart(pages: LessonPage[], section: SectionName): LessonPage[] {
  const english = usesEnglishNames(pages.map((p) => p.section));
  const present = [...new Set(pages.map((p) => routineSection(p.section)).filter((s): s is SectionName => !!s)), section];
  const page = starterPage(section, SECTIONS.filter((s) => present.includes(s)), english);
  const at = pages.findIndex((p) => routineIndex(p.section) > routineIndex(section));
  const next = [...pages];
  next.splice(at < 0 ? next.length : at, 0, page);
  return next;
}

/** A page's recordings and picture, with the recordings on its activity's questions. */
export function pageMediaIds(page: LessonPage): string[] {
  const items = (page.blocks ?? []).flatMap((b) => (b.type === 'set' ? b.items.map((it) => it.audioId) : []));
  return [page.audioId, page.pictureId, ...items].filter((x): x is string => !!x);
}

/** The parts of the routine a lesson does not have yet, in order. */
export function missingParts(pages: LessonPage[]): SectionName[] {
  const present = new Set(pages.map((p) => routineSection(p.section)));
  return SECTIONS.filter((s) => !present.has(s));
}

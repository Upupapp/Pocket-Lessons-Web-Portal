import { isTask } from './child-tasks';
import { DisplayStyle, LessonPage } from './models';

/**
 * How a lesson plays (as on the phone): with "Shuffle the activities", the activities in each part come in a new
 * order every time, in the places activities had (reading pages never move); with "Also shuffle the questions",
 * each activity's questions are mixed too, keeping their numbers so they still match the answer key.
 */
export function playPages(pages: LessonPage[], opts: { shuffleActivities?: boolean; shuffleQuestions?: boolean }, random: () => number = Math.random): LessonPage[] {
  if (!opts.shuffleActivities) return pages;
  const out = [...pages];
  let from = 0;
  while (from < pages.length) {
    const section = pages[from].section?.trim() ?? '';
    let to = from;
    while (to + 1 < pages.length && (pages[to + 1].section?.trim() ?? '') === section) to++;
    const slots: number[] = [];
    for (let i = from; i <= to; i++) if (isActivityPage(pages[i])) slots.push(i);
    const dealt = shuffle(
      slots.map((i) => pages[i]),
      random,
    );
    slots.forEach((slot, k) => (out[slot] = opts.shuffleQuestions ? withMixedQuestions(dealt[k], random) : dealt[k]));
    from = to + 1;
  }
  return out;
}

/** A Check-in belongs to what comes before it, so it keeps its place like a reading page. */
export function isActivityPage(p: LessonPage): boolean {
  return !!p.blocks?.some((b) => b.type === 'set' && b.kind !== 'checkin');
}

/** The lines of a Role-Play, the levels of a Speaking Task and the like keep the teacher's order. */
function withMixedQuestions(p: LessonPage, random: () => number): LessonPage {
  return { ...p, blocks: p.blocks?.map((b) => (b.type === 'set' && !isTask(b.kind) ? { ...b, items: shuffle(b.items, random) } : b)) };
}

/** Fisher–Yates. */
export function shuffle<T>(list: T[], random: () => number = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A repeatable random series (for "Shuffle again" and tests). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

// ------------------------------------------------------------------ display styles

export const DISPLAY_STYLES: { key: DisplayStyle; label: string; hint: string }[] = [
  { key: 'pad', label: 'Pad Paper', hint: 'Ruled pad-paper lines, like the notebook children write in.' },
  { key: 'storybook', label: 'Storybook', hint: 'The picture on top and the words below on a clean book page, with no lines and more space between words.' },
  { key: 'focus', label: 'Focus Card', hint: 'One sentence at a time on a big card. The child taps the card for the next one.' },
];

export function styleLabel(style: DisplayStyle | undefined): string {
  return DISPLAY_STYLES.find((s) => s.key === (style ?? 'pad'))?.label ?? 'Pad Paper';
}

/** The sentences of a page ("Leroy's family has a rice store in Batangas." …). */
export function sentences(text: string): string[] {
  return text
    .trim()
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** A word's width at a font size, in the same units as the size. The preview measures the lesson font itself (a
 * canvas); without one (tests) it estimates. */
export type MeasureWord = (word: string, size: number) => number;
const estimateWord: MeasureWord = (w, size) => (w === ' ' ? size * 0.28 : w.length * size * 0.6);

/**
 * The screens a reading page takes on the 360 × 760 phone at its fixed text size: text never shrinks, so a long page
 * takes more screens. The words are laid out as the phone lays them out: whole words wrap to the next line (each word
 * measured in the lesson font), as many lines as fit under the title, the picture and the three buttons. Focus Card
 * shows one sentence per card; the others fit whole sentences on a screen, and a sentence longer than a screen goes on
 * over the next screens, at a word, as the phone does. Each screen is a list of word indexes. A photo made larger or
 * smaller (`photo`: times the normal height, core/picture-look.ts) leaves less or more room for the words.
 */
export function pageScreens(text: string, style: DisplayStyle, size: number, measure: MeasureWord = estimateWord, photo = 1): number[][] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [[]];
  const book = style === 'storybook';
  // The text's width and height on the drawn phone in phone points (its screen is 338 × 738 inside the bezel): the
  // paper, the book page or the card inside the screen's margins, under the title, the picture and the three buttons
  // (measured on the preview). Storybook has wider room between words; each word also has a little padding.
  const width = book ? 278 : 268;
  const room = (book ? 194 : style === 'focus' ? 230 : 244) - (book ? 150 : style === 'focus' ? 56 : 96) * (photo - 1);
  const lines = Math.max(2, Math.floor(room / (size * (book ? 1.7 : 1.55))));
  const gap = measure(' ', size) + size * (book ? 0.28 : 0.12);
  const wide = words.map((w) => measure(w, size) + size * 0.16);
  const linesOf = (idx: number[]): number => {
    let n = 1;
    let x = 0;
    for (const i of idx) {
      if (x && x + gap + wide[i] > width) {
        n++;
        x = wide[i];
      } else x += (x ? gap : 0) + wide[i];
    }
    return n;
  };
  const screens: number[][] = [];
  let current: number[] = [];
  let at = 0;
  for (const s of sentences(words.join(' '))) {
    const idx = s.split(/\s+/).map(() => at++);
    // The sentence in pieces that each fit a screen (one piece, mostly).
    const pieces: number[][] = [];
    let piece: number[] = [];
    for (const i of idx) {
      if (piece.length && linesOf([...piece, i]) > lines) {
        pieces.push(piece);
        piece = [];
      }
      piece.push(i);
    }
    if (piece.length) pieces.push(piece);
    for (const pc of pieces) {
      if (style === 'focus') {
        screens.push(pc);
        continue;
      }
      if (current.length && linesOf([...current, ...pc]) > lines) {
        screens.push(current);
        current = [];
      }
      current = [...current, ...pc];
    }
  }
  if (current.length) screens.push(current);
  return screens.length ? screens : [words.map((_, i) => i)];
}

/** The fixed text size of each reading level on the phone (no A− / A+). */
export const TEXT_SIZES: { levels: string; size: number }[] = [
  { levels: 'Beginner, Letter', size: 40 },
  { levels: 'Word', size: 34 },
  { levels: 'Paragraph', size: 30 },
  { levels: 'Short Story, Short Story w/ Comprehension', size: 26 },
];

/** Which word is lit at a moment of the recording: by the teacher's word timing, or evenly across the recording. */
export function wordAt(ms: number, durationMs: number, words: number, timings?: number[]): number {
  if (!words) return -1;
  if (timings?.length === words) {
    let i = -1;
    while (i + 1 < words && timings[i + 1] <= ms) i++;
    return i;
  }
  const d = durationMs > 0 ? durationMs : 1;
  return Math.min(words - 1, Math.floor((ms / d) * words));
}

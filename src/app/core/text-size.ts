import { affirmSizes } from './affirm';
import { affirmOf, isReadingPage, isSongPage, setOf } from './lesson-parts';
import { LessonPage } from './models';
import { lessonTextSize } from './subjects';

/**
 * The words of one Reading Page, Sing-Along Page or page with Text made smaller on the child's phone: a share of the
 * size the lesson's reading level gives them (core/subjects.ts lessonTextSize), set by the teacher page by page.
 * The phone works the sizes out the same way (widgets/pad_paper.dart PadPaperText.scaled): keep the two in step.
 */
export const TEXT_SCALES = [100, 90, 80, 70, 60] as const;
export type TextScale = (typeof TEXT_SCALES)[number];

/** However small the page is set, its words are never smaller than this on the phone (phone points). */
export const MIN_TEXT_SIZE = 16;

/** A song's words are at most this big, so a line of the song fits (as on the phone). */
export const SONG_MAX_SIZE = 30;

/**
 * A page built from blocks that shows Text (Insert → Text): a Text Page, or Text beside a list or cards. Not an
 * activity page: the child sees its questions there, not its Text.
 */
export function hasText(page: LessonPage): boolean {
  return !isReadingPage(page) && !setOf(page) && page.blocks!.some((b) => b.type === 'text');
}

/**
 * The pages that take a text size: reading pages (uploaded story pages too), Sing-Along Pages, pages with Text and
 * Affirmations. On a page with Text only the Text's words change; lists, cards and steps keep their own size. On an
 * Affirmation its heading, message and closing line change together (core/affirm.ts affirmSizes).
 */
export function takesTextSize(page: LessonPage | null | undefined): page is LessonPage {
  return !!page && (isReadingPage(page) || hasText(page) || !!affirmOf(page));
}

/** The page's text size in percent: one of TEXT_SCALES (anything else, or none, is 100). */
export function textScaleOf(page: Pick<LessonPage, 'textScale'> | null | undefined): TextScale {
  const s = page?.textScale;
  return (TEXT_SCALES as readonly number[]).includes(s ?? 100) ? ((s ?? 100) as TextScale) : 100;
}

/** A size at a scale: whole points, never below MIN_TEXT_SIZE (100% leaves it as it is). */
export function scaledSize(size: number, scale: number): number {
  return scale >= 100 ? size : Math.max(MIN_TEXT_SIZE, Math.round((size * scale) / 100));
}

/** The size the page's words start from: the level's size (Text too), a little smaller for a song's lines. */
export function baseTextSize(level: string | null | undefined, page: LessonPage | null | undefined): number {
  const size = lessonTextSize(level);
  return page && isSongPage(page) ? Math.min(size, SONG_MAX_SIZE) : size;
}

/** The page's words on the phone, in phone points (on an Affirmation: its heading). */
export function pageTextSize(level: string | null | undefined, page: LessonPage | null | undefined): number {
  const a = page ? affirmOf(page) : null;
  if (a) return affirmSizes(a, textScaleOf(page)).head;
  return scaledSize(baseTextSize(level, page), textScaleOf(page));
}

/** "Normal" or "80%". */
export function textScaleLabel(scale: number): string {
  return scale >= 100 ? 'Normal' : `${scale}%`;
}

/** The choices for a page: "Normal · 30 pt", "90% · 27 pt", … for the lesson's level. */
export function textChoices(level: string | null | undefined, page: LessonPage | null | undefined): { scale: TextScale; label: string; size: number }[] {
  const base = baseTextSize(level, page);
  const a = page ? affirmOf(page) : null;
  return TEXT_SCALES.map((scale) => {
    const size = a ? affirmSizes(a, scale).head : scaledSize(base, scale);
    return { scale, size, label: `${textScaleLabel(scale)} · ${size} pt` };
  });
}

/** One step smaller (-1) or bigger (1) than [scale], within the choices (never bigger than Normal). */
export function stepTextScale(scale: number, step: -1 | 1): TextScale {
  const i = TEXT_SCALES.indexOf(textScaleOf({ textScale: scale }));
  return TEXT_SCALES[Math.min(TEXT_SCALES.length - 1, Math.max(0, i - step))];
}

/** How the page keeps it: 100 is not stored. */
export function storedTextScale(scale: number): number | undefined {
  const s = textScaleOf({ textScale: scale });
  return s === 100 ? undefined : s;
}

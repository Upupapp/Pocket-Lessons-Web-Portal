import { AffirmBlock, AffirmPose } from './models';

/**
 * Affirmations: the teacher's words of encouragement, added from the ribbon (Insert → Affirmation) on a page of their
 * own. The child sees them in a speech bubble from the guide, dressed in the lesson's world (shared/child-affirm.ts;
 * on the phone lib/screens/child_affirm.dart).
 */

/** The guide's poses a teacher can choose, as the editor names them. Pointing up is the default. */
export const AFFIRM_POSE_INFO: readonly { key: AffirmPose; label: string }[] = [
  { key: 'point', label: 'Pointing up' },
  { key: 'encourage', label: 'Thumbs up' },
  { key: 'cheer', label: 'Cheering' },
  { key: 'celebrate', label: 'Celebrating' },
  { key: 'wave', label: 'Waving' },
];

/** How the guide stands on an Affirmation (pointing up when not chosen). */
export const affirmPose = (b: AffirmBlock): AffirmPose => b.pose ?? 'point';

/** Words to start from, taken from AHA's Math lessons; the teacher changes them as they like. */
export const AFFIRM_STARTERS: readonly { label: string; words: Omit<AffirmBlock, 'type'> }[] = [
  {
    label: "Kaya mo 'yan!",
    words: { title: "Kaya mo 'yan!", text: 'Bawat pagsubok mo ay hakbang pasulong. Naniniwala ako sa iyo.', closing: 'Ipagpatuloy mo lang.', pose: 'point' },
  },
  {
    label: 'Mahusay!',
    words: {
      title: '🌟 Mahusay!',
      text: 'Ilan ang nakuha niyong tamang sagot? Ano man ang nakuha niyo, “GOOD JOB!” 👏 Alam kong ibinigay niyo ang inyong best effort sa pagsasagot nito.',
      pose: 'celebrate',
    },
  },
  {
    label: 'Achiever!',
    words: { title: 'Achiever!', text: 'Nagtitiwala kami sa iyong kakayahan. Kaya subukang sagutan ito nang mag-isa at wasto. 😉', closing: 'Kaya mo ito!', pose: 'encourage' },
  },
];

/** About how wide the longest word is, in letter heights: capitals are wide, marks are narrow. */
function widestWord(text: string): number {
  const wide = (c: string) => (/[\p{Lu}\p{N}]/u.test(c) ? 0.76 : /\p{L}/u.test(c) ? 0.58 : /\p{Extended_Pictographic}/u.test(c) ? 1.2 : 0.35);
  return Math.max(0, ...text.split(/\s+/).map((w) => [...w].reduce((n, c) => n + wide(c), 0)));
}
/** The room for the heading in the bubble and for the closing line beside the guide, in phone points. */
const HEAD_ROOM = 240;
const CLOSE_ROOM = 138;

/**
 * The Affirmation's words on the phone, in phone points: the heading, the message and the closing line. A longer text
 * starts a little smaller, and so does a heading with a long word ("CONGRATULATIONS!" stays on one line); the page's text size (core/text-size.ts, 100 to 60 %) then makes all three smaller
 * together, never below a size a child can still read. The phone works them out the same way (child_affirm.dart
 * affirmSizes): keep the two in step.
 */
export function affirmSizes(b: Pick<AffirmBlock, 'title' | 'text' | 'closing'>, scale = 100): { head: number; msg: number; close: number } {
  const t = (b.title ?? '').trim().length;
  const m = b.text.trim().length;
  const c = (b.closing ?? '').trim().length;
  const s = Math.min(100, scale) / 100;
  const at = (base: number, floor: number) => (s >= 1 ? base : Math.max(floor, Math.round(base * s)));
  const fit = (size: number, floor: number, room: number, text = '') => Math.min(size, Math.max(floor, Math.floor(room / Math.max(1, widestWord(text)))));
  return {
    head: fit(at(t > 28 ? 25 : t > 16 ? 30 : 36, 18), 18, HEAD_ROOM, b.title),
    msg: at(m > 300 ? 15 : m > 150 ? 17 : 19, 13),
    close: fit(at(c > 26 ? 20 : 25, 15), 15, CLOSE_ROOM, b.closing),
  };
}

/**
 * Three of the world's six 3D pictures to float around the bubble: a different three on each Affirmation page (by the
 * page's ID), and the same three on the phone (child_affirm.dart affirmDecor).
 */
export function affirmDecor(icons: readonly string[], seed: string): string[] {
  if (!icons.length) return [];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const at = h % icons.length;
  return [0, 2, 4].map((k) => icons[(at + k) % icons.length]);
}

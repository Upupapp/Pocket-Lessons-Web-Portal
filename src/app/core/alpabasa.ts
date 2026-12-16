/**
 * The Alpabasa test (Plan 05, step 5), as AHA's Center-based Alpabasa Assessment Tracker scores it. AHA's items and
 * where AHA's BBP Assessment Slides stand come from the Pocket Lessons server (GET /alpabasa-tests/items, the pages from
 * GET /alpabasa-tests/slides/:n); the scoring here follows the file's formulas, as the server does (it works out the
 * saved scores itself).
 */
import type { Edited } from './assessment-tools';

export interface AlpItem {
  /** As AHA's file heads the column. */
  label: string;
  /** What the child sees, when it differs (ň → ñ). */
  show?: string;
}

/** AHA's BBP Assessment Slides: how many pages, and the pages where AHA's own section titles stand. */
export interface AlpBbp {
  title: string;
  count: number;
  sections: { title: string; page: number }[];
}

export interface AlpSkill {
  key: string;
  name: string;
  /** The slide's title for the skill. */
  slide: string;
  items: AlpItem[];
}

export interface AlpItems {
  file: string;
  parts: Record<'pa' | 'lsk' | 'dec', { name: string; slide: string; scoring: string }>;
  skills: AlpSkill[];
  small: { name: string; slide: string; items: AlpItem[] };
  capital: { name: string; slide: string; items: AlpItem[] };
  decodable: { name: string; items: AlpItem[] };
  sight: { name: string; items: AlpItem[] };
  bbp: AlpBbp;
  /** The center's edit of the items in use; null: AHA's original. */
  edited: Edited | null;
}

export type Right = 0 | 1 | null;
export type LetterMark = '2' | '1n' | '1s' | '0' | null;
/** AHA's letter marks: "2" name and sound, "1n" name only, "1s" sound only, "0" no answer. */
export const LETTER_MARKS: { mark: Exclude<LetterMark, null>; title: string }[] = [
  { mark: '2', title: 'Name and sound' },
  { mark: '1n', title: 'Name only' },
  { mark: '1s', title: 'Sound only' },
  { mark: '0', title: 'No answer' },
];

export interface AlpMarks {
  pa: Right[];
  small: LetterMark[];
  capital: LetterMark[];
  decodable: Right[];
  sight: Right[];
}

export const emptyMarks = (): AlpMarks => ({
  pa: Array(12).fill(null),
  small: Array(28).fill(null),
  capital: Array(28).fill(null),
  decodable: Array(5).fill(null),
  sight: Array(5).fill(null),
});

export type AlpRound = 'bl' | 'el';
export const ALP_ROUND_NAME: Record<AlpRound, string> = { bl: 'Baseline', el: 'Endline' };
/** Alpabasa has a Baseline (AHA's usual June) and an Endline (November–December): the Endline from November to May. */
export const alpRoundNow = (d = new Date()): AlpRound => (d.getMonth() >= 10 || d.getMonth() <= 4 ? 'el' : 'bl');

export type AlpCategory = 'No Assessment' | 'Developing Learner' | 'Exploring Learner' | 'Reading-ready Learner';
export type Band = 'Beginning' | 'Emerging' | 'Developing' | 'Proficient' | 'Advanced';
export const BANDS: Band[] = ['Beginning', 'Emerging', 'Developing', 'Proficient', 'Advanced'];

export interface LetterCounts {
  s1: number;
  n1: number;
  two: number;
}

export interface AlpScore {
  skills: (number | null)[];
  paTotal: number | null;
  paPct: number | null;
  small: LetterCounts | null;
  capital: LetterCounts | null;
  lskPct: number | null;
  decodable: number | null;
  sight: number | null;
  decPct: number | null;
  pct: number | null;
  category: AlpCategory;
  bands: { pa: Band | null; lsk: Band | null; dec: Band | null };
}

const atLeast = (p: number, mark: number) => p + 1e-9 >= mark;

/** The competency: Advanced from 90%, Proficient from 75%, Developing from 50%, Emerging from 25%, else Beginning. */
export function band(p: number | null): Band | null {
  if (p == null) return null;
  return atLeast(p, 0.9) ? 'Advanced' : atLeast(p, 0.75) ? 'Proficient' : atLeast(p, 0.5) ? 'Developing' : atLeast(p, 0.25) ? 'Emerging' : 'Beginning';
}

/** The category: Reading-ready Learner from 80%, Exploring Learner from 60%, else Developing Learner. */
export function categoryOf(pct: number | null): AlpCategory {
  if (pct == null) return 'No Assessment';
  return atLeast(pct, 0.8) ? 'Reading-ready Learner' : atLeast(pct, 0.6) ? 'Exploring Learner' : 'Developing Learner';
}

function letters(marks: LetterMark[]): LetterCounts | null {
  if (!marks.some((m) => m != null)) return null;
  return { s1: marks.filter((m) => m === '1s').length, n1: marks.filter((m) => m === '1n').length, two: marks.filter((m) => m === '2').length };
}

function total(marks: Right[]): number | null {
  const got = marks.filter((m): m is 0 | 1 => m != null);
  return got.length ? got.reduce<number>((a, b) => a + b, 0) : null;
}

/** The file's formulas: a skill is N/A until both its items are marked; a part is N/A until one item is; the % needs all three. */
export function scoreAlpabasa(m: AlpMarks): AlpScore {
  const skills = Array.from({ length: 6 }, (_, i) => {
    const a = m.pa[i * 2] ?? null,
      b = m.pa[i * 2 + 1] ?? null;
    return a == null || b == null ? null : a + b;
  });
  const given = skills.filter((s): s is number => s != null);
  const paTotal = given.length ? given.reduce((a, b) => a + b, 0) : null;
  const paPct = paTotal == null ? null : paTotal / 12;
  const small = letters(m.small),
    capital = letters(m.capital);
  const lskPct = small || capital ? ((small?.two ?? 0) + (capital?.two ?? 0)) / 56 : null;
  const decodable = total(m.decodable),
    sight = total(m.sight);
  const decPct = decodable == null && sight == null ? null : ((decodable ?? 0) + (sight ?? 0)) / 10;
  const pct = paPct == null || lskPct == null || decPct == null ? null : (paPct + lskPct + decPct) / 3;
  return { skills, paTotal, paPct, small, capital, lskPct, decodable, sight, decPct, pct, category: categoryOf(pct), bands: { pa: band(paPct), lsk: band(lskPct), dec: band(decPct) } };
}

/** "58.1%", or "N/A" as AHA's file shows a part with nothing marked. */
export const pctText = (p: number | null | undefined) => (p == null ? 'N/A' : `${Math.round(p * 1000) / 10}%`);

/** The center's summary (AHA's three summary tabs), from GET /alpabasa-tests/summary. */
export interface AlpSummary {
  schoolYear: string | null;
  children: number;
  rounds: {
    round: AlpRound;
    takers: number;
    levels: Record<AlpCategory, number>;
    skills: { name: string; avg: number | null }[];
    parts: {
      pa: { avg: number | null; equivalent: number | null; band: Band | null; equivalentBand: Band | null };
      lsk: { small: number | null; capital: number | null; avg: number | null; equivalent: number | null; band: Band | null; equivalentBand: Band | null };
      dec: { decodable: number | null; sight: number | null; avg: number | null; equivalent: number | null; band: Band | null; equivalentBand: Band | null };
    };
    bands: Record<'pa' | 'lsk' | 'dec', Record<Band, number>>;
  }[];
  progress: { steps: Record<string, number>; results: Record<string, number> };
}

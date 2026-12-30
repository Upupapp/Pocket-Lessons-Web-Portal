/** What a page of center cards and its lists are made of (30 Dec 2026). Each people page fills one PeopleConfig. */
import type { Mark } from '../../core/people';
import { MARK_DAYS, fmtDay } from '../../core/people';
import type { IconName } from './ic';

// ------------------------------------------------------------------ what a box of the register shows
export type Tone = 'teal' | 'sun' | 'info' | 'grey' | 'red';
export interface Tag {
  tone: Tone;
  text: string;
  icon?: IconName;
}
/** One piece of a line: words, words in grey, a pill, a level with its green dot, or a link. */
export interface Bit {
  text: string;
  soft?: boolean;
  tone?: Tone;
  icon?: IconName;
  level?: string;
  link?: string;
  query?: Record<string, string>;
  label?: string;
}
/** A box holds one or more lines; "sub" is the small grey line under another one. */
export interface Line {
  bits: Bit[];
  sub?: boolean;
}
export type Cell = Line[];

export const text = (t: string | number | null | undefined, soft = false): Cell => (t === null || t === undefined || t === '' ? [] : [{ bits: [{ text: String(t), soft }] }]);
export const none = (t: string): Cell => text(t, true);
export const pill = (tone: Tone, t: string, icon?: IconName): Cell => [{ bits: [{ text: t, tone, icon }] }];
/** "Section B · TaRL Pagbasa", one class or child per line, the second part in grey. */
export const pairs = (list: [string, string][], empty: string): Cell => (list.length ? list.map(([a, b]) => ({ bits: [{ text: a }, ...(b ? [{ text: ` · ${b}`, soft: true }] : [])] })) : none(empty));
export const levelCell = (level: string | null | undefined, words?: Record<string, string>): Cell => (level ? [{ bits: [{ text: words?.[level] ?? level, level }] }] : none('Not assessed yet'));

export const MARK_TAGS = {
  new: { tone: 'teal', text: 'New', icon: 'plus' },
  moved: { tone: 'info', text: 'Moved here', icon: 'moved' },
  back: { tone: 'teal', text: 'Active again', icon: 'back' },
  teacher: { tone: 'teal', text: 'New teacher', icon: 'plus' },
} as const satisfies Record<string, Tag>;
/** "New 21 Dec 2026"; "Moved here 28 Dec 2026", and under it the center they came from. */
export function markCell(m: Mark | null): Cell {
  if (!m) return [];
  const from: Cell = m.from ? [{ bits: [{ text: `from ${m.from}` }], sub: true }] : [];
  if (m.kind === 'before') return [...none(`Moved here ${fmtDay(m.day)}`), ...from];
  return [{ bits: [{ ...MARK_TAGS[m.kind] }, { text: fmtDay(m.day) }] }, ...from];
}
/** Newest first in the "New or moved" column; without a mark last. */
export const markSort = (m: Mark | null): string => (m && m.kind !== 'before' ? m.day : '');

// ------------------------------------------------------------------ the register
export type SortValue = string | number | null | undefined;
export interface Col<T> {
  key: string;
  label: string;
  /** Neighbours with the same group share one heading above them. */
  band: string;
  /** Its width at first, in pixels (phoneW: on a phone). It grows with the room, and can be dragged. */
  w: number;
  phoneW?: number;
  /** Stays at the left while the others scroll. */
  pin?: boolean;
  num?: boolean;
  /** Not bold, for a pinned column after the first. */
  plain?: boolean;
  /** Only on phones, or only on larger screens. */
  only?: 'phone' | 'wide';
  cell(row: T): Cell;
  sort?(row: T): SortValue;
}
export interface SortBy {
  key: string;
  desc?: boolean;
}
export const col = <T>(key: string, label: string, band: string, w: number, cell: (row: T) => Cell, more: Partial<Col<T>> = {}): Col<T> => ({ key, label, band, w, cell, ...more });

// ------------------------------------------------------------------ the panel behind a burger button
export interface Act {
  icon: IconName;
  title: string;
  text: string;
  /** Not possible now; the text says why. */
  off?: boolean;
  run(event?: Event): void;
}

// ------------------------------------------------------------------ the guides
/** One topic: a sentence, numbered steps or a list, and a last sentence, each when there is one. "**words**" are bold. */
export interface Topic {
  title: string;
  text?: string;
  steps?: string[];
  points?: string[];
  after?: string;
  /** Only on phones, or only on larger screens. */
  only?: 'phone' | 'wide';
}

// ------------------------------------------------------------------ the page
export interface Option {
  value: string;
  label: string;
}
export interface Filter<T> {
  key: string;
  label: string;
  /** The first choice, "All roles". */
  all: string;
  width: number;
  options(rows: T[]): Option[];
  match(row: T, value: string): boolean;
  /** Chosen at first (the current school year); not counted as a filter that is set. */
  start?(): string;
}
/** One button of "Show": everyone, the new ones, … The first shows all. "rare": only there when it has someone. */
export interface Show<T> {
  key: string;
  label: string;
  rare?: boolean;
  match(row: T): boolean;
}
export interface ListConfig<T> {
  /** The columns, between "No." and "Actions". */
  cols: Col<T>[];
  sort: SortBy;
  /** What the search box looks in, and its hint. */
  search: string;
  searchWidth: number;
  text(row: T): string;
  filters: Filter<T>[];
  shows: Show<T>[];
  /** "16 people"; "121 families, 186 children" */
  count(rows: T[]): string;
  /** The name of the row's burger button and panel, and the line under it. */
  name(row: T): string;
  who(row: T): string;
  acts(row: T): Act[];
  empty: string;
}
export interface PeopleConfig<T> {
  /** The widths and heights chosen in its lists are kept under this name, in this browser. */
  key: string;
  title: string;
  /** "Inactive teachers and staff" */
  offTitle: string;
  /** ["person", "people"], for "16 of 16 people" */
  unit: [string, string];
  /** "new and moved people stay marked for 14 days" */
  marked: string;
  /** On a card with nobody marked: "No one new in the last 14 days" */
  quiet: string;
  id(row: T): string;
  centerId(row: T): string;
  /** The page's search box and filters, over all centers. */
  search: string;
  filters: Filter<T>[];
  /** The four numbers of a card, and its pills. */
  stats(rows: T[]): [string, number][];
  news(rows: T[]): Tag[];
  offStats(rows: T[]): [string, number][];
  list: ListConfig<T>;
  off: ListConfig<T>;
  /** The page's own actions; with a center, inside its list. */
  acts(centerId: string | null): Act[];
  guides: Topic[];
}

export const LATELY = `in the last ${MARK_DAYS} days`;
/** Counts of the rows with a mark of each kind, as pills ("New 2"). */
export function markTags(marks: (Mark | null)[], kinds: (keyof typeof MARK_TAGS)[]): Tag[] {
  return kinds.map((k) => ({ ...MARK_TAGS[k], icon: undefined, n: marks.filter((m) => m?.kind === k).length })).filter((t) => t.n).map(({ n, ...t }) => ({ ...t, text: `${t.text} ${n}` }));
}
/** The numbers of a card: how many rows have each value. */
export const tally = <T>(rows: T[], list: [string, (r: T) => boolean][]): [string, number][] => list.map(([label, is]) => [label, rows.filter(is).length]);
/** The choices of a filter from what the rows have, in alphabetical order. */
export const optionsOf = (values: (string | null | undefined)[]): Option[] =>
  [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((v) => ({ value: v, label: v }));
/** What "Turned off", "Graduated", … add to a card when there are any. */
export const extraStats = <T>(rows: T[], list: [string, (r: T) => boolean][]): [string, number][] => tally(rows, list).filter(([, n]) => n > 0);

// ------------------------------------------------------------------ the guides every people page has
const TOUCH: Topic = {
  title: 'See the other columns on a phone',
  only: 'phone',
  text: 'Move the list sideways with a finger. The name stays at the left, and the button with the **Actions** at the right.',
  after: 'Press a heading to put the list in that order. Press it again for the other way around.',
};
const SIZES: Topic = {
  title: 'Make a column wider or a row taller',
  only: 'wide',
  text: 'As in a spreadsheet, every border can be dragged.',
  steps: [
    'For a column, drag the bar at the right of its heading. For a row, drag the bar under its number.',
    'Double-click the bar to make it fit what is inside.',
    'To go back, choose **Original sizes** at the bottom of the list.',
  ],
  after: 'The sizes are kept in this browser. A click on a heading puts the list in that order.',
};
export const LIST_GUIDES: Topic[] = [TOUCH, SIZES];

// ------------------------------------------------------------------ what is being looked at
/** The search words, the "Show" button and the filters of a page or a list. A filter not touched yet has no entry. */
export interface Look {
  q: string;
  show: string;
  f: Record<string, string>;
}
export const NO_LOOK: Look = { q: '', show: '', f: {} };
export const valueOf = <T>(look: Look, f: Filter<T>): string => look.f[f.key] ?? f.start?.() ?? '';
export const isSet = <T>(look: Look, f: Filter<T>): boolean => valueOf(look, f) !== (f.start?.() ?? '');
/** Every word of the search is somewhere in the row's text. */
export function finder<T>(q: string, text: (row: T) => string): (row: T) => boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return (row) => {
    if (!words.length) return true;
    const t = text(row).toLowerCase();
    return words.every((w) => t.includes(w));
  };
}
export const matchAll = <T>(row: T, look: Look, filters: Filter<T>[]): boolean => filters.every((f) => !valueOf(look, f) || f.match(row, valueOf(look, f)));

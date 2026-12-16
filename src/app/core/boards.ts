import type { Activity } from './models';

/**
 * The questions a child answers on a board (AHA's answer to Q44: ordering or sequencing, fill in the blanks, hotspot
 * image clicks, drag-and-drop, dropdown menus and sliders). What each type asks for, what is still missing, and
 * whether an answer is right. The child taps or drags, never types.
 *
 * Every type also fills in `choices` and `answer`, so a phone with an older app still gets a tap question out of it.
 * Keep in step with the server (teaching/boards.ts) and the phone (data/boards.dart).
 */
export const BOARD_KINDS = [
  {
    key: 'order',
    label: 'Put in order',
    fil: 'Pagsunod-sunurin',
    en: 'Put in order',
    prompt: 'e.g. Ano ang unang nangyari sa kuwento?',
  },
] as const;

export type BoardKind = (typeof BOARD_KINDS)[number]['key'];

/** What a board question holds besides its prompt, `choices` and `answer`. */
export interface BoardParts {
}

/** Put in order: the choices, in the right order. Fill in the blanks: each blank's word, then the extra words. */
export const MIN_ITEMS = 3;
export const MAX_ITEMS = 6;

export function boardKind(kind: string | undefined): (typeof BOARD_KINDS)[number] | undefined {
  return BOARD_KINDS.find((b) => b.key === kind);
}

export const isBoard = (a: Pick<Activity, 'kind'>): boolean => !!boardKind(a.kind);

/** Items in a mixed order that is the same on the website and the phone, with none in its own place. */
export function mixed(n: number): number[] {
  const orders: Record<number, number[]> = { 2: [1, 0], 3: [2, 0, 1], 4: [2, 0, 3, 1], 5: [2, 4, 1, 0, 3], 6: [4, 2, 5, 0, 1, 3] };
  return orders[n] ?? Array.from({ length: n }, (_, i) => i);
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const repeated = (list: string[]) => new Set(list.map((x) => x.trim().toLowerCase())).size < list.length;

// ---------- What the teacher still has to do ----------

/** What is missing from the question's board; '' when it is complete. */
export function boardProblem(a: Activity): string {
  const items = a.choices;
  switch (a.kind) {
    case 'order':
      if (items.length < MIN_ITEMS || items.length > MAX_ITEMS) return `Needs ${MIN_ITEMS} to ${MAX_ITEMS} items`;
      if (items.some((x) => !x.trim())) return 'An item is empty';
      return repeated(items) ? 'Two items are the same' : '';
    default:
      return '';
  }
}

// ---------- The child's answer ----------

/** What the child did on the board so far. */
export interface BoardAnswer {
  /** The item at each place, the word or option in each blank, or the box of each item. */
  put: Record<number, number>;
}

export const NO_ANSWER: BoardAnswer = { put: {} };

/** How many pieces the child puts down. */
export function pieceCount(a: Activity): number {
  switch (a.kind) {
    default:
      return a.choices.length;
  }
}

/** The child has answered all of it, so SURIIN can check it. */
export function answered(a: Activity, x: BoardAnswer): boolean {
  return Object.keys(x.put).length === pieceCount(a);
}

/** Whether piece [k] (a place, a blank or an item) has its right value. */
export function pieceRight(a: Activity, k: number, v: number | undefined): boolean {
  if (v === undefined) return false;
  switch (a.kind) {
    default:
      return v === k;
  }
}

export function boardRight(a: Activity, x: BoardAnswer): boolean {
  if (!answered(a, x)) return false;
  return Array.from({ length: pieceCount(a) }, (_, k) => k).every((k) => pieceRight(a, k, x.put[k]));
}

/** After a miss: the right pieces stay where they are, the wrong ones come off. */
export function keepRight(a: Activity, x: BoardAnswer): BoardAnswer {
  return { put: Object.fromEntries(Object.entries(x.put).filter(([k, v]) => pieceRight(a, +k, v))) };
}

/** The right answer on the board, shown after the last miss. */
export function rightAnswer(a: Activity): BoardAnswer {
  const of = (k: number) => {
    return k;
  };
  return { put: Object.fromEntries(Array.from({ length: pieceCount(a) }, (_, k) => [k, of(k)])) };
}

/** The right answer in words, for the sheet after the last miss. */
export function rightText(a: Activity, english = false): string {
  switch (a.kind) {
    case 'order':
      return a.choices.map((c, i) => `${i + 1}) ${c}`).join('  ');
    default:
      return '';
  }
}

// ---------- Making the question ----------

/** Every board field cleared: what a question of another type starts from. */
export const NO_PARTS: BoardParts = {
};

/** A question changed to this type: the words it had are kept where the new type can use them. */
export function startBoard(kind: BoardKind, a: Activity): Partial<Activity> {
  const words = ['truefalse', 'hotspot', 'slider'].includes(a.kind ?? '') ? [] : a.choices.filter((c) => c.trim()).slice(0, MAX_ITEMS);
  const list = (n: number) => Array.from({ length: Math.max(n, words.length) }, (_, i) => words[i] ?? '');
  const base: Partial<Activity> = { ...NO_PARTS, kind, answer: 0, pairs: undefined, choiceMedia: undefined };
  switch (kind) {
    case 'order':
      return { ...base, choices: list(MIN_ITEMS) };
  }
}


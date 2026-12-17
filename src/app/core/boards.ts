import { choiceFilled, tidyChoiceMedia } from './choices';
import { MAX_CHOICES, MAX_PAIRS, MIN_CHOICES, MIN_PAIRS, trueFalseWords } from './models';
import type { Activity, ActivityKind, MatchPair } from './models';

/**
 * The questions a child answers on a board (AHA's answer to Q44: ordering or sequencing, fill in the blanks, hotspot
 * image clicks, drag-and-drop, dropdown menus and sliders; and the Multiple Select of AHA's lesson format). What each
 * type asks for, what is still missing, and whether an answer is right. The child taps or drags, never types.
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
  {
    key: 'blank',
    label: 'Fill in the blanks',
    fil: 'Punan ang patlang',
    en: 'Fill in the blanks',
    prompt: 'e.g. Piliin ang tamang salita para sa patlang.',
  },
  {
    key: 'hotspot',
    label: 'Tap the picture',
    fil: 'Hanapin sa larawan',
    en: 'Find it in the picture',
    prompt: 'e.g. Nasaan ang pusa? Tapikin ito.',
  },
  {
    key: 'drag',
    label: 'Drag and drop',
    fil: 'Ilagay sa tamang kahon',
    en: 'Put it in the right box',
    prompt: 'e.g. Alin ang prutas at alin ang gulay?',
  },
  {
    key: 'dropdown',
    label: 'Dropdown',
    fil: 'Piliin sa listahan',
    en: 'Choose from the list',
    prompt: 'e.g. Piliin ang tamang salita sa bawat listahan.',
  },
  {
    key: 'slider',
    label: 'Slider',
    fil: 'I-slide sa tamang bilang',
    en: 'Slide to the right number',
    prompt: 'e.g. Ilan lahat ang mangga?',
  },
  {
    key: 'multi',
    label: 'Multiple Select',
    fil: 'Piliin ang lahat ng tama',
    en: 'Choose all the right answers',
    prompt: 'e.g. Alin ang mga prutas? Piliin ang lahat.',
  },
] as const;

export type BoardKind = (typeof BOARD_KINDS)[number]['key'];

/** A right place on the picture: its middle in percent of the picture's width and height, its radius in percent of the width. */
export interface Spot {
  x: number;
  y: number;
  r: number;
}

/** What one blank of a Dropdown question offers. */
export interface BlankList {
  options: string[];
  answer: number;
}

export interface SliderScale {
  min: number;
  max: number;
  step: number;
  /** The right number. The slider starts at `min`, so this is always higher. */
  value: number;
}

/** What a board question holds besides its prompt, `choices` and `answer`. */
export interface BoardParts {
  /** Fill in the blanks and Dropdown: the sentence, with "___" for each blank. */
  sentence?: string;
  /**
   * Tap the picture: the picture, its width over its height, and the right places (any one of them is right). With
   * choices, true or false and Multiple Select: the picture the child looks at before answering.
   */
  pictureId?: string;
  pictureBytes?: number;
  pictureRatio?: number;
  spots?: Spot[];
  /** Drag and drop: the boxes, and for each choice the box it belongs in (-1: not said yet). */
  boxes?: string[];
  into?: number[];
  /** Dropdown: what each blank offers, in order. */
  lists?: BlankList[];
  slider?: SliderScale;
  /** Multiple Select: every right choice. */
  answers?: number[];
}

/** Put in order: the choices, in the right order. Fill in the blanks: each blank's word, then the extra words. */
export const MIN_ITEMS = 3;
export const MAX_ITEMS = 6;
export const MAX_BLANKS = 4;
export const MIN_BOXES = 2;
export const MAX_BOXES = 3;
export const MAX_SPOTS = 4;
export const MAX_STEPS = 100;

export function boardKind(kind: string | undefined): (typeof BOARD_KINDS)[number] | undefined {
  return BOARD_KINDS.find((b) => b.key === kind);
}

export const isBoard = (a: Pick<Activity, 'kind'>): boolean => !!boardKind(a.kind);

/** Every type of question, in the order the teacher chooses from. */
export const QUESTION_TYPES: { key: ActivityKind; label: string }[] = [
  { key: 'choice', label: 'Multiple Choice' },
  { key: 'multi', label: 'Multiple Select' },
  { key: 'truefalse', label: 'True or False' },
  { key: 'match', label: 'Matching' },
  ...BOARD_KINDS.filter((b) => b.key !== 'multi').map(({ key, label }) => ({ key, label })),
];

export const questionTypeLabel = (kind: ActivityKind | undefined): string => QUESTION_TYPES.find((t) => t.key === (kind ?? 'choice'))!.label;

/** The types whose picture is looked at before answering; "Tap the picture" has the picture as its board. */
const LOOKS = ['choice', 'truefalse', 'multi'];
export const looksAtPicture = (a: Pick<Activity, 'kind'>): boolean => LOOKS.includes(a.kind ?? 'choice');

/** The sentence cut at its blanks: one piece more than there are blanks. */
export function sentencePieces(sentence: string | undefined): string[] {
  return (sentence ?? '').split(/_{2,}/);
}

export const blankCount = (sentence: string | undefined): number => sentencePieces(sentence).length - 1;

/** Items in a mixed order that is the same on the website and the phone, with none in its own place. */
export function mixed(n: number): number[] {
  const orders: Record<number, number[]> = { 2: [1, 0], 3: [2, 0, 1], 4: [2, 0, 3, 1], 5: [2, 4, 1, 0, 3], 6: [4, 2, 5, 0, 1, 3] };
  return orders[n] ?? Array.from({ length: n }, (_, i) => i);
}

/** Put in order: single words make a sentence, so they line up beside each other; longer items stand under each other. */
export const inLine = (a: Pick<Activity, 'choices'>): boolean => a.choices.length > 0 && a.choices.every((c) => c.trim().length <= 14 && !/\s/.test(c.trim()));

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
    case 'blank': {
      const n = blankCount(a.sentence);
      if (!n) return 'Put a blank in the sentence';
      if (n > MAX_BLANKS) return `At most ${MAX_BLANKS} blanks`;
      if (items.slice(0, n).some((x) => !x.trim())) return 'A blank has no word';
      const extra = items.slice(n);
      if (extra.some((x) => !x.trim())) return 'An extra word is empty';
      if (items.length < 2) return 'Add an extra word, so the child has something to choose from';
      if (items.length > MAX_ITEMS) return `At most ${MAX_ITEMS} words`;
      return extra.some((x) => items.slice(0, n).some((y) => same(x, y))) ? 'An extra word is also a right answer' : '';
    }
    case 'hotspot':
      if (!a.pictureId) return 'Add the picture';
      return a.spots?.length ? '' : 'Mark the right place on the picture';
    case 'drag': {
      const boxes = a.boxes ?? [];
      if (boxes.length < MIN_BOXES || boxes.length > MAX_BOXES) return `Needs ${MIN_BOXES} or ${MAX_BOXES} boxes`;
      if (boxes.some((x) => !x.trim())) return 'A box has no name';
      if (repeated(boxes)) return 'Two boxes have the same name';
      if (items.length < 2 || items.length > MAX_ITEMS) return `Needs 2 to ${MAX_ITEMS} items`;
      if (items.some((x) => !x.trim())) return 'An item is empty';
      if (repeated(items)) return 'Two items are the same';
      return items.some((_, i) => boxes[a.into?.[i] ?? -1] === undefined) ? 'Choose the box of each item' : '';
    }
    case 'dropdown': {
      const n = blankCount(a.sentence), lists = a.lists ?? [];
      if (!n) return 'Put a blank in the sentence';
      if (n > MAX_BLANKS) return `At most ${MAX_BLANKS} blanks`;
      if (lists.length !== n) return 'Each blank needs its own list';
      for (const l of lists) {
        if (l.options.length < 2 || l.options.length > 4) return 'A list needs 2 to 4 words';
        if (l.options.some((x) => !x.trim())) return 'A word in a list is empty';
        if (repeated(l.options)) return 'A list has the same word twice';
        if (l.options[l.answer] === undefined) return 'Tick the right word of each list';
      }
      return '';
    }
    case 'slider': {
      const s = a.slider;
      if (!s || ![s.min, s.max, s.step, s.value].every(Number.isInteger)) return 'Write the numbers of the slider, whole numbers only';
      if (s.max <= s.min) return 'The last number must be higher than the first';
      if (s.step <= 0 || (s.max - s.min) % s.step) return 'The steps do not fit between the first and last number';
      if ((s.max - s.min) / s.step > MAX_STEPS) return `At most ${MAX_STEPS} steps: make each step bigger`;
      if (s.value === s.min) return 'The right number cannot be the first one: the slider starts there';
      return s.value < s.min || s.value > s.max || (s.value - s.min) % s.step ? 'The slider never stops at the right number' : '';
    }
    case 'multi': {
      if (items.length < 2 || items.length > MAX_ITEMS) return `Needs 2 to ${MAX_ITEMS} choices`;
      if (items.some((_, i) => !choiceFilled(a, i))) return 'A choice is empty';
      // A choice can be a picture or a sound without words: only words are compared.
      if (repeated(items.filter((x) => x.trim()))) return 'Two choices are the same';
      return (a.answers ?? []).some((i) => items[i] !== undefined) ? '' : 'Tick every right answer';
    }
    default:
      return '';
  }
}

// ---------- The child's answer ----------

/** What the child did on the board so far. */
export interface BoardAnswer {
  /** The item at each place, the word or option in each blank, or the box of each item. */
  put: Record<number, number>;
  /** Tap the picture: where, in percent. */
  at?: { x: number; y: number };
  value?: number;
}

export const NO_ANSWER: BoardAnswer = { put: {} };

/** How many pieces the child puts down. */
export function pieceCount(a: Activity): number {
  switch (a.kind) {
    case 'blank':
      return blankCount(a.sentence);
    case 'dropdown':
      return a.lists?.length ?? 0;
    default:
      return a.choices.length;
  }
}

/** The child has answered all of it, so SURIIN can check it. */
export function answered(a: Activity, x: BoardAnswer): boolean {
  if (a.kind === 'hotspot') return !!x.at;
  if (a.kind === 'slider') return x.value !== undefined;
  // Multiple Select: how many are right is not told, so one chosen is enough to check.
  if (a.kind === 'multi') return Object.keys(x.put).length > 0;
  return Object.keys(x.put).length === pieceCount(a);
}

/** Whether piece [k] (a place, a blank or an item) has its right value. */
export function pieceRight(a: Activity, k: number, v: number | undefined): boolean {
  if (v === undefined) return false;
  switch (a.kind) {
    case 'blank':
      return same(a.choices[v] ?? '', a.choices[k] ?? '');
    case 'drag':
      return a.into?.[k] === v;
    case 'dropdown':
      return a.lists?.[k]?.answer === v;
    case 'multi':
      return !!a.answers?.includes(k);
    default:
      return v === k;
  }
}

/** Whether a tap at (x, y) is on one of the right places. Heights count in percent of the width, so a place is round. */
export function onSpot(a: Pick<Activity, 'spots' | 'pictureRatio'>, at: { x: number; y: number }): boolean {
  const ratio = a.pictureRatio || 1;
  return (a.spots ?? []).some((s) => Math.hypot(at.x - s.x, (at.y - s.y) / ratio) <= s.r);
}

export function boardRight(a: Activity, x: BoardAnswer): boolean {
  if (!answered(a, x)) return false;
  if (a.kind === 'hotspot') return onSpot(a, x.at!);
  if (a.kind === 'slider') return x.value === a.slider?.value;
  if (a.kind === 'multi') return Object.keys(x.put).length === a.answers?.length && Object.keys(x.put).every((k) => pieceRight(a, +k, 1));
  return Array.from({ length: pieceCount(a) }, (_, k) => k).every((k) => pieceRight(a, k, x.put[k]));
}

/** After a miss: the right pieces stay where they are, the wrong ones come off. */
export function keepRight(a: Activity, x: BoardAnswer): BoardAnswer {
  return { put: Object.fromEntries(Object.entries(x.put).filter(([k, v]) => pieceRight(a, +k, v))) };
}

/** The right answer on the board, shown after the last miss. */
export function rightAnswer(a: Activity): BoardAnswer {
  if (a.kind === 'hotspot') return { put: {}, at: a.spots?.[0] && { x: a.spots[0].x, y: a.spots[0].y } };
  if (a.kind === 'slider') return { put: {}, value: a.slider?.value };
  if (a.kind === 'multi') return { put: Object.fromEntries((a.answers ?? []).map((k) => [k, 1])) };
  const of = (k: number) => {
    if (a.kind === 'drag') return a.into?.[k] ?? 0;
    if (a.kind === 'dropdown') return a.lists?.[k]?.answer ?? 0;
    return k;
  };
  return { put: Object.fromEntries(Array.from({ length: pieceCount(a) }, (_, k) => [k, of(k)])) };
}

/** The right answer in words, for the sheet after the last miss. */
export function rightText(a: Activity, english = false): string {
  switch (a.kind) {
    case 'order':
      return a.choices.map((c, i) => `${i + 1}) ${c}`).join('  ');
    case 'blank':
      return filledSentence(a.sentence, a.choices);
    case 'hotspot':
      return english ? 'in the circle on the picture' : 'nasa bilog sa larawan';
    case 'drag':
      return (a.boxes ?? []).map((b, j) => `${b}: ${a.choices.filter((_, i) => a.into?.[i] === j).join(', ') || '—'}`).join(' · ');
    case 'dropdown':
      return filledSentence(
        a.sentence,
        (a.lists ?? []).map((l) => l.options[l.answer] ?? ''),
      );
    case 'slider':
      return String(a.slider?.value ?? '');
    case 'multi':
      return (a.answers ?? []).map((i) => choiceName(a, i)).join(', ');
    default:
      return '';
  }
}

/** A choice in words: its own, or its letter when it is only a picture or a sound. */
export function choiceName(a: Pick<Activity, 'choices'>, i: number): string {
  return a.choices[i]?.trim() || String.fromCharCode(65 + i);
}

export function filledSentence(sentence: string | undefined, words: string[]): string {
  return sentencePieces(sentence)
    .map((p, i, all) => p + (i < all.length - 1 ? (words[i] ?? '') : ''))
    .join('')
    .trim();
}

// ---------- Making the question ----------

/** Every board field cleared: what a question of another type starts from. */
export const NO_PARTS: BoardParts = {
  sentence: undefined,
  pictureId: undefined,
  pictureBytes: undefined,
  pictureRatio: undefined,
  spots: undefined,
  boxes: undefined,
  into: undefined,
  lists: undefined,
  slider: undefined,
  answers: undefined,
};

/** The question's picture stays when its new type has one too. */
export function keptPicture(from: Activity, to: string): Pick<Activity, 'pictureId' | 'pictureBytes' | 'pictureRatio'> {
  const has = (kind: string) => kind === 'hotspot' || LOOKS.includes(kind);
  return from.pictureId && has(from.kind ?? 'choice') && has(to) ? { pictureId: from.pictureId, pictureBytes: from.pictureBytes, pictureRatio: from.pictureRatio } : {};
}

/** A question changed to this type: the words it had are kept where the new type can use them. */
export function startBoard(kind: BoardKind, a: Activity): Partial<Activity> {
  const words = ['truefalse', 'hotspot', 'slider'].includes(a.kind ?? '') ? [] : a.choices.filter((c) => c.trim()).slice(0, MAX_ITEMS);
  const list = (n: number) => Array.from({ length: Math.max(n, words.length) }, (_, i) => words[i] ?? '');
  const base: Partial<Activity> = { ...NO_PARTS, ...keptPicture(a, kind), kind, answer: 0, pairs: undefined, choiceMedia: undefined };
  switch (kind) {
    case 'order':
      return { ...base, choices: list(MIN_ITEMS) };
    // The words wait as extra words until the sentence has its blanks.
    case 'blank':
      return { ...base, sentence: blankCount(a.sentence) ? a.sentence : '', choices: blankCount(a.sentence) ? list(blankCount(a.sentence) + 1) : list(1).slice(0, 2) };
    case 'hotspot':
      return { ...base, spots: [], ...olderApps('hotspot', {}) };
    case 'drag':
      return { ...base, boxes: ['', ''], choices: list(4), into: list(4).map(() => -1) };
    case 'dropdown': {
      const lists = Array.from({ length: blankCount(a.sentence) }, (_, i) => ({ options: [words[i] ?? '', ''], answer: 0 }));
      return { ...base, sentence: lists.length ? a.sentence : '', lists, ...olderApps('dropdown', { lists }) };
    }
    case 'slider': {
      const slider = { min: 0, max: 20, step: 1, value: 10 };
      return { ...base, slider, ...olderApps('slider', { slider }) };
    }
    // The choices stay as they are, with their pictures and sounds, and so does the one that was right.
    case 'multi': {
      const taps = (a.kind ?? 'choice') === 'choice';
      const choices = taps ? [...a.choices, ...Array.from({ length: Math.max(0, MIN_ITEMS - a.choices.length) }, () => '')] : list(MIN_ITEMS);
      const right = taps && choices[a.answer] !== undefined ? a.answer : 0;
      return { ...base, choices, choiceMedia: taps ? tidyChoiceMedia(a.choiceMedia ?? [], choices.length) : undefined, answers: [right], answer: right };
    }
  }
}

/**
 * A question answered another way. Choices keep their words; true or false gets the two words in the lesson's language;
 * matching starts from the choices as its right-hand side; a board keeps the words it can use.
 */
export function asType(a: Activity, kind: ActivityKind, language?: string): Activity {
  if ((a.kind ?? 'choice') === kind) return a;
  const board = boardKind(kind);
  if (board) return { ...a, ...startBoard(board.key, a) };
  const base: Activity = { ...a, ...NO_PARTS, ...keptPicture(a, kind), kind, answer: 0, pairs: undefined, choiceMedia: undefined };
  if (kind === 'truefalse') return { ...base, choices: trueFalseWords(language) };
  // These have no words of the teacher's own to take along.
  const bare = ['truefalse', 'hotspot', 'slider'].includes(a.kind ?? '');
  const words = bare ? [] : a.kind === 'match' ? (a.pairs ?? []).map((p) => p.right) : a.choices;
  if (kind === 'match') {
    const n = bare ? 3 : Math.max(MIN_PAIRS, Math.min(MAX_PAIRS, words.length));
    const pairs: MatchPair[] = Array.from({ length: n }, (_, j) => ({ left: '', right: words[j] ?? '' }));
    return { ...base, pairs, choices: pairs.map((p) => p.right) };
  }
  const choices = words.slice(0, MAX_CHOICES);
  // Multiple Select: its first right choice stays the right one, and the choices keep their pictures and sounds.
  const multi = a.kind === 'multi' ? { answer: choices[a.answer] === undefined ? 0 : a.answer, choiceMedia: tidyChoiceMedia(a.choiceMedia ?? [], choices.length) } : {};
  return { ...base, kind: undefined, choices: choices.length >= MIN_CHOICES ? choices : ['', '', ''], ...multi };
}

/** The tap question a phone with an older app shows for a type that has no choices of its own. */
export function olderApps(kind: BoardKind, parts: BoardParts): Pick<Activity, 'choices' | 'answer'> {
  if (kind === 'dropdown') {
    const first = parts.lists?.[0];
    return first ? { choices: first.options, answer: first.answer } : { choices: ['', ''], answer: 0 };
  }
  if (kind === 'slider' && parts.slider) {
    const { min, max, step, value } = parts.slider;
    const near = [value - step, value, value + step].filter((v) => v >= min && v <= max);
    return { choices: near.map(String), answer: Math.max(0, near.indexOf(value)) };
  }
  return { choices: ['Nakita ko na', 'Hindi pa'], answer: 0 };
}

/**
 * The sentence changed: its blanks keep their words. [at] is the place of a blank just put in with the button; a blank
 * typed by hand counts as the last one.
 */
export function withSentence(a: Activity, sentence: string, at?: number): Partial<Activity> {
  const was = blankCount(a.sentence), now = blankCount(sentence);
  const fit = <T>(list: T[], fresh: () => T): T[] => {
    const out = [...list];
    if (now > was) out.splice(at ?? was, 0, ...Array.from({ length: now - was }, fresh));
    if (now < was) out.splice(now, was - now);
    return out.slice(0, 12); // More than a question may have: the checks say so, and it still saves.
  };
  if (a.kind === 'dropdown') {
    const lists = fit(a.lists ?? [], () => ({ options: ['', ''], answer: 0 }));
    return { sentence, lists, ...olderApps('dropdown', { lists }) };
  }
  return { sentence, choices: fit(a.choices, () => '') };
}

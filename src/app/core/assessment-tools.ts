/**
 * AHA's assessment tools as teachers edit them (Plan 14, steps 9 to 11; AHA's answer of 16 December 2026: "give the
 * teachers access to edit the assessment tools at any time"): the TaRL Literacy cards, the TaRL Numeracy cards and the
 * items of the Alpabasa test. The cards, the headings on them and every version come from the Pocket Lessons server
 * (GET /assessment-tools/…): none of AHA's text is in this file, or anywhere in the portal's own code.
 *
 * The parts of a card and their headings, the level names, the number of Alpabasa items and the scoring stay AHA's.
 */
import { fmtDateTime } from './admin-models';
import { AhaLang } from './aha-cards';

export type ToolName = 'literacy' | 'numeracy' | 'alpabasa';
export const TOOL_NAME: Record<ToolName, string> = { literacy: 'TaRL Literacy', numeracy: 'TaRL Numeracy', alpabasa: 'Alpabasa' };

/** One card: the tool, its language and its number. The Alpabasa test is one set of items ("fil", 1). */
export interface ToolKey {
  tool: ToolName;
  lang: AhaLang;
  card: number;
}
export const toolPath = (k: ToolKey) => `/assessment-tools/${k.tool}/${k.lang}/${k.card}`;

/** What a card holds, part by part: lines, words and letters; numbers; and pairs (a subtraction, a division). */
export type Item = string | number | [number, number];
export type ToolText = Record<string, Item[]>;

/** An edit in use: which version, who made it and when. */
export interface Edited {
  id: string;
  no: number;
  by: string;
  at: string;
}
/** A version of a card; without content it brought AHA's original back. */
export interface ToolVersion extends Edited {
  content: ToolText | null;
}
/** AHA's headings for the parts, by part ("skills": the six sound skills of the Alpabasa test). */
export type Heads = { [part: string]: string | { slide: string; name: string }[] };

/** GET /assessment-tools/:tool/:lang/:card */
export interface ToolInfo extends ToolKey {
  name: string;
  canEdit: boolean;
  heads: Heads;
  original: ToolText;
  /** The edit in use; null: AHA's original. */
  inUse: string | null;
  versions: ToolVersion[];
}
/** GET /assessment-tools/:tool/:lang/:card/given: the card a test was given on. */
export interface GivenCard extends ToolKey {
  name: string;
  heads: Heads;
  content: ToolText;
  edited: Edited | null;
}
/** GET /assessment-tools: every card, and the edit in use. */
export interface AllTools {
  center: string;
  canEdit: boolean;
  tools: (ToolKey & { name: string; edited: Edited | null })[];
}

// ---------------------------------------------------------------- the parts of a card

export interface Part {
  key: string;
  /** "text": one box, a line for each item; "lines": a box for each; "tiles": small boxes; "pairs": two numbers each. */
  kind: 'text' | 'lines' | 'tiles' | 'pairs';
  one: string;
  many: string;
  /** How many items the part takes, and how long one may be. The Alpabasa test keeps AHA's number (fixed). */
  max: number;
  long: number;
  fixed?: boolean;
  /** The numbers a box takes, for the numeracy cards. */
  from?: number;
  to?: number;
}

export const PARTS: Record<ToolName, Part[]> = {
  literacy: [
    { key: 'story', kind: 'text', one: 'story paragraph', many: 'story paragraphs', max: 10, long: 900 },
    { key: 'questions', kind: 'lines', one: 'question', many: 'questions', max: 6, long: 300 },
    { key: 'paragraph', kind: 'text', one: 'paragraph line', many: 'paragraph lines', max: 10, long: 200 },
    { key: 'words', kind: 'tiles', one: 'word', many: 'words', max: 24, long: 40 },
    { key: 'letters', kind: 'tiles', one: 'letter', many: 'letters', max: 30, long: 6 },
  ],
  numeracy: [
    { key: 'oneDigit', kind: 'tiles', one: '1-digit number', many: '1-digit numbers', max: 20, long: 1, from: 0, to: 9 },
    { key: 'twoDigit', kind: 'tiles', one: '2-digit number', many: '2-digit numbers', max: 20, long: 2, from: 10, to: 99 },
    { key: 'subtraction', kind: 'pairs', one: 'subtraction', many: 'subtractions', max: 6, long: 4, from: 0, to: 9999 },
    { key: 'division', kind: 'pairs', one: 'division', many: 'divisions', max: 6, long: 4, from: 1, to: 9999 },
    { key: 'problems', kind: 'lines', one: 'word problem', many: 'word problems', max: 6, long: 400 },
  ],
  alpabasa: [
    { key: 'pa', kind: 'tiles', one: 'sound item', many: 'sound items', max: 12, long: 60, fixed: true },
    { key: 'small', kind: 'tiles', one: 'small letter', many: 'small letters', max: 28, long: 4, fixed: true },
    { key: 'capital', kind: 'tiles', one: 'capital letter', many: 'capital letters', max: 28, long: 4, fixed: true },
    { key: 'decodable', kind: 'tiles', one: 'decodable word', many: 'decodable words', max: 5, long: 30, fixed: true },
    { key: 'sight', kind: 'tiles', one: 'sight word', many: 'sight words', max: 5, long: 30, fixed: true },
  ],
};

// ---------------------------------------------------------------- editing

/** A card while it is edited: what stands in each box. A pair has two boxes, one after the other. */
export type Draft = Record<string, string[]>;

export function toDraft(tool: ToolName, text: ToolText): Draft {
  return Object.fromEntries(PARTS[tool].map((p) => [p.key, (text[p.key] ?? []).flatMap((x) => (Array.isArray(x) ? x.map(String) : [String(x)]))]));
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();
const whole = (s: string) => (/^\d+$/.test(s) ? Number(s) : NaN);
const a = (one: string) => `${/^[aeiou]/i.test(one) ? 'An' : 'A'} ${one}`;

/**
 * The boxes as a card, and what is still wrong, part by part, in plain words (the server checks the same). An empty box
 * is left out of the card; the Alpabasa test keeps every item, as AHA's file has a column for each.
 */
export function readDraft(tool: ToolName, draft: Draft): { text: ToolText; problems: Record<string, string> } {
  const text: ToolText = {};
  const problems: Record<string, string> = {};
  for (const p of PARTS[tool]) {
    const boxes = (draft[p.key] ?? []).map(tidy);
    let wrong = '';
    const say = (m: string) => (wrong ||= m);
    let items: Item[];
    if (p.kind === 'pairs') {
      const pairs: [number, number][] = [];
      for (let i = 0; i < boxes.length; i += 2) {
        const [x, y] = [boxes[i], boxes[i + 1] ?? ''];
        if (!x && !y) continue;
        const [big, small] = [whole(x), whole(y)];
        if (!x || !y) say(`${a(p.one)} needs both numbers.`);
        else if (Number.isNaN(big) || Number.isNaN(small) || big > p.to! || small > (p.key === 'division' ? 999 : p.to!)) say(`Use whole numbers up to ${p.to}.`);
        else if (p.key === 'division' && !small) say('Nothing can be divided by 0.');
        else if (big < small) say(p.key === 'division' ? 'The number inside the bracket is the bigger one.' : 'The top number is the bigger one.');
        pairs.push([big, small]);
      }
      items = pairs;
    } else if (p.from !== undefined) {
      const numbers = boxes.filter(Boolean).map(whole);
      if (numbers.some((n) => Number.isNaN(n) || n < p.from! || n > p.to!)) say(`${a(p.one)} is ${p.from} to ${p.to}.`);
      items = numbers;
    } else {
      if (p.fixed && (boxes.some((b) => !b) || boxes.length !== p.max)) say(`Every item stays: AHA’s file has a column for each of the ${p.max} ${p.many}.`);
      const lines = p.fixed ? boxes : boxes.filter(Boolean);
      if (lines.some((s) => s.length > p.long)) say(`${a(p.one)} can be ${p.long} characters long at most.`);
      items = lines;
    }
    if (!items.length) say(`The card needs at least one ${p.one}.`);
    if (items.length > p.max) say(`The card takes ${p.max} ${p.many} at most.`);
    text[p.key] = items;
    if (wrong) problems[p.key] = wrong;
  }
  return { text, problems };
}

const key = (x: Item) => JSON.stringify(x);
/** The same card: every part holds the same, in the same order. */
export const sameText = (x: ToolText, y: ToolText): boolean => Object.keys(x).every((p) => JSON.stringify(x[p]) === JSON.stringify(y[p]));

/** The items of a part that AHA's original does not have, by place (a word moved or taken off marks no other). */
export function newIn(part: Item[], original: Item[]): boolean[] {
  const left = original.map(key);
  return part.map((x) => {
    const at = left.indexOf(key(x));
    if (at < 0) return true;
    left.splice(at, 1);
    return false;
  });
}

/** What is different from AHA's original, in a few words: ["the story", "1 question", "2 words"]. */
export function changesIn(tool: ToolName, text: ToolText, original: ToolText): string[] {
  return PARTS[tool].flatMap((p) => {
    const now = text[p.key] ?? [],
      was = original[p.key] ?? [];
    if (JSON.stringify(now) === JSON.stringify(was)) return [];
    if (p.kind === 'text') return [p.key === 'story' ? 'the story' : 'the paragraph'];
    const n = Math.max(newIn(now, was).filter(Boolean).length, newIn(was, now).filter(Boolean).length);
    return [n ? `${n} ${n === 1 ? p.one : p.many}` : `the order of the ${p.many}`];
  });
}

/** "16 Dec 2026, 2:10 PM" */
export const editedAt = fmtDateTime;

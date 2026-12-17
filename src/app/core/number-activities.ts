import { FORMAT_KINDS, FormatKind, isFormat, newFormatSet, nextFormat } from './child-tasks';
import { AnswerType, Block, SetBlock, SetItem, SetKind } from './models';
import { englishWords, filipinoWords } from './number-words';
import { isOwn } from './own-words';
import { TARL_KINDS, TarlKind, buildTarl, finishItems, isTarl, nextTarl, tarlStarters } from './tarl-activities';

export { englishWords, filipinoWords };

/**
 * The number activities of a numeracy lesson (mock-ups B1–B8, approved 27 Nov 2026). Each is a numbered activity
 * ("set") whose items keep a prompt and an answer, so checking, results and the end screen work as for Quick
 * Practice; the extra fields say what the phone draws. The portal makes each item's words and its 3 choices from
 * what the teacher types, so the phone only shows them.
 */

export interface KindInfo {
  key: SetKind;
  /** The English name (teachers) and the Filipino name (the child's screen; drafts for AHA to check). */
  label: string;
  fil: string;
  /** The name on the ribbon's button, when the whole one is too long for it. */
  short?: string;
  /** What the child does. */
  hint: string;
  /** The AHA levels it suits (a proposal). */
  levels: string;
  /** A picture for the menu. */
  icon: string;
  /** How the child answers: three choices or the number pad. */
  answer: AnswerType;
  /** The line at the top of the activity. */
  instruction: string;
  /** The child's title and top line in an English lesson. */
  en?: { title: string; instruction: string };
  /** One of AHA's TaRL activities: from the Numeracy or the Literacy Activity Guide. */
  group?: 'numeracy' | 'literacy';
  /** The minutes AHA's activity guide suggests, from and to. */
  minutes?: readonly [number, number];
}

export const KINDS: KindInfo[] = [
  { key: 'count', label: 'Count and Tap', fil: 'Bilangin at Pindutin', hint: 'Tap each object to count it, then tap the right number.', levels: 'Beginner', icon: 'mango', answer: 'choice', instruction: 'Pindutin ang bawat isa, saka piliin kung ilan lahat.' },
  { key: 'hear', label: 'Hear and Find', fil: 'Pakinggan at Hanapin', hint: 'Hear a number, then tap the right numeral out of 3.', levels: '1-Digit · 2-Digit', icon: 'notes', answer: 'choice', instruction: 'Pakinggan. Pindutin ang tamang numero.' },
  { key: 'bundles', label: 'Sticks and Bundles', fil: 'Patpat at Bigkis', hint: 'Count bundles of ten and loose sticks: tens and ones.', levels: '2-Digit', icon: 'pencil', answer: 'choice', instruction: 'Pindutin ang tamang numero.', minutes: [10, 15] },
  { key: 'between', label: 'Before, After, Between', fil: 'Bago, Pagkatapos, Pagitan', hint: 'Find the missing number on a number line.', levels: '1-Digit · 2-Digit', icon: 'numbers', answer: 'choice', instruction: 'Hanapin ang nawawalang numero.' },
  { key: 'takeaway', label: 'Take-Away Stories', fil: 'Kuwento ng Pagbawas', hint: 'Some fly or walk away. How many are left?', levels: 'Subtraction', icon: 'bird', answer: 'number', instruction: 'Basahin ang kuwento. Ilan ang natira?' },
  { key: 'share', label: 'Fair Sharing', fil: 'Hatian nang Pantay', hint: 'Share things equally on plates. How many each?', levels: 'Division', icon: 'candy', answer: 'choice', instruction: 'Hatiin nang pantay. Ilan ang bawat isa?', minutes: [10, 15] },
  { key: 'story', label: 'Word Problems Read Aloud', fil: 'Kuwentong Problema', hint: 'A short story in your voice, answered on a number pad.', levels: 'Word Problem', icon: 'open-book', answer: 'number', instruction: 'Pakinggan ang kuwento. Isulat ang sagot.' },
  ...TARL_KINDS,
  ...FORMAT_KINDS,
  { key: 'practice', label: 'Quick Practice', fil: 'Quick Practice', hint: 'Type pad, word tiles or choices, checked against your answer key.', levels: 'All levels', icon: 'memo', answer: 'number', instruction: '' },
];

/** One of AHA's learning-level columns in a TaRL Activity Guide, with its activities the app has. */
export interface AhaLevel {
  /** The column's name, as in AHA's list. */
  level: string;
  kinds: KindInfo[];
}

const byKey = (...keys: SetKind[]) => keys.map((key) => KINDS.find((k) => k.key === key)!);

/**
 * The activities sorted as on the last page of AHA's two TaRL Activity Guides: the guide, then its learning level, in
 * AHA's order. Sticks and Bundles is AHA's "Number with Bundles & Sticks", Fair Sharing its "Division Using Sticks".
 * Paragraph reading, copying, the syllable chart for the whole class and the Story level use Reading Pages and the
 * activities already here; AHA's list also names a "Word and Sentence Building", whose steps are in none of AHA's files.
 */
export const AHA_GUIDES: { name: string; levels: AhaLevel[] }[] = [
  {
    name: 'TaRL Numeracy',
    levels: [
      { level: 'Number Knowledge', kinds: byKey('chart', 'diary', 'jump', 'bundles', 'clap', 'wheel', 'expchart', 'expand', 'money') },
      { level: 'Addition + Subtraction', kinds: byKey('nine', 'addsticks', 'addmoney', 'oral', 'mindmap', 'toss') },
      { level: 'Multiplication + Division', kinds: byKey('times', 'ladder', 'table', 'zeros', 'frame', 'box', 'share', 'divchart', 'divmoney') },
    ],
  },
  {
    name: 'TaRL Literacy',
    levels: [
      { level: 'Whole Class', kinds: byKey('talk', 'picture', 'wordmap') },
      { level: 'Beginner + Letter', kinds: byKey('basket', 'flip', 'letterjump', 'tictac', 'lettermap', 'syllables', 'rhyme', 'build') },
      { level: 'Word + Paragraph', kinds: byKey('correct', 'whatsnext', 'paragraph') },
    ],
  },
];

/** The number activities that are not in AHA's guides (nor in its lesson format, core/child-tasks.ts). */
export const OTHER_KINDS: KindInfo[] = KINDS.filter((k) => k.key !== 'practice' && !isFormat(k.key) && !AHA_GUIDES.some((g) => g.levels.some((l) => l.kinds.includes(k))));

export function kindInfo(kind: SetKind | undefined): KindInfo {
  return KINDS.find((k) => k.key === (kind ?? 'practice')) ?? KINDS[KINDS.length - 1];
}

/** Objects to count, take away or share: the picture key, its Filipino and English names, and how it leaves. */
export const OBJECTS: { key: string; fil: string; en: string; leave: string }[] = [
  { key: 'mango', fil: 'mangga', en: 'mangoes', leave: 'Kinain ang' },
  { key: 'bird', fil: 'ibon', en: 'birds', leave: 'Lumipad ang' },
  { key: 'candy', fil: 'kendi', en: 'candies', leave: 'Kinain ang' },
  { key: 'fish', fil: 'isda', en: 'fish', leave: 'Lumangoy palayo ang' },
  { key: 'bread', fil: 'tinapay', en: 'pieces of bread', leave: 'Kinain ang' },
  { key: 'coin', fil: 'barya', en: 'coins', leave: 'Ginastos ang' },
  { key: 'balloon', fil: 'lobo', en: 'balloons', leave: 'Lumipad ang' },
  { key: 'butterfly', fil: 'paruparo', en: 'butterflies', leave: 'Lumipad ang' },
  { key: 'pencil', fil: 'lapis', en: 'pencils', leave: 'Ipinahiram ang' },
  { key: 'star', fil: 'bituin', en: 'stars', leave: 'Nawala ang' },
  { key: 'hibiscus', fil: 'bulaklak', en: 'flowers', leave: 'Pinitas ang' },
  { key: 'kite', fil: 'saranggola', en: 'kites', leave: 'Lumipad ang' },
];

export function objectOf(key: string | undefined) {
  return OBJECTS.find((o) => o.key === key) ?? OBJECTS[0];
}

// ------------------------------------------------------------------ choices

const int = (s: string | undefined) => (s !== undefined && /^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);
const reversed = (n: number) => Number(String(n).split('').reverse().join(''));
const digitSum = (n: number) => String(n).split('').reduce((s, d) => s + Number(d), 0);

/**
 * The 3 choices: the answer and the first two other numbers from the list that are new and not below `min`, in
 * order from smallest to largest.
 */
export function pickChoices(answer: number, candidates: number[], min = 0): string[] {
  const out = [answer];
  for (const c of [...candidates, answer + 1, answer + 2, answer + 3, answer - 1, answer - 2]) {
    if (out.length === 3) break;
    if (Number.isInteger(c) && c >= min && !out.includes(c)) out.push(c);
  }
  return out.sort((a, b) => a - b).map(String);
}

/** Wrong choices made like a child's real mistakes, varied by the item's number so the answer is not always in the middle. */
function candidatesFor(kind: SetKind, answer: number, it: SetItem): number[] {
  const v = it.n % 3;
  switch (kind) {
    case 'count':
      return [[answer - 1, answer + 1], [answer + 1, answer + 2], [answer - 1, answer - 2]][v];
    case 'between':
      return [[answer - 2, answer + 2], [answer + 2, answer + 4], [answer - 2, answer - 4]][v];
    case 'hear': {
      const tens = v === 1 ? [answer - 10, answer + 10] : [answer + 10, answer - 10];
      return [answer >= 10 && reversed(answer) !== answer && answer % 10 ? reversed(answer) : NaN, ...tens, answer + 1];
    }
    case 'bundles':
      return [digitSum(answer), answer % 10 ? reversed(answer) : NaN, answer + 10, answer - 10];
    case 'share':
      return [it.groups ?? NaN, it.total ?? NaN, answer + 1, answer - 1];
    default:
      return [];
  }
}

// ------------------------------------------------------------------ making the items

/** What the teacher types for one item, by kind (the rest is made from it). */
export interface ItemInput {
  /** count: how many; hear, bundles, between: the number; story: the answer. */
  number?: number;
  icon?: string;
  ask?: 'before' | 'after' | 'between';
  total?: number;
  take?: number;
  groups?: number;
}

/**
 * An item made whole from its kind and the teacher's numbers: the words the child sees, the answer and the 3
 * choices. Anything the teacher wrote by hand in `prompt` is kept unless the numbers changed.
 * `english`: an English lesson, for the words the TaRL activities make (core/tarl-activities.ts).
 */
export function buildItem(kind: SetKind, it: SetItem, english = false): SetItem {
  if (isTarl(kind)) return buildTarl(kind, it, english);
  const out: SetItem = { ...it };
  const obj = objectOf(it.icon);
  switch (kind) {
    case 'count': {
      const n = clamp(it.count ?? int(it.answer), 1, 20);
      Object.assign(out, { icon: obj.key, count: n, prompt: 'Ilan lahat?', answer: String(n) });
      break;
    }
    case 'hear': {
      const n = clamp(int(it.answer), 0, 1000);
      Object.assign(out, { answer: String(n), prompt: `${filipinoWords(n)}\n${englishWords(n)}` });
      break;
    }
    case 'bundles': {
      const n = clamp(int(it.answer), 1, 99);
      Object.assign(out, { answer: String(n), prompt: 'Ilan lahat ang patpat?' });
      break;
    }
    case 'between': {
      const ask = it.ask ?? 'between';
      const n = clamp(int(it.answer), ask === 'after' ? 1 : 0, 999);
      const prompt = ask === 'before' ? `Anong numero ang bago sa ${n + 1}?` : ask === 'after' ? `Anong numero ang pagkatapos ng ${n - 1}?` : `Anong numero ang nasa pagitan ng ${n - 1} at ${n + 1}?`;
      Object.assign(out, { ask, answer: String(n), prompt });
      break;
    }
    case 'takeaway': {
      const total = clamp(it.total ?? 5, 1, 20);
      const take = clamp(it.take ?? 1, 0, total);
      Object.assign(out, { icon: obj.key, total, take, answer: String(total - take), prompt: `May ${total} na ${obj.fil}. ${obj.leave} ${take}.` });
      break;
    }
    case 'share': {
      const groups = clamp(it.groups ?? 2, 2, 6);
      const total = clamp(it.total ?? groups * 2, groups, 30);
      Object.assign(out, { icon: obj.key, total, groups, answer: String(Math.floor(total / groups)), prompt: `Hatiin ang ${total} ${obj.fil} sa ${groups} plato.` });
      break;
    }
    default:
      return out;
  }
  const answer = int(out.answer);
  if (kind !== 'takeaway') out.choices = pickChoices(answer, candidatesFor(kind, answer, out), kind === 'count' || kind === 'share' ? 1 : 0);
  else delete out.choices;
  return out;
}

/** Fair Sharing only works when the things share out evenly. */
export function unevenShare(it: SetItem): boolean {
  return !!it.groups && !!it.total && it.total % it.groups !== 0;
}

function clamp(n: number, lo: number, hi: number): number {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo;
}

/** Starting items for a new activity of a kind: made-up numbers the teacher changes. */
const STARTERS: Record<Exclude<SetKind, 'practice' | 'story' | TarlKind | FormatKind>, Partial<SetItem>[]> = {
  count: [{ count: 3, icon: 'mango' }, { count: 5, icon: 'bird' }, { count: 7, icon: 'candy' }],
  hear: [{ answer: '12' }, { answer: '34' }, { answer: '58' }],
  bundles: [{ answer: '23' }, { answer: '34' }, { answer: '41' }],
  between: [{ answer: '6', ask: 'between' }, { answer: '15', ask: 'before' }, { answer: '20', ask: 'after' }],
  takeaway: [{ total: 9, take: 3, icon: 'bird' }, { total: 6, take: 2, icon: 'mango' }, { total: 8, take: 5, icon: 'balloon' }],
  share: [{ total: 12, groups: 3, icon: 'candy' }, { total: 8, groups: 2, icon: 'mango' }, { total: 10, groups: 5, icon: 'coin' }],
};

/** A new activity of a kind, ready to change: its name, top line, way of answering and three starter items. */
export function newKindSet(kind: SetKind, english = false): SetBlock {
  const info = kindInfo(kind);
  if (isFormat(kind)) return newFormatSet(kind, english);
  if (isTarl(kind)) {
    const own = english && info.en ? info.en : { title: info.fil, instruction: info.instruction };
    // The talking and writing activities are read by the teacher, not marked by the phone (core/own-words.ts).
    return { type: 'set', kind, title: own.title, instruction: own.instruction, answer: info.answer, items: tarlStarters(kind, english), ...(isOwn(kind) ? { where: 'paper', paper: 'phone' } : {}) };
  }
  if (kind === 'practice') {
    return { type: 'set', title: 'Activity', instruction: '', answer: 'number', items: [1, 2, 3].map((n) => ({ n, prompt: '', answer: '' })) };
  }
  const items: SetItem[] =
    kind === 'story'
      ? [1, 2].map((n) => ({ n, prompt: '', answer: '' }))
      : STARTERS[kind].map((s, i) => buildItem(kind, { n: i + 1, prompt: '', answer: '', ...s }));
  return { type: 'set', kind, title: info.fil, instruction: info.instruction, answer: info.answer, items };
}

/** A new item at the end of an activity, numbered after the last, like the one before it. */
export function nextItem(set: SetBlock, english = false): SetItem {
  const kind = set.kind ?? 'practice';
  const last = set.items[set.items.length - 1];
  const n = (last?.n ?? 0) + 1;
  if (isFormat(kind)) return nextFormat(kind, set.items, n);
  if (isTarl(kind)) return nextTarl(kind, last, n, english);
  if (kind === 'practice' || kind === 'story') return { n, prompt: '', answer: '' };
  const { audioId, audioBytes, audioSeconds, ...copy } = last ?? ({} as SetItem);
  void audioId;
  void audioBytes;
  void audioSeconds;
  return buildItem(kind, { ...copy, n, prompt: '', answer: last?.answer ?? '' });
}

/**
 * The time AHA's activity guides give the activities on these pages, in seconds (the longer of "10 to 15 minutes");
 * 0 when none of them is in the guides.
 */
export function guideSeconds(pages: readonly { blocks?: Block[] }[]): number {
  let minutes = 0;
  for (const p of pages) for (const b of p.blocks ?? []) if (b.type === 'set' && b.items.length) minutes += kindInfo(b.kind).minutes?.[1] ?? 0;
  return minutes * 60;
}

/** A changed activity made whole again: what its questions share (the nine flash cards) follows them. */
export function finishSet(set: SetBlock): SetBlock {
  const items = finishItems(set);
  return items === set.items ? set : { ...set, items };
}

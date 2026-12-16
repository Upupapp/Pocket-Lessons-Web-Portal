import { SetItem, SetKind } from './models';
import { englishWords, filipinoWords } from './number-words';

/**
 * The rest of AHA's TaRL number and letter activities (Plan 15): multiplication and division, the box on the floor, the
 * number wheel, the expansion chart, the number diary, the ball and the basket. Their steps follow AHA's activity guides
 * and session guides; their pictures are in shared/tarl-board.ts. Keep in step with the phone (lib/data/tarl_boards.dart,
 * lib/screens/child_board.dart). The example questions are made up for the portal; the teacher changes them.
 */
export type BoardKind = 'table' | 'zeros' | 'frame' | 'box' | 'ladder' | 'divchart' | 'divmoney' | 'jump' | 'wheel' | 'expchart' | 'diary' | 'toss' | 'letterjump' | 'basket';

const BOARDS = new Set<string>(['table', 'zeros', 'frame', 'box', 'ladder', 'divchart', 'divmoney', 'jump', 'wheel', 'expchart', 'diary', 'toss', 'letterjump', 'basket']);

export function isBoard(kind: SetKind | undefined): kind is BoardKind {
  return BOARDS.has(kind ?? '');
}

/** The games played on a box on the floor: the family can play them for real while the phone calls. */
export function isFloorGame(kind: SetKind | undefined): boolean {
  return kind === 'jump' || kind === 'letterjump';
}

/** Two numbers and a times sign. */
export function isTimes(kind: SetKind | undefined): boolean {
  return kind === 'zeros' || kind === 'frame' || kind === 'box' || kind === 'ladder';
}

const clamp = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo);
const whole = (s: string | undefined) => (s !== undefined && /^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);

/** The same order every time for the same question, so the preview and the phone show the same box. */
function mixed<T extends string>(list: T[], seed: number): T[] {
  const score = (x: string, i: number) => ([...x].reduce((s, c) => s * 7 + c.charCodeAt(0), 0) * 11 + i * 7 + seed * 13) % 101;
  return list.map((x, i) => ({ x, k: score(x, i), i })).sort((a, b) => a.k - b.k || a.i - b.i).map((o) => o.x);
}

// ------------------------------------------------------------------ worked sums, one box at a time

/** One box of a worked sum: what it asks, its answer, and (dividing) what the child does there. */
export interface Step {
  label: string;
  answer: string;
  does?: 'divide' | 'multiply' | 'subtract';
}

/** 35 ÷ 4 as AHA's drawing writes it: 0 and 0 under the 3, the 5 brought down, then 8, 32 and 3 left. */
export function longDivision(n: number, by: number) {
  const tens = Math.floor(n / 10);
  const q1 = Math.floor(tens / by);
  const r1 = tens - q1 * by;
  const down = r1 * 10 + (n % 10);
  const q2 = Math.floor(down / by);
  return { tens, ones: n % 10, q1, m1: q1 * by, r1, down, q2, m2: q2 * by, left: down - q2 * by };
}

/** The boxes the child fills, in AHA's order; empty for a question answered in one go. */
export function stepsOf(kind: SetKind | undefined, it: SetItem): Step[] {
  const a = it.total ?? 0;
  if (kind === 'frame' || kind === 'box') {
    const b = it.take ?? 0;
    const parts = kind === 'frame' ? [a % 10, a - (a % 10)] : [a - (a % 10), a % 10];
    return [...parts.map((p) => ({ label: `${b} × ${p}`, answer: String(b * p) })), { label: parts.map((p) => b * p).join(' + '), answer: String(a * b) }];
  }
  if (kind === 'divmoney') {
    const by = it.groups ?? 1;
    const d = longDivision(a, by);
    return [
      { label: `${d.tens} ÷ ${by}`, answer: String(d.q1), does: 'divide' },
      { label: `${d.q1} × ${by}`, answer: String(d.m1), does: 'multiply' },
      { label: `${d.tens} − ${d.m1}`, answer: String(d.r1), does: 'subtract' },
      { label: `${d.down} ÷ ${by}`, answer: String(d.q2), does: 'divide' },
      { label: `${d.q2} × ${by}`, answer: String(d.m2), does: 'multiply' },
      { label: `${d.down} − ${d.m2}`, answer: String(d.left), does: 'subtract' },
    ];
  }
  return [];
}

/** A box filled in: right when the number is. */
export function stepRight(step: Step, given: string): boolean {
  return whole(given) === whole(step.answer);
}

// ------------------------------------------------------------------ Multiplication Charts, and the chart for dividing

/** The rows on the screen: all ten to read or divide with, four with the number pad under them. */
export function chartRows(table: number, withPad: boolean): number[] {
  const from = withPad ? clamp(table - 3, 1, 7) : 1;
  return Array.from({ length: withPad ? 4 : 10 }, (_, i) => from + i);
}

/** The blank chart: of the table asked about, the answers still to come are empty, and the one asked now is the box. */
export function blankCells(items: SetItem[], at: number): { now: number; blank: number[] } {
  const here = items[at];
  return { now: here.take ?? 0, blank: items.flatMap((x, i) => (i > at && x.ask !== 'read' && x.total === here.total && x.take ? [x.take] : [])) };
}

// ------------------------------------------------------------------ Number Pattern with Zeroes

/** 200 → "2" and "00"; 0 and 7 have no zeros to add. */
export function splitZeros(n: number): { head: string; zeros: string } {
  const m = /^(\d*?[1-9])(0*)$/.exec(String(n));
  return m ? { head: m[1], zeros: m[2] } : { head: String(n), zeros: '' };
}

/** The product in two parts: the natural numbers' own answer, then all the zeros. */
export function zerosProduct(a: number, b: number): { head: string; zeros: string } {
  const x = splitZeros(a);
  const y = splitZeros(b);
  return { head: String(Number(x.head) * Number(y.head)), zeros: x.zeros + y.zeros };
}

/** The lines with the same natural numbers up to this one (four at most), so the pattern shows. */
export function patternLines(items: SetItem[], at: number): number[] {
  const key = (x: SetItem) => `${splitZeros(x.total ?? 0).head}×${splitZeros(x.take ?? 0).head}`;
  const mine = items.flatMap((x, i) => (i <= at && key(x) === key(items[at]) ? [i] : []));
  return mine.slice(-4);
}

// ------------------------------------------------------------------ Expansion Chart Reading

export const PATTERNS: { key: NonNullable<SetItem['ask']>; en: string; fil: string; arrow: string }[] = [
  { key: 'right', en: 'Left to right', fil: 'Mula kaliwa pakanan', arrow: '→' },
  { key: 'left', en: 'Right to left', fil: 'Mula kanan pakaliwa', arrow: '←' },
  { key: 'down', en: 'Top to bottom', fil: 'Mula itaas pababa', arrow: '↓' },
  { key: 'up', en: 'Bottom to top', fil: 'Mula ibaba pataas', arrow: '↑' },
  { key: 'zigzag', en: 'Zigzag', fil: 'Zigzag', arrow: '⇄' },
];

export function patternOf(ask: string | undefined) {
  return PATTERNS.find((p) => p.key === ask) ?? PATTERNS[0];
}

/** The chart's places: hundreds, tens and ones for three columns. */
export function chartPlaces(columns: number): number[] {
  return [1000, 100, 10, 1].slice(4 - clamp(columns, 2, 4));
}

/** The numbers in the order the pattern reads them. */
export function readingPath(ask: string | undefined, columns: number, from: number, to: number): number[] {
  const places = chartPlaces(columns);
  const rows = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const line = (r: number, back: boolean) => (back ? [...places].reverse() : places).map((p) => r * p);
  switch (ask) {
    case 'left':
      return rows.flatMap((r) => line(r, true));
    case 'down':
      return places.flatMap((p) => rows.map((r) => r * p));
    case 'up':
      return places.flatMap((p) => [...rows].reverse().map((r) => r * p));
    case 'zigzag':
      return rows.flatMap((r, i) => line(r, i % 2 === 1));
    default:
      return rows.flatMap((r) => line(r, false));
  }
}

// ------------------------------------------------------------------ the box on the floor

const LETTERS = ['A', 'B', 'K', 'D', 'E', 'G', 'H', 'I', 'L', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'U', 'W', 'Y', 'NG', 'Ñ', 'C', 'F', 'J', 'V'];
const SYLLABLES = 'bkdghlmnpst'.split('').flatMap((c) => [...'aeiou'].map((v) => c + v));

/** One letter (or NG) as a capital, or a syllable in small letters; '' for anything else. */
export function floorCard(text: string): string {
  const t = text.trim();
  if (/^([a-zñ]|ng)$/i.test(t)) return t.toUpperCase();
  return /^[a-zñ]{2,4}$/i.test(t) ? t.toLowerCase() : '';
}

/** What is called: one for a jump, up to four for a twister, none of them twice. */
export function calledCards(kind: 'jump' | 'letterjump', text: string, twister: boolean): string[] {
  const all = text.split(/[^A-Za-zÑñ0-9]+/).map((x) => (kind === 'jump' ? (/^[1-9]$/.test(x) ? x : '') : floorCard(x)));
  return [...new Set(all.filter(Boolean))].slice(0, twister ? 4 : 1);
}

/** The nine numbers, or 25 letters or syllables with those called among them, in places that change by question. */
export function floorCards(kind: 'jump' | 'letterjump', called: string[], n: number): string[] {
  if (kind === 'jump') return mixed(['1', '2', '3', '4', '5', '6', '7', '8', '9'], n);
  const fill = called.some((c) => c === c.toLowerCase()) ? SYLLABLES : LETTERS;
  const all = [...new Set([...called, ...mixed([...fill], 5)])].slice(0, 25);
  return mixed(all, n);
}

/** What goes on each card called: AHA's number twister puts the hands first, the letter twister starts with the jump. */
export type Limb = 'jump' | 'right-hand' | 'left-hand' | 'right-foot' | 'left-foot';
export function limbs(kind: SetKind | undefined, twister: boolean): Limb[] {
  if (!twister) return ['jump'];
  return kind === 'jump' ? ['right-hand', 'left-hand', 'right-foot', 'left-foot'] : ['jump', 'right-hand', 'left-hand', 'right-foot'];
}

export function limbName(l: Limb, english: boolean): string {
  const names: Record<Limb, [string, string]> = {
    jump: ['Jump on', 'Tumalon sa'],
    'right-hand': ['Right hand on', 'Kanang kamay sa'],
    'left-hand': ['Left hand on', 'Kaliwang kamay sa'],
    'right-foot': ['Right foot on', 'Kanang paa sa'],
    'left-foot': ['Left foot on', 'Kaliwang paa sa'],
  };
  return names[l][english ? 0 : 1];
}

// ------------------------------------------------------------------ Number Wheel

export const STONES = 9;

/** The number's hundreds, tens and ones: the stones in the outer, the middle and the inner circle. */
export function wheelDigits(n: number): [number, number, number] {
  return [Math.floor(n / 100) % 10, Math.floor(n / 10) % 10, n % 10];
}

export const digitSum = (n: number) => [...String(n)].reduce((s, d) => s + Number(d), 0);

/** Where the stones lie (the picture is 326 wide and 196 high, its middle at 163, 99); the last ones are outside. */
export function stonePlaces(counts: readonly number[]): { x: number; y: number; ring: number }[] {
  const round = (r: number, k: number) => {
    const a = ((-50 + k * 35) * Math.PI) / 180;
    return { x: Math.round(163 + r * Math.cos(a)), y: Math.round(99 + r * Math.sin(a)) };
  };
  const inner = [[163, 104], [149, 112], [177, 112], [163, 120], [150, 97], [176, 97], [140, 103], [186, 103], [163, 92]];
  const outside = [[24, 26], [302, 26], [24, 174], [302, 174], [46, 64], [280, 64], [46, 136], [280, 136], [20, 100]];
  return counts.flatMap((n, ring) =>
    Array.from({ length: clamp(n, 0, 9) }, (_, k) => ({ ring, ...(ring === 0 ? round(80, k) : ring === 1 ? round(49, k) : { x: (ring === 2 ? inner : outside)[k][0], y: (ring === 2 ? inner : outside)[k][1] }) })),
  );
}

// ------------------------------------------------------------------ Toss the Ball

const SIGN = { add: '+', take: '−', times: '×' } as const;

export function ballSum(it: SetItem): string {
  return `${it.total ?? 0} ${SIGN[it.op ?? 'add']} ${it.take ?? 0}`;
}

/** The answer in a full sentence, as AHA's game asks: "Ang 6 + 5 ay 11." */
export function ballSentence(it: SetItem, english: boolean, answer = it.answer): string {
  return english ? `${ballSum(it)} is ${answer}.` : `Ang ${ballSum(it)} ay ${answer}.`;
}

/** Three balls to pick from: the answer and two near it, smallest first. */
function ballChoices(it: SetItem, answer: number): string[] {
  const by = it.op === 'times' ? Math.max(1, it.total ?? 1) : 1;
  const near = [[-by, by], [by, 2 * by], [-by, -2 * by]][it.n % 3].map((d) => answer + d);
  const out = [answer];
  for (const c of [...near, answer + by, answer + 2 * by, answer + 1, answer + 2]) if (out.length < 3 && c >= 0 && !out.includes(c)) out.push(c);
  return out.sort((a, b) => a - b).map(String);
}

// ------------------------------------------------------------------ making the questions

/** A question made whole from what the teacher typed: its words, its answer, and what the phone draws. */
export function buildBoard(kind: BoardKind, it: SetItem, english = false): SetItem {
  const tr = (en: string, fil: string) => (english ? en : fil);
  switch (kind) {
    case 'table': {
      const total = clamp(it.total ?? 2, 1, 10);
      if (it.ask === 'read') {
        const { take: _t, ...rest } = it;
        void _t;
        return { ...rest, total, prompt: tr(`Read the table of ${total}.`, `Basahin ang table ng ${total}.`), answer: Array.from({ length: 10 }, (_, i) => total * (i + 1)).join(' ') };
      }
      const take = clamp(it.take ?? 1, 1, 10);
      return { ...it, ask: 'fill', op: 'times', total, take, prompt: `${total} × ${take} = ?`, answer: String(total * take) };
    }
    case 'zeros':
    case 'frame':
    case 'box':
    case 'ladder': {
      const [lo, hi, most] = kind === 'zeros' ? [1, 9999, 999] : kind === 'ladder' ? [1, 10, 10] : [10, 99, 9];
      const total = clamp(it.total ?? lo, lo, hi);
      const take = clamp(it.take ?? 2, kind === 'frame' || kind === 'box' ? 2 : 1, Math.min(most, Math.floor(999_999 / total)));
      return { ...it, op: 'times', total, take, prompt: `${total} × ${take} = ?`, answer: String(total * take) };
    }
    case 'divchart': {
      const groups = clamp(it.groups ?? 2, 1, 10);
      const each = clamp((it.total ?? groups * 2) / groups, 1, 10);
      return { ...it, groups, total: groups * each, prompt: `${groups * each} ÷ ${groups} = ?`, answer: String(each) };
    }
    case 'divmoney': {
      const total = clamp(it.total ?? 35, 10, 99);
      const groups = clamp(it.groups ?? 4, 2, 9);
      const each = Math.floor(total / groups);
      const left = total % groups;
      const { accept: _a, ...rest } = it;
      void _a;
      return {
        ...rest, total, groups, answer: left ? `${each} r. ${left}` : String(each), ...(left ? { accept: [`${each} r ${left}`, `${each} r${left}`] } : {}),
        prompt: tr(`₱${total} is shared by ${groups} children. How much does each get?`, `May ₱${total}. Hatiin ito sa ${groups} na bata. Magkano ang bawat isa?`),
      };
    }
    case 'jump':
    case 'letterjump': {
      const twister = it.ask === 'twister';
      const named = calledCards(kind, it.answer, twister);
      const called = named.length ? named : [kind === 'jump' ? '7' : 'M'];
      const words = (x: string) => (english ? englishWords(Number(x)) : filipinoWords(Number(x)));
      const prompt =
        kind === 'letterjump'
          ? called.map((c) => (c === c.toLowerCase() ? c : twister ? c : `${c[0]}${c.slice(1).toLowerCase()} ${c.toLowerCase()}`)).join(', ')
          : twister || english
            ? called.map(words).join(', ')
            : `${words(called[0])}\n${englishWords(Number(called[0]))}`;
      return { ...it, ask: twister ? 'twister' : 'jump', answer: called.join(' '), prompt, cards: floorCards(kind, called, it.n) };
    }
    case 'wheel': {
      const n = clamp(whole(it.answer), 1, 900);
      return it.ask === 'make'
        ? { ...it, answer: String(n), prompt: tr(`Make ${n}.`, `Gawin ang ${n}.`) }
        : { ...it, ask: 'count', answer: String(n), prompt: tr('How many stones are in each circle?', 'Ilang bato ang nasa bawat bilog?') };
    }
    case 'expchart': {
      const groups = clamp(it.groups ?? 2, 2, 4);
      const total = clamp(it.total ?? 1, 1, 9);
      const take = clamp(it.take ?? total, total, 9);
      const p = patternOf(it.ask);
      return { ...it, ask: p.key, groups, total, take, prompt: tr(p.en, p.fil), answer: readingPath(p.key, groups, total, take).join(' ') };
    }
    case 'diary': {
      const n = clamp(whole(it.answer), 1, 99);
      return it.ask === 'own'
        ? { ...it, answer: String(n), prompt: tr(`My favorite number is ${n}. And yours?`, `Ang paborito kong numero ay ${n}. Ikaw?`) }
        : { ...it, ask: 'find', answer: String(n), prompt: tr(`Find ${n}.`, `Hanapin ang ${n}.`) };
    }
    case 'toss': {
      const op = it.op ?? 'add';
      const total = op === 'take' ? clamp(it.total ?? 5, 1, 99) : clamp(it.total ?? 5, op === 'times' ? 1 : 0, op === 'times' ? 10 : 9);
      const take = clamp(it.take ?? 2, op === 'times' ? 1 : 0, op === 'take' ? Math.min(9, total) : op === 'times' ? 10 : 9);
      const answer = op === 'add' ? total + take : op === 'take' ? total - take : total * take;
      const out: SetItem = { ...it, op, total, take, answer: String(answer) };
      return { ...out, prompt: `${ballSum(out)} = ?`, choices: ballChoices(out, answer) };
    }
    case 'basket': {
      const letter = floorCard(it.cards?.[0] ?? '');
      return { ...it, cards: letter ? [letter] : [], prompt: letter ? tr(`Which one starts with ${letter}?`, `Alin ang nagsisimula sa ${letter}?`) : '' };
    }
  }
}

/** What still makes a question impossible for the child ('' when nothing does). */
export function boardProblem(kind: SetKind | undefined, it: SetItem, others: string[]): string {
  if (kind === 'wheel' && digitSum(Number(it.answer) || 0) > STONES) return `The digits of ${it.answer} add up to more than AHA’s ${STONES} stones`;
  if (kind !== 'basket') return '';
  const letter = (it.cards?.[0] ?? '').toLowerCase();
  const starts = (w: string) => w.trim().toLowerCase().startsWith(letter);
  if (!letter) return 'Write the letter on the card';
  if (!starts(it.answer)) return `“${it.answer.trim()}” does not start with ${it.cards![0]}`;
  if (others.some((o) => !o.trim())) return 'Write two other words to choose from';
  if (others.some(starts)) return `Only one of the three words can start with ${it.cards![0]}`;
  return others[0].trim().toLowerCase() === others[1].trim().toLowerCase() ? 'The three words must be different' : '';
}

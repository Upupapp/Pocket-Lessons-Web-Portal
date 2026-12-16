import type { KindInfo } from './number-activities';
import { SetBlock, SetItem, SetKind } from './models';
import { englishWords, filipinoWords } from './number-words';

/**
 * AHA's TaRL activities for children at home (Plan 12; AHA's answer to Q47: "You may also add some
 * of the activities from here whichever is workable"): the
 * activities of the TaRL Numeracy and Literacy Activity Guides a child can do alone with a phone, with the guides'
 * own minutes. Each is a numbered activity ("set") like the number activities: every item keeps a prompt and an
 * answer, so checking, results, paper and a phone with an older app all still work. Keep in step with the phone
 * (lib/data/lesson_blocks.dart, lib/screens/child_tarl.dart) and the server (src/teaching/lessons.ts).
 *
 * The example questions here are made up for the portal; the teacher changes them.
 */
export const TARL_KINDS: KindInfo[] = [
  {
    key: 'chart', group: 'numeracy', minutes: [10, 15], label: 'Number Chart Reading', short: 'Number Chart', fil: 'Basahin ang Number Chart',
    hint: 'Read the number, then find it on the 1 to 100 chart.', levels: 'Number knowledge', icon: 'numbers', answer: 'number',
    instruction: 'Basahin ang numero. Hanapin at pindutin ito sa chart.',
    en: { title: 'Number Chart Reading', instruction: 'Read the number. Find it on the chart and tap it.' },
  },
  {
    key: 'clap', group: 'numeracy', minutes: [5, 5], label: 'Clap & Snap', fil: 'Palakpak at Pitik',
    hint: 'Hear the claps (10 each) and the snaps (1 each), then type the number.', levels: 'Number knowledge', icon: 'clapping-hands', answer: 'number',
    instruction: 'Ang palakpak ay 10. Ang pitik ay 1. Anong numero ito?',
    en: { title: 'Clap & Snap', instruction: 'A clap is 10. A snap is 1. What number is it?' },
  },
  {
    key: 'expand', group: 'numeracy', minutes: [10, 15], label: 'Number Expansion with Cards', short: 'Number Expansion', fil: 'Buuin ang Numero',
    hint: 'Choose the cards that make the number: 300, 20 and 8 make 328.', levels: 'Number knowledge', icon: 'puzzle', answer: 'words',
    instruction: 'Piliin ang mga card na bubuo sa numero.',
    en: { title: 'Number Expansion with Cards', instruction: 'Choose the cards that make the number.' },
  },
  {
    key: 'money', group: 'numeracy', minutes: [10, 15], label: 'Numbers with Play Money', short: 'Play Money', fil: 'Perang Laruan',
    hint: 'Put play money in the hundreds, tens and ones to make the amount.', levels: 'Number knowledge', icon: 'coin', answer: 'number',
    instruction: 'Ilagay ang perang laruan para mabuo ang halaga.',
    en: { title: 'Numbers with Play Money', instruction: 'Put in play money to make the amount.' },
  },
  {
    key: 'mindmap', group: 'numeracy', minutes: [10, 15], label: 'Addition/Subtraction Using Mind Map', short: 'Mind Map', fil: 'Mind Map ng Numero',
    hint: 'Find the number pair that makes the number in the middle.', levels: 'Addition · Subtraction', icon: 'sun', answer: 'number',
    instruction: 'Anong numero ang kulang para mabuo ang nasa gitna?',
    en: { title: 'Number Mind Map', instruction: 'Which number is missing to make the one in the middle?' },
  },
  {
    key: 'times', group: 'numeracy', minutes: [10, 15], label: 'Multiplication Using Sticks', short: 'Multiply with Sticks', fil: 'Mga Grupo ng Patpat',
    hint: 'Count equal groups of sticks: six groups of two is 6 × 2.', levels: 'Multiplication', icon: 'abacus', answer: 'number',
    instruction: 'Bilangin ang mga patpat sa bawat grupo. Ilan lahat?',
    en: { title: 'Multiplication Using Sticks', instruction: 'Count the sticks in each group. How many in all?' },
  },
  {
    key: 'syllables', group: 'literacy', minutes: [15, 15], label: 'Syllable Chart Reading', short: 'Syllable Chart', fil: 'Tsart ng Pantig',
    hint: 'Read the word, then tap its syllables on the chart.', levels: 'Beginner · Letter', icon: 'blue-book', answer: 'words',
    instruction: 'Basahin ang salita. Pindutin ang mga pantig nito sa tsart.',
    en: { title: 'Syllable Chart Reading', instruction: 'Read the word. Tap its syllables on the chart.' },
  },
  {
    key: 'flip', group: 'literacy', minutes: [5, 5], label: 'Flipping of Flash Card', short: 'Flash Cards', fil: 'Hanapin ang Letra',
    hint: 'Turn over nine cards, one at a time, to find the letter.', levels: 'Beginner · Letter', icon: 'magnifier', answer: 'choice',
    instruction: 'Buksan ang mga card hanggang makita mo ang letra.',
    en: { title: 'Find the Letter', instruction: 'Turn the cards over until you find the letter.' },
  },
  {
    key: 'rhyme', group: 'literacy', minutes: [10, 10], label: 'Rhyming Words', fil: 'Magkatugmang Salita',
    hint: 'Choose the word with the same ending sound.', levels: 'Beginner · Letter', icon: 'drum', answer: 'choice',
    instruction: 'Piliin ang salitang katugma.',
    en: { title: 'Rhyming Words', instruction: 'Choose the word that rhymes.' },
  },
  {
    key: 'build', group: 'literacy', minutes: [10, 10], label: 'Word Building with Beginning & Ending Letter', short: 'Word Building', fil: 'Buuin ang Salita',
    hint: 'Type a word that starts and ends with the letters shown.', levels: 'Beginner · Letter', icon: 'crayon', answer: 'number',
    instruction: 'Mag-type ng salitang may ganitong simula at dulo.',
    en: { title: 'Word Building', instruction: 'Type a word that starts and ends like this.' },
  },
  {
    key: 'correct', group: 'literacy', minutes: [10, 10], label: 'Correct the Incorrect', fil: 'Itama ang Mali',
    hint: 'Tap the wrong word in the sentence, then choose the right one.', levels: 'Word · Paragraph', icon: 'bulb', answer: 'choice',
    instruction: 'Pindutin ang maling salita, saka piliin ang tama.',
    en: { title: 'Correct the Incorrect', instruction: 'Tap the wrong word, then choose the right one.' },
  },
];

export type TarlKind = 'chart' | 'clap' | 'expand' | 'money' | 'mindmap' | 'times' | 'syllables' | 'flip' | 'rhyme' | 'build' | 'correct';

const TARL_KEYS = new Set<string>(TARL_KINDS.map((k) => k.key));

export function isTarl(kind: SetKind | undefined): kind is TarlKind {
  return TARL_KEYS.has(kind ?? '');
}

/** The activities answered on the picture itself (a chart, cards, money, a sentence), with no pad or choices below it. */
export function answersOnPicture(kind: SetKind | undefined): boolean {
  return kind === 'chart' || kind === 'expand' || kind === 'money' || kind === 'syllables' || kind === 'flip' || kind === 'correct';
}

const int = (s: string | undefined) => (s !== undefined && /^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);
const clamp = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo);

// ------------------------------------------------------------------ Number Expansion with Cards

/** 328 → 300, 20, 8 (a zero has no card: 605 → 600, 5). */
export function expandParts(n: number): number[] {
  return [...String(n)].map((d, i, all) => Number(d) * 10 ** (all.length - 1 - i)).filter((v) => v > 0);
}

/** The cards on the table: the number's own, and three more made like a real mistake (a digit in the wrong place). */
export function expandCards(n: number): string[] {
  const own = expandParts(n);
  const digits = [...String(n)].map(Number).reverse();
  const tries = [
    ...digits.map((d, p) => (p ? d * 10 ** (p - 1) : d * 10)).reverse(),
    ...digits.map((d, p) => d * 10 ** (p + 1)).reverse(),
    ...digits.map((d, p) => (d < 9 ? d + 1 : 1) * 10 ** p),
  ];
  const extra: number[] = [];
  for (const v of tries) if (extra.length < 3 && v > 0 && v < 10 ** 4 && !own.includes(v) && !extra.includes(v)) extra.push(v);
  return [...own, ...extra].sort((a, b) => a - b).map(String);
}

// ------------------------------------------------------------------ Syllable Chart Reading

const VOWELS = 'aeiou';

/** A Filipino word in its syllables: "mesa" → me sa, "mangga" → mang ga, "maaga" → ma a ga. The teacher can change them. */
export function splitSyllables(word: string): string[] {
  const letters = word.toLowerCase().replace(/[^a-zñ]/g, '').match(/ng|[a-zñ]/g) ?? [];
  const isVowel = (u: string | undefined) => !!u && u.length === 1 && VOWELS.includes(u);
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < letters.length; i++) {
    cur += letters[i];
    if (!isVowel(letters[i])) continue;
    // After a vowel: how many consonants come before the next vowel decides where the syllable ends.
    let next = i + 1;
    while (next < letters.length && !isVowel(letters[next])) next++;
    if (next >= letters.length) {
      cur += letters.slice(i + 1).join('');
      i = letters.length;
    } else if (next - i - 1 >= 2) {
      cur += letters[i + 1];
      i++;
    }
    out.push(cur);
    cur = '';
  }
  if (cur) out.push(cur);
  return out;
}

/** Rows added to a short chart, so it still reads like one. */
const FILL_ROWS = ['b', 'k', 't', 'm', 's', 'l', 'n'];
export const CHART_ROWS = 8;

/**
 * The syllable chart a word is found on: for each of its syllables the row it belongs to ("me" → ma me mi mo mu, "pis"
 * → pas pes pis pos pus), and a few more rows, in alphabetical order. Five syllables a row.
 */
export function syllableChart(syllables: string[]): string[] {
  const rows = new Map<string, string[]>();
  const odd: string[] = [];
  for (const raw of syllables) {
    const s = raw.toLowerCase();
    const m = /^([^aeiou]*)([aeiou])([^aeiou]*)$/.exec(s);
    if (m) rows.set(`${m[3] ? '1' : '0'}${m[1]}|${m[3]}`, [...VOWELS].map((v) => m[1] + v + m[3]));
    else if (s && !odd.includes(s)) odd.push(s);
  }
  for (const c of FILL_ROWS) if (rows.size + Math.ceil(odd.length / 5) < 3 && !rows.has(`0${c}|`)) rows.set(`0${c}|`, [...VOWELS].map((v) => c + v));
  const out = [...rows.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([, row]) => row);
  // A syllable with two vowels ("ea") has no row of its own: such ones share a last row, filled up to five.
  if (odd.length) {
    const spare = FILL_ROWS.flatMap((c) => [...VOWELS].map((v) => c + v)).filter((x) => !out.includes(x) && !odd.includes(x));
    out.push(...odd, ...spare.slice(0, (5 - (odd.length % 5)) % 5));
  }
  return out.slice(0, CHART_ROWS * 5);
}

/** "me-sa, la pis" typed by the teacher, as the key keeps it: "me sa la pis". */
export function cleanSyllables(text: string): string {
  return text
    .toLowerCase()
    .split(/[^a-zñ]+/)
    .filter(Boolean)
    .join(' ');
}

// ------------------------------------------------------------------ Flipping of Flash Card

const FLASH_FILL = ['A', 'B', 'K', 'E', 'M', 'S', 'O', 'T', 'L', 'I', 'N', 'P'];

/** One letter of the alphabet (or NG), as a capital; '' for anything else. */
export function cleanLetter(text: string): string {
  const t = text.trim().toUpperCase();
  return /^([A-ZÑ]|NG)$/.test(t) ? t : '';
}

/** A letter as it is on the flash card: "B b", "Ng ng". */
export function flashLetter(letter: string): string {
  return letter.length > 1 ? `${letter[0]}${letter.slice(1).toLowerCase()} ${letter.toLowerCase()}` : `${letter} ${letter.toLowerCase()}`;
}

/**
 * The same nine cards in the same places for every question, as in the guide: finding one letter helps the child
 * remember where the others are. (More than nine letters asked: the questions after them get nine cards of their own.)
 */
export function sameCards(items: SetItem[]): SetItem[] {
  const groups: { letters: string[]; at: number[] }[] = [];
  items.forEach((it, i) => {
    const last = groups[groups.length - 1];
    if (last && (!it.answer || last.letters.includes(it.answer) || last.letters.length < 9)) {
      last.at.push(i);
      if (it.answer && !last.letters.includes(it.answer)) last.letters.push(it.answer);
    } else groups.push({ letters: it.answer ? [it.answer] : [], at: [i] });
  });
  const out = [...items];
  for (const g of groups) {
    const letters = [...g.letters];
    for (const l of FLASH_FILL) if (letters.length < 9 && !letters.includes(l)) letters.push(l);
    const cards = letters
      .map((l, i) => ({ l, k: (l.charCodeAt(0) * 11 + i * 7) % 29, i }))
      .sort((a, b) => a.k - b.k || a.i - b.i)
      .map((x) => x.l);
    for (const i of g.at) {
      const it = out[i];
      // Three letters to choose from, for a phone whose app does not have the cards yet.
      const others = [cards[(i * 2) % 9], cards[(i * 2 + 4) % 9], cards[(i * 2 + 7) % 9]].filter((l) => l !== it.answer).slice(0, 2);
      out[i] = it.answer ? { ...it, cards, choices: placed(it.n, it.answer, others) } : { ...it, cards };
    }
  }
  return out;
}

// ------------------------------------------------------------------ Rhyming Words, Correct the Incorrect: the choices

/** The three choices with the right one in a place that changes from question to question. */
export function placed(n: number, answer: string, others: string[]): string[] {
  const out = [others[0] ?? '', others[1] ?? ''];
  out.splice(n % 3, 0, answer);
  return out;
}

/** The two wrong choices of a question, wherever they stand. */
export function othersOf(it: SetItem): [string, string] {
  const all = it.choices ?? [];
  const own = all[it.n % 3] === it.answer || !all.includes(it.answer) ? it.n % 3 : all.indexOf(it.answer);
  const rest = [0, 1, 2].filter((i) => i !== own).map((i) => all[i] ?? '');
  return [rest[0], rest[1]];
}

/** The ending two rhyming words share ("bata", "mata" → "ata"); '' when it is under two letters. */
export function sharedEnding(a: string, b: string): string {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  let k = 0;
  while (k < Math.min(x.length, y.length) && x[x.length - 1 - k] === y[y.length - 1 - k]) k++;
  return k >= 2 ? a.trim().slice(a.trim().length - k) : '';
}

// ------------------------------------------------------------------ Word Building: the first and last letters

export const BUILD_GAP = '____';

export function buildEnds(prompt: string): { first: string; last: string } {
  const [first = '', last = ''] = prompt.split(BUILD_GAP);
  return { first, last };
}

/** Whether a word starts and ends with the letters shown (those letters alone are not a word). */
export function fitsEnds(word: string, first: string, last: string): boolean {
  const w = word.trim().toLowerCase();
  const a = first.trim().toLowerCase();
  const b = last.trim().toLowerCase();
  return w.length > a.length + b.length - 1 && w !== a && w !== b && w.startsWith(a) && w.endsWith(b);
}

// ------------------------------------------------------------------ Correct the Incorrect: the sentence

const bare = (w: string) => w.toLowerCase().replace(/[^a-zñ0-9'-]/g, '');

/** The places of the wrong word (or phrase) among the sentence's words; empty when the sentence does not have it. */
export function wrongWords(sentence: string, wrong: string | undefined): number[] {
  const words = sentence.split(/\s+/).filter(Boolean).map(bare);
  const look = (wrong ?? '').split(/\s+/).map(bare).filter(Boolean);
  if (!look.length) return [];
  for (let i = 0; i + look.length <= words.length; i++) {
    if (look.every((w, k) => words[i + k] === w)) return look.map((_, k) => i + k);
  }
  return [];
}

/** The sentence put right: the right word where the wrong one was, with its capital letter and full stop kept. */
export function corrected(sentence: string, wrong: string | undefined, right: string): string {
  const words = sentence.split(/\s+/).filter(Boolean);
  const at = wrongWords(sentence, wrong);
  if (!at.length || !right.trim()) return sentence;
  const tail = /[^\p{L}\p{N}'-]+$/u.exec(words[at[at.length - 1]])?.[0] ?? '';
  const r = right.trim();
  const word = /^\p{Lu}/u.test(words[at[0]]) ? r[0].toUpperCase() + r.slice(1) : r;
  words.splice(at[0], at.length, word + tail);
  return words.join(' ');
}

// ------------------------------------------------------------------ making the items

/** "3 palakpak at 4 pitik" / "3 claps and 4 snaps": the question in words, for paper and for an older app. */
export function clapWords(n: number, english = false): string {
  const part = (k: number, fil: string, one: string, many: string) => (k ? `${k} ${english ? (k === 1 ? one : many) : fil}` : '');
  return [part(Math.floor(n / 10), 'palakpak', 'clap', 'claps'), part(n % 10, 'pitik', 'snap', 'snaps')].filter(Boolean).join(english ? ' and ' : ' at ');
}

/** How many sticks are in each group of a multiplication question. */
export function eachOf(it: SetItem): number {
  return Math.round((it.total ?? 0) / Math.max(1, it.groups ?? 1));
}

/**
 * An item made whole from what the teacher typed: the words the child sees, the answer, and the cards. Words the
 * teacher writes themself (a rhyme, a sentence, a word's syllables) are kept as they are.
 */
export function buildTarl(kind: TarlKind, it: SetItem, english = false): SetItem {
  switch (kind) {
    case 'chart': {
      const n = clamp(int(it.answer), 1, 100);
      return { ...it, answer: String(n), prompt: english ? englishWords(n) : `${filipinoWords(n)}\n${englishWords(n)}` };
    }
    case 'clap': {
      const n = clamp(int(it.answer), 1, 99);
      return { ...it, answer: String(n), prompt: clapWords(n, english) };
    }
    case 'expand': {
      const n = clamp(int(it.prompt), 11, 9999);
      return { ...it, prompt: String(n), answer: expandParts(n).join(' '), cards: expandCards(n) };
    }
    case 'money': {
      const n = clamp(int(it.answer), 1, 999);
      return { ...it, answer: String(n), prompt: `₱${n}` };
    }
    case 'mindmap': {
      const total = clamp(it.total ?? 10, 2, 20);
      const take = clamp(it.take ?? 1, 0, total);
      return { ...it, total, take, answer: String(total - take), prompt: `${take} + __ = ${total}` };
    }
    case 'times': {
      const groups = clamp(it.groups ?? 2, 1, 10);
      const each = clamp((it.total ?? groups * 2) / groups, 1, 10);
      return { ...it, groups, total: groups * each, answer: String(groups * each), prompt: `${groups} × ${each} = ?` };
    }
    case 'syllables': {
      const answer = cleanSyllables(it.answer);
      return { ...it, answer, cards: answer ? syllableChart(answer.split(' ')) : [] };
    }
    case 'flip': {
      const letter = cleanLetter(it.answer);
      return { ...it, answer: letter, prompt: letter ? flashLetter(letter) : '' };
    }
    default:
      return { ...it };
  }
}

/** How an answer is written on the sheet and in the checked paper: "300 + 20 + 8", "me-sa". */
export function shownAnswer(kind: SetKind | undefined, answer: string): string {
  const parts = answer.trim().split(/\s+/);
  return kind === 'expand' ? parts.join(' + ') : kind === 'syllables' ? parts.join('-') : answer;
}

/**
 * What still makes a question impossible or meaningless for the child, in the teacher's words ('' when nothing does).
 * An empty question or answer is already told by the lesson's checks (core/lesson-checks.ts).
 */
export function tarlProblem(kind: SetKind | undefined, it: SetItem): string {
  if (!it.prompt.trim() || !it.answer.trim()) return '';
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  switch (kind) {
    case 'syllables':
      return it.answer.replace(/ /g, '') !== it.prompt.toLowerCase().replace(/[^a-zñ]/g, '')
        ? `The syllables do not make the word “${it.prompt.trim()}”`
        : '';
    case 'rhyme':
    case 'correct': {
      if (kind === 'correct' && !wrongWords(it.prompt, it.wrong).length) {
        return it.wrong?.trim() ? `“${it.wrong.trim()}” is not in the sentence` : 'Write which word is wrong';
      }
      const others = othersOf(it);
      if (others.some((o) => !o.trim())) return 'Write two other words to choose from';
      if (others.some((o) => same(o, it.answer)) || same(others[0], others[1])) return 'The three words must be different';
      return '';
    }
    case 'build': {
      const { first, last } = buildEnds(it.prompt);
      const a = first.trim();
      const b = last.trim();
      if (!a && !b) return 'Write the first or the last letter';
      const bad = [it.answer, ...(it.accept ?? [])].find((w) => w.trim() && !fitsEnds(w, a, b));
      return bad ? `“${bad.trim()}” does not ${[a && `start with “${a}”`, b && `end with “${b}”`].filter(Boolean).join(' and ')}` : '';
    }
    default:
      return '';
  }
}

// ------------------------------------------------------------------ the first questions

type Start = Partial<SetItem> & { others?: [string, string] };

const STARTERS: Record<TarlKind, Start[]> = {
  chart: [{ answer: '7' }, { answer: '15' }, { answer: '34' }],
  clap: [{ answer: '12' }, { answer: '23' }, { answer: '31' }],
  expand: [{ prompt: '47' }, { prompt: '328' }, { prompt: '605' }],
  money: [{ answer: '35' }, { answer: '142' }, { answer: '306' }],
  mindmap: [{ total: 10, take: 6 }, { total: 10, take: 3 }, { total: 10, take: 8 }],
  times: [{ groups: 2, total: 6 }, { groups: 3, total: 12 }, { groups: 5, total: 10 }],
  syllables: [{ prompt: 'mesa' }, { prompt: 'bola' }, { prompt: 'lapis' }],
  flip: [{ answer: 'B' }, { answer: 'M' }, { answer: 'S' }],
  rhyme: [
    { prompt: 'bata', answer: 'mata', others: ['bola', 'lapis'] },
    { prompt: 'baso', answer: 'aso', others: ['mesa', 'ilaw'] },
    { prompt: 'ilaw', answer: 'araw', others: ['puno', 'isda'] },
  ],
  build: [
    { prompt: `b${BUILD_GAP}a`, answer: 'bata', accept: ['bola', 'baka', 'basa'] },
    { prompt: `p${BUILD_GAP}o`, answer: 'puso', accept: ['paso', 'piso', 'pito', 'puno'] },
  ],
  correct: [
    { prompt: 'Ang isda ay lumilipad.', wrong: 'lumilipad', answer: 'lumalangoy', others: ['tumatahol', 'nagbabasa'] },
    { prompt: 'Malamig ang apoy.', wrong: 'Malamig', answer: 'Mainit', others: ['Matamis', 'Basa'] },
    { prompt: 'Ang araw ay lumalabas sa gabi.', wrong: 'gabi', answer: 'umaga', others: ['ilog', 'kahon'] },
  ],
};

const ENGLISH_STARTERS: Partial<Record<TarlKind, Start[]>> = {
  syllables: [{ prompt: 'robot' }, { prompt: 'banana' }, { prompt: 'paper', answer: 'pa per' }],
  rhyme: [
    { prompt: 'cat', answer: 'hat', others: ['dog', 'sun'] },
    { prompt: 'ball', answer: 'wall', others: ['book', 'tree'] },
    { prompt: 'ring', answer: 'king', others: ['milk', 'bus'] },
  ],
  build: [
    { prompt: `c${BUILD_GAP}t`, answer: 'cat', accept: ['cut', 'coat', 'cot'] },
    { prompt: `b${BUILD_GAP}d`, answer: 'bed', accept: ['bad', 'bird', 'bread'] },
  ],
  correct: [
    { prompt: 'The fish can fly.', wrong: 'fly', answer: 'swim', others: ['bark', 'read'] },
    { prompt: 'Fire is cold.', wrong: 'cold', answer: 'hot', others: ['sweet', 'wet'] },
    { prompt: 'A cow has two legs.', wrong: 'two', answer: 'four', others: ['ten', 'no'] },
  ],
};

/** The first questions of a new TaRL activity, ready to change. */
export function tarlStarters(kind: TarlKind, english = false): SetItem[] {
  const list = (english && ENGLISH_STARTERS[kind]) || STARTERS[kind];
  const items = list.map(({ others, ...s }, i) => {
    const it: SetItem = { prompt: '', answer: '', ...s, n: i + 1 };
    if (kind === 'syllables' && !it.answer) it.answer = splitSyllables(it.prompt).join(' ');
    if (others) it.choices = placed(it.n, it.answer, others);
    return buildTarl(kind, it, english);
  });
  return kind === 'flip' ? sameCards(items) : items;
}

/** What an activity's questions share, put right after one of them changed: the nine flash cards. */
export function finishItems(set: SetBlock): SetItem[] {
  return set.kind === 'flip' ? sameCards(set.items) : set.items;
}

/** The next question of a TaRL activity: numbers start like the one before it, words start empty. */
export function nextTarl(kind: TarlKind, last: SetItem | undefined, n: number, english = false): SetItem {
  const empty: SetItem = { n, prompt: '', answer: '' };
  switch (kind) {
    case 'flip': {
      const cards = last?.cards ?? [];
      return buildTarl('flip', { ...empty, answer: cards[(cards.indexOf(last?.answer ?? '') + 1) % Math.max(1, cards.length)] ?? 'A' }, english);
    }
    case 'syllables':
    case 'rhyme':
    case 'correct':
      return empty;
    case 'build':
      return { ...empty, prompt: BUILD_GAP };
    case 'expand':
      return buildTarl(kind, { ...empty, prompt: last?.prompt ?? '' }, english);
    default: {
      const it: SetItem = { ...empty, answer: last?.answer ?? '' };
      for (const f of ['total', 'take', 'groups'] as const) if (last?.[f] !== undefined) it[f] = last[f];
      return buildTarl(kind, it, english);
    }
  }
}

// ------------------------------------------------------------------ the guides' minutes

/** "10–15 min", "5 min". */
export function minutesLabel(m: readonly [number, number]): string {
  return m[0] === m[1] ? `${m[0]} min` : `${m[0]}–${m[1]} min`;
}

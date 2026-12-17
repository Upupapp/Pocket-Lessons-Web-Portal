import { isTask } from './child-tasks';
import { OwnEntry, SetBlock, SetItem, SetKind } from './models';
import { floorCard } from './tarl-boards';

/**
 * AHA's TaRL activities in the child's own words (Plan 15): storytelling, picture reading, the mind maps, story making
 * and tic tac toe. Every answer is accepted, as in AHA's guides: the phone marks nothing wrong, keeps what the child
 * wrote with the lesson, and the teacher reads and checks it. They are saved as activities "on paper" written on the
 * "phone", so an app from before them still opens them as paper activities. Keep in step with the phone
 * (lib/data/own_words.dart, lib/screens/child_own.dart) and the server (src/device.ts, "own").
 */
export type OwnKind = 'tictac' | 'lettermap' | 'talk' | 'picture' | 'wordmap' | 'whatsnext' | 'paragraph';

const OWN = new Set<string>(['tictac', 'lettermap', 'talk', 'picture', 'wordmap', 'whatsnext', 'paragraph']);

export function isOwn(kind: SetKind | undefined): kind is OwnKind {
  return OWN.has(kind ?? '');
}

/** Done on the phone itself (not in the notebook or on a sheet), with nothing marked right or wrong. */
export function writesOnPhone(s: SetBlock | null | undefined): boolean {
  return !!s && (isOwn(s.kind) || isTask(s.kind)) && s.where === 'paper' && s.paper === 'phone';
}

/** What the child does, one after another, in the order of AHA's steps. */
export type Stage =
  /** Hear the teacher's story and question, then tell one's own to someone at home. */
  | { do: 'talk' }
  /** Tic Tac Toe: two players, one phone. */
  | { do: 'game' }
  /** Choose the word one likes best for the middle of the mind map. */
  | { do: 'pick' }
  /** Read the text, with the teacher's voice. */
  | { do: 'text' }
  /** One word for what the text is about. */
  | { do: 'main' }
  /** Add words: any word, words that start with a letter, or one that has it. */
  | { do: 'words'; n: number; starts?: string; has?: string }
  | { do: 'sentences'; n: number }
  /** Add a sentence to the story, the child and someone at home in turns. */
  | { do: 'turns'; n: number }
  /** Read what was made, or tell the picture's story. */
  | { do: 'read' };

const count = (n: number | undefined, standard: number, most: number) => Math.min(most, Math.max(1, Math.round(n ?? standard) || standard));

export function stagesOf(kind: OwnKind, it: SetItem): Stage[] {
  const cards = it.cards ?? [];
  const sentences: Stage[] = it.groups ? [{ do: 'sentences', n: count(it.groups, 1, 5) }] : [];
  switch (kind) {
    case 'tictac':
      return [{ do: 'game' }, ...cards.slice(0, 2).map((has): Stage => ({ do: 'words', n: 1, has }))];
    case 'lettermap':
      return [{ do: 'words', n: count(it.count, 3, 8), starts: cards[0] ?? '' }];
    case 'talk':
      return [{ do: 'talk' }];
    case 'picture':
      return [{ do: 'words', n: count(it.count, 3, 8) }, ...sentences, { do: 'read' }];
    case 'wordmap':
      return [...(cards.length > 1 ? [{ do: 'pick' } as Stage] : []), { do: 'words', n: count(it.count, 4, 8) }, ...sentences];
    case 'whatsnext':
      return [{ do: 'turns', n: count(it.count, 4, 8) }, { do: 'read' }];
    case 'paragraph':
      return [{ do: 'text' }, { do: 'main' }, { do: 'words', n: count(it.count, 5, 8) }, { do: 'sentences', n: count(it.groups, 3, 5) }, { do: 'read' }];
  }
}

/** Why a word cannot be added yet, in the child's language; '' when it can. Only the letter is looked at, never the spelling. */
export function wordTrouble(stage: Stage, given: string, already: OwnEntry[], english: boolean): string {
  const w = given.trim().toLowerCase();
  if (stage.do !== 'words') return '';
  const letter = (stage.starts ?? stage.has ?? '').toLowerCase();
  if (w.length <= letter.length) return english ? 'Write a whole word.' : 'Isulat ang buong salita.';
  if (stage.starts && !w.startsWith(letter)) return english ? `The word starts with ${stage.starts}.` : `Nagsisimula dapat sa ${stage.starts} ang salita.`;
  if (stage.has && !w.includes(letter)) return english ? `The word has ${stage.has} in it.` : `May ${stage.has} dapat ang salita.`;
  if (already.some((e) => e.t.trim().toLowerCase() === w)) return english ? 'You already have that one. Try another.' : 'Naisulat mo na iyan. Mag-isip ng iba.';
  return '';
}

/** Whether the child's main idea is one of the teacher's words (any word is kept; the teacher's shows after). */
export function isMainIdea(it: SetItem, given: string): boolean {
  const g = given.trim().toLowerCase();
  return [it.answer, ...(it.accept ?? [])].some((k) => k.trim().toLowerCase() === g);
}

/** The words of the mind map a sentence uses, by their places in it. */
export function usedWords(sentence: string, words: string[]): boolean[] {
  const all = new Set(words.map((w) => w.trim().toLowerCase()));
  return sentence.split(/\s+/).map((w) => all.has(w.toLowerCase().replace(/[^a-zñ0-9'-]/g, '')));
}

/** The sentences as one paragraph, each with its capital letter and full stop. */
export function asParagraph(sentences: string[]): string {
  return sentences
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s[0].toUpperCase() + s.slice(1) + (/[.!?…]$/.test(s) ? '' : '.'))
    .join(' ');
}

/** How many things the child gives in the whole activity: what "Checked x of y" counts. */
export function askedOf(kind: OwnKind, items: SetItem[]): number {
  const one = (s: Stage) => (s.do === 'words' || s.do === 'sentences' || s.do === 'turns' ? s.n : s.do === 'main' || s.do === 'talk' ? 1 : 0);
  return Math.min(40, items.reduce((sum, it) => sum + stagesOf(kind, it).reduce((n, s) => n + one(s), 0), 0));
}

// ---------- Tic Tac Toe ----------
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export type Board = (0 | 1 | null)[];

/** The three boxes in a row, when someone has them. */
export function threeInARow(b: Board): number[] | null {
  return LINES.find(([x, y, z]) => b[x] !== null && b[x] === b[y] && b[y] === b[z]) ?? null;
}

/** The guide's move for a child who plays alone: it takes the middle or a free box, and only sometimes stops a row (on its second and fourth turn), so a child can win. */
export function guideMove(b: Board, turn: number): number {
  const free = b.flatMap((v, i) => (v === null ? [i] : []));
  const stop = LINES.map((l) => ({ mine: l.filter((i) => b[i] === 0).length, free: l.filter((i) => b[i] === null) })).find((l) => l.mine === 2 && l.free.length === 1);
  if (stop && turn % 4 === 3) return stop.free[0];
  if (b[4] === null && turn > 1) return 4;
  return free[(turn * 5 + 2) % free.length];
}

// ---------- making the questions ----------

/** A question made whole from what the teacher typed; a question of the teacher's own stays as it is. */
export function buildOwn(kind: OwnKind, it: SetItem, english = false): SetItem {
  const tr = (en: string, fil: string) => (english ? en : fil);
  const ask = (words: string) => ({ ...it, prompt: it.prompt.trim() ? it.prompt : words });
  switch (kind) {
    case 'tictac': {
      const cards = (it.cards ?? []).map(floorCard).filter(Boolean).slice(0, 2);
      return { ...it, cards, prompt: cards.join(tr(' and ', ' at ')) };
    }
    case 'lettermap': {
      const cards = (it.cards ?? []).map(floorCard).filter(Boolean).slice(0, 1);
      return { ...it, cards, count: count(it.count, 3, 8), prompt: cards[0] ?? '' };
    }
    case 'talk':
      return { ...it };
    case 'picture':
      return { ...ask(tr('What do you see in the picture?', 'Ano ang nakikita mo sa larawan?')), count: count(it.count, 3, 8) };
    case 'wordmap':
      return { ...ask(tr('Which word do you like best?', 'Alin ang pinakagusto mong salita?')), cards: (it.cards ?? []).map((c) => c.trim().slice(0, 24)).filter(Boolean).slice(0, 5), count: count(it.count, 4, 8) };
    case 'whatsnext':
      return { ...ask(tr('What happens next?', 'Ano ang susunod?')), count: count(it.count, 4, 8) };
    case 'paragraph':
      return { ...ask(tr('What is it about? Write one word.', 'Tungkol saan ang binasa mo? Isulat ang isang salita.')), count: count(it.count, 5, 8), groups: count(it.groups, 3, 5) };
  }
}

/** What still makes it impossible for the child ('' when nothing does). The picture is on the page: core/lesson-checks.ts. */
export function ownProblem(kind: SetKind | undefined, it: SetItem): string {
  const cards = it.cards ?? [];
  switch (kind) {
    case 'tictac':
      return cards.length < 2 ? 'Write two letters or two syllables' : cards[0] === cards[1] ? 'The two letters must be different' : '';
    case 'lettermap':
      return cards.length ? '' : 'Write the letter for the middle';
    case 'wordmap':
      return cards.length ? '' : 'Write the words the child chooses from';
    case 'whatsnext':
      return it.text?.trim() ? '' : 'Write the story’s first sentence';
    case 'paragraph':
      return it.text?.trim() ? '' : 'Write the text the child reads';
    default:
      return '';
  }
}

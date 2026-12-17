import { choiceName } from './boards';
import { MAX_CHOICES, uid } from './models';
import type { Activity, OwnEntry, SetBlock, SetItem, SetKind } from './models';
import type { KindInfo } from './number-activities';

/**
 * The activities of AHA's lesson format (its "Pocket / Digital Lesson Format" document, 17 December 2026) that can be in
 * any part of a lesson:
 *  - "quiz": questions of any type (multiple choice, true or false, matching, …), checked by the phone like the
 *    questions at the end. Each item holds the whole question in `q`, and a simpler one beside it for older apps.
 *  - the five a child does without right or wrong: a Check-in, a Self-Rating, an answer in their own words, a Speaking
 *    Task and a Role-Play. They are saved as activities "on paper" on the "phone", like the TaRL activities in the
 *    child's own words (core/own-words.ts), so an app from before them still opens them.
 * Keep in step with the server (src/teaching/lessons.ts, pack-checks.ts) and the phone (lib/data/child_tasks.dart).
 */
export type TaskKind = 'checkin' | 'rating' | 'typed' | 'speak' | 'role';
export type FormatKind = TaskKind | 'quiz';

export const FORMAT_KINDS: KindInfo[] = [
  {
    key: 'quiz', label: 'Questions', fil: 'Sagutin Natin', hint: 'Questions of any type inside this part: choices, true or false, matching and more.',
    levels: 'All levels', icon: 'memo', answer: 'choice', instruction: 'Sagutin ang bawat tanong.',
    en: { title: 'Quick Check', instruction: 'Answer each question.' },
  },
  {
    key: 'checkin', label: 'Check-in', fil: 'Kumustahan', hint: 'One tap to say how the child feels, or whether they are ready. Nothing is right or wrong.',
    levels: 'All levels', icon: 'smile-hearts', answer: 'words', instruction: 'Pumili ng isa. Walang maling sagot.',
    en: { title: 'Check-in', instruction: 'Choose one. There is no wrong answer.' },
  },
  {
    key: 'rating', label: 'Self-Rating', fil: 'Kaya Ko Na Ba?', hint: 'For each statement, the child taps Yes, Almost or Not yet.',
    levels: 'All levels', icon: 'star', answer: 'words', instruction: 'Pumili ng sagot sa bawat pangungusap.',
    en: { title: 'I Can…', instruction: 'Choose an answer for each statement.' },
  },
  {
    key: 'typed', label: 'Open-Ended Question', short: 'Open-Ended', fil: 'Ang Sagot Ko', hint: 'The child types or says an answer in their own words. Your sample answer shows after.',
    levels: 'All levels', icon: 'pencil', answer: 'words', instruction: 'Isulat o sabihin ang sagot mo.',
    en: { title: 'My Answer', instruction: 'Write or say your answer.' },
  },
  {
    key: 'speak', label: 'Speaking Task', fil: 'Bigkasin Natin', hint: 'The child listens to you, records themself, plays it back and says how it went.',
    levels: 'All levels', icon: 'notes', answer: 'words', instruction: 'Makinig muna. Pagkatapos, i-record ang boses mo.',
    en: { title: 'Let’s Speak', instruction: 'Listen first. Then record yourself.' },
  },
  {
    key: 'role', label: 'Role-Play', fil: 'Usapan Natin', hint: 'A conversation: the child chooses a role, and the phone plays the others.',
    levels: 'All levels', icon: 'girl', answer: 'words', instruction: 'Pakinggan ang usapan. Pagkatapos, pumili ng gaganapin mo.',
    en: { title: 'Let’s Practice This Conversation', instruction: 'Listen to the conversation. Then choose your role.' },
  },
];

const TASKS = new Set<string>(['checkin', 'rating', 'typed', 'speak', 'role']);

export const isTask = (kind: SetKind | undefined): kind is TaskKind => TASKS.has(kind ?? '');
export const isFormat = (kind: SetKind | undefined): kind is FormatKind => kind === 'quiz' || isTask(kind);

/** Only what a child writes is for the teacher to check; a choice, a rating or a line said aloud is for the child. */
export const teacherChecks = (kind: SetKind | undefined): boolean => !isTask(kind) || kind === 'typed';

/** Limits of a Check-in's choices. */
export const MIN_PICKS = 2;
export const MAX_PICKS = 8;

// ---------- What the child sees ----------

/** "Yes, Almost, Not yet" of a Self-Rating, in the lesson's language. */
export const rateWords = (english: boolean): string[] => (english ? ['Yes', 'Almost', 'Not yet'] : ['Oo', 'Medyo', 'Hindi pa']);

/** What the child says about their own recording: AHA's "I said it clearly" (else they try again). */
export const saidWell = (english: boolean): string => (english ? 'I said it clearly' : 'Malinaw kong nasabi');

const FACE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|[‍️])+/u;

/** "😀 Masaya" as its picture and its words. */
export function pickParts(card: string): { face: string; words: string } {
  const t = card.trim();
  const face = FACE.exec(t)?.[0] ?? '';
  return { face, words: t.slice(face.length).trim() || t };
}

/** The teacher's sentence with the child's choice in its blank: "Ako ay ____ ngayon." with "😀 Masaya" is "Ako ay masaya ngayon." */
export function framed(frame: string | undefined, card: string): string {
  const { words } = pickParts(card);
  const at = (frame ?? '').search(/_{2,}/);
  if (at < 0) return '';
  const start = !frame!.slice(0, at).replace(/["“‘'(]/g, '').trim();
  return frame!.replace(/_{2,}/, start ? words : words[0].toLowerCase() + words.slice(1));
}

/** The people of a Role-Play, in the order they first speak. */
export function roles(items: SetItem[]): string[] {
  const out = new Map<string, string>();
  for (const it of items) {
    const who = it.who?.trim();
    if (who && !out.has(who.toLowerCase())) out.set(who.toLowerCase(), who);
  }
  return [...out.values()];
}

// ---------- What the child answers, for the teacher's results ----------

/** What an entry answers: "Level 1: Magandang umaga po!" */
export const askedOf = (it: SetItem): string => [it.who?.trim(), it.prompt.trim()].filter(Boolean).join(': ').slice(0, 300);

const KIND_OF: Record<TaskKind, OwnEntry['k']> = { checkin: 'pick', rating: 'rate', typed: 'sentence', speak: 'say', role: 'say' };

/** The child's answer to one question: what they chose, rated or wrote, or how they thought saying it went. */
export const ownAnswer = (kind: TaskKind, it: SetItem, t: string): OwnEntry => ({ t: t.trim().slice(0, 1000), k: KIND_OF[kind], q: askedOf(it) });

/** An open question answered aloud: the teacher sees that it was said, not the words. */
export const saidAloud = (it: SetItem, english: boolean): OwnEntry => ({ t: english ? 'Said out loud' : 'Sinabi nang malakas', k: 'say', q: askedOf(it) });

/** A Role-Play: who the child was, and how they thought it went. */
export const roleAnswer = (who: string, english: boolean): OwnEntry => ({ t: saidWell(english), k: 'say', q: `${english ? 'As' : 'Bilang'} ${who}` });

/** The words of a sentence to complete before its first blank, for the child to go on from: "Natutunan ko na ". */
export function frameStart(text: string | undefined): string {
  const at = (text ?? '').search(/_{2,}/);
  const start = at < 0 ? '' : text!.slice(0, at).replace(/^["“‘']+/, '').trimStart();
  return start && !start.endsWith(' ') ? `${start} ` : start;
}

/** Whether a question has a sentence to complete (with ____), and not an example of an answer. */
export const isFrame = (text: string | undefined): boolean => /_{2,}/.test(text ?? '');

/** The child wrote something of their own: a letter or a number after the sentence's beginning, or other words in its place. */
export function wroteOwn(typed: string, text: string | undefined): boolean {
  const start = frameStart(text).trim();
  const own = typed.trim();
  return !start.startsWith(own) && /[\p{L}\p{N}]/u.test(own.startsWith(start) ? own.slice(start.length) : own);
}

// ---------- What the teacher still has to do ----------

/** What makes a question of these activities impossible for the child; '' when nothing does. An empty question is told by the lesson's checks. */
export function taskProblem(kind: TaskKind, it: SetItem, all: SetItem[]): string {
  switch (kind) {
    case 'checkin': {
      const cards = (it.cards ?? []).filter((c) => c.trim());
      if (cards.length < MIN_PICKS) return `Write ${MIN_PICKS} or more things to choose from`;
      return it.text?.trim() && !/_{2,}/.test(it.text) ? 'The sentence needs a blank ( ____ ) for the choice' : '';
    }
    case 'role':
      if (!it.who?.trim()) return 'Write who says this line';
      return roles(all).length < 2 ? 'A role-play needs 2 different people' : '';
    default:
      return '';
  }
}

// ---------- Questions inside a part ----------

/** An empty question with three choices, as at the end of a lesson. */
export const emptyQuestion = (): Activity => ({ id: uid('act'), prompt: '', choices: ['', '', ''], answer: 0 });

/**
 * A question inside a part: the whole question (`q`), and a tap question with up to four choices for a phone with an older
 * app: "Alin ang kapareha ng …" for Matching, the first blank of a sentence, the first item of a list.
 */
export function quizItem(n: number, q: Activity): SetItem {
  const first = q.kind === 'match' && q.pairs?.[0] ? `\n${q.pairs[0].left} ↔ ?` : q.sentence ? `\n${q.sentence}` : '';
  const right = Math.max(0, q.answer);
  const names = q.choices.map((_, i) => choiceName(q, i));
  const shown = right < MAX_CHOICES ? names.slice(0, MAX_CHOICES) : [...names.slice(0, MAX_CHOICES - 1), names[right]];
  return { n, prompt: `${q.prompt}${first}`.slice(0, 1000), answer: names[right] ?? '', choices: shown, q };
}

/** The questions of an activity of questions. */
export const questionsOf = (s: SetBlock | null | undefined): Activity[] => (s?.kind === 'quiz' ? s.items.flatMap((it) => (it.q ? [it.q] : [])) : []);

/** The activity with these questions, numbered from 1. */
export const withQuestions = (s: SetBlock, questions: Activity[]): SetBlock => ({ ...s, items: questions.map((q, i) => quizItem(i + 1, q)) });

// ---------- Making them ----------

/** A new activity, ready to fill in. */
export function newFormatSet(kind: FormatKind, english = false): SetBlock {
  const info = FORMAT_KINDS.find((k) => k.key === kind)!;
  const own = english ? info.en! : { title: info.fil, instruction: info.instruction };
  const set = { type: 'set' as const, kind, title: own.title, instruction: own.instruction, answer: info.answer };
  if (kind === 'quiz') return { ...set, items: [quizItem(1, emptyQuestion())] };
  return { ...set, where: 'paper', paper: 'phone', items: starters(kind, english) };
}

function starters(kind: TaskKind, english: boolean): SetItem[] {
  const empty = (n: number, more: Partial<SetItem> = {}): SetItem => ({ n, prompt: '', answer: '', ...more });
  switch (kind) {
    case 'checkin':
      return [
        english
          ? empty(1, { prompt: 'How are you feeling today?', cards: ['😀 Happy', '🙂 Okay', '😴 Sleepy', '😢 Sad'], text: 'Today, I am feeling ____.' })
          : empty(1, { prompt: 'Kumusta ka ngayong araw?', cards: ['😀 Masaya', '🙂 Okay lang', '😴 Inaantok', '😢 Malungkot'], text: 'Ngayon, ako ay ____.' }),
      ];
    case 'rating':
      return [empty(1), empty(2)];
    case 'role':
      return [empty(1, { who: '' }), empty(2, { who: '' })];
    default:
      return [empty(1)];
  }
}

/** The next question of one of these activities, like the one before it. */
export function nextFormat(kind: FormatKind, items: SetItem[], n: number): SetItem {
  const last = items[items.length - 1];
  const empty: SetItem = { n, prompt: '', answer: '' };
  switch (kind) {
    case 'quiz':
      return quizItem(n, emptyQuestion());
    case 'checkin':
      return { ...empty, cards: ['', ''] };
    case 'speak': {
      // "Level 1", then "Level 2".
      const level = /^(.*?)(\d+)$/.exec(last?.who ?? '');
      return level ? { ...empty, who: `${level[1]}${+level[2] + 1}` } : empty;
    }
    case 'role': {
      // The people take turns: the one who did not speak last.
      const people = roles(items);
      return { ...empty, who: people[(people.findIndex((p) => p.toLowerCase() === last?.who?.trim().toLowerCase()) + 1) % Math.max(1, people.length)] ?? '' };
    }
    default:
      return empty;
  }
}

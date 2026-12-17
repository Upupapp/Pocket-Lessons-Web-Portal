import { blankCount } from './boards';
import { FORMAT_KINDS, FormatKind, withQuestions } from './child-tasks';
import { CHECK_IN_PART } from './lesson-parts';
import { blocksText } from './math-import';
import { Activity, AffirmBlock, Block, LessonPage, MatchPair, SetBlock, SetItem, trueFalseWords } from './models';
import { SubjectKey, detectLanguage } from './subjects';

/**
 * Reads AHA's own lesson document (its "Pocket / Digital Lesson Format", 17 December 2026): one table for each lesson with
 * nine named parts, and in each part the activities under their labels ("🔘 Multiple Choice", "🎙️ Role-Play", …), their
 * answers on the "⚙️ App:" lines or in the answer key under the table. Every lesson comes out ready to open in the editor:
 * its parts, its pages and its activities, each with its answer. Nothing is guessed: what the file leaves open is told in
 * `todo`. Plain text in, plain data out (the Word, PDF or text file is read by the import dialog).
 */

export interface AhaPart {
  /** The part's name as the lesson uses it ("Magic Word", "#OOTD", …). */
  section: string;
  pages: LessonPage[];
  /** Questions the phone checks, and those with an answer from the file. */
  questions: number;
  answered: number;
}

export interface AhaLesson {
  title: string;
  /** "Reading for Grades 1–2 · Aralin 6", as printed over the table. */
  label: string;
  language: 'English' | 'Tagalog';
  /** The subject the label names; null when it names none. */
  subject: SubjectKey | null;
  /** From "Book Title" and "Source"; '' when the file does not say. */
  source: string;
  minutes: number;
  parts: AhaPart[];
  questions: number;
  answered: number;
  /** What the teacher still has to add or check, with the page it is on (0-based). */
  todo: { page: number; text: string }[];
  /** A picture of the file for a page, or for a question, by its id (the file's picture number). */
  pictureOf: Record<string, number>;
  /** Notes to the app that need nothing from the teacher. */
  leftOut: string[];
}

// ------------------------------------------------------------------ the parts

/** The nine parts in order, as their headings begin. */
const PARTS: { section: string; head: RegExp; fil: string; en: string; words: RegExp }[] = [
  {
    section: CHECK_IN_PART, head: /^emotional well[\s-]*being check[\s-]*in/i, fil: 'Kumustahan', en: 'How Are You Today?',
    words: /kumusta|connect|check[\s-]*in|nararamdaman|feel/i,
  },
  { section: 'Gawain Checklist', head: /^(gawain check\s?list|goals for the day)/i, fil: 'Ang Gagawin Natin Ngayon', en: 'What We Will Do Today', words: /checklist|goals/i },
  { section: 'Magic Word', head: /^(magic words?|word bank)/i, fil: 'Mga Bagong Salita', en: 'New Words', words: /\bsalita|\bwords?\b/i },
  { section: 'Bata Break', head: /^(bata break|motivational)/i, fil: 'Gumalaw at Maghanda', en: 'Warm-up Activity', words: /galaw|warm|break|twister|sayaw|kanta|sing|move/i },
  {
    section: 'Kwentalakayan', head: /^(kwentalakayan|storytelling)/i, fil: 'Kuwento at Talakayan', en: 'Story and Discussion',
    words: /kwento|kuwento|story|usap|talk|listen|makinig/i,
  },
  { section: '#OOTD', head: /^(output of the day|#?ootd)/i, fil: 'Pangunahing Gawain', en: 'Main Activity', words: /sagutan|sagutin|practice|quick check|gawain/i },
  {
    section: 'Pabaong Ensayo', head: /^(pabaong ensayo|additional activity)/i, fil: 'Dagdag na Gawain (kung gusto)', en: 'Extra Activity (optional)',
    words: /\bulit\b|pamilya|family|bahay|\bhome\b|\bplay\b|optional|kung gusto/i,
  },
  { section: 'Hugot of the Day', head: /^(hugot of the day|pabaon\b|exit ticket|takeaways?)/i, fil: 'Pagninilay', en: 'Reflection', words: /pabaon|nilay|share|chant|learned|natutunan|reflect|exit/i },
  { section: 'Affirmation', head: /^affirmation/i, fil: 'Magandang Salita sa Sarili', en: 'Kind Words to Yourself', words: /affirmation/i },
];

/** The line under each part's name on the child's part card. */
export const ahaPartNotes = (english: boolean): Record<string, string> => Object.fromEntries(PARTS.map((p) => [p.section, english ? p.en : p.fil]));

/** The part a line is the heading of: its names alone ("Magic Word / Word Bank:"), not a sentence that begins with one. */
export function ahaPartOf(line: string): string | null {
  const t = line.trim();
  const p = PARTS.find((x) => x.head.test(t));
  if (!p || t.length > 80) return null;
  const rest = t.replace(p.head, '').trim();
  return /^(\(#?ootd\)\s*)?(\/.*)?:?$/i.test(rest) && (p.section !== 'Hugot of the Day' || /^hugot/i.test(t) || /:$/.test(t)) ? p.section : null;
}

const FORMAT_TITLE = /^pocket\s*\/\s*digital lesson format/i;

const linesOf = (text: string): string[] =>
  text
    .replace(/[﻿​]/g, '')
    .split(/\r?\n/)
    .map((l) => l.replace(/[\t ]/g, ' ').trim())
    .filter(Boolean);

/** Whether a file is in AHA's lesson format: four or more of its parts, its Check-in among them. */
export function isAhaFormat(text: string): boolean {
  const found = new Set(linesOf(text).map(ahaPartOf).filter(Boolean));
  return found.size >= 4 && found.has(CHECK_IN_PART);
}

// ------------------------------------------------------------------ small readers

const PICT = '(?:\\p{Extended_Pictographic}|\\p{Emoji_Modifier}|\\u200D|\\uFE0F)';
const EMOJI = new RegExp(PICT, 'gu');
const ENDS_PICT = new RegExp(`${PICT}$`, 'u');
const STARTS_PICT = new RegExp(`^${PICT}`, 'u');

/** Words without the little pictures (titles, and what a child reads aloud). */
export const plainWords = (s: string): string => s.replace(EMOJI, '').replace(/\s{2,}/g, ' ').replace(/\s+([.,!?])/g, '$1').trim();

const unquote = (s: string): string => {
  const t = s.trim();
  return /^["“].*["”]$/s.test(t) && !/["“”]/.test(t.slice(1, -1)) ? t.slice(1, -1).trim() : t;
};
const quoted = (s: string): string[] => [...s.matchAll(/["“]([^"“”]+)["”]/g)].map((m) => m[1].trim());
/** For comparing: small letters, letters and digits only. */
const key = (s: string): string => plainWords(s).toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const NUMBERED = /^(\d{1,2})[.)]\s+(.+)$/;
const APP = /^(?:\W*)app\s*:\s*/iu;
const isApp = (l: string) => l.startsWith('⚙') || /^app\s*:/i.test(l);
const PICTURE = /^\[\[picture:(\d+)\]\]$/;

/** "☐ A   ☐ B", or "😀 Masaya   🙂 Okay lang": the things to choose from; none when the line is something else. */
export function picksOf(line: string): string[] {
  if (/^[☐□❑]/.test(line)) return line.split(/[☐□❑]/).map((x) => x.trim()).filter(Boolean);
  if (!STARTS_PICT.test(line)) return [];
  const out = line.split(new RegExp(`\\s+(?=\\p{Extended_Pictographic})`, 'u')).map((x) => x.trim());
  return out.length >= 3 && out.every((x) => STARTS_PICT.test(x) && plainWords(x) && x.length <= 40) ? out : [];
}

/** "A. This is   B. He has   C. …" on one line, from A on; and what stands before it. */
export function choicesOf(line: string): { before: string; choices: string[] } {
  const at: number[] = [];
  for (const m of line.matchAll(/(?:^|\s)([A-F])[.)]\s+/g)) if (m[1].charCodeAt(0) - 65 === at.length) at.push(m.index + m[0].indexOf(m[1]));
  if (!at.length) return { before: line, choices: [] };
  return { before: line.slice(0, at[0]).trim(), choices: at.map((p, i) => line.slice(p, at[i + 1]).replace(/^[A-F][.)]\s+/, '').trim()) };
}

/** The labels of the format's activities, by what they are. */
const LABELS: [RegExp, Label][] = [
  [/^check[\s-]*in\s*:/i, 'checkin'],
  [/^tap to choose/i, 'tap'],
  [/^progress checklist/i, 'todo'],
  [/^listen (?:&|and) read/i, 'read'],
  [/^matching/i, 'match'],
  [/^role[\s-]*play/i, 'role'],
  [/^speaking task/i, 'speak'],
  [/^multiple select/i, 'multi'],
  [/^multiple choice/i, 'choice'],
  [/^open[\s-]*ended/i, 'typed'],
  [/^drag (?:&|and) drop|^build the sentence/i, 'order'],
  [/^fill in the blanks?/i, 'blank'],
  [/^true or false|^tama o mali/i, 'truefalse'],
  [/^drawing/i, 'draw'],
  [/^family activity/i, 'family'],
  [/^self[\s-]*rating/i, 'rating'],
  [/^chant along/i, 'chant'],
];
type Label = 'checkin' | 'tap' | 'todo' | 'read' | 'match' | 'role' | 'speak' | 'multi' | 'choice' | 'typed' | 'order' | 'blank' | 'truefalse' | 'draw' | 'family' | 'rating' | 'chant';

/** An activity's label: after its little picture, or with its description after a dot. */
function labelOf(line: string): { label: Label; rest: string } | null {
  if (!STARTS_PICT.test(line) && !line.includes('·') && !/^check[\s-]*in\s*:/i.test(line)) return null;
  const words = line.replace(new RegExp(`^(?:${PICT}|\\s)+`, 'u'), '');
  const found = LABELS.find(([re]) => re.test(words));
  return found ? { label: found[1], rest: words.replace(/^check[\s-]*in\s*:\s*/i, '') } : null;
}

const isListLine = (l: string): boolean => !NUMBERED.test(l) && (/\s\|\s/.test(l) || /\s=\s/.test(l) || /["”]\s*→/.test(l) || /^[^:"“]{2,40}:\s*["“]/.test(l) || l.startsWith('•'));
const SPEECH = /^([\p{Lu}][\p{L} .'’-]{0,30}):\s*["“](.+)["”]$/u;

/** A heading: a short line with its little picture ("Usap Tayo! 💬"), or a few words alone ("Pabaon"). */
function isHeading(l: string, next: string | undefined): boolean {
  if (l.length > 72 || NUMBERED.test(l) || isListLine(l) || isApp(l) || labelOf(l) || picksOf(l).length || PICTURE.test(l) || /_{3,}/.test(l)) return false;
  const t = plainWords(l);
  if (!t || /[.,;:]$/.test(t) || /["“]/.test(t) || /[.!?]\s+\S/.test(t.replace(/…/g, ''))) return false;
  if (/^part \d/i.test(t)) return true;
  if (ENDS_PICT.test(l)) return !/\?$/.test(t);
  return !!next && t.length <= 40 && !/[!?]$|:/.test(t) && /^\p{Lu}/u.test(t) && !/^level \d/i.test(t);
}
/** "Part 1: Quick Check ✏️" as "Quick Check". */
const headWords = (l: string): string => plainWords(l).replace(/^part \d+\s*[:.–-]\s*/i, '');

/** Splits a long paragraph at its sentences, so no reading page is longer than `max` letters. */
export function readingPages(paragraphs: string[], aim = 220, max = 400): string[] {
  const pieces = paragraphs.flatMap((p) => {
    if (p.length <= max) return [p];
    const out: string[] = [];
    for (const s of p.match(/[^.!?]+[.!?]+["”’]*\s*|[^.!?]+$/g) ?? [p]) {
      const last = out.length - 1;
      if (last >= 0 && (out[last] + s).length <= aim) out[last] += s;
      else out.push(s);
    }
    return out.map((x) => x.trim());
  });
  const pages: string[] = [];
  for (const p of pieces) {
    const last = pages.length - 1;
    if (last >= 0 && pages[last].length + p.length + 1 <= aim) pages[last] += ` ${p}`;
    else pages.push(p);
  }
  return pages;
}

/** The words of a sentence in the order the answer gives them; null when they do not make it. */
export function inOrder(pieces: string[], sentence: string): string[] | null {
  const left = pieces.map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let rest = key(sentence);
  while (left.length) {
    const i = left.map((p, k) => ({ k, w: key(p) })).filter((x) => rest === x.w || rest.startsWith(`${x.w} `)).sort((a, b) => b.w.length - a.w.length)[0]?.k;
    if (i === undefined) return null;
    rest = rest.slice(key(left[i]).length).trim();
    out.push(left.splice(i, 1)[0]);
  }
  if (rest) return null;
  // The last word takes the sentence's own ending.
  const end = /[.!?]+$/.exec(sentence.trim())?.[0] ?? '';
  out[out.length - 1] = out[out.length - 1].replace(/[.,!?]+$/, '') + end;
  return out;
}

/** Cuts pairs into questions of 2 to 4: 6 are 3 and 3, 5 are 3 and 2. */
export function cutPairs<T>(pairs: T[]): T[][] {
  const n = Math.ceil(pairs.length / 4);
  const out: T[][] = [];
  for (let i = 0, at = 0; i < n; i++) {
    const size = Math.ceil((pairs.length - at) / (n - i));
    out.push(pairs.slice(at, (at += size)));
  }
  return out;
}

// ------------------------------------------------------------------ the answer key under the table

interface AnswerKey {
  /** Letters, by question number ("1. C (tuktok)   2. A …"). */
  letters: Map<number, string>;
  /** Answers in words to the questions about the story ("Sagot sa Usap Tayo"). */
  words: Map<number, string>;
}

const KEY_HEAD = /^(sagot sa|mga sagot|answer key|answers? to|key to correction)/i;

function readKey(lines: string[]): AnswerKey {
  const out: AnswerKey = { letters: new Map(), words: new Map() };
  for (const l of lines) {
    const letters = [...l.matchAll(/(\d{1,2})[.)]\s*([A-F])\b(?=\s*(?:\(|\d|$|[,;]))/g)];
    if (letters.length) for (const m of letters) out.letters.set(+m[1], m[2]);
    else {
      const m = NUMBERED.exec(l);
      if (m) out.words.set(+m[1], m[2].trim());
    }
  }
  return out;
}

/** What an "⚙️ App:" line says is right: the answer's words, and the hint. */
function appAnswer(line: string): { right: string; hint: string } {
  const t = line.replace(APP, '');
  const hint = /(?:show the hint|hint|pahiwatig)\s*:\s*["“](.+?)["”]/i.exec(t)?.[1] ?? '';
  const right = /(?:correct answers?|correct pairs?|tamang (?:mga )?sagot)\s*(?:is|are|ay|:)\s+(.+)$/i.exec(t.replace(/\s*(?:show the hint|hint|pahiwatig)\s*:.*$/i, ''))?.[1] ?? '';
  return { right: right.trim(), hint };
}

// ------------------------------------------------------------------ one lesson

class Reader {
  readonly pages: LessonPage[] = [];
  readonly todo: AhaLesson['todo'] = [];
  readonly pictureOf: Record<string, number> = {};
  readonly leftOut: string[] = [];
  source = '';
  bookTitle = '';
  /** The headings of each part, to match the To-Do List's lines. */
  readonly heads: Record<string, string[]> = {};
  private section = '';
  private lines: string[] = [];
  private i = 0;
  private texts: string[] = [];
  private head = '';
  /** What several lists belong to ("Learn the Patterns"): it stands over the first of them. */
  private over = '';
  /** Questions wait here, so that those one after another are one activity. */
  private quiz: { title: string; instruction: string; questions: Activity[]; pics: string[] } | null = null;
  private picture: number | null = null;

  constructor(
    private readonly english: boolean,
    private readonly answers: AnswerKey,
    private readonly id: (prefix: string) => string,
    private readonly teacher: string,
  ) {}

  private tr = (en: string, fil: string) => (this.english ? en : fil);

  part(section: string, lines: string[]): void {
    this.section = section;
    this.heads[section] = lines.filter((l, i) => isHeading(l, lines[i + 1])).map((l) => key(headWords(l)));
    this.lines = lines;
    this.i = 0;
    if (section === 'Affirmation') return this.affirm();
    while (this.i < this.lines.length) this.step();
    this.flush();
  }

  // ---------- pages ----------

  private add(page: Omit<LessonPage, 'id' | 'section'>): LessonPage {
    const p: LessonPage = { id: this.id('pg'), section: this.section, ...page };
    this.pages.push(p);
    return p;
  }

  private addBlocks(blocks: Block[]): void {
    if (blocks.length) this.add({ text: blocksText(blocks), blocks });
  }

  private need(text: string): void {
    this.todo.push({ page: this.pages.length - 1, text });
  }

  private set(kind: FormatKind, items: SetItem[], more: { title?: string; instruction?: string } = {}): void {
    if (!items.length) return;
    const info = FORMAT_KINDS.find((k) => k.key === kind)!;
    const own = this.english ? info.en! : { title: info.fil, instruction: info.instruction };
    const set: SetBlock = {
      type: 'set', kind, title: (more.title || own.title).slice(0, 120), instruction: (more.instruction || own.instruction).slice(0, 600), answer: info.answer,
      ...(kind === 'quiz' ? {} : { where: 'paper' as const, paper: 'phone' as const }),
      items: items.map((it, n) => ({ ...it, n: n + 1 })),
    };
    this.add({ text: set.instruction, blocks: [set] });
  }

  // ---------- line by line ----------

  private peek = (k = 0): string | undefined => this.lines[this.i + k];

  private step(): void {
    const l = this.lines[this.i];
    const pic = PICTURE.exec(l);
    if (pic) {
      this.picture = +pic[1];
      this.i++;
      return;
    }
    const label = labelOf(l);
    if (label) {
      this.i++;
      return this.activity(label.label, label.rest);
    }
    if (isApp(l)) {
      this.i++;
      this.leftOut.push(l.replace(APP, ''));
      return;
    }
    const book = /^(book title|pamagat)\s*:\s*(.+)$/i.exec(l);
    const source = /^(source|pinagkunan|author|may-?akda)\s*:\s*(.+)$/i.exec(l);
    if (book || source) {
      if (book) this.bookTitle = plainWords(book[2]);
      else this.source = plainWords(source![2]);
      this.i++;
      return;
    }
    // Faces to choose from without a label: the line before asks the question.
    if (picksOf(l).length >= 3) {
      this.i++;
      const asked = this.texts.pop() ?? this.tr('How are you feeling today?', 'Kumusta ka ngayong araw?');
      return this.checkin(asked.replace(/\s*:$/, '.'), picksOf(l));
    }
    if (NUMBERED.test(l)) return this.numbered();
    if (isHeading(l, this.peek(1))) {
      this.flush();
      this.head = l;
      this.i++;
      if (this.isStory()) this.story();
      return;
    }
    this.closeQuiz();
    this.texts.push(l);
    this.i++;
  }

  /** The heading for what comes now, used once; as a title it has no pictures. */
  private title(): string {
    const t = headWords(this.head);
    this.head = '';
    return t;
  }

  /** What was said so far becomes a page: words, and lists as points. */
  private flush(): void {
    this.closeQuiz();
    const lines = this.texts;
    this.texts = [];
    const head = this.head;
    this.head = '';
    const blocks: Block[] = [];
    let words: string[] = [];
    let used = false;
    const close = () => {
      if (words.length) blocks.push({ type: 'text', text: words.join('\n') });
      words = [];
    };
    for (let i = 0; i < lines.length; ) {
      let to = i;
      while (to < lines.length && isListLine(lines[to])) to++;
      const items = lines.slice(i, to).flatMap((l) => (/\s\|\s/.test(l) ? l.split(/\s+\|\s+/) : [l])).map((l) => l.replace(/^•\s*/, '').trim()).filter(Boolean);
      if (items.length < 2) {
        if (!used && head) words.push(head);
        used = true;
        words.push(lines[i++]);
        continue;
      }
      close();
      blocks.push({ type: 'bullets', ...(!used && head ? { title: headWords(head) } : {}), items: items.slice(0, 30) });
      used = true;
      i = to;
    }
    if (!lines.length && head) words.push(head);
    close();
    if (!blocks.length) return;
    if (this.over) blocks.unshift({ type: 'text', text: this.over });
    this.over = '';
    // Short words one after another share a page.
    const last = this.pages.at(-1);
    const text = blocksText(blocks);
    if (last?.section === this.section && last.blocks?.every((b) => b.type === 'text') && blocks.every((b) => b.type === 'text') && last.text.length + text.length <= 420) {
      last.blocks.push(...blocks);
      last.text = blocksText(last.blocks);
      return;
    }
    this.addBlocks(blocks);
  }

  // ---------- the story ----------

  /** After this heading comes a story: whole sentences, three or more lines of them, and no sums. */
  private isStory(): boolean {
    if (this.section !== 'Kwentalakayan') return false;
    const run = this.storyLines();
    return run.length >= 3 && !run.some((l) => isListLine(l));
  }
  private storyLines(): string[] {
    const out: string[] = [];
    for (let k = 0; ; k++) {
      const l = this.peek(k);
      if (l === undefined || NUMBERED.test(l) || labelOf(l) || isApp(l) || picksOf(l).length || (!PICTURE.test(l) && isHeading(l, this.peek(k + 1)))) return out;
      out.push(l);
    }
  }
  private story(): void {
    const run = this.storyLines();
    this.i += run.length;
    // The teacher's own words after the story end with a little picture: they are not the story.
    const after: string[] = [];
    while (run.length > 1 && ENDS_PICT.test(run[run.length - 1])) after.unshift(run.pop()!);
    this.reading([this.title()]);
    let part: string[] = [];
    for (const l of [...run, '[[end]]']) {
      const pic = PICTURE.exec(l);
      if (!pic && l !== '[[end]]') {
        part.push(plainWords(l));
        continue;
      }
      this.reading(readingPages(part));
      part = [];
      if (pic) this.picture = +pic[1];
    }
    this.texts.push(...after);
  }
  private reading(texts: string[]): void {
    for (const text of texts.filter(Boolean)) {
      const p = this.add({ text });
      if (this.picture !== null) this.pictureOf[p.id] = this.picture;
      this.picture = null;
    }
  }

  // ---------- numbered lines ----------

  private numbered(): void {
    const items: { n: number; text: string }[] = [];
    const m = NUMBERED.exec(this.lines[this.i])!;
    // A question with its choices under it or beside it.
    const next = this.peek(1);
    if (choicesOf(m[2]).choices.length > 1 || (next && choicesOf(next).choices.length)) {
      this.i++;
      this.choiceQuestion(+m[1], m[2]);
      return;
    }
    for (let x = NUMBERED.exec(this.peek() ?? ''); x; x = NUMBERED.exec(this.peek() ?? '')) {
      items.push({ n: +x[1], text: x[2].trim() });
      this.i++;
      if (this.peek() && choicesOf(this.peek()!).choices.length) {
        this.i--;
        items.pop();
        break;
      }
    }
    const texts = items.map((x) => x.text);
    if (texts.filter((t) => /\s[–—-]\s/.test(t)).length > texts.length / 2) return this.words(texts);
    if (texts.filter((t) => /\?/.test(t)).length > texts.length / 2) {
      const title = this.said();
      return this.set('typed', items.map((x) => ({ n: 0, prompt: x.text, answer: this.answers.words.get(x.n) ?? '' })), { title });
    }
    const title = this.said();
    this.addBlocks([{ type: 'bullets', ...(title ? { title } : {}), items: texts.slice(0, 30) }]);
  }

  /** Puts the words before an activity on their page, under their heading, and gives the heading to the activity too. */
  private said(): string {
    if (!this.texts.length) return this.title();
    const head = headWords(this.head);
    this.flush();
    return head;
  }

  /** "tall – high in height. Example: Princess is tall." as a word card. */
  private words(texts: string[]): void {
    const title = this.said();
    const items = texts.map((t) => {
      const [term, ...rest] = t.split(/\s[–—-]\s/);
      const [meaning, example] = rest.join(' – ').split(/\s*(?:Example|Halimbawa)\s*:\s*/i);
      return { term: plainWords(term).slice(0, 120), meaning: (meaning ?? '').trim(), ...(example?.trim() ? { example: example.trim() } : {}) };
    });
    this.addBlocks([{ type: 'terms', ...(title ? { title } : {}), items: items.slice(0, 20) }]);
  }

  // ---------- questions ----------

  private question(q: Omit<Activity, 'id'>, pic = ''): Activity {
    if (!this.quiz) {
      const own = !this.texts.length;
      const title = this.said();
      this.quiz = { title: own ? title : '', instruction: '', questions: [], pics: [] };
    }
    const full: Activity = { id: this.id('act'), ...q };
    if (this.picture !== null && pic) {
      this.pictureOf[full.id] = this.picture;
      pic = '';
    }
    this.picture = null;
    this.quiz.questions.push(full);
    this.quiz.pics.push(pic);
    return full;
  }

  private closeQuiz(): void {
    const q = this.quiz;
    if (!q) return;
    this.quiz = null;
    this.set('quiz', [{ n: 1, prompt: '', answer: '' }], { title: q.title, instruction: q.instruction });
    const page = this.pages[this.pages.length - 1];
    page.blocks = [withQuestions(page.blocks![0] as SetBlock, q.questions)];
    q.pics.forEach((p, i) => p && this.need(`Question ${i + 1}: add ${p}`));
    q.questions.forEach((x, i) => x.answer < 0 && this.need(`Question ${i + 1}: the file has no answer for it`));
  }

  /** The answer on the lines after a question ("⚙️ App: correct answer is A."), if there is one. */
  private app(): { right: string; hint: string; line: string } {
    const l = this.peek();
    if (!l || !isApp(l)) return { right: '', hint: '', line: '' };
    this.i++;
    return { ...appAnswer(l), line: l.replace(APP, '') };
  }

  private rightOf(choices: string[], right: string): number {
    const letter = /^([A-F])(?=$|[\s.,(])/.exec(right)?.[1];
    if (letter && letter.charCodeAt(0) - 65 < choices.length) return letter.charCodeAt(0) - 65;
    return choices.findIndex((c) => key(c) === key(right));
  }

  /** A numbered question, then its choices: on their own lines, or on one. `later`: its answer line may be for several. */
  private choiceQuestion(n: number, asked: string, later = false): Activity {
    const inline = choicesOf(asked);
    let { choices } = inline;
    while (this.peek()) {
      const more = /^([A-F])[.)]\s+/.exec(this.peek()!);
      if (!more || more[1].charCodeAt(0) - 65 !== choices.length) break;
      const here = choicesOf(this.peek()!).choices;
      choices = [...choices, ...(here.length ? here : [this.peek()!.slice(more[0].length).trim()])];
      this.i++;
    }
    const app = later ? { right: '', hint: '' } : this.app();
    const right = app.right || this.answers.letters.get(n) || '';
    return this.question({ prompt: unquote(inline.before), choices: choices.slice(0, 4), answer: this.rightOf(choices.slice(0, 4), right), ...(app.hint ? { hint: app.hint } : {}) });
  }

  // ---------- the labelled activities ----------

  private checkin(prompt: string, cards: string[], text = ''): void {
    this.closeQuiz();
    // After words of their own, the heading is theirs.
    const own = !this.texts.length;
    const title = this.said();
    this.set('checkin', [{ n: 1, prompt: prompt.slice(0, 1000), answer: '', cards: cards.slice(0, 8).map((c) => c.slice(0, 80)), ...(text ? { text } : {}) }], { title: own ? title : '' });
  }

  /** The lines of an activity: up to the next label, heading or page of its own. */
  private body(stop: (l: string) => boolean = () => false): string[] {
    const out: string[] = [];
    while (this.peek() !== undefined && !labelOf(this.peek()!) && !isApp(this.peek()!) && !stop(this.peek()!)) out.push(this.lines[this.i++]);
    return out;
  }
  private headingHere = (l: string): boolean => isHeading(l, this.lines[this.lines.indexOf(l, this.i) + 1]);

  private activity(label: Label, rest: string): void {
    const asks = label === 'multi' || label === 'choice' || label === 'blank' || label === 'truefalse' || label === 'match' || label === 'order';
    if (!asks) this.closeQuiz();
    switch (label) {
      case 'checkin':
      case 'tap': {
        // "How are you feeling today?" stands over "Tap to Choose".
        const asked = label === 'tap' ? (this.texts.pop() ?? this.tr('How are you feeling today?', 'Kumusta ka ngayong araw?')) : rest;
        const cards: string[] = [];
        while (this.peek() && picksOf(this.peek()!).length) cards.push(...picksOf(this.lines[this.i++]));
        if (cards.length < 2) {
          this.texts.push(asked);
          return;
        }
        const app = this.app().line;
        const frame = quoted(app).find((q) => /_{2,}/.test(q))?.replace(/_{2,}/, '____') ?? '';
        if (app && !frame) this.leftOut.push(app);
        return this.checkin(asked, cards, frame);
      }
      case 'todo':
        return this.todoList();
      case 'read':
        return this.listen();
      case 'match':
        return this.matching();
      case 'order':
        return this.sentences();
      case 'multi':
      case 'choice':
      case 'blank':
      case 'truefalse':
        return this.questions(label);
      case 'typed':
        return this.openEnded();
      case 'speak':
        return this.speaking();
      case 'role':
        return this.rolePlay();
      case 'rating': {
        const items = this.body((l) => !/^[•\-–*]|^\d+[.)]/.test(l)).map((l) => l.replace(/^(?:[•\-–*]|\d+[.)])\s*/, '').trim());
        const app = this.app().line;
        if (app) this.leftOut.push(app);
        return this.set('rating', items.map((t) => ({ n: 0, prompt: t, answer: '' })), { title: this.said() });
      }
      case 'draw': {
        const title = this.said();
        return this.paper(title, this.body(this.headingHere).join(' '));
      }
      case 'family':
        return this.family();
      case 'chant':
        return this.affirm();
    }
  }

  private todoList(): void {
    const before = this.body((l) => /^[☐□❑]/.test(l));
    const items: string[] = [];
    while (/^[☐□❑]/.test(this.peek() ?? '')) items.push(this.lines[this.i++].replace(/^[☐□❑]\s*(\d+[.)]\s*)?/, '').trim());
    const words = [...this.texts, ...before];
    this.texts = [];
    this.head = '';
    const one = words.length === 1 && words[0].length <= 60 ? words[0].replace(/[.:]$/, '') : '';
    this.addBlocks([
      ...(words.length && !one ? [{ type: 'text' as const, text: words.join('\n') }] : []),
      { type: 'route', ...(one ? { title: one } : {}), items: items.slice(0, 12).map((x) => x.slice(0, 300)) },
    ]);
  }

  /** Word cards, speeches (each a reading page for the teacher's voice), or sentence patterns as points. */
  private listen(): void {
    const first = this.peek() ?? '';
    if (NUMBERED.test(first)) return;
    if (!SPEECH.test(first) && !PICTURE.test(first)) {
      // Patterns: each little heading with its sentences is a list of points; what they are part of stands over them.
      this.over = this.said();
      return;
    }
    const title = this.said();
    this.reading([title]);
    while (this.peek() && (SPEECH.test(this.peek()!) || PICTURE.test(this.peek()!))) {
      const l = this.lines[this.i++];
      const pic = PICTURE.exec(l);
      if (pic) this.picture = +pic[1];
      else this.reading(readingPages([plainWords(l)], 400));
    }
  }

  private matching(): void {
    let asked = this.tr('Match the pairs.', 'Pagtambalin ang magkapareha.');
    const pairs: MatchPair[] = [];
    let words: string[] = [], pictures: string[] = [];
    for (const l of this.body(this.headingHere)) {
      const two = l.split(/\s*[↔⟷]\s*/);
      const list = /^(words|mga salita|pictures|mga larawan)\s*:\s*(.+)$/i.exec(l);
      if (two.length === 2) pairs.push({ left: unquote(two[0]), right: unquote(two[1]) });
      else if (list) (/^(words|mga salita)/i.test(list[1]) ? (words = list[2].split(/\s*,\s*/)) : (pictures = list[2].split(/\s*,\s*/)));
      else asked = l.replace(NUMBERED, '$2');
    }
    const app = this.app();
    if (words.length) {
      asked = this.tr('Match each word to its picture.', 'Itugma ang bawat salita sa larawan nito.');
      const said = app.right.split(/\.\s/)[0].split(/\s*,\s*/).map((p) => p.split(/\s*[–—]\s*/));
      for (const w of words) {
        const mine = said.find((p) => p.length === 2 && key(p[0]) === key(w));
        // "short–short person" is the picture "a short person": the one with the most words of it.
        const same = (p: string) => key(p).split(' ').filter((x) => x.length > 2 && key(mine![1]).split(' ').includes(x)).length;
        const named = mine && [...pictures].sort((a, b) => same(b) - same(a)).find((p) => same(p) > 0);
        pairs.push({ left: w.trim(), right: (named ?? mine?.[1] ?? pictures[words.indexOf(w)] ?? '').replace(/\.$/, '').trim() });
      }
    }
    if (pairs.length < 2) return;
    for (const some of cutPairs(pairs)) {
      this.question(
        { kind: 'match', prompt: asked, choices: some.map((p) => p.right), answer: 0, pairs: some },
        words.length ? `the pictures: ${some.map((p) => p.right).join(', ')}` : '',
      );
    }
  }

  private sentences(): void {
    const rows = this.body((l) => !NUMBERED.test(l)).map((l) => NUMBERED.exec(l)![2].split(/\s+·\s+/).map((x) => x.trim()).filter(Boolean));
    const app = this.app();
    const answers = quoted(app.right).length ? quoted(app.right) : app.right.split(/\s*\/\s*/).filter(Boolean);
    rows.forEach((pieces, i) => {
      const right = answers[i] ? inOrder(pieces, answers[i]) : null;
      this.question({ kind: 'order', prompt: this.tr('Put the words in order.', 'Ayusin ang mga salita para mabuo ang pangungusap.'), choices: (right ?? pieces).slice(0, 12), answer: right ? 0 : -1 });
    });
  }

  /** Multiple Select, Multiple Choice, Fill in the Blank, True or False: one question after another, each with its answer. */
  private questions(label: 'multi' | 'choice' | 'blank' | 'truefalse'): void {
    let asked = '';
    const waiting: Activity[] = [];
    while (this.peek() !== undefined) {
      const l = this.peek()!;
      if (isApp(l)) {
        const app = this.app();
        // "correct answers are A, B, A.": one for each question since the last answer; fewer are for the last ones.
        const letters = app.right.replace(/\.$/, '').split(/\s*(?:,|\band\b|\bat\b)\s*/i).filter(Boolean);
        const open = waiting.filter((q) => q.answer < 0);
        const mine = open.slice(-Math.max(1, letters.length));
        mine.forEach((q, i) => (q.answer = this.rightOf(q.choices, mine.length === 1 ? app.right.replace(/\.$/, '') : (letters[i] ?? ''))));
        if (app.hint && waiting.length) waiting[waiting.length - 1].hint = app.hint;
        waiting.length = 0;
        continue;
      }
      if (labelOf(l) || this.headingHere(l)) return;
      const m = NUMBERED.exec(l) ?? /^(?:question|tanong)\s*(\d+)\s*[:.]\s*(.+)$/i.exec(l);
      const picks = picksOf(l);
      const pick = /^(picture of|larawan n[gi])\s+([^:]+):\s*(.+)$/i.exec(m ? m[2] : l);
      const either = /^(.*?)\s*\[\s*(.+?)\s*\/\s*(.+?)\s*\]$/.exec(m ? m[2] : l);
      if (picks.length && label === 'multi') {
        this.i++;
        while (this.peek() && /^[☐□❑]/.test(this.peek()!)) picks.push(...picksOf(this.lines[this.i++]));
        const { right, hint } = this.app();
        const some = picks.slice(0, 6);
        const said = ` ${key(right)} `;
        const answers = some.flatMap((c, k) => (key(c) && said.includes(` ${key(c)} `) ? [k] : []));
        this.question({ kind: 'multi', prompt: asked, choices: some, answers, answer: answers[0] ?? -1, ...(hint ? { hint } : {}) });
        asked = '';
      } else if (pick) {
        this.i++;
        waiting.push(this.question({ prompt: unquote(asked) || this.tr('Who is this?', 'Sino ito?'), choices: choicesOf(pick[3]).choices.slice(0, 4), answer: -1 }, `a picture of ${pick[2].trim()}`));
      } else if (either) {
        this.i++;
        const two = [either[2], either[3]], app = this.app();
        const tf = label === 'truefalse' || /^(true|tama)$/i.test(two[0]);
        const right = two.findIndex((c) => key(c) === key(app.right));
        if (tf) {
          const words = trueFalseWords(this.english ? 'English' : 'Tagalog');
          this.question({ kind: 'truefalse', prompt: either[1], choices: words, answer: right, ...(app.hint ? { hint: app.hint } : {}) });
        } else {
          const sentence = either[1].replace(/_{2,}/g, '___');
          const first = right === 1 ? [two[1], two[0]] : two;
          const ok = right >= 0 && blankCount(sentence) === 1;
          this.question(
            ok
              ? { kind: 'blank', prompt: this.tr('Tap the correct word.', 'Pindutin ang tamang salita.'), sentence, choices: first, answer: 0, ...(app.hint ? { hint: app.hint } : {}) }
              : { prompt: either[1], choices: two, answer: right, ...(app.hint ? { hint: app.hint } : {}) },
          );
        }
      } else if (m && label !== 'multi') {
        this.i++;
        waiting.push(this.choiceQuestion(+m[1], m[2], true));
      } else if (choicesOf(l).before === '' && choicesOf(l).choices.length > 1 && asked) {
        this.i++;
        waiting.push(this.question({ prompt: unquote(asked), choices: choicesOf(l).choices.slice(0, 4), answer: -1 }));
        asked = '';
      } else {
        this.i++;
        asked = m ? m[2] : l;
      }
    }
  }

  private openEnded(): void {
    const title = this.said();
    const lines = this.body(this.headingHere);
    const app = this.app().line;
    const example = lines.find((l) => /^(example|halimbawa)\s*:/i.test(l))?.replace(/^\w+\s*:\s*/, '').trim() ?? '';
    const asked = lines.filter((l) => !/^(example|halimbawa)\s*:/i.test(l)).join(' ').replace(/^(?:question|tanong)\s*\d+\s*[:.]\s*/i, '');
    const frame = quoted(asked).find((q) => /_{2,}/.test(q)) ?? '';
    // "Answer in a complete sentence: “…”" keeps its words; the sentence to finish stands by itself.
    const prompt = (frame ? asked.replace(/\s*:?\s*["“][^"“”]*_{2,}[^"“”]*["”]/, '.').replace(/([.?!])\.$/, '$1') : asked).trim();
    const model = /(?:model answer|sample answers?|halimbawa ng sagot)\s*:\s*["“]([^"“”]+)["”]/i.exec(app)?.[1] ?? (/example as a model answer/i.test(app) ? example : '');
    if (app && !model) this.leftOut.push(app);
    const text = frame ? frame.replace(/_{2,}/g, '____') : example;
    this.set('typed', [{ n: 1, prompt, answer: model, ...(text ? { text } : {}) }], { title });
  }

  private speaking(): void {
    const title = this.said();
    const lines = this.body(this.headingHere);
    const items: SetItem[] = [];
    for (const l of lines) {
      if (/^(level|antas) \d+$/i.test(l)) items.push({ n: 0, who: l, prompt: '', answer: '' });
      else if (items.length) items[items.length - 1].prompt = `${items[items.length - 1].prompt} ${unquote(l)}`.trim();
      else items.push({ n: 0, prompt: unquote(l), answer: '' });
    }
    const app = this.app().line;
    if (app) this.leftOut.push(app);
    this.set('speak', items.filter((it) => it.prompt), { title });
    if (items.some((it) => it.who)) this.need(this.todoVoice(items.length));
  }
  private todoVoice = (n: number) => `Record your voice for the ${n} lines, so the child hears them first (optional)`;

  private rolePlay(): void {
    const title = this.said();
    const before = this.body((l) => SPEECH.test(l));
    const lines = this.body((l) => !SPEECH.test(l)).map((l) => SPEECH.exec(l)!);
    if (!lines.length) return;
    this.set('role', lines.map((m) => ({ n: 0, who: m[1].trim(), prompt: m[2].trim(), answer: '' })), { title, instruction: before.join(' ') || undefined });
    this.need(this.todoVoice(lines.length));
  }

  /** Done on paper: the child draws or writes, and the parent can send a photo. */
  private paper(title: string, what: string): void {
    if (!what) return;
    const set: SetBlock = {
      type: 'set', title: title || this.tr('Draw It', 'Iguhit Mo'), instruction: this.tr('Do it on paper. A parent can send a photo of it.', 'Gawin sa papel. Maaaring ipadala ng magulang ang larawan nito.'),
      answer: 'words', where: 'paper', paper: 'sheet', items: [{ n: 1, prompt: what.slice(0, 1000), answer: '' }],
    };
    this.add({ text: set.instruction, blocks: [set] });
  }

  /** A game away from the phone: how to play it, its card, then "done". */
  private family(): void {
    const title = this.title();
    const lines = this.body();
    const steps = lines.filter((l) => NUMBERED.test(l)).map((l) => ({ text: NUMBERED.exec(l)![2] }));
    const at = lines.findIndex((l) => NUMBERED.test(l));
    const intro = [...this.texts, ...lines.slice(0, at < 0 ? 0 : at)];
    this.texts = [];
    this.addBlocks([
      ...(intro.length ? [{ type: 'text' as const, text: intro.join('\n') }] : []),
      ...(steps.length ? [{ type: 'steps' as const, ...(title ? { title } : {}), items: steps.slice(0, 12) }] : []),
    ]);
    this.head = '';
    const after = lines.slice(at < 0 ? 0 : at).filter((l) => !NUMBERED.test(l));
    if (after.length && isHeading(after[0], after[1])) this.head = after.shift()!;
    this.texts = after;
    this.flush();
    this.paper(title, this.tr('Play the game, then show your card.', 'Laruin ito, saka ipakita ang natapos mo.'));
  }

  /** The last part: the words for oneself, in the guide's speech bubble. */
  private affirm(): void {
    const at = this.lines.findIndex((l, i) => i >= this.i && labelOf(l)?.label === 'chant');
    const lines = this.lines.slice(at >= 0 ? at + 1 : this.i).filter((l) => !isApp(l) && !PICTURE.test(l));
    this.i = this.lines.length;
    const words = lines.map((l) => {
      const t = l.trim();
      const tail = new RegExp(`(?:${PICT}|\\s)+$`, 'u').exec(t)?.[0].trim() ?? '';
      return `${unquote(tail ? t.slice(0, t.lastIndexOf(tail)) : t)}${tail ? ` ${tail}` : ''}`;
    });
    if (!words.length) return;
    const title = words.length > 1 && plainWords(words[0]).length <= 40 ? words.shift()! : '';
    const block: AffirmBlock = { type: 'affirm', ...(title ? { title } : {}), text: words.join('\n').slice(0, 600), pose: 'celebrate' };
    this.addBlocks([block]);
  }

  /** "Si Teacher ________": the teacher's own name. */
  named(line: string): string {
    return this.teacher ? line.replace(/(\bTeacher\s+)_{3,}/g, `$1${this.teacher}`) : line;
  }
}

// ------------------------------------------------------------------ the To-Do List's parts

/**
 * The part each line of the checklist stands for: by the heading it names ("Usap Tayo"), or by its own words ("Mga Bagong
 * Salita"), else the part after the one before it.
 */
export function todoPartsOf(items: string[], heads: Record<string, string[]>): string[] {
  const order = PARTS.map((p) => p.section).filter((s) => s in heads && s !== 'Gawain Checklist');
  const out = items.map((line) => {
    const all = key(line), label = key(line.split(':')[0]);
    const scored = order.map((section) => {
      const p = PARTS.find((x) => x.section === section)!;
      let s = p.head.test(line) ? 6 : 0;
      for (const h of heads[section]) {
        if (h.length < 4) continue;
        if (all.includes(h)) s += 3;
        else if (label.length >= 4 && h.includes(label)) s += 2;
      }
      if (p.words.test(line.split(':')[0])) s += 2;
      else if (p.words.test(line)) s += 1;
      return { section, s };
    });
    const best = scored.reduce((a, b) => (b.s > a.s ? b : a), { section: '', s: 0 });
    return best.section;
  });
  out.forEach((s, i) => {
    if (s) return;
    const before = i ? order.indexOf(out[i - 1]) : -1;
    const next = out.slice(i + 1).find(Boolean);
    out[i] = next && order.indexOf(next) <= before + 1 ? next : (order[before + 1] ?? '');
  });
  return out;
}

// ------------------------------------------------------------------ the document

const uidLike = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

function subjectIn(label: string): SubjectKey | null {
  if (/\bmath|matematika|numeracy/i.test(label)) return 'math';
  if (/\benglish\b/i.test(label)) return 'english';
  if (/alpabasa/i.test(label)) return 'alpabasa';
  if (/\breading\b|pagbasa|filipino/i.test(label)) return 'pagbasa';
  if (/\bscience|agham/i.test(label)) return 'science';
  if (/makabansa/i.test(label)) return 'makabansa';
  if (/gmrc|\bvalues\b/i.test(label)) return 'gmrc';
  if (/\barts?\b/i.test(label)) return 'arts';
  return null;
}

/** Every lesson in the document, in order; the empty form is left out. `teacher`: the name for "Si Teacher ________". */
export function parseAhaFormat(text: string, makeId: (prefix: string) => string = uidLike, teacher = ''): AhaLesson[] {
  interface Raw {
    title: string;
    parts: Map<string, string[]>;
    key: string[];
  }
  const raws: Raw[] = [];
  let now: Raw | null = null, part = '', title = '', inKey = false;
  for (const line of linesOf(text)) {
    if (FORMAT_TITLE.test(line)) {
      title = line.replace(FORMAT_TITLE, '').replace(/^\s*[–—:-]\s*/, '').trim();
      now = null;
      continue;
    }
    const head = ahaPartOf(line);
    if (head && (!now || !(head in Object.fromEntries(now.parts)) || head === CHECK_IN_PART) && !(inKey && head !== CHECK_IN_PART)) {
      if (!now || now.parts.has(head)) {
        raws.push((now = { title, parts: new Map(), key: [] }));
        title = '';
      }
      now.parts.set((part = head), []);
      inKey = false;
      continue;
    }
    if (!now) continue;
    if (KEY_HEAD.test(plainWords(line)) && /sagot|answer|key/i.test(line) && !NUMBERED.test(line)) inKey = true;
    (inKey ? now.key : now.parts.get(part)!).push(line);
  }

  return raws
    .filter((r) => [...r.parts.values()].some((l) => l.length))
    .map((r) => {
      const everything = [...r.parts.values()].flat().join(' ');
      // The document's own labels are in English: the language is that of the words for the child.
      const child = [...r.parts.values()].flat().filter((l) => !labelOf(l) && !isApp(l)).join(' ');
      const named = /^(.*?)[,\s]+((?:aralin|lesson)\s*[_\d]*)\s*[:.–-]\s*(.+)$/i.exec(r.title);
      const english = /\benglish\b/i.test(r.title) || detectLanguage(child || everything) === 'English';
      const reader = new Reader(english, readKey(r.key), makeId, teacher.trim());
      const parts: AhaPart[] = [];
      for (const { section } of PARTS) {
        const lines = r.parts.get(section);
        if (!lines?.length) continue;
        const from = reader.pages.length;
        reader.part(section, lines.map((l) => reader.named(l)));
        const pages = reader.pages.slice(from);
        const qs = pages.flatMap((p) => (p.blocks ?? []).flatMap((b) => (b.type === 'set' && b.kind === 'quiz' ? b.items : [])));
        if (pages.length) parts.push({ section, pages, questions: qs.length, answered: qs.filter((it) => (it.q?.answer ?? -1) >= 0).length });
      }
      const heads = Object.fromEntries(parts.map((p) => [p.section, reader.heads[p.section]]));
      for (const p of reader.pages) for (const b of p.blocks ?? []) if (b.type === 'route') b.parts = todoPartsOf(b.items, heads);
      if (!teacher && /\bTeacher\s+_{3,}/.test(everything)) reader.todo.unshift({ page: 0, text: 'Write your name after “Teacher”' });
      const sum = (k: 'questions' | 'answered') => parts.reduce((n, p) => n + p[k], 0);
      const source = /^original$/i.test(reader.source) ? 'Original' : [reader.bookTitle, reader.source].filter(Boolean).join(' · ');
      return {
        title: plainWords(named?.[3] ?? r.title) || reader.bookTitle || 'Lesson',
        label: named ? [named[1].trim(), named[2].replace(/\s*_+$/, '').trim()].filter((x) => x && !/^(aralin|lesson)$/i.test(x)).join(' · ') : '',
        language: english ? 'English' : 'Tagalog',
        subject: subjectIn(named?.[1] ?? r.title),
        source,
        minutes: Math.min(45, Math.max(10, Math.round(reader.pages.length * 0.6 + sum('questions') * 0.5))),
        parts,
        questions: sum('questions'),
        answered: sum('answered'),
        todo: reader.todo,
        pictureOf: reader.pictureOf,
        leftOut: reader.leftOut,
      } satisfies AhaLesson;
    });
}

/** The pictures a lesson still needs, for the teacher's note in the lesson ("a picture of …, page 21"). */
export const openTodo = (l: AhaLesson): string[] => l.todo.map((t) => `Page ${t.page + 1}: ${t.text}`);

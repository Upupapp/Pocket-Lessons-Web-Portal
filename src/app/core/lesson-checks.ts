/**
 * The lesson's pack check, part by part: what is missing, exactly where it is in the editor, whether it can be
 * skipped with "Publish anyway", what the child gets if it is, and which fix the editor can offer. A missing recording
 * never stops a lesson, and a part published without sound on purpose is not missing anything (core/lesson-sound.ts).
 * Keep the keys and the required list in step with the server (src/teaching/pack-checks.ts).
 */
import { boardProblem, isBoard } from './boards';
import { choiceFilled } from './choices';
import { Activity, Lesson, MAX_CHOICES, MAX_PAIRS, MIN_CHOICES, MIN_PAIRS, PACK_LIMIT_BYTES, SetBlock, SetItem, plural, uid } from './models';
import { isTask, taskProblem } from './child-tasks';
import { needsVoice, partName } from './lesson-parts';
import { silentParts, snippet, withoutSound } from './lesson-sound';
import { DAY_MAX_MINUTES } from './day-length';
import { clock, shortTimers } from './part-timers';
import type { SubjectKey } from './subjects';
import { writesOnPhone } from './own-words';
import { tarlProblem } from './tarl-activities';

export type CheckKey = 'pages' | 'title' | 'subject' | 'source' | 'text' | 'voice' | 'timer' | 'activities' | 'checkpoint' | 'review' | 'class' | 'day' | 'size';

/**
 * These can never be skipped: there would be nothing to play, no world to show it in, nobody would get it,
 * a child would get stuck, or it is too heavy.
 */
export const REQUIRED_CHECKS: readonly CheckKey[] = ['pages', 'subject', 'source', 'activities', 'class', 'size'];

export const CHECK_LABELS: Record<CheckKey, string> = {
  pages: 'Lesson has at least one page',
  title: 'Lesson has a title',
  subject: 'Subject chosen',
  source: 'Story source given',
  text: 'Every page has text',
  voice: 'Your voice is on every part that needs it',
  timer: 'Part timers are longer than your voice in them',
  activities: 'Activities are complete',
  checkpoint: 'Checkpoint has questions',
  review: 'Suggested questions are checked',
  class: 'Sent to at least one class',
  day: 'The day stays within 45 minutes',
  size: 'Pack is under 2 MB',
};

/** What the child gets when a skippable check is skipped (shown before "Publish anyway"). */
export const IF_SKIPPED: Record<CheckKey, string> = {
  pages: '',
  title: 'The lesson shows the unit title and part number instead.',
  subject: '',
  source: '',
  text: 'Pages without text show only the picture and your voice; activities without an instruction start straight with the questions.',
  voice: 'The child sees a short note there and reads the words on the screen.',
  timer: 'The time can run out while your voice still plays. With “Let the child finish” the child still finishes; with “Move on” they may miss the end.',
  activities: '',
  checkpoint: 'The checkpoint plays as a normal story lesson, with no quiz.',
  review: 'The suggested questions are used as they are.',
  class: '',
  day: 'A child may need the family phone for longer than AHA’s 45 minutes that day. The lessons stay on the phone, so they can go on the next day.',
  size: '',
};

export type FixKind =
  | 'title'
  | 'subject'
  | 'remove-page'
  | 'remove-question'
  | 'accept-question'
  | 'record-all'
  | 'computer-voice'
  | 'suggest'
  | 'ask-admin'
  | 'lighter'
  | 'timer';

/** One missing part: what it is, where it is, and what can be done about it. */
export interface Issue {
  /** Unique within the lesson, stable while the part exists. */
  id: string;
  check: CheckKey;
  required: boolean;
  /** "Page 3 · Isulat ang numero…" */
  where: string;
  /** "Needs your voice" */
  what: string;
  /** The element to scroll to (its id in the editor). */
  target: string;
  /** Inside the target: what gets the cursor, as a CSS selector. */
  focus?: string;
  fix?: FixKind;
  /** The page or question number in the lesson (0-based), for the fixes that need it. */
  index?: number;
  /** A missing voice: the page or the question it belongs to, for "Publish without sound". */
  silent?: string;
}

export interface PackCheck {
  key: CheckKey;
  label: string;
  ok: boolean;
  required: boolean;
  detail?: string;
}

/** The first field of a question to write in (not a tick box, nor a picture's file picker). */
const FIELD = ':is(input:not([type=radio], [type=checkbox], [type=file]), textarea)';

/** What makes a question impossible for the child, in the teacher's words; '' when nothing does. */
export function questionProblem(a: Activity): string {
  if (!a.prompt.trim()) return 'Write the question';
  if (isBoard(a)) return boardProblem(a);
  if (a.kind === 'match') {
    const pairs = a.pairs ?? [];
    if (pairs.length < MIN_PAIRS || pairs.length > MAX_PAIRS) return 'Needs 2 to 4 pairs';
    if (pairs.some((p) => !p.left.trim() || !p.right.trim())) return 'A pair is not complete';
    const rights = pairs.map((p) => p.right.trim().toLowerCase());
    if (new Set(rights).size < rights.length) return 'Two pairs have the same right-hand side';
    return '';
  }
  if (a.kind === 'truefalse') return a.answer === 0 || a.answer === 1 ? '' : 'Tick true or false';
  if (a.choices.length < MIN_CHOICES || a.choices.length > MAX_CHOICES) return 'Needs 2 to 4 choices';
  if (a.choices.some((_, i) => !choiceFilled(a, i))) return 'A choice is empty';
  if (a.answer < 0 || a.answer >= a.choices.length) return 'Tick the right answer';
  return '';
}

/** The same for one question of an activity inside a part, by the activity's kind. */
export function itemProblem(set: SetBlock, it: SetItem): string {
  if (set.kind === 'quiz') return it.q ? questionProblem(it.q) : 'Write the question';
  return isTask(set.kind) ? taskProblem(set.kind, it, set.items) : tarlProblem(set.kind, it);
}

/**
 * A lesson with a story: at least one reading page with words. AHA's own class songs need no source. Keep in step with
 * the server (pack-checks.ts).
 */
export function hasStory(lesson: Lesson): boolean {
  return lesson.pages.some((p) => needsVoice(p) && !p.song?.aha && !!p.text?.trim());
}

/**
 * Every missing part of the lesson, required ones first.
 * canSendToClass: the teacher has at least one class to send to (otherwise the fix is "Ask your administrator").
 * day: the minutes of the busiest class on the lesson's day (core/day-length.ts).
 */
export function lessonIssues(lesson: Lesson, bytes: number, canSendToClass: boolean, day = 0): Issue[] {
  const out: Issue[] = [];
  const checkpoint = lesson.kind === 'checkpoint';
  const qWord = checkpoint ? 'Question' : 'Activity';

  // Required
  if (!lesson.pages.length) {
    out.push({ id: 'pages', check: 'pages', required: true, where: 'Pages', what: 'The lesson is empty: add a page or a part', target: 'start-empty' });
  }
  if (!lesson.subject) out.push({ id: 'subject', check: 'subject', required: true, where: 'Lesson basics', what: 'No subject chosen', target: 'f-subject', focus: 'select', fix: 'subject' });
  if (hasStory(lesson) && !lesson.storySource?.trim()) {
    out.push({ id: 'source', check: 'source', required: true, where: 'Lesson basics', what: 'Say where the story comes from: "Original", or the book\u2019s title and author', target: 'f-source', focus: 'input' });
  }
  lesson.activities.forEach((a, i) => {
    const problem = questionProblem(a);
    if (problem) {
      out.push({ id: `act-${a.id}`, check: 'activities', required: true, where: `${qWord} ${i + 1}${a.prompt.trim() ? ' · ' + snippet(a.prompt) : ''}`, what: problem, target: `act-${a.id}`, focus: FIELD, fix: 'remove-question', index: i });
    }
  });
  // Numbered activities (Math lessons): every item needs its question and its answer from the key. On paper the key
  // is optional (the teacher checks the notebook or sheet), so only the questions are needed.
  lesson.pages.forEach((p, i) => {
    for (const b of p.blocks ?? []) {
      if (b.type !== 'set') continue;
      const paper = b.where === 'paper';
      const quiz = b.kind === 'quiz';
      const empty = quiz ? [] : b.items.filter((it) => !it.prompt.trim() || (!paper && !it.answer.trim())).map((it) => it.n);
      // Fair Sharing: the things must share out evenly, or no answer is right.
      const uneven = b.kind === 'share' ? b.items.filter((it) => it.groups && it.total && it.total % it.groups !== 0) : [];
      if (uneven.length) {
        out.push({
          id: `share-${p.id}`,
          check: 'activities',
          required: true,
          where: `Page ${i + 1} · ${b.title}`,
          what: `Question ${uneven.map((it) => it.n).join(', ')} does not share out evenly`,
          target: `pg-${p.id}`,
          focus: 'input',
        });
      }
      // A question the child could not answer (the wrong word is not in the sentence, a Check-in with one choice, …).
      const odd = paper && !writesOnPhone(b) ? [] : b.items.map((it) => ({ n: it.n, what: itemProblem(b, it), q: it.q })).filter((x) => x.what);
      // Questions inside a part are as big as those at the end: each one is listed, so each can be gone to.
      if (quiz) {
        for (const x of odd) {
          out.push({
            id: `act-${x.q?.id ?? `${p.id}-${x.n}`}`,
            check: 'activities',
            required: true,
            where: `Page ${i + 1} · ${b.title} · Question ${x.n}`,
            what: x.what,
            target: `pg-${p.id}`,
            focus: x.q ? `#act-${x.q.id} ${FIELD}` : 'input',
          });
        }
      } else if (odd.length) {
        out.push({
          id: `tarl-${p.id}`,
          check: 'activities',
          required: true,
          where: `Page ${i + 1} · ${b.title}`,
          what: `Question ${odd[0].n}: ${odd[0].what}${odd.length > 1 ? ` (and ${odd.length - 1} more)` : ''}`,
          target: `pg-${p.id}`,
          focus: '.kitem.warn input',
        });
      }
      if (b.kind === 'picture' && !p.pictureId) {
        out.push({ id: `pic-${p.id}`, check: 'activities', required: true, where: `Page ${i + 1} · ${b.title}`, what: 'Add the picture the child looks at', target: `pg-${p.id}`, focus: '.pic-add input' });
      }
      if (!b.items.length || empty.length) {
        out.push({
          id: `set-${p.id}-${b.title}`,
          check: 'activities',
          required: true,
          where: `Page ${i + 1} · ${b.title}`,
          what: b.items.length ? `No ${paper ? 'question' : 'answer'} for item${empty.length > 1 ? 's' : ''} ${empty.join(', ')}` : 'No items yet',
          target: `pg-${p.id}`,
          focus: 'input',
        });
      }
    }
  });
  if (!(lesson.classIds ?? []).length) {
    out.push({ id: 'class', check: 'class', required: true, where: 'Send to classes', what: canSendToClass ? 'Choose at least one class' : 'You have no class yet', target: 'sec-classes', focus: 'input', fix: canSendToClass ? undefined : 'ask-admin' });
  }
  if (bytes > PACK_LIMIT_BYTES) {
    out.push({ id: 'size', check: 'size', required: true, where: 'Pack check', what: 'Over 2 MB: too heavy for older phones', target: 'sec-pack', fix: 'lighter' });
  }

  // Can be finished later
  if (!lesson.title.trim()) out.push({ id: 'title', check: 'title', required: false, where: 'Lesson title', what: 'No title yet', target: 'f-title', focus: 'input', fix: 'title' });
  lesson.pages.forEach((p, i) => {
    if (!p.text.trim()) {
      // An activity's text is its instruction line: say so, go to that field, and never offer to remove the activity.
      // An Affirmation with no words yet: go to its heading.
      const set = p.blocks?.find((b) => b.type === 'set');
      const affirm = p.blocks?.some((b) => b.type === 'affirm');
      out.push(
        set
          ? { id: `text-${p.id}`, check: 'text', required: false, where: `Page ${i + 1} · ${set.title}`, what: 'No instruction yet', target: `pg-${p.id}`, focus: 'input.instr', index: i }
          : affirm
            ? { id: `text-${p.id}`, check: 'text', required: false, where: `Page ${i + 1} · Affirmation`, what: 'No words yet', target: `pg-${p.id}`, focus: 'input.af-title', fix: lesson.pages.length > 1 ? 'remove-page' : undefined, index: i }
            : { id: `text-${p.id}`, check: 'text', required: false, where: `Page ${i + 1}`, what: 'No text', target: `pg-${p.id}`, focus: 'textarea', fix: lesson.pages.length > 1 ? 'remove-page' : undefined, index: i },
      );
    }
  });
  // Where the child should hear the teacher, and does not yet: not the parts published without sound on purpose.
  for (const s of silentParts(lesson)) {
    if (s.marked) continue;
    out.push({
      id: `voice-${s.id}`,
      check: 'voice',
      required: false,
      where: s.where,
      what: s.what,
      target: `${s.of === 'page' ? 'pg' : 'act'}-${s.id}`,
      focus: 'pl-voice-recorder button',
      fix: s.reading ? 'record-all' : undefined,
      index: s.index,
      silent: s.id,
    });
  }
  // A part timer shorter than the voice on the pages it counts on: the time could run out while the voice plays.
  for (const s of shortTimers(lesson.pages, lesson.partTimers)) {
    out.push({
      id: `timer-${s.part}`,
      check: 'timer',
      required: false,
      where: `${partName(s.part).title} · timer ${clock(s.timer)}`,
      what: `Your voice in it is ${clock(s.voice)}: give it more time`,
      target: `pg-${lesson.pages[s.first].id}`,
      fix: 'timer',
      index: s.first,
    });
  }
  if (day > DAY_MAX_MINUTES) {
    out.push({ id: 'day', check: 'day', required: false, where: 'The day of the lesson', what: `${day} minutes for a class that day: AHA gives 20 to ${DAY_MAX_MINUTES}`, target: 'sec-day' });
  }
  if (checkpoint && !lesson.activities.some((a) => !a.auto)) {
    out.push({ id: 'checkpoint', check: 'checkpoint', required: false, where: 'Checkpoint questions', what: lesson.activities.length ? 'Check the suggested questions' : 'No questions yet', target: 'sec-acts', fix: lesson.activities.length ? undefined : 'suggest' });
  }
  lesson.activities.forEach((a, i) => {
    if (a.auto && !questionProblem(a)) {
      out.push({ id: `review-${a.id}`, check: 'review', required: false, where: `${qWord} ${i + 1} · ${snippet(a.prompt)}`, what: 'Suggested: check it', target: `act-${a.id}`, focus: FIELD, fix: 'accept-question', index: i });
    }
  });
  return out;
}

/** The pack check card: one line per check, as before, now with its key and kind. */
export function packChecks(lesson: Lesson, bytes: number, day = 0): PackCheck[] {
  const issues = lessonIssues(lesson, bytes, true, day);
  const count = (k: CheckKey) => issues.filter((i) => i.check === k).length;
  const line = (key: CheckKey, detail?: string): PackCheck => ({ key, label: CHECK_LABELS[key], ok: count(key) === 0, required: REQUIRED_CHECKS.includes(key), detail: count(key) ? detail : undefined });
  const checks = [
    line('pages', 'Add a page or a part from the ribbon'),
    line('title'),
    line('subject', 'Choose a subject in Lesson basics'),
    // A lesson with a story needs its source, as the server checks (pack-checks.ts).
    ...(hasStory(lesson) ? [line('source', 'Say where the story comes from in Lesson basics')] : []),
    line('text', `${count('text')} page(s) without text or an instruction`),
    line('voice', `${count('voice')} part(s) with no recording yet`),
    ...(Object.keys(lesson.partTimers ?? {}).length ? [line('timer', `${count('timer')} part timer(s) shorter than your voice`)] : []),
    line('activities', `${count('activities')} activity(ies) incomplete`),
    ...(lesson.kind === 'checkpoint' ? [line('checkpoint', 'Add the story questions')] : []),
    ...(lesson.activities.some((a) => a.auto) ? [line('review', `${count('review')} suggested question(s) to check`)] : []),
    line('class', 'Choose classes below'),
    ...(lesson.day ? [line('day', `${day} minutes that day`)] : []),
    line('size'),
  ];
  if (!lesson.pages.length) {
    for (const c of checks) if (c.key === 'text' || c.key === 'voice') c.ok = false;
  }
  return checks;
}

/** The keys of the checks the lesson fails (what "Publish anyway" skips). */
export function failingChecks(lesson: Lesson, bytes: number, day = 0): CheckKey[] {
  return packChecks(lesson, bytes, day)
    .filter((c) => !c.ok)
    .map((c) => c.key);
}

/** What is needed before publishing, in a few words: "a story source", "a class", "work on 2 activities". */
export function stillNeeded(issues: Issue[]): string[] {
  const n = (k: CheckKey) => issues.filter((i) => i.required && i.check === k).length;
  return [
    n('pages') ? 'a page' : '',
    n('subject') ? 'a subject' : '',
    n('source') ? 'a story source' : '',
    n('activities') ? `work on ${plural(n('activities'), 'activity')}` : '',
    n('class') ? 'a class' : '',
    n('size') ? 'a lighter pack (under 2 MB)' : '',
  ].filter(Boolean);
}

/** What was left for later, in a few words: "no title", "2 parts without sound". */
export function leftForLater(issues: Issue[]): string[] {
  const n = (k: CheckKey) => issues.filter((i) => !i.required && i.check === k).length;
  return [
    n('title') ? 'no title' : '',
    n('text') ? `${plural(n('text'), 'page')} without text` : '',
    n('voice') ? withoutSound(n('voice')) : '',
    n('timer') ? `${plural(n('timer'), 'part timer')} too short` : '',
    n('checkpoint') ? 'no checkpoint questions' : '',
    n('review') ? `${plural(n('review'), 'suggested question')} to check` : '',
    n('day') ? `a day over ${DAY_MAX_MINUTES} minutes` : '',
  ].filter(Boolean);
}

// ------------------------------------------------------------------ fixes

/** A title for a lesson with none: its unit and part, or the first words of page 1. */
export function suggestTitle(lesson: Lesson, unitTitle?: string): string {
  if (unitTitle) return lesson.kind === 'checkpoint' ? `${unitTitle} · Checkpoint` : `${unitTitle} · Part ${(lesson.unitIndex ?? 0) + 1}`;
  const first = lesson.pages.find((p) => p.text.trim())?.text.trim().split(/[.!?\n]/)[0] ?? '';
  return first.length > 40 ? first.slice(0, 40).trimEnd() + '…' : first || 'My lesson';
}

const SUBJECT_WORDS: [SubjectKey, RegExp][] = [
  ['math', /\b(numero|bilang|isa|dalawa|tatlo|apat|lima|anim|pito|walo|siyam|sampu|dagdag|bawas|plus|minus|number|numbers|count|add|subtract|math|matematika|shapes?|hugis)\b/gi],
  ['alpabasa', /\b(titik|letra|letter|letters|alpabeto|abakada|tunog|sound)\b/gi],
  ['science', /\b(halaman|hayop|tubig|ulan|katawan|kalusugan|plant|plants|animal|animals|water|weather|body|health|science|agham)\b/gi],
  ['gmrc', /\b(tapat|paggalang|galang|respeto|kabutihan|tulong|honest|respect|kind|kindness|values|gmrc)\b/gi],
  ['makabansa', /\b(bansa|komunidad|bayan|pilipinas|barangay|community|country|watawat|flag)\b/gi],
  ['arts', /\b(kulay|guhit|sining|awit|kanta|sayaw|color|colour|draw|drawing|art|music|song|dance)\b/gi],
  ['digital', /\b(computer|kompyuter|internet|cellphone|phone|digital|online)\b/gi],
];

/** The subject that best fits the lesson's words (and the unit title), or a reading world by language. */
export function suggestSubject(lesson: Lesson, unitTitle = ''): SubjectKey {
  const text = [unitTitle, lesson.title, lesson.objective, ...lesson.pages.map((p) => p.text)].join(' ');
  let best: SubjectKey | null = null;
  let bestScore = 0;
  for (const [key, re] of SUBJECT_WORDS) {
    const score = (text.match(re) ?? []).length + (key === 'math' ? (text.match(/\d+/g) ?? []).length * 0.5 : 0);
    if (score > bestScore) {
      best = key;
      bestScore = score;
    }
  }
  if (best && bestScore >= 2) return best;
  return lesson.language === 'English' ? 'english' : 'pagbasa';
}

/**
 * Draft checkpoint questions made from the unit's own text, with no outside service.
 * "Fill in the missing word" from story sentences; for numbers, "Which is bigger?" and "What comes next?".
 * Every question is marked as suggested (auto): the teacher checks it before it counts.
 */
export function suggestQuestions(texts: string[], max = 5): Activity[] {
  const all = texts.join(' ').replace(/\s+/g, ' ').trim();
  const words = [...new Set((all.match(/[A-Za-zÀ-ÿñÑ'-]{3,}/g) ?? []).map((w) => w.toLowerCase()))];
  const sentences = all
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(' ').length >= 4 && s.length <= 140);
  const out: Activity[] = [];
  const rotate = <T,>(list: T[], by: number) => list.map((_, i) => list[(i + by) % list.length]);

  // Numbers in the story: two number questions.
  const numbers = [...new Set((all.match(/\b\d{1,3}\b/g) ?? []).map(Number))];
  if (numbers.length >= 2) {
    const [a, b] = numbers;
    out.push({ id: uid('act'), prompt: 'Alin ang mas malaki?', choices: [String(a), String(b)], answer: a > b ? 0 : 1, auto: true });
  }
  if (numbers.length >= 1) {
    const n = numbers[numbers.length - 1];
    const choices = rotate([String(n + 1), String(n + 2), String(Math.max(0, n - 1))], out.length);
    out.push({ id: uid('act'), prompt: `Anong numero ang kasunod ng ${n}?`, choices, answer: choices.indexOf(String(n + 1)), auto: true });
  }

  // Fill in the missing word, from different sentences.
  for (const s of sentences) {
    if (out.length >= max) break;
    const inSentence = (s.match(/[A-Za-zÀ-ÿñÑ'-]{3,}/g) ?? []).map((w) => w.toLowerCase());
    const target = [...inSentence].sort((x, y) => y.length - x.length)[0];
    if (!target || target.length < 4) continue;
    const others = words.filter((w) => w !== target && !inSentence.includes(w) && Math.abs(w.length - target.length) <= 3).slice(0, 2);
    if (others.length < 2) continue;
    const blanked = s.replace(new RegExp(`\\b${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'), '____');
    const choices = rotate([target, ...others], out.length);
    out.push({ id: uid('act'), prompt: `Punan ang patlang: “${blanked}”`, choices, answer: choices.indexOf(target), auto: true });
  }
  return out.slice(0, max);
}

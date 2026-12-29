import { choiceMediaOf } from './choices';
import { needsVoice } from './lesson-parts';
import { Activity, Lesson, LessonPage, plural } from './models';

/**
 * Where a child should hear the teacher, what has no recording yet, and what the teacher publishes without sound on
 * purpose (29 Dec 2026). A missing recording never stops a lesson: the phone shows a note there, and the child reads the
 * words. Keep in step with the server (src/teaching/pack-checks.ts) and the phone (lib/data/lesson_sound.dart).
 */

/** Activities the child listens to: the number to find, the words to say, the lines of a conversation. */
export const HEARD_KINDS: readonly string[] = ['hear', 'speak', 'role'];

/** The choices of a question that are only a sound, by their places: without the recording there is nothing on them. */
export function soundChoices(q: Pick<Activity, 'choices' | 'choiceMedia'>): number[] {
  return q.choices.flatMap((c, i) => {
    const m = choiceMediaOf(q, i);
    return !c.trim() && !m.pictureId && (m.audioId || m.sound) ? [i] : [];
  });
}

/** Those of them with no recording yet. A question that has one cannot be answered fairly, so it is not marked. */
export function silentChoices(q: Pick<Activity, 'choices' | 'choiceMedia'>): number[] {
  return soundChoices(q).filter((i) => !choiceMediaOf(q, i).audioId);
}

/** The places on a page where the child should hear the teacher, and those with no recording yet. */
export function soundsOn(p: LessonPage): { total: number; silent: number } {
  if (needsVoice(p)) return { total: 1, silent: p.audioId ? 0 : 1 };
  const n = { total: 0, silent: 0 };
  for (const b of p.blocks ?? []) {
    if (b.type !== 'set') continue;
    if (HEARD_KINDS.includes(b.kind ?? '')) {
      n.total += b.items.length;
      n.silent += b.items.filter((it) => !it.audioId).length;
    } else if (b.kind === 'quiz') {
      for (const it of b.items) {
        if (!it.q) continue;
        n.total += soundChoices(it.q).length;
        n.silent += silentChoices(it.q).length;
      }
    }
  }
  return n;
}

/** The first words of a page or a question, in quotes: “Si Ana ay may maliit na tindahan…” */
export function snippet(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ');
  return t ? `“${t.length > 28 ? t.slice(0, 28).trimEnd() + '…' : t}”` : '';
}

/** A page, or a question at the end of the lesson, with a recording still to make. */
export interface SilentPart {
  id: string;
  of: 'page' | 'question';
  /** Its place in the lesson (0-based). */
  index: number;
  /** "Page 3 · “Isulat ang numero…”" */
  where: string;
  /** "Needs your voice", "2 of 5 not recorded yet" */
  what: string;
  /** The teacher publishes it without sound on purpose: nothing is missing. */
  marked: boolean;
  /** A reading page or a song (the ones "Record all" goes through). */
  reading: boolean;
}

const choicesLeft = (at: number[]) => (at.length === 1 ? `Choice ${'ABCDEF'[at[0]] ?? at[0] + 1} is not recorded yet` : `${at.length} choices are not recorded yet`);

/** What is not recorded yet on a page, in the teacher's words; '' when nothing is. */
function silence(p: LessonPage): string {
  const { total, silent } = soundsOn(p);
  if (!silent) return '';
  if (needsVoice(p)) return 'Needs your voice';
  const quiz = (p.blocks ?? []).flatMap((b) => (b.type === 'set' && b.kind === 'quiz' ? b.items.flatMap((it) => (it.q ? silentChoices(it.q) : [])) : []));
  if (quiz.length === silent) return choicesLeft(quiz);
  return silent === total ? 'Not recorded yet' : `${silent} of ${total} not recorded yet`;
}

/** Every part of the lesson with a recording still to make, in lesson order: the marked ones too. */
export function silentParts(l: Pick<Lesson, 'pages' | 'activities' | 'kind'>): SilentPart[] {
  const pages = l.pages.flatMap((p, index): SilentPart[] => {
    const what = silence(p);
    if (!what) return [];
    const reading = needsVoice(p);
    const name = reading ? snippet(p.text) : (p.blocks ?? []).flatMap((b) => (b.type === 'set' ? [b.title.trim()] : []))[0];
    return [{ id: p.id, of: 'page', index, where: `Page ${index + 1}${name ? ' · ' + name : ''}`, what, marked: p.voice === 'none', reading }];
  });
  const questions = l.activities.flatMap((a, index): SilentPart[] => {
    const at = silentChoices(a);
    if (!at.length) return [];
    const name = snippet(a.prompt);
    return [{ id: a.id, of: 'question', index, where: `${l.kind === 'checkpoint' ? 'Question' : 'Activity'} ${index + 1}${name ? ' · ' + name : ''}`, what: choicesLeft(at), marked: a.voice === 'none', reading: false }];
  });
  return [...pages, ...questions];
}

/** The pages and questions of a lesson with these ones published without sound, or waiting for a recording again. */
export function withNoSound(l: Pick<Lesson, 'pages' | 'activities'>, ids: readonly string[], on: boolean): Pick<Lesson, 'pages' | 'activities'> {
  const mark = <T extends { id: string; voice?: string }>(x: T): T => {
    if (!ids.includes(x.id) || (x.voice === 'none') === on) return x;
    const { voice, ...rest } = x;
    void voice;
    return (on ? { ...rest, voice: 'none' } : rest) as T;
  };
  return { pages: l.pages.map(mark), activities: l.activities.map(mark) };
}

/**
 * A page that got a recording is no longer "without sound": what is still silent on it is on the What's missing list
 * again. [before] is the page as it was.
 */
export function heardAgain(before: LessonPage, after: LessonPage): LessonPage {
  if (after.voice !== 'none') return after;
  const was = soundsOn(before), now = soundsOn(after);
  if (now.total - now.silent <= was.total - was.silent) return after;
  const { voice, ...rest } = after;
  void voice;
  return rest;
}

/** "2 parts without sound" */
export const withoutSound = (n: number) => `${plural(n, 'part')} without sound`;

/**
 * What the child reads where there is no recording, in the words of the phone (lib/data/lesson_sound.dart): English, Filipino.
 * `later`: the recording is still to come. `never`: the teacher publishes the part without sound. `choices`: the answers
 * themselves are sounds, so the question is not counted.
 */
export const NO_VOICE = {
  later: ['The app has no voice recording for this yet. Please read the text on the screen for now.', 'Wala pang naka-record na boses ang app para dito. Pakibasa muna ang nakasulat sa screen.'],
  never: ['This part has no voice recording. Please read the text on the screen.', 'Walang naka-record na boses ang bahaging ito. Pakibasa ang nakasulat sa screen.'],
  choices: ['These answers have no voice recording, so this question is not counted.', 'Walang naka-record na boses ang mga sagot, kaya hindi bibilangin ang tanong na ito.'],
} as const;

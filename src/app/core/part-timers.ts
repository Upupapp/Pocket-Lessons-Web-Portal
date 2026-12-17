import { teacherChecks } from './child-tasks';
import { partName, setOf } from './lesson-parts';
import { SectionName, routineSection } from './math-import';
import { AnswerType, LessonPage, PaperKind, PartTime, PartTimer, SetBlock, TimerKind } from './models';
import { kindInfo } from './number-activities';
import { writesOnPhone } from './own-words';
import { paperKind } from './paper';

/**
 * A timer on one part of a lesson (1 Dec 2026). The teacher sets it on the part: how long, and what kind.
 * - "answer" (time to answer): it counts while the child is on the part's activity pages (on all its pages when the
 *   part has no activity), so reading and the teacher's voice before them are not timed. At Time's Up the child may
 *   finish ("finish", the default) or the lesson goes on to the next part ("move-on").
 * - "break": a countdown the child waits through (a dance, a stretch) on all the part's pages; TULOY out of the part
 *   waits for it.
 * It never marks a child wrong. The phone (part_timer.dart) and the server (pack-checks.ts) follow the same rules.
 */

/** Limits of a timer, as the server checks them. */
export const TIMER_MIN = 10;
export const TIMER_MAX = 3600;
/** The quick choices in the timer pop-up, in seconds. */
export const TIMER_CHOICES = [60, 120, 180, 300, 600] as const;

/** On the clock: "2:00", "0:45", "10:00". Seconds round up, so "0:01" shows until the very end. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds - 1e-9));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** For the teacher: "2 min", "45 s", "1 min 30 s". */
export function timerLabel(seconds: number): string {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (!m) return `${r} s`;
  return r ? `${m} min ${r} s` : `${m} min`;
}

/** For the child, in Filipino: "2 minuto", "45 segundo", "1 minuto at 30 segundo". */
export function timerFil(seconds: number): string {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (!m) return `${r} segundo`;
  return r ? `${m} minuto at ${r} segundo` : `${m} minuto`;
}
/** The same in the lesson's language; English: "2 minutes", "30 seconds", "1 minute and 30 seconds" (as on the phone). */
export function timerWords(seconds: number, english: boolean): string {
  if (!english) return timerFil(seconds);
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  const n = (k: number, word: string) => `${k} ${word}${k === 1 ? '' : 's'}`;
  if (!m) return n(r, 'second');
  return r ? `${n(m, 'minute')} and ${n(r, 'second')}` : n(m, 'minute');
}

export function kindOf(t: PartTimer): TimerKind {
  return t.kind ?? 'answer';
}

/**
 * AHA's suggested time for a part of the AHA Lesson Routine (Plan 07, step 3; AHA's answer to Q34), kept by the
 * administrator on the server. A part is kept by its Filipino name; AHA's English name is the same part (Q31).
 */
export interface RoutineTime {
  part: SectionName;
  en: string;
  seconds: number;
  kind: TimerKind;
  timeUp: 'finish' | 'move-on';
}

/** Before the server answers, and in the browser-only preview: the one time AHA saw in Q34 and said yes to. */
export const DEMO_ROUTINE_TIMES: RoutineTime[] = [{ part: '#OOTD', en: 'Challenge', seconds: 600, kind: 'answer', timeUp: 'move-on' }];

/** AHA's suggested time for a part, by its Filipino or English name; null for a part with none. */
export function suggestedTime(times: readonly RoutineTime[], section: string | null | undefined): RoutineTime | null {
  const r = routineSection(section);
  return (r && times.find((t) => t.part === r)) || null;
}

/** The timer a suggested time sets on a part. */
export function asTimer(t: RoutineTime): PartTimer {
  return t.kind === 'break' ? { seconds: t.seconds, kind: 'break' } : { seconds: t.seconds, kind: 'answer', timeUp: t.timeUp };
}

/** The timer on a part (by its name), if it has one. */
export function partTimer(timers: Record<string, PartTimer> | undefined, section: string | null | undefined): PartTimer | null {
  const s = section?.trim();
  return s && timers?.[s] ? timers[s] : null;
}

/** A page with a numbered activity that has questions. A Check-in is not one to have time for. */
export function isActivityPage(p: LessonPage): boolean {
  const s = setOf(p);
  return !!s?.items.length && s.kind !== 'checkin';
}

/**
 * The pages a part's timer counts on, as their places in [pages]: time to answer counts on the part's activity pages
 * (all its pages when it has none); a break on all its pages.
 */
export function timedIndexes(pages: LessonPage[], section: string, kind: TimerKind | undefined): number[] {
  const mine = pages.flatMap((p, i) => ((p.section ?? '').trim() === section ? [i] : []));
  if (kind === 'break') return mine;
  const activities = mine.filter((i) => isActivityPage(pages[i]));
  return activities.length ? activities : mine;
}

/**
 * "Handa ka na ba?" (4 Dec 2026): before a part's time to answer starts, the child is told how long they have, how many
 * questions there are, how the activity about to start is answered (or that it is written on paper) and whether the
 * teacher's voice needs the sound on. The clock waits for HANDA NA! (once per part; a break never asks). The phone
 * works it out the same way (part_timer.dart readyInfo).
 */
export interface ReadyInfo {
  seconds: number;
  /** The questions on the part's timed pages. */
  questions: number;
  /** How the activity about to start is answered on the phone (null: on paper, or no activity). */
  answer: AnswerType | null;
  /** Where the part's activity on paper is written (null: none on paper). */
  paper: PaperKind | null;
  /** The activity about to start has the teacher's voice on its questions. */
  sound: boolean;
}

/** The ready card's facts for the timed part [section], with the child on page [at]. */
export function readyInfo(pages: LessonPage[], section: string, t: PartTimer, at?: number): ReadyInfo {
  const withItems = (p: LessonPage | undefined): SetBlock | null => {
    const s = p ? setOf(p) : null;
    return s && s.items.length ? s : null;
  };
  const onPaper = (s: SetBlock) => s.where === 'paper';
  const sets = timedIndexes(pages, section, kindOf(t))
    .map((i) => withItems(pages[i]))
    .filter((s): s is SetBlock => !!s);
  const first = (at !== undefined ? withItems(pages[at]) : null) ?? sets[0] ?? null;
  const paperSet = first && onPaper(first) ? first : (sets.find(onPaper) ?? null);
  return {
    seconds: t.seconds,
    // What a child rates, says or plays is not a question.
    questions: sets.reduce((n, s) => n + (teacherChecks(s.kind) ? s.items.length : 0), 0),
    answer: first && !onPaper(first) ? (first.kind && first.kind !== 'practice' ? kindInfo(first.kind).answer : first.answer) : null,
    paper: paperSet ? paperKind(paperSet) : null,
    sound: !!first && (!onPaper(first) || writesOnPhone(first)) && first.items.some((it) => !!(it.audioId ?? it.q?.audioId)),
  };
}

/** The small pictures on the ready card (shared/prep-icon.ts). */
export type ReadyIcon = 'pad' | 'tiles' | 'choices' | 'sound' | 'notebook' | 'sheet';

/** "May 2 minuto ka para sa 5 tanong." (or "May 2 minuto ka." when the part has no questions). */
export function readyTime(r: ReadyInfo, english = false): string {
  const time = timerWords(r.seconds, english);
  if (english) return r.questions ? `You have ${time} for ${r.questions} question${r.questions === 1 ? '' : 's'}.` : `You have ${time}.`;
  return r.questions ? `May ${time} ka para sa ${r.questions} tanong.` : `May ${time} ka.`;
}

/** What to get ready, each line with its picture, in the child's words (Filipino, as on the phone). */
export function readyLines(r: ReadyInfo, english = false): { icon: ReadyIcon; text: string }[] {
  const out: { icon: ReadyIcon; text: string }[] = [];
  const t = (fil: string, en: string) => (english ? en : fil);
  if (r.answer === 'number') out.push({ icon: 'pad', text: t('I-type mo ang sagot.', 'You’ll type the answer.') });
  if (r.answer === 'words') out.push({ icon: 'tiles', text: t('Bubuuin mo ang sagot gamit ang mga salita.', 'You’ll build the answer from word tiles.') });
  if (r.answer === 'choice') out.push({ icon: 'choices', text: t('Pipiliin mo ang tamang sagot.', 'You’ll pick the right answer.') });
  if (r.sound) out.push({ icon: 'sound', text: t('Lakasan ang tunog at makinig kay Teacher.', 'Turn the sound up and listen to Teacher.') });
  if (r.paper === 'sheet') out.push({ icon: 'sheet', text: t('Ihanda ang iyong papel at lapis.', 'Get your paper and pencil ready.') });
  if (r.paper === 'notebook') out.push({ icon: 'notebook', text: t('Ihanda ang iyong kuwaderno at lapis.', 'Get your notebook and pencil ready.') });
  return out;
}

/** The teacher's recorded voice on these pages, in seconds: page recordings and those of questions and word cards. */
export function voiceSeconds(pages: LessonPage[]): number {
  let total = 0;
  for (const p of pages) {
    if (p.audioId) total += p.audioSeconds ?? 0;
    for (const b of p.blocks ?? []) {
      const voices = b.type === 'terms' ? b.items : b.type === 'set' ? b.items.flatMap((it) => [it, ...(it.q ? [it.q] : [])]) : [];
      for (const v of voices) if (v.audioId) total += v.audioSeconds ?? 0;
    }
  }
  return total;
}

/** Timers shorter than the teacher's voice on their timed pages: the time could run out while the voice still plays. */
export function shortTimers(pages: LessonPage[], timers: Record<string, PartTimer> | undefined): { part: string; timer: number; voice: number; first: number }[] {
  const out: { part: string; timer: number; voice: number; first: number }[] = [];
  for (const [part, t] of Object.entries(timers ?? {})) {
    const idx = timedIndexes(pages, part, t.kind);
    if (!idx.length) continue;
    const voice = voiceSeconds(idx.map((i) => pages[i]));
    if (t.seconds < voice) out.push({ part, timer: t.seconds, voice, first: idx[0] });
  }
  return out;
}

/**
 * The timers after the parts changed: a renamed part takes its timer along (unless its new name already has one), and
 * a timer goes when no page uses its part's name any more. Undefined when none is left.
 */
export function tidyTimers(
  timers: Record<string, PartTimer> | undefined,
  pages: LessonPage[],
  rename?: { from: string | null; to: string },
): Record<string, PartTimer> | undefined {
  if (!timers) return undefined;
  const out = { ...timers };
  const from = rename?.from?.trim();
  const to = rename?.to.trim();
  if (from && to && from !== to && out[from] && !out[to]) out[to] = out[from];
  const used = new Set(pages.map((p) => p.section?.trim()).filter((s): s is string => !!s));
  for (const k of Object.keys(out)) if (!used.has(k)) delete out[k];
  return Object.keys(out).length ? out : undefined;
}

/**
 * How a timed part went, for the teacher (from the phone's result): "Bata Break: 1:38 of 2:00, in time",
 * "#OOTD: 2:35 with a 2:00 timer, finished after the time", "#OOTD: time ran out at 2:00, 3 questions left",
 * "Galaw: break of 1:00".
 */
export function partTimeLine(p: PartTime): string {
  const name = partName(p.part).title;
  if (p.kind === 'break') return `${name}: break of ${clock(p.limit)}`;
  if (p.left) return `${name}: time ran out at ${clock(p.limit)}, ${p.left} question${p.left === 1 ? '' : 's'} left`;
  if (p.inTime) return `${name}: ${clock(p.seconds)} of ${clock(p.limit)}, in time`;
  return `${name}: ${clock(p.seconds)} with a ${clock(p.limit)} timer, finished after the time`;
}

/** "2:00 · Time to answer" or "1:00 · Break" (the editor's outline and page heading). */
export function timerSummary(t: PartTimer): string {
  return `${clock(t.seconds)} · ${kindOf(t) === 'break' ? 'Break' : 'Time to answer'}`;
}

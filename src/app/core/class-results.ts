import { formalName } from './admin-models';
import { teacherChecks } from './child-tasks';
import { ClassInfo, Learner, Lesson, LessonResult, OwnEntry, SentWork, onPhones } from './models';

/**
 * Work on the phone and work on paper, side by side (Plan 11; AHA's answer to Q27: the teacher's "Checked: x of y right"
 * counts in the child's progress and the class results).
 *  - On the phone: the questions answered right on the first try.
 *  - On paper: the questions the teacher found right when she checked the notebook or sheet, or what the child wrote in
 *    their own words on the phone. An activity she has not checked yet counts nowhere, only as "to check".
 */
export interface Score {
  right: number;
  asked: number;
}

export interface WorkScore {
  /** Finished lessons. */
  lessons: number;
  phone: Score;
  paper: Score;
  /** Paper activities not checked yet. */
  toCheck: number;
}

export function workScore(results: LessonResult[]): WorkScore {
  const out: WorkScore = { lessons: results.length, phone: { right: 0, asked: 0 }, paper: { right: 0, asked: 0 }, toCheck: 0 };
  for (const r of results) {
    out.phone.right += r.correct;
    out.phone.asked += r.questions;
    for (const p of r.paper ?? []) {
      // A Check-in, a Self-Rating or a line said aloud is for the child: there is nothing to check.
      if (!teacherChecks(p.kind)) continue;
      if (p.checked === undefined) out.toCheck++;
      else {
        out.paper.right += p.checked;
        out.paper.asked += p.items;
      }
    }
  }
  return out;
}

/** "84", or null when nothing was asked. */
export function percent(s: Score): number | null {
  return s.asked ? Math.round((s.right / s.asked) * 100) : null;
}

/** "42 of 50 right", or an empty text when nothing was asked. */
export function rightLine(s: Score): string {
  return s.asked ? `${s.right} of ${s.asked} right` : '';
}

/** One child in the class results. */
export interface ClassRow {
  learner: Learner;
  score: WorkScore;
  /** When the child last finished a lesson. */
  last?: string;
  photos: number;
  readings: number;
}

/** The class's children (by name), each with what they finished and what the parent sent: one lesson's, or every lesson's. */
export function classRows(cls: ClassInfo, learners: Learner[], results: LessonResult[], sent: SentWork[], lessonId = ''): ClassRow[] {
  const inClass = new Set(cls.learnerIds ?? []);
  return learners
    .filter((l) => inClass.has(l.id))
    .sort((a, b) => formalName(a).localeCompare(formalName(b)))
    .map((learner) => {
      const mine = results.filter((r) => r.learnerId === learner.id && (!lessonId || r.lessonId === lessonId));
      const work = sent.filter((w) => w.learnerId === learner.id && (!lessonId || w.lessonId === lessonId));
      return {
        learner,
        score: workScore(mine),
        last: mine.reduce<string | undefined>((d, r) => (!d || r.completedAt > d ? r.completedAt : d), undefined),
        photos: work.filter((w) => w.kind === 'photo').length,
        readings: work.filter((w) => w.kind === 'reading').length,
      };
    });
}

/** The lessons to choose from in a class's results: the ones its children finished or that were sent to it, newest first. */
export function classLessons(cls: ClassInfo, lessons: Lesson[], results: LessonResult[], sent: SentWork[]): { id: string; title: string }[] {
  const inClass = new Set(cls.learnerIds ?? []);
  const latest = new Map<string, string>();
  const seen = (id: string, at: string) => {
    if (!latest.has(id) || at > latest.get(id)!) latest.set(id, at);
  };
  for (const r of results) if (inClass.has(r.learnerId)) seen(r.lessonId, r.completedAt);
  for (const w of sent) if (inClass.has(w.learnerId)) seen(w.lessonId, w.takenAt);
  for (const l of lessons) if (onPhones(l) && (l.classIds ?? []).includes(cls.id)) seen(l.id, l.publishedAt!);
  const title = new Map(lessons.map((l) => [l.id, l.title || 'Untitled lesson']));
  return [...latest.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([id]) => ({ id, title: title.get(id) ?? 'A lesson that was removed' }));
}

/**
 * The finished paper activity a photo belongs to: the child's latest finish of that lesson that has it, so the teacher
 * checks it beside the photo. Undefined when the lesson's result has not arrived yet.
 */
export function paperOf(w: SentWork, results: LessonResult[]): { resultId: string; title: string; items: number; checked?: number } | undefined {
  if (w.kind !== 'photo') return undefined;
  const r = results
    .filter((x) => x.learnerId === w.learnerId && x.lessonId === w.lessonId && (x.paper ?? []).some((p) => p.page === w.page))
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt))[0];
  const p = r?.paper?.find((x) => x.page === w.page);
  return r && p ? { resultId: r.id, title: p.title, items: p.items, ...(p.checked === undefined ? {} : { checked: p.checked }) } : undefined;
}

/** What a child wrote in one talking or writing activity, with the result it came in (core/own-words.ts). */
export interface OwnWork {
  resultId: string;
  page: string;
  learnerId: string;
  child: string;
  title: string;
  lesson: string;
  at: string;
  own: OwnEntry[];
  items: number;
  checked?: number;
}

/** What these children wrote, newest first. */
export function ownWork(results: LessonResult[], learners: Learner[], lessons: Lesson[]): OwnWork[] {
  const child = new Map(learners.map((l) => [l.id, formalName(l)]));
  const title = new Map(lessons.map((l) => [l.id, l.title || 'Untitled lesson']));
  return results
    .filter((r) => child.has(r.learnerId))
    .flatMap((r) =>
      (r.paper ?? []).flatMap((p) =>
        p.own?.length && teacherChecks(p.kind)
          ? [{ resultId: r.id, page: p.page, learnerId: r.learnerId, child: child.get(r.learnerId)!, title: p.title || 'Activity', lesson: title.get(r.lessonId) ?? 'A lesson that was removed', at: r.completedAt, own: p.own, items: p.items, checked: p.checked }]
          : [],
      ),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** "2 photos · 1 recording", or an empty text. */
export function sentLine(photos: number, readings: number): string {
  const part = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : '');
  return [part(photos, 'photo'), part(readings, 'recording')].filter(Boolean).join(' · ');
}

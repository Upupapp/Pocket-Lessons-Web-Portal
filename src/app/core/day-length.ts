import { Lesson, onPhones } from './models';
import { todayPh } from './time';

/**
 * How long a child's day on the phone is (Plan 12; AHA's answer to Q48: a child can usually use the family phone for 20
 * to 45 minutes a day). Each lesson has the day it is for; the minutes of a class's lessons for the same day are added
 * up when the teacher publishes, and more than 45 is a warning the teacher can pass. The server counts the same way
 * (src/teaching/lessons.ts dayMinutes, pack-checks.ts lessonMinutes): keep the two in step.
 */
export const DAY_MIN_MINUTES = 20;
export const DAY_MAX_MINUTES = 45;

/** How long a lesson takes, in minutes: what the teacher wrote, or its part timers when they add up to more. */
export function lessonMinutes(l: Pick<Lesson, 'minutes' | 'pages' | 'partTimers'>): number {
  const parts = new Set(l.pages.map((p) => (p.section ?? '').trim()).filter(Boolean));
  const timed = Object.entries(l.partTimers ?? {}).reduce((sum, [part, t]) => sum + (parts.has(part) ? t.seconds : 0), 0);
  return Math.max(l.minutes, Math.ceil(timed / 60));
}

/** One class on the day the lesson is for: the lesson, the others of that day, and their minutes together. */
export interface ClassDay {
  classId: string;
  minutes: number;
  others: { id: string; title: string; minutes: number }[];
}

/**
 * The day, class by class: this lesson and every other published lesson for the same day that goes to the class. A
 * lesson without a day (one published before lessons had a day) counts on no day.
 */
export function classDays(lesson: Lesson, all: readonly Lesson[], day: string | undefined = lesson.day): ClassDay[] {
  const mine = lessonMinutes(lesson);
  const same = day ? all.filter((l) => l.id !== lesson.id && l.day === day && onPhones(l)) : [];
  return (lesson.classIds ?? []).map((classId) => {
    const others = same.filter((l) => (l.classIds ?? []).includes(classId)).map((l) => ({ id: l.id, title: l.title || 'Untitled lesson', minutes: lessonMinutes(l) }));
    return { classId, minutes: mine + others.reduce((sum, o) => sum + o.minutes, 0), others };
  });
}

/** The minutes of the busiest class that day (0: the lesson has no day, or goes to no class). */
export function dayMinutes(lesson: Lesson, all: readonly Lesson[], day: string | undefined = lesson.day): number {
  return day ? Math.max(0, ...classDays(lesson, all, day).map((c) => c.minutes)) : 0;
}

/**
 * The day offered when the teacher publishes: the lesson's own, else today. A draft kept for an earlier day moves to
 * today; a lesson the children already have keeps its day.
 */
export function dayToOffer(lesson: Pick<Lesson, 'day' | 'publishedAt' | 'unpublishedAt' | 'archivedAt' | 'trashedAt'>, today = todayPh()): string {
  return lesson.day && (onPhones(lesson) || lesson.day >= today) ? lesson.day : today;
}

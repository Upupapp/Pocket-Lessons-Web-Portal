/**
 * What the people pages share (30 Dec 2026): Teachers and staff, Students, Parents and families, Classes. People and
 * classes are made inactive with a reason and a day, never deleted, and active again at the old center or a new one; a
 * center's list marks who is new there or moved there, with the day. The rules are the server's (its admin/status.ts).
 */
import { plural } from './models';
import { todayPh } from './time';

/** The last time it came back ("active") or came from another center ("moved"). */
export interface Change {
  kind: 'active' | 'moved';
  day: string;
  from: string | null;
}
/** Why and since when it is inactive. */
export interface Off {
  reason: string;
  /** YYYY-MM-DD; null: before Pocket Lessons kept the day. */
  since: string | null;
  note: string;
}
/** A class someone was in when they were made inactive. */
export interface OldClass {
  id: string;
  name: string;
  program: string;
}

// ------------------------------------------------------------------ days
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** The day in the Philippines of a moment: "2026-12-30". */
export const phDay = (iso: string): string => new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 10);
/** "30 Dec 2026" */
export function fmtDay(day: string | null | undefined): string {
  if (!day) return '';
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
/** "December", for the monthly report. */
export const monthOf = (day: string): string => new Date(`${day}T00:00:00Z`).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

// ------------------------------------------------------------------ new and moved
/** How long someone new or moved stays marked. */
export const MARK_DAYS = 14;
/** "before": moved here longer ago; no mark, but the day and the old center still show. */
export type MarkKind = 'new' | 'moved' | 'back' | 'teacher' | 'before';
export interface Mark {
  kind: MarkKind;
  day: string;
  from?: string | null;
}

/** What the "New or moved" column says: the last thing that happened at this center, for 14 days. */
export function markOf(x: { createdAt?: string; change?: Change | null; teachersSince?: string[] }, today = todayPh()): Mark | null {
  const c = x.change;
  const since: Mark | null = c ? { kind: c.kind === 'moved' ? 'moved' : 'back', day: c.day, from: c.from } : x.createdAt ? { kind: 'new', day: phDay(x.createdAt) } : null;
  // A class's new teacher: one who joined on a later day than the class itself was made.
  const joined = (x.teachersSince ?? []).map(phDay).sort().at(-1);
  const last: Mark | null = joined && joined > (since?.day ?? '') ? { kind: 'teacher', day: joined } : since;
  if (last && daysBetween(last.day, today) <= MARK_DAYS) return last;
  return c?.kind === 'moved' ? { kind: 'before', day: c.day, from: c.from } : null;
}

// ------------------------------------------------------------------ reasons
export const STAFF_OFF: Record<string, string> = { moving: 'Moving to another center', leave: 'On leave', left: 'Left AHA', mistake: 'Added by mistake', '': 'Turned off' };
/** Dropped, Withdrawn and Inactive are AHA's own words: its monthly report counts them. */
export const STUDENT_OFF: Record<string, string> = {
  dropped: 'Dropped',
  withdrawn: 'Withdrawn',
  inactive: 'Inactive',
  moving: 'Moving to another center',
  mistake: 'Added by mistake',
  graduated: "Graduated (AHA's list)",
  '': 'Left',
};
export const FAMILY_OFF: Record<string, string> = { left: 'Left the program', moving: 'Moving to another center', mistake: 'Added by mistake', '': 'Left the program' };
export const CLASS_OFF: Record<string, string> = { ended: 'Program ended', noteacher: 'No teacher', joined: 'Joined another class', mistake: 'Added by mistake', '': 'Inactive' };
export const offLabel = (labels: Record<string, string>, reason: string): string => labels[reason] ?? labels[''];

// ------------------------------------------------------------------ words
/** "Ella", "Ella and Marco", "Ella, Marco and Nina" */
export function joinNames(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');
}
/** "Nico Alejo": a child's name as it is said; the lists have "Alejo, Nico G." */
export const fullName = (c: { name: string; surname?: string | null }): string => [c.name, c.surname].filter(Boolean).join(' ');
/** What someone is called in a sentence: "Faith", "Ma. Teresa"; a name written "Lim, Nora" stays whole. */
export function firstName(name: string): string {
  const [a, b = ''] = name.trim().split(/\s+/);
  return name.includes(',') ? name : a.endsWith('.') ? `${a} ${b}`.trim() : a;
}
/** "Mercy Santos’s", "Carmi Villas’" */
export const own = (name: string): string => `${name}’${/s$/i.test(name) ? '' : 's'}`;
/** "46 hours", "1.5 hours", "40 minutes" */
export function hoursText(minutes: number): string {
  if (minutes < 60) return plural(minutes, 'minute');
  const h = Math.round(minutes / 6) / 10;
  return `${h.toLocaleString('en-US')} ${h === 1 ? 'hour' : 'hours'}`;
}
/** "3 trackers · 46 hours · 8 lessons"; empty when there is nothing. */
export function recordsText(r: { trackers: number; minutes: number; lessons: number }): string {
  return [r.trackers && plural(r.trackers, 'tracker'), r.minutes && hoursText(r.minutes), r.lessons && plural(r.lessons, 'lesson')].filter(Boolean).join(' · ');
}

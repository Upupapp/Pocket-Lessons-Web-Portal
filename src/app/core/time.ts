/**
 * Teacher and Volunteer Time (AHA's answers to Q9–11): the sessions each teacher held and their hours (no clock-in),
 * each teacher's month approved by the Center Lead or the administrator, and Super Parents' check-ins and check-outs.
 */
import { api, ApiFile } from './api';

export interface SessionChange {
  at: string;
  by: string;
  what: string;
  reason?: string;
}

export interface TimeSession {
  id: string;
  classId: string;
  classLabel: string;
  program: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM (24-hour) */
  start: string;
  end: string;
  minutes: number;
  present: number;
  note: string;
  recordedOn: 'phone' | 'computer';
  addedLater: boolean;
  removed: boolean;
  changes: SessionChange[];
  teacherId?: string;
  teacherName?: string;
}

export interface TimeTotals {
  sessions: number;
  minutes: number;
  avgPresent: number;
  changedOrAdded: number;
}

export type MonthStatus = 'open' | 'submitted' | 'approved';

export interface MyClass {
  id: string;
  label: string;
  schedule: string;
  start?: string;
  end?: string;
}

export interface MyMonth {
  month: string;
  monthName: string;
  status: MonthStatus;
  submittedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  classes: MyClass[];
  sessions: TimeSession[];
  totals: TimeTotals;
  months: { month: string; sessions: number; minutes: number; status: MonthStatus }[];
}

export interface ReviewTeacher extends TimeTotals {
  id: string;
  name: string;
  classes: string[];
  toCheck: number;
  status: MonthStatus;
  submittedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
}

export interface CheckItem {
  sessionId: string;
  teacherId: string;
  teacherName: string;
  classLabel: string;
  date: string;
  kind: 'added' | 'changed' | 'removed' | 'twice';
  text: string;
  reason: string;
}

export interface Review {
  center: { id: string; name: string };
  month: string;
  monthName: string;
  teachers: ReviewTeacher[];
  toCheck: CheckItem[];
  sessions: TimeSession[];
  programs: { program: string; sessions: number; minutes: number }[];
  totals: TimeTotals;
}

export interface Visit {
  id: string;
  centerId: string;
  familyId: string;
  name: string;
  date: string;
  inAt: string;
  outAt: string | null;
  minutes: number;
  changes: SessionChange[];
}

export interface VolunteerParent {
  familyId: string;
  name: string;
  /** AHA's columns (Plan 13): the parent's Kababaihan Group, and their anecdote for this July-to-June year. */
  group: string;
  anecdote: string;
  /** Minutes in each month, July first. */
  minutes: number[];
  visits: number;
  total: number;
  rank: number;
}

export interface VolunteerCenter {
  id: string;
  name: string;
  parents: VolunteerParent[];
  monthTotals: number[];
  total: number;
}

export interface Volunteers {
  year: number;
  label: string;
  /** YYYY-MM, July to June. */
  months: string[];
  centers: VolunteerCenter[];
  open: Visit[];
  visits: Visit[];
}

export interface SessionInput {
  classId: string;
  date: string;
  start: string;
  end: string;
  present: number;
  note: string;
  reason: string;
}

const q = (params: Record<string, string | undefined>) => {
  const s = Object.entries(params)
    .filter(([, v]) => !!v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
    .join('&');
  return s ? `?${s}` : '';
};

export const timeApi = {
  mine: (month?: string) => api.get<MyMonth>(`/time/mine${q({ month })}`),
  save: (id: string, body: SessionInput) => api.put<TimeSession>(`/time/sessions/${id}`, body),
  remove: (id: string, reason: string) => api.post<TimeSession>(`/time/sessions/${id}/remove`, { reason }),
  submit: (month: string) => api.post<{ status: MonthStatus }>(`/time/months/${month}/submit`, {}),
  review: (centerId: string | undefined, month: string) => api.get<Review>(`/time/review${q({ centerId, month })}`),
  approve: (month: string, teacherId: string) => api.post<{ status: MonthStatus }>(`/time/months/${month}/teachers/${teacherId}/approve`, {}),
  reopen: (month: string, teacherId: string) => api.post<{ status: MonthStatus }>(`/time/months/${month}/teachers/${teacherId}/reopen`, {}),
  volunteers: (p: { centerId?: string; year?: number; month?: string }) =>
    api.get<Volunteers>(`/volunteers${q({ centerId: p.centerId, year: p.year ? String(p.year) : undefined, month: p.month })}`),
  checkOut: (id: string, outAt: string, reason: string) => api.post<Visit>(`/volunteers/visits/${id}/check-out`, { outAt, reason }),
  /** A Super Parent's Kababaihan Group and their anecdote for the year. */
  saveParent: (familyId: string, body: { year: number; group: string; anecdote: string }) =>
    api.put<{ familyId: string; year: number; group: string; anecdote: string }>(`/volunteers/parents/${familyId}`, body),
  /** AHA's Volunteering Tracker file, filled in on the server. */
  exportFile: (p: { centerId?: string; year: number }) => api.file(`/volunteers/export${q({ centerId: p.centerId, year: String(p.year) })}`) as Promise<ApiFile>,
};

// ------------------------------------------------------------------ words and numbers

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Today in the Philippines, YYYY-MM-DD. */
export const todayPh = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
export const monthNow = () => todayPh().slice(0, 7);
export const addMonths = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
/** "November 2026" */
export const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
/** "November" */
export const monthOnly = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1];
/** "Sat, Nov 14" */
export function dayLabel(d: string): string {
  const dt = new Date(`${d}T00:00:00Z`);
  return `${DAYS[dt.getUTCDay()]}, ${MONTHS[dt.getUTCMonth()].slice(0, 3)} ${dt.getUTCDate()}`;
}
/** "November 14, 2026" */
export const longDay = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}, ${d.slice(0, 4)}`;
/** "3:00 PM" from "15:00" */
export function clock(hm: string): string {
  const h = Number(hm.slice(0, 2));
  return `${((h + 11) % 12) + 1}:${hm.slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`;
}
/** "3:00–4:00 PM" (or "11:00 AM–12:00 PM") */
export function span(start: string, end: string): string {
  const a = clock(start);
  const b = clock(end);
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`;
}
/** "24 h 45 min", "59 min", "0 min" */
export function hm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? (m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`) : `${m} min`;
}
/** Hours with two decimals, as AHA's sheets count them (1 h 05 min = 1.08). */
export const hours2 = (minutes: number) => Math.round((minutes / 60) * 100) / 100;
/** "3:05 PM" of an ISO time, in Philippine time. */
export function clockAt(iso: string): string {
  const p = new Date(new Date(iso).getTime() + 8 * 3_600_000);
  return clock(`${String(p.getUTCHours()).padStart(2, '0')}:${String(p.getUTCMinutes()).padStart(2, '0')}`);
}
/** "Nov 25, 6:10 PM" of an ISO time, in Philippine time. */
export function whenAt(iso: string): string {
  const p = new Date(new Date(iso).getTime() + 8 * 3_600_000);
  return `${MONTHS[p.getUTCMonth()].slice(0, 3)} ${p.getUTCDate()}, ${clockAt(iso)}`;
}
export const minutesBetween = (start: string, end: string) =>
  Number(end.slice(0, 2)) * 60 + Number(end.slice(3, 5)) - (Number(start.slice(0, 2)) * 60 + Number(start.slice(3, 5)));

/** The month's status in words, for the teacher and for the Center Lead. */
export function statusText(s: MonthStatus, who: 'me' | 'lead', approvedAt?: string, approvedBy?: string): string {
  if (s === 'approved') return `Approved${approvedAt ? ` ${whenAt(approvedAt).split(',')[0]}` : ''}${approvedBy ? ` by ${approvedBy}` : ''} · locked`;
  if (s === 'submitted') return who === 'me' ? 'Waiting for the Center Lead’s approval' : 'Ready to approve';
  return who === 'me' ? 'Not submitted yet' : 'Not submitted yet';
}

/** Splits "Ramirez, Lorna B." into AHA's Surname, First Name and M.I. A name written another way stays whole. */
export function nameParts(name: string): { sur: string; first: string; mi: string; full: string } {
  const full = name.trim();
  const comma = full.indexOf(',');
  if (comma < 0) return { sur: '', first: '', mi: '', full };
  const sur = full.slice(0, comma).trim();
  const rest = full.slice(comma + 1).trim().split(/\s+/);
  const last = rest[rest.length - 1] ?? '';
  const mi = rest.length > 1 && /^[A-Za-zÑñ]\.?$/.test(last) ? last : '';
  const first = (mi ? rest.slice(0, -1) : rest).join(' ');
  return { sur, first, mi, full };
}

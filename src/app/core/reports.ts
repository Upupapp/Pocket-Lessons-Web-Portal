/**
 * Reports (Plan 06; AHA's answers to Q23 and Q24): a center's monthly report, and the quarterly, six-month and yearly
 * ones for the funders. The server counts every figure (reports/figures.ts there); the portal shows them and downloads
 * the Excel file.
 */
import { api } from './api';
import { addMonths, monthLabel } from './time';

export type Out = 'dropped' | 'withdrawn' | 'inactive';
export interface ReportProgram {
  program: string;
  parents: boolean;
  enrolled: number;
  active: number;
  target: number | null;
  activeOfTarget: number;
  finished: number;
  moved: number;
  dropped: number;
  withdrawn: number;
  inactive: number;
  retention: number | null;
  completion: number | null;
  classDays: number;
  present: number;
  counted: number;
  attendance: number | null;
}
interface Share {
  learners: number;
  of: number;
  rate: number | null;
}
export interface ReportFigures {
  tiers: { tier: string; enrolled: number; active: number; left: number }[];
  enrolled: number;
  active: number;
  programs: ReportProgram[];
  target: number | null;
  activeOfTarget: number;
  out: Record<Out, number> & { total: number };
  reasons: ({ reason: string; total: number } & Record<Out, number>)[];
  teachers: { id: string; name: string; sessions: number; hours: number; approved: boolean }[];
  taught: { sessions: number; hours: number };
  reach: { program: string; sessions: number; hours: number; target: number | null; reach: number | null }[];
  targetHours: number | null;
  hoursOfTarget: number;
  learners: { name: string; grade: string; classes: string; present: number; hours: number }[];
  exposure: { learners: number; hours: number; average: number | null };
  grades: { grade: string; learners: number; hours: number; average: number | null }[];
  retention: number | null;
  completion: number | null;
  finished: number;
  present: number;
  counted: number;
  attendance: number | null;
  sessions: { date: string; program: string; cls: string; enrolled: number; p: number; e: number; a: number; rate: number | null; hours: number | null }[];
  stakeholders: { volunteers: number; volunteerHours: number; parents: number; partners: string[]; total: number };
  movedUp: Share;
  improved: Share;
  improvedByGrade: ({ grade: string } & Share)[];
  improvedByProgram: ({ program: string } & Share)[];
  milestones: { program: string; name: string; learners: number }[];
  check: string[];
}
export interface ReportLine {
  section: string;
  name: string;
  unit: 'count' | 'hours' | 'pct';
  months: (number | null)[];
  centers: (number | null)[];
  total: number | null;
}
export interface Report {
  centers: { id: string; name: string }[];
  centerName: string;
  period: string;
  months: { month: string; name: string }[];
  /** The period is not over yet: counted up to today. */
  running: boolean;
  lines: ReportLine[];
  byCenter: { id: string; name: string }[];
  figures: ReportFigures;
  partners: Record<string, string[]>;
  how: string[];
}
export interface ReportOptions {
  centers: { id: string; name: string }[];
  now: string;
  months: { month: string; name: string }[];
}
export interface ProgramTarget {
  program: string;
  enrolled: number | null;
  hoursMonth: number | null;
}
export interface TargetYear {
  schoolYear: string;
  years: { id: string; label: string }[];
  programs: string[];
  centers: { id: string; name: string; targets: ProgramTarget[] }[];
}
export interface ReportQuery {
  centerId: string;
  from: string;
  months: number;
}

const query = (q: ReportQuery) => `?from=${q.from}&months=${q.months}${q.centerId ? `&centerId=${encodeURIComponent(q.centerId)}` : ''}`;
export const reportsApi = {
  options: () => api.get<ReportOptions>('/reports/options'),
  report: (q: ReportQuery) => api.get<Report>(`/reports${query(q)}`),
  exportFile: (q: ReportQuery) => api.file(`/reports/export${query(q)}`),
  savePartners: (centerId: string, month: string, names: string[]) => api.put<{ names: string[] }>('/reports/partners', { centerId, month, names }),
  targets: (schoolYear?: string) => api.get<TargetYear>(`/admin/report-targets${schoolYear ? `?schoolYear=${encodeURIComponent(schoolYear)}` : ''}`),
  saveTargets: (body: { centerId: string; schoolYear: string; targets: ProgramTarget[] }) => api.put<{ saved: number }>('/admin/report-targets', body),
};

/** The kinds of report AHA sends: each month to the program team, the longer ones to the funders. */
export const REPORT_LENGTHS = [
  { months: 1, label: 'Monthly', one: 'month' },
  { months: 3, label: 'Quarterly', one: 'three months' },
  { months: 6, label: 'Every six months', one: 'six months' },
  { months: 12, label: 'Yearly', one: 'year' },
];

/** "October to December 2026", "July 2026 to June 2027": what a period that starts in this month is called. */
export function periodLabel(from: string, months: number): string {
  if (months === 1) return monthLabel(from);
  const to = addMonths(from, months - 1);
  return from.slice(0, 4) === to.slice(0, 4) ? `${monthLabel(from).split(' ')[0]} to ${monthLabel(to)}` : `${monthLabel(from)} to ${monthLabel(to)}`;
}

/**
 * The periods to choose from, newest first. Quarters and half-years follow the calendar (January, April …); a year
 * can be AHA's July to June, its school year from June, or the calendar year, so every month starts one.
 */
export function periodStarts(months: string[], length: number): string[] {
  const every = length === 12 ? 1 : length;
  return months.filter((m) => (Number(m.slice(5, 7)) - 1) % every === 0);
}

const whole = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 0 });
const dec = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 });
/** A figure as the report writes it; an em dash when there is nothing to count. */
export function figure(v: number | null | undefined, unit: 'count' | 'hours' | 'pct' = 'count'): string {
  if (v === null || v === undefined) return '—';
  return unit === 'pct' ? `${dec.format(v)}%` : unit === 'hours' ? dec.format(v) : whole.format(v);
}
/** A share as AHA's report says it: "3 of 12". */
export const outOf = (s: { learners: number; of: number }) => `${whole.format(s.learners)} of ${whole.format(s.of)}`;

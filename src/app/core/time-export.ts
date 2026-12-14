/**
 * Implementing Hours in AHA's own layout (Plan 13, step 14): only AHA's Implementing Hours tab, as its ABKS and Suporta
 * Eskwela Club files keep it (#, AHA Teacher, No. of Participants, Implementing Date, Schedule), with its colours.
 * Nothing Pocket Lessons adds: no extra columns or sheets. The ABKS and Suporta Eskwela Club trackers' own exports fill
 * the same tab inside AHA's file. Super Parents' volunteering exports as AHA's own Volunteering Tracker file.
 */
import { TimeSession, longDay, monthLabel } from './time';
import { XCell, XSheet, XStyle, buildXlsx, downloadBlob } from './xlsx';

const BLACK = '000000';
const WHITE = 'FFFFFF';
const GREY = 'D9D9D9';
const INK = '434343';

const c = (v: XCell['v'], s?: XStyle): XCell => ({ v, s });

/** "08:00 am - 09:00 am", as AHA writes the schedule. */
function ahaSchedule(start: string, end: string): string {
  const one = (hm: string) => {
    const h = Number(hm.slice(0, 2));
    return `${String(((h + 11) % 12) + 1).padStart(2, '0')}:${hm.slice(3, 5)} ${h < 12 ? 'am' : 'pm'}`;
  };
  return `${one(start)} - ${one(end)}`;
}

export interface HoursExport {
  center: string;
  month: string;
  sessions: TimeSession[];
  /** "the whole center", or the teacher's own name. */
  scope: string;
}

export function exportImplementingHours(x: HoursExport): void {
  const rows = x.sessions.filter((s) => !s.removed).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const head: XStyle = { bold: true, color: WHITE, fill: BLACK, align: 'center', border: 'dotted' };
  const cell: XStyle = { color: INK, border: 'dotted' };
  const hours: XSheet = {
    name: 'Implementing Hours',
    cols: [5, 25, 14.25, 21.25, 22],
    merges: ['A1:E1'],
    rows: [
      [c('IMPLEMENTING HOURS', head), c('', head), c('', head), c('', head), c('', head)],
      [c('#', head), c('AHA Teacher', head), c('No. of Participants', head), c('Implementing Date', head), c('Schedule', head)],
      ...rows.map((s, i) => [
        c(i + 1, { ...cell, fill: GREY, align: 'center' }),
        c(s.teacherName ?? x.scope, cell),
        c(s.present, cell),
        c(longDay(s.date), cell),
        c(ahaSchedule(s.start, s.end), cell),
      ]),
    ],
  };
  const who = x.scope === 'the whole center' ? '' : ` - ${x.scope}`;
  downloadBlob(buildXlsx([hours]), `[${x.center}]${who} Implementing Hours - ${monthLabel(x.month)}.xlsx`);
}

/** The Center Lead's or the administrator's month at a center. */
export function exportReview(center: string, month: string, sessions: TimeSession[]): void {
  exportImplementingHours({ center, month, sessions, scope: 'the whole center' });
}

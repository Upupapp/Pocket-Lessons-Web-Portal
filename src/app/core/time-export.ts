/**
 * Exports in AHA's own layouts:
 *  - Implementing Hours: the sheet AHA keeps in its trackers (#, AHA Teacher, No. of Participants, Implementing Date,
 *    Schedule), with three columns Pocket Lessons adds (Class, Hours, Recorded), plus Monthly Totals and Changes and Flags.
 *  - Super Parents Volunteering Tracker: AHA's "Super Parent's Volunteering Hours Tracker" (a sheet per center, July to
 *    June, Grand Total and Ranking) and its Summary sheet.
 */
import { CheckItem, ReviewTeacher, TimeSession, Volunteers, hours2, longDay, monthLabel, monthOnly, nameParts, whenAt } from './time';
import { XCell, XSheet, XStyle, buildXlsx, colName, downloadBlob } from './xlsx';

const BLACK = '000000';
const WHITE = 'FFFFFF';
const GREY = 'D9D9D9';
const LIGHT = 'F3F3F3';
const BLUE = '0185BA';
const PALE = 'CFE2F3';
const DARK = '434343';
const MID = '666666';

const c = (v: XCell['v'], s?: XStyle): XCell => ({ v, s });
const exportedOn = () => {
  const d = new Date();
  return `${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};
const fileDay = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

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
  teachers: { name: string; classes: string[]; sessions: number; minutes: number; avgPresent: number; status: string; approvedAt?: string; approvedBy?: string }[];
  checks: CheckItem[];
  /** "the whole center", or the teacher's own name. */
  scope: string;
}

export function exportImplementingHours(x: HoursExport): void {
  const rows = x.sessions.filter((s) => !s.removed).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const approved = x.teachers.filter((t) => t.status === 'approved').map((t) => t.name);
  const waiting = x.teachers.filter((t) => t.status !== 'approved' && t.sessions > 0).map((t) => t.name);
  const head: XStyle = { bold: true, color: WHITE, fill: BLACK, align: 'center', wrap: true, border: true };
  const added: XStyle = { bold: true, fill: GREY, align: 'center', wrap: true, border: true };
  const cell: XStyle = { border: true };
  const programs = [...new Set(rows.map((s) => s.program))];
  const hours: XSheet = {
    name: 'Implementing Hours',
    cols: [5, 25, 14, 21, 22, 32, 9, 12],
    freeze: 'A6',
    merges: ['A1:E1', 'A2:H2', 'A3:H3', 'F4:H4'],
    heights: { 1: 24, 5: 32 },
    rows: [
      [c('IMPLEMENTING HOURS', { bold: true, color: WHITE, fill: BLACK, size: 12 }), c('', { fill: BLACK }), c('', { fill: BLACK }), c('', { fill: BLACK }), c('', { fill: BLACK })],
      [c(`${programs.length === 1 ? programs[0] : 'All programs'} · ${x.center} · ${monthLabel(x.month)}`, { bold: true, size: 11 })],
      [
        c(
          `Exported from Pocket Lessons on ${exportedOn()}` +
            (approved.length ? ` · approved: ${approved.join(', ')}` : '') +
            (waiting.length ? ` · waiting for approval: ${waiting.join(', ')}` : ''),
          { italic: true, color: '595959' },
        ),
      ],
      [null, null, null, null, null, c('Added by Pocket Lessons', { fill: GREY, align: 'center', color: '595959' })],
      [
        c('#', head),
        c('AHA Teacher', head),
        c('No. of Participants', head),
        c('Implementing Date', head),
        c('Schedule', head),
        c('Class', added),
        c('Hours', added),
        c('Recorded', added),
      ],
      ...rows.map((s, i) => [
        c(i + 1, { fill: GREY, align: 'center', border: true }),
        c(s.teacherName ?? x.scope, cell),
        c(s.present, { ...cell, align: 'center' }),
        c(longDay(s.date), cell),
        c(ahaSchedule(s.start, s.end), cell),
        c(s.classLabel, { ...cell, fill: LIGHT }),
        c(hours2(s.minutes), { ...cell, fill: LIGHT, numFmt: '0.00' }),
        c(s.addedLater ? 'Computer (added later)' : s.recordedOn === 'phone' ? 'Phone' : 'Computer', { ...cell, fill: LIGHT }),
      ]),
    ],
  };
  const th: XStyle = { bold: true, fill: PALE, border: true, wrap: true, align: 'center' };
  const totalMinutes = x.teachers.reduce((a, t) => a + t.minutes, 0);
  const totalSessions = x.teachers.reduce((a, t) => a + t.sessions, 0);
  const byProgram = new Map<string, { sessions: number; minutes: number }>();
  for (const s of rows) {
    const p = byProgram.get(s.program) ?? { sessions: 0, minutes: 0 };
    p.sessions++;
    p.minutes += s.minutes;
    byProgram.set(s.program, p);
  }
  const totals: XSheet = {
    name: 'Monthly Totals',
    cols: [26, 30, 14, 12, 16, 40],
    merges: ['A1:F1'],
    rows: [
      [c(`Monthly Totals · ${x.center} · ${monthLabel(x.month)}`, { bold: true, color: WHITE, fill: BLUE, size: 12 })],
      [],
      [c('AHA Teacher', th), c('Classes', th), c('Sessions held', th), c('Hours', th), c('Average present', th), c('Approval', th)],
      ...x.teachers.map((t) => [
        c(t.name, cell),
        c(t.classes.join(', '), cell),
        c(t.sessions, { ...cell, align: 'center' }),
        c(hours2(t.minutes), { ...cell, numFmt: '0.00' }),
        c(t.avgPresent, { ...cell, numFmt: '0.0', align: 'center' }),
        c(
          t.status === 'approved'
            ? `Approved${t.approvedAt ? ` ${whenAt(t.approvedAt)}` : ''}${t.approvedBy ? ` by ${t.approvedBy}` : ''}`
            : t.status === 'submitted'
              ? 'Submitted, waiting for approval'
              : 'Not submitted yet',
          cell,
        ),
      ]),
      [c('All teachers', { bold: true, fill: PALE, border: true }), c('', { fill: PALE, border: true }), c(totalSessions, { bold: true, fill: PALE, border: true, align: 'center' }), c(hours2(totalMinutes), { bold: true, fill: PALE, border: true, numFmt: '0.00' }), c('', { fill: PALE, border: true }), c('', { fill: PALE, border: true })],
      [],
      [c('Program', th), c('Sessions held', th), c('Hours', th)],
      ...[...byProgram.entries()].map(([p, v]) => [c(p, cell), c(v.sessions, { ...cell, align: 'center' }), c(hours2(v.minutes), { ...cell, numFmt: '0.00' })]),
    ],
  };
  const KIND: Record<string, string> = { added: 'Added later', changed: 'Changed', removed: 'Removed', twice: 'Logged twice' };
  const flags: XSheet = {
    name: 'Changes and Flags',
    cols: [22, 30, 18, 14, 60, 40],
    merges: ['A1:F1'],
    freeze: 'A4',
    rows: [
      [c(`Changes and Flags · ${x.center} · ${monthLabel(x.month)} · flagged by Pocket Lessons, each with the teacher's reason`, { bold: true, color: WHITE, fill: BLUE })],
      [],
      [c('AHA Teacher', th), c('Class', th), c('Date', th), c('Flag', th), c('What', th), c('Reason', th)],
      ...(x.checks.length
        ? x.checks.map((k) => [
            c(k.teacherName, cell),
            c(k.classLabel, cell),
            c(longDay(k.date), cell),
            c(KIND[k.kind] ?? k.kind, { ...cell, bold: true }),
            c(k.text, { ...cell, wrap: true }),
            c(k.reason, { ...cell, wrap: true }),
          ])
        : [[c('Nothing to check: no session was added later, changed or removed.', { italic: true })]]),
    ],
  };
  const who = x.scope === 'the whole center' ? '' : ` - ${x.scope}`;
  downloadBlob(buildXlsx([hours, totals, flags]), `[${x.center}]${who} Implementing Hours, ${monthLabel(x.month)} (Pocket Lessons Export, ${fileDay()}).xlsx`);
}

/** The Center Lead's or the administrator's month at a center. */
export function exportReview(center: string, month: string, sessions: TimeSession[], teachers: ReviewTeacher[], checks: CheckItem[]): void {
  exportImplementingHours({ center, month, sessions, teachers, checks, scope: 'the whole center' });
}

export function exportVolunteering(v: Volunteers): void {
  const months = v.months.map(monthOnly);
  const blueHead: XStyle = { bold: true, color: WHITE, fill: BLUE, align: 'center', border: true };
  const pale: XStyle = { bold: true, fill: PALE, align: 'center', wrap: true, border: true };
  const sum: XStyle = { bold: true, color: WHITE, fill: DARK, numFmt: '0.00', align: 'center', border: true };
  const sheets: XSheet[] = v.centers.map((ctr) => {
    const n = ctr.parents.length;
    const last = Math.max(4, 3 + n);
    const head2: XCell[] = [
      c('No.', pale),
      c('Surname', pale),
      c('First Name', pale),
      c('M.I. ', pale),
      c('Full Name', pale),
      c('Kababaihan Group', pale),
      ...months.map((m) => c(m, pale)),
      c('Grand Total', blueHead),
      c('Ranking', blueHead),
      c('Anecdote', pale),
    ];
    const row3: XCell[] = [
      ...Array.from({ length: 6 }, () => c('', pale)),
      ...v.months.map((_, i) => c({ f: `SUM(${colName(6 + i)}4:${colName(6 + i)}${last})`, v: hours2(ctr.monthTotals[i]) }, sum)),
      c({ f: `SUM(S4:S${last})`, v: hours2(ctr.total) }, sum),
      c('', blueHead),
      c('', pale),
    ];
    const body = ctr.parents.map((p, i) => {
      const r = 4 + i;
      const parts = nameParts(p.name);
      return [
        c(i + 1, { fill: LIGHT, align: 'center', border: true }),
        c(parts.sur, { border: true }),
        c(parts.first, { border: true }),
        c(parts.mi, { border: true }),
        c(parts.sur ? `${parts.sur}, ${parts.first}${parts.mi ? ` ${parts.mi}` : ''}` : parts.full, { border: true }),
        c('', { border: true }),
        ...p.minutes.map((m) => c(hours2(m), { fill: LIGHT, numFmt: '0.00', border: true })),
        c({ f: `SUM(G${r}:R${r})`, v: hours2(p.total) }, { bold: true, color: WHITE, fill: MID, numFmt: '0.00', border: true }),
        c({ f: `RANK($S${r},$S$4:$S$${last})`, v: p.rank }, { bold: true, color: WHITE, fill: DARK, align: 'center', border: true }),
        c('', { border: true }),
      ];
    });
    const title: XStyle = { bold: true, color: WHITE, fill: BLUE, size: 11 };
    return {
      name: ctr.name,
      cols: [5, 15.6, 18, 7.2, 27, 16, ...months.map(() => 10), 11, 9, 24.4],
      freeze: 'G4',
      merges: ['A1:F1', 'G1:U1', 'A2:A3', 'B2:B3', 'C2:C3', 'D2:D3', 'E2:E3', 'F2:F3', 'T2:T3', 'U2:U3'],
      heights: { 1: 22, 2: 30 },
      rows: [
        [c("Super Parent's Profile", title), ...Array.from({ length: 5 }, () => c('', title)), c(`${ctr.name} Super Parent's Volunteering Hours Tracker`, title), ...Array.from({ length: 14 }, () => c('', title))],
        head2,
        row3,
        ...(body.length ? body : [[c('No check-ins in this year yet.', { italic: true })]]),
      ],
    };
  });
  const sh: XStyle = { bold: true, fill: PALE, align: 'center', border: true };
  const summary: XSheet = {
    name: 'Summary',
    cols: [30, ...months.map(() => 11), 12],
    merges: ['A1:N1'],
    rows: [
      [c(`AHA Learning Center's Super Parent's Volunteering Hours Summary · ${v.label}`, { bold: true, color: WHITE, fill: BLUE, size: 11 })],
      [c('Center', sh), ...months.map((m) => c(m, sh)), c('Grand Total', sh)],
      ...v.centers.map((ctr, i) => [
        c(ctr.name, { fill: i % 2 ? PALE : 'FFF2CC', border: true }),
        ...ctr.monthTotals.map((m) => c(hours2(m), { numFmt: '0.00', border: true })),
        c({ f: `SUM(B${3 + i}:M${3 + i})`, v: hours2(ctr.total) }, { bold: true, fill: LIGHT, numFmt: '0.00', border: true }),
      ]),
      [
        c('Monthly Total', { bold: true, color: WHITE, fill: BLUE, border: true }),
        ...v.months.map((_, i) =>
          c({ f: `SUM(${colName(1 + i)}3:${colName(1 + i)}${2 + v.centers.length})`, v: hours2(v.centers.reduce((a, ctr) => a + ctr.monthTotals[i], 0)) }, { bold: true, fill: PALE, numFmt: '0.00', border: true }),
        ),
        c({ f: `SUM(B${3 + v.centers.length}:M${3 + v.centers.length})`, v: hours2(v.centers.reduce((a, ctr) => a + ctr.total, 0)) }, { bold: true, color: WHITE, fill: BLUE, numFmt: '0.00', border: true }),
      ],
    ],
  };
  const which = v.centers.length === 1 ? v.centers[0].name : 'All centers';
  downloadBlob(buildXlsx([summary, ...sheets]), `[AHA] Super Parents Volunteering Tracker - ${which} - ${v.label} (Pocket Lessons Export, ${fileDay()}).xlsx`);
}

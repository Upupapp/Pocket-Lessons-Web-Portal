/**
 * The teacher's dashboard (15 Dec): what it reads from the rest of the portal, worked out here so the page stays plain.
 * - Trackers (Plan 13): each class sheet's attendance and For Home Visitation list, from GET /trackers/summary, which
 *   counts as the tracker page does (present ÷ enrolled; 3 absences in a row or attendance below 50%, AHA's Q17–18).
 * - AHA's three assessments (Plan 05): the register of the Assessments page (GET /assessments/register), each child's
 *   latest result of each round this school year; the TaRL Literacy checks and timed readings are the teacher's own.
 * - Paper activities: children's finished lessons with an activity done on paper that the teacher has not checked yet.
 */
import { teacherChecks } from './child-tasks';
import { CHART } from '../shared/charts/chart-kit';
import type { DonutPart } from '../shared/charts/donut';
import type { LinePoint } from '../shared/charts/line-chart';
import { AlpRound, ALP_ROUND_NAME } from './alpabasa';
import { ROUND_NAME, Round } from './aha-cards';
import { Literacy, levelText, programOfCheck } from './literacy';
import { formalName } from './admin-models';
import { Assessment, Learner, Lesson, LessonResult, NUMERACY_LEVELS } from './models';

// ---------------------------------------------------------------- trackers

export interface SheetSummary {
  key: string;
  name: string;
  /** Achievers in the class today. */
  achievers: number;
  /** Today is a class day: how many are marked so far, of how many. */
  today: { marked: number; of: number } | null;
  /** The last class day with marks (YYYY-MM-DD). */
  last: string | null;
  /** This month so far: present, over the class days counted (AHA's present ÷ enrolled). */
  month: { p: number; n: number };
  /** The last class days with marks: present of the achievers counted that day. */
  days: { date: string; p: number; n: number }[];
  /** The achievers the For Home Visitation list names: absences in a row and attendance (%). */
  home: { no: number; name: string; lid: string | null; streak: number; rate: number | null }[];
  /** Who left the class by today: they stopped coming, or moved to another program. */
  out: { dropped: number; withdrawn: number; inactive: number; moved?: number };
}

export interface TrackerSummary {
  id: string;
  type: string;
  program: string;
  title: string;
  /** ABKS and Suporta Eskwela Club: Super Parents, not children (their attendance is kept apart). */
  parents: boolean;
  sections: SheetSummary[];
}

export interface TrackersSummary {
  today: string;
  trackers: TrackerSummary[];
}

/** The person's own day, YYYY-MM-DD (as the Trackers page sends it). */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "8 Dec" and "Tue, 8 Dec" of a YYYY-MM-DD day. */
export const dayShort = (iso: string) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]}`;
export const dayLong = (iso: string) => `${WD[new Date(`${iso}T00:00:00Z`).getUTCDay()]}, ${dayShort(iso)}`;

const pctOf = (p: number, n: number) => (n ? Math.round((p / n) * 100) : null);

/** The children's classes (not the parents' groups), each with its tracker. */
export function childSheets(s: TrackersSummary | null) {
  return (s?.trackers ?? []).filter((t) => !t.parents).flatMap((t) => t.sections.map((sheet) => ({ tracker: t, sheet })));
}

/** This month's attendance over every children's class: present ÷ enrolled, and how many classes have marks. */
export function monthAttendance(s: TrackersSummary | null): { rate: number | null; p: number; n: number; classes: number } {
  const sheets = childSheets(s);
  const p = sheets.reduce((a, x) => a + x.sheet.month.p, 0);
  const n = sheets.reduce((a, x) => a + x.sheet.month.n, 0);
  return { rate: pctOf(p, n), p, n, classes: sheets.filter((x) => x.sheet.month.n > 0).length };
}

/** Attendance on the last class days with marks, every children's class together, oldest first (a line point each). */
export function attendanceByDay(s: TrackersSummary | null, days = 14): LinePoint[] {
  const by = new Map<string, { p: number; n: number }>();
  for (const { sheet } of childSheets(s))
    for (const d of sheet.days) {
      const t = by.get(d.date) ?? { p: 0, n: 0 };
      by.set(d.date, { p: t.p + d.p, n: t.n + d.n });
    }
  return [...by]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-days)
    .map(([date, t]) => ({
      label: dayShort(date),
      long: `${dayLong(date)} · ${t.p} of ${t.n} present`,
      value: pctOf(t.p, t.n),
    }));
}

export interface HomeVisit {
  trackerId: string;
  program: string;
  section: string;
  name: string;
  lid: string | null;
  streak: number;
  rate: number | null;
  /** "4 absences in a row · attendance 42%" */
  why: string;
}

/** Everyone on the For Home Visitation lists, the longest run of absences first. */
export function homeVisits(s: TrackersSummary | null): HomeVisit[] {
  return childSheets(s)
    .flatMap(({ tracker, sheet }) =>
      sheet.home.map((h) => ({
        trackerId: tracker.id,
        program: tracker.program,
        section: sheet.name,
        name: h.name,
        lid: h.lid,
        streak: h.streak,
        rate: h.rate,
        why: [h.streak >= 3 ? `${h.streak} absences in a row` : '', h.rate !== null && h.rate < 50 ? `attendance ${Math.round(h.rate)}%` : '']
          .filter(Boolean)
          .join(' · '),
      })),
    )
    .sort((a, b) => b.streak - a.streak || (a.rate ?? 101) - (b.rate ?? 101) || a.name.localeCompare(b.name));
}

export interface ClassRow {
  trackerId: string;
  key: string;
  name: string;
  program: string;
  parents: boolean;
  achievers: number;
  today: { marked: number; of: number } | null;
  last: string | null;
  rate: number | null;
  /** "2 dropped · 1 withdrawn" */
  out: string;
}

/** Every class sheet: today's marking first (the ones still to mark before the ones done), then the last marked. */
export function classRows(s: TrackersSummary | null): ClassRow[] {
  const OUT: [keyof SheetSummary['out'], string][] = [
    ['dropped', 'dropped'],
    ['withdrawn', 'withdrawn'],
    ['inactive', 'inactive'],
    ['moved', 'moved'],
  ];
  const rank = (r: ClassRow) => (r.today ? (r.today.marked < r.today.of ? 0 : 1) : 2);
  return (s?.trackers ?? [])
    .flatMap((t) =>
      t.sections.map((x) => ({
        trackerId: t.id,
        key: x.key,
        name: x.name,
        program: t.program,
        parents: t.parents,
        achievers: x.achievers,
        today: x.today,
        last: x.last,
        rate: pctOf(x.month.p, x.month.n),
        out: OUT.filter(([k]) => x.out[k]).map(([k, w]) => `${x.out[k]} ${w}`).join(' · '),
      })),
    )
    .sort((a, b) => rank(a) - rank(b) || (b.last ?? '').localeCompare(a.last ?? '') || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- AHA's assessments

/** One assessment's latest result of each round, by child. */
type ByRound = Record<string, Partial<Record<Round, { level: string; date: string }>>>;
/**
 * The Assessments page's register: each child's latest result of each round of AHA's three assessments this year. TaRL
 * Literacy is kept by program: Pagbasa (the Filipino and Cebuano cards) and Reading (the English cards).
 */
export interface AssessRegister {
  schoolYear: string | null;
  classes: Record<string, { id: string; name: string }[]>;
  pagbasa: ByRound;
  reading: ByRound;
  numeracy: ByRound;
  alpabasa: Record<string, Partial<Record<AlpRound, { level: string; pct: number | null; date: string }>>>;
}

/** In the browser-only preview the register is the reading checks kept here (no numeracy or Alpabasa there). */
export function localRegister(assessments: Assessment[]): AssessRegister {
  const by: Record<Literacy, ByRound> = { Pagbasa: {}, Reading: {} };
  for (const a of [...assessments].sort((x, y) => x.date.localeCompare(y.date)))
    if (a.type === 'placement' && a.round) (by[programOfCheck(a)][a.learnerId] ??= {})[a.round] = { level: a.level, date: a.date };
  return { schoolYear: null, classes: {}, pagbasa: by.Pagbasa, reading: by.Reading, numeracy: {}, alpabasa: {} };
}

type RegisterKey = 'pagbasa' | 'reading' | 'numeracy' | 'alpabasa';
export const AHA_ASSESSMENTS: { key: 'literacy' | 'numeracy' | 'alpabasa'; name: string; parts: RegisterKey[] }[] = [
  // Pagbasa and Reading are AHA's one TaRL Literacy Assessment: a child has it with a level in either.
  { key: 'literacy', name: 'TaRL Literacy', parts: ['pagbasa', 'reading'] },
  { key: 'numeracy', name: 'TaRL Numeracy', parts: ['numeracy'] },
  { key: 'alpabasa', name: 'Alpabasa', parts: ['alpabasa'] },
];
/** Whether the child has a result in that part of the register for the round. */
export const hasResult = (reg: AssessRegister | null, part: RegisterKey, id: string, round: Round): boolean =>
  !!(reg?.[part][id] as Partial<Record<Round, unknown>> | undefined)?.[round];

/**
 * For one round, how many of the children have each of AHA's assessments (Alpabasa has no Midline), as on the
 * Assessments page. "by": TaRL Literacy's two programs apart, "Pagbasa 5 · Reading 2".
 */
export function roundProgress(learners: Learner[], reg: AssessRegister | null, round: Round) {
  return AHA_ASSESSMENTS.map((a) => {
    const none = a.key === 'alpabasa' && round === 'ml';
    const with_ = (parts: RegisterKey[]) => learners.filter((l) => parts.some((k) => hasResult(reg, k, l.id, round))).length;
    const done = none ? 0 : with_(a.parts);
    const by = a.key === 'literacy' && done ? `Pagbasa ${with_(['pagbasa'])} · Reading ${with_(['reading'])}` : '';
    return { ...a, none, done, by, total: learners.length, pct: !none && learners.length ? Math.round((done / learners.length) * 100) : 0 };
  });
}

/** Each child's latest TaRL Numeracy level this school year, counted by AHA's six numeracy levels. */
export function numeracyParts(learners: Learner[], reg: AssessRegister | null): DonutPart[] {
  const latest = (id: string) =>
    Object.values(reg?.numeracy[id] ?? {})
      .filter((r): r is { level: string; date: string } => !!r)
      .sort((a, b) => b.date.localeCompare(a.date))[0]?.level;
  const levels = learners.map((l) => latest(l.id)).filter((v): v is string => !!v);
  return NUMERACY_LEVELS.map((name, i) => ({ name, value: levels.filter((v) => v === name).length, color: CHART.levels[i] }));
}

export interface RecentAssessment {
  id: string;
  learnerId: string;
  name: string;
  kind: string;
  round: string;
  result: string;
  /** A TaRL Literacy result: its program and level ("result" says both). */
  program?: Literacy;
  level?: string;
  date: string;
}

/**
 * The latest assessments of the teacher's children: TaRL Literacy checks and timed readings (every one), TaRL Numeracy
 * and Alpabasa (each round's latest result, from the register), newest first.
 */
export function recentAssessments(learners: Learner[], assessments: Assessment[], reg: AssessRegister | null, n = 6): RecentAssessment[] {
  const name = new Map(learners.map((l) => [l.id, formalName(l)]));
  const kids = new Map(learners.map((l) => [l.id, l]));
  const out: RecentAssessment[] = assessments
    .filter((a) => name.has(a.learnerId))
    .map((a) => {
      const program = programOfCheck(a, kids.get(a.learnerId));
      const placed = a.type === 'placement';
      return {
        id: a.id,
        learnerId: a.learnerId,
        name: name.get(a.learnerId)!,
        kind: placed ? 'TaRL Literacy' : 'Timed reading',
        round: placed && a.round ? ROUND_NAME[a.round] : '',
        result: placed ? levelText(program, a.level) : `${a.wcpm ?? 0} wcpm · ${a.accuracy ?? 0}%`,
        ...(placed ? { program, level: a.level } : {}),
        date: a.date,
      };
    });
  for (const [id, rounds] of Object.entries(reg?.numeracy ?? {}))
    if (name.has(id))
      for (const [r, x] of Object.entries(rounds))
        if (x) out.push({ id: `num-${id}-${r}`, learnerId: id, name: name.get(id)!, kind: 'TaRL Numeracy', round: ROUND_NAME[r as Round], result: x.level, date: x.date });
  for (const [id, rounds] of Object.entries(reg?.alpabasa ?? {}))
    if (name.has(id))
      for (const [r, x] of Object.entries(rounds))
        if (x)
          out.push({
            id: `alp-${id}-${r}`,
            learnerId: id,
            name: name.get(id)!,
            kind: 'Alpabasa',
            round: ALP_ROUND_NAME[r as AlpRound],
            result: x.pct === null ? x.level : `${x.level} · ${Math.round(x.pct * 100)}%`,
            date: x.date,
          });
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, n);
}

// ---------------------------------------------------------------- paper activities

export interface PaperToCheck {
  resultId: string;
  learnerId: string;
  name: string;
  lesson: string;
  activity: string;
  items: number;
  completedAt: string;
}

/** Activities children did on paper that the teacher has not checked yet, newest first. */
export function paperToCheck(results: LessonResult[], learners: Learner[], lessons: Lesson[]): PaperToCheck[] {
  const name = new Map(learners.map((l) => [l.id, formalName(l)]));
  const title = new Map(lessons.map((l) => [l.id, l.title]));
  return results
    .filter((r) => name.has(r.learnerId))
    .flatMap((r) =>
      (r.paper ?? [])
        .filter((p) => p.checked === undefined && teacherChecks(p.kind))
        .map((p) => ({
          resultId: r.id,
          learnerId: r.learnerId,
          name: name.get(r.learnerId)!,
          lesson: title.get(r.lessonId) || 'A lesson',
          activity: p.title || 'Activity',
          items: p.items,
          completedAt: r.completedAt,
        })),
    )
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

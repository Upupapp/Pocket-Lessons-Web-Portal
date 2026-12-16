import { describe, expect, it } from 'vitest';
import {
  AssessRegister,
  SheetSummary,
  TrackersSummary,
  attendanceByDay,
  classRows,
  homeVisits,
  localRegister,
  monthAttendance,
  numeracyParts,
  paperToCheck,
  recentAssessments,
  roundProgress,
} from './dashboard';
import { Assessment, Learner, Lesson, LessonResult } from './models';

const sheet = (o: Partial<SheetSummary> & { key: string }): SheetSummary => ({
  name: o.key,
  achievers: 10,
  today: null,
  last: null,
  month: { p: 0, n: 0 },
  days: [],
  home: [],
  out: { dropped: 0, withdrawn: 0, inactive: 0 },
  ...o,
});

const summary: TrackersSummary = {
  today: '2026-12-15',
  trackers: [
    {
      id: 'trk_a',
      type: 'tarl-pagbasa',
      program: 'TaRL Pagbasa',
      title: 'TaRL Pagbasa A.Y. 2026-2027',
      parents: false,
      sections: [
        sheet({
          key: 'sampaguita',
          month: { p: 18, n: 20 },
          days: [
            { date: '2026-12-08', p: 9, n: 10 },
            { date: '2026-12-10', p: 9, n: 10 },
          ],
          today: { marked: 4, of: 10 },
          home: [{ no: 3, name: 'Reyes, Ana B.', lid: 'lrn_a', streak: 3, rate: 60 }],
          out: { dropped: 1, withdrawn: 0, inactive: 1, moved: 2 },
        }),
        sheet({
          key: 'rosal',
          month: { p: 6, n: 10 },
          days: [{ date: '2026-12-10', p: 6, n: 10 }],
          last: '2026-12-10',
          home: [{ no: 1, name: 'Cruz, Ben', lid: null, streak: 0, rate: 40 }],
        }),
      ],
    },
    {
      id: 'trk_p',
      type: 'abks',
      program: 'ABKS',
      title: 'ABKS',
      parents: true,
      sections: [sheet({ key: 'parents', month: { p: 1, n: 10 }, days: [{ date: '2026-12-10', p: 1, n: 10 }], home: [] })],
    },
  ],
};

const learners = [
  { id: 'lrn_a', name: 'Ana Reyes', level: 'Word', pagbasaLevel: 'Word' },
  { id: 'lrn_b', name: 'Ben Cruz', level: 'Letter', readingLevel: 'Letter' },
] as Learner[];

describe('trackers on the dashboard', () => {
  it('counts the children’s classes only: present ÷ enrolled this month', () => {
    expect(monthAttendance(summary)).toEqual({ rate: 80, p: 24, n: 30, classes: 2 });
    expect(monthAttendance(null).rate).toBeNull();
  });

  it('adds the classes together on each class day, oldest first', () => {
    const pts = attendanceByDay(summary);
    expect(pts.map((p) => p.value)).toEqual([90, 75]);
    expect(pts[1].long).toBe('Thu, 10 Dec · 15 of 20 present');
  });

  it('lists the longest run of absences first, with the reasons in words', () => {
    const h = homeVisits(summary);
    expect(h.map((x) => x.name)).toEqual(['Reyes, Ana B.', 'Cruz, Ben']);
    expect(h[0].why).toBe('3 absences in a row');
    expect(h[1].why).toBe('attendance 40%');
  });

  it('puts the classes still to mark today first and says who left', () => {
    const rows = classRows(summary);
    expect(rows[0].key).toBe('sampaguita');
    expect(rows[0].out).toBe('1 dropped · 1 inactive · 2 moved');
    expect(rows.find((r) => r.key === 'parents')?.parents).toBe(true);
  });
});

describe('AHA’s assessments on the dashboard', () => {
  const reg: AssessRegister = {
    schoolYear: '2026-2027',
    classes: {},
    pagbasa: { lrn_a: { bl: { level: 'Word', date: '2026-07-01T00:00:00Z' } } },
    reading: {
      lrn_a: { bl: { level: 'Beginner', date: '2026-07-01T01:00:00Z' } },
      lrn_b: { bl: { level: 'Letter', date: '2026-07-01T02:00:00Z' } },
    },
    numeracy: {
      lrn_a: { bl: { level: 'Beginner', date: '2026-07-02T00:00:00Z' }, ml: { level: 'Subtraction', date: '2026-10-02T00:00:00Z' } },
      lrn_b: { bl: { level: 'Division', date: '2026-07-03T00:00:00Z' } },
    },
    alpabasa: { lrn_b: { bl: { level: 'Exploring Learner', pct: 0.625, date: '2026-07-04T00:00:00Z' } } },
  };

  it('counts each assessment for the round; Alpabasa has no Midline', () => {
    const bl = roundProgress(learners, reg, 'bl');
    // TaRL Literacy is one assessment: a child with a level in both programs counts once.
    expect(bl.map((a) => a.done)).toEqual([2, 2, 1]);
    expect(bl.map((a) => a.by)).toEqual(['Pagbasa 1 · Reading 2', '', '']);
    const ml = roundProgress(learners, reg, 'ml');
    expect(ml[2]).toMatchObject({ key: 'alpabasa', none: true, done: 0, pct: 0 });
  });

  it('takes each child’s latest numeracy level', () => {
    const parts = numeracyParts(learners, reg);
    expect(parts.find((p) => p.name === 'Subtraction')?.value).toBe(1);
    expect(parts.find((p) => p.name === 'Division')?.value).toBe(1);
    expect(parts.find((p) => p.name === 'Beginner')?.value).toBe(0);
  });

  it('merges the checks and the register, newest first', () => {
    const checks = [
      { id: 'a1', learnerId: 'lrn_a', type: 'placement', level: 'Word', round: 'bl', date: '2026-07-01T00:00:00Z' },
      { id: 'a2', learnerId: 'lrn_b', type: 'fluency', level: 'Letter', wcpm: 31, accuracy: 92, date: '2026-12-01T00:00:00Z' },
    ] as Assessment[];
    const list = recentAssessments(learners, checks, reg, 4);
    expect(list.map((x) => x.kind)).toEqual(['Timed reading', 'TaRL Numeracy', 'Alpabasa', 'TaRL Numeracy']);
    expect(list[0].result).toBe('31 wcpm · 92%');
    expect(list[2]).toMatchObject({ round: 'Baseline', result: 'Exploring Learner · 63%' });
    const literacy = recentAssessments(learners, [{ ...checks[0], date: '2026-12-02T00:00:00Z' }], null, 1);
    expect(literacy[0]).toMatchObject({ kind: 'TaRL Literacy', result: 'Pagbasa – Salita', program: 'Pagbasa', level: 'Word' });
  });

  it('builds the register from the reading checks kept in this browser', () => {
    const r = localRegister([
      { id: 'a1', learnerId: 'lrn_a', type: 'placement', level: 'Word', round: 'ml', date: '2026-10-01T00:00:00Z', language: 'fil' },
      { id: 'a2', learnerId: 'lrn_a', type: 'placement', level: 'Letter', round: 'ml', date: '2026-10-02T00:00:00Z', language: 'en' },
    ] as Assessment[]);
    expect(r.pagbasa['lrn_a']?.ml?.level).toBe('Word');
    expect(r.reading['lrn_a']?.ml?.level).toBe('Letter');
  });
});

describe('paper activities to check', () => {
  it('lists the activities without a check, newest first', () => {
    const results = [
      { id: 'r1', learnerId: 'lrn_a', lessonId: 'l1', completedAt: '2026-12-01T00:00:00Z', paper: [{ page: 'p1', title: 'Write the words', items: 5, seconds: 60 }] },
      { id: 'r2', learnerId: 'lrn_b', lessonId: 'l1', completedAt: '2026-12-02T00:00:00Z', paper: [{ page: 'p1', title: 'Write the words', items: 5, seconds: 60, checked: 4 }] },
      { id: 'r3', learnerId: 'lrn_b', lessonId: 'l2', completedAt: '2026-12-03T00:00:00Z', paper: [{ page: 'p2', title: '', items: 3, seconds: 30 }] },
    ] as LessonResult[];
    const lessons = [{ id: 'l1', title: 'Ang Araw' }] as Lesson[];
    const list = paperToCheck(results, learners, lessons);
    expect(list.map((p) => p.resultId)).toEqual(['r3', 'r1']);
    expect(list[0]).toMatchObject({ activity: 'Activity', lesson: 'A lesson', name: 'Ben Cruz' });
  });
});

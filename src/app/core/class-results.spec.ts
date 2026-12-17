import { describe, expect, it } from 'vitest';
import { classLessons, classRows, paperOf, percent, rightLine, sentLine, workScore } from './class-results';
import { ClassInfo, Learner, Lesson, LessonResult, SentWork } from './models';

const child = (id: string, name: string): Learner => ({ id, name, grade: 2, level: 'Word', caregiver: '', createdAt: '2026-12-01T00:00:00Z' });
const result = (over: Partial<LessonResult>): LessonResult => ({
  id: 'r1', learnerId: 'a', lessonId: 'l1', lessonVersion: 1, completedAt: '2026-12-10T08:00:00Z', receivedAt: '2026-12-10T09:00:00Z', correct: 0, questions: 0, seconds: 60, ...over,
});
const sent = (over: Partial<SentWork>): SentWork => ({
  id: 'w1', learnerId: 'a', lessonId: 'l1', page: 'p1', kind: 'photo', title: 'Write the Number', mimeType: 'image/jpeg', bytes: 10, takenAt: '2026-12-10T08:05:00Z', receivedAt: '2026-12-10T09:00:00Z', ...over,
});
const cls: ClassInfo = { id: 'c1', name: 'Group B', program: 'TaRL', level: 'Word', schedule: '', children: 2, learnerIds: ['a', 'b'], mine: true, canSend: true };

describe('work on the phone and on paper', () => {
  it('a paper activity checked 4 of 5 counts next to the phone’s first tries', () => {
    const s = workScore([
      result({ correct: 8, questions: 10, paper: [{ page: 'p1', title: 'Write', items: 5, seconds: 60, checked: 4 }] }),
      result({ id: 'r2', correct: 2, questions: 2, paper: [{ page: 'p2', title: 'Copy', items: 3, seconds: 60 }] }),
    ]);
    expect(s).toEqual({ lessons: 2, phone: { right: 10, asked: 12 }, paper: { right: 4, asked: 5 }, toCheck: 1 });
    expect(percent(s.paper)).toBe(80);
    expect(rightLine(s.phone)).toBe('10 of 12 right');
  });

  it('a check of 0 right still counts as checked', () => {
    const s = workScore([result({ paper: [{ page: 'p1', title: 'Write', items: 5, seconds: 60, checked: 0 }] })]);
    expect(s.paper).toEqual({ right: 0, asked: 5 });
    expect(s.toCheck).toBe(0);
    expect(percent(s.phone)).toBeNull();
    expect(rightLine(s.phone)).toBe('');
  });
});

describe('class results', () => {
  const learners = [child('b', 'Bea'), child('a', 'Aya'), child('x', 'Not in this class')];
  const results = [
    result({ correct: 3, questions: 4 }),
    result({ id: 'r2', lessonId: 'l2', completedAt: '2026-12-12T08:00:00Z', correct: 1, questions: 1 }),
    result({ id: 'r3', learnerId: 'x', correct: 9, questions: 9 }),
  ];
  const work = [sent({}), sent({ id: 'w2', kind: 'reading', lessonId: 'l2', page: 'p9', seconds: 30 })];

  it('lists only the children in the class, by name, also those with nothing yet', () => {
    const rows = classRows(cls, learners, results, work);
    expect(rows.map((r) => r.learner.name)).toEqual(['Aya', 'Bea']);
    expect(rows[0].score.phone).toEqual({ right: 4, asked: 5 });
    expect(rows[0].last).toBe('2026-12-12T08:00:00Z');
    expect([rows[0].photos, rows[0].readings]).toEqual([1, 1]);
    expect(rows[1].score.lessons).toBe(0);
    expect(rows[1].last).toBeUndefined();
  });

  it('shows one lesson alone', () => {
    const rows = classRows(cls, learners, results, work, 'l1');
    expect(rows[0].score.phone).toEqual({ right: 3, asked: 4 });
    expect([rows[0].photos, rows[0].readings]).toEqual([1, 0]);
  });

  it('offers the lessons finished or sent to the class, newest first', () => {
    const lesson = (id: string, title: string, over: Partial<Lesson> = {}) => ({ id, title, classIds: ['c1'], publishedAt: '2026-12-01T00:00:00Z', ...over }) as Lesson;
    const list = classLessons(cls, [lesson('l1', 'Numbers'), lesson('l3', 'New'), lesson('l4', 'Other class', { classIds: ['c2'] }), lesson('l5', 'Draft', { publishedAt: undefined }), lesson('l6', 'Unpublished', { unpublishedAt: '2026-12-02T00:00:00Z' })], results, work);
    expect(list).toEqual([
      { id: 'l2', title: 'A lesson that was removed' },
      { id: 'l1', title: 'Numbers' },
      { id: 'l3', title: 'New' },
    ]);
    // Off the phones now, but children finished it: its results still have its name.
    expect(classLessons(cls, [lesson('l1', 'Numbers', { unpublishedAt: '2026-12-02T00:00:00Z', archivedAt: '2026-12-02T00:00:00Z' })], results, work)).toContainEqual({ id: 'l1', title: 'Numbers' });
  });
});

describe('what parents send', () => {
  it('a photo is checked beside the child’s latest finish of that activity', () => {
    const results = [
      result({ paper: [{ page: 'p1', title: 'Write', items: 5, seconds: 60, checked: 2 }] }),
      result({ id: 'r2', completedAt: '2026-12-11T08:00:00Z', paper: [{ page: 'p1', title: 'Write', items: 5, seconds: 60 }] }),
    ];
    expect(paperOf(sent({}), results)).toEqual({ resultId: 'r2', title: 'Write', items: 5 });
    expect(paperOf(sent({ page: 'p7' }), results)).toBeUndefined();
    expect(paperOf(sent({ kind: 'reading' }), results)).toBeUndefined();
  });

  it('says what was sent', () => {
    expect(sentLine(2, 1)).toBe('2 photos · 1 recording');
    expect(sentLine(0, 2)).toBe('2 recordings');
    expect(sentLine(0, 0)).toBe('');
  });
});

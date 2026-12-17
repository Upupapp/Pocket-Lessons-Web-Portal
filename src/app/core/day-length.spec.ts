import { describe, expect, it } from 'vitest';
import { AhaSong, songFrom, stillAha } from './aha-songs';
import { classDays, dayMinutes, dayToOffer, lessonMinutes } from './day-length';
import { failingChecks, hasStory, lessonIssues } from './lesson-checks';
import { Lesson } from './models';

const lesson = (id: string, extra: Partial<Lesson> = {}): Lesson =>
  ({
    id,
    title: `Lesson ${id}`,
    minutes: 10,
    pages: [{ id: `pg_${id}`, text: 'Magandang umaga', blocks: [{ type: 'text', text: 'Magandang umaga' }] }],
    activities: [],
    classIds: ['c1'],
    status: 'published',
    version: 1,
    publishedAt: '2026-12-16T01:00:00Z',
    day: '2026-12-16',
    ...extra,
  }) as unknown as Lesson;

describe('the length of a child’s day on the phone (AHA’s 20 to 45 minutes)', () => {
  it('a lesson takes what the teacher wrote, or its part timers when they add up to more', () => {
    const pages = [{ id: 'a', text: '', section: '#OOTD' }, { id: 'b', text: '', section: 'Bata Break' }];
    expect(lessonMinutes({ minutes: 10, pages })).toBe(10);
    expect(lessonMinutes({ minutes: 10, pages, partTimers: { '#OOTD': { seconds: 600 }, 'Bata Break': { seconds: 330 } } })).toBe(16);
    expect(lessonMinutes({ minutes: 10, pages, partTimers: { Gone: { seconds: 3600 } } }), 'a timer of a part that is gone').toBe(10);
  });

  it('adds up the published lessons of the same day, class by class', () => {
    const mine = lesson('new', { classIds: ['c1', 'c2'], minutes: 15, publishedAt: undefined, status: 'draft' });
    const all = [
      mine,
      lesson('a', { minutes: 20 }),
      lesson('b', { minutes: 15, classIds: ['c1', 'c3'] }),
      lesson('other day', { day: '2026-12-17' }),
      lesson('no day', { day: undefined }),
      lesson('draft', { publishedAt: undefined }),
      lesson('trashed', { trashedAt: '2026-12-16T02:00:00Z' }),
      lesson('unpublished', { unpublishedAt: '2026-12-16T02:00:00Z' }),
      lesson('archived', { archivedAt: '2026-12-16T02:00:00Z' }),
    ];
    expect(classDays(mine, all).map((c) => [c.classId, c.minutes, c.others.length])).toEqual([['c1', 50, 2], ['c2', 15, 0]]);
    expect(dayMinutes(mine, all)).toBe(50);
    expect(dayMinutes(mine, all, '2026-12-17')).toBe(25);
    expect(dayMinutes({ ...mine, day: undefined }, all)).toBe(0);
  });

  it('more than 45 minutes is a warning the teacher can pass, 45 is not', () => {
    const l = lesson('x', { subject: 'pagbasa' });
    expect(lessonIssues(l, 0, true, 45).some((i) => i.check === 'day')).toBe(false);
    const over = lessonIssues(l, 0, true, 50).find((i) => i.check === 'day');
    expect(over).toMatchObject({ required: false });
    expect(failingChecks(l, 0, 50)).toEqual(['day']);
  });

  it('offers today, keeps the day of a lesson the children already have, and moves an old draft to today', () => {
    expect(dayToOffer({}, '2026-12-16')).toBe('2026-12-16');
    expect(dayToOffer({ day: '2026-12-18' }, '2026-12-16')).toBe('2026-12-18');
    expect(dayToOffer({ day: '2026-12-10' }, '2026-12-16')).toBe('2026-12-16');
    expect(dayToOffer({ day: '2026-12-10', publishedAt: '2026-12-10T01:00:00Z' }, '2026-12-16')).toBe('2026-12-10');
    // Unpublished, the children no longer have it: today again.
    expect(dayToOffer({ day: '2026-12-10', publishedAt: '2026-12-10T01:00:00Z', unpublishedAt: '2026-12-12T01:00:00Z' }, '2026-12-16')).toBe('2026-12-16');
  });
});

describe('AHA’s class songs on a Sing-Along Page', () => {
  // A made-up song (AHA's words are on the server only).
  const own: AhaSong = { key: 'awit-sa-pagbasa', title: 'Halimbawa', language: 'Filipino', when: 'Before reading', tune: 'Sariling himig', lines: ['Isa dalawa', 'Tatlo apat', 'Lima anim'] };

  it('starts with the words as written, and stays AHA’s song while a line of it is left', () => {
    const song = songFrom(own);
    expect(song).toEqual({ title: 'Halimbawa', verses: [{ lines: own.lines }], aha: own.key });
    expect(stillAha({ ...song, verses: [{ lines: ['Isa dalawa', 'iba na'] }] }, [own])).toBe(true);
    expect(stillAha({ ...song, verses: [{ lines: ['ibang kanta'] }] }, [own])).toBe(false);
    expect(stillAha({ ...song, verses: [{ lines: [''] }] }, [own])).toBe(false);
  });

  it('needs no story source', () => {
    const page = (aha?: string) => lesson('s', { pages: [{ id: 'p', text: 'Isa dalawa', song: { verses: [{ lines: ['Isa dalawa'] }], ...(aha ? { aha } : {}) } }] });
    expect(hasStory(page(own.key))).toBe(false);
    expect(hasStory(page())).toBe(true);
  });
});

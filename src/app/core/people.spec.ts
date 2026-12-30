import { describe, expect, it } from 'vitest';
import { fmtDay, hoursText, joinNames, markOf, own, phDay, recordsText } from './people';

const today = '2026-12-30';
const made = (day: string) => `${day}T02:00:00.000Z`;

describe('who is new or moved at a center', () => {
  it('marks someone new for 14 days, by the day in the Philippines', () => {
    expect(phDay('2026-12-15T16:30:00.000Z')).toBe('2026-12-16');
    expect(markOf({ createdAt: made('2026-12-16') }, today)).toEqual({ kind: 'new', day: '2026-12-16' });
    expect(markOf({ createdAt: made('2026-12-15') }, today)).toBeNull();
  });

  it('says where someone moved from, also when they were added and moved on the same day', () => {
    const change = { kind: 'moved' as const, day: today, from: 'Center A' };
    expect(markOf({ createdAt: made(today), change }, today)).toEqual({ kind: 'moved', day: today, from: 'Center A' });
    // Longer ago: no mark, the day and the old center stay readable.
    expect(markOf({ createdAt: made('2026-11-20'), change: { ...change, day: '2026-12-01' } }, today)).toEqual({ kind: 'before', day: '2026-12-01', from: 'Center A' });
  });

  it('marks someone active again at the old center, and forgets it after 14 days', () => {
    const at = (day: string) => markOf({ createdAt: made('2026-11-20'), change: { kind: 'active', day, from: null } }, today);
    expect(at('2026-12-28')?.kind).toBe('back');
    expect(at('2026-12-10')).toBeNull();
  });

  it("marks a class's new teacher only when they joined on a later day than the class was made", () => {
    expect(markOf({ createdAt: made('2026-11-20'), teachersSince: [made('2026-11-20'), made('2026-12-29')] }, today)).toEqual({ kind: 'teacher', day: '2026-12-29' });
    expect(markOf({ createdAt: made('2026-12-29'), teachersSince: [made('2026-12-29')] }, today)?.kind).toBe('new');
    expect(markOf({ createdAt: made('2026-11-20'), teachersSince: [] }, today)).toBeNull();
  });
});

describe('the words on the people pages', () => {
  it('writes days, names, hours and kept records in plain words', () => {
    expect([fmtDay('2026-12-04'), fmtDay(null)]).toEqual(['4 Dec 2026', '']);
    expect([joinNames([]), joinNames(['Ella']), joinNames(['Ella', 'Marco']), joinNames(['Ella', 'Marco', 'Nina'])]).toEqual(['', 'Ella', 'Ella and Marco', 'Ella, Marco and Nina']);
    expect([own('Mercy Santos'), own('Alma Alejo')]).toEqual(['Mercy Santos’', 'Alma Alejo’s']);
    expect([hoursText(40), hoursText(60), hoursText(90), hoursText(2760)]).toEqual(['40 minutes', '1 hour', '1.5 hours', '46 hours']);
    expect(recordsText({ trackers: 3, minutes: 2760, lessons: 1 })).toBe('3 trackers · 46 hours · 1 lesson');
    expect(recordsText({ trackers: 0, minutes: 0, lessons: 0 })).toBe('');
  });
});

import { describe, expect, it } from 'vitest';
import { trashDaysLeft, trashItems } from './data.service';
import { Lesson, Unit } from './models';

const DAY = 86_400_000;
const NOW = Date.parse('2026-11-28T08:00:00Z');
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

const lesson = (id: string, extra: Partial<Lesson> = {}): Lesson => ({
  id,
  title: id,
  level: 'Word',
  language: 'Tagalog',
  objective: '',
  minutes: 8,
  pages: [],
  activities: [],
  status: 'draft',
  version: 1,
  assignedLevels: ['Word'],
  createdAt: ago(40),
  updatedAt: ago(40),
  ...extra,
});

describe('The Trash', () => {
  it('counts the days left before something is deleted for good', () => {
    expect(trashDaysLeft(ago(0), NOW)).toBe(30);
    expect(trashDaysLeft(ago(2.5), NOW)).toBe(28);
    expect(trashDaysLeft(ago(29.9), NOW)).toBe(1);
    expect(trashDaysLeft(ago(31), NOW)).toBe(0);
  });

  it('shows a unit as one item with its lessons in order, and single lessons on their own, newest first', () => {
    const unit: Unit = { id: 'unt_1', title: 'Si Mimi', level: 'Word', language: 'Tagalog', createdAt: ago(40), trashedAt: ago(5) };
    const lessons = [
      lesson('lsn_u2', { unitId: 'unt_1', unitIndex: 1, trashedAt: ago(5) }),
      lesson('lsn_u1', { unitId: 'unt_1', unitIndex: 0, trashedAt: ago(5) }),
      lesson('lsn_alone', { title: '', trashedAt: ago(1) }),
      // A lesson taken out of a unit that is still in use: it says which unit it came from.
      lesson('lsn_part', { unitId: 'unt_2', unitIndex: 3, trashedAt: ago(10) }),
    ];
    const items = trashItems([unit], lessons, (id) => (id === 'unt_2' ? 'Ang Aso' : undefined), NOW);
    expect(items.map((i) => i.id)).toEqual(['lsn_alone', 'unt_1', 'lsn_part']);
    expect(items[0].title).toBe('Untitled lesson');
    expect(items[1].kind).toBe('unit');
    expect(items[1].lessons.map((l) => l.id)).toEqual(['lsn_u1', 'lsn_u2']);
    expect(items[1].daysLeft).toBe(25);
    expect(items[2].unitTitle).toBe('Ang Aso');
  });
});

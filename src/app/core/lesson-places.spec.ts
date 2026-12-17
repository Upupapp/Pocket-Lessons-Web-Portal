import { TestBed } from '@angular/core/testing';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { DataService, copyTitle, shelfItems } from './data.service';
import { Lesson, Unit, onPhones } from './models';

const AT = '2026-12-01T00:00:00.000Z';
const lesson = (id: string, extra: Partial<Lesson> = {}): Lesson => ({
  id,
  title: `Lesson ${id}`,
  level: 'Word',
  language: 'Tagalog',
  objective: '',
  minutes: 8,
  pages: [{ id: `pg_${id}`, text: 'Si Mimi.', audioId: `aud_${id}` }],
  activities: [],
  status: 'draft',
  version: 1,
  assignedLevels: ['Word'],
  classIds: ['cls_a'],
  createdAt: AT,
  updatedAt: AT,
  ...extra,
});
const live = { status: 'published' as const, publishedAt: AT };
const unit = (id: string): Unit => ({ id, title: `Unit ${id}`, level: 'Word', language: 'Tagalog', createdAt: AT });

afterAll(() => vi.restoreAllMocks());

describe('Where a lesson is: in use, unpublished, in the Archive or in the Trash', () => {
  let data: DataService;
  let asked: [string, unknown][];

  beforeEach(() => {
    asked = [];
    // Stands in for the server: it answers with what it changed, and knows nothing of what this page shows.
    const answer = async (path: string, body?: unknown) => {
      asked.push([path, body]);
      const [, kinds, id, action] = path.split('/');
      const mine = data.everyLesson().filter((l) => (kinds === 'units' ? l.unitId : l.id) === id);
      const now = '2026-12-17T02:00:00.000Z';
      const off = { status: 'draft', unpublishedAt: now };
      if (action === 'unpublish') return { lessons: mine.map((l) => (onPhones(l) ? { ...l, ...off } : l)) } as never;
      if (action === 'copy') return { lessons: [{ ...mine[0], id: 'lsn_copy', title: `Copy of ${mine[0].title}`, status: 'draft', version: 1, publishedAt: undefined }] } as never;
      if (action === 'archive') {
        const archivedAt = (body as { archived: boolean }).archived ? now : undefined;
        const u = data.everyUnit().find((x) => x.id === id);
        return { ...(u ? { unit: { ...u, archivedAt } } : {}), lessons: mine.map((l) => ({ ...l, ...(archivedAt && onPhones(l) ? off : {}), archivedAt })) } as never;
      }
      return {} as never;
    };
    vi.spyOn(api, 'put').mockImplementation(answer);
    vi.spyOn(api, 'post').mockImplementation(answer);
    TestBed.configureTestingModule({});
    data = TestBed.inject(DataService);
    data.everyLesson.set([lesson('a', live), lesson('b'), lesson('u1', { ...live, unitId: 'unt', unitIndex: 0 }), lesson('u2', { unitId: 'unt', unitIndex: 1 })]);
    data.everyUnit.set([unit('unt')]);
  });

  const ids = (list: { id: string }[]) => list.map((x) => x.id);

  it('unpublished: a draft again, until it is published as the next version', async () => {
    await data.unpublish({ kind: 'lesson', id: 'a' });
    expect(asked).toEqual([['/lessons/a/unpublish', {}]]);
    const off = data.lesson('a')!;
    expect(off.status).toBe('draft');
    expect(onPhones(off)).toBe(false);

    // The editor's own copy may not know it was unpublished: saving keeps it off the phones.
    data.saveLesson({ ...off, title: 'Bago', unpublishedAt: undefined });
    expect(onPhones(data.lesson('a')!)).toBe(false);
    const again = data.publish(data.lesson('a')!);
    expect([again.version, again.unpublishedAt]).toEqual([2, undefined]);
    expect(onPhones(data.lesson('a')!)).toBe(true);
  });

  it('archived: out of the list, its files still in use, its results still named; brought back as a draft', async () => {
    await data.archive({ kind: 'lesson', id: 'a' }, true);
    expect(data.lesson('a')).toBeUndefined();
    expect(ids(data.archiveItems())).toEqual(['a']);
    expect(data.mediaInUse().has('aud_a')).toBe(true);
    expect(ids(data.keptLessons())).toContain('a');
    // A save still on its way does not take it out of the Archive.
    data.saveLesson(lesson('a'));
    expect(data.lesson('a')).toBeUndefined();

    await data.archive({ kind: 'lesson', id: 'a' }, false);
    expect(data.lesson('a')).toMatchObject({ status: 'draft' });
    expect(data.archiveItems()).toEqual([]);
  });

  it('moved to the Trash from the Archive, it goes back to the Archive when restored', async () => {
    await data.archive({ kind: 'unit', id: 'unt' }, true);
    expect(data.archiveItems().map((x) => [x.kind, x.id, ids(x.lessons)])).toEqual([['unit', 'unt', ['u1', 'u2']]]);
    expect(data.units()).toEqual([]);

    data.trashUnit('unt');
    expect(data.archiveItems()).toEqual([]);
    expect(data.trash().map((x) => [x.id, x.lessons.length])).toEqual([['unt', 2]]);
    data.restore(data.trash()[0]);
    expect(ids(data.archiveItems())).toEqual(['unt']);
    expect(ids(data.lessons())).toEqual(['a', 'b']);

    await data.archive({ kind: 'unit', id: 'unt' }, false);
    expect(ids(data.unitLessons('unt'))).toEqual(['u1', 'u2']);
    expect(data.unit('unt')).toBeDefined();
  });

  it('in and out of the Trash as before, one lesson or a whole unit', () => {
    data.trashLesson('a');
    data.trashLesson('a');
    expect(asked.length).toBeLessThanOrEqual(1);
    expect(ids(data.lessons())).toEqual(['b', 'u1', 'u2']);
    data.restoreLesson('a');
    expect(data.lesson('a')).toMatchObject({ status: 'published', version: 1 });
    data.trashUnit('unt');
    expect(ids(data.lessons())).toEqual(['a', 'b']);
    data.restoreUnit('unt');
    expect(ids(data.unitLessons('unt'))).toEqual(['u1', 'u2']);
  });

  it('a copy joins the list, with its name', async () => {
    const copy = await data.copy({ kind: 'lesson', id: 'b' });
    expect(copy).toEqual({ kind: 'lesson', id: 'lsn_copy', title: 'Copy of Lesson b' });
    expect(ids(data.lessons())).toEqual(['lsn_copy', 'a', 'b', 'u1', 'u2']);
    expect(asked).toEqual([['/lessons/b/copy', { classIds: [] }]]);
  });
});

describe('The names', () => {
  it('a copy says what it is a copy of, with a number when that name is taken', () => {
    expect(copyTitle('Si Mimi', [])).toBe('Copy of Si Mimi');
    expect(copyTitle('Si Mimi', ['Copy of Si Mimi'])).toBe('Copy of Si Mimi (2)');
    expect(copyTitle('Copy of Si Mimi', ['Copy of Si Mimi', 'Copy of Si Mimi (2)'])).toBe('Copy of Si Mimi (3)');
    expect(copyTitle('Copy of Si Mimi (2)', [])).toBe('Copy of Si Mimi');
    // A number of the lesson's own stays.
    expect(copyTitle('Bilang (2)', [])).toBe('Copy of Bilang (2)');
    expect(copyTitle('', [])).toBe('');
  });

  it('a part archived on its own says which unit it is from', () => {
    const part = lesson('p', { unitId: 'unt_2', archivedAt: AT });
    const items = shelfItems([], [part], 'archivedAt', (id) => (id === 'unt_2' ? 'Ang Aso' : undefined));
    expect(items).toEqual([{ kind: 'lesson', id: 'p', title: 'Lesson p', lessons: [part], unitTitle: 'Ang Aso', since: AT }]);
  });
});

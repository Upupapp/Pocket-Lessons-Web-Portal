import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminService } from '../core/admin.service';
import { api } from '../core/api';
import { DataService, LessonOrUnit } from '../core/data.service';
import { ClassInfo, Lesson, noClass } from '../core/models';
import { Processing, ProcessOptions } from '../core/processing';
import { SendDialog } from './send-dialog';

// Made-up classes: Group A and B are the teacher's, Group C is a colleague's.
const CLASSES: ClassInfo[] = ['A', 'B', 'C'].map((x) => ({
  id: `cls_${x.toLowerCase()}`,
  name: `Group ${x}`,
  program: 'TaRL Filipino',
  level: 'Word',
  schedule: 'Mon to Fri · 1:00 PM',
  children: 12,
  mine: x !== 'C',
  canSend: x !== 'C',
}));
const processing = {
  run: async (o: ProcessOptions) => {
    await o.run?.();
    return { ok: true };
  },
} as unknown as Processing;

beforeAll(() => {
  const d = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
  d['showModal'] ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  d['close'] ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  // jsdom has no matchMedia: the pop-up closes at once, as with reduced motion.
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const lesson = (id: string, extra: Partial<Lesson> = {}): Lesson => ({
  id,
  title: `Lesson ${id}`,
  level: 'Word',
  language: 'Tagalog',
  objective: '',
  minutes: 8,
  pages: [],
  activities: [],
  status: 'draft',
  version: 1,
  assignedLevels: ['Word'],
  classIds: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...extra,
});
const live = { status: 'published' as const, publishedAt: '2026-12-01T00:00:00.000Z' };

describe('sending a lesson to another class', () => {
  let data: DataService;
  /** What went to the server, in order. */
  let asked: string[];

  beforeEach(() => {
    asked = [];
    // Stands in for the server: it answers with the lessons as they are after the change.
    vi.spyOn(api, 'put').mockImplementation(async (path: string, body?: unknown) => {
      asked.push(path);
      const [, kinds, id, action] = path.split('/');
      const lessons = action === 'classes' ? data.lessonsOf({ kind: kinds === 'units' ? 'unit' : 'lesson', id }).map((l) => ({ ...l, ...(body as object) })) : [];
      return { lessons } as never;
    });
    TestBed.configureTestingModule({
      imports: [SendDialog],
      providers: [
        { provide: Processing, useValue: processing },
        { provide: AdminService, useValue: { programs: async () => [] } },
      ],
    });
    data = TestBed.inject(DataService);
    data.classes.set(CLASSES);
  });

  async function settle(f: ComponentFixture<SendDialog>): Promise<void> {
    f.detectChanges();
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
  }
  async function open(what: LessonOrUnit) {
    const f = TestBed.createComponent(SendDialog);
    f.componentRef.setInput('what', what);
    const said: string[] = [];
    f.componentInstance.sent.subscribe(() => said.push('sent'));
    f.componentInstance.closed.subscribe(() => said.push('closed'));
    await settle(f);
    const el = f.nativeElement as HTMLElement;
    return {
      text: () => el.textContent!.replace(/\s+/g, ' '),
      ticked: () => [...el.querySelectorAll<HTMLInputElement>('pl-class-picker input')].map((i) => i.checked),
      tick: async (name: string) => {
        [...el.querySelectorAll<HTMLElement>('pl-class-picker label')].find((l) => l.textContent!.includes(name))!.querySelector('input')!.click();
        await settle(f);
      },
      go: () => el.querySelector<HTMLButtonElement>('.dlg-actions .btn-primary')!,
      press: async () => {
        el.querySelector<HTMLButtonElement>('.dlg-actions .btn-primary')!.click();
        await settle(f);
      },
      said,
    };
  }

  it('a published lesson whose class was removed goes to another one, at the same version', async () => {
    data.saveLesson(lesson('lsn_stuck', { ...live, version: 3 }));
    expect(noClass(data.lesson('lsn_stuck')!)).toBe(true);
    const d = await open({ kind: 'lesson', id: 'lsn_stuck' });
    expect(d.text()).toContain('Send to another class');
    expect(d.text()).toContain('The class it was sent to was removed');
    expect(d.ticked()).toEqual([false, false]);
    expect(d.go().disabled).toBe(true);

    await d.tick('Group B');
    expect(d.go().disabled).toBe(false);
    expect(d.go().textContent).toBe('Send');
    await d.press();
    expect(data.lesson('lsn_stuck')).toMatchObject({ status: 'published', version: 3, publishedAt: live.publishedAt, classIds: ['cls_b'] });
    expect(noClass(data.lesson('lsn_stuck')!)).toBe(false);
    await vi.waitFor(() => expect(d.said).toEqual(['sent', 'closed']));
    // The lesson as it was typed went first, then its classes.
    expect(asked).toEqual(['/lessons/lsn_stuck', '/lessons/lsn_stuck/classes']);
  });

  it('says who loses a published lesson, and keeps at least one class on it', async () => {
    // A colleague's class on it stays: it is named, and cannot be taken off here.
    data.saveLesson(lesson('lsn_live', { ...live, classIds: ['cls_a', 'cls_c'] }));
    const d = await open({ kind: 'lesson', id: 'lsn_live' });
    expect(d.text()).toContain('It stays at version 1.');
    expect(d.text()).toContain('Also sent to Group C');
    expect(d.go().disabled).toBe(true);
    await d.tick('Group A');
    expect(d.text()).toContain('Children in Group A no longer have it after their next check-in. What they finished stays.');
    expect(d.go().textContent).toBe('Save');
    await d.press();
    expect(data.lesson('lsn_live')!.classIds).toEqual(['cls_c']);

    data.saveLesson(lesson('lsn_only', { ...live, classIds: ['cls_a'] }));
    const only = await open({ kind: 'lesson', id: 'lsn_only' });
    await only.tick('Group A');
    expect(only.text()).toContain('Keep at least one class');
    expect(only.go().disabled).toBe(true);
    await only.tick('Group B');
    expect(only.go().disabled).toBe(false);
  });

  it('a draft keeps its classes for when it is published', async () => {
    data.saveLesson(lesson('lsn_draft', { classIds: ['cls_a'] }));
    const d = await open({ kind: 'lesson', id: 'lsn_draft' });
    expect(d.text()).toContain('Choose its classes');
    expect(d.text()).toContain('It is still a draft');
    await d.tick('Group A');
    expect(d.go().disabled).toBe(false);
    await d.press();
    expect(data.lesson('lsn_draft')).toMatchObject({ status: 'draft', classIds: [] });
  });

  it('a whole story unit goes together: published lessons stay published, drafts stay drafts', async () => {
    data.createUnit({ title: 'Ang Aso', level: 'Word', language: 'Tagalog' } as never, { lessons: [], checkpoint: { title: 'Check', intro: '', questions: [] } } as never);
    const unit = data.units()[0].id;
    data.saveLesson(lesson('lsn_u1', { ...live, unitId: unit, unitIndex: 0, classIds: ['cls_a'] }));
    data.saveLesson(lesson('lsn_u2', { ...live, unitId: unit, unitIndex: 1 }));
    data.saveLesson({ ...data.unitLessons(unit).at(-1)!, unitIndex: 2, classIds: ['cls_a'] });
    const d = await open({ kind: 'unit', id: unit });
    expect(d.text()).toContain('Ang Aso');
    expect(d.ticked()).toEqual([true, false]);
    // One part has no class, so it can be saved as it is: every part then goes to Group A.
    expect(d.go().disabled).toBe(false);
    await d.tick('Group B');
    await d.press();
    const after = data.unitLessons(unit);
    expect(after.map((l) => l.classIds)).toEqual([['cls_a', 'cls_b'], ['cls_a', 'cls_b'], ['cls_a', 'cls_b']]);
    expect(after.filter((l) => l.status === 'published').map((l) => l.id).sort()).toEqual(['lsn_u1', 'lsn_u2']);
  });
});

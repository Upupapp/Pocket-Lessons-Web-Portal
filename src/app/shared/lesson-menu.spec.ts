import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Confirm, ConfirmAsk } from '../core/confirm';
import { DataService, LessonOrUnit } from '../core/data.service';
import { Lesson } from '../core/models';
import { LessonActions } from './lesson-actions';
import { LessonMenu } from './lesson-menu';

const AT = '2026-12-01T00:00:00.000Z';
const lesson = (id: string, extra: Partial<Lesson> = {}): Lesson =>
  ({ id, title: `Lesson ${id}`, pages: [], activities: [], status: 'draft', version: 1, classIds: ['cls_a', 'cls_b'], createdAt: AT, updatedAt: AT, ...extra }) as unknown as Lesson;
const live = { status: 'published' as const, publishedAt: AT };

beforeAll(() => {
  // jsdom hides popovers but cannot show one, and gives the cursor only to what is shown.
  const p = HTMLElement.prototype as unknown as Record<string, unknown>;
  const turn = (newState: 'open' | 'closed') =>
    function (this: HTMLElement) {
      this.style.display = newState === 'open' ? 'block' : '';
      this.dispatchEvent(Object.assign(new Event('toggle'), { newState }));
    };
  p['showPopover'] ??= turn('open');
  p['hidePopover'] ??= turn('closed');
});

describe('The "⋯" menu of a lesson', () => {
  let data: DataService;
  let questions: ConfirmAsk[];

  beforeEach(() => {
    questions = [];
    TestBed.configureTestingModule({ imports: [LessonMenu], providers: [{ provide: Confirm, useValue: { ask: async (q: ConfirmAsk) => !!questions.push(q) } }] });
    data = TestBed.inject(DataService);
    data.classes.set(['A', 'B'].map((x) => ({ id: `cls_${x.toLowerCase()}`, name: `Group ${x}`, program: '', level: '', schedule: '', children: 3, mine: true, canSend: true })));
    data.everyLesson.set([
      lesson('draft', { classIds: [] }),
      lesson('live', live),
      lesson('changed', { publishedAt: AT }),
      lesson('off', { publishedAt: AT, unpublishedAt: AT }),
      lesson('u1', { ...live, unitId: 'unt', unitIndex: 0 }),
      lesson('u2', { unitId: 'unt', unitIndex: 1 }),
    ]);
    data.everyUnit.set([{ id: 'unt', title: 'Si Mimi', level: 'Word', language: 'Tagalog', createdAt: AT }]);
  });

  function show(what: LessonOrUnit): { f: ComponentFixture<LessonMenu>; el: HTMLElement; picked: string[] } {
    const f = TestBed.createComponent(LessonMenu);
    f.componentRef.setInput('what', what);
    const picked: string[] = [];
    f.componentInstance.pick.subscribe((p) => picked.push(p.id));
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement, picked };
  }
  const labels = (what: LessonOrUnit) => [...show(what).el.querySelectorAll('.item')].map((x) => x.textContent!.trim());

  it('offers what fits the lesson: Unpublish only while the family phones have it', () => {
    expect(labels({ kind: 'lesson', id: 'draft' })).toEqual(['Choose its classes', 'Make a copy', 'Archive', 'Move to Trash']);
    expect(labels({ kind: 'lesson', id: 'live' })).toEqual(['Send to another class', 'Unpublish', 'Make a copy', 'Archive', 'Move to Trash']);
    // Being changed: the phones keep its published version until it is published again, or unpublished.
    expect(labels({ kind: 'lesson', id: 'changed' })).toEqual(['Choose its classes', 'Unpublish', 'Make a copy', 'Archive', 'Move to Trash']);
    expect(labels({ kind: 'lesson', id: 'off' })).toEqual(['Choose its classes', 'Make a copy', 'Archive', 'Move to Trash']);
    expect(labels({ kind: 'unit', id: 'unt' })).toEqual(['Send to another class', 'Unpublish', 'Make a copy', 'Archive', 'Move to Trash']);
  });

  it('says whose menu it is, opens with the cursor on the first choice, and moves with the arrow keys', () => {
    const { f, el, picked } = show({ kind: 'lesson', id: 'live' });
    document.body.append(el);
    const btn = el.querySelector<HTMLButtonElement>('.dots')!;
    expect(btn.getAttribute('aria-label')).toBe('More for Lesson live');
    btn.click();
    f.detectChanges();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    const items = [...el.querySelectorAll<HTMLElement>('.item')];
    expect(document.activeElement).toBe(items[0]);
    const press = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    press('ArrowDown');
    expect(document.activeElement).toBe(items[1]);
    press('End');
    expect(document.activeElement).toBe(items[4]);
    press('ArrowDown');
    expect(document.activeElement).toBe(items[0]);
    items[1].click();
    f.detectChanges();
    expect(picked).toEqual(['unpublish']);
    expect(document.activeElement).toBe(btn);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    el.remove();
  });

  it('asks first, naming the classes whose phones lose it', async () => {
    const actions = TestBed.inject(LessonActions);
    const off = vi.spyOn(data, 'unpublish').mockResolvedValue();
    const away = vi.spyOn(data, 'archive').mockResolvedValue();
    await actions.unpublish({ kind: 'lesson', id: 'live' });
    expect(questions[0].detail).toBe(
      '“Lesson live” leaves the phones of the children in Group A and Group B at their next check-in and goes back to your drafts. What children finished stays. You can publish it again at any time.',
    );
    await actions.unpublish({ kind: 'unit', id: 'unt' });
    expect(questions[1].detail).toContain('The 1 published lesson of “Si Mimi” leaves the phones of the children in Group A and Group B at their next check-in and goes back to drafts.');
    expect(off).toHaveBeenCalledTimes(2);

    await actions.archive({ kind: 'lesson', id: 'draft' });
    expect(questions[2].detail).toBe('“Lesson draft” leaves your lessons list. It waits in the Archive for as long as you want. You can bring it back at any time, as a draft.');
    await actions.archive({ kind: 'unit', id: 'unt' });
    expect(questions[3].detail).toContain('“Si Mimi” and its 2 lessons leave your lessons list, and the phones of the children in Group A and Group B at their next check-in.');
    expect(away).toHaveBeenCalledTimes(2);
  });
});

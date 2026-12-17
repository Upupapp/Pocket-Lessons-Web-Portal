import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { newFormatSet } from '../../core/child-tasks';
import { Confirm } from '../../core/confirm';
import { MediaTrash } from '../../core/media-trash';
import { Activity, SetBlock, SetItem } from '../../core/models';
import { QuestionCards } from './question-cards';
import { TaskFields } from './task-fields';

const q = (over: Partial<Activity> = {}): Activity => ({ id: 'act_1', prompt: 'Ano ang kulay ng langit?', choices: ['asul', 'pula', 'berde'], answer: 0, ...over });

/** A field component whose list goes back in after every change, as the editor does it. */
function mount<T, C extends { changed: { subscribe(f: (x: T[]) => void): unknown }; removed: { subscribe(f: (x: string) => void): unknown } }>(type: Type<C>, put: (set: (key: string, v: unknown) => void, list: T[]) => void, list: T[]) {
  const dropped: string[] = [];
  const messages: string[] = [];
  vi.spyOn(TestBed.inject(MediaTrash), 'drop').mockImplementation(async (id) => void (id && dropped.push(id)));
  const f = TestBed.createComponent(type);
  let now = list;
  const set = (x: T[]) => {
    now = x;
    put((k, v) => f.componentRef.setInput(k, v), x);
    f.detectChanges();
  };
  f.componentInstance.changed.subscribe(set);
  f.componentInstance.removed.subscribe((m: string) => messages.push(m));
  set(list);
  const root = f.nativeElement as HTMLElement;
  const type_ = (el: Element, value: string) => {
    (el as HTMLInputElement).value = value;
    el.dispatchEvent(new Event('input'));
    f.detectChanges();
  };
  const click = (el: Element | null | undefined) => {
    (el as HTMLElement).click();
    f.detectChanges();
  };
  return { f, root, type: type_, click, now: () => now, dropped, messages, is: f.componentInstance };
}

const cards = (list: Activity[], more: Record<string, unknown> = {}) =>
  mount<Activity, QuestionCards>(QuestionCards, (set, x) => {
    set('questions', x);
    for (const [k, v] of Object.entries(more)) set(k, v);
  }, list);

describe('writing questions, at the end of a lesson or inside a part', () => {
  it('Multiple Select has a box to tick for every right choice, and up to six choices', () => {
    const c = cards([q()]);
    expect([...c.root.querySelectorAll('select option')].map((o) => o.textContent)).toEqual(expect.arrayContaining(['Multiple Choice', 'Multiple Select', 'True or False', 'Matching']));
    c.is.setType(c.now()[0], 0, 'multi');
    c.f.detectChanges();
    expect(c.now()[0]).toMatchObject({ kind: 'multi', answers: [0], choices: ['asul', 'pula', 'berde'] });
    expect(c.messages).toEqual(['Question 1 is now “Multiple Select”.']);
    const boxes = () => [...c.root.querySelectorAll<HTMLInputElement>('.choice input[type=checkbox]')];
    boxes()[2].click();
    boxes()[0].click();
    expect(c.now()[0]).toMatchObject({ answers: [2], answer: 2 });
    for (let i = 0; i < 3; i++) c.click([...c.root.querySelectorAll('.link')].find((b) => b.textContent!.includes('+ Add choice')));
    expect(c.now()[0].choices).toHaveLength(6);
    expect([...c.root.querySelectorAll('.link')].some((b) => b.textContent!.includes('+ Add choice'))).toBe(false);
    // With choice A gone, the right answer (C) is now B.
    c.is.removeChoice(c.now()[0], 0);
    expect(c.now()[0].answers).toEqual([1]);
  });

  it('a pair can show a picture on its right side; taken away, its file waits in the trash', () => {
    const c = cards([q({ kind: 'match', pairs: [{ left: 'aso', right: 'dog', pictureId: 'img_1', pictureBytes: 5 }, { left: 'pusa', right: 'cat' }], choices: ['dog', 'cat'] })]);
    expect(c.root.querySelectorAll('.choice .c-pic')).toHaveLength(1);
    c.click(c.root.querySelector('.choice .c-pic button'));
    expect(c.now()[0].pairs).toEqual([{ left: 'aso', right: 'dog' }, { left: 'pusa', right: 'cat' }]);
    expect(c.dropped).toEqual(['img_1']);
    expect(c.messages).toEqual(['Picture of pair 1 removed.']);
  });

  it('a hint is added on request, and an empty one goes away again', () => {
    const c = cards([q()]);
    c.click([...c.root.querySelectorAll('.link')].find((b) => b.textContent!.includes('hint')));
    const box = c.root.querySelector('.hint-box')!;
    c.type(box, 'Tumingin sa itaas.');
    expect(c.now()[0].hint).toBe('Tumingin sa itaas.');
    c.type(c.root.querySelector('.hint-box')!, ' ');
    c.root.querySelector('.hint-box')!.dispatchEvent(new Event('blur'));
    expect(c.now()[0].hint).toBeUndefined();
  });

  it('asks before a question with something in it is removed, and keeps the last one inside a part', async () => {
    const ask = vi.spyOn(TestBed.inject(Confirm), 'ask').mockResolvedValue(true);
    const c = cards([q({ audioId: 'aud_1' }), q({ id: 'act_2', prompt: '', choices: ['', ''] })], { keepOne: true });
    await c.is.remove(c.now()[1]);
    expect(ask, 'an empty question goes at once').not.toHaveBeenCalled();
    c.f.detectChanges();
    expect(c.now().map((a) => a.id)).toEqual(['act_1']);
    expect((c.root.querySelector('.icon.danger') as HTMLButtonElement).disabled).toBe(true);
    await c.is.remove(c.now()[0]);
    expect(ask.mock.lastCall![0].detail).toContain('Ano ang kulay ng langit?');
    expect(c.dropped).toEqual(['aud_1']);
  });
});

const fields = (set: SetBlock, english = false) =>
  mount<SetItem, TaskFields>(TaskFields, (put, items) => {
    put('set', { ...set, items });
    put('english', english);
  }, set.items);

describe('writing the activities a child does without right or wrong', () => {
  it('a Check-in shows its sentence with the first choice in it, and says what is missing', () => {
    const c = fields(newFormatSet('checkin', true));
    expect(c.root.querySelector('.shown')?.textContent).toContain('Today, I am feeling happy.');
    const picks = () => [...c.root.querySelectorAll<HTMLInputElement>('.pick input')];
    c.type(picks()[0], '🤩 Excited');
    expect(c.root.querySelector('.shown')?.textContent).toContain('Today, I am feeling excited.');
    for (let i = 0; i < 2; i++) c.click(c.root.querySelector('.pick .icon'));
    expect(c.now()[0].cards).toHaveLength(2);
    expect((c.root.querySelector('.pick .icon') as HTMLButtonElement).disabled).toBe(true);
    c.type(picks()[0], '');
    expect(c.root.querySelector('.item.warn .trouble')?.textContent).toContain('2 or more');
  });

  it('a Role-Play needs two people; a new line is for the one who did not speak last', () => {
    const c = fields(newFormatSet('role'));
    expect(c.root.querySelectorAll('.trouble')).toHaveLength(2);
    const who = () => [...c.root.querySelectorAll<HTMLInputElement>('.who input')];
    c.type(who()[0], 'Maya');
    c.type(who()[1], 'Leo');
    expect(c.root.querySelectorAll('.trouble')).toHaveLength(0);
    c.click(c.root.querySelector('.add'));
    expect(c.now().map((it) => it.who)).toEqual(['Maya', 'Leo', 'Maya']);
  });

  it('a removed line takes its recording along and the rest are numbered again', () => {
    const set = newFormatSet('speak');
    const c = fields({ ...set, items: [{ n: 1, prompt: 'Magandang umaga po!', answer: '', who: 'Level 1', audioId: 'aud_7' }] });
    c.click(c.root.querySelector('.add'));
    expect(c.now()[1].who).toBe('Level 2');
    c.click(c.root.querySelector('.item > .icon'));
    expect(c.now()).toEqual([{ n: 1, prompt: '', answer: '', who: 'Level 2' }]);
    expect(c.dropped).toEqual(['aud_7']);
    expect(c.messages).toEqual(['Speaking task 1 removed.']);
  });

  it('says in the lesson’s language what the child taps', () => {
    expect(fields(newFormatSet('rating', true), true).root.querySelector('.note')?.textContent).toContain('“Yes”, “Almost”, “Not yet”');
    expect(fields(newFormatSet('rating')).root.querySelector('.note')?.textContent).toContain('“Oo”, “Medyo”, “Hindi pa”');
  });
});

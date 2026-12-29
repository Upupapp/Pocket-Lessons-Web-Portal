import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newFormatSet } from '../core/child-tasks';
import { OwnEntry, SetBlock, SetItem } from '../core/models';
import { ChildTasks } from './child-tasks';

const item = (over: Partial<SetItem>): SetItem => ({ n: 1, prompt: 'Tanong', answer: '', ...over });

/** The activity on the child's phone; `tap` presses the button with these words. */
function play(block: SetBlock, more: { english?: boolean; saved?: OwnEntry[] } = {}) {
  const f = TestBed.createComponent(ChildTasks);
  const out = { own: null as OwnEntry[] | null, finished: 0, back: 0 };
  f.componentRef.setInput('block', block);
  f.componentRef.setInput('english', more.english ?? false);
  f.componentRef.setInput('saved', more.saved ?? null);
  f.componentInstance.doneIn.subscribe((e) => (out.own = e.own));
  f.componentInstance.finished.subscribe(() => out.finished++);
  f.componentInstance.back.subscribe(() => out.back++);
  f.detectChanges();
  const root = f.nativeElement as HTMLElement;
  const buttons = () => [...root.querySelectorAll('button')];
  const tap = (words: string) => {
    const b = buttons().find((x) => x.textContent!.replace(/\s+/g, ' ').trim().startsWith(words) || x.getAttribute('aria-label') === words);
    if (!b) throw new Error(`No button "${words}": ${buttons().map((x) => x.textContent!.trim()).join(' | ')}`);
    b.click();
    f.detectChanges();
  };
  const cta = () => root.querySelector<HTMLButtonElement>('.foot .cta, .sheet .cta')!;
  const text = () => root.textContent!.replace(/\s+/g, ' ');
  return { f, root, tap, cta, text, out, is: f.componentInstance };
}

describe('a Check-in', () => {
  it('waits for a choice, shows it in the teacher’s sentence, and goes straight on', () => {
    const p = play(newFormatSet('checkin'));
    expect(p.cta().disabled).toBe(true);
    expect([...p.root.querySelectorAll('.faces i')].map((x) => x.textContent)).toEqual(['😀', '🙂', '😴', '😢']);
    p.tap('😴Inaantok');
    expect(p.text()).toContain('Ngayon, ako ay inaantok.');
    p.tap('😀Masaya');
    expect(p.text()).toContain('Ngayon, ako ay masaya.');
    p.tap('TULOY');
    expect(p.out).toMatchObject({ finished: 1, own: [{ t: '😀 Masaya', k: 'pick', q: 'Kumusta ka ngayong araw?' }] });
    expect(p.root.querySelector('.sheet')).toBeNull();
  });

  it('shows words alone under each other, asks one question after another, and opens again as the child left it', () => {
    const set = { ...newFormatSet('checkin', true), items: [item({ prompt: 'Ready?', cards: ['Ready na!', 'Give me a minute'] }), item({ n: 2, prompt: 'Comfortable?', cards: ['Yes', 'No'] })] };
    const p = play(set, { english: true });
    expect(p.root.querySelector('.faces.plain')).not.toBeNull();
    p.tap('Ready na!');
    p.tap('CONTINUE');
    expect(p.text()).toContain('2/2');
    p.tap('Balik');
    expect(p.text()).toContain('Ready?');
    expect(p.out.back).toBe(0);
    const again = play(set, { english: true, saved: [{ t: 'Ready na!', k: 'pick', q: 'Ready?' }, { t: 'No', k: 'pick', q: 'Comfortable?' }] });
    expect(again.root.querySelector('.faces .on')?.textContent).toContain('No');
    again.tap('Yes');
    again.tap('CONTINUE');
    expect(again.out.own!.map((e) => e.t)).toEqual(['Ready na!', 'Yes']);
  });
});

describe('a Self-Rating', () => {
  const set = { ...newFormatSet('rating', true), items: [item({ prompt: 'I can introduce a person.' }), item({ n: 2, prompt: 'I can describe hair.' })] };

  it('takes an answer for every statement; after "Not yet" it suggests doing the part again', () => {
    const p = play(set, { english: true });
    const rate = (i: number, w: string) => {
      [...p.root.querySelectorAll('.rate')[i].querySelectorAll('button')].find((b) => b.textContent!.trim() === w)!.click();
      p.f.detectChanges();
    };
    rate(0, 'Yes');
    expect(p.cta().disabled).toBe(true);
    rate(1, 'Not yet');
    p.tap('DONE!');
    expect(p.out.own).toEqual([{ t: 'Yes', k: 'rate', q: 'I can introduce a person.' }, { t: 'Not yet', k: 'rate', q: 'I can describe hair.' }]);
    expect(p.root.querySelector('.sheet')?.textContent).toContain('Go back to the part you cannot do yet');
  });
});

describe('an Open-Ended Question', () => {
  const set = { ...newFormatSet('typed'), items: [item({ prompt: 'Ano ang natutunan mo?', text: '“Natutunan ko na ____.”', answer: 'Natutunan ko na mahalaga ang tumulong.' })] };

  it('begins the sentence to complete, and shows the sample answer after', () => {
    const p = play(set);
    expect(p.root.querySelector('.ans')?.textContent).toBe('Natutunan ko na ');
    expect(p.cta().disabled, 'the sentence is not finished yet').toBe(true);
    for (const k of ['m', 'a', 'h', 'a', 'l']) p.tap(k);
    expect(p.text(), 'not before the child has answered').not.toContain('mahalaga ang tumulong');
    p.tap('SAGUTIN');
    expect(p.text()).toContain('Natutunan ko na mahal');
    expect(p.text()).toContain('Isang magandang sagot');
    p.tap('TAPOS NA!');
    expect(p.out.own).toEqual([{ t: 'Natutunan ko na mahal', k: 'sentence', q: 'Ano ang natutunan mo?' }]);
    expect(p.root.querySelector('.sheet')?.textContent).toContain('Mababasa ni Teacher');
  });

  it('has numbers, and a capital at the start of every sentence', () => {
    const p = play({ ...set, items: [item({ prompt: 'Ilan?' })] });
    p.tap('A');
    p.tap('y');
    p.tap('.');
    p.tap('Espasyo');
    p.tap('Mga numero');
    p.tap('1');
    p.tap('0');
    expect(p.is.typed()).toBe('Ay. 10');
  });

  it('can be said aloud instead', () => {
    const p = play({ ...set, items: [item({ prompt: 'Ano ang natutunan mo?' })] });
    p.tap('Sabihin');
    p.tap('I-RECORD');
    p.tap('IHINTO');
    p.tap('Malinaw kong nasabi');
    expect(p.out.own).toEqual([{ t: 'Sinabi nang malakas', k: 'say', q: 'Ano ang natutunan mo?' }]);
  });
});

describe('a Speaking Task', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('starts at any level; after the recording the child says it was clear, or tries again', () => {
    const set = { ...newFormatSet('speak', true), items: [1, 2, 3].map((n) => item({ n, who: `Level ${n}`, prompt: `Line ${n}` })) };
    const p = play(set, { english: true });
    p.tap('Level 2');
    expect(p.root.querySelector('.story')?.textContent).toContain('Line 2');
    p.tap('RECORD');
    vi.advanceTimersByTime(3000);
    p.f.detectChanges();
    expect(p.root.querySelector('.take')?.textContent).toContain('0:03');
    p.tap('STOP');
    p.tap('Try again');
    expect(p.root.querySelector('.mic')).not.toBeNull();
    p.tap('RECORD');
    p.tap('STOP');
    p.tap('I said it clearly');
    expect(p.root.querySelector('.story')?.textContent, 'on to the next level').toContain('Line 3');
    expect(p.out.own).toBeNull();
    p.tap('RECORD');
    p.tap('STOP');
    p.tap('I said it clearly');
    expect(p.out.own).toEqual([{ t: 'I said it clearly', k: 'say', q: 'Level 2: Line 2' }, { t: 'I said it clearly', k: 'say', q: 'Level 3: Line 3' }]);
  });
});

describe('a line the teacher has not recorded', () => {
  const note = (p: ReturnType<typeof play>) => p.root.querySelector('pl-voice-note')?.textContent?.trim() ?? null;

  it('a Speaking Task has a note in place of Listen first, on that level only', () => {
    const p = play({ ...newFormatSet('speak', true), items: [item({ who: 'Level 1', audioId: 'aud_1' }), item({ n: 2, who: 'Level 2' })] }, { english: true });
    const listen = () => !!p.root.querySelector('.story .lis');
    expect([listen(), note(p)]).toEqual([true, null]);
    p.tap('Level 2');
    expect(listen()).toBe(false);
    expect(note(p)).toBe('The app has no voice recording for this yet. Please read the text on the screen for now.');
    p.f.componentRef.setInput('noSound', true);
    p.f.detectChanges();
    expect(note(p)).toBe('This part has no voice recording. Please read the text on the screen.');
  });

  it('a Role-Play has it before the child chooses who to be', () => {
    const p = play({ ...newFormatSet('role'), items: [item({ who: 'Maya' }), item({ n: 2, who: 'Leo' })] });
    expect(note(p)).toContain('Wala pang naka-record na boses');
    p.tap('TULOY');
    expect(note(p)).toBeNull();
    // Nobody recorded the others' lines, so the phone does not promise to say them.
    expect(p.root.textContent).toContain('Pumili ng isa. Basahin ang sinasabi ng iba.');
  });
});

describe('a Role-Play', () => {
  it('is heard whole, then the child chooses who to be and says those lines', () => {
    const set = { ...newFormatSet('role', true), items: [item({ who: 'Maya', prompt: 'Hey Leo!' }), item({ n: 2, who: 'Leo', prompt: 'Oh, hey Maya!' }), item({ n: 3, who: 'maya', prompt: 'See you!' })] };
    const p = play(set, { english: true });
    expect(p.root.querySelectorAll('.line')).toHaveLength(3);
    p.tap('CONTINUE');
    expect(p.cta().disabled).toBe(true);
    expect([...p.root.querySelectorAll('.people button')].map((b) => b.textContent!.trim())).toEqual(['MMaya', 'LLeo']);
    p.tap('LLeo');
    p.tap('START');
    expect(p.text()).toContain('Read what Maya says.');
    p.tap('CONTINUE');
    expect(p.text()).toContain('Your turn!');
    expect(p.root.querySelector('.line.me')?.textContent).toContain('You · Leo');
    p.tap('I SAID IT');
    expect(p.root.querySelectorAll('.line')).toHaveLength(3);
    p.tap('CONTINUE');
    p.tap('I said it clearly');
    expect(p.out.own).toEqual([{ t: 'I said it clearly', k: 'say', q: 'As Leo' }]);
    p.tap('CONTINUE');
    expect(p.out.finished).toBe(1);
  });
});

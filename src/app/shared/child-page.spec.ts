import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetBlock } from '../core/models';
import { ChildSet } from './child-page';
import { MomentPlan, momentFrame } from './guide-moment';

// A made-up activity (not from any real worksheet), played in the preview as the child plays it on the phone.
const ootd: SetBlock = {
  type: 'set',
  title: '#OOTD',
  instruction: 'Write the number in words:',
  answer: 'words',
  items: [
    { n: 1, prompt: '560', answer: 'five hundred sixty', accept: ['five hundred and sixty'] },
    { n: 2, prompt: '24', answer: 'twenty-four' },
  ],
  cheer: 'Kaya mo ito!',
  praise: 'Mahusay!',
};

describe('the child activity in the teacher preview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [ChildSet] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function mount(block: SetBlock): ComponentFixture<ChildSet> {
    const f = TestBed.createComponent(ChildSet);
    f.componentRef.setInput('block', block);
    f.detectChanges();
    return f;
  }
  const text = (f: ComponentFixture<ChildSet>) => (f.nativeElement as HTMLElement).textContent ?? '';
  /** Presses the first button with this text (or name, for a key drawn as a picture) that can be pressed. After SURIIN
   * the guide has its moment (the longest is 1.5 s), then the sheet shows. */
  function press(f: ComponentFixture<ChildSet>, label: string, wait = true): void {
    const b = [...(f.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (x) => (x.textContent?.trim() === label || x.getAttribute('aria-label') === label) && !x.disabled,
    );
    if (!b) throw new Error(`No button "${label}"`);
    b.click();
    f.detectChanges();
    if (label === 'SURIIN' && wait) {
      vi.advanceTimersByTime(1600);
      f.detectChanges();
    }
  }

  it('opens on the word of encouragement, then shows the questions', () => {
    const f = mount(ootd);
    expect(text(f)).toContain('Kaya mo ito!');
    expect(text(f)).toContain('2 tanong');
    press(f, 'SIMULAN');
    expect(text(f)).not.toContain('Kaya mo ito!');
    expect((f.nativeElement as HTMLElement).querySelector('.item .q')?.textContent).toBe('560');
  });

  it('an activity without one starts on its first question', () => {
    const f = mount({ ...ootd, cheer: undefined });
    expect(text(f)).not.toContain('SIMULAN');
    expect((f.nativeElement as HTMLElement).querySelector('.item .q')?.textContent).toBe('560');
  });

  it('the Type pad opens on the side that fits the key and switches both ways', () => {
    const f = mount({ ...ootd, answer: 'number', cheer: undefined, items: [{ n: 1, prompt: '100', answer: 'one hundred' }, { n: 2, prompt: 'twenty-four', answer: '24' }] });
    const has = (k: string) => [...(f.nativeElement as HTMLElement).querySelectorAll('.keys button')].some((b) => b.textContent?.trim() === k);
    const answered: boolean[] = [];
    f.componentInstance.answered.subscribe((e) => answered.push(e.right));
    // Item 1: the key is words, so the letters show first.
    expect(has('A') && !has('1')).toBe(true);
    const el = f.nativeElement as HTMLElement;
    for (const k of ['O', 'N', 'E', 'Space', 'Space']) press(f, k);
    // A space shows at once: a marked gap, with the caret after it (where the next word starts).
    expect(el.querySelector('.disp .sr')?.textContent).toBe('ONE ');
    expect(el.querySelectorAll('.disp .s.trail').length).toBe(1);
    expect(el.querySelector('.disp .w:last-child')?.children.length).toBe(1);
    expect(el.querySelector('.disp .w:last-child .caret')).not.toBeNull();
    for (const k of ['H', 'U', 'N', 'D', 'R', 'E', 'D', 'S']) press(f, k);
    expect(el.querySelector('.disp .s.trail')).toBeNull();
    // An erased letter fades where it was, then is gone.
    press(f, 'Erase');
    expect(el.querySelector('.disp .gone')?.textContent).toBe('S');
    vi.advanceTimersByTime(300);
    f.detectChanges();
    expect(el.querySelector('.disp .gone')).toBeNull();
    expect(el.querySelector('.disp .sr')?.textContent).toBe('ONE HUNDRED');
    expect([...el.querySelectorAll('.disp .w')].map((w) => w.querySelectorAll('.c').length)).toEqual([3, 7]);
    press(f, 'SURIIN');
    press(f, 'TULOY');
    // Item 2: the key is a number, so the numbers show first; ABC and 123 switch sides.
    expect(has('1') && !has('A')).toBe(true);
    press(f, 'ABC');
    expect(has('A')).toBe(true);
    press(f, '123');
    press(f, '2');
    press(f, '4');
    press(f, 'SURIIN');
    expect(answered).toEqual([true, true]);
  });

  it('the Type pad types small letters or capitals at any time, checked the same', () => {
    const f = mount({ ...ootd, answer: 'number', cheer: undefined, items: [{ n: 1, prompt: '100', answer: 'one hundred' }] });
    const el = f.nativeElement as HTMLElement;
    const answered: boolean[] = [];
    f.componentInstance.answered.subscribe((e) => answered.push(e.right));
    press(f, 'Capital letters');
    expect(el.querySelector('[aria-label="Capital letters"]')?.getAttribute('aria-pressed')).toBe('false');
    for (const k of ['o', 'n', 'e', 'Space']) press(f, k);
    press(f, 'Capital letters');
    for (const k of ['H', 'U', 'N', 'D', 'R', 'E', 'D']) press(f, k);
    expect(el.querySelector('.disp .sr')?.textContent).toBe('one HUNDRED');
    press(f, 'SURIIN');
    expect(answered).toEqual([true]);
  });

  it('Hear and Find: a number nobody recorded has a note above its words', () => {
    const hear: SetBlock = { type: 'set', kind: 'hear', title: 'Hanapin', instruction: 'Makinig.', answer: 'choice', items: [{ n: 1, prompt: 'lima', answer: '5', choices: ['3', '7'] }] };
    const f = mount(hear);
    const note = () => (f.nativeElement as HTMLElement).querySelector('.hear pl-voice-note')?.textContent?.trim() ?? null;
    expect(note()).toContain('Wala pang naka-record na boses');
    expect(text(f)).toContain('lima');
    f.componentRef.setInput('block', { ...hear, items: [{ ...hear.items[0], audioId: 'aud_1' }] });
    f.detectChanges();
    expect(note()).toBeNull();
    expect(text(f)).toContain('Boses ni Teacher');
  });

  it('BURA takes back the last word', () => {
    const f = mount(ootd);
    press(f, 'SIMULAN');
    press(f, 'five');
    press(f, 'hundred');
    press(f, '⌫ BURA');
    const slot = [...(f.nativeElement as HTMLElement).querySelectorAll('.slot .tile')].map((b) => b.textContent?.trim());
    expect(slot).toEqual(['five']);
  });

  it('reports each settled item, for the lesson end screen', () => {
    const f = mount({ ...ootd, cheer: undefined });
    const seen: { n: number; right: boolean; firstTry: boolean }[] = [];
    f.componentInstance.answered.subscribe((e) => seen.push(e));
    for (const w of ['five', 'hundred', 'sixty']) press(f, w);
    press(f, 'SURIIN');
    press(f, 'TULOY');
    press(f, 'five');
    press(f, 'SURIIN');
    expect(seen).toEqual([{ n: 1, right: true, firstTry: true }]);
    press(f, 'SUBUKAN ULIT');
    press(f, 'sixty');
    press(f, 'SURIIN');
    expect(seen).toEqual([
      { n: 1, right: true, firstTry: true },
      { n: 2, right: false, firstTry: false },
    ]);
  });

  it('the checked paper shows what the child gave for a missed item', () => {
    const f = mount(ootd);
    press(f, 'SIMULAN');
    for (const w of ['five', 'hundred', 'sixty']) press(f, w);
    press(f, 'SURIIN');
    expect(text(f)).toContain('✓ Mahusay!');
    press(f, 'TULOY');
    press(f, 'five');
    press(f, 'SURIIN');
    expect(text(f)).toContain('Halos na! Subukan ulit.');
    press(f, 'SUBUKAN ULIT');
    press(f, 'sixty');
    press(f, 'SURIIN');
    expect(text(f)).toContain('Ang tamang sagot:');
    press(f, 'TULOY');
    expect(text(f)).toContain('1 sa 2 tama!');
    expect(text(f)).toContain('Sagot mo: sixty');
  });
  // A made-up Take-Away Stories activity: nine birds, three fly away; then six mangoes, two are eaten.
  const birds: SetBlock = {
    type: 'set',
    kind: 'takeaway',
    title: 'Kuwento ng Pagbawas',
    instruction: 'Basahin ang kuwento. Ilan ang natira?',
    answer: 'number',
    items: [
      { n: 1, prompt: 'May 9 na ibon. Lumipad ang 3.', answer: '6', total: 9, take: 3, icon: 'bird' },
      { n: 2, prompt: 'May 6 na mangga. Kinain ang 2.', answer: '4', total: 6, take: 2, icon: 'mango' },
    ],
  };
  const all = (f: ComponentFixture<ChildSet>, sel: string) => [...(f.nativeElement as HTMLElement).querySelectorAll(sel)];

  it('Take-Away Stories: the story, then the birds on one branch, those that leave keeping a faint outline', () => {
    const f = mount(birds);
    const story = all(f, '.story')[0];
    const scene = all(f, 'pl-takeaway-scene')[0];
    expect(story.compareDocumentPosition(scene) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(all(f, '.row').length).toBe(1);
    expect(all(f, '.slot').length).toBe(9);
    expect(all(f, '.ghost').length).toBe(3);
    expect(all(f, '.o.away.fly').length).toBe(3);
    expect(all(f, '.shelf').length).toBe(1);
    expect(all(f, '.minus').length + all(f, '.count').length).toBe(0);
    expect(text(f)).toContain('Ulitin');
  });

  it('Take-Away Stories: a wrong first answer tells the story again, slowly, counted; the next question starts fresh', () => {
    const f = mount(birds);
    press(f, '5');
    press(f, 'SURIIN');
    f.detectChanges();
    expect(all(f, '.ta.slow').length).toBe(1);
    expect(all(f, '.minus').map((m) => m.textContent?.trim())).toEqual(['−1', '−2', '−3']);
    expect(all(f, '.count').map((c) => c.textContent?.trim())).toEqual(['1', '2', '3', '4', '5', '6']);
    press(f, 'SUBUKAN ULIT');
    press(f, '6');
    press(f, 'SURIIN');
    f.detectChanges();
    expect(all(f, '.count').length).toBe(6);
    press(f, 'TULOY');
    f.detectChanges();
    expect(all(f, '.ta.slow').length).toBe(0);
    expect(all(f, '.count').length).toBe(0);
    expect(all(f, '.slot').length).toBe(6);
    expect(all(f, '.o.away.fly').length).toBe(0);
    expect(all(f, '.o.away').length).toBe(2);
  });

  it('Take-Away Stories: a click on the picture plays the story again', () => {
    const f = mount(birds);
    const before = all(f, '.ta')[0] as HTMLElement;
    before.click();
    f.detectChanges();
    const after = all(f, '.ta')[0];
    expect(after).not.toBe(before);
    expect(all(f, '.slot').length).toBe(9);
  });

  // A made-up Before, After, Between activity with three questions (choices), for the guide's moment.
  const between: SetBlock = {
    type: 'set',
    kind: 'between',
    title: 'Bago, Pagkatapos, Pagitan',
    instruction: 'Hanapin ang nawawalang numero.',
    answer: 'choice',
    items: [
      { n: 1, prompt: 'Anong numero ang nasa pagitan ng 5 at 7?', answer: '6', ask: 'between', choices: ['4', '6', '8'] },
      { n: 2, prompt: 'Anong numero ang bago sa 16?', answer: '15', ask: 'before', choices: ['13', '15', '17'] },
      { n: 3, prompt: 'Anong numero ang pagkatapos ng 19?', answer: '20', ask: 'after', choices: ['18', '20', '22'] },
    ],
  };
  const flyingPose = (f: ComponentFixture<ChildSet>) => (f.nativeElement as HTMLElement).querySelector('pl-guide-moment .guide')?.getAttribute('data-pose') ?? null;
  const homePose = (f: ComponentFixture<ChildSet>) => (f.nativeElement as HTMLElement).querySelector('.head pl-guide img')?.getAttribute('src');

  it('SURIIN: the guide has its moment first; SURIIN again and other taps wait; then the sheet shows', () => {
    const f = mount(birds);
    const seen: unknown[] = [];
    f.componentInstance.answered.subscribe((e) => seen.push(e));
    press(f, '5');
    press(f, 'SURIIN', false);
    expect(flyingPose(f)).toBe('encourage');
    expect(text(f)).not.toContain('Halos na!');
    expect(all(f, '.foot.wait').length).toBe(1);
    expect((f.nativeElement as HTMLElement).querySelector('.head pl-guide')?.getAttribute('style')).toContain('hidden');
    expect(all(f, '.ta.slow').length).toBe(0);
    // Pressed again and again while the guide encourages: still the first try, and the answer stays.
    press(f, 'SURIIN', false);
    press(f, 'SURIIN', false);
    press(f, '6');
    expect(f.componentInstance.tries()).toBe(1);
    expect(f.componentInstance.typed()).toBe('5');
    vi.advanceTimersByTime(700);
    f.detectChanges();
    expect(flyingPose(f)).toBeNull();
    expect(text(f)).toContain('Halos na! Subukan ulit.');
    expect(text(f)).not.toContain('Ang tamang sagot:');
    expect(all(f, '.ta.slow').length).toBe(1);
    expect(seen).toEqual([]);
  });

  it('a right answer: the guide cheers, then the sheet; three right first tries in a row celebrate bigger', () => {
    const f = mount(between);
    const poses: (string | null)[] = [];
    for (const right of ['6', '15', '20']) {
      press(f, right);
      press(f, 'SURIIN', false);
      poses.push(flyingPose(f));
      expect(text(f)).not.toContain('Tama ang sagot mo.');
      vi.advanceTimersByTime(1600);
      f.detectChanges();
      expect(text(f)).toContain('Tama ang sagot mo.');
      if (right !== '20') press(f, 'TULOY');
    }
    expect(poses).toEqual(['cheer', 'cheer', 'celebrate']);
    expect(homePose(f)).toBe('guide/celebrate.webp');
  });

  it('with reduced motion the guide does not fly, and the sheet still waits as long', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const f = mount(between);
    press(f, '6');
    press(f, 'SURIIN', false);
    expect(all(f, 'pl-guide-moment').length).toBe(0);
    expect(homePose(f)).toBe('guide/cheer.webp');
    expect(text(f)).not.toContain('Tama ang sagot mo.');
    vi.advanceTimersByTime(1050);
    f.detectChanges();
    expect(text(f)).toContain('Tama ang sagot mo.');
  });

  it('BALIK, and coming back: the activity goes on at the next question, or opens on its checked paper when done', () => {
    const f = TestBed.createComponent(ChildSet);
    f.componentRef.setInput('block', between);
    f.componentRef.setInput('canBack', true);
    f.componentRef.setInput('saved', { at: 0, tries: 1, results: [{ right: true, firstTry: true }], done: false });
    f.detectChanges();
    expect(text(f)).toContain('Anong numero ang bago sa 16?');
    let backs = 0;
    f.componentInstance.back.subscribe(() => backs++);
    (f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.foot .back')!.click();
    expect(backs).toBe(1);

    const done = TestBed.createComponent(ChildSet);
    done.componentRef.setInput('block', between);
    done.componentRef.setInput('saved', {
      at: 2,
      tries: 2,
      results: [{ right: true, firstTry: true }, { right: true, firstTry: false }, { right: false, firstTry: false, given: '18' }],
      done: true,
    });
    done.detectChanges();
    expect(text(done)).toContain('2 sa 3 tama!');
    expect(text(done)).toContain('Sagot mo: 18');
    expect(text(done)).not.toContain('SURIIN');
    expect((done.nativeElement as HTMLElement).querySelector('.back')).toBeNull();
  });

  it('a number of the child’s own stands in the list at the end, not the teacher’s example', () => {
    const f = mount({
      type: 'set',
      kind: 'diary',
      title: 'Number Diary',
      instruction: '',
      answer: 'number',
      items: [{ n: 1, prompt: 'Ang paborito kong numero ay 15. Ikaw?', answer: '15', ask: 'own' }],
    });
    // The first of the two pages: the tens.
    press(f, 'Susunod na pahina');
    press(f, 'SURIIN');
    expect((f.nativeElement as HTMLElement).querySelector('.card.ask')?.textContent).toContain('ay 10');
    press(f, 'TULOY');
    expect((f.nativeElement as HTMLElement).querySelector('.sheetlist .a')?.textContent?.trim()).toBe('10');
    expect(text(f)).not.toContain('Sagot mo');
  });

  it('each step is reported, for the lesson to keep', () => {
    const f = mount(between);
    const seen: { at: number; done: boolean }[] = [];
    f.componentInstance.progress.subscribe((p) => seen.push({ at: p.at, done: p.done }));
    press(f, '6');
    press(f, 'SURIIN');
    press(f, 'TULOY');
    expect(seen).toEqual([
      { at: 0, done: false },
      { at: 1, done: false },
    ]);
  });

  it('the moment’s path, as on the phone: the middle of the screen, beside the question, or where it stands', () => {
    const plan: MomentPlan = {
      kind: 'right',
      from: 'think',
      to: 'cheer',
      move: 'hop',
      seed: 1,
      pic: { x: 300, y: 20, w: 47.56, h: 58 },
      middle: { x: 180, y: 380 },
      screenH: 738,
      unit: 1,
      seen: true,
    };
    const home = { x: 300 + 47.56 / 2, y: 49 };
    const start = momentFrame(plan, 0);
    expect(start.x).toBeCloseTo(home.x);
    expect(start.y).toBeCloseTo(home.y);
    expect(start.k).toBeCloseTo(1);
    const mid = momentFrame(plan, 0.28);
    expect(mid.x).toBeCloseTo(180);
    expect(mid.y).toBeCloseTo(380);
    expect(mid.k * 58).toBeGreaterThan(150);
    expect(momentFrame(plan, 0.5).glow).toBe(1);
    const end = momentFrame(plan, 1);
    expect(end.x).toBeCloseTo(home.x);
    expect(end.k).toBeCloseTo(1);
    expect(momentFrame({ ...plan, kind: 'streak', to: 'celebrate' }, 0.5).k).toBeGreaterThan(momentFrame(plan, 0.5).k * 1.15);
    const out = momentFrame({ ...plan, kind: 'retry', to: 'encourage' }, 0.5);
    expect(out.k).toBeCloseTo(1.5);
    expect(out.y + (58 * out.k) / 2).toBeCloseTo(78);
    expect(out.x).toBeLessThan(home.x - 20);
    const stay = momentFrame({ ...plan, kind: 'reveal', to: 'comfort' }, 0.5);
    expect(stay.x).toBeCloseTo(home.x);
    expect(stay.y + (58 * stay.k) / 2).toBeCloseTo(78);
    expect(momentFrame({ ...plan, seen: false }, 0).alpha).toBe(0);
  });
});

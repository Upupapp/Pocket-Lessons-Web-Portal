import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Block, LessonPage } from '../core/models';
import { BlockRun, ChildPage, PartTodo } from './child-page';

// Made-up lists (not from any real lesson), tapped in the preview as the child taps them on the phone.
const page = (...blocks: Block[]): LessonPage => ({ id: 'pg_x', text: '', section: 'Kwentalakayan', blocks });

describe('the lists on a lesson page answer the child’s taps (as on the phone)', () => {
  let progress: { block: number; run: BlockRun }[];
  beforeEach(() => {
    vi.useFakeTimers();
    progress = [];
    TestBed.configureTestingModule({ imports: [ChildPage, PartTodo] });
  });
  afterEach(() => vi.useRealTimers());

  function mount(p: LessonPage, saved: Record<number, BlockRun> = {}): ComponentFixture<ChildPage> {
    const f = TestBed.createComponent(ChildPage);
    f.componentRef.setInput('page', p);
    f.componentRef.setInput('saved', saved);
    f.componentInstance.progress.subscribe((e) => progress.push(e));
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const all = (f: ComponentFixture<unknown>, sel: string) => [...el(f).querySelectorAll<HTMLElement>(sel)];
  const click = (f: ComponentFixture<unknown>, node: HTMLElement) => {
    node.click();
    f.detectChanges();
  };
  const hints = (f: ComponentFixture<unknown>) => el(f).querySelectorAll('pl-tap-hint').length;

  it('To-Do List: its heading, then a tap ticks a line, another unticks it; "Pindutin" shows on the first line until the first tap', () => {
    const f = mount(page({ type: 'route', title: 'Mga Gagawin Ngayon', items: ['Magic Word', 'Bata Break', 'Kwentalakayan'] }));
    expect(el(f).querySelector('.ttl')?.textContent?.trim()).toBe('Mga Gagawin Ngayon');
    const lines = () => all(f, '.ln');
    expect(lines().map((l) => l.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    expect(lines()[0].querySelector('pl-tap-hint')).not.toBeNull();
    click(f, lines()[1]);
    expect(lines()[1].getAttribute('aria-checked')).toBe('true');
    expect(hints(f)).toBe(0);
    expect(progress.at(-1)).toEqual({ block: 0, run: { done: [1], turned: [], at: -1, touched: true } });
    click(f, lines()[1]);
    expect(lines()[1].getAttribute('aria-checked')).toBe('false');
  });

  it('an English lesson says its small words in English', () => {
    const f = mount(page({ type: 'route', items: ['Magic Word', 'Bata Break'] }, { type: 'steps', items: [{ text: 'One' }, { text: 'Two' }] }));
    const words = () => el(f).textContent!.replace(/\s+/g, ' ');
    expect(words()).toContain('Pindutin');
    expect(words()).toContain('◀ BalikHakbang 1 ng 2Susunod ▶');
    f.componentRef.setInput('english', true);
    f.detectChanges();
    expect(words()).toContain('Tap');
    expect(words()).toContain('◀ BackStep 1 of 2Next ▶');
    expect(words()).not.toContain('Pindutin');
  });

  it('Word Cards: a tap turns the card to its meaning and back; an opened card gets a tick; both sides are read out', () => {
    const f = mount(page({ type: 'terms', title: 'Mga Salita', items: [{ term: 'Coin', meaning: 'A small round piece of money.', example: '₱5' }, { term: 'Amount', meaning: 'How much in all.' }] }));
    const cards = () => all(f, '.wc');
    expect(cards()[0].getAttribute('aria-label')).toBe('Coin. A small round piece of money. ₱5');
    expect(cards()[0].querySelector('pl-tap-hint')).not.toBeNull();
    click(f, cards()[0]);
    expect(cards()[0].classList.contains('turned')).toBe(true);
    expect(hints(f)).toBe(0);
    click(f, cards()[0]);
    expect(cards()[0].classList.contains('turned')).toBe(false);
    expect(cards()[0].querySelector('.front .tk'), 'opened before: a tick').not.toBeNull();
    expect(cards()[1].querySelector('.front .tk')).toBeNull();
    expect(cards()[1].querySelector('.front .turn'), 'not opened yet: the turn arrows').not.toBeNull();
  });

  it('Key Points: the lit point is the next to read; a tap ticks it and the light moves on', () => {
    const f = mount(page({ type: 'bullets', items: ['One.', 'Two.', 'Three.'] }));
    const on = () => all(f, '.point').findIndex((p) => p.classList.contains('on'));
    expect(on()).toBe(0);
    click(f, all(f, '.point')[0]);
    expect(all(f, '.point')[0].getAttribute('aria-checked')).toBe('true');
    expect(on()).toBe(1);
    click(f, all(f, '.point')[2]);
    expect(on(), 'the light stays on the first one not read').toBe(1);
    click(f, all(f, '.point')[1]);
    expect(on(), 'all read: none lit').toBe(-1);
  });

  it('Step-by-Step: a circle opens its step, a swipe goes on, Balik goes back; seen steps have a tick', () => {
    const f = mount(page({ type: 'steps', items: [{ text: 'Sort.' }, { text: 'Count.' }, { text: 'Add.' }, { text: 'Say it.' }] }));
    const text = () => el(f).textContent ?? '';
    expect(text()).toContain('Hakbang 1 ng 4');
    click(f, all(f, '.path b')[2]);
    expect(text()).toContain('Hakbang 3 ng 4');
    expect(all(f, '.path b').map((b) => b.textContent?.trim())).toEqual(['✓', '2', '3', '4']);
    const step = el(f).querySelector<HTMLElement>('.step')!;
    step.dispatchEvent(new PointerEvent('pointerdown', { clientX: 200 }));
    step.dispatchEvent(new PointerEvent('pointerup', { clientX: 120 }));
    f.detectChanges();
    expect(text()).toContain('Hakbang 4 ng 4');
    click(f, all(f, '.nav button').find((b) => b.textContent?.includes('Balik'))!);
    expect(text()).toContain('Hakbang 3 ng 4');
    expect(progress.at(-1)?.run.at).toBe(2);
  });

  it('Number Cards: none is lit at first; a tap lights one', () => {
    const f = mount(page({ type: 'numbers', title: 'Tens', items: [{ n: '10', word: 'ten' }, { n: '20', word: 'twenty' }, { n: '30', word: 'thirty' }] }));
    const lit = () => all(f, '.nc').map((c) => c.classList.contains('on'));
    expect(lit()).toEqual([false, false, false]);
    expect(hints(f)).toBe(1);
    click(f, all(f, '.nc')[1]);
    expect(lit()).toEqual([false, true, false]);
    expect(all(f, '.nc')[1].getAttribute('aria-pressed')).toBe('true');
    expect(hints(f)).toBe(0);
  });

  it('Worked Examples: the first is the model; the others show their answer when tapped', () => {
    const f = mount(page({ type: 'examples', items: [{ n: '15', word: 'fifteen' }, { n: '28', word: 'twenty-eight' }, { n: '105', word: 'one hundred five' }] }));
    const text = () => el(f).textContent ?? '';
    expect(text()).toContain('fifteen');
    expect(text()).not.toContain('twenty-eight');
    expect(all(f, '.ex-row').length).toBe(2);
    expect(all(f, '.ex-row')[0].querySelector('pl-tap-hint')).not.toBeNull();
    click(f, all(f, '.ex-row')[0]);
    expect(text()).toContain('twenty-eight');
    expect(all(f, '.ex-row').length).toBe(1);
    expect(hints(f)).toBe(0);
  });

  it('what the child did comes back with the page (BALIK, then TULOY)', () => {
    const f = mount(page({ type: 'route', items: ['Magic Word', 'Bata Break'] }, { type: 'terms', items: [{ term: 'Coin', meaning: 'Money' }] }), {
      0: { done: [1], turned: [], at: -1, touched: true },
      1: { done: [0], turned: [0], at: -1, touched: true },
    });
    expect(all(f, '.ln').map((l) => l.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    expect(all(f, '.wc')[0].classList.contains('turned')).toBe(true);
    expect(hints(f)).toBe(0);
  });

  it('the To-Do List on a part card: the part just finished is lit with "Pindutin" until it is ticked', () => {
    const f = TestBed.createComponent(PartTodo);
    f.componentRef.setInput('lines', ['Magic Word', 'Bata Break', 'Kwentalakayan']);
    f.componentRef.setInput('ready', [0]);
    f.componentRef.setInput('now', [1]);
    const ticks: number[] = [];
    f.componentInstance.toggle.subscribe((i) => ticks.push(i));
    f.detectChanges();
    expect(el(f).textContent).toContain('Lagyan ng tsek ang natapos mo!');
    expect(all(f, '.ln')[0].classList.contains('lit')).toBe(true);
    expect(all(f, '.ln')[0].querySelector('pl-tap-hint')).not.toBeNull();
    expect(all(f, '.ln')[1].textContent).toContain('Ngayon');
    click(f, all(f, '.ln')[0]);
    expect(ticks).toEqual([0]);
  });

  it('the To-Do List on a part card with nothing to tick shows the list’s heading (or "Mga Gagawin")', () => {
    const f = TestBed.createComponent(PartTodo);
    f.componentRef.setInput('lines', ['Magic Word', 'Bata Break']);
    f.componentRef.setInput('title', 'Mga Gagawin Ngayon');
    f.componentRef.setInput('now', [0]);
    f.detectChanges();
    expect(el(f).querySelector('.pt-head')?.textContent?.trim()).toBe('Mga Gagawin Ngayon');
    const g = TestBed.createComponent(PartTodo);
    g.componentRef.setInput('lines', ['Magic Word', 'Bata Break']);
    g.detectChanges();
    expect(el(g).querySelector('.pt-head')?.textContent?.trim()).toBe('Mga Gagawin');
  });
});

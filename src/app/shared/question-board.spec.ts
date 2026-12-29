import { TestBed } from '@angular/core/testing';
import { BoardAnswer, NO_ANSWER, answered, boardRight } from '../core/boards';
import { Activity } from '../core/models';
import { QuestionFields } from '../pages/lesson-editor/question-fields';
import { QuestionBoard } from './question-board';

const q = (over: Partial<Activity>): Activity => ({ id: 'a1', prompt: 'Sagutin ito.', choices: [], answer: 0, ...over });

/** The child's board, answered by tapping the buttons with these words. */
function play(a: Activity) {
  const f = TestBed.createComponent(QuestionBoard);
  let answer: BoardAnswer = NO_ANSWER;
  const set = (x: BoardAnswer) => {
    answer = x;
    f.componentRef.setInput('answer', x);
    f.detectChanges();
  };
  f.componentRef.setInput('a', a);
  f.componentInstance.changed.subscribe(set);
  set(NO_ANSWER);
  const root = f.nativeElement as HTMLElement;
  const tap = (text: string) => {
    const hit = [...root.querySelectorAll<HTMLElement>('button, .box')].find((b) => b.textContent!.includes(text));
    hit!.click();
    f.detectChanges();
  };
  return { f, root, tap, answer: () => answer };
}

/** The teacher's fields, with the question changed as the editor does. */
function write(a: Activity) {
  const f = TestBed.createComponent(QuestionFields);
  let now = a;
  f.componentRef.setInput('a', a);
  f.componentInstance.changed.subscribe((c) => {
    now = { ...now, ...c };
    f.componentRef.setInput('a', now);
  });
  f.detectChanges();
  return { f, root: f.nativeElement as HTMLElement, is: f.componentInstance, now: () => now };
}

describe('the child’s answer board', () => {
  it('puts items in order by tapping, and takes a number away again', () => {
    const p = play(q({ kind: 'order', choices: ['Unang araw', 'Ikalawang araw', 'Ikatlong araw'] }));
    p.tap('Unang');
    p.tap('Ikatlong');
    expect(p.answer().put).toEqual({ 0: 0, 1: 2 });
    p.tap('Unang');
    p.tap('Ikalawang');
    expect(p.answer().put).toEqual({ 0: 1, 1: 2 });
    p.f.componentRef.setInput('locked', true);
    p.tap('Unang');
    expect(p.answer().put).toEqual({ 0: 1, 1: 2 });
  });

  it('single words line up as a sentence; a tap on one in the line takes it out', () => {
    const p = play(q({ kind: 'order', choices: ['Siya', 'ay', 'matangkad.'] }));
    const line = () => [...p.root.querySelectorAll('.line > *')].map((x) => x.textContent!.trim());
    expect(line()).toEqual(['', '', '']);
    p.tap('Siya');
    p.tap('matangkad.');
    expect(line()).toEqual(['Siya', 'matangkad.', '']);
    (p.root.querySelectorAll('.line button')[1] as HTMLElement).click();
    p.f.detectChanges();
    p.tap('ay');
    expect(line()).toEqual(['Siya', 'ay', '']);
  });

  it('Multiple Select: any number of ticks; after a miss the right ones stay and the wrong ones show', () => {
    const a = q({ kind: 'multi', choices: ['mangga', 'pusa', 'saging', ''], choiceMedia: [{}, {}, {}, { audioId: 'aud_1' }], answer: 0, answers: [0, 2] });
    const p = play(a);
    const said: number[] = [];
    p.f.componentInstance.said.subscribe((i) => said.push(i));
    expect(answered(a, p.answer())).toBe(false);
    p.tap('pusa');
    p.tap('mangga');
    const boxes = [...p.root.querySelectorAll<HTMLElement>('.tile')];
    expect(boxes.map((b) => b.getAttribute('aria-checked'))).toEqual(['true', 'true', 'false', 'false']);
    boxes[3].click();
    boxes[3].click();
    expect(said, 'a choice with a sound says it').toEqual([3, 3]);
    expect([answered(a, p.answer()), boardRight(a, p.answer())]).toEqual([true, false]);
    p.f.componentRef.setInput('feedback', 'retry');
    p.f.detectChanges();
    expect([boxes[0].classList.contains('good'), boxes[1].classList.contains('bad')]).toEqual([true, true]);
  });

  it('Multiple Select: a sound nobody recorded shows as one, and cannot be ticked', () => {
    const b = play(q({ kind: 'multi', choices: ['', '', 'pusa'], choiceMedia: [{ audioId: 'aud_1' }, { sound: true }, {}] }));
    const tiles = [...b.root.querySelectorAll<HTMLButtonElement>('.tile')];
    expect(tiles.map((t) => [t.disabled, !!t.querySelector('.t-snd.off')])).toEqual([[false, false], [true, true], [false, false]]);
    expect(tiles[1].getAttribute('aria-label')).toBe('Walang recording');
  });

  it('fills the next empty blank with the tapped word', () => {
    const p = play(q({ kind: 'blank', sentence: 'Si Ana ay ___ sa ___.', choices: ['pumunta', 'paaralan', 'kumain'] }));
    p.tap('kumain');
    p.tap('paaralan');
    expect(p.answer().put).toEqual({ 0: 2, 1: 1 });
    (p.root.querySelector('.slot') as HTMLElement).click();
    expect(p.answer().put).toEqual({ 1: 1 });
  });

  it('puts a tapped item in the tapped box', () => {
    const p = play(q({ kind: 'drag', boxes: ['Prutas', 'Gulay'], choices: ['mangga', 'talong'], into: [0, 1] }));
    p.tap('talong');
    p.tap('Gulay');
    expect(p.answer().put).toEqual({ 1: 1 });
    expect(p.root.querySelectorAll('.box .word').length).toBe(1);
  });

  it('opens the list of a blank, and takes the word from it', () => {
    const p = play(q({ kind: 'dropdown', sentence: 'Ang araw ay ___.', lists: [{ options: ['malamig', 'mainit'], answer: 1 }] }));
    p.tap('pumili');
    p.tap('mainit');
    expect(p.answer().put).toEqual({ 0: 1 });
    expect(p.root.querySelector('.menu')).toBeNull();
  });

  it('slides between the first and last number only', () => {
    const p = play(q({ kind: 'slider', slider: { min: 0, max: 4, step: 2, value: 4 } }));
    p.tap('−');
    expect(p.answer().value).toBe(0);
    for (let i = 0; i < 3; i++) p.tap('+');
    expect(p.answer().value).toBe(4);
  });
});

describe('writing the board in the editor', () => {
  it('adds, moves and removes the items of Put in order', () => {
    const w = write(q({ kind: 'order', choices: ['a', 'b', 'c'] }));
    w.is.swap(0, 1);
    w.is.addItem();
    expect(w.now().choices).toEqual(['b', 'a', 'c', '']);
    w.is.removeItem(1);
    expect(w.now().choices).toEqual(['b', 'c', '']);
  });

  it('puts a blank where the cursor is', () => {
    const w = write(q({ kind: 'blank', sentence: 'Si Ana ay sa paaralan.', choices: ['kumain'] }));
    const box = w.root.querySelector('textarea')!;
    box.setSelectionRange(9, 9);
    w.is.putBlank(box);
    expect(w.now().sentence).toBe('Si Ana ay ___ sa paaralan.');
    expect(w.now().choices).toEqual(['', 'kumain']);
  });

  it('asks for the box again when a box is removed', () => {
    const w = write(q({ kind: 'drag', boxes: ['A', 'B', 'C'], choices: ['x', 'y', 'z'], into: [0, 1, 2] }));
    w.is.removeBox(1);
    expect(w.now().into).toEqual([0, -1, 1]);
    w.is.removeItem(0);
    expect(w.now().into).toEqual([-1, 1]);
  });

  it('keeps the right word ticked when another word goes', () => {
    const w = write(q({ kind: 'dropdown', sentence: '___', lists: [{ options: ['a', 'b', 'c'], answer: 2 }] }));
    w.is.removeOption(0, 0);
    expect(w.now().lists).toEqual([{ options: ['b', 'c'], answer: 1 }]);
    expect(w.now().choices).toEqual(['b', 'c']);
  });

  it('gives older phones numbers near the right one', () => {
    const w = write(q({ kind: 'slider', slider: { min: 0, max: 20, step: 1, value: 10 } }));
    w.is.setSlider('value', '20');
    expect(w.now().choices).toEqual(['19', '20']);
    expect(w.now().answer).toBe(1);
  });
});

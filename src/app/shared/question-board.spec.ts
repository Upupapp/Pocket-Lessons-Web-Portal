import { TestBed } from '@angular/core/testing';
import { BoardAnswer, NO_ANSWER } from '../core/boards';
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
    const p = play(q({ kind: 'order', choices: ['Una', 'Ikalawa', 'Ikatlo'] }));
    p.tap('Una');
    p.tap('Ikatlo');
    expect(p.answer().put).toEqual({ 0: 0, 1: 2 });
    p.tap('Una');
    p.tap('Ikalawa');
    expect(p.answer().put).toEqual({ 0: 1, 1: 2 });
    p.f.componentRef.setInput('locked', true);
    p.tap('Una');
    expect(p.answer().put).toEqual({ 0: 1, 1: 2 });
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
});

import { describe, expect, it } from 'vitest';
import { EditHistory } from './edit-history';

/** A history on a clock the test moves by hand. */
function make(limit = 100) {
  let t = 1000;
  const h = new EditHistory<string>(limit, 1200, () => t);
  return { h, wait: (ms: number) => (t += ms) };
}

describe('EditHistory', () => {
  it('takes back a change and puts it again', () => {
    const { h } = make();
    h.record(() => 'a');
    expect(h.canUndo()).toBe(true);
    expect(h.undo('b')).toBe('a');
    expect(h.canUndo()).toBe(false);
    expect(h.canRedo()).toBe(true);
    expect(h.redo('a')).toBe('b');
    expect(h.undo('b')).toBe('a');
  });

  it('joins typing in one box until a pause, and starts again in another box', () => {
    const { h, wait } = make();
    const box1 = {};
    const box2 = {};
    expect(h.record(() => '', box1)).toBe(true);
    wait(300);
    expect(h.record(() => 'h', box1)).toBe(false);
    wait(300);
    expect(h.record(() => 'he', box1)).toBe(false);
    wait(2000);
    expect(h.record(() => 'hello', box1)).toBe(true);
    wait(100);
    expect(h.record(() => 'hello!', box2)).toBe(true);
    expect(h.undo('x')).toBe('hello!');
    expect(h.undo('hello!')).toBe('hello');
    expect(h.undo('hello')).toBe('');
  });

  it('never joins clicks, and a click breaks the typing step', () => {
    const { h } = make();
    const box = {};
    expect(h.record(() => 'a', null)).toBe(true);
    expect(h.record(() => 'b', null)).toBe(true);
    expect(h.record(() => 'c', box)).toBe(true);
    expect(h.record(() => 'd', null)).toBe(true);
    expect(h.record(() => 'e', box)).toBe(true);
  });

  it('forgets what was undone once something new is done', () => {
    const { h } = make();
    h.record(() => 'a');
    h.undo('b');
    expect(h.canRedo()).toBe(true);
    h.record(() => 'a');
    expect(h.canRedo()).toBe(false);
  });

  it('keeps the newest steps only', () => {
    const { h } = make(3);
    for (const s of ['a', 'b', 'c', 'd']) h.record(() => s);
    expect(h.undo('e')).toBe('d');
    expect(h.undo('d')).toBe('c');
    expect(h.undo('c')).toBe('b');
    expect(h.undo('b')).toBeUndefined();
  });

  it('counts every step, undo and redo, and starts over on reset', () => {
    const { h } = make();
    const v0 = h.version();
    h.record(() => 'a');
    h.undo('b');
    h.redo('a');
    expect(h.version()).toBe(v0 + 3);
    h.reset();
    expect(h.canUndo()).toBe(false);
    expect(h.canRedo()).toBe(false);
  });
});

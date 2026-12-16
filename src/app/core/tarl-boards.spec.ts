import { describe, expect, it } from 'vitest';
import { isRightAnswer } from './math-import';
import { SetItem } from './models';
import { buildItem, finishSet, newKindSet, nextItem } from './number-activities';
import { answersOnPicture, shownAnswer, tarlProblem } from './tarl-activities';
import {
  BoardKind, ballSentence, blankCells, chartPlaces, chartRows, digitSum, floorCards, limbs, longDivision, patternLines, readingPath, splitZeros, stepRight, stepsOf, stonePlaces, zerosProduct,
} from './tarl-boards';

const item = (extra: Partial<SetItem>): SetItem => ({ n: 1, prompt: '', answer: '', ...extra });
const made = (k: BoardKind, extra: Partial<SetItem>, en = false) => buildItem(k, item(extra), en);

describe('AHA’s charts, frames, floor games, wheel, ball and basket', () => {
  it('AHA’s own drawings: 25 × 4, 23 × 4 and 35 ÷ 4, box by box', () => {
    expect(stepsOf('frame', made('frame', { total: 25, take: 4 })).map((s) => [s.label, s.answer])).toEqual([['4 × 5', '20'], ['4 × 20', '80'], ['20 + 80', '100']]);
    expect(stepsOf('box', made('box', { total: 23, take: 4 })).map((s) => [s.label, s.answer])).toEqual([['4 × 20', '80'], ['4 × 3', '12'], ['80 + 12', '92']]);
    expect(longDivision(35, 4)).toEqual({ tens: 3, ones: 5, q1: 0, m1: 0, r1: 3, down: 35, q2: 8, m2: 32, left: 3 });
    const share = made('divmoney', { total: 35, groups: 4 });
    expect(share).toMatchObject({ answer: '8 r. 3', accept: ['8 r 3', '8 r3'], prompt: 'May ₱35. Hatiin ito sa 4 na bata. Magkano ang bawat isa?' });
    expect(stepsOf('divmoney', share).map((s) => s.answer)).toEqual(['0', '0', '3', '8', '32', '3']);
    expect(stepRight({ label: '', answer: '0' }, '0') && !stepRight({ label: '', answer: '0' }, '')).toBe(true);
    // Every division the teacher can write ends with the right answer and what is left.
    for (let n = 10; n <= 99; n++) for (let by = 2; by <= 9; by++) {
      const d = longDivision(n, by);
      expect([d.q1 * 10 + d.q2, d.left], `${n} ÷ ${by}`).toEqual([Math.floor(n / by), n % by]);
    }
  });

  it('numbers with zeros: multiply the natural numbers, then add all the zeros', () => {
    expect([splitZeros(200), splitZeros(7), splitZeros(305), splitZeros(0)]).toEqual([{ head: '2', zeros: '00' }, { head: '7', zeros: '' }, { head: '305', zeros: '' }, { head: '0', zeros: '' }]);
    for (const [a, b] of [[2, 3], [20, 3], [2000, 3], [2, 30], [50, 40]]) {
      const p = zerosProduct(a, b);
      expect(Number(p.head + p.zeros)).toBe(a * b);
    }
    const items = newKindSet('zeros').items;
    expect(items.map((x) => x.answer)).toEqual(['6', '60', '600', '6000', '60']);
    expect(patternLines(items, 3)).toEqual([0, 1, 2, 3]);
    expect(patternLines(items, 4), 'four lines at most').toEqual([1, 2, 3, 4]);
    expect(made('zeros', { total: 99999, take: 999 })).toMatchObject({ total: 9999, take: 100, answer: '999900' });
  });

  it('the multiplication chart: read the whole table, then fill the blanks', () => {
    const items = newKindSet('table').items;
    expect(items[0]).toMatchObject({ ask: 'read', answer: '2 4 6 8 10 12 14 16 18 20' });
    expect(items[1]).toMatchObject({ ask: 'fill', prompt: '2 × 4 = ?', answer: '8' });
    expect(answersOnPicture('table', items[0]) && !answersOnPicture('table', items[1])).toBe(true);
    expect(blankCells(items, 1)).toEqual({ now: 4, blank: [7, 9] });
    expect(chartRows(2, true)).toEqual([1, 2, 3, 4]);
    expect(chartRows(9, true)).toEqual([6, 7, 8, 9]);
    expect(chartRows(9, false)).toHaveLength(10);
    expect(made('divchart', { total: 21, groups: 4 }), 'a number that is in the row').toMatchObject({ total: 20, answer: '5', prompt: '20 ÷ 4 = ?' });
  });

  it('the expansion chart is read in AHA’s five patterns', () => {
    expect(chartPlaces(3)).toEqual([100, 10, 1]);
    expect(readingPath('right', 2, 1, 2)).toEqual([10, 1, 20, 2]);
    expect(readingPath('left', 2, 1, 2)).toEqual([1, 10, 2, 20]);
    expect(readingPath('down', 2, 1, 2)).toEqual([10, 20, 1, 2]);
    expect(readingPath('up', 2, 1, 2)).toEqual([20, 10, 2, 1]);
    expect(readingPath('zigzag', 2, 1, 2)).toEqual([10, 1, 2, 20]);
    // The longest one the teacher can make still fits what the server keeps.
    expect(made('expchart', { ask: 'right', groups: 4, total: 1, take: 9 }).answer.length).toBeLessThanOrEqual(300);
    expect(shownAnswer('expchart', '10 1 20 2')).toBe('10, 1, 20, 2');
  });

  it('the box on the floor has every card called, in places that change but stay the same on every phone', () => {
    for (const set of [newKindSet('jump'), newKindSet('letterjump')]) {
      for (const x of set.items) {
        for (const c of x.answer.split(' ')) expect(x.cards, `${x.answer}`).toContain(c);
        expect(new Set(x.cards).size).toBe(set.kind === 'jump' ? 9 : 25);
      }
      expect(set.items[0].cards).not.toEqual(set.items[1].cards);
    }
    expect(floorCards('jump', ['7'], 1)).toEqual(floorCards('jump', ['7'], 1));
    expect(made('jump', { ask: 'twister', answer: '5, 2, 9, 4, 4' }).answer).toBe('5 2 9 4');
    expect(made('letterjump', { ask: 'twister', answer: 'ma, ba, la' }).cards).toHaveLength(25);
    expect(made('jump', { answer: 'x' }).answer, 'always something to call').toBe('7');
    // AHA: the number twister puts the hands first; the letter twister starts with the jump.
    expect(limbs('jump', true)).toEqual(['right-hand', 'left-hand', 'right-foot', 'left-foot']);
    expect(limbs('letterjump', true)).toEqual(['jump', 'right-hand', 'left-hand', 'right-foot']);
  });

  it('the number wheel uses AHA’s nine stones', () => {
    expect(tarlProblem('wheel', made('wheel', { answer: '299' }))).toContain('more than AHA’s 9 stones');
    expect(tarlProblem('wheel', made('wheel', { answer: '203', ask: 'make' }))).toBe('');
    expect(digitSum(203)).toBe(5);
    const s = stonePlaces([2, 0, 3, 4]);
    expect([s.length, s.filter((x) => x.ring === 3).length]).toEqual([9, 4]);
    for (const x of stonePlaces([9, 9, 9, 9])) expect(x.x > 8 && x.x < 318 && x.y > 8 && x.y < 188, JSON.stringify(x)).toBe(true);
    // No stone of a circle lies in another one, or on a line.
    const far = (x: { x: number; y: number }) => Math.hypot(x.x - 163, x.y - 99);
    for (const x of stonePlaces([9, 9, 9, 9])) expect([far(x) > 68 && far(x) < 91, far(x) > 36 && far(x) < 61, far(x) < 31, far(x) > 99][x.ring], JSON.stringify(x)).toBe(true);
  });

  it('the ball asks, and the answer is a full sentence', () => {
    const t = made('toss', { op: 'add', total: 6, take: 5 });
    expect(t).toMatchObject({ prompt: '6 + 5 = ?', answer: '11' });
    expect(ballSentence(t, false)).toBe('Ang 6 + 5 ay 11.');
    for (const op of ['add', 'take', 'times'] as const) for (let n = 1; n <= 6; n++) {
      const x = buildItem('toss', item({ n, op, total: n + 2, take: n }));
      expect(x.choices, `${x.prompt}`).toContain(x.answer);
      expect(new Set(x.choices).size, `${x.prompt}`).toBe(3);
      expect(isRightAnswer('choice', x, x.answer)).toBe(true);
    }
  });

  it('only one word starts with the letter from the basket', () => {
    const b = item({ n: 1, cards: ['P'], answer: 'pusa', choices: ['mata', 'pusa', 'bola'] });
    expect(tarlProblem('basket', b)).toBe('');
    expect(tarlProblem('basket', { ...b, answer: 'susi', choices: ['mata', 'susi', 'bola'] })).toBe('“susi” does not start with P');
    expect(tarlProblem('basket', { ...b, choices: ['payong', 'pusa', 'bola'] })).toContain('Only one of the three words');
  });

  it('a new question continues from the last one', () => {
    const table = finishSet(newKindSet('table'));
    expect(nextItem(table)).toMatchObject({ n: 5, ask: 'fill', total: 2, take: 10 });
    expect(nextItem(newKindSet('zeros'))).toMatchObject({ total: 20, take: 30 });
    expect(nextItem(newKindSet('wheel'))).toMatchObject({ ask: 'make', answer: '203' });
  });
});

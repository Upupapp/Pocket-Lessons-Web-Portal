import {
  BOARD_KINDS,
  answered,
  boardProblem,
  boardRight,
  isBoard,
  keepRight,
  mixed,
  rightAnswer,
  rightText,
  startBoard,
} from './boards';
import { lessonIssues } from './lesson-checks';
import { Activity, Lesson } from './models';

const q = (over: Partial<Activity>): Activity => ({ id: 'a1', prompt: 'Sagutin ito.', choices: [], answer: 0, ...over });
const order = q({ kind: 'order', choices: ['Nagising', 'Kumain', 'Pumasok'] });
const all = [
  order,
];

describe('answer boards', () => {
  it('has a complete example of every type', () => {
    expect(all.map((a) => a.kind)).toEqual(BOARD_KINDS.map((b) => b.key));
    for (const a of all) expect(boardProblem(a)).toBe('');
    expect(isBoard(q({}))).toBe(false);
  });

  it('shows the right answer, and takes it as right', () => {
    for (const a of all) {
      expect(answered(a, { put: {} })).toBe(false);
      expect(boardRight(a, rightAnswer(a))).toBe(true);
      expect(rightText(a)).not.toBe('');
    }
  });

  it('mixes the items, and leaves none in its own place', () => {
    for (let n = 2; n <= 6; n++) {
      expect([...mixed(n)].sort()).toEqual(Array.from({ length: n }, (_, i) => i));
      expect(mixed(n).some((v, i) => v === i)).toBe(false);
    }
  });

  it('keeps a tap question inside every board, for phones with an older app', () => {
    for (const a of all) {
      expect(a.choices.length).toBeGreaterThanOrEqual(2);
      const started = { ...q({ choices: ['araw', 'buwan', 'ulap'] }), ...startBoard(a.kind as (typeof BOARD_KINDS)[number]['key'], q({ choices: ['araw', 'buwan', 'ulap'] })) };
      expect(started.choices.length).toBeGreaterThanOrEqual(2);
      expect(started.choices[started.answer]).toBeDefined();
    }
  });

  it('is complete in the lesson check only when the board is', () => {
    const issue = (a: Activity) => lessonIssues({ id: 'l', title: 'T', pages: [], activities: [a], assignedLevels: [] } as unknown as Lesson, 0, true).some((i) => i.check === 'activities');
    expect(issue(order)).toBe(false);
    expect(issue({ ...order, choices: ['Isa', '', 'Tatlo'] })).toBe(true);
  });
});

describe('put in order', () => {
  it('needs 3 to 6 different items', () => {
    expect(boardProblem({ ...order, choices: ['a', 'b'] })).toContain('3 to 6');
    expect(boardProblem({ ...order, choices: ['a', 'b', ' '] })).toContain('empty');
    expect(boardProblem({ ...order, choices: ['a', 'b', 'A '] })).toContain('same');
  });

  it('keeps the right places after a miss', () => {
    expect(boardRight(order, { put: { 0: 0, 1: 2, 2: 1 } })).toBe(false);
    expect(keepRight(order, { put: { 0: 0, 1: 2, 2: 1 } })).toEqual({ put: { 0: 0 } });
  });
});

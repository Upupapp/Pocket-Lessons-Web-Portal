import {
  BOARD_KINDS,
  answered,
  blankCount,
  boardProblem,
  boardRight,
  filledSentence,
  isBoard,
  keepRight,
  mixed,
  rightAnswer,
  rightText,
  startBoard,
  withSentence,
} from './boards';
import { lessonIssues } from './lesson-checks';
import { Activity, Lesson } from './models';

const q = (over: Partial<Activity>): Activity => ({ id: 'a1', prompt: 'Sagutin ito.', choices: [], answer: 0, ...over });
const order = q({ kind: 'order', choices: ['Nagising', 'Kumain', 'Pumasok'] });
const blank = q({ kind: 'blank', sentence: 'Si Ana ay ___ sa ___.', choices: ['pumunta', 'paaralan', 'kumain'] });
const all = [
  order,
  blank,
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

describe('fill in the blanks', () => {
  it('needs a blank, a word for each, and extra words that are wrong', () => {
    expect(blankCount(blank.sentence)).toBe(2);
    expect(boardProblem({ ...blank, sentence: 'Walang patlang.' })).toContain('Put a blank');
    expect(boardProblem({ ...blank, choices: ['pumunta', '', 'kumain'] })).toContain('no word');
    expect(boardProblem({ ...blank, choices: ['pumunta', 'paaralan', 'Paaralan'] })).toContain('also a right answer');
    expect(boardProblem({ ...blank, sentence: 'Si Ana ay ___.', choices: ['pumunta'] })).toContain('extra word');
  });

  it('takes the same word in either of two blanks that share it', () => {
    const twice = { ...blank, sentence: '___ at ___', choices: ['isa', 'isa', 'dalawa'] };
    expect(boardRight(twice, { put: { 0: 1, 1: 0 } })).toBe(true);
    expect(filledSentence(twice.sentence, twice.choices)).toBe('isa at isa');
  });

  it('keeps the words of the blanks when one is put in or taken out', () => {
    expect(withSentence(blank, 'Si ___ ay ___ sa ___.', 0).choices).toEqual(['', 'pumunta', 'paaralan', 'kumain']);
    expect(withSentence(blank, 'Si Ana ay ___.').choices).toEqual(['pumunta', 'kumain']);
    expect(withSentence(blank, 'Si Ana ay ___ sa bayan ng ___.').choices).toEqual(blank.choices);
  });
});

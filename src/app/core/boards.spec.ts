import {
  BOARD_KINDS,
  QUESTION_TYPES,
  answered,
  asType,
  blankCount,
  boardProblem,
  boardRight,
  filledSentence,
  isBoard,
  keepRight,
  mixed,
  onSpot,
  rightAnswer,
  rightText,
  startBoard,
  withSentence,
} from './boards';
import { lessonIssues } from './lesson-checks';
import { Activity, Lesson } from './models';
import { lessonMediaIds } from './data.service';

const q = (over: Partial<Activity>): Activity => ({ id: 'a1', prompt: 'Sagutin ito.', choices: [], answer: 0, ...over });
const order = q({ kind: 'order', choices: ['Nagising', 'Kumain', 'Pumasok'] });
const blank = q({ kind: 'blank', sentence: 'Si Ana ay ___ sa ___.', choices: ['pumunta', 'paaralan', 'kumain'] });
const spot = q({ kind: 'hotspot', pictureId: 'img_1', pictureRatio: 2, spots: [{ x: 50, y: 50, r: 10 }], choices: ['Nakita ko na', 'Hindi pa'] });
const drag = q({ kind: 'drag', boxes: ['Prutas', 'Gulay'], choices: ['mangga', 'talong', 'saging'], into: [0, 1, 0] });
const drop = q({ kind: 'dropdown', sentence: 'Ang araw ay ___.', lists: [{ options: ['malamig', 'mainit'], answer: 1 }], choices: ['malamig', 'mainit'], answer: 1 });
const slide = q({ kind: 'slider', slider: { min: 0, max: 20, step: 2, value: 8 }, choices: ['6', '8', '10'], answer: 1 });
const multi = q({ kind: 'multi', choices: ['mangga', 'bato', 'saging', 'upuan'], answers: [0, 2] });
const all = [
  order,
  blank,
  spot,
  drag,
  drop,
  slide,
  multi,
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

describe('tap the picture', () => {
  it('needs a picture and a place on it', () => {
    expect(boardProblem({ ...spot, pictureId: undefined })).toContain('picture');
    expect(boardProblem({ ...spot, spots: [] })).toContain('Mark');
    expect(rightText(spot, true)).toBe('in the circle on the picture');
  });

  it('has its picture among the lesson’s files', () => {
    expect(lessonMediaIds({ pages: [], activities: [order, spot] } as unknown as Lesson)).toEqual(['img_1']);
  });

  it('counts a place as round on a wide picture', () => {
    expect(onSpot(spot, { x: 59, y: 50 })).toBe(true);
    expect(onSpot(spot, { x: 61, y: 50 })).toBe(false);
    // The picture is twice as wide as high: 19% of its height is 9.5% of its width.
    expect(onSpot(spot, { x: 50, y: 69 })).toBe(true);
    expect(onSpot(spot, { x: 50, y: 71 })).toBe(false);
  });
});

describe('drag and drop', () => {
  it('needs the box of every item', () => {
    expect(boardProblem({ ...drag, into: [0, -1, 0] })).toContain('Choose the box');
    expect(boardProblem({ ...drag, boxes: ['Prutas', 'prutas'] })).toContain('same name');
  });

  it('keeps the items in their right box after a miss', () => {
    expect(keepRight(drag, { put: { 0: 0, 1: 0, 2: 1 } })).toEqual({ put: { 0: 0 } });
    expect(rightText(drag)).toBe('Prutas: mangga, saging · Gulay: talong');
  });
});

describe('dropdown', () => {
  it('needs a list of 2 to 4 different words for each blank', () => {
    expect(boardProblem({ ...drop, lists: [] })).toContain('own list');
    expect(boardProblem({ ...drop, lists: [{ options: ['mainit', 'Mainit'], answer: 0 }] })).toContain('twice');
  });

  it('gets a new list with each new blank, and gives older phones the first one', () => {
    const next = withSentence(drop, 'Ang araw ay ___ at ang yelo ay ___.');
    expect(next.lists?.length).toBe(2);
    expect(next.choices).toEqual(['malamig', 'mainit']);
    expect(next.answer).toBe(1);
    expect(rightText(drop)).toBe('Ang araw ay mainit.');
  });
});

describe('multiple select', () => {
  it('needs different choices and every right one ticked', () => {
    expect(boardProblem({ ...multi, choices: ['mangga'] })).toContain('2 to 6');
    expect(boardProblem({ ...multi, choices: ['mangga', 'Mangga', 'bato'] })).toContain('the same');
    expect(boardProblem({ ...multi, choices: ['mangga', '', 'bato'] })).toContain('empty');
    expect(boardProblem({ ...multi, choices: ['mangga', '', 'bato'], choiceMedia: [{}, { pictureId: 'img_1' }, {}] })).toBe('');
    expect(boardProblem({ ...multi, answers: [] })).toContain('Tick');
  });

  it('is right only with all of them and nothing else, and keeps the right ones after a miss', () => {
    expect(boardRight(multi, { put: { 0: 1 } })).toBe(false);
    expect(boardRight(multi, { put: { 0: 1, 1: 1, 2: 1 } })).toBe(false);
    expect(boardRight(multi, { put: { 2: 1, 0: 1 } })).toBe(true);
    expect(keepRight(multi, { put: { 0: 1, 1: 1 } })).toEqual({ put: { 0: 1 } });
    expect(rightText(multi)).toBe('mangga, saging');
  });

  it('turns back into a tap question with its first right choice, and into the other types with what they can use', () => {
    expect(asType(multi, 'choice')).toMatchObject({ kind: undefined, choices: multi.choices, answer: 0, answers: undefined });
    expect(asType({ ...multi, pictureId: 'img_1' }, 'truefalse', 'English')).toMatchObject({ choices: ['True', 'False'], pictureId: 'img_1', answers: undefined });
    expect(asType(multi, 'match').pairs!.map((p) => p.right)).toEqual(multi.choices);
    expect(asType(q({ kind: 'match', pairs: [{ left: 'a', right: 'b', pictureId: 'img_1' }, { left: 'c', right: 'd' }], choices: ['b', 'd'] }), 'choice')).toMatchObject({ choices: ['b', 'd'], pairs: undefined });
    expect(asType(slide, 'match').pairs).toHaveLength(3);
    for (const t of QUESTION_TYPES) expect(asType(multi, t.key).kind ?? 'choice').toBe(t.key);
  });

  it('keeps the choices of a tap question with their pictures, its right one and the picture above them', () => {
    const tap = q({ choices: ['Oo', 'Hindi'], answer: 1, choiceMedia: [{ pictureId: 'img_2' }, {}], pictureId: 'img_1', pictureRatio: 1.5 });
    expect(startBoard('multi', tap)).toMatchObject({ choices: ['Oo', 'Hindi', ''], answers: [1], answer: 1, choiceMedia: [{ pictureId: 'img_2' }, {}, {}], pictureId: 'img_1' });
    expect(startBoard('order', tap).pictureId).toBeUndefined();
  });
});

describe('slider', () => {
  const bad = (over: object) => boardProblem({ ...slide, slider: { ...slide.slider!, ...over } });

  it('must be able to stop at the right number, and never starts there', () => {
    expect(bad({ value: 7 })).toContain('never stops');
    expect(bad({ value: 0 })).toContain('starts there');
    expect(bad({ max: 19 })).toContain('do not fit');
    expect(bad({ step: 0 })).toContain('do not fit');
    expect(bad({ min: 30 })).toContain('higher');
    expect(bad({ max: 2000 })).toContain('100 steps');
  });
});

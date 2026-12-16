import { describe, expect, it } from 'vitest';
import {
  LADDER,
  Move,
  cellLevel,
  lastLevel,
  levelCell,
  levelText,
  levelsOf,
  levelsText,
  mainProgram,
  moveFrom,
  moveTo,
  moveWay,
  nextUp,
  programOfCheck,
  stepOf,
} from './literacy';
import { Assessment, Learner } from './models';

const child = (o: Partial<Learner> = {}) => ({ id: 'lrn_a', name: 'Ana Reyes', level: 'Beginner', pagbasaLevel: null, readingLevel: null, ...o }) as Learner;
const check = (date: string, level: Assessment['level'], language?: 'fil' | 'ceb' | 'en') => ({ id: `a_${date}`, learnerId: 'lrn_a', type: 'placement', date, level, language }) as Assessment;
const move = (o: Partial<Move>): Move => ({
  id: 'mov_1',
  learnerId: 'lrn_a',
  date: '2026-12-10',
  kind: 'level',
  fromProgram: 'Pagbasa',
  fromLevel: 'Letter',
  fromClassId: null,
  fromClass: '',
  toProgram: 'Pagbasa',
  toLevel: 'Word',
  toClassId: null,
  toClass: '',
  note: '',
  by: 'Ana',
  canRemove: true,
  ...o,
});

describe('levels with their program (AHA’s point 6)', () => {
  it('writes Pagbasa levels with AHA’s Filipino names and Reading levels in English', () => {
    expect(levelText('Pagbasa', 'Letter')).toBe('Pagbasa – Titik');
    expect(levelText('Reading', 'Letter')).toBe('Reading – Letter');
    expect(levelText('Pagbasa', 'Beginner')).toBe('Pagbasa – Beginner');
  });

  it('takes the program from the card’s language', () => {
    expect(programOfCheck(check('2026-12-01', 'Word', 'en'))).toBe('Reading');
    expect(programOfCheck(check('2026-12-01', 'Word', 'ceb'))).toBe('Pagbasa');
    // A check from before AHA's cards says no language: the one program the child has a level in.
    expect(programOfCheck(check('2026-06-01', 'Word'), child({ readingLevel: 'Word' }))).toBe('Reading');
    expect(programOfCheck(check('2026-06-01', 'Word'), child({ readingLevel: 'Word', pagbasaLevel: 'Letter' }))).toBe('Pagbasa');
  });

  it('keeps a level in each program, and says when there is none', () => {
    const both = child({ pagbasaLevel: 'Word', readingLevel: 'Beginner' });
    expect(levelsOf(both)).toEqual([
      { program: 'Pagbasa', level: 'Word' },
      { program: 'Reading', level: 'Beginner' },
    ]);
    expect(levelsText(both)).toBe('Pagbasa – Salita · Reading – Beginner');
    expect(levelsText(child())).toBe('Not assessed yet');
    expect(mainProgram([both, child({ readingLevel: 'Letter' })])).toBe('Reading');
    expect(mainProgram([both])).toBe('Pagbasa');
  });

  it('goes from the last Pagbasa level to Reading – Beginner', () => {
    expect(LADDER).toHaveLength(12);
    expect(nextUp({ program: 'Pagbasa', level: 'Letter' })).toEqual({ program: 'Pagbasa', level: 'Word' });
    expect(nextUp({ program: 'Pagbasa', level: 'Short Story w/ Comprehension' })).toEqual({ program: 'Reading', level: 'Beginner' });
    expect(nextUp({ program: 'Reading', level: 'Short Story w/ Comprehension' })).toBeNull();
    expect(stepOf({ program: 'Reading', level: 'Beginner' })).toBe(6);
  });

  it('reads a Pagbasa tracker’s cell that holds a Reading level', () => {
    expect(cellLevel('tarl-pagbasa', 'Reading - Letter')).toEqual({ program: 'Reading', level: 'Letter' });
    expect(cellLevel('tarl-pagbasa', 'Letter')).toEqual({ program: 'Pagbasa', level: 'Letter' });
    expect(cellLevel('tarl-reading', 'Letter')).toEqual({ program: 'Reading', level: 'Letter' });
    expect(cellLevel('tarl-pagbasa', 'No Assessment')).toBeNull();
    expect(levelCell('tarl-pagbasa', { program: 'Reading', level: 'Letter' })).toBe('Reading - Letter');
    expect(levelCell('tarl-reading', { program: 'Reading', level: 'Letter' })).toBe('Letter');
  });
});

describe('recorded moves (AHA’s point 7)', () => {
  it('says from where, to where and which way', () => {
    const up = move({});
    expect([moveFrom(up), moveTo(up), moveWay(up)]).toEqual(['Pagbasa – Titik', 'Pagbasa – Salita', 'up']);
    const on = move({ fromLevel: 'Short Story', toProgram: 'Reading', toLevel: 'Beginner' });
    expect(moveWay(on)).toBe('up');
    const over = move({ kind: 'program', fromProgram: 'TaRL Pagbasa', fromLevel: null, fromClass: 'Section A', toProgram: 'TaRL Reading', toLevel: null, toClass: 'Section B' });
    expect([moveFrom(over), moveTo(over), moveWay(over)]).toEqual(['TaRL Pagbasa · Section A', 'TaRL Reading · Section B', 'over']);
  });

  it('takes the level from the last check or move of the program', () => {
    const l = child({ pagbasaLevel: 'Word' });
    const checks = [check('2026-12-01T02:00:00Z', 'Letter', 'fil'), check('2026-12-12T02:00:00Z', 'Paragraph', 'en')];
    expect(lastLevel(l, 'Pagbasa', checks, [])).toBe('Letter');
    expect(lastLevel(l, 'Pagbasa', checks, [move({})])).toBe('Word');
    expect(lastLevel(l, 'Pagbasa', [...checks, check('2026-12-11T02:00:00Z', 'Letter', 'fil')], [move({})])).toBe('Letter');
    // The same day: the move, written after the child was checked.
    expect(lastLevel(l, 'Pagbasa', [check('2026-12-10T02:00:00Z', 'Letter', 'fil')], [move({})])).toBe('Word');
    expect(lastLevel(l, 'Reading', checks, [move({})])).toBe('Paragraph');
    expect(lastLevel(l, 'Reading', [], [])).toBeNull();
  });
});

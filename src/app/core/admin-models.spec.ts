import { describe, expect, it } from 'vitest';
import { programChoices } from './admin-models';

describe('class form program choices', () => {
  const listed = ['TaRL Pagbasa', 'TaRL Reading', 'TaRL Numeracy'];

  it('puts a class’s older program name (not on the list) first, so the class can be saved unchanged', () => {
    expect(programChoices(listed, 'TaRL English')).toEqual(['TaRL English', ...listed]);
  });

  it('shows only the list for a new class, or a class already on a listed program', () => {
    expect(programChoices(listed, '')).toEqual(listed);
    expect(programChoices(listed, 'TaRL Reading')).toEqual(listed);
  });
});

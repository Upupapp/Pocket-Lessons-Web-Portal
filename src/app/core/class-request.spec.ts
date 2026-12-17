import { describe, expect, it } from 'vitest';
import { askFor, requestFit, requestSummary } from './class-request';

describe('a teacher asking for a class', () => {
  it('reads as one line, saying when the level is not known yet', () => {
    const r = { name: 'Group D', program: 'Sample Program', level: 'Word', schedule: 'Mon to Fri · 1:00–2:30 PM' };
    expect(requestSummary(r)).toBe('Group D · Sample Program · Word · Mon to Fri · 1:00–2:30 PM');
    expect(requestSummary({ ...r, level: null })).toBe('Group D · Sample Program · Level not sure yet · Mon to Fri · 1:00–2:30 PM');
    // Asked before the name, the days or the details existed.
    expect(requestSummary({ name: null, program: 'Sample Program', level: null, schedule: '  ' })).toBe('Sample Program · Level not sure yet');
    expect(requestSummary({ name: null, program: null, level: null, schedule: null })).toBe('');
    expect(requestSummary(undefined)).toBe('');
  });

  it('a class fits best with the same program and level, or the name they gave; then the same program', () => {
    const c = { name: 'Group D', program: 'Sample Program', level: 'Word' };
    const r = { name: 'Group X', program: 'Sample Program', level: 'Word', schedule: null };
    expect(requestFit(c, r)).toBe(2);
    expect(requestFit({ ...c, level: 'Short Story' }, r)).toBe(1);
    expect(requestFit({ ...c, level: 'Short Story' }, { ...r, name: ' group d ' })).toBe(2);
    expect(requestFit({ ...c, program: 'Other Program' }, { ...r, name: 'Group D' })).toBe(0);
    expect(requestFit(c, { ...r, level: null })).toBe(1);
    expect(requestFit({ ...c, name: '' }, { ...r, name: null, level: null })).toBe(1);
    expect(requestFit(c, null)).toBe(0);
  });

  it('a form says only what it still needs', () => {
    expect(askFor(['enter the class name', 'choose a program', 'choose the days'])).toBe('Enter the class name, choose a program and choose the days.');
    expect([askFor(['choose a program']), askFor([])]).toEqual(['Choose a program.', '']);
  });
});

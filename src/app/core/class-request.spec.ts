import { describe, expect, it } from 'vitest';
import { requestFit, requestSummary } from './class-request';

describe('a teacher asking for a class', () => {
  it('reads as one line, saying when the level is not known yet', () => {
    expect(requestSummary({ program: 'Sample Program', level: 'Word', schedule: 'Mon to Fri · 1:00 PM' })).toBe('Sample Program · Word · Mon to Fri · 1:00 PM');
    expect(requestSummary({ program: 'Sample Program', level: null, schedule: null })).toBe('Sample Program · Level not sure yet');
    expect(requestSummary({ program: 'Sample Program', level: null, schedule: '  ' })).toBe('Sample Program · Level not sure yet');
    // Asked before the details existed: nothing to show.
    expect(requestSummary({ program: null, level: null, schedule: null })).toBe('');
    expect(requestSummary(undefined)).toBe('');
  });

  it('a class fits best with the same program and level, then the same program', () => {
    const r = { program: 'Sample Program', level: 'Word', schedule: null };
    expect(requestFit({ program: 'Sample Program', level: 'Word' }, r)).toBe(2);
    expect(requestFit({ program: 'Sample Program', level: 'Short Story' }, r)).toBe(1);
    expect(requestFit({ program: 'Other Program', level: 'Word' }, r)).toBe(0);
    expect(requestFit({ program: 'Sample Program', level: 'Word' }, { ...r, level: null })).toBe(1);
    expect(requestFit({ program: 'Sample Program', level: 'Word' }, null)).toBe(0);
  });
});

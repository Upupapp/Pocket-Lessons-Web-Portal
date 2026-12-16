import { describe, expect, it } from 'vitest';
import { subjectTools } from './subject-ribbon';

describe("each subject's own ribbon", () => {
  it('an Alpabasa, Filipino or English lesson hides the Math tools', () => {
    for (const s of ['alpabasa', 'pagbasa', 'english'] as const) {
      expect(subjectTools(s)).toEqual({ guides: ['literacy', 'other'], first: 'literacy', numbers: false, hiddenBlocks: ['numbers', 'examples'], hidden: 'Math' });
    }
  });
  it('a Math lesson opens on numeracy and hides the reading activities', () => {
    expect(subjectTools('math')).toEqual({ guides: ['numeracy', 'other'], first: 'numeracy', numbers: true, hiddenBlocks: [], hidden: 'Reading' });
  });
  it('other subjects, and a lesson with no subject yet, show everything', () => {
    for (const s of ['science', 'gmrc', 'general', undefined] as const) {
      expect(subjectTools(s).guides).toHaveLength(3);
      expect(subjectTools(s).hidden).toBe('');
    }
  });
  it('the hidden tools can be brought back', () => {
    for (const s of ['alpabasa', 'math'] as const) {
      const t = subjectTools(s, true);
      expect(t.guides).toEqual(['numeracy', 'literacy', 'other']);
      expect([t.numbers, t.hiddenBlocks]).toEqual([true, []]);
    }
  });
});

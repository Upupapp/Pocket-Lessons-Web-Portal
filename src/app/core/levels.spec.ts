import { describe, expect, it } from 'vitest';
import { LEVELS, levelName, upgradeLevel } from './models';

describe("AHA's six reading levels", () => {
  it('are the levels of AHA trackers, lowest to highest', () => {
    expect([...LEVELS]).toEqual(['Beginner', 'Letter', 'Word', 'Paragraph', 'Short Story', 'Short Story w/ Comprehension']);
  });

  it('show the Filipino names on Filipino lessons and the English names on the rest', () => {
    expect(LEVELS.map((l) => levelName(l, 'Tagalog'))).toEqual(['Beginner', 'Titik', 'Salita', 'Maikling Talata', 'Maikling Kwento', 'Maikling Kwento na may Pang-unawa']);
    // A lesson with no language set is a Filipino lesson.
    expect(levelName('Word', '')).toBe('Salita');
    expect(levelName('Word', 'English')).toBe('Word');
    expect(levelName('Short Story', 'Tag-lish')).toBe('Short Story');
    expect(levelName('Paragraph', 'Cebuano')).toBe('Paragraph');
  });

  it('turn the old fifth level "Story" into "Short Story" and keep the others', () => {
    expect(upgradeLevel('Story')).toBe('Short Story');
    expect(LEVELS.map(upgradeLevel)).toEqual([...LEVELS]);
  });
});

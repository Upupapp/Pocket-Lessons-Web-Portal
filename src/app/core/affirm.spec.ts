import { describe, expect, it } from 'vitest';
import { AFFIRM_POSE_INFO, AFFIRM_STARTERS, affirmDecor, affirmPose, affirmSizes } from './affirm';
import { PAGE_KIND_LABEL, affirmOf, pageDetail, pageKind } from './lesson-parts';
import { emptyBlock, newPage } from './math-builder';
import { blocksText } from './math-import';
import { AffirmBlock, LessonPage } from './models';
import { pageTextSize, takesTextSize, textChoices } from './text-size';

// Affirmations (4 Dec 2026): the teacher's words of encouragement on a page of their own. Made-up words only.
const MATH = ['coin', 'numbers', 'ruler', 'clock', 'cart', 'bread'];
const affirm = (b: Partial<AffirmBlock> = {}): AffirmBlock => ({ type: 'affirm', text: 'Kaya mo ’yan!', ...b });
const page = (b: AffirmBlock, textScale?: number): LessonPage => ({ id: 'pg_affirm_1', text: blocksText([b]), blocks: [b], ...(textScale ? { textScale } : {}) });

describe('Affirmations', () => {
  it('start empty, on a page of their own, named “Affirmation”', () => {
    expect(emptyBlock('affirm')).toEqual({ type: 'affirm', text: '' });
    const p = newPage('affirm', 'Bata Break');
    expect(p.blocks).toEqual([{ type: 'affirm', text: '' }]);
    expect(pageKind(p)).toBe('affirm');
    expect(PAGE_KIND_LABEL.affirm).toBe('Affirmation');
    expect(affirmOf(p)).toEqual({ type: 'affirm', text: '' });
    expect(pageDetail(p)).toBe('No words yet');
  });

  it('their page is described by its heading, else its words', () => {
    expect(pageDetail(page(affirm({ title: '🌟 Mahusay!' })))).toBe('“🌟 Mahusay!”');
    expect(pageDetail(page(affirm()))).toBe('3 words');
    expect(blocksText([affirm({ title: 'Achiever!', closing: 'Kaya mo ito!' })])).toBe('Achiever! Kaya mo ’yan! Kaya mo ito!');
  });

  it('the guide points up unless the teacher chose a pose; the editor offers five', () => {
    expect(affirmPose(affirm())).toBe('point');
    expect(affirmPose(affirm({ pose: 'celebrate' }))).toBe('celebrate');
    expect(AFFIRM_POSE_INFO.map((p) => p.key)).toEqual(['point', 'encourage', 'cheer', 'celebrate', 'wave']);
  });

  it('“Start from” offers AHA’s own words', () => {
    expect(AFFIRM_STARTERS.map((s) => s.label)).toEqual(["Kaya mo 'yan!", 'Mahusay!', 'Achiever!']);
    for (const s of AFFIRM_STARTERS) expect(s.words.text.length).toBeGreaterThan(10);
  });

  it('three of the world’s pictures decorate the bubble, the same three as on the phone', () => {
    expect(affirmDecor(MATH, 'pg_affirm_1')).toEqual(['clock', 'bread', 'numbers']);
    expect(affirmDecor(MATH, 'pg_affirm_2')).toEqual(['cart', 'coin', 'ruler']);
    expect(affirmDecor([], 'pg_affirm_1')).toEqual([]);
  });

  it('their words get smaller together with the page’s text size, never too small', () => {
    expect(affirmSizes(affirm())).toEqual({ head: 36, msg: 19, close: 25 });
    expect(affirmSizes(affirm({ title: 'A heading of more than sixteen' }))).toMatchObject({ head: 25 });
    // A long word stays whole: the heading gets smaller until it fits.
    expect(affirmSizes(affirm({ title: 'CONGRATULATIONS!', closing: 'Congratulations!' }))).toMatchObject({ head: 20, close: 15 });
    expect(affirmSizes(affirm(), 80)).toEqual({ head: 29, msg: 15, close: 20 });
    expect(affirmSizes(affirm(), 60)).toEqual({ head: 22, msg: 13, close: 15 });
    const p = page(affirm(), 80);
    expect(takesTextSize(p)).toBe(true);
    expect(pageTextSize('Word', p)).toBe(29);
    expect(textChoices('Word', p).map((c) => c.label)).toEqual(['Normal · 36 pt', '90% · 32 pt', '80% · 29 pt', '70% · 25 pt', '60% · 22 pt']);
  });
});

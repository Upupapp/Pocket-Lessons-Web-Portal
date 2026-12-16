import { describe, expect, it } from 'vitest';
import { buildItem, englishWords, filipinoWords, kindInfo, newKindSet, nextItem, pickChoices, unevenShare } from './number-activities';
import { isRightAnswer } from './math-import';
import { pageScreens, playPages, seeded, sentences, wordAt } from './play-order';
import { paceTimings } from './word-timing';
import { LessonPage } from './models';

describe('number words', () => {
  it('says numbers in English and Filipino', () => {
    expect(englishWords(34)).toBe('thirty-four');
    expect(englishWords(105)).toBe('one hundred five');
    expect(englishWords(1000)).toBe('one thousand');
    expect(filipinoWords(34)).toBe("tatlumpu't apat");
    expect(filipinoWords(11)).toBe('labing-isa');
    expect(filipinoWords(105)).toBe('isandaan at lima');
    expect(filipinoWords(250)).toBe('dalawandaan limampu');
  });
});

describe('number activities', () => {
  it('makes each kind of question with its answer and 3 choices', () => {
    const count = buildItem('count', { n: 1, prompt: '', answer: '', count: 7, icon: 'mango' });
    expect(count).toMatchObject({ answer: '7', prompt: 'Ilan lahat?', icon: 'mango' });
    expect(count.choices).toHaveLength(3);
    expect(count.choices).toContain('7');

    const hear = buildItem('hear', { n: 1, prompt: '', answer: '34' });
    expect(hear.prompt).toBe("tatlumpu't apat\nthirty-four");
    expect(hear.choices).toEqual(['24', '34', '43']);

    const sticks = buildItem('bundles', { n: 3, prompt: '', answer: '34' });
    expect(sticks.choices).toEqual(['7', '34', '43']);

    const gap = buildItem('between', { n: 3, prompt: '', answer: '6', ask: 'between' });
    expect(gap.prompt).toBe('Anong numero ang nasa pagitan ng 5 at 7?');
    expect(gap.choices).toEqual(['4', '6', '8']);

    const away = buildItem('takeaway', { n: 1, prompt: '', answer: '', total: 9, take: 3, icon: 'bird' });
    expect(away).toMatchObject({ prompt: 'May 9 na ibon. Lumipad ang 3.', answer: '6' });
    expect(away.choices).toBeUndefined();

    const share = buildItem('share', { n: 1, prompt: '', answer: '', total: 12, groups: 3, icon: 'candy' });
    expect(share).toMatchObject({ prompt: 'Hatiin ang 12 kendi sa 3 plato.', answer: '4' });
    expect(share.choices).toEqual(['3', '4', '12']);
    expect(unevenShare({ ...share, total: 10 })).toBe(true);
  });

  it('puts the answer in different places among the choices', () => {
    const places = [1, 2, 3].map((n) => buildItem('count', { n, prompt: '', answer: '', count: 5 }).choices!.indexOf('5'));
    expect(new Set(places).size).toBeGreaterThan(1);
    expect(pickChoices(0, [-1, -2], 0)).toEqual(['0', '1', '2']);
  });

  it('starts a new activity of each kind, answered the right way and checked like Quick Practice', () => {
    const set = newKindSet('count');
    expect(set).toMatchObject({ kind: 'count', title: kindInfo('count').fil, answer: 'choice' });
    expect(set.items.map((it) => it.n)).toEqual([1, 2, 3]);
    expect(isRightAnswer(set.answer, set.items[0], set.items[0].answer)).toBe(true);
    expect(newKindSet('takeaway').answer).toBe('number');
    expect(newKindSet('story').items[0]).toEqual({ n: 1, prompt: '', answer: '' });
    const more = nextItem({ ...set, items: [...set.items] });
    expect(more.n).toBe(4);
  });
});

describe('play order', () => {
  const page = (id: string, section: string, set = false): LessonPage =>
    set
      ? { id, text: 'x', section, blocks: [{ type: 'set', title: id, instruction: '', answer: 'number', items: [1, 2, 3, 4].map((n) => ({ n, prompt: `${n}`, answer: `${n}` })) }] }
      : { id, text: 'x', section };
  const pages = [page('r1', 'A'), page('a1', 'A', true), page('r2', 'A'), page('a2', 'A', true), page('a3', 'A', true), page('b1', 'B', true), page('b2', 'B', true)];

  it('keeps reading pages in place and shuffles activities only inside their part', () => {
    const out = playPages(pages, { shuffleActivities: true }, seeded(7));
    expect(out.map((p) => p.id).filter((id) => id.startsWith('r'))).toEqual(['r1', 'r2']);
    expect([out[0].id, out[2].id]).toEqual(['r1', 'r2']);
    expect(new Set([out[1].id, out[3].id, out[4].id])).toEqual(new Set(['a1', 'a2', 'a3']));
    expect(new Set([out[5].id, out[6].id])).toEqual(new Set(['b1', 'b2']));
    expect(playPages(pages, {})).toBe(pages);
  });

  it('mixes the questions only when asked, keeping their numbers', () => {
    const mixed = playPages(pages, { shuffleActivities: true, shuffleQuestions: true }, seeded(3));
    const nums = mixed.flatMap((p) => (p.blocks?.[0]?.type === 'set' ? [p.blocks[0].items.map((it) => it.n)] : []));
    expect(nums.every((n) => [...n].sort().join() === '1,2,3,4')).toBe(true);
    expect(nums.some((n) => n.join() !== '1,2,3,4')).toBe(true);
  });
});

describe('display styles', () => {
  const text = "Leroy's family has a rice store in Batangas. He writes the prices on a cardboard. Some prices are written in words. Leroy reads them all.";

  it('splits a long page into screens instead of making the words smaller', () => {
    expect(sentences(text)).toHaveLength(4);
    const focus = pageScreens(text, 'focus', 30);
    expect(focus).toHaveLength(4);
    const pad = pageScreens(text, 'pad', 30);
    const story = pageScreens(text, 'storybook', 30);
    expect(pad.length).toBeLessThan(story.length + 1);
    expect(pad.length).toBeGreaterThan(1);
    // Every word is on exactly one screen, in order.
    expect(pad.flat()).toEqual(text.split(/\s+/).map((_, i) => i));
    expect(pageScreens(text, 'pad', 40).length).toBeGreaterThanOrEqual(pad.length);
  });

  it('a sentence longer than a screen goes on over the next screens, at a word, as on the phone', () => {
    const long = 'Si Nena ay pumunta sa malaking palengke kasama si Lola at si Lolo at ang kanyang kapatid na si Ben kahapon ng umaga.';
    for (const style of ['pad', 'storybook', 'focus'] as const) {
      const screens = pageScreens(long, style, 40);
      expect(screens.length, style).toBeGreaterThan(1);
      expect(screens.flat(), style).toEqual(long.split(/\s+/).map((_, i) => i));
    }
    // Measured words (as the preview measures the lesson font): wider words take more screens.
    // A larger photo leaves less room for the words, a small one more.
    expect(pageScreens(long, 'pad', 30, undefined, 1.55).length).toBeGreaterThan(pageScreens(long, 'pad', 30, undefined, 0.65).length);
    const narrow = pageScreens(long, 'pad', 30, (w, size) => (w === ' ' ? size * 0.25 : w.length * size * 0.4));
    const wide = pageScreens(long, 'pad', 30, (w, size) => (w === ' ' ? size * 0.25 : w.length * size * 0.8));
    expect(wide.length).toBeGreaterThan(narrow.length);
  });

  it('lights each word at the teacher’s timing, or evenly without it', () => {
    expect(wordAt(1200, 4000, 4, [0, 1000, 2000, 3000])).toBe(1);
    expect(wordAt(500, 4000, 4)).toBe(0);
    expect(wordAt(3999, 4000, 4)).toBe(3);
  });

  it('paces the read-along highlight, with a pause after a sentence', () => {
    const t = paceTimings(['Si', 'Ana', 'ay', 'masaya.', 'Siya', 'ay', 'nagbabasa.'], 60);
    expect(t[0]).toBe(0);
    expect(t.every((x, i) => i === 0 || x > t[i - 1])).toBe(true);
    // About a second a word at 60 words a minute; the word after "masaya." waits longer.
    expect(t[4] - t[3]).toBeGreaterThan(t[3] - t[2]);
    expect(paceTimings(['a', 'b'], 120)[1]).toBeLessThan(paceTimings(['a', 'b'], 40)[1]);
  });
});

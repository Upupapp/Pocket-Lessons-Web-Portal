import { describe, expect, it } from 'vitest';
import { Block, LessonPage } from './models';
import { pageTextSize, scaledSize, stepTextScale, storedTextScale, takesTextSize, textChoices, textScaleOf } from './text-size';

// Made-up pages only.
const reading: LessonPage = { id: 'r', text: 'Isa dalawa tatlo.' };
const song: LessonPage = { id: 's', text: 'Isa dalawa', song: { verses: [{ lines: ['Isa dalawa'] }] } };
const cards: LessonPage = { id: 'c', text: 'Sampuan', blocks: [{ type: 'terms', items: [{ term: 'Sampuan', meaning: 'Sampung isahan' }] }] };
const text: Block = { type: 'text', text: 'Ngayong araw, magbibilang tayo.' };
const textPage: LessonPage = { id: 't', text: '', blocks: [text] };
const activity: LessonPage = {
  id: 'a',
  text: 'Ilan?',
  blocks: [{ type: 'set', title: 'Bilangin', instruction: 'Ilan?', answer: 'number', items: [{ n: 1, prompt: '2 + 1', answer: '3' }] }],
};

describe('a page’s text size on the phone (the phone works it out the same way)', () => {
  it('a share of the size, in whole points, never below 16', () => {
    expect(scaledSize(30, 100)).toBe(30);
    expect(scaledSize(30, 80)).toBe(24);
    expect(scaledSize(34, 90)).toBe(31); // 30.6
    expect(scaledSize(40, 60)).toBe(24);
    expect(scaledSize(26, 60)).toBe(16); // 15.6
  });

  it('every level and step: the sizes the teacher picks from', () => {
    const sizes = (level: string) => textChoices(level, reading).map((c) => c.size);
    expect(sizes('Beginner')).toEqual([40, 36, 32, 28, 24]);
    expect(sizes('Word')).toEqual([34, 31, 27, 24, 20]);
    expect(sizes('Paragraph')).toEqual([30, 27, 24, 21, 18]);
    expect(sizes('Short Story')).toEqual([26, 23, 21, 18, 16]);
    expect(sizes('Short Story w/ Comprehension')).toEqual([26, 23, 21, 18, 16]);
    expect(textChoices('Paragraph', reading).map((c) => c.label)).toEqual(['Normal · 30 pt', '90% · 27 pt', '80% · 24 pt', '70% · 21 pt', '60% · 18 pt']);
    // A song's lines are at most 30 pt before the page's size.
    expect(textChoices('Beginner', song).map((c) => c.size)).toEqual([30, 27, 24, 21, 18]);
  });

  it('only the sizes offered are read; anything else is the level’s size', () => {
    expect(textScaleOf({ textScale: 70 })).toBe(70);
    expect(textScaleOf({ textScale: 75 })).toBe(100);
    expect(textScaleOf({})).toBe(100);
    expect(textScaleOf(null)).toBe(100);
    expect(pageTextSize('Paragraph', { ...reading, textScale: 60 })).toBe(18);
    expect(pageTextSize('Beginner', { ...song, textScale: 80 })).toBe(24);
    expect(pageTextSize('Paragraph', null)).toBe(30);
  });

  it('one step smaller or bigger, within Normal and 60%; Normal is not stored', () => {
    expect(stepTextScale(100, -1)).toBe(90);
    expect(stepTextScale(70, -1)).toBe(60);
    expect(stepTextScale(60, -1)).toBe(60);
    expect(stepTextScale(60, 1)).toBe(70);
    expect(stepTextScale(100, 1)).toBe(100);
    expect(storedTextScale(100)).toBeUndefined();
    expect(storedTextScale(80)).toBe(80);
  });

  it('reading pages, songs and pages with Text take a size; lists, cards and activities keep the level’s', () => {
    expect(takesTextSize(reading)).toBe(true);
    expect(takesTextSize(song)).toBe(true);
    expect(takesTextSize(textPage)).toBe(true);
    expect(takesTextSize({ ...cards, blocks: [text, ...cards.blocks!] })).toBe(true);
    expect(takesTextSize(cards)).toBe(false);
    // An activity page shows its questions, not its Text.
    expect(takesTextSize({ ...activity, blocks: [text, ...activity.blocks!] })).toBe(false);
    expect(takesTextSize(null)).toBe(false);
  });

  it('the Text starts from the level’s size, never a song’s', () => {
    expect(textChoices('Word', textPage).map((c) => c.size)).toEqual([34, 31, 27, 24, 20]);
    expect(pageTextSize('Paragraph', { ...textPage, textScale: 60 })).toBe(18);
    expect(pageTextSize('Beginner', { ...textPage, textScale: 80, song: song.song })).toBe(32);
  });
});

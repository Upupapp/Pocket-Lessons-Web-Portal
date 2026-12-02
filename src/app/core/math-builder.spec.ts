import { describe, expect, it } from 'vitest';
import { emptyBlock, headingTarget, insertPart, mathStarter, missingParts, moveIntoHeading, newPage, routineIndex } from './math-builder';
import { Block } from './models';
import { blocksText } from './math-import';
import { lessonParts } from './lesson-parts';

describe('building a Math lesson by hand', () => {
  it('starts with one page in each chosen part, in the routine order', () => {
    const pages = mathStarter(['#OOTD', 'Magic Word', 'Gawain Checklist']);
    expect(pages.map((p) => p.section)).toEqual(['Gawain Checklist', 'Magic Word', '#OOTD']);
    // The Gawain Checklist lists the other parts as its to-do list.
    expect(pages[0].blocks).toEqual([{ type: 'route', items: ['Magic Word', '#OOTD: Output of the Day'] }]);
    expect(pages[1].blocks?.[0].type).toBe('terms');
    const set = pages[2].blocks?.[0];
    expect(set?.type === 'set' && set.items.map((it) => it.n)).toEqual([1, 2, 3]);
    expect(set?.type === 'set' && set.answer).toBe('number');
    // Grouped under their parts in the editor.
    expect(lessonParts(pages).map((p) => p.title)).toEqual(['Gawain Checklist', 'Magic Word', '#OOTD: Output of the Day']);
  });

  it('gives reading parts a plain page for words, a picture and the voice', () => {
    const [story] = mathStarter(['Bata Break']);
    expect(story.blocks).toBeUndefined();
    expect(story.section).toBe('Bata Break');
  });

  it('adds a part in its place in the routine', () => {
    const pages = mathStarter(['Magic Word', 'Pabaong Ensayo']);
    const next = insertPart(pages, 'Kwentalakayan');
    expect(next.map((p) => p.section)).toEqual(['Magic Word', 'Kwentalakayan', 'Pabaong Ensayo']);
    expect(missingParts(next)).toEqual(['Gawain Checklist', 'Bata Break', '#OOTD', 'Hugot of the Day']);
    // Pages outside the routine stay last.
    expect(routineIndex(undefined)).toBe(7);
  });

  it('makes new pages and blocks empty, so they show as not written yet', () => {
    const page = newPage('steps', 'Kwentalakayan');
    expect(page.blocks).toEqual([{ type: 'steps', items: [{ text: '' }] }]);
    expect(blocksText(page.blocks!)).toBe('');
    expect(blocksText([emptyBlock('terms'), emptyBlock('numbers')]).trim()).toBe('');
    expect(blocksText([{ type: 'terms', items: [{ term: 'Ones', meaning: 'Isahan' }, { term: '', meaning: '' }] }])).toBe('Ones: Isahan');
  });
});

describe('a title typed above a list becomes its heading', () => {
  const text = (t: string): Block => ({ type: 'text', text: t });
  const cards: Block = { type: 'numbers', items: [{ n: '40', word: 'forty' }] };

  it('is offered for a short line right above a list that has no heading yet, and moves in one step', () => {
    expect(headingTarget([text('Number Cards'), cards], 0)).toBe(cards);
    expect(moveIntoHeading([text(' Number Cards '), cards], 0)).toEqual([{ ...cards, title: 'Number Cards' }]);
    const words: Block = { type: 'terms', items: [{ term: 'Sampuan', meaning: 'Sampung isahan' }] };
    expect(headingTarget([text('Mga Bagong Salita'), words], 0)).toBe(words);
  });

  it('is not offered for a sentence, a long line, the last block, or a list with a heading', () => {
    expect(headingTarget([text('Basahin natin ang mga numero.'), cards], 0)).toBeNull();
    expect(headingTarget([text('isa dalawa tatlo apat lima anim'), cards], 0)).toBeNull();
    expect(headingTarget([cards, text('Number Cards')], 1)).toBeNull();
    expect(headingTarget([text('Number Cards'), { ...cards, title: 'Mga Numero' }], 0)).toBeNull();
    expect(moveIntoHeading([cards], 0)).toEqual([cards]);
  });

  it('the To-Do List takes a heading too', () => {
    const todo: Block = { type: 'route', items: ['Magic Word', 'Bata Break'] };
    expect(headingTarget([text('Mga Gagawin Ngayon'), todo], 0)).toBe(todo);
    expect(moveIntoHeading([text('Mga Gagawin Ngayon'), todo], 0)).toEqual([{ ...todo, title: 'Mga Gagawin Ngayon' }]);
    expect(headingTarget([text('Gawain'), { ...todo, title: 'Mga Gagawin' }], 0)).toBeNull();
  });

  it('a list’s heading is part of the page text (for the checks)', () => {
    expect(blocksText([{ type: 'terms', title: 'Mga Bagong Salita', items: [{ term: 'Sampuan', meaning: 'Sampung isahan' }] }])).toBe('Mga Bagong Salita Sampuan: Sampung isahan');
    expect(blocksText([{ type: 'route', title: 'Mga Gagawin', items: ['Magic Word', ''] }])).toBe('Mga Gagawin. Magic Word');
  });
});

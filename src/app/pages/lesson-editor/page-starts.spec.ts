import { pageStarts } from './ribbon';

const ids = (rows: ReturnType<typeof pageStarts>) => rows.flatMap((r) => r.tools.map((t) => t.id));

describe('What a new part can start with (the New part pop-up)', () => {
  it('offers the pages, the content, the Affirmation and the activities, but not a part, a timer or an end-of-lesson question', () => {
    const all = ids(pageStarts('general'));
    for (const id of ['reading', 'song', 'block-text', 'block-terms', 'block-route', 'affirm', 'question-choice', 'checkin', 'practice']) expect(all).toContain(id);
    for (const id of ['part', 'timer', 'question']) expect(all).not.toContain(id);
  });

  it('puts the subject’s own activities first, after the pages, content and the Affirmation', () => {
    expect(pageStarts('math')[3].name).toMatch(/^TaRL Numeracy/);
    expect(pageStarts('alpabasa')[3].name).toMatch(/^TaRL Literacy/);
    expect(pageStarts('general')[3].name).toMatch(/^Lesson Format/);
  });

  it('leaves out what the subject’s ribbon leaves out, until all are asked for', () => {
    const reading = ids(pageStarts('pagbasa'));
    expect(reading).not.toContain('block-numbers');
    expect(reading).not.toContain('jump'); // Number Jump: a math activity
    expect(reading).toContain('letterjump');
    expect(ids(pageStarts('pagbasa', true))).toContain('block-numbers');
    expect(ids(pageStarts('pagbasa', true))).toContain('jump');
  });

  it('carries the Filipino names of the activities, for the search', () => {
    const basket = pageStarts('alpabasa').flatMap((r) => r.tools).find((t) => t.id === 'basket');
    expect(basket?.fil).toBe('Basket ng mga Letra');
  });
});

import { describe, expect, it } from 'vitest';
import { LessonPage } from './models';
import { lessonTodo, todoKey, todoParts } from './todo';

// Made-up pages (not from any real lesson), in the shape of a lesson built from an AHA-style worksheet.
const pages: LessonPage[] = [
  {
    id: 'p1',
    text: '',
    section: 'Gawain Checklist',
    blocks: [
      { type: 'text', text: 'Today we count coins.' },
      { type: 'route', items: ['Magic Word', 'Bata Break', 'Kwentalakayan', '#OOTD: Output of the Day'] },
    ],
  },
  { id: 'p2', text: '', section: 'Magic Word', blocks: [{ type: 'terms', items: [{ term: 'Coin', meaning: 'Money' }] }] },
  { id: 'p3', text: '', section: '#OOTD', blocks: [{ type: 'bullets', items: ['Count.'] }] },
];

describe('the To-Do List and the parts it names (as on the phone)', () => {
  it('matches names whatever their capitals, marks, plural or words after a colon', () => {
    expect(todoKey('#OOTD: Output of the Day')).toBe(todoKey('#OOTD'));
    expect(todoKey('Magic Words')).toBe(todoKey('magic word'));
    expect(todoKey('Bata  Break!')).toBe(todoKey('Bata Break'));
    expect(todoKey('Kwentalakayan')).not.toBe(todoKey('Bata Break'));
    expect(todoKey('')).toBe('');
  });

  it('shows the teacher which part ticks a line: the one they chose, or the one the line names', () => {
    const sections = ['Magic Word', '#OOTD', 'Pabaong Ensayo'];
    expect(todoParts({ items: ['Magic Word', 'Output of the Day', 'Maglaro'] }, sections)).toEqual(['Magic Word', '', '']);
    // Chosen by the teacher; "" is a line for no part, also when its words name one.
    expect(todoParts({ items: ['Mga salita', 'Magic Word'], parts: ['Magic Word', ''] }, sections)).toEqual(['Magic Word', '']);
    // A part that is no longer in the lesson.
    expect(todoParts({ items: ['Kuwento'], parts: ['Bata Break'] }, sections)).toEqual(['']);
  });

  it('finds the lesson’s first To-Do List and the lines naming each part', () => {
    const t = lessonTodo(pages, pages.map((p) => p.section))!;
    expect([t.page, t.pageId, t.block]).toEqual([0, 'p1', 1]);
    expect(t.title).toBeUndefined();
    const titled = pages.map((p, i) => (i ? p : { ...p, blocks: p.blocks!.map((b) => (b.type === 'route' ? { ...b, title: ' Mga Gagawin ' } : b)) }));
    expect(lessonTodo(titled, [])?.title).toBe('Mga Gagawin');
    expect(t.followsParts).toBe(true);
    expect(t.linesNaming('Magic Word')).toEqual([0]);
    expect(t.linesNaming('#OOTD')).toEqual([3]);
    expect(t.linesNaming('Gawain Checklist')).toEqual([]);
    expect(t.linesNaming(null)).toEqual([]);
  });

  it('a list naming no part of the lesson is ticked by hand only; a lesson without one has none', () => {
    const own: LessonPage[] = [{ id: 'a', text: '', section: 'Simula', blocks: [{ type: 'route', items: ['Read the story', 'Answer'] }] }];
    expect(lessonTodo(own, ['Simula'])?.followsParts).toBe(false);
    expect(lessonTodo(pages.slice(1), ['Magic Word', '#OOTD'])).toBeNull();
  });
});

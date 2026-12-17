import { describe, expect, it } from 'vitest';
import { movePartPages, partNote, renamePart, templateLesson, templatesFor } from './lesson-templates';
import { lessonParts } from './lesson-parts';
import { LessonPage } from './models';

describe('one kind of lesson, started from a template', () => {
  it('starts an empty lesson with nothing in it', () => {
    const t = templateLesson('blank');
    expect(t.pages).toEqual([]);
    expect(t.partNotes).toBeUndefined();
  });

  // Plan 07, step 2 (AHA's Q31): English and Math lessons start with AHA's English part names, the Filipino ones next.
  it("offers AHA's routine first, with AHA's English part names first for English and Math", () => {
    expect(templatesFor('math').map((t) => t.key)).toEqual(['aha-en', 'aha', 'story', 'blank']);
    expect(templatesFor('english').map((t) => t.key)).toEqual(['aha-en', 'aha', 'story', 'blank']);
    expect(templatesFor('pagbasa').map((t) => t.key)).toEqual(['aha', 'story', 'blank']);
  });

  it("starts AHA's routine with its 7 parts named, and AHA's line for each", () => {
    const t = templateLesson('aha');
    expect(lessonParts(t.pages).map((p) => p.section)).toEqual(['Gawain Checklist', 'Magic Word', 'Bata Break', 'Kwentalakayan', '#OOTD', 'Pabaong Ensayo', 'Hugot of the Day']);
    expect(t.partNotes?.['Magic Word']).toBe('Mga Bagong Salita at Kahulugan');
  });

  it('starts a story lesson with a part of three reading pages', () => {
    const t = templateLesson('story');
    expect(t.pages.map((p) => p.section)).toEqual(['Kuwento', 'Kuwento', 'Kuwento']);
    expect(partNote('Kuwento', t.partNotes)).toBe('Basahin natin ang kuwento.');
  });
});

describe('parts the teacher names', () => {
  const page = (id: string, section?: string): LessonPage => ({ id, text: id, ...(section ? { section } : {}) });
  const pages = [page('a1', 'Simula'), page('a2', 'Simula'), page('b1', 'Pagsasanay'), page('c1')];

  it('renames a part and moves its line with it', () => {
    const r = renamePart(pages, { Simula: 'Magsimula tayo' }, 'Simula', [0, 1], 'Panimula', 'Magsimula na tayo');
    expect(r.pages.map((p) => p.section)).toEqual(['Panimula', 'Panimula', 'Pagsasanay', undefined]);
    expect(r.partNotes).toEqual({ Panimula: 'Magsimula na tayo' });
    // Pages without a part get a name.
    const named = renamePart(pages, undefined, null, [3, 3], 'Pagninilay', '');
    expect(named.pages[3].section).toBe('Pagninilay');
    expect(named.partNotes).toBeUndefined();
  });

  it('the lines of a To-Do List follow a part to its new name, once no page uses the old one', () => {
    const list: LessonPage = { id: 'l', text: '', section: 'Simula', blocks: [{ type: 'route', items: ['Una', 'Huli'], parts: ['Pagsasanay', ''] }] };
    const parts = (p: LessonPage[]) => p[0].blocks!.map((b) => b.type === 'route' && b.parts);
    const two = [list, { ...pages[2], id: 'x1' }, { ...pages[2], id: 'x2' }];
    expect(two.map((p) => p.section)).toEqual(['Simula', 'Pagsasanay', 'Pagsasanay']);
    expect(parts(renamePart(two, undefined, 'Pagsasanay', [1, 1], 'Ensayo', '').pages), 'one page still has the old name').toEqual([['Pagsasanay', '']]);
    expect(parts(renamePart(two, undefined, 'Pagsasanay', [1, 2], 'Ensayo', '').pages)).toEqual([['Ensayo', '']]);
  });

  it("shows the teacher's line, AHA's own line for its parts, or none", () => {
    expect(partNote('Magic Word', undefined)).toBe('Mga Bagong Salita at Kahulugan');
    expect(partNote('Magic Word', { 'Magic Word': 'Bagong salita!' })).toBe('Bagong salita!');
    expect(partNote('Simula', undefined)).toBe('');
    expect(partNote(undefined, undefined)).toBe('');
  });

  it('moves a whole part up or down', () => {
    const parts = lessonParts(pages);
    expect(movePartPages(pages, parts, 1, -1).map((p) => p.id)).toEqual(['b1', 'a1', 'a2', 'c1']);
    expect(movePartPages(pages, parts, 0, 1).map((p) => p.id)).toEqual(['b1', 'a1', 'a2', 'c1']);
    expect(movePartPages(pages, parts, 0, -1)).toBe(pages);
  });
});

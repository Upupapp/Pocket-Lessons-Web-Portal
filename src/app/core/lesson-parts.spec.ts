import { describe, expect, it } from 'vitest';
import { PAGE_KIND_LABEL, asReadingPage, hasParts, isReadingPage, isTextPage, lessonParts, pageDetail, pageKind, partName } from './lesson-parts';
import { LANGUAGES, LessonPage, MOTHER_TONGUES, languageLabel, lessonLanguage, motherTongueOf } from './models';

describe('lesson language', () => {
  it('offers English, Tag-lish, Tagalog and Mother tongue', () => {
    expect([...LANGUAGES]).toEqual(['English', 'Tag-lish', 'Tagalog', 'Mother tongue']);
  });

  it('shows older lessons under the new choices without changing them', () => {
    expect(lessonLanguage('English')).toBe('English');
    expect(lessonLanguage('Taglish')).toBe('Tag-lish');
    expect(lessonLanguage('Tag-lish')).toBe('Tag-lish');
    expect(lessonLanguage('Filipino')).toBe('Tagalog');
    expect(lessonLanguage(undefined)).toBe('Tagalog');
    // An older regional choice is now that mother tongue.
    expect(lessonLanguage('Cebuano')).toBe('Mother tongue');
  });

  it('keeps the mother tongue by name, listed or typed', () => {
    expect(motherTongueOf('Cebuano')).toBe('Cebuano');
    expect(motherTongueOf('Ibanag')).toBe('Ibanag');
    // Mother tongue chosen, but not yet which one.
    expect(motherTongueOf('Mother tongue')).toBe('');
    expect(motherTongueOf('Tagalog')).toBe('');
    expect(MOTHER_TONGUES.some((t) => t.value === 'Hiligaynon')).toBe(true);
  });

  it('labels the lesson list', () => {
    expect(languageLabel('Tag-lish')).toBe('Tag-lish');
    expect(languageLabel('Waray')).toBe('Mother tongue · Waray');
    expect(languageLabel('Mother tongue')).toBe('Mother tongue');
  });
});

// Made-up pages in the shape the Math reader builds (no text from a real worksheet).
const page = (id: string, section: string | undefined, blocks: LessonPage['blocks']): LessonPage => ({ id, text: 'x', section, blocks });
const pages: LessonPage[] = [
  page('a', 'Gawain Checklist', [{ type: 'text', text: 'Today we count coins.' }, { type: 'route', items: ['Magic Word', 'Bata Break'] }]),
  page('b', 'Magic Word', [{ type: 'terms', items: [{ term: 'Coin', meaning: 'Money' }, { term: 'Amount', meaning: 'How much' }] }]),
  page('c', 'Magic Word', [{ type: 'text', text: 'Remember these words.' }]),
  page('d', 'Bata Break', [
    {
      type: 'set',
      title: 'Bata Break',
      instruction: 'Write the number:',
      answer: 'words',
      items: [
        { n: 1, prompt: '5', answer: 'five' },
        { n: 2, prompt: '7', answer: 'seven' },
      ],
    },
  ]),
];

describe('lesson parts', () => {
  it('groups pages next to each other from the same part of the routine, in order', () => {
    const parts = lessonParts(pages);
    expect(parts.map((p) => [p.title, p.from, p.to, p.pages, p.questions])).toEqual([
      ['Gawain Checklist', 0, 0, 1, 0],
      ['Magic Word', 1, 2, 2, 0],
      ['Bata Break', 3, 3, 1, 2],
    ]);
    expect(parts[1].description).toBe('New Words and Meanings');
  });

  it('gives every part of the routine its formal name', () => {
    expect(partName('#OOTD')).toMatchObject({ title: '#OOTD: Output of the Day', description: 'Main Activity' });
    expect(partName('Pabaong Ensayo').description).toBe('Practice Activity');
    expect(partName('Hugot of the Day').description).toBe('Reflection');
    expect(partName('Kwentalakayan').description).toBe('Lesson Discussion');
    expect(partName('Bonus Round')).toMatchObject({ title: 'Bonus Round', description: 'Lesson Part' });
    expect(partName(undefined).title).toBe('Other Pages');
  });

  it('a story lesson has no parts: its pages stay one plain list', () => {
    const story = [page('s1', undefined, undefined), page('s2', undefined, undefined)];
    expect(hasParts(story)).toBe(false);
    expect(lessonParts(story)).toHaveLength(1);
    expect(hasParts(pages)).toBe(true);
  });

  it('a page added later between parts starts its own part', () => {
    const mixed = [pages[1], page('new', undefined, undefined), pages[2]];
    expect(lessonParts(mixed).map((p) => p.title)).toEqual(['Magic Word', 'Other Pages', 'Magic Word']);
  });
});

describe('page labels', () => {
  it('names a page after what the child sees on it', () => {
    expect(pages.map((p) => pageKind(p))).toEqual(['route', 'terms', 'text', 'activity']);
    expect(pageKind(page('x', 'Kwentalakayan', [{ type: 'text', text: 'Hi' }, { type: 'steps', items: [{ text: 'One' }] }]))).toBe('steps');
    expect(pageKind({ id: 'r', text: 'Mia sells bread.' })).toBe('reading');
  });

  it('calls a page a Reading Page only when the phone shows it as one (no blocks), as the display style does', () => {
    const textPage = pages[2];
    expect(PAGE_KIND_LABEL[pageKind(textPage)]).toBe('Text Page');
    expect(isReadingPage(textPage)).toBe(false);
    expect(isTextPage(textPage)).toBe(true);
    expect(isTextPage(pages[0]), 'words with a list are a list page').toBe(false);
    expect(isReadingPage({ id: 'r', text: 'Mia sells bread.' })).toBe(true);
    expect(isReadingPage({ id: 'e', text: '', blocks: [] }), 'no blocks left: a reading page').toBe(true);
  });

  it('makes a Text Page a reading page with the same words, paragraph after paragraph', () => {
    const tp: LessonPage = { id: 't', text: 'old', section: 'Bata Break', audioId: 'aud_1', blocks: [{ type: 'text', text: 'Mia sells bread.' }, { type: 'text', text: 'Help Mia.' }] };
    const r = asReadingPage(tp);
    expect(r).toEqual({ id: 't', text: 'Mia sells bread.\nHelp Mia.', section: 'Bata Break', audioId: 'aud_1' });
    expect('blocks' in r).toBe(false);
    expect(pageKind(r)).toBe('reading');
    expect(asReadingPage(pages[0]), 'other pages stay as they are').toBe(pages[0]);
  });

  it('adds the detail a teacher scans for', () => {
    expect(pageDetail(pages[0])).toBe('2 items');
    expect(pageDetail(pages[1])).toBe('2 words');
    expect(pageDetail(pages[3])).toBe('2 questions · Word tiles');
    expect(pageDetail({ id: 'r', text: 'Ang pusa ay nasa bubong' })).toBe('5 words');
    expect(pageDetail({ id: 'e', text: '' })).toBe('No words yet');
  });
});

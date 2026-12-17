import { describe, expect, it } from 'vitest';
import { Lesson, LessonPage } from './models';
import { copiedLesson, pastedPage } from './page-clipboard';

const page: LessonPage = {
  id: 'pg_1',
  text: 'Si Ana ay may tindahan.',
  section: 'Bata Break',
  audioId: 'aud_1',
  audioBytes: 900,
  audioSeconds: 4,
  timings: [0, 300, 600, 900, 1200],
  pictureId: 'img_1',
  pictureBytes: 5000,
  blocks: [
    {
      type: 'set',
      title: 'Hear and Find',
      instruction: 'Pakinggan',
      answer: 'choice',
      kind: 'hear',
      items: [
        { n: 1, prompt: '5', answer: '5', audioId: 'aud_2', audioBytes: 300, audioSeconds: 1 },
        { n: 2, prompt: '7', answer: '7' },
      ],
    },
  ],
};

describe('pastedPage', () => {
  it('gives the copy a new id and its own files', () => {
    const p = pastedPage(page, { aud_1: 'aud_9', img_1: 'img_9', aud_2: 'aud_8' });
    expect(p.id).not.toBe('pg_1');
    expect(p.audioId).toBe('aud_9');
    expect(p.pictureId).toBe('img_9');
    expect(p.timings).toEqual(page.timings);
    const set = p.blocks![0];
    expect(set.type === 'set' && set.items[0].audioId).toBe('aud_8');
    // The original page is untouched.
    expect(page.audioId).toBe('aud_1');
  });

  it('leaves out a file that could not be copied, with its timing', () => {
    const p = pastedPage(page, { img_1: 'img_9' });
    expect(p.audioId).toBeUndefined();
    expect(p.audioBytes).toBeUndefined();
    expect(p.timings).toBeUndefined();
    expect(p.pictureId).toBe('img_9');
    const set = p.blocks![0];
    expect(set.type === 'set' && set.items[0].audioId).toBeUndefined();
    expect(p.text).toBe(page.text);
  });
});

describe('copiedLesson', () => {
  const lesson = {
    id: 'lsn_1',
    title: 'Ang Tindahan',
    pages: [page],
    activities: [{ id: 'act_1', prompt: 'Alin?', choices: ['a', 'b'], answer: 0, audioId: 'aud_3', audioBytes: 10, choiceMedia: [{ pictureId: 'img_2', pictureBytes: 20 }, { audioId: 'aud_4', audioBytes: 30 }] }],
  } as unknown as Lesson;

  it('has new ids and its own files, on its pages, its questions and their choices', () => {
    const c = copiedLesson(lesson, { aud_1: 'aud_91', aud_2: 'aud_92', aud_3: 'aud_93', aud_4: 'aud_94', img_1: 'img_91', img_2: 'img_92' });
    expect([c.id, c.pages[0].id, c.activities[0].id].some((id) => ['lsn_1', 'pg_1', 'act_1'].includes(id))).toBe(false);
    expect(c.pages[0].audioId).toBe('aud_91');
    expect(c.activities[0].audioId).toBe('aud_93');
    expect(c.activities[0].choiceMedia).toEqual([{ pictureId: 'img_92', pictureBytes: 20 }, { audioId: 'aud_94', audioBytes: 30 }]);
    // The lesson it was made from is untouched.
    expect(lesson.activities[0].audioId).toBe('aud_3');
  });

  it('leaves out a file that could not be copied', () => {
    const c = copiedLesson(lesson, { img_1: 'img_91' });
    expect(c.activities[0].audioId).toBeUndefined();
    expect(c.activities[0].choiceMedia).toEqual([{}, {}]);
  });
});

import { describe, expect, it } from 'vitest';
import { LessonPage } from './models';
import { pastedPage } from './page-clipboard';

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

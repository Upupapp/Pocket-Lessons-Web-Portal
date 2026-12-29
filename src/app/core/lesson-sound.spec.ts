import { describe, expect, it } from 'vitest';
import { newFormatSet, withQuestions } from './child-tasks';
import { heardAgain, silentChoices, silentParts, soundsOn, withNoSound, withoutSound } from './lesson-sound';
import { Activity, Block, LessonPage, SetBlock, SetItem } from './models';

const item = (n: number, over: Partial<SetItem> = {}): SetItem => ({ n, prompt: `Bilang ${n}`, answer: String(n), ...over });
const set = (kind: SetBlock['kind'], items: SetItem[], over: Partial<SetBlock> = {}): SetBlock => ({ type: 'set', kind, title: 'Gawain', instruction: 'Makinig.', answer: 'choice', items, ...over });
const page = (id: string, over: Partial<LessonPage> = {}): LessonPage => ({ id, text: '', ...over });
const onPage = (b: Block, over: Partial<LessonPage> = {}) => page('p', { blocks: [b], ...over });
const sounds = (over: Partial<Activity> = {}): Activity => ({ id: 'q', prompt: 'Alin ang tunog ng aso?', choices: ['', '', 'pusa'], answer: 0, choiceMedia: [{ audioId: 'a' }, { sound: true }, {}], ...over });

describe('where a child should hear the teacher', () => {
  it('a reading page and a song; a list or a page of text needs no voice', () => {
    expect(soundsOn(page('p', { text: 'Si Ana.' }))).toEqual({ total: 1, silent: 1 });
    expect(soundsOn(page('p', { text: 'Si Ana.', audioId: 'a' }))).toEqual({ total: 1, silent: 0 });
    expect(soundsOn(page('p', { text: 'La la', song: { title: 'Awit', verses: [{ lines: ['La la'] }] } }))).toEqual({ total: 1, silent: 1 });
    expect(soundsOn(onPage({ type: 'bullets', items: ['Isa'] }))).toEqual({ total: 0, silent: 0 });
  });

  it('every item of Hear and Find, a Speaking Task and a Role-Play, on the phone or on paper', () => {
    for (const kind of ['hear', 'speak', 'role'] as const) {
      expect(soundsOn(onPage(set(kind, [item(1, { audioId: 'a' }), item(2)]))), kind).toEqual({ total: 2, silent: 1 });
    }
    expect(soundsOn(onPage(set('hear', [item(1)], { where: 'paper' })))).toEqual({ total: 1, silent: 1 });
    // Other activities may have a recording, and never need one.
    expect(soundsOn(onPage(set('story', [item(1)])))).toEqual({ total: 0, silent: 0 });
  });

  it('an answer that is only a sound, at the end of the lesson or inside a part', () => {
    expect(silentChoices(sounds())).toEqual([1]);
    expect(silentChoices(sounds({ choices: ['', 'ibon', 'pusa'] })), 'words are enough').toEqual([]);
    expect(soundsOn(onPage(withQuestions(newFormatSet('quiz'), [sounds()])))).toEqual({ total: 2, silent: 1 });
  });
});

describe('the parts without a recording', () => {
  const lesson = {
    pages: [
      page('p1', { text: 'Si Ana ay may maliit na tindahan sa kanto.' }),
      page('p2', { text: 'Apat.', audioId: 'a' }),
      page('p3', { blocks: [set('hear', [item(1), item(2, { audioId: 'b' })], { title: 'Hanapin' })], voice: 'none' as const }),
    ],
    activities: [sounds()],
  };

  it('are listed in lesson order, each with its place and what is missing', () => {
    expect(silentParts(lesson).map((s) => [s.id, s.where, s.what, s.marked])).toEqual([
      ['p1', 'Page 1 · “Si Ana ay may maliit na tind…”', 'Needs your voice', false],
      ['p3', 'Page 3 · Hanapin', '1 of 2 not recorded yet', true],
      ['q', 'Activity 1 · “Alin ang tunog ng aso?”', 'Choice B is not recorded yet', false],
    ]);
    expect([withoutSound(1), withoutSound(3)]).toEqual(['1 part without sound', '3 parts without sound']);
  });

  it('can be published without sound, and wait for a recording again', () => {
    const on = { ...lesson, ...withNoSound(lesson, ['p1', 'q'], true) };
    expect(silentParts(on).map((s) => s.marked)).toEqual([true, true, true]);
    const off = withNoSound(on, ['p1', 'p3'], false);
    expect(off.pages.map((p) => p.voice)).toEqual([undefined, undefined, undefined]);
    expect('voice' in off.pages[0]).toBe(false);
    expect(off.activities[0].voice).toBe('none');
  });

  it('a page the computer reads keeps its voice when it is not published without sound', () => {
    const read = { pages: [page('p1', { text: 'Isa.', audioId: 'a', voice: 'computer' })], activities: [] };
    expect(withNoSound(read, ['p1'], false).pages[0].voice).toBe('computer');
  });

  it('a new recording on a page takes the mark off; other changes keep it', () => {
    const p = page('p1', { text: 'Isa.', voice: 'none' });
    expect(heardAgain(p, { ...p, text: 'Dalawa.' }).voice).toBe('none');
    expect(heardAgain(p, { ...p, audioId: 'a' }).voice).toBeUndefined();
    const hear = lesson.pages[2];
    expect(heardAgain(hear, { ...hear, blocks: [set('hear', [item(1, { audioId: 'c' }), item(2, { audioId: 'b' })])] }).voice).toBeUndefined();
  });
});

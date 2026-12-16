import { describe, expect, it } from 'vitest';
import { ownWork } from './class-results';
import { lessonIssues } from './lesson-checks';
import { Learner, Lesson, LessonResult, SetBlock, SetItem } from './models';
import { newKindSet } from './number-activities';
import { Board, OwnKind, asParagraph, askedOf, guideMove, isMainIdea, ownProblem, stagesOf, threeInARow, usedWords, wordTrouble, writesOnPhone } from './own-words';
import { isPaper, paperKind, paperLine } from './paper';

const OWN: OwnKind[] = ['tictac', 'lettermap', 'talk', 'picture', 'wordmap', 'whatsnext', 'paragraph'];
const item = (extra: Partial<SetItem>): SetItem => ({ n: 1, prompt: 'Q', answer: '', ...extra });

describe('AHA’s talking and writing activities', () => {
  it('are read by the teacher: an app from before them opens them as paper activities', () => {
    for (const k of OWN) for (const english of [false, true]) {
      const set = newKindSet(k, english);
      expect([set.where, set.paper, isPaper(set), writesOnPhone(set), paperKind(set)], k).toEqual(['paper', 'phone', true, true, 'phone']);
      for (const x of set.items) expect(ownProblem(k, x) === '' && x.prompt.trim(), k).toBeTruthy();
      expect(stagesOf(k, set.items[0]).length, k).toBeGreaterThan(0);
      expect(askedOf(k, set.items), k).toBeGreaterThan(0);
    }
    expect(writesOnPhone({ ...newKindSet('talk'), paper: 'notebook' })).toBe(false);
  });

  it('follow the order of AHA’s steps', () => {
    const order = (k: OwnKind, it: SetItem) => stagesOf(k, it).map((s) => s.do);
    expect(order('paragraph', newKindSet('paragraph').items[0])).toEqual(['text', 'main', 'words', 'sentences', 'read']);
    expect(order('picture', newKindSet('picture').items[0])).toEqual(['words', 'sentences', 'read']);
    expect(order('picture', item({ count: 2, groups: 0 }))).toEqual(['words', 'read']);
    expect(order('wordmap', newKindSet('wordmap').items[0])).toEqual(['pick', 'words', 'sentences']);
    expect(order('wordmap', item({ cards: ['ulan'] })), 'one word: nothing to choose').toEqual(['words']);
    expect(order('whatsnext', newKindSet('whatsnext').items[0])).toEqual(['turns', 'read']);
    expect(order('tictac', newKindSet('tictac').items[0])).toEqual(['game', 'words', 'words']);
    expect(askedOf('paragraph', newKindSet('paragraph').items)).toBe(9);
  });

  it('only the letter is looked at, never the spelling', () => {
    const b = { do: 'words', n: 3, starts: 'B' } as const;
    expect(wordTrouble(b, 'bola', [], false)).toBe('');
    expect(wordTrouble(b, 'Bahayy', [], false)).toBe('');
    expect(wordTrouble(b, 'mesa', [], false)).toContain('Nagsisimula dapat sa B');
    expect(wordTrouble(b, 'b', [], true)).toBe('Write a whole word.');
    expect(wordTrouble(b, 'BOLA', [{ t: 'bola', k: 'word' }], true)).toContain('already');
    expect(wordTrouble({ do: 'words', n: 1, has: 'M' }, 'lima', [], false)).toBe('');
    expect(wordTrouble({ do: 'words', n: 4 }, 'kahit ano', [], false), 'related words: every answer is accepted').toBe('');
  });

  it('the sentences become a paragraph, and the words used in them are found', () => {
    expect(asParagraph(['kailangan nila ang araw', 'Berde ang dahon.', ' '])).toBe('Kailangan nila ang araw. Berde ang dahon.');
    expect(usedWords('Dala ni Ana ang payong.', ['payong', 'ulap'])).toEqual([false, false, false, false, true]);
    expect(isMainIdea(item({ answer: 'halaman', accept: ['mga halaman'] }), ' Mga Halaman ')).toBe(true);
  });

  it('tic tac toe: three in a row, and a guide that can be beaten', () => {
    expect(threeInARow([0, 0, 0, 1, 1, null, null, null, null])).toEqual([0, 1, 2]);
    expect(threeInARow([0, 1, 0, 1, 1, 0, 0, 0, 1])).toBeNull();
    const b: Board = Array(9).fill(null) as Board;
    for (let turn = 0; turn < 9; turn++) {
      const at = turn % 2 ? guideMove(b, turn) : b.findIndex((v) => v === null);
      expect(b[at], `${turn}`).toBeNull();
      b[at] = (turn % 2) as 0 | 1;
    }
    // Two of the child's in a row and one box open: stopped on the guide's second turn, not on its third.
    expect(guideMove([0, 0, null, null, 1, null, null, null, null], 3)).toBe(2);
    expect(guideMove([0, 0, null, null, 1, null, 1, null, 0], 5)).not.toBe(2);
  });

  it('the picture, the text and the letters are asked for before publishing', () => {
    const lesson = (set: SetBlock, pictureId?: string) =>
      ({ id: 'l', title: 'T', subject: 'pagbasa', pages: [{ id: 'p', text: 'x', blocks: [set], ...(pictureId ? { pictureId } : {}) }], activities: [], classIds: ['c'] }) as unknown as Lesson;
    const told = (set: SetBlock, pic?: string) => lessonIssues(lesson(set, pic), 0, true).filter((i) => i.required).map((i) => i.what);
    expect(told(newKindSet('picture'))).toEqual(['Add the picture the child looks at']);
    expect(told(newKindSet('picture'), 'img')).toEqual([]);
    const noText = newKindSet('paragraph');
    noText.items[0].text = '';
    expect(told(noText)).toEqual(['Question 1: Write the text the child reads']);
    for (const k of OWN.filter((x) => x !== 'picture')) expect(told(newKindSet(k)), k).toEqual([]);
  });

  it('what a child wrote reaches the teacher’s Results, newest first', () => {
    const r = (id: string, at: string, own?: { t: string }[]) => ({ id, learnerId: 'a', lessonId: 'l', completedAt: at, correct: 0, questions: 0, seconds: 1, paper: [{ page: 'p', title: 'Mind Map', items: 3, seconds: 60, ...(own ? { own } : {}) }] }) as unknown as LessonResult;
    const rows = ownWork([r('1', '2026-12-16T08:00:00Z', [{ t: 'bola' }]), r('2', '2026-12-16T09:00:00Z', [{ t: 'aso' }]), r('3', '2026-12-16T10:00:00Z')], [{ id: 'a', name: 'Bea', surname: 'Santos', grade: 1 } as unknown as Learner], []);
    expect(rows.map((x) => [x.resultId, x.own[0].t])).toEqual([['2', 'aso'], ['1', 'bola']]);
    expect(paperLine({ page: 'p', title: 'Mind Map', items: 3, seconds: 60, own: [{ t: 'bola' }] })).toBe('Mind Map · Written on the phone in 1 min · not checked yet');
  });
});

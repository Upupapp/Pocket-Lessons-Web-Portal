import { describe, expect, it } from 'vitest';
import { FORMAT_KINDS } from './child-tasks';
import { isRightAnswer } from './math-import';
import { SetItem } from './models';
import { isOwn } from './own-words';
import { AHA_GUIDES, KINDS, OTHER_KINDS, buildItem, finishSet, guideSeconds, newKindSet, nextItem } from './number-activities';
import {
  TARL_KINDS,
  TarlKind,
  clapWords,
  corrected,
  expandCards,
  expandParts,
  fitsEnds,
  othersOf,
  placed,
  sharedEnding,
  shownAnswer,
  splitSyllables,
  syllableChart,
  tarlProblem,
  matStart,
  oralChart,
  wrongWords,
} from './tarl-activities';

const item = (extra: Partial<SetItem>): SetItem => ({ n: 1, prompt: '', answer: '', ...extra });

describe('AHA’s TaRL activities', () => {
  it('every activity starts ready to play: each question has its words and its answer, and nothing to repair', () => {
    for (const english of [false, true]) {
      for (const k of TARL_KINDS) {
        const set = newKindSet(k.key, english);
        expect(set.title && set.instruction && set.answer === k.answer, k.key).toBeTruthy();
        for (const it of set.items) {
          expect(it.prompt.trim() && (isOwn(k.key) || it.answer.trim()), `${k.key} ${it.n}`).toBeTruthy();
          expect(tarlProblem(k.key, it), `${k.key} ${it.n}`).toBe('');
          if (!isOwn(k.key)) expect(isRightAnswer(set.answer, it, it.answer), `${k.key} ${it.n}`).toBe(true);
          if (it.choices) expect(it.choices, `${k.key} ${it.n}`).toContain(it.answer);
        }
        expect(guideSeconds([{ blocks: [set] }]), k.key).toBe(k.minutes![1] * 60);
      }
    }
    expect(KINDS.filter((k) => k.group).length).toBe(36);
  });

  it('are sorted by AHA’s guides and learning levels, each activity in one place only', () => {
    const inGuides = AHA_GUIDES.flatMap((g) => g.levels.flatMap((l) => l.kinds));
    for (const k of TARL_KINDS) expect(inGuides, k.key).toContain(k);
    const all = [...inGuides, ...OTHER_KINDS].map((k) => k.key);
    expect(new Set(all).size).toBe(all.length);
    expect([...all, ...FORMAT_KINDS.map((k) => k.key), 'practice'].sort()).toEqual(KINDS.map((k) => k.key).sort());
    expect(AHA_GUIDES.map((g) => g.levels.map((l) => l.level))).toEqual([
      ['Number Knowledge', 'Addition + Subtraction', 'Multiplication + Division'],
      ['Whole Class', 'Beginner + Letter', 'Word + Paragraph'],
    ]);
    // AHA's numeracy list has 24 activities and all are here; of its 21 for literacy, 14 have a button of their own.
    expect(AHA_GUIDES.map((g) => g.levels.reduce((n, l) => n + l.kinds.length, 0))).toEqual([24, 14]);
  });

  it('Number Expansion: the number’s own cards and three that look like a mistake', () => {
    expect(expandParts(605)).toEqual([600, 5]);
    expect(expandParts(9328)).toEqual([9000, 300, 20, 8]);
    for (const n of [47, 328, 605, 9328, 100]) {
      const cards = expandCards(n);
      for (const p of expandParts(n)) expect(cards, `${n}`).toContain(String(p));
      expect(new Set(cards).size, `${n}: no card twice`).toBe(cards.length);
      expect(cards.length, `${n}`).toBe(expandParts(n).length + 3);
    }
    const it = buildItem('expand', item({ prompt: '328' }));
    expect(it.answer).toBe('300 20 8');
    expect(shownAnswer('expand', it.answer)).toBe('300 + 20 + 8');
  });

  it('addition and subtraction: the numbers fit the picture, and the words and the answer follow them', () => {
    const made = (k: TarlKind, extra: Partial<SetItem>, en = false) => buildItem(k, item(extra), en);
    expect(made('nine', { op: 'take', total: 30, take: 4 })).toMatchObject({ total: 9, take: 4, answer: '5', prompt: 'May 9 na patpat. Alisin ang 4. Ilan ang natira?' });
    expect(made('nine', { op: 'add', take: 12 })).toMatchObject({ take: 9, answer: '18' });
    expect(made('addsticks', { op: 'add', total: 27, take: 15 }, true)).toMatchObject({ answer: '42', prompt: 'There are 27 sticks. Add 15 more. How many altogether?' });
    expect(made('addsticks', { op: 'add', total: 80, take: 60 })).toMatchObject({ take: 19, answer: '99' });
    expect(made('addsticks', { op: 'take', total: 12, take: 40 })).toMatchObject({ take: 12, answer: '0' });
    expect(made('addmoney', { op: 'take', total: 352, take: 127 })).toMatchObject({ answer: '225' });
    expect(made('addmoney', { op: 'add', total: 4000, take: 5 })).toMatchObject({ total: 998, take: 1, answer: '999' });
    expect(made('oral', { op: 'take', total: 15, take: 6 })).toMatchObject({ answer: '9', prompt: '15 − 6 = ?' });
    expect(made('oral', { op: 'take', total: 4, take: 6 })).toMatchObject({ take: 4, answer: '0' });
    // Both numbers lie in the places when adding; only the first when taking away.
    expect(matStart('addsticks', made('addsticks', { op: 'add', total: 27, take: 15 }))).toEqual([{ first: 2, count: 3 }, { first: 7, count: 12 }]);
    expect(matStart('addmoney', made('addmoney', { op: 'take', total: 352, take: 127 })).map((p) => p.count)).toEqual([3, 5, 2]);
  });

  it('the oral chart fills up one box at a time', () => {
    const ch = oralChart(newKindSet('oral').items, 4);
    expect([ch.rows, ch.cols]).toEqual([[3, 6], [2, 4, 5]]);
    expect(ch.cells).toEqual([['done', 'done', 'done'], ['done', 'now', 'later']]);
    expect(ch.answers[1][1]).toBe('10');
    const many = Array.from({ length: 10 }, (_, i) => buildItem('oral', item({ n: i + 1, op: 'add', total: i, take: i })));
    for (let at = 0; at < 10; at++) {
      const c = oralChart(many, at);
      expect(c.rows.length === 4 && c.cols.length === 5 && c.rows.includes(at) && c.cols.includes(at), `${at}`).toBe(true);
    }
  });

  it('a word is split into Filipino syllables, and all of them are on the chart', () => {
    expect(splitSyllables('mesa')).toEqual(['me', 'sa']);
    expect(splitSyllables('lapis')).toEqual(['la', 'pis']);
    expect(splitSyllables('mangga')).toEqual(['mang', 'ga']);
    expect(splitSyllables('maaga')).toEqual(['ma', 'a', 'ga']);
    for (const w of ['mesa', 'lapis', 'mangga', 'maaga', 'bintana', 'eskwela']) {
      const s = splitSyllables(w);
      expect(s.join(''), w).toBe(w);
      const chart = syllableChart(s);
      for (const x of s) expect(chart, `${w}: ${x}`).toContain(x);
      expect(chart.length % 5, w).toBe(0);
      expect(chart.length, w).toBeLessThanOrEqual(40);
    }
    expect(tarlProblem('syllables', item({ prompt: 'mesa', answer: 'me' }))).toContain('do not make the word');
  });

  it('the same nine cards stay in the same places for every question, also after one is added', () => {
    const set = newKindSet('flip');
    set.items.push(nextItem(set));
    const done = finishSet(set);
    expect(done.items[0].cards).toHaveLength(9);
    expect(new Set(done.items.map((i) => i.cards!.join(' '))).size).toBe(1);
    for (const i of done.items) {
      expect(i.cards).toContain(i.answer);
      expect(i.choices).toHaveLength(3);
      expect(i.choices).toContain(i.answer);
    }
  });

  it('the right choice moves from question to question, and the other two are found wherever it stands', () => {
    expect([1, 2, 3].map((n) => placed(n, 'a', ['b', 'c']).indexOf('a'))).toEqual([1, 2, 0]);
    expect(othersOf(item({ n: 2, answer: 'a', choices: placed(2, 'a', ['b', 'c']) }))).toEqual(['b', 'c']);
    expect(othersOf(item({ n: 5, answer: 'a', choices: ['a', 'b', 'c'] })), 'a question that took another number').toEqual(['b', 'c']);
    expect(othersOf(item({ n: 2, answer: 'a', choices: ['a', 'c', 'a'] })), 'a word typed the same as the answer').toEqual(['a', 'c']);
  });

  it('Correct the Incorrect: finds the wrong word and puts the sentence right', () => {
    expect(wrongWords('Ang araw ay lumalabas sa gabi.', 'gabi')).toEqual([5]);
    expect(wrongWords('Ang araw ay lumalabas sa gabi.', 'umaga')).toEqual([]);
    expect(corrected('Ang araw ay lumalabas sa gabi.', 'gabi', 'umaga')).toBe('Ang araw ay lumalabas sa umaga.');
    expect(corrected('Malamig ang apoy.', 'malamig', 'mainit')).toBe('Mainit ang apoy.');
    expect(tarlProblem('correct', item({ prompt: 'Malamig ang apoy.', wrong: 'basa', answer: 'Mainit' }))).toContain('not in the sentence');
  });

  it('Word Building takes a word with the right first and last letters, and Rhyming Words marks the ending', () => {
    expect(fitsEnds('bata', 'b', 'a')).toBe(true);
    expect(fitsEnds('Bata', 'b', 'a')).toBe(true);
    expect(fitsEnds('mata', 'b', 'a')).toBe(false);
    expect(fitsEnds('ba', 'ba', '')).toBe(false);
    expect(tarlProblem('build', item({ prompt: 'b____a', answer: 'bata', accept: ['mata'] }))).toBe('“mata” does not start with “b” and end with “a”');
    expect(sharedEnding('bata', 'mata')).toBe('ata');
    expect(sharedEnding('bata', 'lobo')).toBe('');
  });

  it('numbers stay within what the child’s screen can show', () => {
    const made = (k: TarlKind, extra: Partial<SetItem>) => buildItem(k, item(extra));
    expect(made('chart', { answer: '250' }).answer).toBe('100');
    expect(made('clap', { answer: '0' }).answer).toBe('1');
    expect(made('money', { answer: '4000' }).prompt).toBe('₱999');
    expect(made('mindmap', { total: 12, take: 15 })).toMatchObject({ take: 12, answer: '0' });
    expect(made('mindmap', { op: 'times', total: 12, take: 6 })).toMatchObject({ take: 6, answer: '2', prompt: '6 × __ = 12' });
    expect(made('times', { groups: 6, total: 12 })).toMatchObject({ prompt: '6 × 2 = ?', answer: '12' });
    expect(clapWords(34)).toBe('3 palakpak at 4 pitik');
    expect(clapWords(21, true)).toBe('2 claps and 1 snap');
    expect(clapWords(30)).toBe('3 palakpak');
  });
});

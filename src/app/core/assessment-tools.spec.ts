import { describe, expect, it } from 'vitest';
import { Draft, PARTS, ToolText, changesIn, newIn, readDraft, sameText, toDraft, toolPath } from './assessment-tools';

/** Made-up cards: none of these words, numbers or items are AHA's. */
const READING: ToolText = {
  story: ['Sample line one.', 'Sample line two.'],
  questions: ['Sample question one?', 'Sample question two?'],
  paragraph: ['Short sample.', 'Second sample.'],
  words: ['alpha', 'beta', 'gamma'],
  letters: ['x', 'y', 'z'],
};
const NUMBERS: ToolText = {
  oneDigit: [1, 2, 3],
  twoDigit: [11, 12],
  subtraction: [
    [50, 20],
    [90, 45],
  ],
  division: [[60, 6]],
  problems: ['Sample problem?'],
};
const ITEMS: ToolText = Object.fromEntries(PARTS.alpabasa.map((p) => [p.key, Array.from({ length: p.max }, (_, i) => `i${i}`)]));

const problemsOf = (tool: 'literacy' | 'numeracy' | 'alpabasa', text: ToolText, change: (d: Draft) => void) => {
  const draft = toDraft(tool, text);
  change(draft);
  return readDraft(tool, draft).problems;
};

describe('a card in boxes', () => {
  it('reads back exactly as it was', () => {
    for (const [tool, text] of [
      ['literacy', READING],
      ['numeracy', NUMBERS],
      ['alpabasa', ITEMS],
    ] as const) {
      const back = readDraft(tool, toDraft(tool, text));
      expect(back.problems).toEqual({});
      expect(back.text).toEqual(text);
      expect(sameText(back.text, text)).toBe(true);
    }
  });

  it('gives a subtraction and a division two boxes each', () => {
    expect(toDraft('numeracy', NUMBERS)['subtraction']).toEqual(['50', '20', '90', '45']);
  });

  it('tidies spaces and leaves empty boxes out', () => {
    const draft = toDraft('literacy', READING);
    draft['story'] = ['  Sample   line one. ', '', 'Sample line two.', ' '];
    draft['words'] = ['alpha', '', 'gamma', '   '];
    const { text, problems } = readDraft('literacy', draft);
    expect(problems).toEqual({});
    expect(text['story']).toEqual(READING['story']);
    expect(text['words']).toEqual(['alpha', 'gamma']);
  });

  it('leaves out a pair with both boxes empty', () => {
    const draft = toDraft('numeracy', NUMBERS);
    draft['subtraction'] = ['50', '20', '', ''];
    expect(readDraft('numeracy', draft)).toEqual({ text: { ...NUMBERS, subtraction: [[50, 20]] }, problems: {} });
  });
});

describe('what is wrong, in plain words', () => {
  it('needs something in every part', () => {
    expect(problemsOf('literacy', READING, (d) => (d['words'] = ['', '']))).toEqual({ words: 'The card needs at least one word.' });
    expect(problemsOf('literacy', READING, (d) => (d['story'] = ['']))).toEqual({ story: 'The card needs at least one story paragraph.' });
  });

  it('keeps to the space on the card', () => {
    expect(problemsOf('literacy', READING, (d) => (d['letters'] = ['abcdefgh']))).toEqual({ letters: 'A letter can be 6 characters long at most.' });
    expect(problemsOf('literacy', READING, (d) => (d['questions'] = Array(7).fill('Q?')))).toEqual({ questions: 'The card takes 6 questions at most.' });
  });

  it('takes 1-digit and 2-digit numbers only where they belong', () => {
    expect(problemsOf('numeracy', NUMBERS, (d) => (d['oneDigit'] = ['4', 'a']))).toEqual({ oneDigit: 'A 1-digit number is 0 to 9.' });
    expect(problemsOf('numeracy', NUMBERS, (d) => (d['twoDigit'] = ['9']))).toEqual({ twoDigit: 'A 2-digit number is 10 to 99.' });
  });

  it('keeps the bigger number on top, or inside the bracket', () => {
    expect(problemsOf('numeracy', NUMBERS, (d) => (d['subtraction'] = ['20', '50']))).toEqual({ subtraction: 'The top number is the bigger one.' });
    expect(problemsOf('numeracy', NUMBERS, (d) => (d['division'] = ['5', '60']))).toEqual({ division: 'The number inside the bracket is the bigger one.' });
    expect(problemsOf('numeracy', NUMBERS, (d) => (d['division'] = ['60', '0']))).toEqual({ division: 'Nothing can be divided by 0.' });
    expect(problemsOf('numeracy', NUMBERS, (d) => (d['subtraction'] = ['50', '']))).toEqual({ subtraction: 'A subtraction needs both numbers.' });
  });

  it('keeps every Alpabasa item, as AHA’s file has a column for each', () => {
    const bad = problemsOf('alpabasa', ITEMS, (d) => (d['sight'] = ['i0', '', 'i2', 'i3', 'i4']));
    expect(bad['sight']).toContain('a column for each of the 5 sight words');
    expect(Object.keys(bad)).toEqual(['sight']);
  });
});

describe('what is different from the original', () => {
  it('points out only the new items, wherever the others moved to', () => {
    expect(newIn(['beta', 'alpha', 'delta'], ['alpha', 'beta', 'gamma'])).toEqual([false, false, true]);
    expect(newIn([[50, 20], [50, 21]], [[50, 20]])).toEqual([false, true]);
    // The same word twice: the original has it once.
    expect(newIn(['alpha', 'alpha'], ['alpha', 'beta'])).toEqual([false, true]);
  });

  it('says it in a few words', () => {
    const edited: ToolText = { ...READING, story: ['Another line.'], questions: ['Sample question one?', 'A new one?'], words: ['alpha', 'delta', 'epsilon'] };
    expect(changesIn('literacy', edited, READING)).toEqual(['the story', '1 question', '2 words']);
    expect(changesIn('literacy', READING, READING)).toEqual([]);
    expect(changesIn('literacy', { ...READING, words: ['gamma', 'beta', 'alpha'] }, READING)).toEqual(['the order of the words']);
    expect(changesIn('numeracy', { ...NUMBERS, division: [] }, NUMBERS)).toEqual(['1 division']);
  });
});

it('asks the server for one card by its tool, language and number', () => {
  expect(toolPath({ tool: 'numeracy', lang: 'en', card: 3 })).toBe('/assessment-tools/numeracy/en/3');
});

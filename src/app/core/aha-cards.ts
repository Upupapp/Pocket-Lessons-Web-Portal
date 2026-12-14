/**
 * AHA's TaRL Literacy Assessment Tools (Plan 05, step 8): three cards each in Filipino, Cebuano and English. The text
 * itself comes from the Pocket Lessons server (GET /assessments/cards), word for word as AHA wrote it.
 */
export type AhaLang = 'fil' | 'ceb' | 'en';

export interface AhaLanguage {
  key: AhaLang;
  name: string;
  /** The headings printed on the card (the Cebuano cards have none over the questions). */
  story: string;
  questions: string;
  paragraph: string;
  words: string;
  letters: string;
}

export interface AhaCard {
  lang: AhaLang;
  no: number;
  /** The story by paragraph, and the paragraph by line. */
  story: string[];
  questions: string[];
  paragraph: string[];
  /** Nine words (three rows of three) and ten letters (two rows of five). */
  words: string[];
  letters: string[];
}

export interface AhaCards {
  languages: AhaLanguage[];
  cards: AhaCard[];
}

/** What the teacher marked on the card. Words and letters are their places on the card, from 0. */
export interface CardMarks {
  story: boolean;
  questions: boolean[];
  paragraph: boolean;
  words: number[];
  letters: number[];
}

export type Round = 'bl' | 'ml' | 'el';
export const ROUND_NAME: Record<Round, string> = { bl: 'Baseline', ml: 'Midline', el: 'Endline' };

/** The round a check today is most likely for, by AHA's usual months (Q13): June to August Baseline, September and
 *  October Midline, then Endline. The teacher can pick another. */
export function roundNow(d = new Date()): Round {
  const m = d.getMonth();
  return m >= 5 && m <= 7 ? 'bl' : m === 8 || m === 9 ? 'ml' : 'el';
}

// ---------------------------------------------------------------- numeracy (Plan 05, step 7)

/** AHA's TaRL Numeracy cards: three Pagbilang (Filipino) and three English (GET /numeracy-checks/cards). */
export type NumLang = 'fil' | 'en';

export interface NumLanguage {
  key: NumLang;
  name: string;
  /** The set's title in AHA's file: PAGBILANG or NUMERACY. */
  title: string;
}

export interface NumCard {
  lang: NumLang;
  no: number;
  /** 1-Digit: eight numbers, four rows of two. 2-Digit: ten numbers, five rows of two. */
  oneDigit: number[];
  twoDigit: number[];
  /** [top, bottom]: top minus bottom. */
  subtraction: [number, number][];
  /** [dividend, divisor]: the number inside the bracket, and the one outside it. */
  division: [number, number][];
  problems: string[];
}

export interface NumCards {
  languages: NumLanguage[];
  heads: { oneDigit: string; twoDigit: string; subtraction: string; division: string; problems: string };
  cards: NumCard[];
}

/** What the teacher marked on a numeracy card. Numbers are their places on the card, from 0. */
export interface NumMarks {
  oneDigit: number[];
  twoDigit: number[];
  subtraction: boolean[];
  division: boolean[];
  problems: boolean[];
}

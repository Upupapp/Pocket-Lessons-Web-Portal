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

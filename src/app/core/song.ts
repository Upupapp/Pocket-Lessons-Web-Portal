import { Song, SongVerse } from './models';

/**
 * Sing-Along Pages (nursery rhymes and other songs), as the phone sings them (lib/data/song.dart does the same).
 * The teacher writes the song's verses once. The chorus is sung where it is written, and again after every
 * verse below it: "1, Chorus, 2, 3" is sung "1, Chorus, 2, Chorus, 3, Chorus". The words of the song as it is sung are the
 * page's text, so the teacher's recording, the word timing and the highlight follow them word by word.
 */

/** A verse as it is sung: which written verse it is, whether it is the Chorus, and its lines (empty lines left out). */
export interface SungVerse {
  verse: number;
  koro: boolean;
  lines: string[];
}

const linesOf = (v: SongVerse | undefined): string[] => (v?.lines ?? []).map((l) => l.trim()).filter(Boolean);

/** The verses in the order they are sung. */
export function sungVerses(song: Song | null | undefined): SungVerse[] {
  const verses = song?.verses ?? [];
  const k = verses.findIndex((v) => v.koro);
  const koro = linesOf(verses[k]);
  const out: SungVerse[] = [];
  verses.forEach((v, i) => {
    const lines = linesOf(v);
    if (!lines.length) return;
    out.push({ verse: i, koro: !!v.koro, lines });
    // A verse below the Chorus is followed by the Chorus again.
    if (k >= 0 && i > k && !v.koro && koro.length) out.push({ verse: k, koro: true, lines: koro });
  });
  return out;
}

const wordsOf = (line: string): string[] => line.split(/\s+/).filter(Boolean);

/** The song's words as they are sung (the page's text, split as every page's words are). */
export function songText(song: Song | null | undefined): string {
  return sungVerses(song)
    .map((v) => v.lines.join('\n'))
    .join('\n\n');
}

/** Each sung verse as the places of its words in the song (the screens of the page). */
export function songScreens(song: Song | null | undefined): number[][] {
  let n = 0;
  return sungVerses(song).map((v) => v.lines.flatMap(wordsOf).map(() => n++));
}

/** Each line of each sung verse, with the place of its first word in the song. */
export function songLines(song: Song | null | undefined): { verse: SungVerse; lines: { text: string; words: string[]; first: number }[] }[] {
  let n = 0;
  return sungVerses(song).map((verse) => ({
    verse,
    lines: verse.lines.map((text) => {
      const words = wordsOf(text);
      const first = n;
      n += words.length;
      return { text, words, first };
    }),
  }));
}

/** "1 · Chorus · 2 · Chorus": the order the verses are sung, for the teacher. Verses are numbered without the Chorus. */
export function songOrder(song: Song | null | undefined): string[] {
  const verses = song?.verses ?? [];
  const number = (i: number) => verses.slice(0, i + 1).filter((v) => !v.koro && linesOf(v).length).length;
  return sungVerses(song).map((v) => (v.koro ? 'Chorus' : String(number(v.verse))));
}

/** A new song: one empty verse. */
export function emptySong(): Song {
  return { verses: [{ lines: [] }] };
}

import { describe, expect, it } from 'vitest';
import { LessonPage, Song } from './models';
import { PAGE_KIND_LABEL, isSongPage, needsVoice, pageDetail, pageKind, takesDisplayStyle } from './lesson-parts';
import { newPage } from './math-builder';
import { emptySong, songLines, songOrder, songScreens, songText, sungVerses } from './song';

// A made-up song (not a real one), the same as the phone's test (test/song_test.dart).
const song: Song = {
  title: 'Bilang ng Ibon',
  verses: [
    { lines: ['Isa, dalawa, tatlo ang ibon sa puno', 'Apat, lima, anim ang lumipad pababa'] },
    { lines: ['Kanta tayo, kanta tayo', 'Bilang tayo hanggang sampu!'], koro: true },
    { lines: ['Pito, walo, siyam ang bunga sa sanga', '', 'Sampu ang bituin sa langit'] },
  ],
};

describe('a Sing-Along Page’s song (as the phone sings it)', () => {
  it('sings the Chorus where it is written and again after every verse below it; blank lines are left out', () => {
    expect(sungVerses(song).map((v) => [v.verse, v.koro])).toEqual([
      [0, false],
      [1, true],
      [2, false],
      [1, true],
    ]);
    expect(songOrder(song)).toEqual(['1', 'Chorus', '2', 'Chorus']);
    expect(sungVerses(song)[2].lines).toEqual(['Pito, walo, siyam ang bunga sa sanga', 'Sampu ang bituin sa langit']);
    expect(songOrder({ verses: [{ lines: ['Chorus na'], koro: true }, { lines: ['Una'] }, { lines: ['Ikalawa'] }] })).toEqual(['Chorus', '1', 'Chorus', '2', 'Chorus']);
    expect(songOrder({ verses: [{ lines: ['Una'] }, { lines: ['Chorus'], koro: true }] })).toEqual(['1', 'Chorus']);
    expect(songOrder({ verses: [{ lines: ['Una'] }, { lines: [' '], koro: true }, { lines: ['Ikalawa'] }] }), 'an empty Chorus is not sung').toEqual(['1', '2']);
  });

  it('its text is the song as it is sung, and each verse is a screen of its words', () => {
    expect(songText({ verses: [{ lines: ['Isa dalawa'] }, { lines: ['Kanta tayo'], koro: true }, { lines: ['Tatlo apat'] }] })).toBe(
      'Isa dalawa\n\nKanta tayo\n\nTatlo apat\n\nKanta tayo',
    );
    const words = songText(song).split(/\s+/).filter(Boolean);
    const screens = songScreens(song);
    expect(screens.flat()).toEqual(words.map((_, i) => i));
    expect(screens[0]).toHaveLength(13);
    const lines = songLines(song);
    expect(lines[0].lines[1].first, 'the second line starts after the 7 words of the first').toBe(7);
    expect(lines[3].lines[0].first, 'the Chorus sung again comes last').toBe(words.length - 8);
  });

  it('is its own kind of page: it needs the teacher’s voice, but the display style leaves it alone', () => {
    const page: LessonPage = { id: 'pg_s', text: songText(song), song };
    expect(pageKind(page)).toBe('song');
    expect(PAGE_KIND_LABEL.song).toBe('Sing-Along Page');
    expect(isSongPage(page)).toBe(true);
    expect(needsVoice(page)).toBe(true);
    expect(takesDisplayStyle(page)).toBe(false);
    expect(takesDisplayStyle({ id: 'pg_r', text: 'Si Ana.' })).toBe(true);
    expect(pageDetail(page)).toBe('2 verses · Chorus');
    expect(pageDetail({ id: 'pg_e', text: '', song: emptySong() })).toBe('No words yet');
  });

  it('a new Sing-Along Page starts with one empty verse', () => {
    const p = newPage('song', 'Bata Break');
    expect(p.song).toEqual({ verses: [{ lines: [] }] });
    expect(p.blocks).toBeUndefined();
    expect(p.section).toBe('Bata Break');
    expect(pageKind(p)).toBe('song');
  });
});

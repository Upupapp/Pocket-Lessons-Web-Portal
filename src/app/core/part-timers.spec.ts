import { describe, expect, it } from 'vitest';
import { LessonPage, PartTimer, SetBlock } from './models';
import { clock, partTimeLine, readyInfo, readyLines, readyTime, shortTimers, tidyTimers, timedIndexes, timerFil, timerLabel, timerWords, voiceSeconds } from './part-timers';

// A made-up lesson: a story page and an activity in Bata Break, a break part, and a reflection with no activity.
const set = (n: number, seconds = 0): SetBlock => ({
  type: 'set',
  title: 'Gawain',
  instruction: 'Sagutan.',
  answer: 'number',
  items: Array.from({ length: n }, (_, i) => ({ n: i + 1, prompt: `${i} + 1`, answer: String(i + 1), ...(seconds ? { audioId: `aud_${i}`, audioSeconds: seconds } : {}) })),
});
const pages = [
  { id: 'a', text: 'Si Mia ay nagtitinda.', section: 'Bata Break', audioId: 'aud_a', audioSeconds: 40 },
  { id: 'b', text: 'Sagutan.', section: 'Bata Break', blocks: [set(2, 15)] },
  { id: 'c', text: 'Sumayaw tayo!', section: 'Galaw' },
  { id: 'd', text: 'Ano ang natutunan mo?', section: 'Hugot', audioId: 'aud_d', audioSeconds: 20 },
] as LessonPage[];

describe('part timers', () => {
  it('"Handa ka na ba?": the time, the questions and what to get ready, as on the phone', () => {
    const t = { seconds: 120 };
    const bata = readyInfo(pages, 'Bata Break', t, 1);
    expect(bata).toEqual({ seconds: 120, questions: 2, answer: 'number', paper: null, sound: true });
    expect(readyTime(bata)).toBe('May 2 minuto ka para sa 2 tanong.');
    expect(readyTime(bata, true)).toBe('You have 2 minutes for 2 questions.');
    expect(readyLines(bata).map((l) => l.icon)).toEqual(['pad', 'sound']);
    // A number activity is answered its own way; a paper activity asks for the notebook (or paper) and pencil.
    const count: SetBlock = { ...set(3), kind: 'count' };
    const paper: SetBlock = { ...set(2), answer: 'words', where: 'paper', paper: 'sheet' };
    const mixed = [{ id: 'x', text: '', section: 'OOTD', blocks: [count] }, { id: 'y', text: '', section: 'OOTD', blocks: [paper] }] as LessonPage[];
    const first = readyInfo(mixed, 'OOTD', t, 0);
    expect([first.questions, first.answer, first.paper]).toEqual([5, 'choice', 'sheet']);
    expect(readyLines(first).map((l) => l.text)).toEqual(['Pipiliin mo ang tamang sagot.', 'Ihanda ang iyong papel at lapis.']);
    expect(readyLines(first, true).map((l) => l.text)).toEqual(['You’ll pick the right answer.', 'Get your paper and pencil ready.']);
    expect(readyInfo(mixed, 'OOTD', t, 1).answer).toBeNull();
    // A timed part with no activity: only the time.
    const hugot = readyInfo(pages, 'Hugot', { seconds: 60 });
    expect([readyTime(hugot), readyLines(hugot)]).toEqual(['May 1 minuto ka.', []]);
  });

  it('shows the time as a clock, and in words for the teacher and the child', () => {
    expect([clock(120), clock(605), clock(0.4), clock(0)]).toEqual(['2:00', '10:05', '0:01', '0:00']);
    expect([timerLabel(120), timerLabel(45), timerLabel(90)]).toEqual(['2 min', '45 s', '1 min 30 s']);
    expect([timerFil(60), timerFil(30), timerFil(90)]).toEqual(['1 minuto', '30 segundo', '1 minuto at 30 segundo']);
    expect([60, 30, 90, 120, 61].map((s) => timerWords(s, true))).toEqual(['1 minute', '30 seconds', '1 minute and 30 seconds', '2 minutes', '1 minute and 1 second']);
  });

  it('time to answer counts on the part’s activity pages, or on all its pages when it has none; a break on all of them', () => {
    expect(timedIndexes(pages, 'Bata Break', 'answer')).toEqual([1]);
    expect(timedIndexes(pages, 'Bata Break', undefined)).toEqual([1]);
    expect(timedIndexes(pages, 'Bata Break', 'break')).toEqual([0, 1]);
    expect(timedIndexes(pages, 'Hugot', 'answer')).toEqual([3]);
    expect(timedIndexes(pages, 'Wala', 'answer')).toEqual([]);
  });

  it('a timer shorter than the voice on its pages is flagged; the voice before the activity does not count', () => {
    expect(voiceSeconds([pages[1]])).toBe(30);
    expect(voiceSeconds(pages)).toBe(90);
    expect(shortTimers(pages, { 'Bata Break': { seconds: 25 } })).toEqual([{ part: 'Bata Break', timer: 25, voice: 30, first: 1 }]);
    expect(shortTimers(pages, { 'Bata Break': { seconds: 30 } })).toEqual([]);
    // A break counts the story page's voice too.
    expect(shortTimers(pages, { 'Bata Break': { seconds: 60, kind: 'break' } })).toEqual([{ part: 'Bata Break', timer: 60, voice: 70, first: 0 }]);
    expect(shortTimers(pages, { Wala: { seconds: 10 } })).toEqual([]);
  });

  it('a renamed part keeps its timer, and a removed part’s timer goes', () => {
    const t: PartTimer = { seconds: 120, kind: 'answer', timeUp: 'move-on' };
    const renamed = pages.map((p) => (p.section === 'Bata Break' ? { ...p, section: 'Laro' } : p));
    expect(tidyTimers({ 'Bata Break': t }, renamed, { from: 'Bata Break', to: 'Laro' })).toEqual({ Laro: t });
    const without = pages.filter((p) => p.section !== 'Galaw');
    expect(tidyTimers({ Galaw: { seconds: 60, kind: 'break' }, Hugot: t }, without)).toEqual({ Hugot: t });
    expect(tidyTimers({ Galaw: { seconds: 60 } }, without)).toBeUndefined();
    expect(tidyTimers(undefined, pages)).toBeUndefined();
  });

  it('tells the teacher how each timed part went', () => {
    expect(partTimeLine({ part: 'Bata Break', kind: 'answer', limit: 120, seconds: 98, inTime: true })).toBe('Bata Break: 1:38 of 2:00, in time');
    expect(partTimeLine({ part: '#OOTD', kind: 'answer', limit: 120, seconds: 155, inTime: false })).toBe('#OOTD: Output of the Day: 2:35 with a 2:00 timer, finished after the time');
    expect(partTimeLine({ part: 'Pabaong Ensayo', kind: 'answer', limit: 60, seconds: 60, inTime: false, left: 3 })).toBe('Pabaong Ensayo: time ran out at 1:00, 3 questions left');
    expect(partTimeLine({ part: 'Galaw', kind: 'break', limit: 60, seconds: 64, inTime: true })).toBe('Galaw: break of 1:00');
  });
});

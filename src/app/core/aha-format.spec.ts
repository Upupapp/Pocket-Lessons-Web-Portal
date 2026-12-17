import { describe, expect, it } from 'vitest';
import { AhaLesson, ahaPartNotes, ahaPartOf, choicesOf, cutPairs, inOrder, isAhaFormat, openTodo, parseAhaFormat, picksOf, readingPages } from './aha-format';
import { SAMPLE_FORMAT } from './aha-format.sample';
import { isReadingPage, setOf } from './lesson-parts';
import { Block, SetBlock } from './models';
import { wholeLines } from './pdf-text';

let n = 0;
const read = (text = SAMPLE_FORMAT, teacher = 'Tess') => parseAhaFormat(text, (p) => `${p}_${++n}`, teacher);
const part = (l: AhaLesson, name: string) => l.parts.find((p) => p.section === name)!;
const sets = (l: AhaLesson, name: string): SetBlock[] => part(l, name).pages.flatMap((p) => setOf(p) ?? []);
const [tuta, pet] = read();

describe('finding the format', () => {
  it('knows its parts by their headings, not by a sentence that begins with one', () => {
    expect(ahaPartOf('Magic Word / Word Bank:')).toBe('Magic Word');
    expect(ahaPartOf('Output of the Day (#OOTD) / Practice Activity:')).toBe('#OOTD');
    expect(ahaPartOf('Hugot of the Day / Pabaon / Exit Ticket / Takeaways:')).toBe('Hugot of the Day');
    expect(ahaPartOf('Pabaon')).toBeNull();
    expect(ahaPartOf('Magic words are fun to say.')).toBeNull();
  });

  it('takes no other lesson file for it', () => {
    expect(isAhaFormat(SAMPLE_FORMAT)).toBe(true);
    expect(isAhaFormat('Story\nThe Cat\nA cat sat.\nComprehension Questions\n1. Who sat?\nA. cat\nB. dog')).toBe(false);
    expect(isAhaFormat('Magic Word:\nBata Break:\nKwentalakayan:\nPabaong Ensayo:\n#OOTD:')).toBe(false);
  });

  it('reads every lesson of the file and leaves the empty form out', () => {
    expect(read().map((l) => [l.title, l.label, l.language, l.subject])).toEqual([
      ['Ang Tuta sa Ulan', 'Reading for Grades 1–2 · Aralin 9', 'Tagalog', 'pagbasa'],
      ['My Pet', 'English Level 1 · Lesson 8', 'English', 'english'],
    ]);
    expect(tuta.parts.map((p) => p.section)).toEqual([
      'Emotional Well Being Check-in', 'Gawain Checklist', 'Magic Word', 'Bata Break', 'Kwentalakayan', '#OOTD', 'Pabaong Ensayo', 'Hugot of the Day', 'Affirmation',
    ]);
    expect(parseAhaFormat(SAMPLE_FORMAT.slice(0, SAMPLE_FORMAT.indexOf('Pocket / Digital Lesson Format – Reading')))).toEqual([]);
  });

  it('has a line under the name of every part', () => {
    expect(Object.keys(ahaPartNotes(true))).toHaveLength(9);
    expect(ahaPartNotes(false)['Magic Word']).toBe('Mga Bagong Salita');
  });
});

describe('a reading lesson', () => {
  it('makes the faces and the ticks check-ins, with the teacher’s name in the greeting', () => {
    const all = sets(tuta, 'Emotional Well Being Check-in');
    expect(all.map((s) => s.kind)).toEqual(['checkin', 'checkin']);
    expect(all[0].items[0].cards).toEqual(['😀 Masaya', '🙂 Okay lang', '😢 Malungkot']);
    expect(all[1].items[0]).toMatchObject({ prompt: 'Nabasa mo na ba ang dalawang pangako?', cards: ['Opo, nabasa ko na!', 'Babasahin ko ulit'] });
    expect(part(tuta, 'Emotional Well Being Check-in').pages[0].text).toContain('Si Teacher Tess ito!');
    expect(read(SAMPLE_FORMAT, '')[0].todo[0].text).toContain('Write your name');
  });

  it('makes the checklist a To-Do List whose lines know their parts', () => {
    const route = part(tuta, 'Gawain Checklist').pages.flatMap((p) => p.blocks ?? []).find((b): b is Extract<Block, { type: 'route' }> => b.type === 'route')!;
    expect(route.items[0]).toBe('Kumustahan: Sabihin ang nararamdaman ko 😊');
    expect(route.parts).toEqual(['Emotional Well Being Check-in', 'Magic Word', 'Bata Break', 'Kwentalakayan', '#OOTD', 'Hugot of the Day']);
  });

  it('makes the words word cards, with their examples', () => {
    const terms = part(tuta, 'Magic Word').pages.flatMap((p) => p.blocks ?? []).find((b) => b.type === 'terms');
    expect(terms).toMatchObject({ items: [{ term: 'Basa', meaning: 'May tubig sa katawan o damit' }, { term: 'Silong', example: 'May silong sa ilalim ng puno.' }] });
  });

  it('makes the story reading pages, with its picture and its source', () => {
    const pages = part(tuta, 'Kwentalakayan').pages.filter(isReadingPage);
    expect(pages.map((p) => p.text)).toEqual([
      'Ang Tuta sa Ulan',
      'Malakas ang ulan sa labas. May maliit na tuta sa tabi ng kalsada.',
      'Nakita siya ni Lito. Basang-basa ang tuta at nanginginig. Binuhat siya ni Lito papunta sa silong. "Dito ka muna," sabi niya.',
    ]);
    expect(tuta.pictureOf).toEqual({ [pages[2].id]: 2 });
    expect(tuta.source).toBe('Original');
  });

  it('keeps the questions about the story, with the answers from the key as models', () => {
    const talk = sets(tuta, 'Kwentalakayan').find((s) => s.kind === 'typed')!;
    expect(talk.items.map((it) => it.answer)).toEqual(['Si Lito ang nakakita sa tuta.', 'Sa silong.']);
  });

  it('takes the answers from the key under the table, and says which one is not there', () => {
    const [quiz] = sets(tuta, '#OOTD');
    expect(quiz.items.map((it) => [it.q!.choices.length, it.q!.answer])).toEqual([[3, 1], [3, 0], [2, -1]]);
    expect([tuta.answered, tuta.questions]).toEqual([2, 3]);
    expect(openTodo(tuta).some((t) => /Question 3: the file has no answer/.test(t))).toBe(true);
  });

  it('puts the drawing on paper and the last words in the guide’s bubble', () => {
    expect(sets(tuta, 'Pabaong Ensayo')[0]).toMatchObject({ where: 'paper', paper: 'sheet', items: [{ prompt: 'Iguhit ang tuta at ang silong.' }] });
    expect(part(tuta, 'Affirmation').pages[0].blocks).toEqual([{ type: 'affirm', text: 'Mabait ako at kaya kong tumulong! 🌟', pose: 'celebrate' }]);
  });
});

describe('an English lesson with every kind of activity', () => {
  it('puts the sentence to finish under the feeling cards', () => {
    expect(sets(pet, 'Emotional Well Being Check-in')[0].items[0]).toMatchObject({ prompt: 'How are you feeling today?', text: 'Today, I am feeling ____.', cards: ['😰 Nervous', '😀 Happy', '😴 Tired'] });
  });

  it('pairs each word with its picture and asks for the pictures', () => {
    const [quiz] = sets(pet, 'Magic Word').filter((s) => s.kind === 'quiz');
    expect(quiz.items[0].q).toMatchObject({ kind: 'match', answer: 0, pairs: [{ left: 'soft', right: 'a soft cat' }, { left: 'loud', right: 'a loud dog' }, { left: 'tiny', right: 'a tiny bird' }] });
    expect(quiz.items[1].q).toMatchObject({ kind: 'multi', prompt: 'Which of these are animals?', answers: [0, 2, 3], hint: 'Which ones can move by themselves?' });
    expect(openTodo(pet).some((t) => /Question 1: add the pictures: a soft cat, a loud dog, a tiny bird/.test(t))).toBe(true);
  });

  it('makes the levels things to say, and the conversation a role-play', () => {
    expect(sets(pet, 'Bata Break')[0]).toMatchObject({ kind: 'speak', items: [{ who: 'Level 1', prompt: 'Big brown dogs dig.' }, { who: 'Level 2', prompt: 'Tiny birds tweet two times.' }] });
    const role = sets(pet, 'Kwentalakayan').find((s) => s.kind === 'role')!;
    expect(role.items.map((it) => `${it.who}: ${it.prompt}`)).toEqual(['Ana: Do you have a pet?', 'Ben: Yes! I have a dog.']);
    expect(role.instruction).toBe('Choose one role, then read it aloud.');
    expect(part(pet, 'Kwentalakayan').pages.filter(isReadingPage).map((p) => p.text)).toContain('Ana: “This is my cat. She is soft.”');
  });

  it('keeps the sentence to finish and the model answer of an open question', () => {
    const own = sets(pet, 'Kwentalakayan').find((s) => s.kind === 'typed')!;
    expect(own.items[0]).toMatchObject({ prompt: 'Do you have a pet? Answer in a complete sentence.', text: 'I have a ____.', answer: 'I have a bird.' });
  });

  it('reads choices, blanks, true or false and sentences to build, each with its answer', () => {
    const qs = sets(pet, '#OOTD').flatMap((s) => s.items.map((it) => it.q!));
    expect(qs.map((q) => [q.kind ?? 'choice', q.answer])).toEqual([
      ['choice', 0], ['choice', 1], ['blank', 0], ['truefalse', 0], ['truefalse', 1], ['order', 0], ['order', 0],
    ]);
    expect(qs[2]).toMatchObject({ sentence: 'The bird ___ tiny.', choices: ['is', 'has'] });
    expect(qs[4].hint).toBe('Can a cat fly?');
    expect(qs[5].choices).toEqual(['This', 'is', 'my', 'cat.']);
    expect(qs[6].choices).toEqual(['The', 'dog', 'is', 'loud.']);
    expect([pet.answered, pet.questions]).toEqual([9, 9]);
    expect(openTodo(pet).filter((t) => /a picture of/.test(t))).toHaveLength(2);
  });

  it('makes the game steps and a card to show, the statements ratings, and the chant the last words', () => {
    const steps = part(pet, 'Pabaong Ensayo').pages.flatMap((p) => p.blocks ?? []).find((b) => b.type === 'steps');
    expect(steps).toMatchObject({ title: 'Pet Walk', items: [{ text: 'Walk around the room like a pet.' }, { text: 'Let your family guess the animal.' }] });
    expect(sets(pet, 'Pabaong Ensayo')[0].where).toBe('paper');
    expect(sets(pet, 'Hugot of the Day')[0]).toMatchObject({ kind: 'rating', items: [{ prompt: 'I can name three animals.' }, { prompt: 'I can say “I have a…”.' }] });
    expect(part(pet, 'Affirmation').pages[0].blocks).toMatchObject([{ type: 'affirm', title: 'I can speak! I can try! 🎉', text: 'Great job!' }]);
    expect(pet.leftOut.some((l) => /suggest replaying/.test(l))).toBe(true);
  });
});

describe('the small readers', () => {
  it('reads what there is to choose from', () => {
    expect(picksOf('☐ Opo!     ☐ Mamaya')).toEqual(['Opo!', 'Mamaya']);
    expect(picksOf('Maganda ang araw 😀')).toEqual([]);
    expect(choicesOf('Who is it? A. Ana   B. Ben')).toEqual({ before: 'Who is it?', choices: ['Ana', 'Ben'] });
    expect(choicesOf('Plan B. is ready')).toEqual({ before: 'Plan B. is ready', choices: [] });
  });

  it('puts the words of a sentence in order, or says they do not make it', () => {
    expect(inOrder(['my dog', 'is', 'This'], 'This is my dog!')).toEqual(['This', 'is', 'my dog!']);
    expect(inOrder(['This', 'is'], 'This is my dog.')).toBeNull();
  });

  it('cuts long paragraphs at their sentences and pairs into questions of two to four', () => {
    const long = Array.from({ length: 12 }, (_, i) => `Ito ang pangungusap bilang ${i + 1} ng isang mahabang talata.`).join(' ');
    const pages = readingPages([long]);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.every((p) => p.length <= 220)).toBe(true);
    expect(pages.join(' ')).toBe(long);
    expect([2, 4, 5, 6, 9].map((k) => cutPairs(Array(k).fill(0)).map((c) => c.length))).toEqual([[2], [4], [3, 2], [3, 3], [3, 3, 3]]);
  });
});

describe('the format in a PDF', () => {
  const line = (text: string, y: number, end: number, page = 1) => ({ page, y, height: 11, text, end, first: 40 });

  it('puts a line that only broke at the edge together again', () => {
    expect(
      wholeLines([
        line('Magic Word / Word Bank:', 700, 200),
        line('Tingnan natin ang mga salitang ito bago tayo magsimula sa', 681, 520),
        line('kwento.', 666, 110),
        line('1. Tipak – Malaking piraso ng bato na nahiwalay, kagat-', 647, 515),
        line('kagat ng ibon', 632, 150),
        line('✋ Check-in: Nabasa mo na ba ang lahat ng mga salita rito?', 613, 525),
        line('☐ Opo!', 598, 120),
      ]).split('\n'),
    ).toEqual([
      'Magic Word / Word Bank:',
      'Tingnan natin ang mga salitang ito bago tayo magsimula sa kwento.',
      '1. Tipak – Malaking piraso ng bato na nahiwalay, kagat-kagat ng ibon',
      '✋ Check-in: Nabasa mo na ba ang lahat ng mga salita rito?',
      '☐ Opo!',
    ]);
  });

  it('keeps paragraphs, names with their words and choices on lines of their own', () => {
    const text = wholeLines([line('Ang haba ng unang talatang ito hanggang sa dulo ng linya.', 700, 520), line('Bagong talata.', 681, 150), line('Ana: “Hello there, this is my very best friend in school.”', 662, 520), line('Ben: “Hi!”', 647, 100), line('Ang huling salita sa pahinang ito ay nasa dulo ng linya', 50, 520), line('Bagong pahina.', 800, 150, 2)]);
    expect(text.split('\n')).toHaveLength(6);
  });
});

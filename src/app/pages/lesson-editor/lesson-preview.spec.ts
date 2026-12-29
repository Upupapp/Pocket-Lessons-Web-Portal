import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newFormatSet, withQuestions } from '../../core/child-tasks';
import { Activity, Block, Lesson, LessonPage } from '../../core/models';
import { LessonPreview } from './lesson-preview';

// A made-up lesson with one tap question (not from any real lesson), previewed on its own beside the editor.
const lesson: Lesson = {
  id: 'lsn_made_up',
  title: 'Made-up lesson',
  level: 'Beginner',
  language: 'fil',
  objective: '',
  minutes: 5,
  pages: [],
  activities: [{ id: 'q1', prompt: '3 + 2 = ?', choices: ['5', '4', '6'], answer: 0 }],
  status: 'draft',
  version: 1,
  assignedLevels: [],
  createdAt: '2026-11-28T00:00:00.000Z',
  updatedAt: '2026-11-28T00:00:00.000Z',
};

describe('the lesson’s tap questions in the teacher preview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [LessonPreview] });
  });
  afterEach(() => vi.useRealTimers());

  function mount(): ComponentFixture<LessonPreview> {
    const f = TestBed.createComponent(LessonPreview);
    f.componentRef.setInput('lesson', lesson);
    f.componentRef.setInput('scope', { kind: 'questions' });
    f.componentRef.setInput('inline', true);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<LessonPreview>) => f.nativeElement as HTMLElement;
  const choice = (f: ComponentFixture<LessonPreview>, i: number) => el(f).querySelectorAll<HTMLButtonElement>('.screen .choice')[i];
  const suriin = (f: ComponentFixture<LessonPreview>) => [...el(f).querySelectorAll<HTMLButtonElement>('.screen .foot button')].find((b) => b.textContent?.trim() === 'SURIIN')!;
  const flyingPose = (f: ComponentFixture<LessonPreview>) => el(f).querySelector('pl-guide-moment .guide')?.getAttribute('data-pose') ?? null;

  it('a choice can be a picture or a sound, without words', () => {
    const f = TestBed.createComponent(LessonPreview);
    const q = { id: 'q2', prompt: 'Alin ang aso?', choices: ['', 'pusa', ''], answer: 0, choiceMedia: [{ pictureId: 'img_a' }, {}, { audioId: 'aud_c' }] };
    f.componentRef.setInput('lesson', { ...lesson, activities: [q] });
    f.componentRef.setInput('scope', { kind: 'questions' });
    f.componentRef.setInput('inline', true);
    f.detectChanges();
    const tiles = [...el(f).querySelectorAll('.screen .choice')];
    expect(tiles.map((t) => [!!t.querySelector('.c-pic'), !!t.querySelector('.c-snd'), t.querySelector('span')?.textContent ?? ''])).toEqual([
      [true, false, ''],
      [false, false, 'pusa'],
      [false, true, ''],
    ]);
    expect(tiles[0].getAttribute('aria-label')).toContain('A');
  });

  it('SURIIN: the guide has its moment first, other taps wait, then the sheet', () => {
    const f = mount();
    choice(f, 1).click(); // 4: wrong
    f.detectChanges();
    suriin(f).click();
    f.detectChanges();
    expect(flyingPose(f)).toBe('encourage');
    expect(el(f).querySelector('.screen .sheet')).toBeNull();
    expect(el(f).querySelector('.screen .foot.wait')).not.toBeNull();
    // Another choice, and SURIIN again, while the guide encourages: nothing changes.
    choice(f, 0).click();
    suriin(f).click();
    f.detectChanges();
    expect(f.componentInstance.tries()).toBe(1);
    expect(f.componentInstance.picked()).toBe(1);
    vi.advanceTimersByTime(700);
    f.detectChanges();
    expect(flyingPose(f)).toBeNull();
    expect(el(f).querySelector('.screen .sheet')?.textContent).toContain('Halos na! Subukan ulit.');
  });

  // A made-up lesson with two reading pages and two tap questions, previewed whole (as the child plays it).
  const whole: Lesson = {
    ...lesson,
    pages: [
      { id: 'p1', text: 'Unang pahina ito.' } as Lesson['pages'][number],
      { id: 'p2', text: 'Ikalawang pahina ito.' } as Lesson['pages'][number],
    ],
    activities: [
      { id: 'q1', prompt: '3 + 2 = ?', choices: ['5', '4', '6'], answer: 0 },
      { id: 'q2', prompt: '1 + 1 = ?', choices: ['2', '3'], answer: 0 },
    ],
  };
  function mountWhole(): ComponentFixture<LessonPreview> {
    const f = TestBed.createComponent(LessonPreview);
    f.componentRef.setInput('lesson', whole);
    f.componentRef.setInput('inline', true);
    f.detectChanges();
    const start = [...el(f).querySelectorAll<HTMLButtonElement>('.screen .cta')].find((b) => b.textContent?.trim() === 'SIMULAN')!;
    start.click();
    f.detectChanges();
    return f;
  }
  const screenText = (f: ComponentFixture<LessonPreview>) => (el(f).querySelector('.screen')?.textContent ?? '').replace(/\s+/g, ' ');
  const balik = (f: ComponentFixture<LessonPreview>) => el(f).querySelector<HTMLButtonElement>('.screen .back');
  const tuloy = (f: ComponentFixture<LessonPreview>) => [...el(f).querySelectorAll<HTMLButtonElement>('.screen .cta')].filter((b) => b.textContent?.trim() === 'TULOY').at(-1)!;

  const buttons = (f: ComponentFixture<LessonPreview>) => [...el(f).querySelectorAll('.screen .rd-ctrl .rc')].map((b) => b.textContent?.trim());
  const voiceNote = (f: ComponentFixture<LessonPreview>) => el(f).querySelector('.screen pl-voice-note')?.textContent?.trim() ?? null;
  /** The same lesson with these changes to its first page. */
  const change = (f: ComponentFixture<LessonPreview>, first: Partial<LessonPage>, over: Partial<Lesson> = {}) => {
    const l = f.componentInstance.lesson();
    f.componentRef.setInput('lesson', { ...l, pages: [{ ...l.pages[0], ...first }, ...l.pages.slice(1)], ...over });
    f.detectChanges();
  };

  it('a reading page as on the phone: the lesson’s name at the top, then Ulitin, Makinig and Mabagal under the words', () => {
    const f = mountWhole();
    change(f, { audioId: 'aud_1' });
    expect(el(f).querySelector('.screen .rd-title')?.textContent?.trim()).toBe('Made-up lesson');
    expect(buttons(f)).toEqual(['Ulitin', 'Makinig', 'Mabagal']);
    expect(voiceNote(f)).toBeNull();
  });

  it('a page with no recording: the child reads a note where the buttons would be, and goes on', () => {
    const f = mountWhole();
    expect(buttons(f)).toEqual([]);
    expect(voiceNote(f)).toBe('Wala pang naka-record na boses ang app para dito. Pakibasa muna ang nakasulat sa screen.');
    expect(f.componentInstance.explain().title).toBe('The child reads the words');
    // Published without sound on purpose: there is no recording to wait for.
    change(f, { voice: 'none' });
    expect(voiceNote(f)).toBe('Walang naka-record na boses ang bahaging ito. Pakibasa ang nakasulat sa screen.');
    tuloy(f).click();
    f.detectChanges();
    expect(screenText(f)).toContain('Ikalawang pahina ito.');
  });

  it('an English lesson: the listening buttons and the note in English, as on the phone', () => {
    const f = mountWhole();
    change(f, {}, { language: 'English' });
    expect(voiceNote(f)).toBe('The app has no voice recording for this yet. Please read the text on the screen for now.');
    change(f, { audioId: 'aud_1' });
    expect(buttons(f)).toEqual(['Replay', 'Listen', 'Slower']);
    expect(screenText(f)).not.toMatch(/Ulitin|Mabagal|Wala pang/);
  });

  it('the child’s BALIK: none on the first screen, then back a page, as on the phone', () => {
    const f = mountWhole();
    expect(screenText(f)).toContain('Unang pahina ito.');
    expect(balik(f)).toBeNull();
    tuloy(f).click();
    f.detectChanges();
    expect(screenText(f)).toContain('Ikalawang pahina ito.');
    balik(f)!.click();
    f.detectChanges();
    expect(screenText(f)).toContain('Unang pahina ito.');
    expect(balik(f)).toBeNull();
  });

  it('back to a tap question already answered: it stays answered (TULOY, not a second answer)', () => {
    const f = mountWhole();
    tuloy(f).click();
    f.detectChanges();
    tuloy(f).click();
    f.detectChanges();
    choice(f, 0).click();
    f.detectChanges();
    suriin(f).click();
    f.detectChanges();
    vi.advanceTimersByTime(1050);
    f.detectChanges();
    tuloy(f).click();
    f.detectChanges();
    expect(screenText(f)).toContain('1 + 1 = ?');
    balik(f)!.click();
    f.detectChanges();
    expect(screenText(f)).toContain('3 + 2 = ?');
    expect(el(f).querySelector('.screen .sheet')?.textContent).toContain('Magaling!');
    expect(f.componentInstance.tries()).toBe(1);
    balik(f)!.click();
    f.detectChanges();
    expect(screenText(f), 'from the first question, the lesson’s last page').toContain('Ikalawang pahina ito.');
  });

  // A made-up lesson in AHA's routine (not from any real lesson): its To-Do List names the next two parts.
  const routine: Lesson = {
    ...lesson,
    activities: [],
    pages: [
      {
        id: 'r1',
        text: '',
        section: 'Gawain Checklist',
        blocks: [
          { type: 'text', text: 'Today we count coins.' },
          { type: 'route', items: ['Magic Word', 'Bata Break'] },
        ],
      },
      { id: 'r2', text: '', section: 'Magic Word', blocks: [{ type: 'terms', items: [{ term: 'Coin', meaning: 'Money' }] }] },
      { id: 'r3', text: '', section: 'Bata Break', blocks: [{ type: 'bullets', items: ['Count.'] }], audioId: 'med_made_up' },
    ],
  };
  function mountRoutine(): ComponentFixture<LessonPreview> {
    const f = TestBed.createComponent(LessonPreview);
    f.componentRef.setInput('lesson', routine);
    f.componentRef.setInput('inline', true);
    f.detectChanges();
    [...el(f).querySelectorAll<HTMLButtonElement>('.screen .cta')].find((b) => b.textContent?.trim() === 'SIMULAN')!.click();
    f.detectChanges();
    return f;
  }
  const go = (f: ComponentFixture<LessonPreview>, b: HTMLElement | null) => {
    b!.click();
    f.detectChanges();
  };

  it('pages built from blocks keep what the child did, and the To-Do List follows the lesson on the part cards', () => {
    const f = mountRoutine();
    expect(screenText(f)).toContain('Bahagi 1 ng 3');
    expect(el(f).querySelector('pl-part-todo'), 'the first part has its list on its page').toBeNull();
    go(f, tuloy(f));
    // The To-Do page, as on the phone: the part, the lesson's name and "Pahina 1 sa 3", with the guide.
    expect(el(f).querySelector('.screen .bk-head .rd-title')?.textContent?.trim()).toBe('Made-up lesson');
    expect(screenText(f)).toContain('Pahina 1 sa 3');
    expect(el(f).querySelector('.screen .bk-head pl-guide')).not.toBeNull();
    go(f, tuloy(f));

    // Magic Word's card: the list, with its line saying "Ngayon".
    expect(screenText(f)).toContain('Bahagi 2 ng 3');
    expect(el(f).querySelector('pl-part-todo')?.textContent).toContain('Mga Gagawin');
    expect(el(f).querySelector('pl-part-todo .now')?.closest('.ln')?.textContent).toContain('Magic Word');
    go(f, tuloy(f));

    // A word card turned over stays turned after BALIK and TULOY.
    go(f, el(f).querySelector<HTMLElement>('.screen .wc'));
    expect(el(f).querySelector('.screen .wc')?.classList.contains('turned')).toBe(true);
    go(f, balik(f));
    expect(screenText(f)).toContain('Bahagi 2 ng 3');
    go(f, tuloy(f));
    expect(el(f).querySelector('.screen .wc')?.classList.contains('turned')).toBe(true);
    go(f, tuloy(f));

    // Bata Break's card: Magic Word was just finished, so its line waits for a tick; TULOY ticks it if the child does not.
    expect(screenText(f)).toContain('Lagyan ng tsek ang natapos mo!');
    expect(el(f).querySelector('pl-part-todo .ln.lit')?.textContent).toContain('Magic Word');
    go(f, tuloy(f));
    expect(f.componentInstance.blockRuns()['r1:1'].done).toEqual([0]);

    // A page with a recording kept from before still has Makinig, as on the phone.
    expect([...el(f).querySelectorAll('.screen .bk-foot .rc')].map((b) => b.textContent?.trim())).toEqual(['Makinig']);

    // Start over clears what the child did.
    f.componentInstance.startOver();
    f.detectChanges();
    expect(f.componentInstance.blockRuns()).toEqual({});
  });

  it('a Sing-Along Page as on the phone: verse by verse, the Chorus after each verse below it, dots to go to a verse', () => {
    // A made-up song (not a real one); no recording yet.
    const songLesson: Lesson = {
      ...lesson,
      activities: [],
      pages: [
        {
          id: 's1',
          text: 'Isa dalawa\n\nKanta tayo\n\nTatlo apat\n\nKanta tayo',
          song: { title: 'Bilang-Awit', verses: [{ lines: ['Isa dalawa'] }, { lines: ['Kanta tayo'], koro: true }, { lines: ['Tatlo apat'] }] },
        },
      ],
    };
    const f = TestBed.createComponent(LessonPreview);
    f.componentRef.setInput('lesson', songLesson);
    f.componentRef.setInput('inline', true);
    f.detectChanges();
    [...el(f).querySelectorAll<HTMLButtonElement>('.screen .cta')].find((b) => b.textContent?.trim() === 'SIMULAN')!.click();
    f.detectChanges();
    const card = () => (el(f).querySelector('.screen .sg-card')?.textContent ?? '').replace(/\s+/g, ' ').trim();
    expect(el(f).querySelector('.screen .sg-title')?.textContent?.trim()).toBe('Bilang-Awit');
    expect(card()).toBe('Isa dalawa');
    expect([...el(f).querySelectorAll('.screen .sg-dots button')].map((b) => b.textContent?.trim())).toEqual(['1', 'C', '2', 'C']);
    expect(screenText(f)).toContain('Wala pang naka-record na boses');
    expect(f.componentInstance.explain()).toMatchObject({ tag: 'Sing-Along', title: 'The child reads the song, verse by verse' });
    // TULOY: the Chorus, with its label; BALIK: back to the first verse; a dot: that verse.
    tuloy(f).click();
    f.detectChanges();
    expect(el(f).querySelector('.screen .sg-card .sg-koro')?.textContent?.trim()).toBe('CHORUS');
    expect(card()).toContain('Kanta tayo');
    balik(f)!.click();
    f.detectChanges();
    expect(card()).toBe('Isa dalawa');
    el(f).querySelectorAll<HTMLButtonElement>('.screen .sg-dots button')[2].click();
    f.detectChanges();
    expect(card()).toBe('Tatlo apat');
  });

  it('a right answer: the guide cheers, then Magaling and TULOY', () => {
    const f = mount();
    choice(f, 0).click(); // 5
    f.detectChanges();
    suriin(f).click();
    f.detectChanges();
    expect(flyingPose(f)).toBe('cheer');
    expect(el(f).querySelector('.screen .sheet')).toBeNull();
    vi.advanceTimersByTime(1050);
    f.detectChanges();
    expect(el(f).querySelector('.screen .sheet')?.textContent).toContain('Magaling!');
    expect(el(f).querySelector('.screen .sheet')?.textContent).toContain('TULOY');
  });

  // ---------- Questions inside a part (AHA's lesson format) ----------
  const quiz = (questions: Activity[]): LessonPage => ({ id: 'pq', text: '', section: '#OOTD', blocks: [withQuestions({ ...newFormatSet('quiz'), title: 'Alamin Natin', instruction: 'Piliin ang tamang sagot.' }, questions)] });
  const q1: Activity = { id: 'qa', prompt: 'Alin ang prutas?', choices: ['mangga', 'pusa'], answer: 0, hint: 'Kinakain ito.' };
  const q2: Activity = { id: 'qb', kind: 'match', prompt: 'Pagtambalin.', choices: ['dog', 'cat'], answer: 0, pairs: [{ left: 'aso', right: 'dog', pictureId: 'img_1' }, { left: 'pusa', right: 'cat' }] };
  const mountPart = (over: Partial<Lesson> = {}, inline = true) => {
    const f = TestBed.createComponent(LessonPreview);
    f.componentRef.setInput('lesson', { ...lesson, pages: [quiz([q1, q2])], activities: [], ...over });
    f.componentRef.setInput('scope', { kind: 'page', index: 0 });
    f.componentRef.setInput('inline', inline);
    f.detectChanges();
    return f;
  };
  const check = (f: ComponentFixture<LessonPreview>) => {
    f.detectChanges();
    suriin(f).click();
    vi.advanceTimersByTime(3000);
    f.detectChanges();
  };

  it('a question inside a part: its activity and number on top, the hint after a wrong try, the picture of a pair without its name', () => {
    const f = mountPart();
    expect(screenText(f)).toContain('Alamin Natin · 1/2');
    expect(screenText(f)).toContain('Piliin ang tamang sagot.');
    choice(f, 1).click();
    check(f);
    expect(el(f).querySelector('.screen .sheet')?.textContent).toContain('Pahiwatig: Kinakain ito.');
    [...el(f).querySelectorAll<HTMLButtonElement>('.sheet .cta')][0].click();
    f.detectChanges();
    choice(f, 0).click();
    check(f);
    tuloy(f).click();
    f.detectChanges();
    expect(screenText(f)).toContain('Alamin Natin · 2/2');
    expect(screenText(f)).toContain('Itugma');
    const right = [...el(f).querySelectorAll('.match .col')[1].querySelectorAll('.choice')];
    expect(right.map((b) => [b.textContent!.trim(), b.getAttribute('aria-label')])).toEqual([['cat', null], ['', 'dog']]);
    const is = f.componentInstance;
    expect([is.questionCount(), is.firstTryRight(), is.rightInTheEnd()]).toEqual([2, 0, 1]);
  });

  it('an answer that is a sound nobody recorded: a note, TULOY at once, and the question is not counted', () => {
    const silent: Activity = { id: 'qs', prompt: 'Alin ang tunog ng aso?', choices: ['', '', 'pusa'], answer: 0, choiceMedia: [{ audioId: 'aud_1' }, { sound: true }, {}] };
    const f = mountPart({ pages: [quiz([silent, q1])] });
    expect(f.componentInstance.questionCount(), 'only the one that can be answered').toBe(1);
    expect(el(f).querySelector('.screen pl-voice-note')?.textContent).toContain('hindi bibilangin ang tanong na ito');
    expect(f.componentInstance.explain().tag).toBe('Question not counted');
    expect([0, 1, 2].map((i) => [choice(f, i).disabled, !!choice(f, i).querySelector('.c-snd.off')])).toEqual([[false, false], [true, true], [false, false]]);
    expect(choice(f, 1).getAttribute('aria-label')).toBe('Sagot B, walang recording');
    expect(suriin(f)).toBeUndefined();
    tuloy(f).click();
    f.detectChanges();
    choice(f, 0).click();
    check(f);
    const is = f.componentInstance;
    expect([is.questionCount(), is.firstTryRight(), is.score()]).toEqual([1, 1, 1]);
  });

  it('beside the editor the phone opens on the question the teacher is changing', () => {
    const f = mountPart();
    f.componentRef.setInput('lesson', { ...lesson, pages: [quiz([q1, { ...q2, prompt: 'Pagtambalin ang magkapareho.' }])], activities: [] });
    f.detectChanges();
    vi.advanceTimersByTime(400);
    f.detectChanges();
    expect(screenText(f)).toContain('Pagtambalin ang magkapareho.');
  });

  it('a checkpoint gives one try to the questions at its end, and two to those inside a part', () => {
    const f = mountPart({ kind: 'checkpoint' });
    choice(f, 1).click();
    check(f);
    expect(f.componentInstance.feedback()).toBe('retry');
    const g = TestBed.createComponent(LessonPreview);
    g.componentRef.setInput('lesson', { ...lesson, kind: 'checkpoint' });
    g.componentRef.setInput('scope', { kind: 'questions' });
    g.detectChanges();
    choice(g, 1).click();
    check(g);
    expect(g.componentInstance.feedback()).toBe('reveal');
  });

  it('only what the child writes is for the teacher to check; a check-in is not', () => {
    const page = (id: string, kind: 'checkin' | 'typed'): LessonPage => ({ id, text: '', blocks: [newFormatSet(kind)] });
    const f = TestBed.createComponent(LessonPreview);
    f.componentRef.setInput('lesson', { ...lesson, pages: [page('a', 'checkin'), page('b', 'typed')], activities: [] });
    f.detectChanges();
    expect(f.componentInstance.paperSets()).toBe(1);
    f.componentInstance.onOwnDone(f.componentInstance.played()[0], { seconds: 2, own: [] });
    expect(f.componentInstance.paperDoneCount()).toBe(0);
    f.componentInstance.begin();
    f.detectChanges();
    expect(el(f).querySelector('.screen pl-child-tasks')).not.toBeNull();
  });
});

// Part timers (core/part-timers.ts) in the pop-up preview, as on the phone. A made-up lesson: a part "Galaw" of two
// pages with a timer, then a part "Susunod".
describe('a part timer in the teacher preview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // The pop-up is a native dialog; the test browser has no showModal.
    const proto = HTMLDialogElement.prototype as unknown as { showModal?: () => void };
    if (!proto.showModal) proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
    TestBed.configureTestingModule({ imports: [LessonPreview] });
  });
  afterEach(() => vi.useRealTimers());

  const timed = (timer: NonNullable<Lesson['partTimers']>[string]): Lesson => ({
    ...lesson,
    activities: [],
    pages: [
      { id: 't1', text: 'Sumayaw tayo!', section: 'Galaw' },
      { id: 't2', text: 'Isa pa!', section: 'Galaw' },
      { id: 't3', text: 'Tapos na.', section: 'Susunod' },
    ] as Lesson['pages'],
    partTimers: { Galaw: timer },
  });
  function mount(l: Lesson): ComponentFixture<LessonPreview> {
    const f = TestBed.createComponent(LessonPreview);
    f.componentRef.setInput('lesson', l);
    f.componentRef.setInput('scope', { kind: 'part', from: 0, to: 2, title: 'Galaw' });
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<LessonPreview>) => f.nativeElement as HTMLElement;
  const wait = (f: ComponentFixture<LessonPreview>, ms: number) => {
    vi.advanceTimersByTime(ms);
    f.detectChanges();
  };

  it('a break: the part card says how long, the time counts down, and TULOY out of the part waits for it', () => {
    const f = mount(timed({ seconds: 10, kind: 'break' }));
    const p = f.componentInstance;
    expect(el(f).querySelector('.screen .po-timer')?.textContent).toContain('Pahinga · 10 segundo');
    p.next(); // the part's first page
    wait(f, 3300); // (counting starts at the first tick on the page)
    expect(el(f).querySelector('.screen .tmr')?.textContent).toContain('0:07');
    p.next(); // its second page: still in the part
    p.next(); // out of the part: not yet
    f.detectChanges();
    expect(p.index()).toBe(2);
    expect(el(f).querySelector('.screen .tu.wait')?.textContent).toContain('Sandali lang!');
    wait(f, 7500);
    expect(el(f).querySelector('.screen .tu')?.textContent).toContain('Time’s Up!');
    p.timerGo();
    f.detectChanges();
    expect(p.index()).toBe(3); // the next part's card
    expect(el(f).querySelector('.screen .tu-wrap')).toBeNull();
  });

  it('time to answer, "move on": Time’s Up, then the lesson goes to the next part', () => {
    const f = mount(timed({ seconds: 30, kind: 'answer', timeUp: 'move-on' }));
    const p = f.componentInstance;
    expect(el(f).querySelector('.screen .po-timer')?.textContent).toContain('30 segundo para sagutan');
    p.next();
    wait(f, 1000);
    p.skipToTimeUp(); // the teacher's button beside the phone
    f.detectChanges();
    expect(el(f).querySelector('.screen .tu')?.textContent).toContain('Tara na sa susunod na bahagi.');
    p.timerGo();
    f.detectChanges();
    expect(p.index()).toBe(3);
  });

  it('"Handa ka na ba?": the clock waits for HANDA NA!; HINDI PA lets the child wait; asked once per part', () => {
    const f = mount(timed({ seconds: 10, kind: 'answer' }));
    const p = f.componentInstance;
    const card = () => el(f).querySelector('.screen .rdy');
    p.next(); // the part's first page: the card takes its place
    f.detectChanges();
    expect(card()?.textContent).toContain('Magsisimula na ang orasan!');
    expect(card()?.textContent).toContain('May 10 segundo ka.');
    wait(f, 4000);
    expect(el(f).querySelector('.screen .tmr')?.textContent).toContain('0:10'); // the clock waits
    p.readyWait.set(true); // HINDI PA
    f.detectChanges();
    expect(card()?.textContent).toContain('Sige!');
    expect(el(f).querySelector('.screen .rdy-foot')?.textContent).toContain('BALIK SA ARALIN');
    p.markReady(); // HANDA NA!
    f.detectChanges();
    expect(card()).toBeNull();
    wait(f, 3300);
    expect(el(f).querySelector('.screen .tmr')?.textContent).toContain('0:07');
    p.back(); // the part card, then in again: not asked again
    p.next();
    f.detectChanges();
    expect(card()).toBeNull();
  });

  it('a break never asks', () => {
    const f = mount(timed({ seconds: 10, kind: 'break' }));
    const p = f.componentInstance;
    p.next();
    f.detectChanges();
    expect(el(f).querySelector('.screen .rdy')).toBeNull();
  });

  it('time to answer, "let the child finish": Time’s Up, then the child stays on the page; the timer says the time is up', () => {
    const f = mount(timed({ seconds: 10, kind: 'answer' }));
    const p = f.componentInstance;
    p.next();
    p.markReady();
    wait(f, 10500);
    expect(el(f).querySelector('.screen .tu')?.textContent).toContain('Tapusin mo na ang iyong sagot.');
    p.timerGo();
    f.detectChanges();
    expect(p.index()).toBe(1);
    expect(el(f).querySelector('.screen .tmr')?.textContent).toContain('Oras na');
    // Start over: the time is back.
    p.startOver();
    p.next();
    f.detectChanges();
    expect(el(f).querySelector('.screen .tmr')?.textContent).toContain('0:10');
  });
});

describe('a page’s text size in the teacher preview', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const proto = HTMLDialogElement.prototype as unknown as { showModal?: () => void };
    if (!proto.showModal) proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
    TestBed.configureTestingModule({ imports: [LessonPreview] });
  });
  afterEach(() => vi.useRealTimers());

  // A made-up Paragraph-level lesson with one long reading page (not from any real lesson).
  const story = Array.from({ length: 8 }, (_, i) => `Pangungusap ${i + 1} ito tungkol sa palengke at sa mga prutas doon.`).join(' ');
  const sized = (textScale?: number): Lesson => ({
    ...lesson,
    level: 'Paragraph',
    activities: [],
    pages: [{ id: 'r1', text: story, ...(textScale ? { textScale } : {}) }],
  });
  function mount(l: Lesson, inline = true): ComponentFixture<LessonPreview> {
    const f = TestBed.createComponent(LessonPreview);
    f.componentRef.setInput('lesson', l);
    f.componentRef.setInput('inline', inline);
    f.detectChanges();
    [...el(f).querySelectorAll<HTMLButtonElement>('.screen .cta')].find((b) => b.textContent?.trim() === 'SIMULAN')!.click();
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<LessonPreview>) => f.nativeElement as HTMLElement;
  const fs = (f: ComponentFixture<LessonPreview>) => el(f).querySelector<HTMLElement>('.screen .words')?.style.getPropertyValue('--fs');

  it('the level’s size, or smaller when the teacher set the page smaller: then the page takes fewer screens', () => {
    const normal = mount(sized());
    expect(normal.componentInstance.readSize()).toBe(30);
    expect(fs(normal)).toBe('30');
    const small = mount(sized(60));
    expect(small.componentInstance.readSize()).toBe(18);
    expect(fs(small)).toBe('18');
    expect(small.componentInstance.screens().length).toBeLessThan(normal.componentInstance.screens().length);
  });

  it('beside the phone, the teacher reads the page’s size', () => {
    expect(el(mount(sized(), false)).textContent).toContain("set this page's Text size smaller in the editor");
    expect(el(mount(sized(70), false)).textContent).toContain('This page is set to 70%, so its words are 21 pt.');
  });

  it('a song’s words: at most 30 pt, then the page’s size; pages built from blocks keep the level’s size', () => {
    const song = { title: 'Bilang-Awit', verses: [{ lines: ['Isa dalawa tatlo'] }] };
    const f = mount({ ...sized(), level: 'Beginner', pages: [{ id: 's1', text: 'Isa dalawa tatlo', song, textScale: 80 }] });
    expect(f.componentInstance.songSize()).toBe(24);
    expect(f.componentInstance.textSize()).toBe(40);
  });

  it('the Text on a page built from blocks too; the worked examples beside it keep their size', () => {
    const blocks: Block[] = [
      { type: 'text', text: 'Ngayong araw, magbibilang tayo sa palengke ni Lola.' },
      { type: 'examples', items: [{ n: '28', word: 'dalawampu at walo' }] },
    ];
    const pads = (f: ComponentFixture<LessonPreview>) => [...el(f).querySelectorAll<HTMLElement>('.screen .pad')].map((p) => p.style.getPropertyValue('--fs'));
    const normal = mount({ ...sized(), pages: [{ id: 't1', text: '', blocks }] });
    expect(normal.componentInstance.blockSize()).toBe(30);
    expect(pads(normal)).toEqual(['30', '22']);
    const small = mount({ ...sized(), pages: [{ id: 't1', text: '', blocks, textScale: 60 }] });
    expect(small.componentInstance.blockSize()).toBe(18);
    expect(pads(small)).toEqual(['18', '22']);
  });
});

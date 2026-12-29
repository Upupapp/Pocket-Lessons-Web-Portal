import { describe, expect, it } from 'vitest';
import { REQUIRED_CHECKS, failingChecks, leftForLater, lessonIssues, packChecks, stillNeeded, suggestQuestions, suggestSubject, suggestTitle } from './lesson-checks';
import { Lesson } from './models';

const base = (over: Partial<Lesson> = {}): Lesson => ({
  id: 'lsn_1',
  title: 'Mga Numero',
  level: 'Letter',
  language: 'Filipino',
  objective: '',
  minutes: 6,
  pages: [
    { id: 'p1', text: 'Isa, dalawa, tatlo.', audioId: 'a1' },
    { id: 'p2', text: 'Apat at lima.', audioId: 'a2' },
  ],
  activities: [{ id: 'q1', prompt: 'Alin ang tatlo?', choices: ['3', '5'], answer: 0 }],
  status: 'draft',
  version: 1,
  assignedLevels: ['Letter'],
  classIds: ['cls_a'],
  subject: 'math',
  storySource: 'Original',
  createdAt: '2026-11-25T00:00:00Z',
  updatedAt: '2026-11-25T00:00:00Z',
  ...over,
});

describe('what is missing in a lesson', () => {
  it('a complete lesson has nothing missing', () => {
    expect(lessonIssues(base(), 1000, true)).toEqual([]);
    expect(packChecks(base(), 1000).every((c) => c.ok)).toBe(true);
  });

  it('a choice may be a picture or a sound without words; one with nothing is named', () => {
    const q = (choiceMedia: object[]) => base({ activities: [{ id: 'q1', prompt: 'Alin ang aso?', choices: ['', 'pusa'], answer: 0, choiceMedia }] });
    expect(lessonIssues(q([{ pictureId: 'img_1' }, {}]), 1000, true)).toEqual([]);
    expect(lessonIssues(q([{ audioId: 'aud_1' }, {}]), 1000, true)).toEqual([]);
    expect(lessonIssues(q([{}, {}]), 1000, true).map((i) => i.what)).toEqual(['A choice is empty']);
  });

  it('lists every page without a voice, with where it is and how to jump there', () => {
    const l = base({ pages: [{ id: 'p1', text: 'Isa, dalawa, tatlo.' }, { id: 'p2', text: 'Apat at lima.', audioId: 'a2' }, { id: 'p3', text: '' }] });
    const voice = lessonIssues(l, 1000, true).filter((i) => i.check === 'voice');
    expect(voice.map((i) => i.target)).toEqual(['pg-p1', 'pg-p3']);
    expect(voice[0].where).toBe('Page 1 · “Isa, dalawa, tatlo.”');
    expect(voice[0].required).toBe(false);
    expect(voice[0].focus).toBe('pl-voice-recorder button');
    const text = lessonIssues(l, 1000, true).find((i) => i.check === 'text')!;
    expect(text.fix).toBe('remove-page');
  });

  it('an activity with no instruction says so, goes to that field, and is never offered for removal', () => {
    const set = { type: 'set' as const, title: 'Bilangin at Isulat', instruction: '', answer: 'number' as const, items: [{ n: 1, prompt: '5 + 3', answer: '8' }] };
    const l = base({ pages: [{ id: 'p1', text: 'Isa, dalawa, tatlo.', audioId: 'a1' }, { id: 'p2', text: '', blocks: [set] }] });
    const text = lessonIssues(l, 1000, true).filter((i) => i.check === 'text');
    expect(text).toHaveLength(1);
    expect(text[0]).toMatchObject({ where: 'Page 2 · Bilangin at Isulat', what: 'No instruction yet', focus: 'input.instr', required: false });
    expect(text[0].fix).toBeUndefined();
  });

  it('asks for a recording only on reading pages, not on lists, cards or activities', () => {
    const l = base({
      pages: [
        { id: 'p1', text: 'Si Ana ay masaya.' },
        { id: 'p2', text: 'Ones: Isahan', blocks: [{ type: 'terms', items: [{ term: 'Ones', meaning: 'Isahan' }] }] },
        { id: 'p3', text: 'Ilan?', blocks: [{ type: 'set', title: 'Gawain', instruction: 'Ilan?', answer: 'number', items: [{ n: 1, prompt: '2 + 3', answer: '5' }] }] },
      ],
    });
    expect(lessonIssues(l, 1000, true).filter((i) => i.check === 'voice').map((i) => i.target)).toEqual(['pg-p1']);
    const math = base({ pages: l.pages.slice(1) });
    expect(packChecks(math, 1000).find((c) => c.key === 'voice')!.ok).toBe(true);
  });

  it('a lesson with no recording at all is never stopped by it', () => {
    const hear = { type: 'set' as const, kind: 'hear' as const, title: 'Hanapin', instruction: 'Makinig.', answer: 'choice' as const, items: [{ n: 1, prompt: 'lima', answer: '5' }] };
    const l = base({
      pages: [{ id: 'p1', text: 'Isa, dalawa, tatlo.' }, { id: 'p2', text: 'Makinig.', blocks: [hear] }],
      activities: [{ id: 'q1', prompt: 'Alin ang tunog ng aso?', choices: ['', 'pusa'], answer: 0, choiceMedia: [{ sound: true }, {}] }],
    });
    const issues = lessonIssues(l, 1000, true);
    expect(issues.map((i) => [i.check, i.required, i.target, i.fix, i.silent])).toEqual([
      ['voice', false, 'pg-p1', 'record-all', 'p1'],
      ['voice', false, 'pg-p2', undefined, 'p2'],
      ['voice', false, 'act-q1', undefined, 'q1'],
    ]);
    expect(stillNeeded(issues)).toEqual([]);
    expect(leftForLater(issues)).toEqual(['3 parts without sound']);
    // Published without sound on purpose: nothing is missing, so nothing is left for later either.
    const quiet = { ...l, pages: l.pages.map((p) => ({ ...p, voice: 'none' as const })), activities: l.activities.map((a) => ({ ...a, voice: 'none' as const })) };
    expect(lessonIssues(quiet, 1000, true)).toEqual([]);
    expect(failingChecks(quiet, 1000)).toEqual([]);
  });

  it('says in a few words what is needed before publishing', () => {
    const l = base({ classIds: [], storySource: '', activities: [{ id: 'q1', prompt: '', choices: ['3', '5'], answer: 0 }] });
    expect(stillNeeded(lessonIssues(l, 1000, true))).toEqual(['a story source', 'work on 1 activity', 'a class']);
    expect(stillNeeded(lessonIssues(base({ pages: [], subject: undefined }), 3_000_000, true))).toEqual(['a page', 'a subject', 'a lighter pack (under 2 MB)']);
    expect(leftForLater(lessonIssues(base({ title: '' }), 1000, true, 60))).toEqual(['no title', 'a day over 45 minutes']);
  });

  it('a subject, a class, complete questions and the 2 MB limit are needed; the rest can wait', () => {
    const l = base({ classIds: [], activities: [{ id: 'q1', prompt: 'Alin?', choices: ['3', ''], answer: 0 }], title: '', subject: undefined });
    const issues = lessonIssues(l, 3 * 1024 * 1024, false);
    expect(issues.filter((i) => i.required).map((i) => i.check)).toEqual(['subject', 'activities', 'class', 'size']);
    expect(issues.find((i) => i.check === 'subject')!.fix).toBe('subject');
    expect(issues.find((i) => i.check === 'class')!.fix).toBe('ask-admin');
    expect(issues.find((i) => i.check === 'activities')!.what).toBe('A choice is empty');
    expect(issues.filter((i) => !i.required).map((i) => i.check)).toEqual(['title']);
  });

  it('a lesson with a story needs its source before it is ready, as the server checks', () => {
    const l = base({ storySource: '  ' });
    expect(lessonIssues(l, 1000, true).filter((i) => i.required).map((i) => i.check)).toEqual(['source']);
    expect(packChecks(l, 1000).find((c) => c.key === 'source')).toMatchObject({ ok: false, required: true });
    expect(failingChecks(l, 1000)).toEqual(['source']);
    // No reading page with words: no story, so no source is asked for.
    const noStory = base({ storySource: undefined, pages: [{ id: 'p1', text: 'Ones: Isahan', blocks: [{ type: 'terms', items: [{ term: 'Ones', meaning: 'Isahan' }] }] }] });
    expect(packChecks(noStory, 1000).some((c) => c.key === 'source')).toBe(false);
  });

  it('an empty lesson can never be published, not even "anyway"', () => {
    const empty = base({ pages: [] });
    const issues = lessonIssues(empty, 1000, true);
    expect(issues.filter((i) => i.required).map((i) => i.check)).toEqual(['pages']);
    expect(issues[0].target).toBe('start-empty');
    expect(REQUIRED_CHECKS).toContain('pages');
    expect(failingChecks(empty, 1000)).toContain('pages');
  });

  it('a checkpoint needs questions the teacher has checked; suggested ones are listed to check', () => {
    const empty = base({ kind: 'checkpoint', activities: [] });
    expect(failingChecks(empty, 1000)).toEqual(['checkpoint']);
    const suggested = base({ kind: 'checkpoint', activities: [{ id: 'q1', prompt: 'Alin ang tatlo?', choices: ['3', '5'], answer: 0, auto: true }] });
    expect(failingChecks(suggested, 1000)).toEqual(['checkpoint', 'review']);
    expect(lessonIssues(suggested, 1000, true).find((i) => i.check === 'review')!.fix).toBe('accept-question');
  });

  it('a part timer shorter than the voice in it can wait ("Publish anyway"), and goes to that part’s timer', () => {
    const pages = [
      { id: 'p1', text: 'Isa, dalawa, tatlo.', audioId: 'a1', audioSeconds: 50, section: 'Bata Break' },
      { id: 'p2', text: 'Apat at lima.', audioId: 'a2', audioSeconds: 40, section: 'Bata Break' },
    ];
    const short = base({ pages, partTimers: { 'Bata Break': { seconds: 60 } } });
    expect(failingChecks(short, 1000)).toEqual(['timer']);
    const issue = lessonIssues(short, 1000, true).find((i) => i.check === 'timer')!;
    expect(issue).toMatchObject({ required: false, where: 'Bata Break · timer 1:00', what: 'Your voice in it is 1:30: give it more time', target: 'pg-p1', fix: 'timer', index: 0 });
    expect(failingChecks(base({ pages, partTimers: { 'Bata Break': { seconds: 90 } } }), 1000)).toEqual([]);
    // No timers: no timer line in the pack check.
    expect(packChecks(base(), 1000).some((c) => c.key === 'timer')).toBe(false);
  });
});

describe('fixes', () => {
  it('suggests a title from the unit, or from page 1', () => {
    expect(suggestTitle(base({ title: '', unitIndex: 1 }), 'Math KS1')).toBe('Math KS1 · Part 2');
    expect(suggestTitle(base({ title: '', kind: 'checkpoint' }), 'Math KS1')).toBe('Math KS1 · Checkpoint');
    expect(suggestTitle(base({ title: '' }))).toBe('Isa, dalawa, tatlo');
  });

  it('suggests a subject from the lesson’s words', () => {
    expect(suggestSubject(base({ subject: undefined }))).toBe('math');
    expect(suggestSubject(base({ subject: undefined, title: 'Ang titik A', pages: [{ id: 'p', text: 'Ang titik A at ang letra B.' }] }))).toBe('alpabasa');
    expect(suggestSubject(base({ subject: undefined, title: 'Si Mimi', pages: [{ id: 'p', text: 'Si Mimi ay pusa.' }] }))).toBe('pagbasa');
  });

  it('suggests checkpoint questions from the story, each with a right answer among its choices', () => {
    const qs = suggestQuestions([
      'Si Lino ay may dilaw na payong. Umulan nang malakas sa bayan.',
      'Ibinahagi niya ang payong kay Nena. Masaya silang naglakad pauwi.',
    ]);
    expect(qs.length).toBeGreaterThanOrEqual(2);
    for (const q of qs) {
      expect(q.auto).toBe(true);
      expect(q.choices.length).toBeGreaterThanOrEqual(2);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.prompt).toContain('____');
      expect(q.prompt.toLowerCase()).not.toContain(q.choices[q.answer].toLowerCase());
    }
  });

  it('makes number questions when the story has numbers', () => {
    const qs = suggestQuestions(['May 3 mangga at 7 saging sa mesa.']);
    expect(qs[0]).toMatchObject({ prompt: 'Alin ang mas malaki?', choices: ['3', '7'], answer: 1 });
    expect(qs[1].prompt).toBe('Anong numero ang kasunod ng 7?');
    expect(qs[1].choices[qs[1].answer]).toBe('8');
  });
});

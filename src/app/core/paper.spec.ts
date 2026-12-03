import { describe, expect, it } from 'vitest';
import { lessonIssues } from './lesson-checks';
import { Lesson, LessonResult, SetBlock } from './models';
import { choiceOptions, isPaper, isStarterInstruction, paperInstruction, paperKind, paperLine, withPaperCheck } from './paper';

const set = (over: Partial<SetBlock> = {}): SetBlock => ({
  type: 'set',
  title: 'Write the Number',
  instruction: '',
  answer: 'number',
  items: [
    { n: 1, prompt: 'Thirty-six', answer: '36' },
    { n: 2, prompt: 'Fifty-four', answer: '' },
  ],
  ...over,
});

const lesson = (s: SetBlock): Lesson => ({
  id: 'lsn_p',
  title: 'Numbers',
  level: 'Word',
  language: 'English',
  objective: '',
  minutes: 10,
  pages: [{ id: 'pg1', text: s.instruction, section: 'Main Activity', blocks: [s] }],
  activities: [],
  status: 'draft',
  version: 1,
  assignedLevels: ['Word'],
  classIds: ['cls_a'],
  subject: 'math',
  createdAt: '2026-12-03T00:00:00Z',
  updatedAt: '2026-12-03T00:00:00Z',
});

describe('activities done on paper', () => {
  it('knows a paper activity and where it is written (a notebook unless an activity sheet)', () => {
    expect(isPaper(set())).toBe(false);
    expect(isPaper(set({ where: 'paper' }))).toBe(true);
    expect(paperKind(set({ where: 'paper' }))).toBe('notebook');
    expect(paperKind(set({ where: 'paper', paper: 'sheet' }))).toBe('sheet');
  });

  it('starts the instruction in the lesson’s language, and keeps words the teacher wrote', () => {
    expect(paperInstruction('notebook', 'English')).toBe('Write your answers in your notebook.');
    expect(paperInstruction('sheet', 'Filipino')).toMatch(/activity sheet o sa isang papel/);
    expect(paperInstruction('notebook', 'Tag-lish')).toMatch(/kuwaderno/);
    expect(isStarterInstruction('', [])).toBe(true);
    expect(isStarterInstruction('Write your answers in your notebook.', [])).toBe(true);
    expect(isStarterInstruction('Hanapin ang nawawalang numero.', ['Hanapin ang nawawalang numero.'])).toBe(true);
    expect(isStarterInstruction('Copy the table, then fill it in.', [])).toBe(false);
  });

  it('on paper the answer key is optional; on the phone a missing answer is still required', () => {
    const onPhone = lessonIssues(lesson(set()), 0, true).find((i) => i.id.startsWith('set-'));
    expect(onPhone?.what).toBe('No answer for item 2');
    const onPaper = lessonIssues(lesson(set({ where: 'paper' })), 0, true).find((i) => i.id.startsWith('set-'));
    expect(onPaper).toBeUndefined();
    const noQuestion = set({ where: 'paper', items: [{ n: 1, prompt: '', answer: '' }] });
    expect(lessonIssues(lesson(noQuestion), 0, true).find((i) => i.id.startsWith('set-'))?.what).toBe('No question for item 1');
  });

  it('labels choices the same way on paper as on the phone', () => {
    const items = [
      { n: 1, prompt: 'a', answer: '54', choices: ['45', '54', 'They are equal'] },
      { n: 2, prompt: 'b', answer: '6' },
      { n: 3, prompt: 'c', answer: '39' },
    ];
    expect(choiceOptions(items, 0)).toEqual(['45', '54', 'They are equal']);
    expect(choiceOptions(items, 1).sort()).toEqual(['39', '54', '6'].sort());
  });

  it('records the teacher’s check, never above the questions asked, and clears it', () => {
    const r: LessonResult = {
      id: 'res1',
      learnerId: 'l1',
      lessonId: 'lsn_p',
      lessonVersion: 1,
      completedAt: '2026-12-03T01:00:00Z',
      receivedAt: '2026-12-03T01:05:00Z',
      correct: 0,
      questions: 0,
      seconds: 300,
      paper: [{ page: 'pg1', title: 'Write the Number', items: 5, seconds: 240 }],
    };
    expect(paperLine(r.paper![0])).toBe('Write the Number · Done on paper in 4 min · not checked yet');
    const checked = withPaperCheck(r, 'pg1', 9);
    expect(checked.paper![0].checked).toBe(5);
    expect(paperLine(checked.paper![0])).toMatch(/checked: 5 of 5 right/);
    expect(withPaperCheck(checked, 'pg1', null).paper![0].checked).toBeUndefined();
  });
});

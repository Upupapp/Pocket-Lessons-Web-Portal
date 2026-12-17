import { describe, expect, it } from 'vitest';
import { workScore } from './class-results';
import { FORMAT_KINDS, framed, isTask, pickParts, questionsOf, quizItem, roles, taskProblem, teacherChecks, withQuestions, wroteOwn } from './child-tasks';
import { itemProblem, lessonIssues } from './lesson-checks';
import { lessonFiles } from './lesson-files';
import { pageDetail } from './lesson-parts';
import { usesEnglishNames } from './math-import';
import { Activity, Lesson, LessonPage, LessonResult, SetBlock, SetItem } from './models';
import { newKindSet, nextItem } from './number-activities';
import { writesOnPhone } from './own-words';
import { pastedPage } from './page-clipboard';
import { isPaper, workPlace } from './paper';
import { readyInfo, timedIndexes, voiceSeconds } from './part-timers';
import { playPages, seeded } from './play-order';
import { lessonTodo } from './todo';

const item = (over: Partial<SetItem>): SetItem => ({ n: 1, prompt: 'Tanong', answer: '', ...over });
const q = (over: Partial<Activity> = {}): Activity => ({ id: 'act_1', prompt: 'Ano ang kulay ng langit?', choices: ['asul', 'pula', 'berde'], answer: 0, ...over });
const page = (block: SetBlock, over: Partial<LessonPage> = {}): LessonPage => ({ id: 'p1', text: block.instruction, blocks: [block], ...over });
const lesson = (pages: LessonPage[], over: Partial<Lesson> = {}) => ({ id: 'l1', title: 'T', subject: 'english', pages, activities: [], assignedLevels: [], classIds: ['c1'], ...over }) as unknown as Lesson;

describe('the activities of AHA’s lesson format', () => {
  it('start with the child’s words for them, in the lesson’s language, and are told apart from the marked ones', () => {
    for (const k of FORMAT_KINDS) {
      const fil = newKindSet(k.key), en = newKindSet(k.key, true);
      expect([fil.title, en.title], k.key).toEqual([k.fil, k.en!.title]);
      expect(isPaper(fil), k.key).toBe(isTask(k.key));
      expect(writesOnPhone(fil), k.key).toBe(isTask(k.key));
      expect(nextItem(fil).n, k.key).toBe(fil.items.length + 1);
    }
    expect(FORMAT_KINDS.filter((k) => teacherChecks(k.key)).map((k) => k.key)).toEqual(['quiz', 'typed']);
  });

  it('shows a choice as its picture and its words, and puts it in the teacher’s sentence', () => {
    expect(pickParts('😀 Masaya')).toEqual({ face: '😀', words: 'Masaya' });
    expect(pickParts('Opo, tara na!')).toEqual({ face: '', words: 'Opo, tara na!' });
    expect(pickParts('🎉')).toEqual({ face: '🎉', words: '🎉' });
    expect(framed('Ngayon, ako ay ____.', '😀 Masaya')).toBe('Ngayon, ako ay masaya.');
    expect(framed('“____ ako!”', '😀 Masaya')).toBe('“Masaya ako!”');
    expect(framed(undefined, 'Masaya')).toBe('');
  });

  it('a Check-in needs two choices, a Role-Play two people', () => {
    expect(taskProblem('checkin', item({ cards: ['Opo', ' '] }), [])).toContain('2 or more');
    expect(taskProblem('checkin', item({ cards: ['Opo', 'Hindi pa'], text: 'Handa na ako.' }), [])).toContain('blank');
    expect(taskProblem('checkin', item({ cards: ['Opo', 'Hindi pa'] }), [])).toBe('');
    const lines = [item({ who: 'Maya' }), item({ n: 2, who: 'maya ' })];
    expect(taskProblem('role', item({}), lines)).toContain('who');
    expect(taskProblem('role', lines[0], lines)).toContain('2 different people');
    expect(roles([...lines, item({ who: 'Leo' })])).toEqual(['Maya', 'Leo']);
    expect(nextItem({ ...newKindSet('role'), items: [item({ who: 'Maya' }), item({ n: 2, who: 'Leo' })] }).who).toBe('Maya');
    expect(nextItem({ ...newKindSet('speak'), items: [item({ who: 'Level 1' })] }).who).toBe('Level 2');
  });

  it('only what the child wrote waits for the teacher', () => {
    const r = { correct: 0, questions: 0, paper: [{ page: 'a', title: 'Check-in', items: 1, seconds: 5, kind: 'checkin' }, { page: 'b', title: 'My Answer', items: 1, seconds: 50, kind: 'typed' }] } as unknown as LessonResult;
    expect(workScore([r]).toCheck).toBe(1);
    expect(r.paper!.map(workPlace)).toEqual(['on the phone', 'done on paper in 50 s']);
  });
});

describe('questions inside a part', () => {
  const match = q({ id: 'act_2', kind: 'match', prompt: 'Pagtambalin.', pairs: [{ left: 'aso', right: 'dog', pictureId: 'img_1', pictureBytes: 5 }, { left: 'pusa', right: 'cat' }], choices: ['dog', 'cat'] });

  it('keep the whole question, and a tap question with the right answer for older phones', () => {
    expect(quizItem(1, q())).toMatchObject({ prompt: 'Ano ang kulay ng langit?', answer: 'asul', choices: ['asul', 'pula', 'berde'] });
    expect(quizItem(2, match)).toMatchObject({ prompt: 'Pagtambalin.\naso ↔ ?', answer: 'dog', choices: ['dog', 'cat'] });
    const many = quizItem(3, q({ kind: 'multi', choices: ['a', 'b', 'c', 'd', 'e', ''], answer: 5, answers: [5] }));
    expect(many.choices).toEqual(['a', 'b', 'c', 'F']);
    expect(many.answer).toBe('F');
  });

  it('are checked like the questions at the end, each on its own line', () => {
    const set = withQuestions(newKindSet('quiz'), [q(), q({ id: 'act_3', prompt: ' ' }), q({ id: 'act_4', choices: ['a', ''] })]);
    expect(set.items.map((it) => itemProblem(set, it))).toEqual(['', 'Write the question', 'A choice is empty']);
    const issues = lessonIssues(lesson([page(set)]), 0, true).filter((x) => x.check === 'activities');
    expect(issues.map((x) => x.id)).toEqual(['act-act_3', 'act-act_4']);
    expect(issues[0]).toMatchObject({ target: 'pg-p1', where: expect.stringContaining('Question 2') });
    expect(pageDetail(page(set))).toBe('3 questions · Multiple Choice');
    expect(pageDetail(page(withQuestions(set, [q(), match])))).toBe('2 questions · Mixed types');
  });

  it('count and copy every file of theirs', () => {
    const set = withQuestions(newKindSet('quiz'), [q({ audioId: 'aud_1', audioBytes: 10, audioSeconds: 4, choiceMedia: [{ pictureId: 'img_2', pictureBytes: 7 }, {}, {}] }), match]);
    const words: LessonPage = { id: 'p2', text: '', blocks: [{ type: 'terms', items: [{ term: 'aso', meaning: 'dog', audioId: 'aud_2', audioBytes: 3, audioSeconds: 2 }] }] };
    const files = lessonFiles(lesson([page(set), words], { activities: [q({ pictureId: 'img_3', pictureBytes: 1 })] }));
    expect(Object.fromEntries(files.map((f) => [f.id, f.bytes]))).toEqual({ aud_1: 10, img_2: 7, img_1: 5, aud_2: 3, img_3: 1 });
    expect(voiceSeconds([page(set), words])).toBe(6);
    const copy = pastedPage(page(set), { aud_1: 'aud_9', img_1: 'img_9' });
    const [a, b] = questionsOf(copy.blocks![0] as SetBlock);
    expect([a.audioId, a.choiceMedia![0].pictureId, b.pairs![0].pictureId]).toEqual(['aud_9', undefined, 'img_9']);
    expect(a.id).not.toBe('act_1');
  });
});

describe('an answer in the child’s own words', () => {
  it('counts when a letter or a number is added to the sentence’s beginning, or other words stand in its place', () => {
    const frame = 'Natutunan ko na ____ ay ____.';
    expect(wroteOwn('Natutunan ko na ', frame)).toBe(false);
    expect(wroteOwn('Natutunan ko', frame)).toBe(false);
    expect(wroteOwn('Natutunan ko na .', frame)).toBe(false);
    expect(wroteOwn('Natutunan ko na 10', frame)).toBe(true);
    expect(wroteOwn('Masaya ako', frame)).toBe(true);
    expect([wroteOwn('', undefined), wroteOwn('?!', undefined), wroteOwn('Ñ', undefined)]).toEqual([false, false, true]);
  });
});

describe('the parts they are in', () => {
  const checkin = page(newKindSet('checkin'), { id: 'c', section: '#OOTD' });
  const quiz = page(withQuestions(newKindSet('quiz'), [q({ audioId: 'aud_1' })]), { id: 'q', section: '#OOTD' });
  const role = page({ ...newKindSet('role'), items: [1, 2, 3, 4].map((n) => item({ n, who: n % 2 ? 'Maya' : 'Leo' })) }, { id: 'r', section: '#OOTD' });

  it('a Check-in keeps its place and has no time to answer; the lines of a Role-Play keep their order', () => {
    expect(timedIndexes([checkin, quiz, role], '#OOTD', 'answer')).toEqual([1, 2]);
    expect(timedIndexes([checkin], '#OOTD', 'answer')).toEqual([0]);
    expect(readyInfo([checkin, quiz], '#OOTD', { seconds: 60 }, 1)).toMatchObject({ questions: 1, answer: 'choice', sound: true });
    for (let s = 1; s < 8; s++) {
      const out = playPages([checkin, quiz, role], { shuffleActivities: true, shuffleQuestions: true }, seeded(s));
      expect(out[0].id).toBe('c');
      const lines = out.find((p) => p.id === 'r')!.blocks![0] as SetBlock;
      expect(lines.items.map((it) => it.n)).toEqual([1, 2, 3, 4]);
    }
  });

  it('a to-do line in the teacher’s own words is ticked by the part it was given', () => {
    const list: LessonPage = { id: 't', text: '', blocks: [{ type: 'route', items: ['Kumustahan: Sabihin ang nararamdaman ko', 'Usap Tayo', 'Maglaro'], parts: ['Emotional Well Being Check-in', 'Kwentalakayan', ''] }] };
    const todo = lessonTodo([list], ['Emotional Well Being Check-in', 'Kwentalakayan'])!;
    expect(todo.followsParts).toBe(true);
    expect([todo.linesNaming('Emotional Well Being Check-in'), todo.linesNaming('Kwentalakayan'), todo.linesNaming('')]).toEqual([[0], [1], []]);
  });

  it('an Affirmation after the Hugot of the Day does not make the part names English', () => {
    expect(usesEnglishNames(['Magic Word', 'Hugot of the Day', 'Affirmation'])).toBe(false);
    expect(usesEnglishNames(['Magic Word', 'Affirmation'])).toBe(true);
  });
});

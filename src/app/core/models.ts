import type { AhaLang, CardMarks, Round } from './aha-cards';
import type { BoardKind, BoardParts } from './boards';
import type { SubjectKey } from './subjects';

/**
 * Teaching at the Right Level (TaRL) reading levels, lowest to highest: AHA's six (its answer to Q12 and the level
 * list of its TaRL Reading and Pagbasa tracker sheets). Saved records always use these English names.
 */
export const LEVELS = ['Beginner', 'Letter', 'Word', 'Paragraph', 'Short Story', 'Short Story w/ Comprehension'] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_HINT: Record<Level, string> = {
  Beginner: 'Cannot yet name most letters',
  Letter: 'Knows letters and their sounds',
  Word: 'Reads simple words',
  Paragraph: 'Reads a short paragraph',
  'Short Story': 'Reads a short story',
  'Short Story w/ Comprehension': 'Reads a short story and answers questions about it',
};

/** AHA's Filipino names for the reading levels (Q12). AHA gave none for Beginner, so it stays "Beginner". */
export const LEVEL_FIL: Record<Level, string> = {
  Beginner: 'Beginner',
  Letter: 'Titik',
  Word: 'Salita',
  Paragraph: 'Maikling Talata',
  'Short Story': 'Maikling Kwento',
  'Short Story w/ Comprehension': 'Maikling Kwento na may Pang-unawa',
};

/** A lesson's level as its teacher reads it: AHA's Filipino name on a Tagalog lesson, the English name on any other. */
export function levelName(level: Level, language?: string | null): string {
  return lessonLanguage(language) === 'Tagalog' ? (LEVEL_FIL[level] ?? level) : level;
}

/** The old fifth level "Story" is AHA's "Short Story" now (records saved before 14 December 2026). */
export function upgradeLevel(level: string): Level {
  return (level === 'Story' ? 'Short Story' : level) as Level;
}

/** AHA's numeracy levels, lowest to highest: a label on Math lessons, like the reading level. */
export const NUMERACY_LEVELS = ['Beginner', '1-Digit Recognition', '2-Digit Recognition', 'Subtraction', 'Division', 'Word Problem'] as const;
export type NumeracyLevel = (typeof NUMERACY_LEVELS)[number];

/** What a child at each level can do, as in the TaRL (ASER) numeracy check. */
export const NUMERACY_HINT: Record<NumeracyLevel, string> = {
  Beginner: 'Cannot yet read the numbers 1 to 9',
  '1-Digit Recognition': 'Reads the numbers 1 to 9',
  '2-Digit Recognition': 'Reads the numbers 10 to 99',
  Subtraction: 'Subtracts 2-digit numbers, with borrowing',
  Division: 'Divides a 3-digit number by a 1-digit number',
  'Word Problem': 'Solves number stories (word problems)',
};

/** How the phone shows a lesson's words: lined pad paper (the default), a storybook page, or one focus card at a time. */
export type DisplayStyle = 'pad' | 'storybook' | 'focus';

/** The main language of a lesson: a label for the lesson list (it never translates the lesson). */
export const LANGUAGES = ['English', 'Tag-lish', 'Tagalog', 'Mother tongue'] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * "Which mother tongue?" ("Other" lets the teacher type one). AHA's home languages come first, as AHA wrote them
 * (Q35: Cebuano, Hiligaynon and Waray, and Bisaya added by AHA), then the Philippines' other main mother tongues.
 */
export const AHA_MOTHER_TONGUES: { value: string; label: string }[] = [
  { value: 'Cebuano', label: 'Cebuano' },
  { value: 'Hiligaynon', label: 'Hiligaynon' },
  { value: 'Waray', label: 'Waray' },
  { value: 'Bisaya', label: 'Bisaya' },
];

export const MOTHER_TONGUES: { value: string; label: string }[] = [
  ...AHA_MOTHER_TONGUES,
  { value: 'Ilocano', label: 'Ilocano (Iloko)' },
  { value: 'Kapampangan', label: 'Kapampangan' },
  { value: 'Bikol', label: 'Bikol' },
  { value: 'Pangasinan', label: 'Pangasinan' },
  { value: 'Kinaray-a', label: 'Kinaray-a' },
  { value: 'Aklanon', label: 'Aklanon' },
  { value: 'Surigaonon', label: 'Surigaonon' },
  { value: 'Tausug', label: 'Tausug' },
  { value: 'Maguindanao', label: 'Maguindanao' },
  { value: 'Maranao', label: 'Maranao' },
  { value: 'Chavacano', label: 'Chavacano' },
  { value: 'Ybanag', label: 'Ybanag' },
  { value: 'Ivatan', label: 'Ivatan' },
  { value: 'Sambal', label: 'Sambal' },
  { value: 'Yakan', label: 'Yakan' },
];

/**
 * A lesson's language as one of the four choices. A lesson keeps its mother tongue's own name ("Cebuano") as its
 * language, so the server needs nothing new. Older lessons: "Filipino" (the old default) shows as Tagalog, and an old
 * regional choice ("Cebuano", "Ilocano"…) shows as that mother tongue.
 */
export function lessonLanguage(value: string | null | undefined): Language {
  const v = (value ?? '').trim();
  if (/^english$/i.test(v)) return 'English';
  if (/^tag-?lish$/i.test(v)) return 'Tag-lish';
  if (!v || /^(tagalog|filipino)$/i.test(v)) return 'Tagalog';
  return 'Mother tongue';
}

/** The lesson's mother tongue by name ("Cebuano"); empty when the language is not a mother tongue or none is chosen yet. */
export function motherTongueOf(value: string | null | undefined): string {
  const v = (value ?? '').trim();
  return lessonLanguage(v) === 'Mother tongue' && !/^mother tongue$/i.test(v) ? v : '';
}

/** How a lesson's language is shown in lists: "Tagalog", "Mother tongue · Cebuano". */
export function languageLabel(value: string | null | undefined): string {
  const main = lessonLanguage(value);
  if (main !== 'Mother tongue') return main;
  const tongue = motherTongueOf(value);
  return tongue ? `Mother tongue · ${tongue}` : 'Mother tongue';
}

/** The pilot target: every lesson pack stays under 2 MB so it moves easily over a hotspot or phone to phone. */
export const PACK_LIMIT_BYTES = 2 * 1024 * 1024;

export interface User {
  id: string;
  name: string;
  email: string;
  /** Browser-only pilot preview. With the API, passwords never reach the portal's storage. */
  passwordHash?: string;
  center: string;
  centerId?: string;
  role: 'Teacher' | 'Facilitator' | 'Center Lead' | 'M&E Officer' | 'Admin';
}

export interface Learner {
  id: string;
  /** The first name (formalName in admin-models.ts gives "Halimbawa, Rosa M."); older records can have the whole name here. */
  name: string;
  surname?: string;
  middleInitial?: string;
  /** 1 to 12; 0: not set (AHA's list has Daycare, Kinder, ALS and college too). */
  grade: number;
  /** The level set last, in either program (the one older phones read). */
  level: Level;
  /** The level in each of AHA's literacy programs (core/literacy.ts); none: not assessed in it yet. */
  pagbasaLevel?: Level | null;
  readingLevel?: Level | null;
  caregiver: string;
  createdAt: string;
}

export const GRADES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export const gradeText = (grade: number) => (grade ? `Grade ${grade}` : 'Grade not set');

/** A word card on the phone: "Number Form" · "Symbol of a number." */
export interface TermItem {
  term: string;
  meaning: string;
  example?: string;
  /** The teacher saying the word: the child taps to hear it. */
  audioId?: string;
  audioBytes?: number;
  audioSeconds?: number;
}

/** One step of a step path: the step in English, its Filipino line, and the numbers that go with it. */
export interface StepItem {
  text: string;
  note?: string;
  chips?: string[];
}

/** A number and its word name: "40 · forty". */
export interface PairItem {
  n: string;
  word: string;
}

/** How the child answers a numbered activity: the Type pad ("number": number and letter sides), word tiles, or 2 to 4 choices. */
export type AnswerType = 'number' | 'words' | 'choice';

/**
 * The kinds of numbered activity: Quick Practice (the worksheet kind), the number activities, the activities of AHA's
 * TaRL Numeracy and Literacy Activity Guides that work on a phone (core/number-activities.ts), and those of AHA's lesson
 * format (core/child-tasks.ts), each shown in its own way on the phone. Missing on a set = Quick Practice. Keep in step
 * with the server (src/teaching/lessons.ts).
 */
export const SET_KINDS = [
  'practice', 'count', 'hear', 'bundles', 'between', 'takeaway', 'share', 'story',
  // AHA's TaRL Numeracy Activity Guides, then its Literacy Activity Guides
  'chart', 'clap', 'expand', 'money', 'nine', 'addsticks', 'addmoney', 'oral', 'mindmap', 'times',
  'table', 'zeros', 'frame', 'box', 'ladder', 'divchart', 'divmoney', 'jump', 'wheel', 'expchart', 'diary', 'toss',
  'syllables', 'flip', 'rhyme', 'build', 'correct',
  'letterjump', 'basket', 'tictac', 'lettermap', 'talk', 'picture', 'wordmap', 'whatsnext', 'paragraph',
  // AHA's lesson format (17 December 2026): questions of any type inside a part, and the activities without right or wrong
  'quiz', 'checkin', 'rating', 'typed', 'speak', 'role',
] as const;
export type SetKind = (typeof SET_KINDS)[number];

/** One numbered item of an activity (numbered as on the paper worksheet) and its answer key. */
export interface SetItem {
  n: number;
  /** What the child sees: "538", "Seventy-Eight", "Jasmine - Thirty-five Pesos". */
  prompt: string;
  /** The answer from the Key to Correction. Empty until the teacher fills it in. */
  answer: string;
  /** Other answers that also count as right, e.g. "five hundred thirty-eight" without "and". */
  accept?: string[];
  // ---- Number activities: what the phone draws for the question ----
  /** The 3 answers to pick from (one is the answer), in the order shown. */
  choices?: string[];
  /** The object to count, take away or share: a picture key ("mango", "bird", "candy"). */
  icon?: string;
  /** Count and Tap: how many objects. */
  count?: number;
  /**
   * Before, After, Between: where the missing number is. A chart: read it or fill it in, and the way it is read. The box on
   * the floor: one jump or a twister. The wheel: count the stones or make the number. The diary: find a number or tell one's own.
   */
  ask?: 'before' | 'after' | 'between' | 'read' | 'fill' | 'jump' | 'twister' | 'count' | 'make' | 'find' | 'own' | 'right' | 'left' | 'down' | 'up' | 'zigzag';
  /** Two numbers: `take` is added to `total`, taken from it, or times it. */
  op?: 'add' | 'take' | 'times';
  /** Take-Away and Fair Sharing: how many at the start. Mind Map: the number in the middle. Multiplication: all the sticks. Dividing: the number shared. */
  total?: number;
  /** Take-Away: how many leave. Mind Map: the part of the pair the child sees. */
  take?: number;
  /** Fair Sharing: how many plates. Multiplication Using Sticks: how many groups. Dividing: by how many. Own words: how many sentences. */
  groups?: number;
  /** The cards laid out: the syllables of the chart (five a row), the letters of the box on the floor, the letter or the words of a mind map, or what a child can choose from in a Check-in ("😀 Masaya"). */
  cards?: string[];
  /** Correct the Incorrect: the word that makes the sentence wrong. */
  wrong?: string;
  /** The teacher's short story, the text to read, or a story's first sentence; a sentence the child's answer goes into ("Ako ay ____ ngayon."), or an example of an answer. */
  text?: string;
  /** Storytelling: the words a child can begin with ("Masaya ako dahil …"). */
  hint?: string;
  /** Who says the line (Role-Play), or its level (Speaking Task: "Level 1"). */
  who?: string;
  /** The teacher reading this question aloud (Hear and Find, Word Problems), or saying the line (Speaking Task, Role-Play). */
  audioId?: string;
  audioBytes?: number;
  audioSeconds?: number;
  /** Questions inside a part: the whole question. `prompt`, `choices` and `answer` are a simpler one for older apps. */
  q?: Activity;
}

/** How the guide stands beside an Affirmation (the guide's pictures, shared/guide.ts). */
export const AFFIRM_POSES = ['point', 'encourage', 'cheer', 'celebrate', 'wave'] as const;
export type AffirmPose = (typeof AFFIRM_POSES)[number];

/**
 * The parts a lesson page can be built from. The phone shows each in its own way: text on pad-paper lines,
 * word cards, point cards, a step path, number cards, worked examples, a numbered activity checked on the phone, or
 * an Affirmation (on a page of its own: the teacher's words in a speech bubble from the guide).
 */
export type Block =
  | { type: 'text'; text: string }
  | {
      type: 'route';
      title?: string;
      items: string[];
      /** The part of the lesson each line stands for, by name ('' for none): it is ready to tick when that part ends. */
      parts?: string[];
    }
  | { type: 'terms'; title?: string; items: TermItem[] }
  | { type: 'bullets'; title?: string; items: string[] }
  | { type: 'steps'; title?: string; items: StepItem[] }
  | { type: 'numbers'; title?: string; items: PairItem[] }
  | { type: 'examples'; title?: string; items: PairItem[] }
  | {
      type: 'set';
      title: string;
      instruction: string;
      answer: AnswerType;
      items: SetItem[];
      cheer?: string;
      praise?: string;
      kind?: SetKind;
      /** Where the child answers: on the phone when not set, or on paper (core/paper.ts). */
      where?: 'paper';
      /** On paper: in a notebook (the default) or on an activity sheet; or a game on the floor, or the child's own words on the phone. */
      paper?: PaperKind;
    }
  | {
      /**
       * An Affirmation, added from the ribbon where the teacher wants it (before an activity, after one, at the end of
       * a part), always on a page of its own: `title` is the heading ("Kaya mo 'yan!"), `text` the message,
       * `closing` the short line beside the guide ("Ipagpatuloy mo lang."), `pose` how the guide stands (pointing
       * when not set).
       */
      type: 'affirm';
      title?: string;
      text: string;
      closing?: string;
      pose?: AffirmPose;
    };

/**
 * Where the child does an activity the teacher checks: in the notebook, on an activity sheet / piece of paper, on the floor
 * with the family (a game the phone only calls), or in their own words on the phone (core/own-words.ts).
 */
export type PaperKind = 'notebook' | 'sheet' | 'floor' | 'phone';

/**
 * A word or a sentence the child wrote ("main": the main idea of a text); "family": someone at home wrote it. With `q` it
 * answers that question: typed, chosen from what the teacher gave ("pick"), a Self-Rating ("rate"), or how the child
 * thought it went after saying it aloud ("say").
 */
export interface OwnEntry {
  t: string;
  k?: 'word' | 'sentence' | 'main' | 'pick' | 'rate' | 'say';
  by?: 'family';
  q?: string;
}

export type BlockType = Block['type'];
export type SetBlock = Extract<Block, { type: 'set' }>;
export type AffirmBlock = Extract<Block, { type: 'affirm' }>;

export interface LessonPage {
  id: string;
  /** The page's words. For a page built from blocks, a plain-text copy of them (for checks and the computer voice). */
  text: string;
  /** The part of AHA's lesson routine this page belongs to ("Magic Word", "Bata Break", "#OOTD", …). */
  section?: string;
  /** When set, the phone shows these blocks instead of the plain text. */
  blocks?: Block[];
  /** IndexedDB keys for the recorded voice and the optional picture. */
  audioId?: string;
  audioBytes?: number;
  audioSeconds?: number;
  pictureId?: string;
  pictureBytes?: number;
  /** How big the photo is on the child's phone, and the shape it is cut to (core/picture-look.ts). */
  pictureLook?: PictureLook;
  /**
   * "computer": a labelled computer voice stands in until the teacher records this page. "none": the teacher publishes
   * this page without sound, though it should have a voice; the child sees a note there (core/lesson-sound.ts).
   */
  voice?: 'teacher' | 'computer' | 'none';
  /** Which computer voice reads the page (core/voices.ts). */
  narrator?: string;
  /**
   * When each word of the text starts in the recording, in milliseconds (one per word, in order), made with the
   * timing tools. The phone lights up each word exactly then. Cleared when the words change.
   */
  timings?: number[];
  /**
   * A Sing-Along Page: the song's verses, line by line. The page's `text` is the song as it is sung (the Chorus again
   * after every verse below it, see core/song.ts), so the recording, the word timing and the checks work as on a
   * reading page.
   */
  song?: Song;
  /**
   * A Reading Page's or Sing-Along Page's words made smaller on the child's phone, in percent of the size the
   * lesson's reading level gives them: 90, 80, 70 or 60 (core/text-size.ts). Not set: the level's size.
   */
  textScale?: number;
}

/** A photo's size and shape; what is not set is the normal size and the whole photo. */
export interface PictureLook {
  size?: 'small' | 'large';
  shape?: 'wide' | 'square' | 'tall';
}

/** One verse of a song, line by line; at most one verse of a song is its chorus. */
export interface SongVerse {
  lines: string[];
  koro?: boolean;
}

export interface Song {
  /** The song's name, shown above its verses (optional). */
  title?: string;
  verses: SongVerse[];
  /** One of AHA's own class songs (its key, core/aha-songs.ts): it needs no story source. */
  aha?: string;
}

/**
 * How the child answers a question, never by typing: tap one choice (the default), true or false, match the pairs, or
 * one of the answer boards (core/boards.ts).
 */
export type ActivityKind = 'choice' | 'truefalse' | 'match' | BoardKind;

export interface MatchPair {
  left: string;
  /** The words on the right; with a picture, the picture's name (the child sees only the picture). */
  right: string;
  pictureId?: string;
  pictureBytes?: number;
}

export const MIN_PAIRS = 2;
export const MAX_PAIRS = 4;

/** True or false in the lesson's language. */
export function trueFalseWords(language: string | undefined): [string, string] {
  return /^english$/i.test(language ?? '') ? ['True', 'False'] : ['Tama', 'Mali'];
}

/** A picture or a sound on a choice of a tap question (core/choices.ts). */
export interface ChoiceMedia {
  pictureId?: string;
  pictureBytes?: number;
  audioId?: string;
  audioBytes?: number;
  audioSeconds?: number;
  /** The choice is a sound the teacher has not recorded yet: a missing voice, not a choice left empty by mistake. */
  sound?: true;
}

/** A question: at the end of a lesson, or inside a part of it (SetItem.q). `pictureId`: the picture above the choices. */
export interface Activity extends BoardParts {
  id: string;
  prompt: string;
  /** Choices: the choices. True or false: the two words. Matching: the right-hand items, in pair order. A board: its items. */
  choices: string[];
  /** Choices with a picture or a sound: one entry for each choice, in order. Left out when all are words only. */
  choiceMedia?: ChoiceMedia[];
  /** The right choice (true or false: 0 is true). Matching and most boards: always 0. */
  answer: number;
  /** "none": published without sound, though some of its choices are sounds. The phone shows a note and does not mark it. */
  voice?: 'none';
  kind?: ActivityKind;
  /** Matching: 2 to 4 pairs, each left item with its right one. The phone mixes up the right-hand column. */
  pairs?: MatchPair[];
  /** The teacher reading the question aloud (optional). */
  audioId?: string;
  audioBytes?: number;
  audioSeconds?: number;
  /** Shown to the child after a wrong answer. */
  hint?: string;
  /** Made by the file import; the teacher should check it. */
  auto?: boolean;
}

export const MIN_CHOICES = 2;
export const MAX_CHOICES = 4;

/** The share of checkpoint questions a child must get right (UpUp proposal, for AHA to confirm). */
export const PASS_MARK = 0.8;

export type LessonStatus = 'draft' | 'published';
export type LessonKind = 'lesson' | 'checkpoint';

export interface Lesson {
  id: string;
  title: string;
  level: Level;
  language: string;
  objective: string;
  minutes: number;
  pages: LessonPage[];
  activities: Activity[];
  status: LessonStatus;
  version: number;
  assignedLevels: Level[];
  /** The classes that get this lesson: only children in them download it. Needed before publishing. */
  classIds?: string[];
  /** "Publish anyway": what the published version left out (for example ["voice"]), to finish later. */
  skippedChecks?: import('./lesson-checks').CheckKey[];
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
  /** Set when the lesson belongs to a unit (a story split into short lessons plus a checkpoint). */
  unitId?: string;
  unitIndex?: number;
  kind?: LessonKind;
  /** Words that come back in spaced review if the child misses them. */
  reviewWords?: string[];
  /** The subject world children see it in. Needed before publishing. */
  subject?: SubjectKey;
  /** Where the story comes from: "Original", or the book's title and author. Needed before publishing a lesson with a story. */
  storySource?: string;
  /** Math lessons: AHA's numeracy level. */
  numeracyLevel?: NumeracyLevel;
  /** How the phone shows the words (pad paper when not set). */
  displayStyle?: DisplayStyle;
  /** A new order of the activities in each part every time the lesson is played (reading pages stay put). */
  shuffleActivities?: boolean;
  /** With shuffleActivities: the questions inside each activity are mixed too (their numbers stay). */
  shuffleQuestions?: boolean;
  /** The teacher's line under each part's name on the child's part card, by part name. */
  partNotes?: Record<string, string>;
  /** A countdown on some parts, by part name (core/part-timers.ts). */
  partTimers?: Record<string, PartTimer>;
  /** The day the lesson is for ("2026-12-16"): a day of lessons fits 20 to 45 minutes (core/day-length.ts). */
  day?: string;
  /** Taken off the family phones since then: a draft again, until it is published as the next version. */
  unpublishedAt?: string;
  /** In the Archive since then: off the phones and out of the teacher's list, for as long as they want. */
  archivedAt?: string;
  /** In the Trash since then: hidden everywhere, restorable as it was, deleted for good after TRASH_DAYS. */
  trashedAt?: string;
}

/**
 * On the family phones: published, and not unpublished, archived or in the Trash. One the teacher is changing (a draft
 * again) is still there, in its published version.
 */
export const onPhones = (l: Pick<Lesson, 'publishedAt' | 'unpublishedAt' | 'archivedAt' | 'trashedAt'>): boolean =>
  !!l.publishedAt && !l.unpublishedAt && !l.archivedAt && !l.trashedAt;

/** Published, but in no class: its class was removed. No family phone has it until it is sent to another one. */
export const noClass = (l: Pick<Lesson, 'status' | 'classIds'>): boolean => l.status === 'published' && !l.classIds?.length;

/** Time to answer a part's activities, or a break the child waits through (a dance, a stretch). */
export type TimerKind = 'answer' | 'break';
/** Time to answer, when the time is up: the child may finish, or the lesson goes on to the next part. */
export type TimeUp = 'finish' | 'move-on';

/** A countdown on one part of a lesson. It never marks a child wrong (keep in step with the server and the phone). */
export interface PartTimer {
  /** 10 seconds to 60 minutes. */
  seconds: number;
  /** "answer" when not set. */
  kind?: TimerKind;
  /** "finish" when not set. */
  timeUp?: TimeUp;
}

/** A timed part of a finished lesson, as the phone sends it: the time set, the time taken, and in time or not. */
export interface PartTime {
  part: string;
  kind: TimerKind;
  limit: number;
  seconds: number;
  inTime: boolean;
  /** The lesson moved on at Time's Up with this many questions not answered. */
  left?: number;
}

/** Lessons and units stay in the Trash this long, then they are deleted for good (the server does the same). */
export const TRASH_DAYS = 30;

/** A story split into short lessons on one learning path, ending with a checkpoint. */
export interface Unit {
  id: string;
  title: string;
  author?: string;
  level: Level;
  language: string;
  /** The file the unit was imported from, and the label printed on it (e.g. "Reading for Grades 1-2 · Aralin 1"). */
  sourceFile?: string;
  sourceLabel?: string;
  /** The subject world of the whole unit; its lessons share it. */
  subject?: SubjectKey;
  createdAt: string;
  /** In the Archive (with its lessons) since then. */
  archivedAt?: string;
  /** In the Trash (with its lessons) since then. */
  trashedAt?: string;
}

/** A class at the teacher's center, for the "Send to classes" picker. The administrator manages classes. */
export interface ClassInfo {
  id: string;
  name: string;
  program: string;
  level: string;
  schedule: string;
  /** Its teachers' names joined ("Ana Reyes and Ben Cruz"), and one by one. */
  teacherName?: string;
  teacherNames?: string[];
  children: number;
  /** The children in the class now (class results). */
  learnerIds?: string[];
  /** The signed-in teacher's own class. */
  mine: boolean;
  /** Teachers can send lessons only to their own classes. */
  canSend: boolean;
}

/** A lesson a child finished on the family phone (sent back at the phone's next check-in). */
export interface LessonResult {
  id: string;
  learnerId: string;
  lessonId: string;
  lessonVersion: number;
  completedAt: string;
  receivedAt: string;
  correct: number;
  questions: number;
  seconds: number;
  /** The lesson's timed parts (phones with timers send them). */
  parts?: PartTime[];
  /** Activities done on paper (not in correct/questions), with the teacher's check once she has one. */
  paper?: PaperWork[];
}

/** An activity a child did on paper: its page, name, number of questions, time until TAPOS NA!, and the teacher's check. */
export interface PaperWork {
  page: string;
  title: string;
  items: number;
  seconds: number;
  /** The activity's kind, when its answers have no right or wrong (core/child-tasks.ts teacherChecks). */
  kind?: SetKind;
  /** What the child wrote, chose or said on the phone (the talking and writing activities). */
  own?: OwnEntry[];
  /** How many were right, recorded by the teacher after checking the notebook or sheet. */
  checked?: number;
}

/**
 * What a parent sent from the parent area of the phone: a photo of the child's written work for a paper activity, or a
 * recording of the child reading a page (Plans 11 and 12). The file itself is opened from the server (core/sent-work.ts).
 */
export interface SentWork {
  id: string;
  learnerId: string;
  lessonId: string;
  /** The page of the paper activity, or the page that was read. */
  page: string;
  kind: 'photo' | 'reading';
  title: string;
  mimeType: string;
  bytes: number;
  /** A recording's length. */
  seconds?: number;
  takenAt: string;
  receivedAt: string;
}

export type AssessmentType = 'placement' | 'fluency';

export interface Assessment {
  id: string;
  learnerId: string;
  type: AssessmentType;
  date: string;
  /** Level recorded after this check. */
  level: Level;
  previousLevel?: Level;
  /** Fluency checks only. */
  passage?: string;
  wordsTotal?: number;
  missedIndexes?: number[];
  seconds?: number;
  accuracy?: number;
  wcpm?: number;
  note: string;
  by: string;
  /** A check on AHA's TaRL Literacy cards (Plan 05, step 8): the card, the round, and what the teacher marked. */
  language?: AhaLang;
  card?: number;
  round?: Round;
  marks?: CardMarks;
  /** The center's version of the card it was given on (Plan 14, step 10); none: AHA's original. */
  toolVersion?: string | null;
}

export function uid(prefix: string): string {
  const rand = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}_${Date.now().toString(36)}${rand[0].toString(36)}${rand[1].toString(36)}`.slice(0, 24);
}

export function levelIndex(level: Level): number {
  return LEVELS.indexOf(level);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

/** "1 page", "3 pages", "1 activity", "2 activities". */
export function plural(n: number, one: string, many = /[^aeiou]y$/.test(one) ? `${one.slice(0, -1)}ies` : `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

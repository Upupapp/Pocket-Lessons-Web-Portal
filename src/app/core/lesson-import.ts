/**
 * Turns the text of a lesson file (an AHA reading lesson: story, comprehension questions, answer key)
 * into a unit plan: short lessons on one path, practice words, and a checkpoint.
 * Pure functions with no browser APIs, so the same code can move to the backend later.
 */

export interface ImportedQuestion {
  number: number;
  prompt: string;
  choices: string[];
  /** Index into choices, or -1 when the answer key does not cover this question. */
  answer: number;
}

export interface ParsedLesson {
  title: string;
  author: string;
  /** e.g. "Reading for Grades 1-2 · Aralin 1" */
  label: string;
  paragraphs: string[];
  questions: ImportedQuestion[];
  warnings: string[];
  /** Where the story comes from, when the file says ("Story source: …"). */
  source?: string;
  /** The Magic Word part: new words and their meanings. They are practised first. */
  magicWords?: { word: string; meaning: string }[];
  /** Pictures read from a Word file or slide deck (set by the import pop-up). */
  pictures?: Blob[];
  /** For each paragraph: the index of its picture in `pictures`, or -1. */
  pictureOf?: number[];
}

export interface PlannedLesson {
  title: string;
  paragraphs: string[];
  words: number;
  minutes: number;
  reviewWords: string[];
  practice: { prompt: string; choices: string[]; answer: number }[];
  /** For each paragraph: the index of its picture in the file's pictures, or -1. */
  pictures: number[];
}

export interface UnitPlan {
  lessons: PlannedLesson[];
  checkpoint: { title: string; intro: string; questions: ImportedQuestion[] };
}

const STORY_MARK = /^(story|kuwento|kwento)$/i;
const QUESTIONS_MARK = /^(comprehension questions|questions|mga tanong|tanong)\b/i;
const KEY_MARK = /^(key to corrections?|answer key|susi sa pagwawasto|susi)\b/i;
/** AHA's routine part for new words (the standard lesson template). */
const MAGIC_MARK = /^(magic words?|mga bagong salita)\b/i;
/** The other routine parts: read past (they are made in the editor), and named on the review page. */
const OTHER_MARK = /^(gawain checklist|bata break|#?\s?ootd|pabaong ensayo|hugot of the day)\b/i;
const SOURCE_LINE = /^(story source|source of the story|pinagmulan ng kuwento|pinagmulan)\s*[:：]\s*(.*)$/i;
const MAGIC_LINE = /^(?:[-•*]|\d{1,2}[.)])?\s*(.+?)\s+[-–—:=]\s+(.+)$/;
const PICTURE_MARK = /^\[\[picture:(\d+)\]\]$/;
/** A note for the teacher in the standard template, "[ … ]": never part of the lesson. */
const NOTE_LINE = /^\[(?!\[)[^\]]*\]$/;
const QUESTION_LINE = /^(\d{1,2})[.)]\s+(.+)$/;
const OPTION_LINE = /^([A-Da-d])[.)]\s+(.+)$/;
const KEY_LINE = /^(\d{1,2})[.)]?\s*[-:]?\s*\(?([A-Da-d])\)?(?:[\s.)]|$)/;
const LABEL_LINE = /\b(grades?|baitang)\s*\d|^(aralin|lesson)\s*\d+$/i;
const RULE_LINE = /^[-–—_*=\s]{3,}$/;

/** Words that are too common to practise on their own. */
const COMMON = new Set(
  (
    'ang ng sa na at ay mga si ni kay ko mo niya namin natin nila kami tayo sila ako ikaw siya ito iyan iyon ' +
    'hindi oo wala may mayroon din rin lang naman pala nga po opo pero kung kaya dahil para tapos saka ' +
    'sabi niyang kaniyang kanyang kanilang kaniya kanila amin aming iyong inyo ating akin aking atin ' +
    'siyang akong kong nating naming ninyo itong iyang yung sila kamiy tayoy ' +
    'noong ngayon dapat siguro ganito ganiyan ganoon parang habang pagkatapos kahit ano sino paano bakit ' +
    'isang dalawa dalawang tatlo tatlong apat lahat buong buo mas pinaka laging lagi ulit muli ' +
    'the and for with this that from have your'
  ).split(' '),
);

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
export const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length;

/**
 * Invisible control characters (all but tab and line breaks). A PDF's icons and bullets that have no letter
 * come out as U+0000, which the server's database cannot store, so they are dropped from imported text.
 */
export const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Splits text into blocks separated by blank lines; each block keeps its lines. */
function blocks(text: string): string[][] {
  return text
    .replace(CONTROL_CHARS, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((b) => b.split('\n').map(clean).filter(Boolean))
    .filter((b) => b.length);
}

function joinLines(lines: string[]): string {
  return lines.reduce((acc, line) => {
    if (!acc) return line;
    // A word broken at the end of a line ("kapa-" + "tid") joins without a space.
    if (/[a-zà-ÿ]-$/i.test(acc) && /^[a-zà-ÿ]/.test(line)) return acc + line;
    return `${acc} ${line}`;
  }, '');
}

export function parseLessonText(text: string): ParsedLesson {
  const warnings: string[] = [];
  const labelParts: string[] = [];
  let title = '';
  let author = '';
  const paragraphs: string[] = [];
  const questionLines: string[] = [];
  const keyLines: string[] = [];
  let source = '';
  const magicWords: { word: string; meaning: string }[] = [];
  const otherParts: string[] = [];
  // Pictures wait for the next story paragraph (a picture usually stands above the words it shows).
  const pictureOf: number[] = [];
  const pending: number[] = [];
  let picturesLeft = 0;

  type Section = 'head' | 'story' | 'questions' | 'key' | 'magic' | 'other';
  let section: Section = 'head';
  const all = blocks(text);
  const hasStoryMark = all.some((b) => b.some((l) => STORY_MARK.test(l)));
  if (!hasStoryMark) section = 'story';

  for (const block of all) {
    let storyLines: string[] = [];
    const flushStory = () => {
      if (storyLines.length) {
        paragraphs.push(joinLines(storyLines));
        pictureOf.push(pending.length ? pending.shift()! : -1);
      }
      storyLines = [];
    };
    for (const line of block) {
      const pic = PICTURE_MARK.exec(line);
      if (pic) {
        flushStory();
        if (section === 'head' || section === 'story') pending.push(+pic[1]);
        else picturesLeft++;
        continue;
      }
      const src = SOURCE_LINE.exec(line);
      if (src) {
        if (src[2].trim()) source = clean(src[2]).replace(/^[“"]|[”"]$/g, '');
        continue;
      }
      if (STORY_MARK.test(line)) { flushStory(); section = 'story'; continue; }
      if (QUESTIONS_MARK.test(line) || /^(kwentalakayan|kuwentalakayan)\b/i.test(line)) { flushStory(); section = 'questions'; continue; }
      if (KEY_MARK.test(line)) { flushStory(); section = 'key'; continue; }
      if (MAGIC_MARK.test(line) && line.length < 60) { flushStory(); section = 'magic'; continue; }
      if (OTHER_MARK.test(line) && line.length < 70) {
        flushStory();
        section = 'other';
        otherParts.push(line.split(/[:·–—]/)[0].trim());
        continue;
      }
      if (RULE_LINE.test(line) || NOTE_LINE.test(line)) continue;
      if (section === 'other') continue;
      if (section === 'magic') {
        const m = MAGIC_LINE.exec(line);
        if (m && m[1].length <= 30) magicWords.push({ word: clean(m[1]), meaning: clean(m[2]) });
        continue;
      }

      if (section === 'head') {
        if (LABEL_LINE.test(line) && line.length < 60) labelParts.push(line);
        else if (!title && line.length < 70) title = line;
        continue;
      }
      if (section === 'story') {
        if (!title && !paragraphs.length && !storyLines.length && line.length < 70 && !/[.!?]["”’]?$/.test(line)) {
          title = line;
          continue;
        }
        // The story's title again, above the story (the template has the lesson title at the top too).
        if (title && !paragraphs.length && !storyLines.length && line.toLowerCase() === title.toLowerCase()) continue;
        if (!author && !paragraphs.length && !storyLines.length && (/^\(.{2,60}\)$/.test(line) || /^(ni|by|isinulat ni)\s/i.test(line))) {
          author = line.replace(/^\(|\)$/g, '').replace(/^(ni|by|isinulat ni)\s+/i, '').trim();
          continue;
        }
        if (LABEL_LINE.test(line) && line.length < 60 && !paragraphs.length && !storyLines.length) {
          labelParts.push(line);
          continue;
        }
        storyLines.push(line);
        continue;
      }
      if (section === 'questions') questionLines.push(line);
      else if (section === 'key') keyLines.push(line);
    }
    flushStory();
  }

  // Questions: "1. Prompt" lines, then "A) choice" lines; other lines continue the previous item.
  const questions: ImportedQuestion[] = [];
  let lastWasOption = false;
  for (const line of questionLines) {
    const q = QUESTION_LINE.exec(line);
    const o = OPTION_LINE.exec(line);
    if (q && !o) {
      questions.push({ number: +q[1], prompt: clean(q[2]), choices: [], answer: -1 });
      lastWasOption = false;
    } else if (o && questions.length) {
      questions[questions.length - 1].choices.push(clean(o[2]));
      lastWasOption = true;
    } else if (questions.length) {
      const cur = questions[questions.length - 1];
      if (lastWasOption && cur.choices.length) cur.choices[cur.choices.length - 1] = joinLines([cur.choices[cur.choices.length - 1], line]);
      else cur.prompt = joinLines([cur.prompt, line]);
    }
  }

  // Answer key: "1. B (Bibingka)".
  const key = new Map<number, number>();
  for (const line of keyLines) {
    const k = KEY_LINE.exec(line);
    if (k) key.set(+k[1], k[2].toUpperCase().charCodeAt(0) - 65);
  }
  for (const q of questions) {
    const a = key.get(q.number);
    if (a !== undefined && a < q.choices.length) q.answer = a;
  }

  // Pictures after the last paragraph go on the last pages that have none.
  for (let i = paragraphs.length - 1; i >= 0 && pending.length; i--) if (pictureOf[i] < 0) pictureOf[i] = pending.pop()!;
  picturesLeft += pending.length;

  if (!paragraphs.length) warnings.push('No story text was found. Check that the file has a "Story" section.');
  if (!title) warnings.push('No story title was found. Type one in before creating the unit.');
  if (!questions.length) warnings.push('No comprehension questions were found. The checkpoint will need questions added by hand.');
  const noKey = questions.filter((q) => q.answer < 0).map((q) => q.number);
  if (noKey.length) warnings.push(`No answer in the key for question ${noKey.join(', ')}. Pick the right choice by hand.`);
  const odd = questions.filter((q) => q.choices.length < 2 || q.choices.length > 4).map((q) => q.number);
  if (odd.length) warnings.push(`Question ${odd.join(', ')} needs 2 to 4 choices.`);
  for (const p of paragraphs) if (p.length > 400) { warnings.push('Some paragraphs are long; they were split into shorter pages.'); break; }
  if (picturesLeft) warnings.push(`${picturesLeft === 1 ? '1 picture' : `${picturesLeft} pictures`} outside the story (in the questions or other parts) ${picturesLeft === 1 ? 'was' : 'were'} left out. Add ${picturesLeft === 1 ? 'it' : 'them'} in the editor if needed.`);
  if (otherParts.length) {
    const named = [...new Set(otherParts)].filter((n) => !(paragraphs.length && /^bata break/i.test(n)));
    if (named.length) warnings.push(`Read past: ${named.join(', ')}. These parts are not made into pages by the import yet; add them in the editor.`);
  }

  // Long paragraphs become several pages; the picture stays with the first.
  const pages: string[] = [];
  const pics: number[] = [];
  paragraphs.forEach((p, i) =>
    splitLong(p).forEach((part, j) => {
      pages.push(part);
      pics.push(j === 0 ? pictureOf[i] : -1);
    }),
  );
  return {
    title: toTitle(title),
    author,
    label: labelParts.map(toTitle).join(' · '),
    paragraphs: pages,
    questions,
    warnings,
    ...(source ? { source } : {}),
    ...(magicWords.length ? { magicWords } : {}),
    ...(pics.some((n) => n >= 0) ? { pictureOf: pics } : {}),
  };
}

/** "HATING KAPATID" becomes "Hating Kapatid"; mixed-case titles are kept. */
function toTitle(s: string): string {
  if (s !== s.toUpperCase()) return s;
  const small = new Set(['for', 'of', 'and', 'the', 'to', 'sa', 'ng', 'at', 'ang']);
  return s
    .toLowerCase()
    .split(' ')
    .map((w, i) => (i > 0 && small.has(w) ? w : w.replace(/(^|-)(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())))
    .join(' ');
}

/** Pages hold up to 400 characters; longer paragraphs are split at sentence ends. */
function splitLong(p: string): string[] {
  if (p.length <= 400) return [p];
  const sentences = p.match(/[^.!?]+[.!?]+["”’]?\s*|[^.!?]+$/g) ?? [p];
  const out: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if (cur && (cur + s).length > 400) { out.push(cur.trim()); cur = ''; }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** About 100 words per short lesson for struggling readers: 5 to 10 minutes with listening and practice. */
export const WORDS_PER_LESSON = 100;

export function suggestedLessonCount(paragraphs: string[]): number {
  const words = paragraphs.reduce((s, p) => s + countWords(p), 0);
  return Math.max(1, Math.min(6, Math.round(words / WORDS_PER_LESSON) || 1, paragraphs.length));
}

/** Splits paragraphs into `count` groups in story order, with word counts as even as possible. */
export function splitParagraphs(paragraphs: string[], count: number): string[][] {
  const n = Math.max(1, Math.min(count, paragraphs.length));
  const p = paragraphs.length;
  const prefix = [0];
  for (const para of paragraphs) prefix.push(prefix[prefix.length - 1] + countWords(para));
  const target = prefix[p] / n;
  // best[k][i]: lowest cost to put the first i paragraphs into k groups (cost = squared distance from the even share).
  const best = Array.from({ length: n + 1 }, () => new Array<number>(p + 1).fill(Infinity));
  const from = Array.from({ length: n + 1 }, () => new Array<number>(p + 1).fill(0));
  best[0][0] = 0;
  for (let k = 1; k <= n; k++) {
    for (let i = k; i <= p; i++) {
      for (let j = k - 1; j < i; j++) {
        const cost = best[k - 1][j] + (prefix[i] - prefix[j] - target) ** 2;
        if (cost < best[k][i]) {
          best[k][i] = cost;
          from[k][i] = j;
        }
      }
    }
  }
  const groups: string[][] = [];
  let end = p;
  for (let k = n; k > 0; k--) {
    const start = from[k][end];
    groups.unshift(paragraphs.slice(start, end));
    end = start;
  }
  return groups;
}

const tokenize = (s: string) => s.match(/[\p{L}]+(?:[-'’][\p{L}]+)*/gu) ?? [];

/** Names and other capitalised words that never appear in lower case are left out of practice. */
function vocabulary(paragraphs: string[]): Map<string, number> {
  const lower = new Map<string, number>();
  for (const w of paragraphs.flatMap(tokenize)) {
    if (w !== w.toLowerCase()) continue;
    lower.set(w, (lower.get(w) ?? 0) + 1);
  }
  return lower;
}

/** Up to `max` practice words for a part: new in this part, used often in the story, and not too short. */
export function pickReviewWords(part: string[], vocab: Map<string, number>, taken: Set<string>, max = 3): string[] {
  const seen = new Set<string>();
  const scored: { w: string; score: number; order: number }[] = [];
  tokenize(part.join(' ')).forEach((raw, order) => {
    const w = raw.toLowerCase();
    if (seen.has(w) || taken.has(w) || COMMON.has(w) || w.length < 5 || !vocab.has(w)) return;
    seen.add(w);
    scored.push({ w, score: (vocab.get(w) ?? 0) * 3 + Math.min(w.length, 10) / 2, order });
  });
  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, max)
    .map((s) => s.w);
}

/** "Tap the word you hear": the right word plus two other story words that look different. */
function wordTap(word: string, pool: string[], seed: number): { prompt: string; choices: string[]; answer: number } {
  const others = pool.filter((w) => w !== word);
  const distinct = others.filter((w) => w[0] !== word[0]);
  const picks = [...distinct, ...others.filter((w) => !distinct.includes(w))].slice(seed % 3, (seed % 3) + 2);
  while (picks.length < 2 && others.length > picks.length) picks.push(others[picks.length]);
  const answer = seed % (picks.length + 1);
  const choices = [...picks];
  choices.splice(answer, 0, word);
  // The word is only spoken (in the teacher's recording), so the child listens instead of matching letters.
  return { prompt: 'Pakinggan, saka tapikin ang salitang maririnig mo.', choices, answer };
}

export function planUnit(parsed: ParsedLesson, lessonCount: number, title = parsed.title): UnitPlan {
  const groups = splitParagraphs(parsed.paragraphs, lessonCount);
  const vocab = vocabulary(parsed.paragraphs);
  const taken = new Set<string>();
  // The file's Magic Words come first, in the part where each one is first read.
  const magic = (parsed.magicWords ?? []).map((m) => m.word.toLowerCase()).filter((w) => /^[\p{L}'’-]+$/u.test(w));
  const words = groups.map((g) => {
    const inPart = new Set(tokenize(g.join(' ')).map((w) => w.toLowerCase()));
    const first = magic.filter((w) => inPart.has(w) && !taken.has(w)).slice(0, 3);
    first.forEach((w) => taken.add(w));
    return [...first, ...pickReviewWords(g, vocab, taken, 3 - first.length).map((w) => (taken.add(w), w))];
  });
  const pool = [...taken];
  // Groups are the paragraphs in order, so each group's pictures are the next slice of pictureOf.
  let offset = 0;
  const lessons = groups.map((g, i): PlannedLesson => {
    const n = g.reduce((s, p) => s + countWords(p), 0);
    const pictures = g.map((_, j) => parsed.pictureOf?.[offset + j] ?? -1);
    offset += g.length;
    return {
      pictures,
      title: `${title || 'Story'} · Part ${i + 1}`,
      paragraphs: g,
      words: n,
      minutes: Math.max(5, Math.min(10, 5 + Math.round(n / 40))),
      reviewWords: words[i],
      practice: pool.length >= 3 ? words[i].slice(0, 2).map((w, j) => wordTap(w, pool, i * 2 + j)) : [],
    };
  });
  return {
    lessons,
    checkpoint: {
      title: `${title || 'Story'} · Checkpoint`,
      intro: 'Natapos mo ang kuwento! Sagutin natin ang mga tanong tungkol dito.',
      questions: parsed.questions,
    },
  };
}

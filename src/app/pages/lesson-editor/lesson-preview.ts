import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { partNote } from '../../core/lesson-templates';
import { ANSWER_TYPES } from '../../core/math-import';
import { Activity, AnswerType, DisplayStyle, Lesson, LessonPage, OwnEntry, PASS_MARK, SetBlock, lessonLanguage, plural } from '../../core/models';
import { PAGE_KIND_LABEL, affirmOf, answerTypeLabel, isSongPage, lessonParts, pageKind, partName, setOf as findSet, takesDisplayStyle } from '../../core/lesson-parts';
import { TaskKind, isTask, questionsOf, teacherChecks } from '../../core/child-tasks';
import { songLines, songOrder, songScreens } from '../../core/song';
import { DISPLAY_STYLES, MeasureWord, TEXT_SIZES, pageScreens, playPages, seeded, styleLabel, wordAt } from '../../core/play-order';
import { kindInfo } from '../../core/number-activities';
import { media } from '../../core/storage';
import { BLOCK_INFO } from '../../core/math-builder';
import { lessonTodo } from '../../core/todo';
import { BlockRun, ChildPage, ChildSet, NO_RUN, PartTodo, SetProgress } from '../../shared/child-page';
import { ChildPaper } from '../../shared/child-paper';
import { ChildAffirm } from '../../shared/child-affirm';
import { isPaper } from '../../core/paper';
import { writesOnPhone } from '../../core/own-words';
import { ChildOwn } from '../../shared/child-own';
import { ChildTasks } from '../../shared/child-tasks';
import { Guide, GuidePose } from '../../shared/guide';
import { CheerMove, GuideMoment, MOMENT_MS, MomentPlan, momentPlace, nextMove } from '../../shared/guide-moment';
import { MediaImage } from '../../shared/media-image';
import { choiceMediaOf } from '../../core/choices';
import { silentChoices } from '../../core/lesson-sound';
import { BoardAnswer, NO_ANSWER, answered, boardKind, boardRight, isBoard, keepRight, looksAtPicture, questionTypeLabel, rightAnswer, rightText } from '../../core/boards';
import { QuestionBoard } from '../../shared/question-board';
import { VoiceNote } from '../../shared/voice-note';
import { pictureFactor, pictureRatio } from '../../core/picture-look';
import { LESSON_FONT, lessonTextSize, subjectIcon, subjectOf, themeVars } from '../../core/subjects';
import { pageTextSize, textScaleOf } from '../../core/text-size';
import { FitText } from '../../shared/fit-text';
import { clock, kindOf, partTimer, readyInfo, readyLines, readyTime, timedIndexes, timerLabel, timerWords } from '../../core/part-timers';
import { PrepIcon } from '../../shared/prep-icon';

/** A question counts unless one of its answers is a sound nobody recorded (core/lesson-sound.ts). */
const counted = (a: Activity) => !silentChoices(a).length;

type Screen = 'start' | 'step' | 'finish';
type Feedback = 'good' | 'retry' | 'reveal' | null;
/** A part opening card: the part of the routine that starts next, "Bahagi 2 ng 5". */
interface PartCard {
  kind: 'part';
  title: string;
  fil: string;
  icon: string;
  n: number;
  total: number;
  /** Its part, the part whose card came before it (null for the first), and its first page among the pages played. */
  section: string;
  prev: string | null;
  at: number;
}
/** A page, a tap question (the `n`th of `of`: at the end of the lesson, or inside a part, on `page`), or a part's card. */
type Step = { kind: 'page'; page: LessonPage; n: number } | { kind: 'activity'; activity: Activity; n: number; of: number; page?: LessonPage; pageNo?: number } | PartCard;

/**
 * What the preview shows: the whole lesson from its start screen, or one part, one page or one activity on its
 * own (page numbers are 0-based and inclusive).
 */
export type PreviewScope =
  | { kind: 'lesson' }
  | { kind: 'part'; from: number; to: number; title: string }
  | { kind: 'page'; index: number }
  | { kind: 'activity'; index: number }
  | { kind: 'questions' };

interface Result {
  firstTry: boolean;
  correct: boolean;
}

/** Beside the phone: what happens with the child's answer in the activities of AHA's lesson format. */
const TASK_NOTES: Record<TaskKind, string> = {
  checkin: 'The child chooses, and reads your sentence with the choice in it, if you wrote one. The choice is in the child’s results; there is nothing for you to check.',
  rating: 'The child’s own opinion of what they can do, in their results. After “Not yet” the phone suggests doing that part again.',
  typed: 'The child writes with the letters on the screen, or says the answer aloud. Your sample answer, if there is one, shows after. What the child wrote comes to your Results page, where you record your check.',
  speak: 'The child can start at any level. They hear you, record themself, play it back and say how it went. The recording stays on the family phone. In this preview nothing is recorded.',
  role: 'The child hears the whole conversation, chooses who to be and says those lines; the phone plays the others in your voice. A line without a recording is shown to read.',
};

/**
 * Child-view preview (WEB-11): the lesson as it plays on the family phone, offline.
 * Start → read-along pages → tap questions with a second try → finish with practice words and the learning-day sun.
 * Words light up evenly across the recording; exact word timing comes with the read-along editor (WEB-09).
 */
@Component({
  selector: 'pl-lesson-preview',
  imports: [MediaImage, QuestionBoard, Guide, GuideMoment, ChildPage, ChildSet, ChildPaper, ChildOwn, ChildTasks, ChildAffirm, PartTodo, PrepIcon, NgTemplateOutlet, FitText, VoiceNote],
  templateUrl: './lesson-preview.html',
  styleUrls: ['./lesson-preview.scss', './lesson-preview-screen.scss', './lesson-preview-finish.scss', './lesson-preview-song.scss', './lesson-preview-timer.scss'],
})
export class LessonPreview {
  readonly lesson = input.required<Lesson>();
  /**
   * The child's buttons and labels in the lesson's language, as on the phone (Plan 07, step 1; AHA's Q30): English for
   * an English lesson; otherwise Filipino, as the phone starts (Tag-lish and mother tongues follow the phone's switch).
   */
  readonly english = computed(() => lessonLanguage(this.lesson().language) === 'English');
  t(fil: string, en: string): string {
    return this.english() ? en : fil;
  }
  /** The unit's lessons in order, when the lesson is part of a unit. */
  readonly path = input<Lesson[]>([]);
  readonly unitTitle = input('');
  /** The whole lesson, or one part, page or activity on its own. */
  readonly scope = input<PreviewScope>({ kind: 'lesson' });
  readonly closed = output<void>();
  /** "Use this one" in an activity preview: the teacher keeps the way of answering they just tried. */
  readonly useAnswer = output<{ pageIndex: number; answer: AnswerType }>();
  /** "Use this one" beside a reading page: the lesson keeps the display style just tried (mock-up A4). */
  readonly useStyle = output<DisplayStyle>();
  /** Beside the editor (no pop-up): the phone shows the page being edited and follows every change. */
  readonly inline = input(false);
  /** Inline: the child finished this page (TULOY on its last screen), so the editor can move to the next one. */
  readonly ended = output<void>();

  readonly letters = 'ABCD';
  readonly icon = subjectIcon;
  readonly affirmOf = affirmOf;
  readonly scaleOf = textScaleOf;
  readonly answerTypes = ANSWER_TYPES;
  readonly answerLabel = answerTypeLabel;
  /** The lesson's subject world: its colours, title font and pictures, as the phone shows them. */
  readonly theme = computed(() => subjectOf(this.lesson().subject));
  readonly vars = computed(() => themeVars(this.theme()));
  /** The whole lesson opens on its start screen; a part, page or activity opens straight on its first page. */
  readonly whole = computed(() => this.scope().kind === 'lesson');
  readonly screen = linkedSignal<Screen>(() => (this.scope().kind === 'lesson' ? 'start' : 'step'));
  readonly index = signal(0);
  /** Narrow screens: the teacher notes and options under the phone are open (they start folded, the phone first). */
  readonly notesOpen = signal(false);
  /** Goes up with every start over: the activity on screen is drawn afresh, its answers and checked paper gone. */
  readonly run = signal(0);
  readonly picked = signal<number | null>(null);
  readonly feedback = signal<Feedback>(null);
  readonly tries = signal(0);
  /** The guide's moment after SURIIN on a tap question (guide-moment.ts), as on the phone: taps wait while it plays,
   * and the sheet shows when it ends. With reduced motion the guide does not fly; taps wait just as long. */
  readonly moment = signal<MomentPlan | null>(null);
  private readonly still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  readonly flying = computed(() => !!this.moment() && !this.still);
  readonly shownFeedback = computed<Feedback>(() => (this.moment() ? null : this.feedback()));
  private lastMove: CheerMove = 'hop';
  private momentTimer?: ReturnType<typeof setTimeout>;
  private readonly hostEl: HTMLElement = inject(ElementRef).nativeElement;
  readonly results = signal<Record<string, Result>>({});
  /** Numbered-activity items (AHA Math lessons), by page and item number. */
  readonly setResults = signal<Record<string, Result>>({});
  readonly playing = signal<'page' | 'question' | 'choice' | null>(null);
  readonly litWord = signal(-1);

  readonly isCheckpoint = computed(() => this.lesson().kind === 'checkpoint');
  /** The pages in view, as [first, last]. */
  readonly range = computed<[number, number]>(() => {
    const last = Math.max(0, this.lesson().pages.length - 1);
    const clamp = (n: number) => Math.min(Math.max(0, n), last);
    const s = this.scope();
    if (s.kind === 'part') return [clamp(s.from), clamp(Math.max(s.from, s.to))];
    if (s.kind === 'page' || s.kind === 'activity') return [clamp(s.index), clamp(s.index)];
    return [0, last];
  });
  /** A new play order each start, when the activities shuffle ("Shuffle again" deals again). */
  readonly seed = signal(Math.floor(Math.random() * 1e9));
  readonly shuffles = computed(() => !!this.lesson().shuffleActivities && (this.scope().kind === 'lesson' || this.scope().kind === 'part'));
  /** "Play in my order": this preview shows the teacher's own order, while Shuffle stays on for the phones. */
  readonly mine = signal(false);
  /** The activities come shuffled in this preview. */
  readonly dealing = computed(() => this.shuffles() && !this.mine());
  /** The pages in view, in the order the child gets them. */
  readonly played = computed(() => {
    const l = this.lesson();
    const [from, to] = this.range();
    const pages = l.pages.slice(from, to + 1);
    return this.dealing() ? playPages(pages, l, seeded(this.seed())) : pages;
  });
  readonly steps = computed<Step[]>(() => {
    const l = this.lesson();
    // The questions at the end of the lesson, on their own.
    const questions = l.activities.map((activity, n) => ({ kind: 'activity' as const, activity, n, of: l.activities.length }));
    if (this.scope().kind === 'questions') return questions;
    const [from] = this.range();
    const pages = this.played();
    // A part of the routine opens with its own card (whole lesson and part previews), as on the phone.
    const cards = this.scope().kind === 'lesson' || this.scope().kind === 'part';
    const parts = lessonParts(l.pages).filter((p) => p.section);
    const out: Step[] = [];
    let prevCard: string | null = null;
    pages.forEach((page, k) => {
      const sec = page.section?.trim() ?? '';
      const prev = k > 0 ? (pages[k - 1].section?.trim() ?? '') : null;
      if (cards && sec && sec !== prev) {
        const name = partName(sec);
        out.push({
          kind: 'part',
          title: name.title,
          fil: partNote(sec, l.partNotes),
          icon: name.icon,
          n: parts.findIndex((p) => p.section === sec) + 1,
          total: parts.length,
          section: sec,
          prev: prevCard,
          at: k,
        });
        prevCard = sec;
      }
      // Questions inside a part: one screen each, as at the end of the lesson.
      const inPart = questionsOf(findSet(page));
      if (inPart.length) out.push(...inPart.map((activity, n) => ({ kind: 'activity' as const, activity, n, of: inPart.length, page, pageNo: from + k + 1 })));
      else out.push({ kind: 'page', page, n: from + k });
    });
    return this.whole() ? [...out, ...questions] : out;
  });
  readonly step = computed(() => this.steps()[this.index()]);
  readonly onPart = computed(() => {
    const s = this.step();
    return s?.kind === 'part' ? s : null;
  });
  /** The page the child is on: the one on screen, or the one the question on screen is on (none at the end of the lesson). */
  readonly herePage = computed(() => {
    const s = this.step();
    return s && s.kind !== 'part' ? (s.page ?? null) : null;
  });
  /** The question on screen: which one, and of how many (at the end of the lesson, or inside its part). */
  readonly asked = computed(() => {
    const s = this.step();
    return s?.kind === 'activity' ? { n: s.n + 1, of: s.of } : { n: 0, of: 0 };
  });
  /** The activity the question on screen belongs to, when it is inside a part: its title and what to do. */
  readonly partSet = computed(() => {
    const p = this.herePage();
    return p && this.onActivity() ? findSet(p) : null;
  });
  /** The page on screen as the phone numbers it ("Pahina 2 sa 7"); 0 off a page. */
  readonly pageNo = computed(() => {
    const s = this.step();
    return s?.kind === 'page' ? s.n + 1 : 0;
  });

  // ---------- What the child did on pages built from blocks (as the phone's lesson run keeps it) ----------
  /** By "page id:block": To-Do lines ticked, word cards turned, the open step, … Cleared by Start over. */
  readonly blockRuns = signal<Record<string, BlockRun>>({});

  /** What the child did on a page's blocks, by block: it shows again when the child comes back to the page. */
  blockSaved(page: LessonPage): Record<number, BlockRun> {
    const pre = page.id + ':';
    const out: Record<number, BlockRun> = {};
    for (const [k, v] of Object.entries(this.blockRuns())) if (k.startsWith(pre)) out[Number(k.slice(pre.length))] = v;
    return out;
  }

  onBlockProgress(page: LessonPage, e: { block: number; run: BlockRun }): void {
    this.blockRuns.update((all) => ({ ...all, [`${page.id}:${e.block}`]: e.run }));
  }

  /** The lesson's To-Do List (core/todo.ts), when some of its lines name parts of the lesson: it then follows the
   * lesson on the part cards, as on the phone. */
  readonly todo = computed(() => {
    const pages = this.played();
    const t = lessonTodo(pages, pages.map((p) => p.section));
    return t?.followsParts ? t : null;
  });

  /** The To-Do List on the part card on screen: from the second part on, when the list comes before the part. The
   * line of the part just finished is ready to tick, and the part starting now says "Ngayon". */
  readonly cardTodo = computed(() => {
    const c = this.onPart();
    const t = this.todo();
    if (!c || !t || c.prev === null || t.page >= c.at) return null;
    const key = `${t.pageId}:${t.block}`;
    return { key, title: t.title, lines: t.lines, run: this.blockRuns()[key] ?? NO_RUN, ready: t.linesNaming(c.prev), now: t.linesNaming(c.section) };
  });

  /** A tick (or untick) on the part card's To-Do List. */
  onCardTick(i: number): void {
    const c = this.cardTodo();
    if (!c) return;
    const done = c.run.done.includes(i) ? c.run.done.filter((x) => x !== i) : [...c.run.done, i];
    this.blockRuns.update((all) => ({ ...all, [c.key]: { ...c.run, done, touched: true } }));
  }
  // ---------- Part timers (core/part-timers.ts), as on the phone ----------
  readonly clock = clock;
  readonly timerWords = timerWords;
  /** Seconds counted on each timed part (by its name), and the parts whose time is up. Cleared by Start over. */
  readonly timerUsed = signal<Record<string, number>>({});
  readonly timerUp = signal<Record<string, boolean>>({});
  /** On the phone's screen: "Time's Up!", or (a break) the child waiting for the time to end before leaving the part. */
  readonly timerCard = signal<null | { section: string; kind: 'up' | 'wait' }>(null);
  private timerTick?: ReturnType<typeof setInterval>;
  private lastTick = 0;

  /** The timer counting on the page on screen: only on the pages its part's timer counts on. */
  readonly liveTimer = computed(() => {
    const p = this.herePage();
    const section = p?.section?.trim();
    const l = this.lesson();
    const t = partTimer(l.partTimers, section);
    if (!p || !section || !t) return null;
    const ids = new Set(timedIndexes(l.pages, section, t.kind).map((i) => l.pages[i].id));
    if (!ids.has(p.id)) return null;
    const left = Math.max(0, t.seconds - (this.timerUsed()[section] ?? 0));
    return { section, timer: t, kind: kindOf(t), left, up: !!this.timerUp()[section] };
  });
  /** The timer of the part on screen (its card or one of its pages), for the part card and the teacher notes. */
  readonly partTimerHere = computed(() => {
    const s = this.step();
    const section = s?.kind === 'part' ? s.section : this.herePage()?.section?.trim();
    const t = partTimer(this.lesson().partTimers, section);
    return t && section ? { section, timer: t, kind: kindOf(t) } : null;
  });
  /** For the teacher: "2:00 · Time to answer · Let the child finish". */
  readonly timerNote = computed(() => {
    const h = this.partTimerHere();
    if (!h) return '';
    const what = h.kind === 'break' ? 'Break: TULOY out of the part waits until it ends' : h.timer.timeUp === 'move-on' ? 'Time to answer, then the lesson moves on' : 'Time to answer; the child may finish after';
    return `${timerLabel(h.timer.seconds)} · ${what}.`;
  });

  // ---------- "Handa ka na ba?" (4 Dec 2026), as on the phone ----------
  /** The parts whose time to answer the child has started: HANDA NA!, or SIMULAN on the activity's start card. */
  readonly timerReady = signal<Record<string, boolean>>({});
  /** HINDI PA was tapped: the card waits, with HANDA NA! and BALIK SA ARALIN. Another screen asks afresh. */
  readonly readyWait = linkedSignal({ source: this.index, computation: () => false });
  readonly readyTime = readyTime;
  readonly readyLines = readyLines;
  /** The time to answer on screen waits for the child (only in the pop-up preview: beside the editor no timer counts). */
  private readonly waitsForReady = computed(() => {
    const t = this.liveTimer();
    return !!t && !this.inline() && t.kind !== 'break' && !t.up && !this.timerReady()[t.section];
  });
  /** The activity on screen opens on its own start card (SIMULAN): the timer's message goes there instead. */
  private readonly readyOnStartCard = computed(() => {
    const p = this.onPage();
    const s = this.shownSet();
    return !!p && !!s && !isPaper(s) && !!s.cheer && !this.setProgress()[p.id];
  });
  private readonly readyFacts = computed(() => {
    const t = this.liveTimer();
    const p = this.herePage();
    const l = this.lesson();
    return t && p ? readyInfo(l.pages, t.section, t.timer, l.pages.findIndex((x) => x.id === p.id)) : null;
  });
  /** "Handa ka na ba?" in place of the page (the clock and the first question wait), or null. */
  readonly askReady = computed(() => (this.waitsForReady() && !this.readyOnStartCard() ? this.readyFacts() : null));
  /** What the activity's start card says about the timer that SIMULAN starts, or null. */
  readonly startCardTimer = computed(() => (this.waitsForReady() && this.readyOnStartCard() ? this.readyFacts() : null));

  /** HANDA NA! (or SIMULAN on the activity's start card): the part's time to answer starts now. */
  markReady(): void {
    const t = this.liveTimer();
    if (!t) return;
    this.timerReady.update((r) => ({ ...r, [t.section]: true }));
    this.readyWait.set(false);
    this.lastTick = 0;
  }

  /** Counts the time on a timed page, a few times a second, while the child can act (not beside the editor). */
  private countTime(): void {
    const t = this.liveTimer();
    const waiting = !!t && t.kind !== 'break' && !this.timerReady()[t.section];
    if (this.inline() || this.screen() !== 'step' || !t || t.up || waiting || this.timerCard()?.kind === 'up') {
      this.lastTick = 0;
      return;
    }
    const now = Date.now();
    const dt = this.lastTick ? Math.min(1, (now - this.lastTick) / 1000) : 0;
    this.lastTick = now;
    const used = (this.timerUsed()[t.section] ?? 0) + dt;
    this.timerUsed.update((u) => ({ ...u, [t.section]: used }));
    if (used >= t.timer.seconds) this.timeIsUp(t.section);
  }

  private timeIsUp(section: string): void {
    this.timerUp.update((u) => ({ ...u, [section]: true }));
    this.timerCard.set({ section, kind: 'up' });
    this.lastTick = 0;
    this.stopAudio();
  }

  /** "Skip to Time's Up" (the teacher's, beside the phone): the timer on screen runs out now. */
  skipToTimeUp(): void {
    const t = this.liveTimer();
    if (!t || t.up) return;
    this.timerUsed.update((u) => ({ ...u, [t.section]: t.timer.seconds }));
    this.timeIsUp(t.section);
  }

  /** TULOY on "Time's Up!": the child finishes the questions, the lesson moves on to the next part, or (a break) goes on. */
  timerGo(): void {
    const c = this.timerCard();
    if (!c || c.kind !== 'up') return;
    const t = partTimer(this.lesson().partTimers, c.section);
    this.timerCard.set(null);
    if (!t) return;
    if (kindOf(t) === 'break') this.next();
    else if (t.timeUp === 'move-on') this.skipPart(c.section);
  }

  /** Time's Up with "move on": the lesson goes to the first screen after the part. */
  private skipPart(section: string): void {
    const steps = this.steps();
    let i = this.index();
    while (i < steps.length) {
      const s = steps[i];
      if (s.kind === 'part' || s.page?.section?.trim() !== section) break;
      i++;
    }
    this.stopAudio();
    if (i >= steps.length) {
      if (this.inline() && this.scope().kind !== 'questions') this.ended.emit();
      else this.screen.set('finish');
      return;
    }
    this.index.set(i);
    this.resetStep();
    this.keepAnswered();
  }

  /** A break the child would leave before its time is up (TULOY on the part's last screen): its name, else null. */
  private breakNotOver(): string | null {
    const section = this.inline() ? undefined : this.herePage()?.section?.trim();
    const t = partTimer(this.lesson().partTimers, section);
    if (!section || !t || kindOf(t) !== 'break' || this.timerUp()[section]) return null;
    const after = this.steps()[this.index() + 1];
    return after && after.kind !== 'part' && after.page?.section?.trim() === section ? null : section;
  }

  private clearTimers(): void {
    this.timerUsed.set({});
    this.timerUp.set({});
    this.timerReady.set({});
    this.timerCard.set(null);
    this.lastTick = 0;
  }

  /** Beside the phone: "Page 2 of 7" or "Question 1 of 2", in the same words as the steps above it. */
  readonly counter = computed(() => {
    const s = this.step();
    if (!s) return '';
    const l = this.lesson();
    if (s.kind === 'part') return `Part ${s.n} of ${s.total}: ${s.title}`;
    if (s.kind === 'activity') return `${s.page && this.whole() ? `Page ${s.pageNo} of ${l.pages.length} · question` : 'Question'} ${s.n + 1} of ${s.of}`;
    const [from, to] = this.range();
    if (this.whole() || to === from) return `Page ${s.n + 1} of ${l.pages.length}`;
    return `Page ${s.n - from + 1} of ${to - from + 1} in this part`;
  });

  // ---------- What this preview shows ----------
  /** In the window's title bar: which preview this is, then where it is from. */
  readonly scopeTitle = computed(() => {
    switch (this.scope().kind) {
      case 'part':
        return 'Preview this Part';
      case 'page': {
        // An Affirmation page has its own button and title ("Preview this Affirmation").
        const page = this.lesson().pages[this.range()[0]];
        return page && affirmOf(page) ? 'Preview this Affirmation' : 'Preview this Page';
      }
      case 'activity':
        return 'Preview this Activity';
      case 'questions':
        return 'Preview the Questions';
      default:
        return 'Preview the Whole Lesson';
    }
  });
  readonly scopeDetail = computed(() => {
    const s = this.scope();
    const l = this.lesson();
    const title = l.title || 'Untitled lesson';
    const [from, to] = this.range();
    const page = l.pages[from];
    if (s.kind === 'part') return `${s.title} · ${plural(to - from + 1, 'page')} · ${title}`;
    if (s.kind === 'page') return `Page ${from + 1}${page ? ' · ' + PAGE_KIND_LABEL[pageKind(page)] : ''} · ${title}`;
    if (s.kind === 'activity') return `${this.activitySet()?.title || 'Activity'} · Page ${from + 1} · ${title}`;
    return title;
  });

  // ---------- Activity preview: trying the ways of answering ----------
  /** The numbered activity an activity preview is about. */
  readonly activitySet = computed(() => {
    const page = this.lesson().pages[this.range()[0]];
    return this.scope().kind === 'activity' && page ? findSet(page) : null;
  });
  /** A way of answering the teacher is trying in this preview (not yet saved to the lesson). */
  readonly answerOverride = signal<AnswerType | null>(null);
  readonly shownAnswer = computed(() => this.answerOverride() ?? this.activitySet()?.answer ?? 'number');
  /** The activity the phone shows on the current page: in an activity preview, with the way of answering being tried. */
  readonly shownSet = computed<SetBlock | null>(() => {
    const p = this.onPage();
    const s = p ? findSet(p) : null;
    if (!s) return null;
    const o = this.answerOverride();
    return o && this.scope().kind === 'activity' ? { ...s, answer: o } : s;
  });
  readonly usedNote = signal('');
  readonly onPage = computed(() => {
    const s = this.step();
    return s?.kind === 'page' ? s.page : null;
  });
  readonly onActivity = computed(() => {
    const s = this.step();
    return s?.kind === 'activity' ? s.activity : null;
  });
  /** The choices of the question on screen that are a sound nobody recorded: the child sees a note and goes on. */
  readonly unheard = computed(() => (this.onActivity() ? silentChoices(this.onActivity()!) : []));
  readonly progress = computed(() => {
    const total = this.steps().length || 1;
    const done = this.screen() === 'finish' ? total : this.index() + (this.feedback() === 'good' || this.feedback() === 'reveal' ? 1 : 0);
    return Math.round((done / total) * 100);
  });
  readonly words = computed(() => (this.onPage()?.text ?? '').split(/\s+/).filter(Boolean));
  /**
   * Questions answered on the phone on the pages in view: those of numbered activities and those inside a part (activities
   * done on paper are not marked right or wrong).
   */
  readonly setQuestions = computed(() =>
    this.steps().reduce((n, s) => {
      if (s.kind === 'activity') return s.page && counted(s.activity) ? n + 1 : n;
      const set = s.kind === 'page' ? findSet(s.page) : null;
      return n + (set && !isPaper(set) ? set.items.length : 0);
    }, 0),
  );
  /** Activities in this preview the teacher checks (on paper or in the child's words), and the ones done (TAPOS NA!), by page. */
  private readonly paperPages = computed(() => this.steps().flatMap((s) => (s.kind === 'page' && isPaper(findSet(s.page)) && teacherChecks(findSet(s.page)?.kind) ? [s.page.id] : [])));
  readonly paperSets = computed(() => this.paperPages().length);
  readonly paperDone = signal<Record<string, number>>({});
  readonly paperDoneCount = computed(() => this.paperPages().filter((id) => id in this.paperDone()).length);
  readonly isPaper = isPaper;
  readonly writesOnPhone = writesOnPhone;
  readonly isTask = isTask;
  readonly looksAtPicture = looksAtPicture;
  /** What the child wrote in the talking and writing activities, by page. */
  readonly ownDone = signal<Record<string, OwnEntry[]>>({});

  onOwnDone(page: LessonPage, e: { seconds: number; own: OwnEntry[] }): void {
    this.ownDone.update((d) => ({ ...d, [page.id]: e.own }));
    this.onPaperDone(page, e.seconds);
  }

  onPaperDone(page: LessonPage, seconds: number): void {
    this.paperDone.update((d) => ({ ...d, [page.id]: seconds }));
  }
  /** Text size on the phone for this lesson's level (lists and cards keep it; long pages get more rows). */
  readonly textSize = computed(() => lessonTextSize(this.lesson().level));
  /** The Text on a page built from blocks: the level's size, or smaller when the teacher set this page smaller. */
  readonly blockSize = computed(() => pageTextSize(this.lesson().level, this.onPage()));
  /** A reading page's words: the level's size, or smaller when the teacher set this page smaller (core/text-size.ts). */
  readonly readSize = computed(() => pageTextSize(this.lesson().level, this.readingPage()));
  /** The reading page's text size in percent (100: the level's size). */
  readonly readScale = computed(() => textScaleOf(this.readingPage()));
  /** Long words take the whole width; choices with a picture or a sound stay in two columns. */
  readonly wideChoices = computed(() => !this.onActivity()?.choiceMedia && (this.onActivity()?.choices ?? []).some((c) => c.length > 14));
  readonly choiceMediaOf = choiceMediaOf;
  readonly photoFactor = (p: LessonPage) => pictureFactor(p.pictureLook);
  readonly photoRatio = (p: LessonPage) => (p.pictureId ? pictureRatio(p.pictureLook) : null);

  readonly position = computed(() => this.path().findIndex((l) => l.id === this.lesson().id));
  readonly pathNodes = computed(() => {
    const list = this.path().length ? this.path() : [this.lesson()];
    return list.map((l, i) => ({
      label: l.kind === 'checkpoint' ? '★' : String(i + 1),
      cp: l.kind === 'checkpoint',
      state: l.id === this.lesson().id ? 'here' : i < Math.max(0, this.position()) ? 'done' : 'locked',
    }));
  });

  readonly answered = computed(() => [...Object.values(this.results()), ...Object.values(this.setResults())]);
  readonly firstTryRight = computed(() => this.answered().filter((r) => r.firstTry).length);
  readonly rightInTheEnd = computed(() => this.answered().filter((r) => r.correct).length);
  /** Every question in view: tap questions and the items of numbered activities. */
  readonly questionCount = computed(() => (this.whole() || this.scope().kind === 'questions' ? this.lesson().activities.filter(counted).length : 0) + this.setQuestions());
  readonly score = computed(() => (this.questionCount() ? this.rightInTheEnd() / this.questionCount() : 1));
  readonly passed = computed(() => this.score() >= PASS_MARK);
  readonly passNeeded = computed(() => Math.ceil(this.questionCount() * PASS_MARK));
  /** Practice words the child missed; these come back in tomorrow's review. */
  readonly missedWords = computed(() => {
    const words = new Set((this.lesson().reviewWords ?? []).map((w) => w.toLowerCase()));
    const res = this.results();
    return this.steps()
      .flatMap((s) => (s.kind === 'activity' && res[s.activity.id] && !res[s.activity.id].firstTry ? [s.activity] : []))
      .map((a) => a.choices[a.answer]?.toLowerCase())
      .filter((w): w is string => !!w && words.has(w));
  });

  /** The guide: waves at the start, points (or listens to the voice) on reading pages, reacts to answers, celebrates the end. */
  readonly guidePose = computed<GuidePose>(() => {
    if (this.screen() === 'start') return 'wave';
    if (this.screen() === 'finish') return this.isCheckpoint() && !this.passed() ? 'encourage' : 'celebrate';
    if (this.onPart()) return 'point';
    // A song: the guide dances along, a hop each time a new line starts (cheer and celebrate take turns).
    if (this.songPage()) return this.playing() === 'page' ? (this.litLine() % 2 ? 'celebrate' : 'cheer') : 'point';
    if (this.onPage()) return this.playing() === 'page' ? 'listen' : 'point';
    const fb = this.feedback();
    if (fb === 'good') return 'cheer';
    if (fb === 'retry') return 'encourage';
    if (fb === 'reveal') return 'comfort';
    return this.playing() ? 'listen' : 'think';
  });

  // ---------- Display styles (reading pages; mock-ups A1–A4) ----------
  readonly styles = DISPLAY_STYLES;
  readonly sizes = TEXT_SIZES;
  readonly styleLabel = styleLabel;
  readonly plural = plural;
  readonly styleHint = computed(() => DISPLAY_STYLES.find((s) => s.key === this.shownStyle())?.hint ?? '');
  /** A style the teacher is trying in this preview (not yet saved to the lesson). */
  readonly styleOverride = signal<DisplayStyle | null>(null);
  readonly shownStyle = computed<DisplayStyle>(() => this.styleOverride() ?? this.lesson().displayStyle ?? 'pad');
  readonly styleNote = signal('');
  /** A reading page (words, picture and voice) is on the phone: the display style applies to it. */
  readonly readingPage = computed(() => {
    const p = this.onPage();
    return p && takesDisplayStyle(p) ? p : null;
  });
  /** A Sing-Along Page is on the phone: it shows verse by verse, the line being sung lit (as on the phone). */
  readonly songPage = computed(() => {
    const p = this.onPage();
    return p && isSongPage(p) ? p : null;
  });
  /** A page that takes screens: a reading page (screens of words) or a song (one verse per screen). */
  readonly screenPage = computed(() => this.readingPage() ?? this.songPage());
  /** The screens the page takes: for a reading page in the style shown, at its text size (long pages take more
   * screens; smaller words take fewer); for a song, its verses in the order they are sung. */
  readonly screens = computed(() => {
    const song = this.songPage();
    if (song) {
      const verses = songScreens(song.song);
      return verses.length ? verses : [[]];
    }
    const p = this.readingPage();
    return p ? pageScreens(p.text, this.shownStyle(), this.readSize(), this.measureWord(), p.pictureId ? pictureFactor(p.pictureLook) : 1) : [[]];
  });

  // ---------- Sing-Along Pages ----------
  /** The song's verses as they are sung, each line with the place of its first word. */
  readonly songView = computed(() => songLines(this.songPage()?.song));
  readonly songVerse = computed(() => this.songView()[this.screenAt()] ?? null);
  /** "1", "Chorus", "2", "Chorus": the verses in the order they are sung, for the dots under the verse. */
  readonly songOrder = computed(() => songOrder(this.songPage()?.song));
  /** The song's words a little smaller than a story's for the youngest levels, so a line fits; smaller still when the
   * teacher set this page smaller. */
  readonly songSize = computed(() => pageTextSize(this.lesson().level, this.songPage()));
  /** The line being sung (counted through the whole song), -1 when none is. */
  readonly litLine = computed(() => {
    const lit = this.litWord();
    let n = 0;
    for (const v of this.songView()) {
      for (const ln of v.lines) {
        if (lit >= ln.first && lit < ln.first + ln.words.length) return n;
        n++;
      }
    }
    return -1;
  });

  isLit(ln: { first: number; words: string[] }): boolean {
    const lit = this.litWord();
    return lit >= ln.first && lit < ln.first + ln.words.length;
  }

  /** A tap on a line: the teacher's singing from that line (the verse it is in is on screen). */
  async singFrom(word: number): Promise<void> {
    const p = this.songPage();
    if (!p?.audioId) return;
    if (!this.audio || this.playing() !== 'page') await this.playPage();
    const a = this.audio;
    if (!a) return;
    const total = this.words().length;
    const d = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : p.audioSeconds || 1;
    a.currentTime = p.timings?.length === total ? p.timings[word] / 1000 : (word / Math.max(1, total)) * d;
  }

  /** A tap on a verse's dot: that verse (and the singing from it, while the song plays). */
  goVerse(j: number): void {
    this.goScreen(j);
    const first = this.songView()[j]?.lines[0]?.first;
    if (this.playing() === 'page' && first !== undefined) void this.singFrom(first);
  }
  readonly screenAt = signal(0);

  /** The words are measured in the lesson font itself (once it has loaded), so the screens match the drawn phone; a
   * browser without a canvas (tests) uses the estimate. */
  private readonly fontsReady = signal(false);
  private readonly canvas = typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent) ? null : document.createElement('canvas').getContext('2d');
  private readonly measureWord = computed<MeasureWord | undefined>(() => {
    this.fontsReady();
    const ctx = this.canvas;
    if (!ctx) return undefined;
    const known = new Map<string, number>();
    return (word, size) => {
      const key = `${size}|${word}`;
      let w = known.get(key);
      if (w === undefined) {
        ctx.font = `400 ${size}px ${LESSON_FONT}`;
        w = ctx.measureText(word).width;
        known.set(key, w);
      }
      return w;
    };
  });
  readonly screenWords = computed(() => (this.screens()[this.screenAt()] ?? []).map((i) => ({ i, w: this.words()[i] })));
  /** For the teacher: how many screens this page takes in each style. */
  readonly styleCounts = computed(() => {
    const p = this.readingPage();
    return DISPLAY_STYLES.map((s) => ({ ...s, count: p ? pageScreens(p.text, s.key, this.readSize(), this.measureWord(), p.pictureId ? pictureFactor(p.pictureLook) : 1).length : 1 }));
  });

  tryStyle(style: DisplayStyle): void {
    this.styleOverride.set(style === (this.lesson().displayStyle ?? 'pad') ? null : style);
    this.styleNote.set('');
    this.screenAt.set(0);
  }

  /** "Use this one": the lesson keeps the style just tried. */
  useThisStyle(): void {
    const style = this.styleOverride();
    if (!style) return;
    this.useStyle.emit(style);
    this.styleOverride.set(null);
    this.styleNote.set(`Saved. Reading pages now show as ${styleLabel(style)}.`);
  }

  /** Focus Card: the child taps the card for the next sentence. */
  goScreen(i: number): void {
    this.screenAt.set(Math.min(Math.max(0, i), this.screens().length - 1));
  }

  /** "Shuffle again": a new order for the activities in each part. */
  shuffleAgain(): void {
    this.mine.set(false);
    this.seed.set(Math.floor(Math.random() * 1e9));
    this.restart();
  }

  /** "Play in my order": the preview from the start in the order of Parts and pages; the phones still shuffle. */
  playInMyOrder(): void {
    this.mine.set(true);
    this.restart(false);
  }

  /** What the teacher sees beside the phone: what this screen does and why. */
  readonly explain = computed(() => {
    const tc = this.timerCard();
    if (tc && this.screen() === 'step') {
      const t = partTimer(this.lesson().partTimers, tc.section);
      if (tc.kind === 'wait')
        return {
          tag: 'Part timer · Break',
          title: 'The child waits for the break to end',
          body: 'TULOY out of a part with a break waits until its time is up. The child sees the time left and the guide dances along; then “Time’s Up!” and the lesson goes on.',
        };
      return {
        tag: 'Part timer · Time’s Up!',
        title: t && kindOf(t) === 'break' ? 'The break is over' : t?.timeUp === 'move-on' ? 'Time is up: the lesson moves on' : 'Time is up: the child may finish',
        body:
          t && kindOf(t) === 'break'
            ? 'TULOY goes on with the lesson.'
            : t?.timeUp === 'move-on'
              ? 'TULOY goes to the next part. Questions not answered yet count as not answered, and you see how many were left.'
              : 'TULOY goes back to the questions, and the child finishes them. Nothing is marked wrong; you see that the part was finished after the time.',
      };
    }
    if (this.screen() === 'step' && (this.askReady() || this.startCardTimer()))
      return {
        tag: 'Part timer · Ready?',
        title: 'The child starts the timer',
        body: this.askReady()
          ? 'Before the time to answer starts, the child sees how long they have, how many questions there are and what to get ready (how they answer, the sound for your voice, or a notebook and pencil for paper). The clock and the first question wait for HANDA NA!. HINDI PA lets the child get ready, or go back to the lesson first. It is asked once per part.'
          : 'This activity opens on its start card, so the timer’s message is on that card: how long, and what to get ready. The clock starts when the child taps SIMULAN. It is asked once per part.',
      };
    if (this.onPart() && this.screen() === 'step') {
      const c = this.onPart()!;
      return {
        tag: 'Part opening',
        title: `Each part of the routine opens with its own card`,
        body: `The child sees which part comes next (Bahagi ${c.n} ng ${c.total}), its name and what it is for (“${c.fil}”), then taps TULOY to start it.`,
      };
    }
    if (this.screen() === 'start')
      return {
        tag: 'Start',
        title: 'The child opens the next circle on the path',
        body: this.path().length
          ? 'Only this circle is open. Circles before it are done; circles after it stay locked until this one is finished.'
          : 'One lesson, one tap to start. No menus, no typing.',
      };
    if (this.screen() === 'finish' && !this.whole()) {
      const kind = this.scope().kind;
      return {
        tag: 'End of preview',
        title: kind === 'activity' ? 'That is the whole activity' : kind === 'page' ? 'That is the whole page' : 'That is the whole part',
        body: 'On the phone the lesson carries straight on to the next page. Use Preview the Whole Lesson to see every part in order, from the start screen to the finish.',
      };
    }
    if (this.screen() === 'finish')
      return this.isCheckpoint()
        ? {
            tag: 'Checkpoint result',
            title: this.passed() ? 'Passed: the teacher is told the child may be ready' : 'Not yet: more practice first',
            body: `Pass mark is ${this.passNeeded()} of ${this.questionCount()} right (80%, proposed). Passing adds the child to "Ready to move up" in the portal. Only your in-person assessment changes the level.`,
          }
        : {
            tag: 'Finish',
            title: 'Celebrate, then save what to review',
            body: `Tama sa Unang Subok counts the answers the child got right on the first try, on the phone.${this.paperSets() ? ' Activities done on paper are listed apart (Isinulat sa papel); you check the paper.' : ''} The sun adds one learning day for each finished lesson; parents and you see it in the child’s progress. Missed practice words come back after 1, 3 and 7 days. Results wait on the phone until the next check-in.`,
          };
    const page = this.onPage();
    const set = this.shownSet();
    if (set && writesOnPhone(set) && isTask(set.kind)) return { tag: kindInfo(set.kind).label, title: kindInfo(set.kind).hint, body: TASK_NOTES[set.kind] };
    if (set && writesOnPhone(set))
      return {
        tag: `${kindInfo(set.kind).label} · in the child’s own words`,
        title: kindInfo(set.kind).hint,
        body: 'One step after another, as in AHA’s guide. The phone marks nothing wrong: what the child writes comes to your Results page with the lesson, where you read it and record your check. A story told aloud can be recorded by the parent.',
      };
    if (set && set.paper === 'floor')
      return {
        tag: `${kindInfo(set.kind).label} · on the floor`,
        title: 'A real game at home, as in AHA’s guide',
        body: 'The phone shows the family how to draw the box and play, then calls one after another. The child taps TAPOS NA! after the game. Nothing is marked on the phone.',
      };
    if (set && isPaper(set))
      return {
        tag: `${set.title || 'Activity'} · on paper`,
        title: set.paper === 'sheet' ? 'The child writes on the activity sheet' : 'The child writes in the notebook',
        body: `${set.items.length} numbered questions, shown together with their pictures and lettered choices, to copy and answer on paper. The child taps TAPOS NA! when done. Nothing is marked on the phone: you check the paper and can record how many were right in the child's results.`,
      };
    if (set && set.kind && set.kind !== 'practice')
      return {
        tag: `${kindInfo(set.kind).label} · ${kindInfo(set.kind).levels}`,
        title: kindInfo(set.kind).hint,
        body: `${set.items.length} questions, one at a time, keeping their numbers. The phone checks each answer against your key; a wrong first try gets a second try, then the answer is shown kindly. The guide thinks with the child, cheers a right answer and encourages a second try.`,
      };
    if (set)
      return {
        tag: set.title,
        title: set.answer === 'number' ? 'The child types the answer on the Type pad' : set.answer === 'words' ? 'The child builds the words by tapping tiles' : 'The child picks one of three answers',
        body: `${set.items.length} numbered items, one at a time, numbered like the paper worksheet. The phone checks each answer against your key (capitals, spaces around hyphens and "and" don't count). A wrong first try gets a second try; then the answer is shown kindly. At the end the child sees the checked paper.`,
      };
    if (page && affirmOf(page))
      return {
        tag: 'Affirmation',
        title: 'Your words of encouragement, from the guide',
        body: 'The child sees your heading and message in a speech bubble from the guide, with your closing line beside it, in the colours and 3D pictures of the lesson’s subject. Nothing to answer here: TULOY goes on with the lesson.',
      };
    if (page?.blocks?.length) {
      const tag = page.section ? partName(page.section).title : 'Lesson page';
      // What the child can do with each kind of list on this page (the same lines as "On the phone" in the editor).
      const kinds = [...new Set(page.blocks.map((b) => b.type))].filter((t) => t !== 'text' && t !== 'set');
      if (!kinds.length)
        return {
          tag,
          title: 'Words to read, on pad-paper lines',
          body: 'There is nothing to tap on this page. To give it your voice, a picture and the display style, make it a Reading Page in the editor.',
        };
      const lines = kinds.map((t) => BLOCK_INFO[t].phone).map((s) => s.charAt(0).toUpperCase() + s.slice(1));
      return {
        tag,
        title: 'The child taps to explore the page',
        body: `${lines.join(' ')} Nothing here is marked right or wrong, and TULOY always goes on. What the child did stays when they come back to the page.`,
      };
    }
    if (page && !page.audioId)
      return {
        tag: this.songPage() ? 'Sing-Along' : this.isCheckpoint() ? 'Opening' : `Read along · ${styleLabel(this.shownStyle())}`,
        title: this.songPage() ? 'The child reads the song, verse by verse' : 'The child reads the words',
        body: `This page has no recording, so the child sees a short note in place of the Listen buttons.${page.voice === 'none' ? ' You publish it without sound.' : ''} Once you record your voice, the buttons are there and each word lights up as you read.`,
      };
    if (this.songPage())
      return {
        tag: 'Sing-Along',
        title: 'The child sings along with you, verse by verse',
        body: `Your recorded singing plays and the line being sung lights up, word by word${page?.timings ? ' at the word timing you set' : ' (evenly across the recording until you set the word timing)'}. The chorus comes back after every verse below it. The child can tap a line to sing it again, or a verse's dot to go to it. Nothing here is marked right or wrong.`,
      };
    if (this.onPage())
      return {
        tag: this.isCheckpoint() ? 'Opening' : `Read along · ${styleLabel(this.shownStyle())}`,
        title: 'The child listens to you and follows the words',
        body: `Your recorded voice plays and each word lights up${page?.timings ? ' at the word timing you set' : ' evenly across the recording (set the word timing in the editor to make it exact)'}. ${this.screens().length > 1 ? `At this level the page takes ${this.screens().length} screens; they turn by themselves as you read. ` : ''}The child can replay as often as they like.`,
      };
    if (this.unheard().length)
      return {
        tag: 'Question not counted',
        title: 'An answer here is a sound with no recording',
        body: 'The child could only guess, so the phone shows a note, the child goes on, and the question is not counted. Record the answer, or give it words or a picture, and it counts again.',
      };
    const fb = this.feedback();
    const inPart = this.partSet();
    return {
      tag: inPart ? `Question inside this part · ${questionTypeLabel(this.onActivity()?.kind)}` : this.isCheckpoint() ? 'Checkpoint question' : 'Practice',
      title:
        fb === 'good'
          ? 'Right answer: praise straight away'
          : fb === 'retry'
            ? 'Wrong first try: a hint and a second chance'
            : fb === 'reveal'
              ? 'Second miss: show the answer kindly'
              : 'The child hears the question and taps an answer',
      body: this.oneTry()
        ? 'One try per question here, so the score shows what the child understood. A wrong answer shows the right one kindly and the checkpoint carries on.'
        : fb === 'retry'
          ? `No red marks and no lost lives. ${this.onActivity()?.hint ? 'The child sees your hint and tries again.' : 'The coach encourages the child to try again. A hint of your own can be added to the question.'}`
          : fb === 'reveal'
            ? 'The right answer is shown and the item is saved for review. The lesson carries on.'
            : 'Right on the first try counts toward opening the next lesson (about 80%, proposed). Every answer is saved offline for your dashboard.',
    };
  });

  private audio?: HTMLAudioElement;
  private url = '';

  private readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');

  constructor() {
    void document.fonts?.load(`400 30px ${LESSON_FONT}`).then(() => this.fontsReady.set(true)).catch(() => {});
    afterNextRender(() => this.dlg()?.nativeElement.showModal());
    // "Play in my order" lasts until Shuffle is turned off or on again (the flag alone, not every edit).
    const shuffleOn = computed(() => !!this.lesson().shuffleActivities);
    effect(() => {
      shuffleOn();
      untracked(() => this.mine.set(false));
    });
    // Beside the editor: when the teacher changes the page on the phone, it starts that page again (a moment after the
    // last change), so the phone never shows answers to questions that have since changed.
    // With several questions it opens on the one that was changed.
    let shown = '';
    let shownQuestions: string[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    effect(() => {
      const steps = this.inline() ? this.steps() : [];
      const now = this.inline() ? JSON.stringify(steps) : '';
      const questions = steps.map((s) => (s.kind === 'activity' ? JSON.stringify(s.activity) : ''));
      untracked(() => {
        if (shown && now !== shown) {
          const changed = questions.findIndex((q, i) => q !== shownQuestions[i]);
          clearTimeout(timer);
          timer = setTimeout(() => {
            this.restart(false);
            if (changed > 0 && !this.whole()) this.index.set(changed);
          }, 350);
        }
        shown = now;
        shownQuestions = questions;
      });
    });
    // A song: the line being sung stays in view on a long verse (as on the phone).
    effect(() => {
      const n = this.litLine();
      if (n < 0 || !this.songPage()) return;
      untracked(() =>
        setTimeout(() => {
          const el = this.hostEl.querySelector<HTMLElement>('.screen .sg-line.on');
          const body = el?.closest<HTMLElement>('.sg-card');
          if (!el || !body) return;
          const box = body.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          const by = r.bottom > box.bottom ? r.bottom - box.bottom + 8 : r.top < box.top ? r.top - box.top - 8 : 0;
          if (by) body.scrollBy({ top: by, behavior: this.still ? 'auto' : 'smooth' });
        }),
      );
    });
    // A part timer counts while its pages are on screen (core/part-timers.ts).
    this.timerTick = setInterval(() => this.countTime(), 250);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(timer);
      clearTimeout(this.momentTimer);
      clearInterval(this.timerTick);
      this.stopAudio();
    });
  }

  /** The numbered activity on a page, if it has one. */
  setOf(page: LessonPage): SetBlock | null {
    return findSet(page);
  }

  /** A click on the dimmed area around the panel closes the preview (Esc does too). */
  outside(e: MouseEvent): void {
    if (e.target === this.dlg()?.nativeElement) this.closed.emit();
  }

  begin(): void {
    this.index.set(0);
    this.results.set({});
    this.setResults.set({});
    this.setProgress.set({});
    this.paperDone.set({});
    this.ownDone.set({});
    this.blockRuns.set({});
    this.clearTimers();
    this.resetStep();
    this.screen.set(this.steps().length ? 'step' : 'finish');
  }

  /**
   * From the start: the whole lesson goes back to its start screen; a part, page or activity to its first page. Every
   * answer and checked paper is cleared. `reseed`: shuffled activities come in a new order (not after an edit).
   */
  restart(reseed = true): void {
    if (reseed && this.shuffles()) this.seed.set(Math.floor(Math.random() * 1e9));
    this.stopAudio();
    this.screen.set(this.whole() ? 'start' : 'step');
    this.index.set(0);
    this.results.set({});
    this.setResults.set({});
    this.setProgress.set({});
    this.paperDone.set({});
    this.ownDone.set({});
    this.blockRuns.set({});
    this.clearTimers();
    this.resetStep();
    this.run.update((r) => r + 1);
  }

  /** "Start over" (beside the phone, outside the child's screen). */
  startOver(): void {
    this.restart(true);
  }

  /** An item of a numbered activity is settled: it counts on the end screen like a tap question. */
  onSetAnswered(page: LessonPage, e: { n: number; right: boolean; firstTry: boolean }): void {
    this.setResults.update((r) => ({ ...r, [`${page.id}:${e.n}`]: { firstTry: e.firstTry, correct: e.right } }));
  }

  /** Activity preview: show the activity with another way of answering (the lesson is not changed). */
  tryAnswer(type: AnswerType): void {
    this.answerOverride.set(type === this.activitySet()?.answer ? null : type);
    this.usedNote.set('');
    this.restart();
  }

  /** "Use this one": the lesson keeps the way of answering just tried. */
  useThis(): void {
    const type = this.answerOverride();
    if (!type) return;
    this.useAnswer.emit({ pageIndex: this.range()[0], answer: type });
    this.answerOverride.set(null);
    this.usedNote.set(`Saved. Children now answer with ${answerTypeLabel(type)}.`);
  }

  /** TULOY. `skip`: the teacher's Skip beside the phone, which does not wait for a break to end. */
  next(skip = false): void {
    // A reading page that takes more than one screen: TULOY turns to its next screen first (the voice carries on).
    if (this.screenPage() && this.screenAt() < this.screens().length - 1) {
      this.screenAt.update((s) => s + 1);
      return;
    }
    // A break: TULOY out of the part waits until its time is up (the child sees the time left).
    const waiting = skip ? null : this.breakNotOver();
    if (waiting) {
      this.timerCard.set({ section: waiting, kind: 'wait' });
      return;
    }
    if (skip) this.timerCard.set(null);
    // Leaving a part card: the part just finished is ticked on the To-Do List if the child has not ticked it.
    const card = this.cardTodo();
    if (card && card.ready.some((i) => !card.run.done.includes(i))) {
      this.blockRuns.update((all) => ({ ...all, [card.key]: { ...card.run, done: [...new Set([...card.run.done, ...card.ready])] } }));
    }
    this.stopAudio();
    if (this.index() >= this.steps().length - 1) {
      // Beside the editor, the end of a page hands over to the editor, which shows the next page.
      if (this.inline() && this.scope().kind !== 'questions') {
        this.ended.emit();
        return;
      }
      this.screen.set('finish');
      return;
    }
    this.index.update((i) => i + 1);
    this.resetStep();
    this.keepAnswered();
  }

  /** The child's BALIK shows when there is a screen before this one (as on the phone: never on the first screen). */
  readonly canBack = computed(() => this.index() > 0 || (!!this.screenPage() && this.screenAt() > 0));

  /**
   * BALIK (the child's, on the phone's screen) and "‹ Back" (the teacher's, under it): the screen before on a long
   * reading page, else the step before (a part card, a page, a question). As on the phone, a reading page reached going
   * back opens on its last screen, an activity as the child left it (its checked paper when done), and a tap question
   * already answered stays answered. From the first screen the teacher's Back starts the preview over.
   */
  back(): void {
    if (this.screenPage() && this.screenAt() > 0) {
      this.screenAt.update((s) => s - 1);
      return;
    }
    if (this.index() === 0) {
      this.restart();
      return;
    }
    this.stopAudio();
    this.index.update((i) => i - 1);
    this.resetStep();
    if (this.screenPage()) this.screenAt.set(this.screens().length - 1);
    this.keepAnswered();
  }

  /** A tap question answered before shows as answered (the child moves on with TULOY, not a second answer). */
  private keepAnswered(): void {
    const a = this.onActivity();
    const r = a ? this.results()[a.id] : undefined;
    if (!a || !r) return;
    this.picked.set(r.correct ? a.answer : null);
    if (isBoard(a)) this.board.set(rightAnswer(a));
    this.tries.set(r.firstTry ? 1 : 2);
    this.feedback.set(r.correct ? 'good' : 'reveal');
  }

  /** What the child did in each numbered activity, by page: going back to one shows it as they left it. */
  readonly setProgress = signal<Record<string, SetProgress>>({});

  onSetProgress(page: LessonPage, p: SetProgress): void {
    this.setProgress.update((all) => ({ ...all, [page.id]: p }));
  }

  pick(i: number): void {
    if (this.moment() || this.feedback() === 'good' || this.feedback() === 'reveal') return;
    this.feedback.set(null);
    this.picked.set(i);
    this.sayChoice(i);
  }

  /** A choice with a sound says it when tapped, as on the phone. */
  sayChoice(i: number): void {
    const a = this.onActivity();
    const m = a ? choiceMediaOf(a, i) : {};
    if (m.audioId) void this.play(m.audioId, m.audioSeconds, 'choice', 0);
  }

  // ---------- The answer boards (put in order, and the others in core/boards.ts) ----------
  readonly board = signal<BoardAnswer>(NO_ANSWER);

  /** How a question is answered: "Itugma", "Piliin ang lahat ng tama". */
  howTo(a: Activity): string {
    const board = boardKind(a.kind);
    if (board) return this.t(board.fil, board.en);
    if (a.kind === 'match') return this.t('Itugma', 'Match the pairs');
    return a.kind === 'truefalse' ? this.t('Tama o mali?', 'True or false?') : this.t('Pakinggan at piliin', 'Listen and choose');
  }

  /** After a wrong first try: the teacher's hint, or what to look at again. */
  tryLine(a: Activity): string {
    if (a.hint?.trim()) return `${this.t('Pahiwatig', 'Hint')}: ${a.hint.trim()}`;
    if (a.kind === 'multi') return this.t('Baka may kulang pa, o may hindi dapat kasama.', 'One may be missing, or one does not belong.');
    if (isBoard(a)) return this.t('Pakinggan muli ang tanong at ayusin ang sagot.', 'Listen again and fix your answer.');
    return this.t('Pakinggan muli ang tanong, saka pumili.', 'Listen to the question again, then choose.');
  }

  /** The questions at the end of a checkpoint give one try, so the score shows what the child understood. */
  private readonly oneTry = computed(() => this.isCheckpoint() && !this.herePage());
  readonly boardKind = boardKind;
  readonly isBoard = isBoard;
  readonly rightText = rightText;

  onBoard(a: Activity, x: BoardAnswer): void {
    if (this.moment() || this.feedback() === 'good' || this.feedback() === 'reveal') return;
    this.feedback.set(null);
    this.board.set(x);
    this.picked.set(answered(a, x) ? a.answer : null);
  }

  // ---------- Matching: tap a left item, then its partner on the right ----------
  /** The left item tapped first (waiting for its partner). */
  readonly leftSel = signal<number | null>(null);
  /** Each left item's chosen partner, by pair index. */
  readonly links = signal<Record<number, number>>({});
  /** The right-hand column mixed up: each pair's right item moved one place down (as on the phone). */
  readonly matchOrder = computed(() => {
    const n = this.onActivity()?.pairs?.length ?? 0;
    return Array.from({ length: n }, (_, k) => (k + 1) % n);
  });

  pickLeft(i: number): void {
    if (this.moment() || this.feedback() === 'good' || this.feedback() === 'reveal') return;
    this.feedback.set(null);
    this.leftSel.set(this.leftSel() === i ? null : i);
  }

  pickRight(r: number): void {
    const l = this.leftSel();
    if (l === null || this.moment() || this.feedback() === 'good' || this.feedback() === 'reveal') return;
    const next: Record<number, number> = {};
    for (const [k, v] of Object.entries(this.links())) if (v !== r && +k !== l) next[+k] = v;
    next[l] = r;
    this.links.set(next);
    this.leftSel.set(null);
    const n = this.onActivity()?.pairs?.length ?? 0;
    this.picked.set(Object.keys(next).length === n ? 0 : null);
  }

  /** "matulungin ↔ mahilig tumulong; palengke ↔ pamilihan" for the answer sheet. */
  pairsText(a: { pairs?: { left: string; right: string }[] }): string {
    return (a.pairs ?? []).map((p) => `${p.left} ↔ ${p.right}`).join('; ');
  }

  /** The left item linked to a right item, or null. */
  leftFor(r: number): number | null {
    const hit = Object.entries(this.links()).find(([, v]) => v === r);
    return hit ? +hit[0] : null;
  }

  matchState(side: 'left' | 'right', i: number): string {
    const fb = this.feedback();
    const left = side === 'left' ? i : this.leftFor(i);
    if (fb === 'good' || fb === 'reveal') return fb === 'good' || (left !== null && this.links()[left] === left) ? 'good' : 'dim';
    if (fb === 'retry' && left !== null && this.links()[left] !== left) return 'bad';
    if (side === 'left' && this.leftSel() === i) return 'picked';
    return left !== null ? 'linked' : '';
  }

  check(): void {
    const a = this.onActivity();
    const p = this.picked();
    if (!a || p === null || this.moment() || this.unheard().length) return;
    const before = this.guidePose();
    const tries = this.tries() + 1;
    this.tries.set(tries);
    const right = isBoard(a) ? boardRight(a, this.board()) : a.kind === 'match' ? (a.pairs ?? []).every((_, k) => this.links()[k] === k) : p === a.answer;
    // On the second miss of a matching question the right pairs are shown.
    if (a.kind === 'match' && !right && tries >= (this.oneTry() ? 1 : 2)) {
      this.links.set(Object.fromEntries((a.pairs ?? []).map((_, k) => [k, k])));
    }
    // Practice allows a second try; the checkpoint gives one try so the score shows real understanding.
    const last = tries >= (this.oneTry() ? 1 : 2);
    if (isBoard(a) && !right && last) this.board.set(rightAnswer(a));
    if (right || last) this.results.update((r) => ({ ...r, [a.id]: { firstTry: right && tries === 1, correct: right } }));
    this.feedback.set(right ? 'good' : last ? 'reveal' : 'retry');
    const kind = right ? 'right' : last ? 'reveal' : 'retry';
    if (kind === 'right') this.lastMove = nextMove(this.lastMove);
    const screen = this.hostEl.querySelector<HTMLElement>('.screen');
    if (screen) {
      const place = momentPlace(screen, screen.querySelector('.ask pl-guide'), screen.querySelector('.body'), screen);
      this.moment.set({ kind, from: before, to: this.guidePose(), move: this.lastMove, seed: Math.floor(Math.random() * 1e6), ...place });
      clearTimeout(this.momentTimer);
      this.momentTimer = setTimeout(() => this.moment.set(null), MOMENT_MS[kind]);
    }
  }

  tryAgain(): void {
    this.feedback.set(null);
    this.picked.set(null);
    const a = this.onActivity();
    if (a && isBoard(a)) this.board.set(keepRight(a, this.board()));
    // Matching: the right pairs stay; the wrong ones come apart.
    this.links.set(Object.fromEntries(Object.entries(this.links()).filter(([k, v]) => +k === v)));
    this.leftSel.set(null);
  }

  async playPage(): Promise<void> {
    const p = this.onPage();
    if (p?.audioId) await this.play(p.audioId, p.audioSeconds, 'page', this.words().length, p.timings);
  }

  /** The page's recording is paused part-way (Makinig goes on from there). */
  readonly paused = signal(false);
  /** Mabagal: the teacher's voice a little slower, as on the phone (0.75×); the highlight follows it. */
  readonly slow = signal(false);

  /** Makinig / Ihinto under the words, as on the phone: plays the recording, pauses it, and goes on from there. */
  async listen(): Promise<void> {
    const a = this.audio;
    if (this.playing() === 'page' && a) {
      a.pause();
      this.playing.set(null);
      this.paused.set(true);
      return;
    }
    if (this.paused() && a) {
      this.paused.set(false);
      this.playing.set('page');
      await a.play().catch(() => this.playing.set(null));
      return;
    }
    await this.playPage();
  }

  /** Ulitin: the page's recording from its start. */
  replay(): void {
    void this.playPage();
  }

  toggleSlow(): void {
    this.slow.update((v) => !v);
    if (this.audio && this.playing() !== 'question' && this.playing() !== 'choice') this.audio.playbackRate = this.slow() ? 0.75 : 1;
  }

  async playQuestion(): Promise<void> {
    const a = this.onActivity();
    if (a?.audioId) await this.play(a.audioId, a.audioSeconds, 'question', 0);
  }

  choiceState(i: number): string {
    const a = this.onActivity();
    const fb = this.feedback();
    if (!a) return '';
    if (fb === 'good' && i === a.answer) return 'good';
    if (fb === 'reveal') return i === a.answer ? 'good' : i === this.picked() ? 'bad' : 'dim';
    if (fb === 'retry' && i === this.picked()) return 'bad';
    return i === this.picked() ? 'picked' : '';
  }

  private resetStep(): void {
    clearTimeout(this.momentTimer);
    this.moment.set(null);
    this.picked.set(null);
    this.board.set(NO_ANSWER);
    this.links.set({});
    this.leftSel.set(null);
    this.feedback.set(null);
    this.tries.set(0);
    this.litWord.set(-1);
    this.screenAt.set(0);
  }

  private raf = 0;

  /**
   * Plays a recording. On a reading page each word lights up at the teacher's word timing (or evenly across the
   * recording without one), and the page turns to the screen with the lit word by itself.
   */
  private async play(id: string, seconds: number | undefined, kind: 'page' | 'question' | 'choice', total: number, timings?: number[]): Promise<void> {
    this.stopAudio();
    const turn = this.turn;
    this.playing.set(kind);
    const blob = await media.sound(id);
    if (turn !== this.turn) return; // stopped, or another one was started, while this one was loading
    if (!blob) return this.playing.set(null);
    this.url = URL.createObjectURL(blob);
    const audio = new Audio(this.url);
    this.audio = audio;
    this.paused.set(false);
    if (kind === 'page') audio.playbackRate = this.slow() ? 0.75 : 1;
    if (total) {
      const tick = () => {
        if (this.audio !== audio) return;
        const d = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : seconds || 1;
        const lit = wordAt(audio.currentTime * 1000, d * 1000, total, timings);
        this.litWord.set(lit);
        const on = this.screens().findIndex((s) => s.includes(lit));
        if (on > this.screenAt()) this.screenAt.set(on);
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    }
    audio.onended = () => {
      cancelAnimationFrame(this.raf);
      this.playing.set(null);
      if (total) this.litWord.set(total);
    };
    this.playing.set(kind);
    await audio.play().catch(() => this.playing.set(null));
  }

  /** Goes up with every stop, so a recording still loading does not start afterwards. */
  private turn = 0;

  private stopAudio(): void {
    this.turn++;
    cancelAnimationFrame(this.raf);
    this.audio?.pause();
    this.audio = undefined;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = '';
    this.playing.set(null);
    this.paused.set(false);
  }
}

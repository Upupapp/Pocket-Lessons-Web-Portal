import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Confirm } from '../../core/confirm';
import { DataService } from '../../core/data.service';
import { AhaCard, AhaCards, AhaLang, NumCard, NumCards, NumLang, ROUND_NAME, Round, roundNow } from '../../core/aha-cards';
import {
  ALP_ROUND_NAME,
  AlpItems,
  AlpMarks,
  AlpRound,
  AlpScore,
  AlpSummary,
  BANDS,
  LETTER_MARKS,
  LetterMark,
  Right,
  alpRoundNow,
  emptyMarks,
  pctText,
  scoreAlpabasa,
} from '../../core/alpabasa';
import { api, apiMode } from '../../core/api';
import { Assessment, LEVELS, LEVEL_HINT, Level, NUMERACY_LEVELS, NumeracyLevel, daysSince, levelIndex, uid } from '../../core/models';
import { Processing, describeError } from '../../core/processing';
import { downloadBlob } from '../../core/xlsx';
import { WaveBand } from '../../shared/wave-band';
import { WaveBg } from '../../shared/wave-bg';
import { BbpCarousel } from './bbp-carousel';

type Mode = 'placement' | 'fluency' | 'numeracy' | 'alpabasa';

/** GET /assessments/register: the school year, each child's classes and each round's latest result, by child. */
interface AssessRegister {
  schoolYear: string | null;
  classes: Record<string, { id: string; name: string }[]>;
  literacy: Record<string, Partial<Record<Round, { level: string; date: string }>>>;
  numeracy: Record<string, Partial<Record<Round, { level: string; date: string }>>>;
  alpabasa: Record<string, Partial<Record<AlpRound, { level: string; pct: number | null; date: string }>>>;
}

/** The four assessments: AHA's three (the register's columns), then the timed reading. The icons are drawn (SVG paths). */
const MODES: { key: Mode; name: string; short: string; icon: string }[] = [
  { key: 'placement', name: 'TaRL Literacy', short: 'AHA’s reading card', icon: 'M4 5.5C6.5 4.5 9 4.5 12 6c3-1.5 5.5-1.5 8-.5V19c-2.5-1-5-1-8 .5-3-1.5-5.5-1.5-8-.5zM12 6v13.5' },
  { key: 'numeracy', name: 'TaRL Numeracy', short: 'AHA’s numeracy card', icon: 'M5 4h14v16H5zM8.5 8h3M10 6.5v3M13 8h3M8.5 15.5l3-3M11.5 15.5l-3-3M13 14h3' },
  { key: 'alpabasa', name: 'Alpabasa', short: 'Sounds, letters, words', icon: 'M4 19l4.5-13h1L14 19M5.8 14h6.4M15.5 11.5c.6-1 1.6-1.5 2.7-1.5 1.7 0 2.8 1 2.8 2.7V19M21 15.2c-.8-.4-1.8-.6-2.8-.6-1.7 0-3 .8-3 2.2s1 2.2 2.4 2.2c1.6 0 2.9-1 3.4-2.2' },
  { key: 'fluency', name: 'Timed reading', short: 'A lesson, read aloud', icon: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M10 2.5h4' },
];

/**
 * The reading-level check reads from AHA's TaRL Literacy cards (Plan 05, step 8): the teacher picks Filipino, Cebuano
 * or English and card 1, 2 or 3, the child reads, and the teacher marks what the child read: the short story, the two
 * questions about it, the paragraph, and each word and letter. AHA gave no pass marks, so the teacher picks the level
 * the child reached. A check for a round fills that round on the child's TaRL tracker (on the server).
 *
 * The numeracy test (Plan 05, step 7) works the same way on AHA's TaRL Numeracy cards (Filipino or English): the
 * teacher marks the numbers read and the sums answered right, picks the numeracy level, and the server fills the
 * round on the child's TaRL Numeracy tracker. It is saved apart from the reading checks.
 *
 * The Alpabasa test (Plan 05, step 5) has the items, order and scoring of AHA's Center-based Alpabasa Assessment
 * Tracker: the teacher marks each sound item 1 or 0, each letter 2 / 1n / 1s / 0 and each word 1 or 0; the totals, %,
 * category and competencies follow the file's formulas. The category fills that round on the child's Alpabasa tracker,
 * and the center's tests download as AHA's own file.
 */
@Component({
  selector: 'pl-assess',
  imports: [FormsModule, RouterLink, WaveBand, WaveBg, BbpCarousel],
  host: { '(window:beforeunload)': 'unload($event)' },
  templateUrl: './assess.html',
  styleUrl: './assess.scss',
})
export class Assess {
  readonly data = inject(DataService);
  private readonly auth = inject(AuthService);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  private readonly carousel = viewChild(BbpCarousel);

  readonly modes = MODES;
  readonly modeInfo = computed(() => MODES.find((m) => m.key === this.mode())!);
  /** The round the assessment open now is for ("Baseline"), or nothing for a timed reading. */
  readonly roundLabel = computed(() =>
    this.mode() === 'alpabasa' ? ALP_ROUND_NAME[this.alpRound()] : this.mode() === 'fluency' ? '' : ROUND_NAME[this.round()],
  );
  /** The top bar's second line: the school year and round on the register; who, which and which round when assessing. */
  readonly subtitle = computed(() => {
    const l = this.learner();
    if (l) return [l.name, `${this.modeInfo().name}${this.mode() === 'fluency' ? '' : ' Assessment'}`, this.roundLabel()].filter(Boolean).join(' · ');
    const y = this.register()?.schoolYear;
    return `${y ? `A.Y. ${y} · ` : ''}${ROUND_NAME[this.regRound()]} round`;
  });

  // ---------- The register: every child, AHA's three assessments, the round's results ----------
  readonly register = signal<AssessRegister | null>(null);
  readonly registerProblem = signal('');
  readonly regRound = signal<Round>(roundNow());
  /** '' every class, 'mine' the teacher's own classes, else a class's ID. */
  readonly regClass = signal('');
  readonly findText = signal('');
  readonly onlyDue = signal(false);
  readonly regModes = MODES.filter((m) => m.key !== 'fluency') as ((typeof MODES)[number] & { key: 'placement' | 'numeracy' | 'alpabasa' })[];
  /** The classes the children are in (for the class filter), the teacher's own first. */
  readonly regClasses = computed(() => {
    const seen = new Map<string, string>();
    for (const list of Object.values(this.register()?.classes ?? {})) for (const c of list) seen.set(c.id, c.name);
    const mine = new Set(this.data.classes().filter((c) => c.mine || c.canSend).map((c) => c.id));
    return [...seen].map(([id, name]) => ({ id, name, mine: mine.has(id) })).sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name));
  });
  readonly hasMine = computed(() => this.regClasses().some((c) => c.mine));
  /** Each child in the filter: its classes and this round's results (an Alpabasa test has no Midline). */
  readonly regRows = computed(() => {
    const reg = this.register();
    const round = this.regRound();
    const q = this.findText().trim().toLowerCase();
    const cls = this.regClass();
    const mine = new Set(this.regClasses().filter((c) => c.mine).map((c) => c.id));
    return this.data
      .learners()
      .map((l) => {
        const classes = reg?.classes[l.id] ?? [];
        const res = {
          placement: reg?.literacy[l.id]?.[round] ?? null,
          numeracy: reg?.numeracy[l.id]?.[round] ?? null,
          alpabasa: round === 'ml' ? null : (reg?.alpabasa[l.id]?.[round] ?? null),
        };
        const due = !res.placement || !res.numeracy || (round !== 'ml' && !res.alpabasa);
        return { l, classes, res, due };
      })
      .filter((r) => !q || r.l.name.toLowerCase().includes(q))
      .filter((r) => !cls || (cls === 'mine' ? r.classes.some((c) => mine.has(c.id)) : r.classes.some((c) => c.id === cls)))
      .filter((r) => !this.onlyDue() || r.due)
      .sort((a, b) => a.l.name.localeCompare(b.l.name));
  });
  /** How many children of the filter have each assessment for the round. */
  readonly regStats = computed(() => {
    const rows = this.regRows();
    return this.regModes.map((m) => {
      const k = m.key;
      const none = k === 'alpabasa' && this.regRound() === 'ml';
      const done = none ? 0 : rows.filter((r) => r.res[k]).length;
      return { ...m, done, total: rows.length, none, pct: rows.length && !none ? Math.round((done / rows.length) * 100) : 0 };
    });
  });
  /** "12 Dec", beside a result. */
  readonly shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-PH', { day: 'numeric', month: 'short' });
  /** The tone of a result: AHA's top levels green, the first ones amber. */
  resultTone(mode: Mode, level: string): 'top' | 'mid' | 'low' {
    if (mode === 'alpabasa') return level === 'Reading-ready Learner' ? 'top' : level === 'Exploring Learner' ? 'mid' : 'low';
    const list: readonly string[] = mode === 'numeracy' ? NUMERACY_LEVELS : LEVELS;
    const i = list.indexOf(level);
    return i < 0 ? 'mid' : i >= list.length - 2 ? 'top' : i >= 2 ? 'mid' : 'low';
  }

  /** Query params: ?learner=<id>&mode=fluency */
  readonly learnerParam = input<string>('', { alias: 'learner' });
  readonly modeParam = input<string>('', { alias: 'mode' });

  readonly levels = LEVELS;
  readonly levelHint = LEVEL_HINT;
  readonly rounds: Round[] = ['bl', 'ml', 'el'];
  readonly roundName = ROUND_NAME;

  readonly learnerId = signal('');
  readonly mode = signal<Mode>('placement');
  readonly learner = computed(() => this.data.learner(this.learnerId()));
  readonly lastCheck = computed(() => (this.learner() ? this.data.lastCheck().get(this.learner()!.id) : undefined));

  // Placement: AHA's cards (from the server), the card picked, and what the teacher marked
  readonly aha = signal<AhaCards | null>(null);
  readonly ahaProblem = signal('');
  readonly lang = signal<AhaLang>('fil');
  readonly cardNo = signal(1);
  readonly round = signal<Round>(roundNow());
  readonly card = computed<AhaCard | undefined>(() => this.aha()?.cards.find((c) => c.lang === this.lang() && c.no === this.cardNo()));
  readonly heads = computed(() => this.aha()?.languages.find((l) => l.key === this.lang()));
  readonly storyRead = signal(false);
  readonly questionsRight = signal<boolean[]>([false, false]);
  readonly paragraphRead = signal(false);
  readonly wordsRead = signal<Set<number>>(new Set());
  readonly lettersRead = signal<Set<number>>(new Set());
  /** "Story read · 1 of 2 questions right · …", beside the level pick. */
  readonly marksSummary = computed(() => {
    const q = this.questionsRight().filter(Boolean).length;
    return [
      this.storyRead() ? 'Story read' : 'Story not read',
      `${q} of 2 questions right`,
      this.paragraphRead() ? 'Paragraph read' : 'Paragraph not read',
      `${this.wordsRead().size} of 9 words`,
      `${this.lettersRead().size} of 10 letters`,
    ].join(' · ');
  });

  /**
   * AHA's card, part by part, one card at a time (swipe, the arrows, the keys or the steps above): the story with its
   * questions (AHA prints them under the story), the paragraph, the words and the letters.
   */
  readonly litPart = signal(0);
  readonly litParts = computed(() => {
    const h = this.heads();
    const q = this.questionsRight().filter(Boolean).length;
    const story = this.storyRead() || q > 0;
    return [
      { key: 'story', title: h?.story ?? 'Story', marked: story, status: story ? `${this.storyRead() ? 'Read' : 'Not read'} · ${q} of 2 right` : 'Not marked yet' },
      { key: 'paragraph', title: h?.paragraph ?? 'Paragraph', marked: this.paragraphRead(), status: this.paragraphRead() ? 'Read' : 'Not marked yet' },
      { key: 'words', title: h?.words ?? 'Words', marked: this.wordsRead().size > 0, status: `${this.wordsRead().size} of 9 read` },
      { key: 'letters', title: h?.letters ?? 'Letters', marked: this.lettersRead().size > 0, status: `${this.lettersRead().size} of 10 read` },
    ];
  });
  /** How far the cards are dragged now (px), while the teacher swipes. */
  readonly dragX = signal(0);
  private drag: { x: number; y: number; on: boolean } | null = null;
  private dragEndedAt = 0;
  private readonly deck = viewChild<ElementRef<HTMLElement>>('deck');

  // Numeracy: AHA's numeracy cards (from the server), the card picked, what the teacher marked, and the level
  readonly numeracyLevels = NUMERACY_LEVELS;
  readonly num = signal<NumCards | null>(null);
  readonly numProblem = signal('');
  readonly numLang = signal<NumLang>('fil');
  readonly numCard = computed<NumCard | undefined>(() => this.num()?.cards.find((c) => c.lang === this.numLang() && c.no === this.cardNo()));
  readonly numTitle = computed(() => this.num()?.languages.find((l) => l.key === this.numLang())?.title ?? '');
  readonly oneRead = signal<Set<number>>(new Set());
  readonly twoRead = signal<Set<number>>(new Set());
  readonly subRight = signal<boolean[]>([false, false]);
  readonly divRight = signal<boolean[]>([false, false]);
  readonly probRight = signal<boolean[]>([false, false]);
  readonly numLevel = signal<NumeracyLevel | ''>('');
  readonly numSaved = signal<{ level: NumeracyLevel; round: Round; card: string; filled: { tracker: string; cls: string }[] } | null>(null);
  readonly numSummary = computed(() =>
    [
      `${this.oneRead().size} of 8 one-digit numbers`,
      `${this.twoRead().size} of 10 two-digit numbers`,
      `${this.subRight().filter(Boolean).length} of 2 subtractions`,
      `${this.divRight().filter(Boolean).length} of 2 divisions`,
      `${this.probRight().filter(Boolean).length} of 2 word problems`,
    ].join(' · '),
  );

  // Alpabasa: AHA's items (from the server), the marks, the scores the file's formulas give, and the center's summary
  readonly alpRounds: AlpRound[] = ['bl', 'el'];
  readonly alpRoundName = ALP_ROUND_NAME;
  readonly letterMarks = LETTER_MARKS;
  readonly bandNames = BANDS;
  readonly pctText = pctText;
  readonly alp = signal<AlpItems | null>(null);
  readonly alpProblem = signal('');
  readonly alpRound = signal<AlpRound>(alpRoundNow());
  readonly alpMarks = signal<AlpMarks>(emptyMarks());
  readonly alpScore = computed<AlpScore>(() => scoreAlpabasa(this.alpMarks()));
  /** How many items are marked, of 78. */
  readonly alpMarked = computed(() => {
    const m = this.alpMarks();
    return [...m.pa, ...m.small, ...m.capital, ...m.decodable, ...m.sight].filter((v) => v != null).length;
  });
  readonly alpSaved = signal<{ score: AlpScore; round: AlpRound; filled: { tracker: string; cls: string }[] } | null>(null);
  /** "Show the slides" beside a skill moves AHA's BBP slides to its section. */
  readonly slideJump = signal<{ page: number } | null>(null);
  readonly alpSummary = signal<AlpSummary | null>(null);
  readonly alpExportNote = signal<string[]>([]);
  readonly letterSets = ['small', 'capital'] as const;
  readonly wordSets = ['decodable', 'sight'] as const;
  readonly partNames = [
    { k: 'pa', n: 'Phonological Awareness' },
    { k: 'lsk', n: 'Letter-Sound Knowledge' },
    { k: 'dec', n: 'Decoding' },
  ] as const;

  // Fluency
  readonly sources = computed(() =>
    this.data.lessons().map((l) => ({ id: l.id, label: `${l.title || 'Untitled'} (${l.level})`, text: l.pages.map((p) => p.text).join(' ').trim() })),
  );
  readonly sourceId = signal('');
  readonly passage = signal('');
  readonly words = computed(() => this.passage().split(/\s+/).filter(Boolean));
  readonly missed = signal<Set<number>>(new Set());
  readonly phase = signal<'ready' | 'reading' | 'done'>('ready');
  readonly seconds = signal(0);
  readonly correct = computed(() => this.words().length - this.missed().size);
  readonly accuracy = computed(() => (this.words().length ? Math.round((this.correct() / this.words().length) * 100) : 0));
  readonly wcpm = computed(() => (this.seconds() > 0 ? Math.round(this.correct() / (this.seconds() / 60)) : 0));
  readonly fluencyAdvice = computed(() => {
    const a = this.accuracy();
    if (a >= 95) return { tone: 'pill-teal', text: 'Reads this text well. Consider the next level.' };
    if (a >= 80) return { tone: 'pill-sun', text: 'Right level for practice. Keep going at this level.' };
    return { tone: 'pill-red', text: 'Too hard for now. Try an easier lesson or a lower level.' };
  });

  // Saving
  readonly resultLevel = signal<Level | ''>('');
  note = '';
  readonly saved = signal<Assessment | null>(null);

  private timer?: ReturnType<typeof setInterval>;
  private startedAt = 0;

  constructor() {
    // React only to the address (?learner=&mode=), never to data changes, so saving does not reset the page.
    effect(() => {
      const id = this.learnerParam();
      const mode = this.modeParam();
      untracked(() => {
        const l = id ? this.data.learner(id) : undefined;
        if (!l) return;
        if (mode === 'fluency' || mode === 'numeracy' || mode === 'alpabasa' || mode === 'placement') this.start(l.id, mode);
        else this.findText.set(l.name);
      });
    });
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
    this.loadRegister();
    if (apiMode) {
      api.get<AhaCards>('/assessments/cards').then(
        (c) => this.aha.set(c),
        () => this.ahaProblem.set('AHA’s reading cards could not be loaded. Check your connection and open this page again.'),
      );
      api.get<NumCards>('/numeracy-checks/cards').then(
        (c) => this.num.set(c),
        () => this.numProblem.set('AHA’s numeracy cards could not be loaded. Check your connection and open this page again.'),
      );
      api.get<AlpItems>('/alpabasa-tests/items').then(
        (c) => this.alp.set(c),
        () => this.alpProblem.set('AHA’s Alpabasa Assessment could not be loaded. Check your connection and open this page again.'),
      );
      this.loadAlpSummary();
    } else {
      this.ahaProblem.set('AHA’s reading cards come from the Pocket Lessons server. Open the portal signed in to the server.');
      this.numProblem.set('AHA’s numeracy cards come from the Pocket Lessons server. Open the portal signed in to the server.');
      this.alpProblem.set('AHA’s Alpabasa Assessment comes from the Pocket Lessons server. Open the portal signed in to the server.');
    }
  }

  daysSince = daysSince;

  /** Marks given and not saved yet: changing the child or the assessment, or leaving, asks first. */
  readonly dirty = computed(() => {
    if (!this.learner() || this.saved() || this.numSaved() || this.alpSaved()) return false;
    switch (this.mode()) {
      case 'placement':
        return this.storyRead() || this.paragraphRead() || this.questionsRight().some(Boolean) || this.wordsRead().size > 0 || this.lettersRead().size > 0 || !!this.resultLevel();
      case 'numeracy':
        return (
          this.oneRead().size > 0 ||
          this.twoRead().size > 0 ||
          [...this.subRight(), ...this.divRight(), ...this.probRight()].some(Boolean) ||
          !!this.numLevel()
        );
      case 'alpabasa':
        return this.alpMarked() > 0;
      default:
        return this.phase() !== 'ready';
    }
  });

  private askDrop(action: string): Promise<boolean> {
    if (!this.dirty()) return Promise.resolve(true);
    return this.confirm.ask({
      title: 'Leave this assessment without saving?',
      detail: `The marks for ${this.learner()?.name ?? 'this child'} are not saved yet. They will be lost.`,
      action,
      tone: 'danger',
      icon: 'alert',
    });
  }

  canLeave(): Promise<boolean> {
    return this.askDrop('Leave without saving');
  }

  unload(e: BeforeUnloadEvent): void {
    if (this.dirty()) e.preventDefault();
  }

  /** The register's results for the school year (from the server; in the browser-only demo, the reading checks kept here). */
  loadRegister(): void {
    if (!apiMode) {
      const literacy: AssessRegister['literacy'] = {};
      for (const a of [...this.data.assessments()].sort((x, y) => x.date.localeCompare(y.date)))
        if (a.type === 'placement' && a.round) (literacy[a.learnerId] ??= {})[a.round] = { level: a.level, date: a.date };
      this.register.set({ schoolYear: null, classes: {}, literacy, numeracy: {}, alpabasa: {} });
      return;
    }
    api.get<AssessRegister>('/assessments/register').then(
      (r) => {
        this.register.set(r);
        this.registerProblem.set('');
      },
      () => this.registerProblem.set('The results could not be loaded. Check your connection and open this page again.'),
    );
  }

  /** Opens an assessment for a child, for the register's round (Alpabasa has no Midline: it takes the usual round). */
  start(id: string, m: Mode): void {
    this.learnerId.set(id);
    this.mode.set(m);
    this.resetAll();
    this.round.set(this.regRound());
    const r = this.regRound();
    this.alpRound.set(r === 'ml' ? alpRoundNow() : r);
    document.querySelector('.scroll')?.scrollTo({ top: 0 });
  }

  /** Back to the register (asks first when marks are not saved). */
  async backToRegister(): Promise<void> {
    if (!(await this.askDrop('Leave without saving'))) return;
    this.checkAnother();
  }

  /** A timed reading: the child is picked from the register's own list. */
  startTimed(id: string, select: HTMLSelectElement): void {
    select.value = '';
    if (id) this.start(id, 'fluency');
  }

  /** The page of AHA's BBP slides where a section's title stands (the title as AHA wrote it on the slide). */
  slidePage(title: string): number | null {
    return this.alp()?.bbp.sections.find((s) => s.title === title)?.page ?? null;
  }

  showSlides(title: string): void {
    const page = this.slidePage(title);
    if (page == null) return;
    this.slideJump.set({ page });
    this.carousel()?.reveal();
  }

  // ---------- Placement ----------

  pickLang(l: AhaLang): void {
    this.lang.set(l);
    this.clearMarks();
  }

  pickCard(n: number): void {
    this.cardNo.set(n);
    this.clearMarks();
  }

  pickNumLang(l: NumLang): void {
    this.numLang.set(l);
    this.clearMarks();
  }

  /** Ticks one of two answers right (a numeracy card's subtractions, divisions or word problems). */
  toggleRight(which: 'sub' | 'div' | 'prob', i: number): void {
    const s = which === 'sub' ? this.subRight : which === 'div' ? this.divRight : this.probRight;
    s.update((q) => q.map((v, k) => (k === i ? !v : v)));
  }

  toggleQuestion(i: number): void {
    this.questionsRight.update((q) => q.map((v, k) => (k === i ? !v : v)));
  }

  toggleIn(which: 'words' | 'letters' | 'one' | 'two', i: number): void {
    const s = { words: this.wordsRead, letters: this.lettersRead, one: this.oneRead, two: this.twoRead }[which];
    const next = new Set(s());
    if (next.has(i)) next.delete(i);
    else next.add(i);
    s.set(next);
  }

  // ---------- AHA's literacy card, one part at a time ----------

  goPart(i: number, focusDeck = false): void {
    this.litPart.set(Math.max(0, Math.min(3, i)));
    // The card left behind goes inert: keep the keys working on the cards.
    if (focusDeck) this.deck()?.nativeElement.focus({ preventScroll: true });
  }

  deckKey(e: KeyboardEvent): void {
    if ((e.target as HTMLElement).closest('input, select, textarea')) return;
    if (e.key === 'ArrowRight') this.goPart(this.litPart() + 1, true);
    else if (e.key === 'ArrowLeft') this.goPart(this.litPart() - 1, true);
    else return;
    e.preventDefault();
  }

  dragStart(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.drag = { x: e.clientX, y: e.clientY, on: false };
  }

  /** The cards follow the finger (or the mouse) once it moves sideways; a tap on a word or a letter stays a tap. */
  dragMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
      d.on = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    // Past the first or the last card, the cards give a little, then stop.
    const end = (dx > 0 && this.litPart() === 0) || (dx < 0 && this.litPart() === 3);
    this.dragX.set(end ? dx / 4 : dx);
  }

  dragEnd(e: PointerEvent): void {
    const d = this.drag;
    this.drag = null;
    if (!d?.on) return;
    const dx = e.type === 'pointercancel' ? 0 : e.clientX - d.x;
    this.dragX.set(0);
    this.dragEndedAt = performance.now();
    if (Math.abs(dx) > 60) this.goPart(this.litPart() + (dx < 0 ? 1 : -1));
  }

  /** A click on a neighbouring card (beside the card shown) turns to it. */
  peek(e: MouseEvent): void {
    if (performance.now() - this.dragEndedAt < 350) return;
    if ((e.target as HTMLElement).closest('button, .lit-card.on')) return;
    const on = (e.currentTarget as HTMLElement).querySelector('.lit-card.on')?.getBoundingClientRect();
    if (!on) return;
    if (e.clientX < on.left) this.goPart(this.litPart() - 1);
    else if (e.clientX > on.right) this.goPart(this.litPart() + 1);
  }

  clearMarks(): void {
    this.litPart.set(0);
    this.storyRead.set(false);
    this.questionsRight.set([false, false]);
    this.paragraphRead.set(false);
    this.wordsRead.set(new Set());
    this.lettersRead.set(new Set());
    this.oneRead.set(new Set());
    this.twoRead.set(new Set());
    this.subRight.set([false, false]);
    this.divRight.set([false, false]);
    this.probRight.set([false, false]);
  }

  // ---------- Alpabasa ----------

  /** Marks a sound item or a word 1 or 0; the same mark again clears it (not given yet). */
  markRight(which: 'pa' | 'decodable' | 'sight', i: number, v: 0 | 1): void {
    this.alpMarks.update((m) => ({ ...m, [which]: m[which].map((x, k): Right => (k === i ? (x === v ? null : v) : x)) }));
  }

  /** Marks a letter 2, 1n, 1s or 0; the same mark again clears it. */
  markLetter(which: 'small' | 'capital', i: number, v: Exclude<LetterMark, null>): void {
    this.alpMarks.update((m) => ({ ...m, [which]: m[which].map((x, k): LetterMark => (k === i ? (x === v ? null : v) : x)) }));
  }

  /** The letters the child has not answered yet get 0 (AHA's "did not answer"). */
  restOfLettersNoAnswer(which: 'small' | 'capital'): void {
    this.alpMarks.update((m) => ({ ...m, [which]: m[which].map((x): LetterMark => x ?? '0') }));
  }

  private loadAlpSummary(): void {
    api.get<AlpSummary>('/alpabasa-tests/summary').then(
      (s) => this.alpSummary.set(s),
      () => this.alpSummary.set(null),
    );
  }

  /** Saving the test on the server, which works out the scores and fills the round on the child's Alpabasa tracker. */
  async saveAlpabasa(event?: Event): Promise<void> {
    const l = this.learner();
    if (!l || !this.alp()) return;
    const round = this.alpRound();
    const s = this.alpScore();
    let saved: { score: AlpScore; filled: { tracker: string; cls: string }[] } | undefined;
    await this.processing.run({
      title: 'Saving the Alpabasa Assessment',
      detail: l.name,
      from: event,
      steps: [
        { label: 'Scoring as AHA’s file does', detail: `${pctText(s.pct)} · ${s.category} · ${ALP_ROUND_NAME[round]}` },
        {
          label: 'Saving to the Pocket Lessons server',
          run: async () => {
            saved ??= await api.put<{ score: AlpScore; filled: { tracker: string; cls: string }[] }>(`/alpabasa-tests/${uid('alp')}`, {
              learnerId: l.id,
              date: new Date().toISOString(),
              round,
              marks: this.alpMarks(),
              note: this.note.trim(),
              by: this.auth.user()?.name ?? 'Teacher',
            });
          },
        },
        ...(s.category === 'No Assessment' ? [] : [{ label: `Filling ${ALP_ROUND_NAME[round]} on the Alpabasa tracker`, detail: `${l.name}’s row on the class’s tracker` }]),
      ],
      done: { title: 'Assessment saved', detail: `${l.name}: ${s.category}` },
    });
    if (saved) {
      this.alpSaved.set({ score: saved.score, round, filled: saved.filled });
      this.loadAlpSummary();
    }
  }

  /** The center's Alpabasa tests as AHA's Center-based Alpabasa Assessment Tracker, filled in. */
  async exportAlpabasa(event: Event): Promise<void> {
    let name = '';
    let note: string[] = [];
    const r = await this.processing.run({
      title: 'Exporting AHA’s file',
      detail: 'Center-based Alpabasa Assessment Tracker',
      from: event,
      errorText: describeError,
      run: async () => {
        const f = await api.file('/alpabasa-tests/export');
        name = f.name || 'Center-based Alpabasa Assessment Tracker.xlsx';
        note = f.note;
        downloadBlob(f.blob, name);
      },
      done: () => ({ title: 'AHA’s file is ready', detail: name, quiet: note.length > 0 }),
    });
    this.alpExportNote.set(r.ok ? note : []);
  }

  // ---------- Fluency ----------

  pickSource(id: string): void {
    this.sourceId.set(id);
    const s = this.sources().find((x) => x.id === id);
    this.passage.set(s?.text ?? '');
    this.missed.set(new Set());
    this.phase.set('ready');
  }

  startReading(): void {
    if (!this.words().length) return;
    this.missed.set(new Set());
    this.seconds.set(0);
    this.phase.set('reading');
    this.startedAt = performance.now();
    this.timer = setInterval(() => this.seconds.set(Math.round((performance.now() - this.startedAt) / 1000)), 250);
  }

  toggleWord(i: number): void {
    if (this.phase() === 'ready') return;
    const next = new Set(this.missed());
    if (next.has(i)) next.delete(i);
    else next.add(i);
    this.missed.set(next);
  }

  stopReading(): void {
    clearInterval(this.timer);
    this.seconds.set(Math.max(1, Math.round((performance.now() - this.startedAt) / 1000)));
    this.phase.set('done');
  }

  // ---------- Save ----------

  canSave = computed(() => {
    if (!this.learner()) return false;
    const m = this.mode();
    return m === 'placement' ? !!this.card() : m === 'numeracy' ? !!this.numCard() : m === 'alpabasa' ? !!this.alp() : this.phase() === 'done';
  });

  /** Saving the check behind the loader: scored, saved, and the child's reading level updated. */
  async save(event?: Event): Promise<void> {
    const l = this.learner();
    const level = this.resultLevel();
    if (!l || !this.canSave() || !level) return;
    const base = {
      learnerId: l.id,
      date: new Date().toISOString(),
      level,
      previousLevel: l.level,
      note: this.note.trim(),
      by: this.auth.user()?.name ?? 'Teacher',
    };
    const placement = this.mode() === 'placement';
    const moved = levelIndex(level) - levelIndex(l.level);
    const change = moved > 0 ? `moves up to ${level}` : moved < 0 ? `moves back to ${level}` : `stays at ${level}`;
    let saved: Assessment | undefined;
    await this.processing.run({
      title: 'Saving the assessment',
      detail: l.name,
      from: event,
      steps: [
        {
          label: placement ? 'Placing the reading level' : 'Scoring the reading',
          detail: placement
            ? `${level} level · ${ROUND_NAME[this.round()]}`
            : `${this.wcpm()} words correct a minute · ${this.accuracy()}% correct`,
        },
        {
          label: apiMode ? 'Saving to the Pocket Lessons server' : 'Saving in this browser',
          run: () => {
            saved ??= placement
              ? this.data.addAssessment({
                  ...base,
                  type: 'placement',
                  language: this.lang(),
                  card: this.cardNo(),
                  round: this.round(),
                  marks: {
                    story: this.storyRead(),
                    questions: this.questionsRight(),
                    paragraph: this.paragraphRead(),
                    words: [...this.wordsRead()].sort((a, b) => a - b),
                    letters: [...this.lettersRead()].sort((a, b) => a - b),
                  },
                })
              : this.data.addAssessment({
                  ...base,
                  type: 'fluency',
                  passage: this.passage(),
                  wordsTotal: this.words().length,
                  missedIndexes: [...this.missed()].sort((a, b) => a - b),
                  seconds: this.seconds(),
                  accuracy: this.accuracy(),
                  wcpm: this.wcpm(),
                });
            return this.data.flush();
          },
        },
        { label: `Updating ${l.name.split(' ')[0]}'s reading level`, detail: change.charAt(0).toUpperCase() + change.slice(1) },
        ...(placement && apiMode ? [{ label: `Filling ${ROUND_NAME[this.round()]} on the TaRL tracker`, detail: `${l.name}’s row on the class’s tracker` }] : []),
      ],
      done: { title: 'Assessment saved', detail: `${l.name} ${change}` },
    });
    if (saved) this.saved.set(saved);
  }

  /** Saving the numeracy test on the server, which fills the round on the child's TaRL Numeracy tracker. */
  async saveNumeracy(event?: Event): Promise<void> {
    const l = this.learner();
    const level = this.numLevel();
    const card = this.numCard();
    if (!l || !level || !card) return;
    const round = this.round();
    const label = `${card.lang === 'fil' ? 'Pagbilang' : 'Numeracy'} card ${card.no}`;
    let filled: { tracker: string; cls: string }[] | undefined;
    await this.processing.run({
      title: 'Saving the TaRL Numeracy Assessment',
      detail: l.name,
      from: event,
      steps: [
        { label: 'Recording the numeracy level', detail: `${level} · ${ROUND_NAME[round]}` },
        {
          label: 'Saving to the Pocket Lessons server',
          run: async () => {
            filled ??= (
              await api.put<{ filled: { tracker: string; cls: string }[] }>(`/numeracy-checks/${uid('num')}`, {
                learnerId: l.id,
                date: new Date().toISOString(),
                language: card.lang,
                card: card.no,
                round,
                level,
                marks: {
                  oneDigit: [...this.oneRead()].sort((a, b) => a - b),
                  twoDigit: [...this.twoRead()].sort((a, b) => a - b),
                  subtraction: this.subRight(),
                  division: this.divRight(),
                  problems: this.probRight(),
                },
                note: this.note.trim(),
                by: this.auth.user()?.name ?? 'Teacher',
              })
            ).filled;
          },
        },
        { label: `Filling ${ROUND_NAME[round]} on the TaRL Numeracy tracker`, detail: `${l.name}’s row on the class’s tracker` },
      ],
      done: { title: 'Assessment saved', detail: `${l.name}: ${level}` },
    });
    if (filled) this.numSaved.set({ level, round, card: label, filled });
  }

  checkAnother(): void {
    this.learnerId.set('');
    this.resetAll();
    this.loadRegister();
  }

  direction(a: Assessment): 'up' | 'down' | 'same' {
    if (!a.previousLevel) return 'same';
    const d = levelIndex(a.level) - levelIndex(a.previousLevel);
    return d > 0 ? 'up' : d < 0 ? 'down' : 'same';
  }

  /** "Filipino card 2", for a check on AHA's cards. */
  cardLabel(a: Assessment): string {
    const name = this.aha()?.languages.find((l) => l.key === a.language)?.name ?? a.language;
    return a.card ? `${name} card ${a.card}` : '';
  }

  private resetAll(): void {
    clearInterval(this.timer);
    this.clearMarks();
    // A timed reading starts at the child's level; a check on AHA's card has no level until the teacher picks it.
    this.resultLevel.set(this.mode() === 'fluency' && this.learner() ? this.learner()!.level : '');
    this.missed.set(new Set());
    this.phase.set('ready');
    this.seconds.set(0);
    this.note = '';
    this.saved.set(null);
    this.numSaved.set(null);
    this.numLevel.set('');
    this.alpMarks.set(emptyMarks());
    this.alpSaved.set(null);
  }
}

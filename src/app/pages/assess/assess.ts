import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Confirm } from '../../core/confirm';
import { DataService } from '../../core/data.service';
import { AssessRegister, localRegister, roundProgress } from '../../core/dashboard';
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
import { ApiError, api, apiMode } from '../../core/api';
import { Edited, ToolKey, ToolName, editedAt } from '../../core/assessment-tools';
import { LADDER, LITERACY, Literacy, cellLevel, levelCell, levelIn, levelText, levelWord, levelsText, programOfCheck, programOfLanguage, stepOf } from '../../core/literacy';
import { formalName } from '../../core/admin-models';
import { Assessment, LEVELS, LEVEL_HINT, Learner, Level, NUMERACY_LEVELS, NumeracyLevel, daysSince, gradeText, levelIndex, uid } from '../../core/models';
import { ProcessError, Processing, describeError } from '../../core/processing';
import { downloadBlob } from '../../core/xlsx';
import { WaveBand } from '../../shared/wave-band';
import { WaveBg } from '../../shared/wave-bg';
import { BbpCarousel } from './bbp-carousel';
import { ToolEditor } from './tool-editor';

type Mode = 'placement' | 'fluency' | 'numeracy' | 'alpabasa';

/** The four assessments: AHA's three, then the timed reading. The icons are drawn (SVG paths). */
const MODES: { key: Mode; name: string; short: string; icon: string }[] = [
  { key: 'placement', name: 'TaRL Literacy', short: 'AHA’s reading card', icon: 'M4 5.5C6.5 4.5 9 4.5 12 6c3-1.5 5.5-1.5 8-.5V19c-2.5-1-5-1-8 .5-3-1.5-5.5-1.5-8-.5zM12 6v13.5' },
  { key: 'numeracy', name: 'TaRL Numeracy', short: 'AHA’s numeracy card', icon: 'M5 4h14v16H5zM8.5 8h3M10 6.5v3M13 8h3M8.5 15.5l3-3M11.5 15.5l-3-3M13 14h3' },
  { key: 'alpabasa', name: 'Alpabasa', short: 'Sounds, letters, words', icon: 'M4 19l4.5-13h1L14 19M5.8 14h6.4M15.5 11.5c.6-1 1.6-1.5 2.7-1.5 1.7 0 2.8 1 2.8 2.7V19M21 15.2c-.8-.4-1.8-.6-2.8-.6-1.7 0-3 .8-3 2.2s1 2.2 2.4 2.2c1.6 0 2.9-1 3.4-2.2' },
  { key: 'fluency', name: 'Timed reading', short: 'A lesson, read aloud', icon: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M10 2.5h4' },
];

/**
 * The trackers an assessment fills (14 Dec), in the order of AHA's ACADS folder, and the assessment each takes; with the
 * register's column of it. TaRL Literacy has two: Pagbasa (its Filipino and Cebuano cards) and Reading (its English ones).
 */
type ListType = 'tarl-pagbasa' | 'tarl-reading' | 'tarl-numeracy' | 'alpabasa';
type AhaMode = 'placement' | 'numeracy' | 'alpabasa';
type RegKey = 'pagbasa' | 'reading' | 'numeracy' | 'alpabasa';
const LIST_TYPES: { type: ListType; name: string; mode: AhaMode; key: RegKey }[] = [
  { type: 'tarl-pagbasa', name: 'TaRL Pagbasa', mode: 'placement', key: 'pagbasa' },
  { type: 'tarl-reading', name: 'TaRL Reading', mode: 'placement', key: 'reading' },
  { type: 'tarl-numeracy', name: 'TaRL Numeracy', mode: 'numeracy', key: 'numeracy' },
  { type: 'alpabasa', name: 'Alpabasa', mode: 'alpabasa', key: 'alpabasa' },
];
const modeOf = (t: ListType): AhaMode => LIST_TYPES.find((x) => x.type === t)?.mode ?? 'placement';

/** GET /trackers/assessable: the tracker lists of this school year, each row with its level in each round. */
interface ListRow {
  /** The row's place on its class sheet (from 0). */
  i: number;
  sur: string;
  first: string;
  mi?: string;
  /** The child in Students; null: not in Students yet. */
  lid: string | null;
  /** How the row left the class (dropped, withdrawn, inactive); null while it is in it. */
  out: string | null;
  bl?: string;
  ml?: string;
  el?: string;
}
interface ListSheet {
  key: string;
  name: string;
  linked: boolean;
  rows: ListRow[];
}
interface ListTracker {
  id: string;
  type: ListType;
  program: string;
  title: string;
  ownerName: string;
  updatedAt: string;
  rounds: Round[];
  sheets: ListSheet[];
}
interface Assessable {
  schoolYear: string | null;
  trackers: ListTracker[];
}

/** The tracker row the assessment open now goes into (assessed from a tracker's list), with its levels when opened. */
interface Target {
  trackerId: string;
  title: string;
  type: ListType;
  sheet: string;
  sheetName: string;
  row: number;
  sur: string;
  first: string;
  mi: string;
  lid: string | null;
  levels: Partial<Record<Round, string>>;
}
/** Where a check's level went: the tracker and its class sheet. */
type Filled = { tracker: string; cls: string };
/** PUT /assessments/:id: the check, where its level went, and the child with the levels they have now. */
type CardSaved = Assessment & { filled: Filled[]; learner?: Learner };

/** A tracker row's name as AHA's trackers and the server write it: "Santos, Ana B.". */
const rowName = (r: { sur: string; first: string; mi?: string }): string => {
  const mi = (r.mi ?? '').trim().replace(/\.$/, '');
  const given = [r.first.trim(), mi ? `${mi}.` : ''].filter(Boolean).join(' ');
  return [r.sur.trim(), given].filter(Boolean).join(', ');
};
/** A round's value that is a result: not empty, "No Assessment" or "Dropped". */
const isLevel = (v: string | null | undefined): v is string => !!v && v !== 'No Assessment' && v !== 'Dropped';
/** The level a category puts on the Alpabasa tracker (AHA's tracker writes "Reading-Ready"). */
const alpTrackerLevel = (c: string) => (c === 'Reading-ready Learner' ? 'Reading-Ready Learner' : c);
const OUT_NAME: Record<string, string> = { dropped: 'Dropped', withdrawn: 'Withdrawn', inactive: 'Inactive' };

/**
 * The reading-level check reads from AHA's TaRL Literacy cards (Plan 05, step 8): the teacher picks Filipino, Cebuano
 * or English and card 1, 2 or 3, the child reads, and the teacher marks what the child read: the short story, the two
 * questions about it, the paragraph, and each word and letter. AHA gave no pass marks, so the teacher picks the level
 * the child reached. A check for a round fills that round on the child's TaRL tracker (on the server). The card's
 * language says the program (Plan 14, step 6): an English card gives a Reading level, the other two a Pagbasa level.
 *
 * The numeracy test (Plan 05, step 7) works the same way on AHA's TaRL Numeracy cards (Filipino or English): the
 * teacher marks the numbers read and the sums answered right, picks the numeracy level, and the server fills the
 * round on the child's TaRL Numeracy tracker. It is saved apart from the reading checks.
 *
 * The Alpabasa test (Plan 05, step 5) has the items, order and scoring of AHA's Center-based Alpabasa Assessment
 * Tracker: the teacher marks each sound item 1 or 0, each letter 2 / 1n / 1s / 0 and each word 1 or 0; the totals, %,
 * category and competencies follow the file's formulas. The category fills that round on the child's Alpabasa tracker,
 * and the center's tests download as AHA's own file.
 *
 * A tracker's list (14 Dec): the register can list one TaRL or Alpabasa tracker instead of every child, its rows
 * against the tracker's rounds, names not in Students yet included. Assessing a row (here, or from the tracker page's
 * round cell) fills that row and round only, and asks before it replaces a level the row has.
 *
 * Teachers edit the cards and the items (Plan 14, steps 9 and 10; AHA's answer of 16 Dec): "Edit" beside the card, or
 * "Edit the tools" from the register (tool-editor.ts). The page shows the card in use at the center, and a test says
 * which version of it it was given on, as its marks are places on that card.
 */
@Component({
  selector: 'pl-assess',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, WaveBand, WaveBg, BbpCarousel, ToolEditor],
  host: { '(window:beforeunload)': 'unload($event)' },
  templateUrl: './assess.html',
  styleUrl: './assess.scss',
})
export class Assess {
  readonly data = inject(DataService);
  private readonly auth = inject(AuthService);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly carousel = viewChild(BbpCarousel);
  private readonly editor = viewChild(ToolEditor);

  readonly modes = MODES;
  readonly modeInfo = computed(() => MODES.find((m) => m.key === this.mode())!);
  /** The round the assessment open now is for ("Baseline"), or nothing for a timed reading. */
  readonly roundLabel = computed(() =>
    this.mode() === 'alpabasa' ? ALP_ROUND_NAME[this.alpRound()] : this.mode() === 'fluency' ? '' : ROUND_NAME[this.round()],
  );
  /** The top bar's second line: the school year and the round (or the tracker) on the register; who, which and which round when assessing. */
  readonly subtitle = computed(() => {
    const w = this.who();
    if (w) return [w.name, `${this.modeInfo().name}${this.mode() === 'fluency' ? '' : ' Assessment'}`, this.roundLabel()].filter(Boolean).join(' · ');
    const y = this.register()?.schoolYear ?? this.assessable()?.schoolYear;
    const t = this.list();
    return `${y ? `A.Y. ${y.replace(/^A\.Y\.\s*/, '')} · ` : ''}${t ? t.title || t.program : `${ROUND_NAME[this.regRound()]} round`}`;
  });

  // ---------- The register: every child, AHA's three assessments, the round's results ----------
  readonly register = signal<AssessRegister | null>(null);
  readonly registerProblem = signal('');
  readonly regRound = signal<Round>(roundNow());
  /** '' every class, 'mine' the teacher's own classes, else a class's ID. */
  readonly regClass = signal('');
  readonly findText = signal('');
  readonly onlyDue = signal(false);
  readonly regCols = LIST_TYPES;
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
        const res: Record<RegKey, { level: string; date: string } | null> = {
          pagbasa: reg?.pagbasa[l.id]?.[round] ?? null,
          reading: reg?.reading[l.id]?.[round] ?? null,
          numeracy: reg?.numeracy[l.id]?.[round] ?? null,
          alpabasa: round === 'ml' ? null : (reg?.alpabasa[l.id]?.[round] ?? null),
        };
        // TaRL Literacy is one assessment: done with a level in Pagbasa or in Reading.
        const due = !(res.pagbasa || res.reading) || !res.numeracy || (round !== 'ml' && !res.alpabasa);
        return { l, full: formalName(l), classes, res, due };
      })
      .filter((r) => !q || r.full.toLowerCase().includes(q) || `${r.l.name} ${r.l.surname ?? ''}`.toLowerCase().includes(q))
      .filter((r) => !cls || (cls === 'mine' ? r.classes.some((c) => mine.has(c.id)) : r.classes.some((c) => c.id === cls)))
      .filter((r) => !this.onlyDue() || r.due)
      .sort((a, b) => a.full.localeCompare(b.full));
  });
  /** How many children of the filter have each assessment for the round (the same count as on the dashboard). */
  readonly regStats = computed(() =>
    roundProgress(
      this.regRows().map((r) => r.l),
      this.register(),
      this.regRound(),
    ).map((a) => ({ ...a, icon: MODES.find((m) => m.key === (a.key === 'literacy' ? 'placement' : a.key))!.icon })),
  );
  /** "12 Dec", beside a result. */
  readonly shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-PH', { day: 'numeric', month: 'short' });
  /** The tone of a result: AHA's top levels green, the first ones amber (the Alpabasa tracker writes "Reading-Ready"). */
  resultTone(mode: Mode, level: string | undefined): 'top' | 'mid' | 'low' {
    const v = level ?? '';
    // A Reading level on a Pagbasa tracker: past Pagbasa's last level.
    if (v.startsWith('Reading - ')) return 'top';
    if (mode === 'alpabasa') {
      const c = v.toLowerCase();
      return c === 'reading-ready learner' ? 'top' : c === 'exploring learner' ? 'mid' : 'low';
    }
    const list: readonly string[] = mode === 'numeracy' ? NUMERACY_LEVELS : LEVELS;
    const i = list.indexOf(v);
    return i < 0 ? 'mid' : i >= list.length - 2 ? 'top' : i >= 2 ? 'mid' : 'low';
  }

  // ---------- A tracker's list (14 Dec): one TaRL or Alpabasa tracker's rows, names not in Students yet included ----------
  readonly assessable = signal<Assessable | null>(null);
  readonly listProblem = signal('');
  /** '' every child (the register), else the ID of the tracker whose rows are listed. */
  readonly regList = signal('');
  /** '' every class sheet of the tracker, else one sheet's key. */
  readonly regSheet = signal('');
  readonly isLevel = isLevel;
  /** The List picker: the trackers by type, in the order of AHA's ACADS folder. */
  readonly listGroups = computed(() => {
    const all = this.assessable()?.trackers ?? [];
    return LIST_TYPES.map((g) => ({ ...g, trackers: all.filter((t) => t.type === g.type) })).filter((g) => g.trackers.length);
  });
  readonly list = computed(() => this.assessable()?.trackers.find((t) => t.id === this.regList()) ?? null);
  /** The assessment the listed tracker takes. */
  readonly listMode = computed<AhaMode>(() => {
    const t = this.list();
    return t ? modeOf(t.type) : 'placement';
  });
  /** How many names the tracker has, in all its class sheets. */
  readonly listTotal = computed(() => this.list()?.sheets.reduce((n, s) => n + s.rows.length, 0) ?? 0);
  /** The tracker's rows in the tracker's order: the child each is (if any), and whether a round is still to assess. */
  readonly listRows = computed(() => {
    const t = this.list();
    if (!t) return [];
    const q = this.findText().trim().toLowerCase();
    const sheet = this.regSheet();
    return t.sheets
      .filter((s) => !sheet || s.key === sheet)
      .flatMap((s) =>
        s.rows.map((r) => ({
          key: `${s.key}:${r.i}`,
          s,
          r,
          name: rowName(r),
          kid: r.lid ? this.data.learner(r.lid) : undefined,
          due: !r.out && t.rounds.some((k) => !isLevel(r[k]) && r[k] !== 'Dropped'),
        })),
      )
      .filter((x) => !q || x.name.toLowerCase().includes(q) || `${x.r.first} ${x.r.sur}`.toLowerCase().includes(q))
      .filter((x) => !this.onlyDue() || x.due);
  });
  /** For each of the tracker's rounds: how many names shown (still in the class, not Dropped) have a level. */
  readonly listStats = computed(() => {
    const t = this.list();
    if (!t) return [];
    const icon = MODES.find((m) => m.key === modeOf(t.type))?.icon ?? '';
    const rows = this.listRows().filter((x) => !x.r.out);
    return t.rounds.map((k) => {
      const live = rows.filter((x) => x.r[k] !== 'Dropped');
      const done = live.filter((x) => isLevel(x.r[k])).length;
      return { key: k, name: ROUND_NAME[k], icon, done, total: live.length, pct: live.length ? Math.round((done / live.length) * 100) : 0 };
    });
  });
  /** "24 names · 2 class sheets · 3 not in Students yet", under the tracker's title. */
  readonly listCount = computed(() => {
    const t = this.list();
    if (!t) return '';
    const names = this.listTotal();
    const notIn = t.sheets.reduce((n, s) => n + s.rows.filter((r) => !r.lid && !r.out).length, 0);
    const sheets = t.sheets.length;
    return [`${names} ${names === 1 ? 'name' : 'names'}`, `${sheets} class ${sheets === 1 ? 'sheet' : 'sheets'}`, notIn ? `${notIn} not in Students yet` : '']
      .filter(Boolean)
      .join(' · ');
  });
  readonly outName = (out: string) => OUT_NAME[out] ?? 'Left';

  /** The tracker row the assessment open now fills (assessed from a tracker's list); null: the child's own trackers. */
  readonly target = signal<Target | null>(null);
  /** Opened from the tracker page's "Assess…": the way back leads there. */
  readonly fromTracker = signal(false);
  /** An assessment is open: a child's, or a tracker row's (a row not in Students yet has no child). */
  readonly assessing = computed(() => !!this.learner() || !!this.target());
  /** Who is assessed: the child, or the name on the tracker row. */
  readonly who = computed(() => {
    const l = this.learner();
    if (l) return { name: formalName(l), sub: `${gradeText(l.grade)} · ${levelsText(l)}` };
    const t = this.target();
    return t ? { name: rowName(t), sub: t.lid ? t.sheetName : `Not in Students yet · ${t.sheetName}` } : null;
  });
  /**
   * AHA's card languages: a TaRL Reading row reads the English card, a TaRL Pagbasa row the Filipino or Cebuano one, and
   * at Midline and Endline the English one too, for a child who moved on to Reading.
   */
  readonly langs = computed(() => {
    const all = this.aha()?.languages ?? [];
    const type = this.target()?.type;
    return type === 'tarl-reading' ? all.filter((l) => l.key === 'en') : type === 'tarl-pagbasa' && this.round() === 'bl' ? all.filter((l) => l.key !== 'en') : all;
  });
  /** The English card on a TaRL Pagbasa row: its Reading level has no place at Baseline. */
  readonly noBaseline = computed(() => this.target()?.type === 'tarl-pagbasa' && this.lang() === 'en');

  /** The program of the level to record: the card's language says it; in a timed reading, the level picked. */
  readonly program = computed<Literacy>(() => (this.mode() === 'fluency' ? this.timedProgram() : programOfLanguage(this.lang())));
  private readonly timedProgram = signal<Literacy>('Pagbasa');
  readonly levelWord = levelWord;
  readonly levelsText = levelsText;
  readonly gradeText = gradeText;
  readonly full = formalName;

  /** A level as the tracker shows it: AHA's Filipino names on a TaRL Pagbasa tracker (the saved value stays English), and "Reading – Letter" for a child who moved on. */
  shown(v: string | null | undefined): string {
    if (!v) return '';
    const type = this.target()?.type ?? this.list()?.type ?? '';
    const p = cellLevel(type, v);
    return p && type === 'tarl-pagbasa' ? (p.program === 'Reading' ? levelText(p.program, p.level) : levelWord(p.program, p.level)) : v;
  }
  /** A result in the register: the column says the program, the level is AHA's name of it there. */
  inColumn(key: RegKey, level: string): string {
    return key === 'pagbasa' ? levelWord('Pagbasa', level) : level;
  }

  /** Query params: ?learner=<id>&mode=fluency */
  readonly learnerParam = input<string>('', { alias: 'learner' });
  readonly modeParam = input<string>('', { alias: 'mode' });
  /** From the tracker page's round cell: ?tracker=<id>&sheet=<key>&row=<n>&round=bl&from=tracker */
  readonly trackerParam = input<string>('', { alias: 'tracker' });
  readonly sheetParam = input<string>('', { alias: 'sheet' });
  readonly rowParam = input<string>('', { alias: 'row' });
  readonly roundParam = input<string>('', { alias: 'round' });
  readonly fromParam = input<string>('', { alias: 'from' });
  /** The tracker address already opened (each is opened once). */
  private openedFrom = '';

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
  readonly questionsRight = signal<boolean[]>([]);
  readonly paragraphRead = signal(false);
  readonly wordsRead = signal<Set<number>>(new Set());
  readonly lettersRead = signal<Set<number>>(new Set());
  /** "Story read · 1 of 2 questions right · …", beside the level pick. */
  readonly marksSummary = computed(() => {
    const q = this.questionsRight().filter(Boolean).length;
    return [
      this.storyRead() ? 'Story read' : 'Story not read',
      `${q} of ${this.card()?.questions.length ?? 0} questions right`,
      this.paragraphRead() ? 'Paragraph read' : 'Paragraph not read',
      `${this.wordsRead().size} of ${this.card()?.words.length ?? 0} words`,
      `${this.lettersRead().size} of ${this.card()?.letters.length ?? 0} letters`,
    ].join(' · ');
  });

  /**
   * AHA's card, part by part, one card at a time (swipe, the arrows, the keys or the steps above): the story with its
   * questions (AHA prints them under the story), the paragraph, the words and the letters.
   */
  readonly litPart = signal(0);
  readonly litParts = computed(() => {
    const h = this.heads();
    const c = this.card();
    const q = this.questionsRight().filter(Boolean).length;
    const story = this.storyRead() || q > 0;
    return [
      { key: 'story', title: h?.story ?? 'Story', marked: story, status: story ? `${this.storyRead() ? 'Read' : 'Not read'} · ${q} of ${c?.questions.length ?? 0} right` : 'Not marked yet' },
      { key: 'paragraph', title: h?.paragraph ?? 'Paragraph', marked: this.paragraphRead(), status: this.paragraphRead() ? 'Read' : 'Not marked yet' },
      { key: 'words', title: h?.words ?? 'Words', marked: this.wordsRead().size > 0, status: `${this.wordsRead().size} of ${c?.words.length ?? 0} read` },
      { key: 'letters', title: h?.letters ?? 'Letters', marked: this.lettersRead().size > 0, status: `${this.lettersRead().size} of ${c?.letters.length ?? 0} read` },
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
  readonly subRight = signal<boolean[]>([]);
  readonly divRight = signal<boolean[]>([]);
  readonly probRight = signal<boolean[]>([]);
  readonly numLevel = signal<NumeracyLevel | ''>('');
  readonly numSaved = signal<{ level: NumeracyLevel; round: Round; card: string; filled: { tracker: string; cls: string }[] } | null>(null);
  readonly numSummary = computed(() => {
    const c = this.numCard();
    return [
      `${this.oneRead().size} of ${c?.oneDigit.length ?? 0} one-digit numbers`,
      `${this.twoRead().size} of ${c?.twoDigit.length ?? 0} two-digit numbers`,
      `${this.subRight().filter(Boolean).length} of ${c?.subtraction.length ?? 0} subtractions`,
      `${this.divRight().filter(Boolean).length} of ${c?.division.length ?? 0} divisions`,
      `${this.probRight().filter(Boolean).length} of ${c?.problems.length ?? 0} word problems`,
    ].join(' · ');
  });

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
  /** Where a reading check of a tracker row went (the server says). */
  readonly savedFilled = signal<Filled[] | null>(null);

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
        else this.findText.set(formalName(l));
      });
    });
    // From the tracker page: once the lists are here, the tracker's list and the row's assessment for the round.
    effect(() => {
      const id = this.trackerParam();
      const lists = this.assessable();
      if (id && lists) untracked(() => this.openFromTracker(id, lists));
    });
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
    this.loadRegister();
    this.loadLists();
    if (apiMode) {
      for (const tool of ['literacy', 'numeracy', 'alpabasa'] as const) void this.loadTool(tool);
      this.loadAlpSummary();
    } else {
      this.ahaProblem.set('AHA’s reading cards come from the Pocket Lessons server. Open the portal signed in to the server.');
      this.numProblem.set('AHA’s numeracy cards come from the Pocket Lessons server. Open the portal signed in to the server.');
      this.alpProblem.set('AHA’s Alpabasa Assessment comes from the Pocket Lessons server. Open the portal signed in to the server.');
    }
  }

  daysSince = daysSince;

  /** The cards (or items) in use at the center: AHA's, with the center's own edits in them. */
  private loadTool(tool: ToolName): Promise<void> {
    const again = 'Check your connection and open this page again.';
    if (tool === 'literacy')
      return api.get<AhaCards>('/assessments/cards').then(
        (c) => this.aha.set(c),
        () => this.ahaProblem.set(`AHA’s reading cards could not be loaded. ${again}`),
      );
    if (tool === 'numeracy')
      return api.get<NumCards>('/numeracy-checks/cards').then(
        (c) => this.num.set(c),
        () => this.numProblem.set(`AHA’s numeracy cards could not be loaded. ${again}`),
      );
    return api.get<AlpItems>('/alpabasa-tests/items').then(
      (c) => this.alp.set(c),
      () => this.alpProblem.set(`AHA’s Alpabasa Assessment could not be loaded. ${again}`),
    );
  }

  // ---------- Editing AHA's tools (Plan 14, steps 9 and 10) ----------

  /** The editor open now: the card it starts with, and whether it closes after one save (opened in an assessment). */
  readonly toolEdit = signal<{ start: ToolKey; once: boolean } | null>(null);
  /** Teachers and the Center Lead edit the tools, with the server there to keep the versions. */
  readonly canEditTools = computed(() => apiMode && this.auth.user()?.role !== 'M&E Officer');

  editTools(): void {
    this.toolEdit.set({ start: { tool: 'literacy', lang: this.lang(), card: this.cardNo() }, once: false });
  }

  /** "Edit" beside the card of the assessment open now. Its marks are places on the card, so a saved edit clears them. */
  async editCard(): Promise<void> {
    if (this.dirty()) {
      const ok = await this.confirm.ask({
        title: 'Edit it in the middle of this assessment?',
        detail: `The marks for ${this.who()?.name ?? 'this child'} are not saved yet. They are cleared when you save your edit.`,
        action: 'Edit it now',
        tone: 'go',
        icon: 'alert',
      });
      if (!ok) return;
    }
    const m = this.mode();
    this.toolEdit.set({
      start: m === 'numeracy' ? { tool: 'numeracy', lang: this.numLang(), card: this.cardNo() } : m === 'alpabasa' ? { tool: 'alpabasa', lang: 'fil', card: 1 } : { tool: 'literacy', lang: this.lang(), card: this.cardNo() },
      once: true,
    });
  }

  /** A card was edited: the page shows it as it is now, and the assessment open starts on it. */
  async toolSaved(k: ToolKey): Promise<void> {
    if (this.assessing()) {
      this.clearMarks();
      this.alpMarks.set(emptyMarks());
      this.resultLevel.set('');
      this.numLevel.set('');
    }
    await this.loadTool(k.tool);
  }

  /** Under a card: from AHA's tools, or who edited it here and when. */
  sourceLine(edited: Edited | null | undefined, aha: string): string {
    return edited ? `Edited by ${edited.by} on ${editedAt(edited.at)}. AHA’s original is kept.` : aha;
  }

  /** Marks given and not saved yet: changing the child or the assessment, or leaving, asks first. */
  readonly dirty = computed(() => {
    if (!this.assessing() || this.saved() || this.numSaved() || this.alpSaved()) return false;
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
      detail: `The marks for ${this.who()?.name ?? 'this child'} are not saved yet. They will be lost.`,
      action,
      tone: 'danger',
      icon: 'alert',
    });
  }

  async canLeave(): Promise<boolean> {
    return (await (this.editor()?.mayLeave() ?? true)) && this.askDrop('Leave without saving');
  }

  unload(e: BeforeUnloadEvent): void {
    if (this.dirty() || this.editor()?.dirty()) e.preventDefault();
  }

  /** The register's results for the school year (from the server; in the browser-only demo, the reading checks kept here). */
  loadRegister(): void {
    if (!apiMode) {
      this.register.set(localRegister(this.data.assessments()));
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

  /** The tracker lists the register can show (from the server; the browser-only demo has none). */
  loadLists(): void {
    if (!apiMode) return;
    api.get<Assessable>('/trackers/assessable').then(
      (a) => {
        this.assessable.set(a);
        this.listProblem.set('');
        // The list shown went to the Trash meanwhile: back to every child.
        if (this.regList() && !a.trackers.some((t) => t.id === this.regList())) this.pickList('');
      },
      () => this.listProblem.set('The tracker lists could not be loaded. Check your connection and open this page again.'),
    );
  }

  /** The List picker: every child, or one tracker's rows. */
  pickList(id: string): void {
    this.regList.set(id);
    this.regSheet.set('');
  }

  /** The tracker page's "Assess…" on a round cell: the tracker's list, and that row's assessment open for the round. */
  private openFromTracker(id: string, lists: Assessable): void {
    const sheet = this.sheetParam() ?? '';
    const at = Number(this.rowParam());
    const want = this.roundParam() ?? '';
    const key = [id, sheet, at, want].join('|');
    if (key === this.openedFrom) return;
    this.openedFrom = key;
    this.fromTracker.set(this.fromParam() === 'tracker');
    // The row's name comes outside the address: the list may have changed places since (Plan 14, step 4).
    const name = (history.state as { rowName?: { sur: string; first: string } } | null)?.rowName;
    // The address is used once: reloading the page opens the register.
    void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    const t = lists.trackers.find((x) => x.id === id);
    if (!t) {
      this.listProblem.set('That tracker is not among your lists: it may be in the Trash, or of another school year.');
      return;
    }
    this.pickList(t.id);
    const s = t.sheets.find((x) => x.key === sheet);
    const byName = name && s ? s.rows.filter((x) => x.sur.trim() === name.sur.trim() && x.first.trim() === name.first.trim()) : [];
    const r = byName.find((x) => x.i === at) ?? (byName.length === 1 ? byName[0] : name ? undefined : s?.rows.find((x) => x.i === at));
    const round = t.rounds.find((k) => k === want);
    // A row that left, or a round marked Dropped, keeps its levels: the list shows why.
    if (s && r && round && !r.out && r[round] !== 'Dropped') this.startRow(t, s, r, round);
  }

  /** Opens a tracker's assessment for one of its rows and a round: the level goes into that row only. */
  startRow(t: ListTracker, s: ListSheet, r: ListRow, round: Round): void {
    const kid = r.lid ? this.data.learner(r.lid) : undefined;
    this.learnerId.set(kid?.id ?? '');
    this.target.set({
      trackerId: t.id,
      title: t.title || t.program,
      type: t.type,
      sheet: s.key,
      sheetName: s.name,
      row: r.i,
      sur: r.sur,
      first: r.first,
      mi: r.mi ?? '',
      lid: r.lid,
      levels: { bl: r.bl, ml: r.ml, el: r.el },
    });
    this.mode.set(modeOf(t.type));
    this.resetAll();
    this.round.set(round);
    this.alpRound.set(round === 'ml' ? alpRoundNow() : round);
    // The card of the tracker's language: English for TaRL Reading, Filipino (or Cebuano) for TaRL Pagbasa, and English
    // there too once the row has a Reading level.
    const movedOn = t.type === 'tarl-pagbasa' && round !== 'bl' && [r.ml, r.el].some((v) => !!v && cellLevel(t.type, v)?.program === 'Reading');
    if (t.type === 'tarl-reading' || movedOn) this.lang.set('en');
    else if (t.type === 'tarl-pagbasa' && this.lang() === 'en') this.lang.set('fil');
    document.querySelector('.scroll')?.scrollTo({ top: 0 });
  }

  /**
   * Opens an assessment for a child, for the register's round (Alpabasa has no Midline: it takes the usual round). The
   * register's TaRL Pagbasa and TaRL Reading columns open the card of their program.
   */
  start(id: string, m: Mode, col?: RegKey): void {
    if (col === 'reading') this.lang.set('en');
    else if (col === 'pagbasa' && this.lang() === 'en') this.lang.set('fil');
    this.target.set(null);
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

  /** Ticks an answer right (a numeracy card's subtractions, divisions or word problems). */
  toggleRight(which: 'sub' | 'div' | 'prob', i: number): void {
    const c = this.numCard();
    if (which === 'sub') this.subRight.set(this.toggled(this.subRight(), i, c?.subtraction));
    else if (which === 'div') this.divRight.set(this.toggled(this.divRight(), i, c?.division));
    else this.probRight.set(this.toggled(this.probRight(), i, c?.problems));
  }

  toggleQuestion(i: number): void {
    this.questionsRight.set(this.toggled(this.questionsRight(), i, this.card()?.questions));
  }

  /** Right or not for each question or sum on the card, with one turned over (-1: none, for the save). */
  private toggled(right: boolean[], i: number, onCard: unknown[] = []): boolean[] {
    return onCard.map((_, k) => (k === i ? !right[k] : !!right[k]));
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
    this.questionsRight.set([]);
    this.paragraphRead.set(false);
    this.wordsRead.set(new Set());
    this.lettersRead.set(new Set());
    this.oneRead.set(new Set());
    this.twoRead.set(new Set());
    this.subRight.set([]);
    this.divRight.set([]);
    this.probRight.set([]);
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

  /**
   * Saving the test on the server, which works out the scores and fills the round on the child's Alpabasa tracker (or,
   * assessed from a tracker's list, on that row only).
   */
  async saveAlpabasa(event?: Event): Promise<void> {
    const l = this.learner();
    const t = this.target();
    if ((!l && !t) || !this.alp()) return;
    const round = this.alpRound();
    const s = this.alpScore();
    const counts = s.category !== 'No Assessment';
    const replace = t ? await this.replacing(t, round, counts ? alpTrackerLevel(s.category) : undefined) : false;
    if (replace === null) return;
    const name = this.who()?.name ?? '';
    const id = uid('alp');
    const body = { date: new Date().toISOString(), round, marks: this.alpMarks(), toolVersion: this.alp()?.edited?.id ?? null, note: this.note.trim(), by: this.auth.user()?.name ?? 'Teacher' };
    type Saved = { score: AlpScore; filled: Filled[] };
    let saved: Saved | undefined;
    await this.processing.run({
      title: 'Saving the Alpabasa Assessment',
      detail: name,
      from: event,
      steps: [
        { label: 'Scoring as AHA’s file does', detail: `${pctText(s.pct)} · ${s.category} · ${ALP_ROUND_NAME[round]}` },
        {
          label: 'Saving to the Pocket Lessons server',
          run: async () => {
            saved ??= t ? await this.putRow<Saved>(`/alpabasa-tests/${id}`, body, t, round, replace) : await api.put<Saved>(`/alpabasa-tests/${id}`, { ...body, learnerId: l!.id });
          },
        },
        ...(counts ? [{ label: `Filling ${ALP_ROUND_NAME[round]} on the Alpabasa tracker`, detail: this.rowWhere(t, name) }] : []),
      ],
      done: { title: 'Assessment saved', detail: `${name}: ${s.category}` },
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
    // An English lesson is read for Reading, any other for Pagbasa: the child's level there is the one to keep or change.
    if (s) this.startTimedLevel(this.data.lesson(id)?.language === 'English' ? 'Reading' : 'Pagbasa');
  }

  /** The level to record in a timed reading starts at the child's own in the program. */
  private startTimedLevel(program: Literacy): void {
    this.timedProgram.set(program);
    this.resultLevel.set(levelIn(this.learner(), program) ?? '');
  }
  /** The levels of both programs, for a timed reading: the passage may be in either language. */
  readonly timedLevels = LITERACY.map((program) => ({ program, steps: LADDER.map((s, i) => ({ i, program: s.program, text: levelText(s.program, s.level) })).filter((s) => s.program === program) }));
  readonly timedStep = computed(() => (this.resultLevel() ? stepOf({ program: this.timedProgram(), level: this.resultLevel() }) : -1));
  pickTimedStep(i: number): void {
    this.timedProgram.set(LADDER[i].program);
    this.resultLevel.set(LADDER[i].level);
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
    if (!this.assessing()) return false;
    const m = this.mode();
    return m === 'placement' ? !!this.card() : m === 'numeracy' ? !!this.numCard() : m === 'alpabasa' ? !!this.alp() : this.phase() === 'done';
  });

  /**
   * Before a check replaces the level a tracker row has in the round: the teacher is asked. true: replace it; false:
   * nothing to replace; null: the teacher kept the level (nothing is saved).
   */
  private async replacing(t: Target, round: Round, level: string | undefined): Promise<boolean | null> {
    const has = t.levels[round];
    if (!level || !isLevel(has) || has === level) return false;
    const ok = await this.confirm.ask({
      title: `Replace ${this.shown(has)} with ${this.shown(level)}?`,
      detail: `${rowName(t)} already has ${this.shown(has)} for ${ROUND_NAME[round]} on ${t.title} · ${t.sheetName}. Saving puts ${this.shown(level)} in its place; the tracker’s history keeps the change.`,
      action: 'Replace the level',
      icon: 'alert',
    });
    return ok ? true : null;
  }

  /**
   * Saves a check of a tracker row. When the row got another level in the round meanwhile (someone saved it), the
   * server refuses (409, "replace"): the page learns the level, and the next Save asks before replacing it.
   */
  private async putRow<T>(path: string, body: object, t: Target, round: Round, replace: boolean): Promise<T> {
    try {
      return await api.put<T>(path, { ...body, target: { trackerId: t.trackerId, sheet: t.sheet, row: t.row, sur: t.sur, first: t.first, replace } });
    } catch (err) {
      const d = err instanceof ApiError && err.status === 409 ? (err.detail as { code?: unknown; current?: unknown } | undefined) : undefined;
      if (d?.code === 'replace' && typeof d.current === 'string') {
        const current = d.current;
        this.target.update((x) => (x ? { ...x, levels: { ...x.levels, [round]: current } } : x));
        throw new ProcessError(`${rowName(t)} has ${this.shown(current)} for ${ROUND_NAME[round]} on ${t.sheetName} now: it was saved in the meantime. Save again to replace it.`);
      }
      throw err;
    }
  }

  /** "Santos, Ana B.’s row on TaRL Pagbasa 2026 · Section A", for the loader. */
  private rowWhere(t: Target | null, name: string): string {
    return t ? `${name}’s row on ${t.title} · ${t.sheetName}` : `${name}’s row on the class’s tracker`;
  }

  /** Saving the check behind the loader: scored, saved, and the child's level in its program updated. */
  async save(event?: Event): Promise<void> {
    const l = this.learner();
    const level = this.resultLevel();
    const placement = this.mode() === 'placement';
    // Assessed from a tracker's list: the level goes into that row only, asking before it replaces another level.
    const row = placement ? this.target() : null;
    if (!this.canSave() || !level || (!l && !row)) return;
    const round = this.round();
    const program = this.program();
    const replace = row ? await this.replacing(row, round, levelCell(row.type, { program, level })) : false;
    if (replace === null) return;
    const name = this.who()?.name ?? '';
    const was = levelIn(l, program);
    const base = {
      date: new Date().toISOString(),
      level,
      ...(was ? { previousLevel: was } : {}),
      note: this.note.trim(),
      by: this.auth.user()?.name ?? 'Teacher',
    };
    const onCard = {
      type: 'placement' as const,
      language: this.lang(),
      card: this.cardNo(),
      round,
      toolVersion: this.card()?.edited?.id ?? null,
      marks: {
        story: this.storyRead(),
        questions: this.toggled(this.questionsRight(), -1, this.card()?.questions),
        paragraph: this.paragraphRead(),
        words: [...this.wordsRead()].sort((a, b) => a - b),
        letters: [...this.lettersRead()].sort((a, b) => a - b),
      },
    };
    const id = uid('asm');
    const text = levelText(program, level);
    const moved = was ? levelIndex(level) - levelIndex(was) : 0;
    const change = !was ? `starts at ${text}` : moved > 0 ? `moves up to ${text}` : moved < 0 ? `moves back to ${text}` : `stays at ${text}`;
    let saved: Assessment | undefined;
    let filled: Filled[] | null = null;
    await this.processing.run({
      title: 'Saving the assessment',
      detail: name,
      from: event,
      steps: [
        {
          label: placement ? `Recording the ${program} level` : 'Scoring the reading',
          detail: placement ? `${levelWord(program, level)} · ${ROUND_NAME[round]}` : `${this.wcpm()} words correct a minute · ${this.accuracy()}% correct`,
        },
        {
          label: apiMode ? 'Saving to the Pocket Lessons server' : 'Saving in this browser',
          run: async () => {
            if (placement && apiMode) {
              if (saved) return;
              // Anything still on its way first (a child just added); a change the server refused has its own message.
              await this.data.flush().catch(() => undefined);
              const { filled: where, learner, ...a } = row
                ? await this.putRow<CardSaved>(`/assessments/${id}`, { ...base, ...onCard }, row, round, replace)
                : await api.put<CardSaved>(`/assessments/${id}`, { ...base, ...onCard, learnerId: l!.id });
              filled = where;
              saved = a;
              // The check is the child's (also of a row that is a child), and their level in its program follows it.
              this.data.keepAssessment(a, learner);
              return;
            }
            saved ??= placement
              ? this.data.addAssessment({ ...base, learnerId: l!.id, ...onCard })
              : this.data.addAssessment({
                  ...base,
                  learnerId: l!.id,
                  type: 'fluency',
                  language: program === 'Reading' ? 'en' : 'fil',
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
        ...(l ? [{ label: `Updating ${l.name.split(' ')[0]}'s ${program} level`, detail: change.charAt(0).toUpperCase() + change.slice(1) }] : []),
        ...(placement && apiMode ? [{ label: `Filling ${ROUND_NAME[round]} on the ${row ? 'tracker' : `TaRL ${program} tracker`}`, detail: this.rowWhere(row, name) }] : []),
      ],
      done: { title: 'Assessment saved', detail: l ? `${l.name} ${change}` : `${name}: ${text}` },
    });
    if (saved) {
      this.saved.set(saved);
      this.savedFilled.set(filled);
    }
  }

  /** Saving the numeracy test on the server, which fills the round on the child's TaRL Numeracy tracker (or the row assessed). */
  async saveNumeracy(event?: Event): Promise<void> {
    const l = this.learner();
    const t = this.target();
    const level = this.numLevel();
    const card = this.numCard();
    if ((!l && !t) || !level || !card) return;
    const round = this.round();
    const replace = t ? await this.replacing(t, round, level) : false;
    if (replace === null) return;
    const name = this.who()?.name ?? '';
    const label = `${card.lang === 'fil' ? 'Pagbilang' : 'Numeracy'} card ${card.no}`;
    const id = uid('num');
    const body = {
      date: new Date().toISOString(),
      language: card.lang,
      card: card.no,
      round,
      level,
      toolVersion: card.edited?.id ?? null,
      marks: {
        oneDigit: [...this.oneRead()].sort((a, b) => a - b),
        twoDigit: [...this.twoRead()].sort((a, b) => a - b),
        subtraction: this.toggled(this.subRight(), -1, card.subtraction),
        division: this.toggled(this.divRight(), -1, card.division),
        problems: this.toggled(this.probRight(), -1, card.problems),
      },
      note: this.note.trim(),
      by: this.auth.user()?.name ?? 'Teacher',
    };
    let filled: Filled[] | undefined;
    await this.processing.run({
      title: 'Saving the TaRL Numeracy Assessment',
      detail: name,
      from: event,
      steps: [
        { label: 'Recording the numeracy level', detail: `${level} · ${ROUND_NAME[round]}` },
        {
          label: 'Saving to the Pocket Lessons server',
          run: async () => {
            filled ??= (
              t
                ? await this.putRow<{ filled: Filled[] }>(`/numeracy-checks/${id}`, body, t, round, replace)
                : await api.put<{ filled: Filled[] }>(`/numeracy-checks/${id}`, { ...body, learnerId: l!.id })
            ).filled;
          },
        },
        { label: `Filling ${ROUND_NAME[round]} on the TaRL Numeracy tracker`, detail: this.rowWhere(t, name) },
      ],
      done: { title: 'Assessment saved', detail: `${name}: ${level}` },
    });
    if (filled) this.numSaved.set({ level, round, card: label, filled });
  }

  checkAnother(): void {
    this.learnerId.set('');
    this.target.set(null);
    this.resetAll();
    this.loadRegister();
    this.loadLists();
  }

  direction(a: Assessment): 'up' | 'down' | 'same' {
    if (!a.previousLevel) return 'same';
    const d = levelIndex(a.level) - levelIndex(a.previousLevel);
    return d > 0 ? 'up' : d < 0 ? 'down' : 'same';
  }

  /** The saved check's program: its level is in it. */
  readonly savedProgram = computed(() => (this.saved() ? programOfCheck(this.saved()!, this.learner()) : 'Pagbasa'));

  /** "Filipino card 2", for a check on AHA's cards. */
  cardLabel(a: Assessment): string {
    const name = this.aha()?.languages.find((l) => l.key === a.language)?.name ?? a.language;
    return a.card ? `${name} card ${a.card}` : '';
  }

  private resetAll(): void {
    clearInterval(this.timer);
    this.clearMarks();
    // A timed reading starts at the child's level; a check on AHA's card has no level until the teacher picks it.
    if (this.mode() === 'fluency') this.startTimedLevel(levelIn(this.learner(), 'Reading') && !levelIn(this.learner(), 'Pagbasa') ? 'Reading' : 'Pagbasa');
    else this.resultLevel.set('');
    this.missed.set(new Set());
    this.phase.set('ready');
    this.seconds.set(0);
    this.note = '';
    this.saved.set(null);
    this.savedFilled.set(null);
    this.numSaved.set(null);
    this.numLevel.set('');
    this.alpMarks.set(emptyMarks());
    this.alpSaved.set(null);
  }
}

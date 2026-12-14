import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DataService } from '../../core/data.service';
import { AhaCard, AhaCards, AhaLang, NumCard, NumCards, NumLang, ROUND_NAME, Round, roundNow } from '../../core/aha-cards';
import { api, apiMode } from '../../core/api';
import { Assessment, LEVELS, LEVEL_HINT, Level, NUMERACY_LEVELS, NumeracyLevel, daysSince, levelIndex, uid } from '../../core/models';
import { Processing } from '../../core/processing';

type Mode = 'placement' | 'fluency' | 'numeracy';

/**
 * The reading-level check reads from AHA's TaRL Literacy cards (Plan 05, step 8): the teacher picks Filipino, Cebuano
 * or English and card 1, 2 or 3, the child reads, and the teacher marks what the child read: the short story, the two
 * questions about it, the paragraph, and each word and letter. AHA gave no pass marks, so the teacher picks the level
 * the child reached. A check for a round fills that round on the child's TaRL tracker (on the server).
 *
 * The numeracy test (Plan 05, step 7) works the same way on AHA's TaRL Numeracy cards (Filipino or English): the
 * teacher marks the numbers read and the sums answered right, picks the numeracy level, and the server fills the
 * round on the child's TaRL Numeracy tracker. It is saved apart from the reading checks.
 */
@Component({
  selector: 'pl-assess',
  imports: [FormsModule, RouterLink],
  templateUrl: './assess.html',
  styleUrl: './assess.scss',
})
export class Assess {
  readonly data = inject(DataService);
  private readonly auth = inject(AuthService);
  private readonly processing = inject(Processing);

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
        if (id && this.data.learner(id)) this.choose(id);
        if (mode === 'fluency' || mode === 'numeracy') this.mode.set(mode);
      });
    });
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
    if (apiMode) {
      api.get<AhaCards>('/assessments/cards').then(
        (c) => this.aha.set(c),
        () => this.ahaProblem.set('AHA’s reading cards could not be loaded. Check your connection and open this page again.'),
      );
      api.get<NumCards>('/numeracy-checks/cards').then(
        (c) => this.num.set(c),
        () => this.numProblem.set('AHA’s numeracy cards could not be loaded. Check your connection and open this page again.'),
      );
    } else {
      this.ahaProblem.set('AHA’s reading cards come from the Pocket Lessons server. Open the portal signed in to the server.');
      this.numProblem.set('AHA’s numeracy cards come from the Pocket Lessons server. Open the portal signed in to the server.');
    }
  }

  daysSince = daysSince;

  choose(id: string): void {
    this.learnerId.set(id);
    this.resetAll();
  }

  setMode(m: Mode): void {
    this.mode.set(m);
    this.resetAll();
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

  clearMarks(): void {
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
    return m === 'placement' ? !!this.card() : m === 'numeracy' ? !!this.numCard() : this.phase() === 'done';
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
      title: 'Saving the reading check',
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
      done: { title: 'Reading check saved', detail: `${l.name} ${change}` },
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
      title: 'Saving the numeracy test',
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
      done: { title: 'Numeracy test saved', detail: `${l.name}: ${level}` },
    });
    if (filled) this.numSaved.set({ level, round, card: label, filled });
  }

  checkAnother(): void {
    this.learnerId.set('');
    this.resetAll();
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
  }
}

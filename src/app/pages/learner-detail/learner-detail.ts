import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Confirm } from '../../core/confirm';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { fmtDate, formalName } from '../../core/admin-models';
import { NumLang, NumMarks, ROUND_NAME, Round } from '../../core/aha-cards';
import { AlpMarks, AlpRound, pctText } from '../../core/alpabasa';
import { api, apiMode } from '../../core/api';
import { teacherChecks } from '../../core/child-tasks';
import { percent, rightLine, workScore } from '../../core/class-results';
import { workPlace } from '../../core/paper';
import { DataService } from '../../core/data.service';
import { LITERACY, Move, MoveOptions, levelIn, levelText, levelWord, moveFrom, moveTo, moveWay, programOfCheck } from '../../core/literacy';
import { Assessment, GRADES, LEVELS, Learner, gradeText, levelIndex, plural } from '../../core/models';
import { TypedName } from '../../core/name-check';
import { partTimeLine } from '../../core/part-timers';
import { Processing, describeError } from '../../core/processing';
import { LineChart, LinePoint } from '../../shared/charts/line-chart';
import { FormDialog } from '../../shared/form-dialog';
import { GivenCardDialog, GivenTest } from '../../shared/given-card';
import { LevelChips } from '../../shared/level-chips';
import { MoveDialog } from '../../shared/move-dialog';
import { NameCheckBox } from '../../shared/name-check';
import { OwnWords } from '../../shared/own-words-list';
import { PaperCheck } from '../../shared/paper-check';
import { SentWorkList } from '../../shared/sent-work-list';

/** The child's tests on AHA's numeracy cards and with the Alpabasa items, as the server keeps them. */
interface NumTest {
  id: string;
  date: string;
  language: NumLang;
  card: number;
  round: Round;
  level: string;
  marks: NumMarks;
  toolVersion: string | null;
  note: string;
  by: string;
}
interface AlpTest {
  id: string;
  date: string;
  round: AlpRound;
  category: string;
  pct: number | null;
  marks: AlpMarks;
  toolVersion: string | null;
  note: string;
  by: string;
}
/** One line of "Checks": a reading check, a numeracy test or an Alpabasa test. */
interface CheckLine {
  id: string;
  date: string;
  name: string;
  round?: Round;
  /** A reading check, whose level has its program. */
  reading?: Assessment;
  level?: string;
  result: string;
  note: string;
  /** Given on one of AHA's cards: "See the card". */
  given?: GivenTest;
}

/** Learner profile with the path of each literacy program, moves, reading speed and check history (WEB-03). */
@Component({
  selector: 'pl-learner-detail',
  imports: [RouterLink, DatePipe, FormsModule, LineChart, FormDialog, GivenCardDialog, LevelChips, MoveDialog, NameCheckBox, OwnWords, PaperCheck, SentWorkList],
  template: `
    @if (learner(); as l) {
      <a routerLink="/app/learners" class="back tap-area">← All learners</a>
      <div class="page-head">
        <div class="who">
          <span class="avatar" aria-hidden="true">{{ l.name.charAt(0) }}</span>
          <div>
            <h1>{{ full(l) }}</h1>
            <p>{{ gradeText(l.grade) }} · {{ l.caregiver || 'No caregiver recorded' }}</p>
          </div>
        </div>
        <div class="row">
          <button type="button" class="btn btn-ghost" (click)="startEdit(l)">Edit</button>
          <a class="btn btn-primary" routerLink="/assessment" [queryParams]="{ learner: l.id }">Assess</a>
        </div>
      </div>

      @if (editing(); as e) {
        <pl-form-dialog #fd [title]="'Change ' + full(l)" lead="Their levels change with each TaRL Literacy Assessment and each recorded move." (closed)="editing.set(null)">
          <form (ngSubmit)="saveEdit($event)" novalidate>
            <div class="dlg-grid">
              <div class="name3 span">
                <label class="field"><span>Surname</span><input class="input" name="sn" [(ngModel)]="e.surname" (ngModelChange)="retype(e)" maxlength="80" autocomplete="off" /></label>
                <label class="field"><span>First name</span><input class="input" name="n" [(ngModel)]="e.name" (ngModelChange)="retype(e)" maxlength="60" autocomplete="off" /></label>
                <label class="field"><span>M.I.</span><input class="input" name="mi" [(ngModel)]="e.middleInitial" (ngModelChange)="retype(e)" maxlength="10" autocomplete="off" /></label>
              </div>
              @if (renamed(); as n) { <pl-name-check [name]="n" [except]="l.id" /> }
              <label class="field"><span>Grade</span>
                <select class="select" name="g" [(ngModel)]="e.grade">
                  <option [ngValue]="0">Not set yet</option>
                  @for (g of grades; track g) { <option [ngValue]="g">Grade {{ g }}</option> }
                </select>
              </label>
              <label class="field"><span>Caregiver who holds the phone</span><input class="input" name="c" [(ngModel)]="e.caregiver" maxlength="80" /></label>
            </div>
            @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
            <div class="dlg-actions">
              <button type="button" class="btn btn-danger start" (click)="remove(l, $event)">Remove learner</button>
              <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
              <button type="submit" class="btn btn-primary">Save changes</button>
            </div>
          </form>
        </pl-form-dialog>
      }

      <!-- AHA's point 6 (16 December 2026): Pagbasa and Reading are two programs, and a child keeps a level in each. -->
      <section class="card">
        <h2>Literacy levels</h2>
        @for (p of paths(); track p.program) {
          <div class="prog">
            <h3>{{ p.program }}</h3>
            @if (p.current >= 0) {
              <ol class="path">
                @for (lv of p.levels; track lv; let i = $index) {
                  <li [class.reached]="i <= p.current" [class.now]="i === p.current" [class.base]="i === p.baseline">
                    <span class="dot">{{ i + 1 }}</span>
                    <span class="lv">{{ lv }}</span>
                    @if (i === p.current) { <span class="tag now-tag">Now</span> }
                    @if (i === p.baseline && p.baseline !== p.current) { <span class="tag">Baseline</span> }
                  </li>
                }
              </ol>
            } @else {
              <p class="small muted">Not assessed yet. {{ p.program === 'Reading' ? 'The English card' : 'The Filipino or Cebuano card' }} of the TaRL Literacy Assessment sets it.</p>
            }
          </div>
        }
      </section>

      <!-- Up a level, or to another program (Plan 14, step 8; AHA's point 7). -->
      <section class="card" id="moves">
        <div class="card-top">
          <h2>Moves</h2>
          <button type="button" class="btn btn-ghost btn-sm" (click)="openMove()">Record a move</button>
        </div>
        @if (moveError()) { <p class="dlg-error" role="alert">{{ moveError() }}</p> }
        @if (moves().length) {
          <ul class="moves">
            @for (m of moves(); track m.id) {
              <li>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="arrow(m)" /></svg>
                <div>
                  <strong>{{ moveFrom(m) }} <span class="muted" aria-hidden="true">→</span><span class="sr">to</span> {{ moveTo(m) }}</strong>
                  <span class="small muted">{{ m.date | date: 'd MMM y' }}{{ m.by ? ' · by ' + m.by : '' }}</span>
                  @if (m.note) { <span class="small">{{ m.note }}</span> }
                </div>
                @if (m.canRemove) { <button type="button" class="btn btn-ghost btn-sm" (click)="takeBack(m)" [disabled]="taking()">Take back</button> }
              </li>
            }
          </ul>
        } @else {
          <div class="empty">No moves yet. Record one when {{ l.name.split(' ')[0] }} moves up a level or to another program.</div>
        }
      </section>
      @if (moving(); as m) {
        <pl-move-dialog [who]="{ learnerId: l.id }" [options]="m" (closed)="moving.set(null)" />
      }

      <section class="card">
        <pl-line-chart
          title="Reading speed"
          [caption]="speedCaption()"
          [points]="speed()"
          unit="wcpm"
          valueName="Words correct per minute"
          period="Timed reading"
          [height]="190"
          empty="No timed readings yet. A one-minute timed reading starts this line."
        />
      </section>

      <section class="card" id="finished">
        <h2>Finished lessons</h2>
        @if (phoneLessons().length) {
          <!-- Work on paper, once checked, counts beside work on the phone (Plan 11, AHA's answer to Q27). -->
          <div class="progress">
            <div class="p-box">
              <span class="p-label">On the phone</span>
              <strong>{{ pct(score().phone) }}</strong>
              <span class="small muted">{{ rightLine(score().phone) ? rightLine(score().phone) + ' on the first try' : 'No answers yet' }}</span>
              <span class="p-bar" aria-hidden="true"><span [style.width.%]="percent(score().phone) ?? 0"></span></span>
            </div>
            <div class="p-box">
              <span class="p-label">On paper</span>
              <strong>{{ pct(score().paper) }}</strong>
              <span class="small muted">{{ paperSub() }}</span>
              <span class="p-bar paper-bar" aria-hidden="true"><span [style.width.%]="percent(score().paper) ?? 0"></span></span>
            </div>
          </div>
          <div class="table-scroll">
          <table class="table stack-xs">
            <thead><tr><th>Finished</th><th>Lesson</th><th>On the phone</th><th>On paper</th><th class="hide-xs">Time</th></tr></thead>
            <tbody>
              @for (r of phoneLessons(); track r.id) {
                <tr>
                  <td>{{ r.completedAt | date: 'd MMM y, h:mm a' }}</td>
                  <td>
                    {{ r.title }}@if (r.version > 1) { <span class="small muted"> · v{{ r.version }}</span> }
                    <!-- Parts with a timer: the time the child took, and whether in time. -->
                    @for (t of r.timed; track $index) { <span class="timed small" [class.late]="t.late">{{ t.line }}</span> }
                    <!-- Activities done on paper: the teacher records how many were right after checking the paper. -->
                    @for (w of r.paper; track w.page) {
                      <span class="paper small">
                        <span>📝 {{ w.title || 'Activity' }} · {{ workPlace(w) }}</span>
                        @if (w.own; as own) { <pl-own-words class="own" [own]="own" /> }
                        <!-- How the child feels, what they can do and what they said aloud are theirs: nothing to check. -->
                        @if (teacherChecks(w.kind)) { <pl-paper-check [resultId]="r.id" [page]="w.page" [items]="w.items" [checked]="w.checked" [activity]="w.title" /> }
                      </span>
                    }
                  </td>
                  <td class="small" data-label="On the phone">{{ rightLine(r.score.phone) || '—' }}</td>
                  <td class="small" data-label="On paper">{{ rightLine(r.score.paper) || (r.score.toCheck ? '' : '—') }}@if (r.score.toCheck) { <span class="pill pill-sun">{{ r.score.toCheck }} to check</span> }</td>
                  <td class="small muted hide-xs">{{ r.minutes }}</td>
                </tr>
              }
            </tbody>
          </table>
          </div>
        } @else {
          <div class="empty">Nothing yet. Lessons this child finishes on the family phone show here after the phone's next check-in.</div>
        }
      </section>

      @if (sent().length) {
        <section class="card">
          <h2>From the parent</h2>
          <pl-sent-work-list [items]="sent()" [child]="false" />
        </section>
      }

      <section class="card">
        <h2>Checks</h2>
        @if (checks().length) {
          <div class="table-scroll">
          <table class="table stack-xs">
            <thead><tr><th>Date</th><th>Check</th><th>Level</th><th>Result</th><th class="hide-xs">Note</th></tr></thead>
            <tbody>
              @for (c of checks(); track c.id) {
                <tr>
                  <td>{{ c.date | date: 'd MMM y' }}</td>
                  <td>{{ c.name }}@if (c.round) { <span class="small muted"> · {{ roundName[c.round] }}</span> }</td>
                  <td>
                    @if (c.reading; as a) {
                      @if (a.previousLevel && a.previousLevel !== a.level) { <span class="small muted">{{ word(programOf(a), a.previousLevel) }} → </span> }
                      <pl-levels [program]="programOf(a)" [level]="a.level" />
                    } @else {
                      <span class="lvl">{{ c.level }}</span>
                    }
                  </td>
                  <td class="small result">
                    @if (c.result) { <span>{{ c.result }}</span> }
                    @if (c.given; as g) { <button type="button" class="btn btn-ghost btn-sm" (click)="seeing.set(g)">See the card</button> } @else if (!c.result) { — }
                  </td>
                  <td class="small muted hide-xs">{{ c.note || '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
          </div>
        } @else {
          <div class="empty">No assessments yet. Start with a TaRL Literacy Assessment to set a baseline.</div>
        }
      </section>
      @if (seeing(); as g) { <pl-given-card [test]="g" (closed)="seeing.set(null)" /> }
    } @else {
      <div class="empty"><h2>Learner not found</h2><a routerLink="/app/learners">Back to learners</a></div>
    }
  `,
  styles: `
    .back { font-weight: 700; text-decoration: none; font-size: 14px; display: inline-block; margin-bottom: 10px; }
    .who { display: flex; gap: 14px; align-items: center; }
    .name3 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 84px; gap: 14px; }
    @media (max-width: 599px) { .name3 { grid-template-columns: minmax(0, 1fr) 84px; } .name3 .field:first-child { grid-column: 1 / -1; } }
    .avatar { width: 60px; height: 60px; border-radius: 50%; background: var(--accent-tint); border: 1px solid var(--accent-tint-2); color: var(--title); display: grid; place-items: center; font: 700 26px var(--serif); }
    .row { display: flex; gap: 10px; flex-wrap: wrap; }
    .table-scroll { overflow-x: auto; margin: 0 -4px; padding: 0 4px; }
    .table-scroll td:first-child { white-space: nowrap; }
    .result > span + .btn { margin-left: 10px; }
    section { margin-bottom: 20px; }
    h2 { font-family: var(--serif); font-size: 20px; margin-bottom: 16px; }
    .prog + .prog { margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--line); }
    h3 { font: 700 15px var(--font); color: var(--ink-2); margin-bottom: 12px; }
    .card-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px 12px; margin-bottom: 14px; }
    .card-top h2 { margin: 0; }
    .moves { list-style: none; margin: 0; padding: 0; }
    .moves li { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; gap: 12px; align-items: start; padding: 12px 0; border-top: 1px solid var(--line); }
    .moves li:first-child { border-top: 0; padding-top: 2px; }
    .moves li > div { display: grid; gap: 2px; }
    .moves strong { font-size: 15px; line-height: 1.4; }
    .moves svg { width: 34px; height: 34px; padding: 8px; border-radius: 50%; background: var(--accent-tint); fill: none; stroke: var(--accent); stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
    .path { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); position: relative; }
    .path li { display: grid; justify-items: center; align-content: start; gap: 6px; position: relative; text-align: center; }
    .path li::before { content: ''; position: absolute; top: 18px; left: -50%; width: 100%; height: 4px; background: var(--line); z-index: 0; }
    .path li:first-child::before { display: none; }
    .path li.reached::before { background: var(--teal); }
    .dot { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--white); border: 3px solid var(--line); font-weight: 700; z-index: 1; }
    .reached .dot { border-color: var(--teal); background: var(--mint); color: var(--teal-dark); }
    .now .dot { background: var(--teal); color: #fff; box-shadow: 0 0 0 6px rgba(20, 107, 96, .12); }
    .lv { font-weight: 700; font-size: 14px; }
    .tag { font-size: 11.5px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--cream-2); color: var(--muted); }
    .now-tag { background: var(--accent-tint); color: var(--title); border: 1px solid var(--accent-tint-2); }
    .timed { display: block; margin-top: 2px; color: var(--muted); }
    .own { flex-basis: 100%; }
    .paper { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 4px; color: var(--ink-2); }
    .progress { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-bottom: 14px; }
    .p-box { display: grid; gap: 2px; align-content: start; padding: 14px 16px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--white); }
    .p-label { font-size: 13px; font-weight: 700; color: var(--muted); }
    .p-box strong { font: 600 26px/1.2 var(--serif); color: var(--title); }
    .p-bar { display: block; height: 8px; margin-top: 8px; border-radius: 999px; background: var(--cream-2); overflow: hidden; }
    .p-bar span { display: block; height: 100%; border-radius: inherit; background: var(--teal); }
    .paper-bar span { background: #d9a21b; }
    @container page (max-width: 480px) { .progress { grid-template-columns: 1fr; } }
    .timed::before { content: '⏳ '; }
    .timed.late { color: var(--ink-2); }
    /* Phones: the path runs down the card, so a long level name has the whole line; nothing to read under 12 px. */
    @media (max-width: 599px) {
      .path { grid-template-columns: minmax(0, 1fr); gap: 12px; }
      .path li { grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; justify-items: start; gap: 14px; text-align: left; }
      .path li::before { top: calc(-50% - 6px); left: 18px; width: 4px; height: calc(100% + 12px); }
      .tag { font-size: 12px; }
    }
  `,
})
export class LearnerDetail {
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  readonly id = input.required<string>();
  readonly word = levelWord;
  readonly roundName = ROUND_NAME;
  readonly learner = computed(() => this.data.learner(this.id()));
  readonly history = computed(() => this.data.assessmentsFor(this.id()));
  /** The numeracy and Alpabasa tests are not among the reading checks: asked for with the child's page. */
  private readonly numeracy = signal<NumTest[]>([]);
  private readonly alpabasa = signal<AlpTest[]>([]);
  /** Every check of the child, newest first. One given on AHA's card opens that card as it was, with the teacher's marks. */
  readonly checks = computed<CheckLine[]>(() => {
    const l = this.learner();
    const who = l ? formalName(l) : '';
    const sub = (x: { date: string; by: string }, level: string) =>
      [who, fmtDate(x.date), x.by ? `by ${x.by}` : '', level].filter(Boolean).join(' · ');
    const reading = this.history().map((a): CheckLine => {
      const name = a.type === 'placement' ? 'TaRL Literacy' : 'Timed reading';
      return {
        id: a.id,
        date: a.date,
        name,
        round: a.round,
        reading: a,
        result: a.type === 'fluency' ? `${a.wcpm} wcpm · ${a.accuracy}%` : '',
        note: a.note,
        given:
          apiMode && a.card && a.language
            ? {
                title: `${name}${a.round ? ` · ${ROUND_NAME[a.round]}` : ''}`,
                sub: sub(a, levelText(programOfCheck(a, this.learner()), a.level)),
                key: { tool: 'literacy', lang: a.language, card: a.card },
                version: a.toolVersion ?? null,
                marks: a.marks ?? null,
              }
            : undefined,
      };
    });
    const numeracy = this.numeracy().map((t): CheckLine => ({
      id: t.id,
      date: t.date,
      name: 'TaRL Numeracy',
      round: t.round,
      level: t.level,
      result: '',
      note: t.note,
      given: { title: `TaRL Numeracy · ${ROUND_NAME[t.round]}`, sub: sub(t, t.level), key: { tool: 'numeracy', lang: t.language, card: t.card }, version: t.toolVersion, marks: t.marks },
    }));
    const alpabasa = this.alpabasa().map((t): CheckLine => ({
      id: t.id,
      date: t.date,
      name: 'Alpabasa',
      round: t.round,
      level: t.category,
      result: pctText(t.pct),
      note: t.note,
      given: { title: `Alpabasa · ${ROUND_NAME[t.round]}`, sub: sub(t, `${t.category}, ${pctText(t.pct)}`), key: { tool: 'alpabasa', lang: 'fil', card: 1 }, version: t.toolVersion, marks: t.marks },
    }));
    return [...reading, ...numeracy, ...alpabasa].sort((a, b) => b.date.localeCompare(a.date));
  });
  readonly seeing = signal<GivenTest | null>(null);
  /** What the child finished on the family phone, newest first. */
  readonly phoneLessons = computed(() => {
    const titles = new Map(this.data.keptLessons().map((l) => [l.id, l.title]));
    return this.data
      .results()
      .filter((r) => r.learnerId === this.id())
      .map((r) => ({
        id: r.id,
        completedAt: r.completedAt,
        title: titles.get(r.lessonId) || 'A lesson that was removed',
        version: r.lessonVersion,
        score: workScore([r]),
        minutes: r.seconds < 60 ? `${r.seconds} s` : `${Math.round(r.seconds / 60)} min`,
        timed: (r.parts ?? []).map((p) => ({ line: partTimeLine(p), late: p.kind === 'answer' && !p.inTime })),
        paper: r.paper ?? [],
      }));
  });
  /** Everything this child finished: right on the phone, and right on paper once checked. */
  readonly score = computed(() => workScore(this.data.results().filter((r) => r.learnerId === this.id())));
  readonly paperSub = computed(() => {
    const s = this.score();
    return [rightLine(s.paper), s.toCheck ? `${plural(s.toCheck, 'activity')} to check` : ''].filter(Boolean).join(' · ') || 'No paper activities yet';
  });
  /** Photos of written work and reading recordings the parent sent. */
  readonly sent = computed(() => this.data.sentWork().filter((w) => w.learnerId === this.id()));
  readonly percent = percent;
  readonly workPlace = workPlace;
  readonly teacherChecks = teacherChecks;
  readonly rightLine = rightLine;
  /** A check's program: the card's language says it. */
  readonly programOf = (a: Assessment) => programOfCheck(a, this.learner());
  /** The way up in each program: where the child is now, and where their first check in it found them. */
  readonly paths = computed(() =>
    LITERACY.map((program) => {
      const level = levelIn(this.learner(), program);
      const first = [...this.history()].reverse().find((a) => this.programOf(a) === program);
      return {
        program,
        levels: LEVELS.map((lv) => levelWord(program, lv)),
        current: level ? levelIndex(level) : -1,
        baseline: first ? levelIndex(first.previousLevel ?? first.level) : -1,
      };
    }),
  );

  // ---- Moves ----
  readonly moves = computed(() => this.data.movesOf(this.id()));
  readonly moving = signal<MoveOptions | null>(null);
  readonly moveError = signal('');
  readonly taking = signal(false);
  readonly moveFrom = moveFrom;
  readonly moveTo = moveTo;
  arrow(m: Move): string {
    return { up: 'M12 20V4M5 11l7-7 7 7', down: 'M12 4v16M5 13l7 7 7-7', over: 'M4 12h16M13 5l7 7-7 7' }[moveWay(m)];
  }

  async openMove(): Promise<void> {
    this.moveError.set('');
    try {
      this.moving.set(await this.data.moveOptions({ learnerId: this.id() }));
    } catch (err) {
      this.moveError.set(describeError(err));
    }
  }

  async takeBack(m: Move): Promise<void> {
    const name = this.learner()?.name ?? 'The child';
    const ok = await this.confirm.ask({
      title: 'Take back this move?',
      detail: m.kind === 'level' ? `${name}'s ${m.toProgram} level goes back to what it was before it.` : `${name} goes back to ${m.fromClass || m.fromProgram}.`,
      list: [`${moveFrom(m)} → ${moveTo(m)}`],
      action: 'Take back the move',
      icon: 'alert',
    });
    if (!ok) return;
    this.moveError.set('');
    this.taking.set(true);
    try {
      await this.data.removeMove(m.id);
    } catch (err) {
      this.moveError.set(describeError(err));
    } finally {
      this.taking.set(false);
    }
  }
  readonly editing = signal<Learner | null>(null);
  /** The name typed in "Edit", once it was changed. */
  readonly renamed = signal<TypedName | null>(null);
  readonly grades = GRADES;
  readonly gradeText = gradeText;
  readonly full = formalName;
  readonly formError = signal('');

  /** This child's timed readings, oldest first. */
  readonly speed = computed<LinePoint[]>(() =>
    this.history()
      .filter((a) => a.type === 'fluency' && typeof a.wcpm === 'number')
      .reverse()
      .map((a) => {
        const d = new Date(a.date);
        const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
        return { label: day, long: `${day} ${d.getFullYear()} · ${a.accuracy ?? '—'}% correct`, value: a.wcpm! };
      }),
  );
  readonly speedCaption = computed(() => {
    const n = this.speed().length;
    return n ? `Words correct per minute in each of ${this.learner()?.name.split(' ')[0]}'s ${n} timed reading${n === 1 ? '' : 's'}.` : '';
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => {
        this.numeracy.set([]);
        this.alpabasa.set([]);
        if (!apiMode) return;
        // Not reached (no signal): the page still has the reading checks.
        const still = <T>(set: (v: T) => void) => (v: T) => this.id() === id && set(v);
        api.get<NumTest[]>(`/numeracy-checks?learner=${encodeURIComponent(id)}`).then(still((v) => this.numeracy.set(v)), () => undefined);
        api.get<AlpTest[]>(`/alpabasa-tests?learner=${encodeURIComponent(id)}`).then(still((v) => this.alpabasa.set(v)), () => undefined);
      });
    });
  }

  startEdit(l: Learner): void {
    this.formError.set('');
    this.renamed.set(null);
    this.editing.set({ surname: '', middleInitial: '', ...l });
  }

  /** Another name typed: it is checked like a new child's. */
  retype(e: Learner): void {
    this.renamed.set({ sur: e.surname ?? '', first: e.name, mi: e.middleInitial ?? '' });
  }

  async saveEdit(event?: Event): Promise<void> {
    const e = this.editing();
    if (!e) return;
    const name = e.name.trim();
    if (!name) return this.formError.set('Enter the child’s first name.');
    this.formError.set('');
    const child = { ...e, name, surname: (e.surname ?? '').trim(), middleInitial: (e.middleInitial ?? '').trim().replace(/\.$/, ''), caregiver: e.caregiver.trim() };
    let saved = false;
    await this.processing.run({
      title: `Saving ${name}'s details`,
      detail: `${gradeText(child.grade)}${child.caregiver ? ' · ' + child.caregiver : ''}`,
      from: event,
      run: async () => {
        // Saved in this browser first; the pop-up closes under the loader while it is sent on.
        if (!saved) this.data.updateLearner(child);
        saved = true;
        this.editing.set(null);
        await this.data.flush();
      },
      done: { title: 'Details saved', detail: formalName(child) },
    });
  }

  pct(s: { right: number; asked: number }): string {
    const p = percent(s);
    return p === null ? '—' : `${p}%`;
  }

  async remove(l: Learner, event?: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Remove ${formalName(l)}?`,
      detail: 'All their reading checks and moves are removed with them.',
      warning: 'This cannot be undone.',
      action: 'Remove child',
    });
    if (!ok) return;
    let removed = false;
    await this.processing.run({
      title: `Removing ${formalName(l)}`,
      detail: 'With their reading checks',
      from: event,
      steps: [
        {
          label: 'Removing the learner and their checks',
          run: () => {
            if (removed) return;
            removed = true;
            this.data.removeLearner(l.id);
          },
        },
        { label: apiMode ? 'Saving to the Pocket Lessons server' : 'Saving in this browser', run: () => this.data.flush() },
        { label: 'Back to your learners', run: () => this.router.navigateByUrl('/app/learners') },
      ],
      done: { title: `${formalName(l)} removed`, detail: 'Their reading checks were removed too' },
    });
  }
}

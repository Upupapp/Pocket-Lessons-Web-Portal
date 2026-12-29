import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ROUND_NAME, roundNow } from '../../core/aha-cards';
import { ApiError, api, apiMode } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import {
  AssessRegister,
  TrackersSummary,
  attendanceByDay,
  classRows,
  dayShort,
  homeVisits,
  localDay,
  localRegister,
  monthAttendance,
  numeracyParts,
  paperToCheck,
  recentAssessments,
  roundProgress,
} from '../../core/dashboard';
import { DataService } from '../../core/data.service';
import { levelMoves, levelParts } from '../../core/insights';
import { leftForLater, lessonIssues, stillNeeded } from '../../core/lesson-checks';
import { levelsOf, mainProgram } from '../../core/literacy';
import { PACK_LIMIT_BYTES, formatBytes, plural } from '../../core/models';
import { MONTHS, MyMonth, hm, statusText, timeApi } from '../../core/time';
import { CHART } from '../../shared/charts/chart-kit';
import { DonutChart } from '../../shared/charts/donut';
import { LineChart } from '../../shared/charts/line-chart';
import { UpDownChart } from '../../shared/charts/updown-chart';
import { LevelChips } from '../../shared/level-chips';
import { ProgramSwitch } from '../../shared/program-switch';

type Load = 'loading' | 'ready' | 'error' | 'off';

/**
 * Teacher dashboard (WEB-01; connected to the work since, 15 Dec): attendance and the For Home Visitation list from the
 * trackers, AHA's three assessments for the round, the reading and numeracy levels, then today's work: classes to
 * mark, recent assessments, lessons, the month's time log and paper activities to check.
 */
@Component({
  selector: 'pl-overview',
  imports: [RouterLink, DatePipe, LineChart, UpDownChart, DonutChart, LevelChips, ProgramSwitch],
  template: `
    <div class="hello">
      <div>
        <h1>{{ greeting() }}, {{ firstName() }}</h1>
        <p class="meta">{{ today | date: 'EEEE, d MMMM' }} · How your learners are doing, and what needs you today.</p>
      </div>
      <div class="quick">
        <a class="btn btn-primary" routerLink="/edit/new">+ New lesson</a>
        <a class="btn btn-sun" routerLink="/assessment">Assess a child</a>
        <a class="btn btn-ghost" routerLink="/trackers">Trackers</a>
        <a class="btn btn-ghost" routerLink="/app/time">My time log</a>
      </div>
    </div>

    <div class="kpis">
      <a class="kpi" routerLink="/app/learners">
        <span class="k-label">Learners</span>
        <strong>{{ data.learners().length }}</strong>
        <span class="k-sub">{{ learnersSub() }}</span>
      </a>
      <a class="kpi" routerLink="/trackers">
        <span class="k-label">Attendance, {{ monthName }}</span>
        <strong>{{ att().rate === null ? '—' : att().rate + '%' }}</strong>
        <span class="k-sub">{{ attSub() }}</span>
      </a>
      <a class="kpi" [routerLink]="homeLink().link" [queryParams]="homeLink().query" [class.warn]="home().length > 0">
        <span class="k-label">For Home Visitation</span>
        <strong>{{ trackersLoad() === 'ready' ? home().length : '—' }}</strong>
        <span class="k-sub">3 absences in a row, or attendance below 50%</span>
      </a>
      <a class="kpi" routerLink="/app/lessons">
        <span class="k-label">Published lessons</span>
        <strong>{{ published().length }}</strong>
        <span class="k-sub">{{ drafts().length }} draft{{ drafts().length === 1 ? '' : 's' }} in progress</span>
      </a>
    </div>

    <div class="grid wide">
      <section class="card">
        <pl-line-chart
          title="Attendance by class day"
          caption="Present ÷ enrolled on the last class days marked, every class in your trackers together."
          [points]="attPoints()"
          [max]="100"
          unit="%"
          valueName="Present"
          period="Class day"
          [empty]="trackersNote() || 'No class days marked yet. Mark attendance in a tracker to start this line.'"
        >
          @if (att().rate !== null) {
            <span aside class="delta">{{ monthName }}: {{ att().rate }}%</span>
          }
        </pl-line-chart>
      </section>
      <section class="card">
        <div class="sec-head">
          <h2>AHA’s assessments · {{ roundName }}</h2>
          <a class="tap-area" routerLink="/assessment">Open</a>
        </div>
        <p class="small muted">Children with each assessment for the {{ roundName }} round{{ yearText() }}, as the Assessments page counts them.</p>
        @if (registerLoad() === 'error') {
          <p class="err">The results could not be loaded. Open the dashboard again to retry.</p>
        } @else {
          <ul class="rounds">
            @for (a of progress(); track a.key) {
              <li>
                <div class="r-top">
                  <strong>{{ a.name }}</strong>
                  <span class="small">@if (a.by) { <span class="muted">{{ a.by }} · </span> }{{ a.none ? 'No Midline round' : a.done + ' of ' + a.total }}</span>
                </div>
                <div class="bar" role="img" [attr.aria-label]="a.none ? a.name + ' has no Midline round' : a.name + ': ' + a.done + ' of ' + a.total + ' children'">
                  <span [style.width.%]="a.pct"></span>
                </div>
              </li>
            }
          </ul>
        }
        <a class="btn btn-sun btn-sm" routerLink="/assessment">Assess a child</a>
      </section>
    </div>

    <div class="grid half">
      <section class="card">
        <pl-donut
          title="Literacy levels"
          [caption]="'Where your learners are today in ' + program() + ', on AHA’s six levels. The TaRL Literacy Assessment and recorded moves set them.'"
          [parts]="levels()"
          unit="learners"
          one="learner"
          [empty]="data.learners().length ? 'No learner has a ' + program() + ' level yet.' : 'Learners come from AHA’s Centralized Database; their levels show here.'"
        >
          <pl-program-switch tools [value]="program()" (valueChange)="picked.set($event)" />
        </pl-donut>
      </section>
      <section class="card">
        <pl-donut
          title="Numeracy levels"
          caption="Each child’s latest TaRL Numeracy Assessment this school year, on AHA’s six levels."
          [parts]="numParts()"
          unit="children"
          one="child"
          [empty]="apiMode ? 'No TaRL Numeracy Assessments yet this school year.' : 'TaRL Numeracy Assessments are kept on the Pocket Lessons server.'"
        />
      </section>
    </div>

    <div class="grid wide">
      <section class="card">
        <pl-updown-chart title="Level moves" caption="Children who moved up or down a Pagbasa or Reading level, in an assessment or a recorded move, week by week." [weeks]="moves()" />
      </section>
      <section class="card">
        <div class="sec-head">
          <h2>For Home Visitation</h2>
          @if (home().length) { <span class="pill pill-red">{{ home().length }}</span> }
        </div>
        @if (trackersLoad() === 'ready' && home().length) {
          <ul class="people">
            @for (h of home().slice(0, 6); track h.trackerId + h.section + h.name) {
              <li>
                <span class="avatar" aria-hidden="true">{{ initial(h.name) }}</span>
                <div class="p-main">
                  <strong>{{ h.name }}</strong>
                  <span class="small muted">{{ h.why }} · {{ h.section }}, {{ h.program }}</span>
                </div>
                <a class="btn btn-ghost btn-sm" [routerLink]="['/trackers', h.trackerId]" [queryParams]="{ section: 'home' }">Open</a>
              </li>
            }
          </ul>
          @if (home().length > 6) { <p class="small muted more">{{ home().length - 6 }} more on the trackers’ For Home Visitation lists.</p> }
        } @else {
          <p class="muted">{{ trackersNote() || 'No one is listed. A child is listed after 3 absences in a row (Excused or Absent), or with attendance below 50%.' }}</p>
        }
      </section>
    </div>

    <div class="grid wide">
      <section class="card recent">
        <div class="sec-head">
          <h2>Recent assessments</h2>
          <a class="tap-area" routerLink="/assessment">Assess a child</a>
        </div>
        @if (recent().length) {
          <!-- On a phone each assessment becomes a short card: the name, then the assessment, round, result and date. -->
          <div class="table-box">
            <table class="table stack-sm">
              <thead><tr><th>Learner</th><th>Assessment</th><th>Round</th><th>Result</th><th>When</th></tr></thead>
              <tbody>
                @for (a of recent(); track a.id) {
                  <tr>
                    <td><a class="tap-area" [routerLink]="['/app/learners', a.learnerId]">{{ a.name }}</a></td>
                    <td>{{ a.kind }}</td>
                    <td class="small">{{ a.round || '—' }}</td>
                    <td>
                      @if (a.level) {
                        <pl-levels [program]="a.program ?? null" [level]="a.level" />
                      } @else {
                        <span class="small">{{ a.result }}</span>
                      }
                    </td>
                    <td class="small muted nowrap">{{ a.date | date: 'd MMM' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="empty">No assessments yet this school year.</div>
        }
      </section>
      <section class="card">
        <div class="sec-head">
          <h2>Your classes</h2>
          <a class="tap-area" routerLink="/trackers">Trackers</a>
        </div>
        @if (classes().length) {
          <ul class="classes">
            @for (c of classes().slice(0, 6); track c.trackerId + c.key) {
              <li>
                <a [routerLink]="['/trackers', c.trackerId]" [queryParams]="markQuery(c)">
                  <div class="c-main">
                    <strong>{{ c.name }}</strong>
                    <span class="small muted">{{ c.program }} · {{ plural(c.achievers, c.parents ? 'Super Parent' : 'achiever') }}{{ c.out ? ' · ' + c.out : '' }}</span>
                  </div>
                  <div class="c-side">
                    @if (c.today) {
                      @if (c.today.marked < c.today.of) {
                        <span class="pill pill-sun">Mark today · {{ c.today.marked }} of {{ c.today.of }}</span>
                      } @else {
                        <span class="pill pill-teal">Marked today</span>
                      }
                    } @else if (c.last) {
                      <span class="small muted">Last class {{ dayShort(c.last) }}</span>
                    }
                    @if (c.rate !== null) { <span class="small muted">{{ c.rate }}% in {{ monthName }}</span> }
                  </div>
                </a>
              </li>
            }
          </ul>
          @if (classes().length > 6) { <p class="small muted more">{{ classes().length - 6 }} more on the Trackers page.</p> }
        } @else {
          <p class="muted">{{ trackersNote() || 'No trackers yet. Start one on the Trackers page to mark attendance.' }}</p>
        }
      </section>
    </div>

    <div class="grid wide">
      <section class="card">
        <div class="sec-head">
          <h2>Your lessons</h2>
          <a class="tap-area" routerLink="/app/lessons">See all</a>
        </div>
        @if (recentLessons().length) {
          <ul class="lessons">
            @for (l of recentLessons(); track l.id) {
              <li>
                <a [routerLink]="['/edit', l.id]">
                  <div class="l-main">
                    <strong>{{ l.title || 'Untitled lesson' }}</strong>
                    <span class="small muted">{{ l.level }} · {{ plural(l.pages.length, 'page') }} · {{ recorded(l) }} recorded</span>
                    <div class="meter" role="img" [attr.aria-label]="'Pack size ' + fmt(data.packBytes(l)) + ' of 2 MB'"><span [style.width.%]="pct(l)"></span></div>
                  </div>
                  <div class="l-side">
                    <span class="pill" [class.pill-teal]="l.status === 'published'" [class.pill-grey]="l.status === 'draft'">{{ l.status === 'published' ? 'Published' : 'Draft' }}</span>
                    @if (unfinished().has(l.id)) { <span class="pill pill-sun">Finish later</span> }
                    <span class="small muted">{{ fmt(data.packBytes(l)) }}</span>
                  </div>
                </a>
              </li>
            }
          </ul>
        } @else {
          <div class="empty">No lessons yet. <a routerLink="/edit/new">Create your first lesson</a></div>
        }
        @if (toFinish().length) {
          <h3 class="sub-h">Lessons to finish</h3>
          <p class="small muted">Published with parts left for later. Families have them; finish and publish again to send the complete version.</p>
          <ul class="lessons">
            @for (x of toFinish(); track x.lesson.id) {
              <li>
                <a [routerLink]="['/edit', x.lesson.id]">
                  <div class="l-main">
                    <strong>{{ x.lesson.title || 'Untitled lesson' }}</strong>
                    <span class="small muted">{{ x.what }}</span>
                  </div>
                  <div class="l-side"><span class="pill pill-sun">{{ x.count }} missing</span></div>
                </a>
              </li>
            }
          </ul>
        }
      </section>
      <div class="stack">
        @if (timeLoad() !== 'off') {
          <section class="card">
            <div class="sec-head">
              <h2>My time, {{ month()?.monthName ?? monthName }}</h2>
              <a class="tap-area" routerLink="/app/time">Open</a>
            </div>
            @if (month(); as m) {
              <div class="stats">
                <div><strong>{{ m.totals.sessions }}</strong><span>{{ m.totals.sessions === 1 ? 'session' : 'sessions' }}</span></div>
                <div><strong>{{ hm(m.totals.minutes) }}</strong><span>teaching hours</span></div>
                <div><strong>{{ m.totals.avgPresent }}</strong><span>present on average</span></div>
              </div>
              <span class="pill" [class.pill-teal]="m.status === 'approved'" [class.pill-sun]="m.status === 'submitted'" [class.pill-grey]="m.status === 'open'">
                {{ statusText(m.status, 'me', m.approvedAt, m.approvedBy) }}
              </span>
            } @else if (timeLoad() === 'error') {
              <p class="err">Your time log could not be loaded. Open the dashboard again to retry.</p>
            } @else {
              <p class="muted">Loading…</p>
            }
          </section>
        }
        <section class="card">
          <div class="sec-head">
            <h2>Paper activities to check</h2>
            @if (paper().length) { <span class="pill pill-sun">{{ paper().length }}</span> }
          </div>
          @if (paper().length) {
            <ul class="paper">
              @for (p of paper().slice(0, 5); track p.resultId + p.activity) {
                <li>
                  <a [routerLink]="['/app/learners', p.learnerId]">
                    <strong>{{ p.name }}</strong>
                    <span class="small muted">{{ p.activity }} · {{ plural(p.items, 'question') }} · {{ p.lesson }} · {{ p.completedAt | date: 'd MMM' }}</span>
                  </a>
                </li>
              }
            </ul>
            @if (paper().length > 5) { <p class="small muted more">{{ paper().length - 5 }} more on the learners’ pages.</p> }
          } @else {
            <p class="muted">Nothing to check. Activities children answer in a notebook or on paper wait here for your check.</p>
          }
        </section>
      </div>
    </div>
  `,
  styles: `
    .hello { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; flex-wrap: wrap; margin-bottom: 24px; }
    h1 { font-family: var(--serif); font-size: 32px; margin: 0 0 6px; }
    .meta { color: var(--muted); }
    .quick { display: flex; gap: 10px; flex-wrap: wrap; }
    .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
    .kpi {
      background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 16px 18px;
      display: grid; gap: 2px; text-decoration: none; color: var(--ink); box-shadow: var(--shadow);
      transition: border-color .15s, box-shadow .15s;
      strong { font: 600 30px/1.15 var(--font); color: var(--ink); }
    }
    .kpi:hover { border-color: var(--accent-tint-2); box-shadow: var(--shadow-raise); }
    .k-label { font-size: 13px; font-weight: 700; color: var(--muted); }
    .k-sub { font-size: 13px; color: var(--muted); }
    .kpi.warn strong { color: var(--bad); }
    .grid { display: grid; gap: 18px; margin-bottom: 18px; align-items: stretch; }
    .grid.wide { grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); }
    .grid.half { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    .stack { display: grid; gap: 18px; align-content: start; min-width: 0; }
    .delta { display: inline-flex; align-items: center; gap: 5px; padding: 3px 10px; border-radius: 999px; font-size: 12.5px; font-weight: 700; background: var(--accent-tint); color: var(--accent-strong); white-space: nowrap; }
    .sec-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 12px; }
    .sec-head a { font-weight: 700; text-decoration: none; font-size: 14px; }
    h2 { font-family: var(--serif); font-size: 19px; }
    .sub-h { font-family: var(--serif); font-size: 16px; margin: 18px 0 4px; }
    .err { margin: 8px 0; color: var(--bad); font-weight: 700; font-size: 14px; }
    .more { margin-top: 10px; }

    /* AHA's three assessments for the round: one thin bar each, the count beside the name. */
    .rounds { list-style: none; margin: 14px 0 16px; padding: 0; display: grid; gap: 14px; }
    .r-top { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 6px; }
    .r-top strong { font-size: 14.5px; }
    .r-top .small { color: var(--ink-2); font-variant-numeric: tabular-nums; }
    .bar { height: 8px; border-radius: 999px; background: ${CHART.track}; overflow: hidden; }
    .bar span { display: block; height: 100%; border-radius: inherit; background: var(--accent); transition: width .6s cubic-bezier(.2, .8, .2, 1); }

    .lessons, .classes, .paper { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
    .lessons a, .classes a { display: flex; gap: 14px; justify-content: space-between; align-items: center; padding: 12px; border-radius: var(--r-md); border: 1px solid var(--line); text-decoration: none; color: var(--ink); transition: border-color .15s, background .15s; }
    .lessons a:hover, .classes a:hover, .paper a:hover { border-color: var(--accent-tint-2); background: var(--surface-2); }
    .l-main, .c-main { display: grid; gap: 4px; flex: 1; min-width: 0; }
    .l-side, .c-side { display: grid; justify-items: end; gap: 4px; text-align: right; }
    .meter { height: 5px; border-radius: 999px; background: ${CHART.track}; overflow: hidden; max-width: 260px; }
    .meter span { display: block; height: 100%; border-radius: inherit; background: var(--accent); }
    .paper a { display: grid; gap: 3px; padding: 10px 12px; border-radius: var(--r-md); border: 1px solid var(--line); text-decoration: none; color: var(--ink); transition: border-color .15s, background .15s; }

    .people { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    .people li { display: flex; align-items: center; gap: 12px; }
    .p-main { display: grid; flex: 1; min-width: 0; }
    .avatar { width: 36px; height: 36px; border-radius: 50%; background: var(--bad-bg); border: 1px solid #f0cfc8; color: var(--bad); display: grid; place-items: center; font-weight: 700; flex: none; }

    /* The month's time log: three numbers, then where the month stands with the Center Lead. */
    .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
    .stats div { display: grid; gap: 2px; padding: 10px 12px; border-radius: var(--r-md); background: var(--accent-tint); }
    .stats strong { font: 600 20px/1.2 var(--font); color: var(--ink); font-variant-numeric: tabular-nums; }
    .stats span { font-size: 12.5px; color: var(--muted); }

    .recent { overflow-x: auto; }
    .recent td a { font-weight: 700; text-decoration: none; }
    .recent td.nowrap, .recent th { white-space: nowrap; }
    /* The page's own room (beside the sidebar on a laptop): two numbers a row and one column of cards under 840 px. */
    @container page (max-width: 840px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .grid.wide, .grid.half { grid-template-columns: 1fr; } }
    @media (max-width: 599px) { .kpis { grid-template-columns: 1fr 1fr; gap: 10px; } .kpi strong { font-size: 26px; } h1 { font-size: 27px; } .stats { grid-template-columns: 1fr; } }
  `,
})
export class Overview {
  readonly data = inject(DataService);
  readonly auth = inject(AuthService);
  readonly today = new Date();
  readonly apiMode = apiMode;
  readonly fmt = formatBytes;
  readonly plural = plural;
  readonly hm = hm;
  readonly statusText = statusText;
  readonly dayShort = dayShort;
  readonly monthName = MONTHS[this.today.getMonth()];
  /** The round a check today is most likely for (AHA's usual months), as the Assessments page opens on. */
  readonly round = roundNow(this.today);
  readonly roundName = ROUND_NAME[this.round];

  readonly firstName = computed(() => (this.auth.user()?.name ?? '').split(' ')[0]);
  readonly greeting = computed(() => {
    const h = this.today.getHours();
    return h < 12 ? 'Magandang umaga' : h < 18 ? 'Magandang hapon' : 'Magandang gabi';
  });

  // ---------- From the server: trackers, AHA's assessment register, the month's time log ----------
  readonly trackers = signal<TrackersSummary | null>(null);
  readonly trackersLoad = signal<Load>(apiMode ? 'loading' : 'off');
  private readonly serverRegister = signal<AssessRegister | null>(null);
  readonly registerLoad = signal<Load>(apiMode ? 'loading' : 'off');
  readonly month = signal<MyMonth | null>(null);
  readonly timeLoad = signal<Load>(apiMode ? 'loading' : 'off');

  constructor() {
    if (!apiMode) return;
    api.get<TrackersSummary>(`/trackers/summary?today=${localDay(this.today)}`).then(
      (s) => {
        this.trackers.set(s);
        this.trackersLoad.set('ready');
      },
      () => this.trackersLoad.set('error'),
    );
    api.get<AssessRegister>('/assessments/register').then(
      (r) => {
        this.serverRegister.set(r);
        this.registerLoad.set('ready');
      },
      () => this.registerLoad.set('error'),
    );
    timeApi.mine().then(
      (m) => {
        this.month.set(m);
        this.timeLoad.set('ready');
      },
      // Not everyone keeps a time log (it is the teachers'): the card stays away then.
      (err) => this.timeLoad.set(err instanceof ApiError && err.status === 403 ? 'off' : 'error'),
    );
  }

  /** What a tracker card says instead of its numbers while they load, when they failed, or in the browser-only preview. */
  readonly trackersNote = computed(() => {
    switch (this.trackersLoad()) {
      case 'loading':
        return 'Loading your trackers…';
      case 'error':
        return 'Your trackers could not be loaded. Open the dashboard again to retry.';
      case 'off':
        return 'Trackers are kept on the Pocket Lessons server.';
      default:
        return '';
    }
  });

  readonly att = computed(() => monthAttendance(this.trackers()));
  readonly attSub = computed(() => {
    const a = this.att();
    if (this.trackersLoad() !== 'ready') return this.trackersLoad() === 'loading' ? 'Loading…' : 'From your trackers';
    return a.n ? `present ÷ enrolled · ${plural(a.classes, 'class', 'classes')}` : 'No class days marked yet this month';
  });
  readonly attPoints = computed(() => attendanceByDay(this.trackers()));
  readonly home = computed(() => homeVisits(this.trackers()));
  /** The KPI opens the first child's tracker on its For Home Visitation list (or the Trackers page when no one is listed). */
  readonly homeLink = computed(() => {
    const h = this.home()[0];
    return h ? { link: ['/trackers', h.trackerId], query: { section: 'home' } } : { link: ['/trackers'], query: {} };
  });
  readonly classes = computed(() => classRows(this.trackers()));

  readonly register = computed(() => (apiMode ? this.serverRegister() : localRegister(this.data.assessments())));
  /** ", A.Y. 2026–2027" (the school year's label may already start with "A.Y."). */
  readonly yearText = computed(() => {
    const y = this.register()?.schoolYear?.trim();
    return y ? `, ${/^A\.?Y\.?\s/i.test(y) ? y : `A.Y. ${y}`}` : '';
  });
  readonly progress = computed(() => roundProgress(this.data.learners(), this.register(), this.round));
  readonly numParts = computed(() => numeracyParts(this.data.learners(), this.register()));
  readonly recent = computed(() => recentAssessments(this.data.learners(), this.data.assessments(), this.register()));
  readonly paper = computed(() => paperToCheck(this.data.results(), this.data.learners(), this.data.keptLessons()));

  // ---------- Lessons and levels (kept in this browser's copy of the center's records) ----------
  readonly published = computed(() => this.data.lessons().filter((l) => l.status === 'published'));
  readonly drafts = computed(() => this.data.lessons().filter((l) => l.status === 'draft'));
  /** "Pagbasa 7 · Reading 5 · 2 not assessed": how many have a level in each program. */
  readonly learnersSub = computed(() => {
    const all = this.data.learners();
    const none = all.filter((l) => !levelsOf(l).length).length;
    return [`Pagbasa ${all.filter((l) => l.pagbasaLevel).length}`, `Reading ${all.filter((l) => l.readingLevel).length}`, ...(none ? [`${none} not assessed`] : [])].join(' · ');
  });
  /** Lessons published with "Publish anyway", with what is still missing (not the parts without sound on purpose). */
  readonly toFinish = computed(() =>
    this.data
      .lessons()
      .filter((l) => l.status === 'published' && (l.skippedChecks ?? []).length)
      .map((lesson) => {
        const issues = lessonIssues(lesson, this.data.packBytes(lesson), true, this.data.dayMinutes(lesson));
        const needs = stillNeeded(issues);
        return { lesson, count: issues.length, what: [...(needs.length ? [`needs ${needs.join(', ')}`] : []), ...leftForLater(issues)].join(' · ') };
      })
      .filter((x) => x.count > 0),
  );
  readonly unfinished = computed(() => new Set(this.toFinish().map((x) => x.lesson.id)));
  readonly recentLessons = computed(() => [...this.data.lessons()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4));
  readonly moves = computed(() => levelMoves(this.data.assessments(), this.data.moves()));
  /** The program whose levels show: the one picked, else the one most learners have a level in. */
  readonly picked = signal<'Pagbasa' | 'Reading' | null>(null);
  readonly program = computed(() => this.picked() ?? mainProgram(this.data.learners()));
  readonly levels = computed(() => levelParts(this.data.learners(), this.program()));

  /** "Mark today" opens the class sheet ready to mark; otherwise the sheet opens as it is. */
  markQuery(c: { key: string; today: { marked: number; of: number } | null }): Record<string, string> {
    return c.today && c.today.marked < c.today.of ? { section: c.key, mark: '1' } : { section: c.key };
  }

  initial(name: string): string {
    // "Ramirez, Lorna B.": the first name's letter.
    const first = name.includes(',') ? name.slice(name.indexOf(',') + 1).trim() : name;
    return (first || name).charAt(0).toUpperCase();
  }

  recorded(l: { pages: { audioId?: string }[] }): number {
    return l.pages.filter((p) => p.audioId).length;
  }

  pct(l: Parameters<DataService['packBytes']>[0]): number {
    return Math.min(100, (this.data.packBytes(l) / PACK_LIMIT_BYTES) * 100);
  }
}

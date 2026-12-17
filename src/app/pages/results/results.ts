import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { classLessons, classRows, ownWork, percent, rightLine, sentLine, workScore } from '../../core/class-results';
import { DataService } from '../../core/data.service';
import { formalName } from '../../core/admin-models';
import { plural } from '../../core/models';
import { OwnWordsList } from '../../shared/own-words-list';
import { SentWorkList } from '../../shared/sent-work-list';

/**
 * Class results (Plan 11): what each child of a class finished, on the phone and on paper side by side, for one lesson
 * or all of them, with the photos of written work and the reading recordings the parents sent.
 */
@Component({
  selector: 'pl-results',
  imports: [DatePipe, RouterLink, OwnWordsList, SentWorkList],
  template: `
    <div class="page-head">
      <div>
        <h1>Class results</h1>
        <p>What each child finished, on the phone and on paper, with what the parents sent.</p>
      </div>
    </div>

    @if (cls(); as c) {
      <div class="pick card">
        <label class="field"><span>Class</span>
          <select class="select" name="class" [value]="c.id" (change)="choose({ class: value($event), lesson: null })">
            @for (x of classes(); track x.id) { <option [value]="x.id" [selected]="x.id === c.id">{{ x.name }} · {{ x.program }}{{ x.mine ? '' : ' (not your class)' }}</option> }
          </select>
        </label>
        <label class="field"><span>Lesson</span>
          <select class="select" name="lesson" [value]="lessonId()" (change)="choose({ lesson: value($event) || null })">
            <option value="" [selected]="!lessonId()">All lessons</option>
            @for (l of lessons(); track l.id) { <option [value]="l.id" [selected]="l.id === lessonId()">{{ l.title }}</option> }
          </select>
        </label>
      </div>

      <div class="kpis">
        <div class="kpi">
          <span class="k-label">Finished</span>
          <strong>{{ finished() }} of {{ rows().length }}</strong>
          <span class="k-sub">{{ lessonId() ? 'children finished this lesson' : 'children finished a lesson' }}</span>
        </div>
        <div class="kpi">
          <span class="k-label">On the phone</span>
          <strong>{{ pct(total().phone) }}</strong>
          <span class="k-sub">{{ rightLine(total().phone) ? rightLine(total().phone) + ' on the first try' : 'No answers yet' }}</span>
        </div>
        <div class="kpi">
          <span class="k-label">On paper</span>
          <strong>{{ pct(total().paper) }}</strong>
          <span class="k-sub">{{ paperSub() }}</span>
        </div>
        <div class="kpi">
          <span class="k-label">From the parents</span>
          <strong>{{ sent().length }}</strong>
          <span class="k-sub">{{ sentText() || 'No photos or recordings yet' }}</span>
        </div>
      </div>

      <section class="card">
        <h2>{{ c.name }}</h2>
        @if (rows().length) {
          <div class="table-scroll">
            <table class="table stack-xs">
              <thead><tr><th>Child</th>@if (!lessonId()) { <th>Lessons finished</th> }<th>On the phone</th><th>On paper</th><th>From the parent</th><th>Last finished</th></tr></thead>
              <tbody>
                @for (r of rows(); track r.learner.id) {
                  <tr [class.none]="!r.score.lessons">
                    <td><a class="name tap-area" [routerLink]="['/app/learners', r.learner.id]">{{ full(r.learner) }}</a></td>
                    @if (!lessonId()) { <td data-label="Lessons finished">{{ r.score.lessons || '—' }}</td> }
                    <td data-label="On the phone">
                      @if (r.score.phone.asked) {
                        <span class="score"><b>{{ pct(r.score.phone) }}</b> <span class="small muted">{{ rightLine(r.score.phone) }}</span></span>
                        <span class="bar" aria-hidden="true"><span [style.width.%]="percent(r.score.phone)"></span></span>
                      } @else { <span class="muted">—</span> }
                    </td>
                    <td data-label="On paper">
                      @if (r.score.paper.asked) {
                        <span class="score"><b>{{ pct(r.score.paper) }}</b> <span class="small muted">{{ rightLine(r.score.paper) }}</span></span>
                        <span class="bar paper" aria-hidden="true"><span [style.width.%]="percent(r.score.paper)"></span></span>
                      }
                      @if (r.score.toCheck) { <a class="pill pill-sun" [routerLink]="['/app/learners', r.learner.id]" fragment="finished">{{ r.score.toCheck }} to check</a> }
                      @if (!r.score.paper.asked && !r.score.toCheck) { <span class="muted">—</span> }
                    </td>
                    <td data-label="From the parent" class="small">{{ sentLine(r.photos, r.readings) || '—' }}</td>
                    <td data-label="Last finished" class="small muted nowrap">{{ r.last ? (r.last | date: 'd MMM') : 'Nothing yet' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="empty">No children in this class yet.</div>
        }
      </section>

      @if (own().length) {
        <section class="card">
          <h2>What the children wrote</h2>
          <p class="muted small lead">Words, sentences and stories of their own. Read them and record your check; it counts with the work on paper.</p>
          <pl-own-words-list [rows]="own()" />
        </section>
      }

      <section class="card">
        <h2>Photos and recordings from the parents</h2>
        @if (sent().length) {
          <pl-sent-work-list [items]="sent()" />
        } @else {
          <p class="muted">Nothing yet. In the parent area of the phone, a parent can send a photo of an activity done on paper, and a recording of the child reading a page or telling a story.</p>
        }
      </section>
    } @else {
      <div class="empty">{{ noClass() }}</div>
    }
  `,
  styles: `
    .pick { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; padding: 16px 20px; }
    .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
    .kpi { display: grid; gap: 2px; align-content: start; padding: 16px 18px; background: var(--white); border: 1px solid var(--line); border-radius: var(--r-lg); box-shadow: var(--shadow); }
    .k-label { font-size: 13px; font-weight: 700; color: var(--muted); }
    .kpi strong { font: 600 28px/1.2 var(--serif); color: var(--title); }
    .k-sub { font-size: 13px; color: var(--muted); }
    section { margin-bottom: 16px; }
    h2 { font-family: var(--serif); font-size: 20px; margin-bottom: 14px; }
    .table-scroll { overflow-x: auto; }
    .name { font-weight: 700; text-decoration: none; }
    .none td { color: var(--muted); }
    .score { display: inline-flex; align-items: baseline; gap: 8px; white-space: nowrap; }
    .bar { display: block; width: 120px; max-width: 100%; height: 6px; margin-top: 4px; border-radius: 999px; background: var(--cream-2); overflow: hidden; }
    .bar span { display: block; height: 100%; border-radius: inherit; background: var(--teal); }
    .bar.paper span { background: #d9a21b; }
    .pill { text-decoration: none; margin-top: 4px; }
    @container page (max-width: 760px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @container page (max-width: 480px) { .pick { grid-template-columns: 1fr; } }
    @container tbl (max-width: 559px) { .bar { display: none; } .pill { margin-top: 0; } }
  `,
})
export class Results {
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  /** In the address, so going to a child's page and back keeps the choice. */
  readonly class = input<string | undefined>(undefined);
  readonly lesson = input<string | undefined>(undefined);

  readonly percent = percent;
  readonly rightLine = rightLine;
  readonly sentLine = sentLine;

  /** The teacher's own classes first. */
  readonly full = formalName;
  readonly classes = computed(() => [...this.data.classes()].sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name)));
  readonly cls = computed(() => this.classes().find((c) => c.id === this.class()) ?? this.classes()[0]);
  readonly lessons = computed(() => (this.cls() ? classLessons(this.cls()!, this.data.keptLessons(), this.data.results(), this.data.sentWork()) : []));
  readonly lessonId = computed(() => (this.lessons().some((l) => l.id === this.lesson()) ? this.lesson()! : ''));
  readonly rows = computed(() => (this.cls() ? classRows(this.cls()!, this.data.learners(), this.data.results(), this.data.sentWork(), this.lessonId()) : []));
  readonly finished = computed(() => this.rows().filter((r) => r.score.lessons).length);
  readonly total = computed(() => {
    const ids = new Set(this.rows().map((r) => r.learner.id));
    return workScore(this.data.results().filter((r) => ids.has(r.learnerId) && (!this.lessonId() || r.lessonId === this.lessonId())));
  });
  readonly sent = computed(() => {
    const ids = new Set(this.rows().map((r) => r.learner.id));
    return this.data.sentWork().filter((w) => ids.has(w.learnerId) && (!this.lessonId() || w.lessonId === this.lessonId()));
  });
  /** What the children wrote in the talking and writing activities. */
  readonly own = computed(() => ownWork(this.data.results().filter((r) => !this.lessonId() || r.lessonId === this.lessonId()), this.rows().map((r) => r.learner), this.data.keptLessons()));
  readonly sentText = computed(() => sentLine(this.sent().filter((w) => w.kind === 'photo').length, this.sent().filter((w) => w.kind === 'reading').length));
  readonly paperSub = computed(() => {
    const t = this.total();
    const check = t.toCheck ? `${plural(t.toCheck, 'activity')} to check` : '';
    return [rightLine(t.paper), check].filter(Boolean).join(' · ') || 'No paper activities yet';
  });
  readonly noClass = computed(() => 'No classes at your center yet. The administrator makes the classes and puts the children in them.');

  pct(s: { right: number; asked: number }): string {
    const p = percent(s);
    return p === null ? '—' : `${p}%`;
  }

  value(e: Event): string {
    return (e.target as HTMLSelectElement).value;
  }

  choose(queryParams: { class?: string; lesson?: string | null }): void {
    void this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }
}

import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Confirm } from '../../core/confirm';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { apiMode } from '../../core/api';
import { DataService } from '../../core/data.service';
import { LEVELS, Learner, levelIndex } from '../../core/models';
import { partTimeLine } from '../../core/part-timers';
import { Processing } from '../../core/processing';
import { LineChart, LinePoint } from '../../shared/charts/line-chart';
import { FormDialog } from '../../shared/form-dialog';

/** Learner profile with reading-level path, reading speed and check history (WEB-03). */
@Component({
  selector: 'pl-learner-detail',
  imports: [RouterLink, DatePipe, FormsModule, LineChart, FormDialog],
  template: `
    @if (learner(); as l) {
      <a routerLink="/app/learners" class="back tap-area">← All learners</a>
      <div class="page-head">
        <div class="who">
          <span class="avatar" aria-hidden="true">{{ l.name.charAt(0) }}</span>
          <div>
            <h1>{{ l.name }}</h1>
            <p>Grade {{ l.grade }} · {{ l.caregiver || 'No caregiver recorded' }}</p>
          </div>
        </div>
        <div class="row">
          <button type="button" class="btn btn-ghost" (click)="startEdit(l)">Edit</button>
          <a class="btn btn-primary" routerLink="/assessment" [queryParams]="{ learner: l.id }">Assess</a>
        </div>
      </div>

      @if (editing(); as e) {
        <pl-form-dialog #fd [title]="'Change ' + l.name" lead="Their reading level changes with each TaRL Literacy Assessment." (closed)="editing.set(null)">
          <form (ngSubmit)="saveEdit($event)" novalidate>
            <div class="dlg-grid">
              <label class="field span"><span>Name</span><input class="input" name="n" [(ngModel)]="e.name" maxlength="60" autocomplete="off" /></label>
              <label class="field"><span>Grade</span>
                <select class="select" name="g" [(ngModel)]="e.grade">@for (g of [1, 2, 3, 4]; track g) { <option [ngValue]="g">Grade {{ g }}</option> }</select>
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

      <section class="card">
        <h2>Reading level path</h2>
        <ol class="path">
          @for (lv of levels; track lv; let i = $index) {
            <li [class.reached]="i <= current()" [class.now]="i === current()" [class.base]="i === baseline()">
              <span class="dot">{{ i + 1 }}</span>
              <span class="lv">{{ lv }}</span>
              @if (i === current()) { <span class="tag now-tag">Now</span> }
              @if (i === baseline() && baseline() !== current()) { <span class="tag">Baseline</span> }
            </li>
          }
        </ol>
      </section>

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

      <section class="card">
        <h2>Lessons finished on the phone</h2>
        @if (phoneLessons().length) {
          <div class="table-scroll">
          <table class="table stack-xs">
            <thead><tr><th>Finished</th><th>Lesson</th><th>Practice</th><th class="hide-xs">Time</th></tr></thead>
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
                        <span>📝 {{ w.title || 'Activity' }} · done on paper in {{ mins(w.seconds) }}</span>
                        <label class="chk">
                          Checked:
                          <select class="select sm" [value]="w.checked ?? ''" (change)="checkPaper(r.id, w.page, $event)" [attr.aria-label]="'Right answers in ' + (w.title || 'the paper activity')">
                            <option value="">not yet</option>
                            @for (n of upTo(w.items); track n) { <option [value]="n" [selected]="w.checked === n">{{ n }}</option> }
                          </select>
                          of {{ w.items }} right
                        </label>
                      </span>
                    }
                  </td>
                  <td class="small">{{ r.questions ? r.correct + ' of ' + r.questions + ' right first try' : 'No questions' }}</td>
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

      <section class="card">
        <h2>Checks</h2>
        @if (history().length) {
          <div class="table-scroll">
          <table class="table stack-xs">
            <thead><tr><th>Date</th><th>Check</th><th>Level</th><th>Result</th><th class="hide-xs">Note</th></tr></thead>
            <tbody>
              @for (a of history(); track a.id) {
                <tr>
                  <td>{{ a.date | date: 'd MMM y' }}</td>
                  <td>{{ a.type === 'placement' ? 'Reading level' : 'Timed reading' }}</td>
                  <td>
                    @if (a.previousLevel && a.previousLevel !== a.level) { <span class="small muted">{{ a.previousLevel }} → </span> }
                    <span class="lvl" [attr.data-level]="a.level">{{ a.level }}</span>
                  </td>
                  <td class="small">
                    @if (a.type === 'fluency') { {{ a.wcpm }} wcpm · {{ a.accuracy }}% } @else { — }
                  </td>
                  <td class="small muted hide-xs">{{ a.note || '—' }}</td>
                </tr>
              }
            </tbody>
          </table>
          </div>
        } @else {
          <div class="empty">No assessments yet. Start with a TaRL Literacy Assessment to set a baseline.</div>
        }
      </section>
    } @else {
      <div class="empty"><h2>Learner not found</h2><a routerLink="/app/learners">Back to learners</a></div>
    }
  `,
  styles: `
    .back { font-weight: 700; text-decoration: none; font-size: 14px; display: inline-block; margin-bottom: 10px; }
    .who { display: flex; gap: 14px; align-items: center; }
    .avatar { width: 60px; height: 60px; border-radius: 50%; background: var(--accent-tint); border: 1px solid var(--accent-tint-2); color: var(--title); display: grid; place-items: center; font: 700 26px var(--serif); }
    .row { display: flex; gap: 10px; flex-wrap: wrap; }
    .table-scroll { overflow-x: auto; margin: 0 -4px; padding: 0 4px; }
    .table-scroll td:first-child { white-space: nowrap; }
    section { margin-bottom: 20px; }
    h2 { font-family: var(--serif); font-size: 20px; margin-bottom: 16px; }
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
    .paper { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 4px; color: var(--ink-2); }
    .paper .chk { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; }
    .paper .select.sm { min-height: 30px; padding: 2px 8px; width: auto; }
    @media (pointer: coarse) { .paper .select.sm { min-height: 44px; } }
    .timed::before { content: '⏳ '; }
    .timed.late { color: var(--ink-2); }
    /* Phones: the level names fit under their circles; nothing to read under 12 px. */
    @media (max-width: 599px) { .lv, .tag { font-size: 12px; } }
  `,
})
export class LearnerDetail {
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  readonly id = input.required<string>();
  readonly levels = LEVELS;
  readonly learner = computed(() => this.data.learner(this.id()));
  readonly history = computed(() => this.data.assessmentsFor(this.id()));
  /** What the child finished on the family phone, newest first. */
  readonly phoneLessons = computed(() => {
    const titles = new Map(this.data.lessons().map((l) => [l.id, l.title]));
    return this.data
      .results()
      .filter((r) => r.learnerId === this.id())
      .map((r) => ({
        id: r.id,
        completedAt: r.completedAt,
        title: titles.get(r.lessonId) || 'A lesson that was removed',
        version: r.lessonVersion,
        correct: r.correct,
        questions: r.questions,
        minutes: r.seconds < 60 ? `${r.seconds} s` : `${Math.round(r.seconds / 60)} min`,
        timed: (r.parts ?? []).map((p) => ({ line: partTimeLine(p), late: p.kind === 'answer' && !p.inTime })),
        paper: r.paper ?? [],
      }));
  });
  readonly current = computed(() => (this.learner() ? levelIndex(this.learner()!.level) : -1));
  readonly baseline = computed(() => {
    const first = [...this.history()].reverse()[0];
    return first ? levelIndex(first.previousLevel ?? first.level) : -1;
  });
  readonly editing = signal<Learner | null>(null);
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

  startEdit(l: Learner): void {
    this.formError.set('');
    this.editing.set({ ...l });
  }

  async saveEdit(event?: Event): Promise<void> {
    const e = this.editing();
    if (!e) return;
    const name = e.name.trim();
    if (!name) return this.formError.set('Enter the child’s name.');
    this.formError.set('');
    let saved = false;
    await this.processing.run({
      title: `Saving ${name}'s details`,
      detail: `Grade ${e.grade}${e.caregiver.trim() ? ' · ' + e.caregiver.trim() : ''}`,
      from: event,
      run: async () => {
        // Saved in this browser first; the pop-up closes under the loader while it is sent on.
        if (!saved) this.data.updateLearner({ ...e, name, caregiver: e.caregiver.trim() });
        saved = true;
        this.editing.set(null);
        await this.data.flush();
      },
      done: { title: 'Details saved', detail: name },
    });
  }

  mins(seconds: number): string {
    return seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
  }

  upTo(n: number): number[] {
    return Array.from({ length: Math.max(0, n) + 1 }, (_, i) => i);
  }

  /** After checking the child's notebook or sheet: how many of the paper activity's questions were right. */
  async checkPaper(resultId: string, page: string, event: Event): Promise<void> {
    const v = (event.target as HTMLSelectElement).value;
    const checked = v === '' ? null : Number(v);
    await this.processing.run({
      title: checked === null ? 'Clearing the check' : `Saving: ${checked} right`,
      detail: 'Activity done on paper',
      from: event,
      run: () => this.data.checkPaper(resultId, page, checked),
      done: { title: checked === null ? 'Check cleared' : 'Check saved', detail: checked === null ? 'Not checked yet' : `${checked} right` },
    });
  }

  async remove(l: Learner, event?: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Remove ${l.name}?`,
      detail: 'All their reading checks are removed with them.',
      warning: 'This cannot be undone.',
      action: 'Remove child',
    });
    if (!ok) return;
    let removed = false;
    await this.processing.run({
      title: `Removing ${l.name}`,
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
      done: { title: `${l.name} removed`, detail: 'Their reading checks were removed too' },
    });
  }
}

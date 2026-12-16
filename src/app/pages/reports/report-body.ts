import { Component, computed, input } from '@angular/core';
import { Report, ReportFigures, figure, outOf } from '../../core/reports';
import { dayLabel } from '../../core/time';

/** A share of a whole as a thin bar with its number: the number is the figure, the bar only helps the eye. */
@Component({
  selector: 'pl-share',
  template: `<span class="n">{{ text() }}</span>@if (value() !== null) { <span class="t" aria-hidden="true"><i [style.width.%]="width()"></i></span> }`,
  styles: `
    :host { display: inline-grid; grid-template-columns: 62px 84px; gap: 10px; align-items: center; justify-content: end; }
    .n { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; }
    .t { height: 6px; border-radius: 3px; background: var(--mint-2); overflow: hidden; }
    i { display: block; height: 100%; border-radius: 3px; background: var(--teal); }
    @media (max-width: 599px) { :host { grid-template-columns: auto; } .t { display: none; } }
  `,
})
export class Share {
  readonly value = input.required<number | null>();
  readonly text = computed(() => figure(this.value(), 'pct'));
  readonly width = computed(() => Math.min(100, this.value() ?? 0));
}

/** The report's three sections, in AHA's order and words (answer to Q24). */
@Component({
  selector: 'pl-report-body',
  imports: [Share],
  template: `
    @let f = figures();
    @if (report().lines.length && (report().months.length > 1 || report().byCenter.length)) {
      <section class="card sec" aria-labelledby="rb-sum">
        <h2 id="rb-sum" class="adm-card-title">{{ report().byCenter.length ? 'Each center' : 'Each month' }}</h2>
        <div class="table-scroll wide">
          <table class="table sum">
            <thead><tr><th>Indicator</th>
              @if (report().byCenter.length) { @for (c of report().byCenter; track c.id) { <th class="num">{{ c.name }}</th> } }
              @else { @for (m of report().months; track m.month) { <th class="num">{{ m.name }}</th> } }
              <th class="num">{{ report().byCenter.length ? 'All centers' : 'Whole period' }}</th></tr></thead>
            <tbody>
              @for (g of groups(); track g.section) {
                <tr class="grp"><th [attr.colspan]="columns()" scope="colgroup">{{ g.section }}</th></tr>
                @for (l of g.lines; track l.name) {
                  <tr><td>{{ l.name }}</td>
                    @for (v of report().byCenter.length ? l.centers : l.months; track $index) { <td class="num">{{ figure(v, l.unit) }}</td> }
                    <td class="num all">{{ figure(l.total, l.unit) }}</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
      </section>
    }

    <section class="card sec" aria-labelledby="rb-1">
      <h2 id="rb-1" class="adm-card-title">I. Learner Profiles &amp; Demographics</h2>
      <div class="two">
        <div class="table-box">
          <h3>Enrolled and active, by tier</h3>
          <table class="table"><thead><tr><th>Tier</th><th class="num">Enrolled</th><th class="num">Active</th><th class="num">Left</th></tr></thead>
            <tbody>
              @for (t of f.tiers; track t.tier) { <tr><td>{{ t.tier }}</td><td class="num">{{ figure(t.enrolled) }}</td><td class="num">{{ figure(t.active) }}</td><td class="num">{{ figure(t.left) }}</td></tr> }
              <tr class="total"><td>Total</td><td class="num">{{ figure(f.enrolled) }}</td><td class="num">{{ figure(f.active) }}</td><td class="num">{{ figure(f.out.total) }}</td></tr>
            </tbody></table>
        </div>
        <div class="table-box">
          <h3>Reasons for leaving</h3>
          @if (f.reasons.length) {
            <table class="table"><thead><tr><th>Reason</th><th class="num">Dropped</th><th class="num">Withdrawn</th><th class="num">Inactive</th></tr></thead>
              <tbody>
                @for (r of f.reasons; track r.reason) { <tr><td>{{ r.reason }}</td><td class="num">{{ figure(r.dropped) }}</td><td class="num">{{ figure(r.withdrawn) }}</td><td class="num">{{ figure(r.inactive) }}</td></tr> }
                <tr class="total"><td>Total</td><td class="num">{{ figure(f.out.dropped) }}</td><td class="num">{{ figure(f.out.withdrawn) }}</td><td class="num">{{ figure(f.out.inactive) }}</td></tr>
              </tbody></table>
          } @else { <p class="none">No one left in {{ report().period }}.</p> }
        </div>
      </div>
      <h3>Active over target, by program</h3>
      <div class="table-scroll">
        <table class="table stack-xs"><thead><tr><th>Program</th><th class="num">Enrolled</th><th class="num">Active</th><th class="num">Target</th><th class="num">Active over target</th></tr></thead>
          <tbody>
            @for (p of f.programs; track p.program) {
              <tr><td>{{ p.program }}</td><td class="num" data-label="Enrolled">{{ figure(p.enrolled) }}</td><td class="num" data-label="Active">{{ figure(p.active) }}</td><td class="num" data-label="Target">{{ figure(p.target) }}</td><td class="num" data-label="Over target"><pl-share [value]="over(p.activeOfTarget, p.target)" /></td></tr>
            } @empty { <tr><td colspan="5" class="none">No classes in this period.</td></tr> }
            @if (f.target !== null) { <tr class="total"><td>Programs with a target</td><td></td><td class="num" data-label="Active">{{ figure(f.activeOfTarget) }}</td><td class="num" data-label="Target">{{ figure(f.target) }}</td><td class="num" data-label="Over target"><pl-share [value]="over(f.activeOfTarget, f.target)" /></td></tr> }
          </tbody></table>
      </div>
    </section>

    <section class="card sec" aria-labelledby="rb-2">
      <h2 id="rb-2" class="adm-card-title">II. Implementing Hours</h2>
      <h3>Implemented hours over target hours, by program</h3>
      <div class="table-scroll">
        <table class="table stack-xs"><thead><tr><th>Program</th><th class="num">Sessions</th><th class="num">Implemented hours</th><th class="num">Target hours</th><th class="num">Reach</th></tr></thead>
          <tbody>
            @for (p of f.reach; track p.program) {
              <tr><td>{{ p.program }}</td><td class="num" data-label="Sessions">{{ figure(p.sessions) }}</td><td class="num" data-label="Hours">{{ figure(p.hours, 'hours') }}</td><td class="num" data-label="Target">{{ figure(p.target, 'hours') }}</td><td class="num" data-label="Reach"><pl-share [value]="p.reach" /></td></tr>
            } @empty { <tr><td colspan="5" class="none">No sessions logged in {{ report().period }}.</td></tr> }
          </tbody></table>
      </div>
      <div class="two">
        <div class="table-box">
          <h3>Teacher effort</h3>
          <table class="table"><thead><tr><th>Teacher</th><th class="num">Sessions</th><th class="num">Hours taught</th></tr></thead>
            <tbody>
              @for (t of f.teachers; track t.id) { <tr><td>{{ t.name }}@if (!t.approved) { <span class="adm-sub">Not approved yet</span> }</td><td class="num">{{ figure(t.sessions) }}</td><td class="num">{{ figure(t.hours, 'hours') }}</td></tr> }
              <tr class="total"><td>All teachers</td><td class="num">{{ figure(f.taught.sessions) }}</td><td class="num">{{ figure(f.taught.hours, 'hours') }}</td></tr>
            </tbody></table>
        </div>
        <div class="table-box">
          <h3>Hours the learners received, by grade level</h3>
          <table class="table"><thead><tr><th>Grade level</th><th class="num">Learners</th><th class="num">Total hours</th><th class="num">Average</th></tr></thead>
            <tbody>
              @for (g of f.grades; track g.grade) { <tr><td>{{ g.grade }}</td><td class="num">{{ figure(g.learners) }}</td><td class="num">{{ figure(g.hours, 'hours') }}</td><td class="num">{{ figure(g.average, 'hours') }}</td></tr> }
              <tr class="total"><td>All learners</td><td class="num">{{ figure(f.exposure.learners) }}</td><td class="num">{{ figure(f.exposure.hours, 'hours') }}</td><td class="num">{{ figure(f.exposure.average, 'hours') }}</td></tr>
            </tbody></table>
        </div>
      </div>
      @if (f.learners.length) {
        <details><summary>Hours of each learner ({{ f.learners.length }})</summary>
          <div class="table-scroll">
            <table class="table stack-xs"><thead><tr><th>Learner</th><th>Grade</th><th>Classes</th><th class="num">Days present</th><th class="num">Hours</th></tr></thead>
              <tbody>@for (l of f.learners; track $index) { <tr><td>{{ l.name }}</td><td data-label="">{{ l.grade }}</td><td data-label="">{{ l.classes || '—' }}</td><td class="num" data-label="Days">{{ figure(l.present) }}</td><td class="num" data-label="Hours">{{ figure(l.hours, 'hours') }}</td></tr> }</tbody></table>
          </div>
        </details>
      }
    </section>

    <section class="card sec" aria-labelledby="rb-3">
      <h2 id="rb-3" class="adm-card-title">III. Center Progression &amp; Engagement Outcomes</h2>
      <h3>Retention, completion and attendance, by program</h3>
      <div class="table-scroll">
        <table class="table stack-xs"><thead><tr><th>Program</th><th class="num">Enrolled</th><th class="num">Retention</th><th class="num">Completion</th><th class="num">Class days</th><th class="num">Attendance</th></tr></thead>
          <tbody>
            @for (p of f.programs; track p.program) {
              <tr><td>{{ p.program }}</td><td class="num" data-label="Enrolled">{{ figure(p.enrolled) }}</td><td class="num" data-label="Retention">{{ figure(p.retention, 'pct') }}</td><td class="num" data-label="Completion">{{ figure(p.completion, 'pct') }}</td><td class="num" data-label="Class days">{{ figure(p.classDays) }}</td><td class="num" data-label="Attendance"><pl-share [value]="p.attendance" /></td></tr>
            }
            <tr class="total"><td>All programs</td><td class="num" data-label="Enrolled">{{ figure(f.enrolled) }}</td><td class="num" data-label="Retention">{{ figure(f.retention, 'pct') }}</td><td class="num" data-label="Completion">{{ figure(f.completion, 'pct') }}</td><td></td><td class="num" data-label="Attendance"><pl-share [value]="f.attendance" /></td></tr>
          </tbody></table>
      </div>
      @if (f.sessions.length) {
        <details><summary>Attendance of each session ({{ f.sessions.length }})</summary>
          <div class="table-scroll">
            <table class="table stack-xs"><thead><tr><th>Day</th><th>Class</th><th class="num">Enrolled</th><th class="num">Present</th><th class="num">Excused</th><th class="num">Absent</th><th class="num">Attendance</th></tr></thead>
              <tbody>@for (s of f.sessions; track $index) { <tr><td>{{ dayLabel(s.date) }}</td><td data-label="">{{ s.cls }}<span class="adm-sub">{{ s.program }}</span></td><td class="num" data-label="Enrolled">{{ s.enrolled }}</td><td class="num" data-label="P">{{ s.p }}</td><td class="num" data-label="E">{{ s.e }}</td><td class="num" data-label="A">{{ s.a }}</td><td class="num" data-label="">{{ figure(s.rate, 'pct') }}</td></tr> }</tbody></table>
          </div>
        </details>
      }
      <div class="two">
        <div class="table-box">
          <h3>Impact</h3>
          <table class="table"><thead><tr><th>Learners who</th><th class="num">Learners</th><th class="num">Percentage</th></tr></thead>
            <tbody>
              <tr><td>moved up a program level</td><td class="num nowrap">{{ outOf(f.movedUp) }}</td><td class="num">{{ figure(f.movedUp.rate, 'pct') }}</td></tr>
              <tr><td>improved from Baseline to Endline</td><td class="num nowrap">{{ outOf(f.improved) }}</td><td class="num">{{ figure(f.improved.rate, 'pct') }}</td></tr>
              @for (g of f.improvedByGrade; track g.grade) { <tr class="in"><td>{{ g.grade }}</td><td class="num nowrap">{{ outOf(g) }}</td><td class="num">{{ figure(g.rate, 'pct') }}</td></tr> }
            </tbody></table>
          @if (f.milestones.length) {
            <h3>Milestones reached so far</h3>
            <table class="table"><tbody>@for (m of f.milestones; track m.name) { <tr><td>{{ m.name }}</td><td class="num">{{ figure(m.learners) }}</td></tr> }</tbody></table>
          }
        </div>
        <div class="table-box">
          <h3>Stakeholders actively engaged</h3>
          <table class="table"><tbody>
            <tr><td>Volunteers<span class="adm-sub">Super Parents who came · {{ figure(f.stakeholders.volunteerHours, 'hours') }} hours</span></td><td class="num">{{ figure(f.stakeholders.volunteers) }}</td></tr>
            <tr><td>Parents<span class="adm-sub">Present in ABKS or Suporta Eskwela Club</span></td><td class="num">{{ figure(f.stakeholders.parents) }}</td></tr>
            <tr><td>Community partners@if (f.stakeholders.partners.length) { <span class="adm-sub">{{ f.stakeholders.partners.join(', ') }}</span> }</td><td class="num">{{ figure(f.stakeholders.partners.length) }}</td></tr>
          </tbody></table>
          <ng-content />
        </div>
      </div>
    </section>

    <details class="card how"><summary>How each figure is counted</summary><ul>@for (h of report().how; track h) { <li>{{ h }}</li> }</ul></details>
  `,
  styles: `
    :host { display: grid; gap: 18px; }
    .sec { padding: 22px; }
    h3 { margin: 22px 0 6px; font-size: 15px; font-weight: 700; color: var(--ink-2); }
    .adm-card-title + h3, .two > div > h3:first-child { margin-top: 4px; }
    .two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 8px 36px; margin-top: 18px; align-items: start; }
    .adm-card-title + .two { margin-top: 0; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .nowrap { white-space: nowrap; }
    tr.total td { font-weight: 700; background: color-mix(in srgb, var(--mint) 38%, transparent); }
    tr.in td:first-child { padding-left: 28px; color: var(--ink-2); }
    .none { padding: 14px 12px; color: var(--muted); }
    .wide { overflow-x: auto; }
    .sum { min-width: 560px; }
    .sum td:first-child, .sum th:first-child { position: sticky; left: 0; background: var(--white); min-width: 220px; }
    .sum .all { font-weight: 700; background: color-mix(in srgb, var(--mint) 38%, transparent); }
    .sum .grp th { padding-top: 18px; font-family: var(--serif); font-size: 15px; text-transform: none; letter-spacing: 0; color: var(--teal-dark); text-align: left; }
    details { margin-top: 14px; }
    summary { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; color: var(--teal-dark); cursor: pointer; }
    summary::before { content: ''; width: 8px; height: 8px; margin: 0 12px 2px 4px; border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(-45deg); transition: transform .18s ease-out; }
    details[open] > summary::before { transform: rotate(45deg); }
    .how { margin: 0; padding: 10px 22px; }
    .how ul { display: grid; gap: 8px; margin: 4px 0 14px; padding-left: 20px; max-width: 78ch; color: var(--ink-2); }
    @media (max-width: 599px) { .sec { padding: 16px 14px; } }
    @media (prefers-reduced-motion: reduce) { summary::before { transition: none; } }
  `,
})
export class ReportBody {
  readonly report = input.required<Report>();
  readonly figures = computed<ReportFigures>(() => this.report().figures);
  readonly columns = computed(() => 2 + (this.report().byCenter.length || this.report().months.length));
  readonly groups = computed(() => {
    const out: { section: string; lines: Report['lines'] }[] = [];
    for (const l of this.report().lines) {
      if (out.at(-1)?.section !== l.section) out.push({ section: l.section, lines: [] });
      out.at(-1)!.lines.push(l);
    }
    return out;
  });
  readonly figure = figure;
  readonly outOf = outOf;
  readonly dayLabel = dayLabel;
  readonly over = (n: number, of: number | null) => (of ? Math.round((n / of) * 1000) / 10 : null);
}

import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AdminClass, AdminStudent, ENROLL_LABEL, Enrollment, EnrollStatus, OUT_STATUSES, OffInput, StudentPatch, formalName } from '../../core/admin-models';
import { LADDER, levelText, levelWord, levelsOf } from '../../core/literacy';
import { GRADES, LEVELS, LEVEL_FIL, Level, gradeText, plural } from '../../core/models';
import { STUDENT_OFF, fmtDay, fullName, joinNames, markOf, monthOf, offLabel, own, phDay } from '../../core/people';
import { todayPh } from '../../core/time';
import { FormDialog } from '../../shared/form-dialog';
import { FamilyData, classesNow } from '../../shared/people/family-data';
import { FamilyOn } from '../../shared/people/family-on';
import { Effect, OffWindow, ReasonGroup } from '../../shared/people/off-window';
import {
  Act, Col, Filter, LATELY, LIST_GUIDES, PeopleConfig, Topic, col, extraStats, levelCell, markCell, markSort, markTags, none, optionsOf, pairs, pill, tally, text,
} from '../../shared/people/people-model';
import { PeoplePage } from '../../shared/people/people-page';

const FOR_REPORT = 'The reason in a few words, for the report';
const REASONS: ReasonGroup[] = [
  {
    label: 'Counted in AHA’s monthly report',
    three: true,
    list: [
      { key: 'dropped', title: 'Dropped', ask: FOR_REPORT, needed: 'Write why the child dropped.' },
      { key: 'withdrawn', title: 'Withdrawn', ask: FOR_REPORT, needed: 'Write why the child was withdrawn.' },
      { key: 'inactive', title: 'Inactive', ask: FOR_REPORT, needed: 'Write why the child is inactive.' },
    ],
  },
  {
    label: 'Not counted in the report',
    list: [
      { key: 'moving', title: 'Moving to another center', text: 'Next, activate the family at the new center.' },
      { key: 'mistake', title: 'Added by mistake', text: 'This record should not exist.' },
    ],
  },
];

const GUIDES: Topic[] = [
  {
    title: 'Move a child to another center',
    text: 'A family’s phone follows one center, so a child changes center together with the whole family.',
    steps: [
      "In the child's row, open **Actions** and choose **Make inactive**.",
      'Choose the reason **Moving to another center**.',
      'Close this list and open the **Inactive** card.',
      'In the child’s row, open **Actions** and choose **Activate again**, then the new center.',
    ],
    after: 'Brothers and sisters go along, and a class can be chosen for each. Assessments and lesson results go with them.',
  },
  {
    title: 'Bring a child back to the old classes',
    steps: ['Open the **Inactive** card.', 'In the child’s row, open **Actions** and choose **Activate again**.', 'Keep **Back to the old center**. The old classes are ticked: untick one the child no longer goes to.'],
    after: 'When the whole family was made inactive, bring everyone back at once on the **Parents and families** page.',
  },
  {
    title: 'What AHA’s monthly report counts',
    points: [
      '**Dropped**, **Withdrawn** and **Inactive** are AHA’s own words. The report of that month counts the child, with the reason you write.',
      '**Moving to another center** and **Added by mistake** are not counted.',
    ],
    after: 'The report counts by class, so a child without a class is not in it.',
  },
  {
    title: 'Add a child',
    steps: ['Open **Actions** at the top of the page and choose **Add a family**.', 'Write the parent and up to 8 children. A child already in Students is found by name, so nobody is added twice.'],
    after: 'Children on AHA’s Centralized Database come in with **Import learners**, in the same panel.',
  },
  {
    title: 'Give a child a class',
    text: 'A child can be in several classes, for example Achievers English and SEL.',
    steps: ['In the child’s row, open **Actions** and choose **Choose classes**.', 'Choose the class and the first day, then **Add**.'],
  },
  {
    title: 'When a child leaves only one class',
    steps: ['In the child’s row, open **Actions** and choose **Choose classes**.', 'Beside the class, choose **End…**, then how it ended and the day.'],
    after: 'The child stays active in the other classes. **Active again** brings the child back into the class.',
  },
  {
    title: 'Where the levels come from',
    text: 'The Pagbasa and Reading levels change by themselves with the teacher’s TaRL assessments and recorded moves.',
    after: 'A wrong level can be corrected under **Change details**.',
  },
  {
    title: 'What “New” and “Moved here” mean',
    points: [
      '**New**: added to Pocket Lessons in the last 14 days.',
      '**Moved here**: came from another center in the last 14 days. The old center is written under the day.',
      '**Active again**: came back to the same center in the last 14 days.',
    ],
    after: 'After 14 days the mark goes away. For a child who moved, the day and the old center stay readable.',
  },
  ...LIST_GUIDES,
  {
    title: 'When a child’s record can be deleted',
    text: 'Children are made inactive, not deleted, so their assessments and attendance stay.',
    points: [
      'A child **added by mistake**, with no records, can be deleted for good.',
      'When a parent asks AHA to erase their information (consent form, clause 7), choose **Erase at the parent’s request**. The names go; the numbers in the totals stay.',
    ],
    after: 'Both are under **Actions** in the Inactive list.',
  },
];

/**
 * A-16 Students: a card per center, each center's children as a school register, and the inactive ones. A child can be in
 * several classes, so several programs (Plan 02). Made inactive in AHA's own words (Plan 13, step 17), and active again at
 * the old center, or with the whole family at a new one.
 */
@Component({
  selector: 'pl-admin-students',
  imports: [FormsModule, FormDialog, PeoplePage, OffWindow, FamilyOn],
  template: `
    <pl-people [cfg]="cfg()" [centers]="centers()" [active]="active()" [inactive]="inactive()" [loaded]="loaded()" [error]="error()" />

    @if (editing(); as e) {
      <pl-form-dialog #fd [title]="'Change ' + full(e)" [lead]="e.center + (e.parentName ? ' · parent: ' + e.parentName : '')" [width]="620" (closed)="editing.set(null)">
        <form (ngSubmit)="saveEdit($event)" novalidate>
          <div class="dlg-grid">
            <div class="name3 span">
              <label class="field"><span>Surname</span><input class="input" name="sn" [(ngModel)]="form.surname" maxlength="80" autocomplete="off" /></label>
              <label class="field"><span>First name</span><input class="input" name="n" [(ngModel)]="form.name" maxlength="60" autocomplete="off" /></label>
              <label class="field"><span>M.I.</span><input class="input" name="mi" [(ngModel)]="form.middleInitial" maxlength="10" autocomplete="off" /></label>
            </div>
            <label class="field"><span>Grade</span>
              <select class="select" name="g" [(ngModel)]="form.grade">
                @if (form.grade === 0) { <option [ngValue]="0">Not set yet</option> }
                @for (g of grades; track g) { <option [ngValue]="g">Grade {{ g }}</option> }
              </select>
            </label>
            <label class="field"><span>School</span><input class="input" name="sch" [(ngModel)]="form.school" maxlength="160" placeholder="e.g. Tondo Elementary School" /></label>
            <label class="field"><span>Pagbasa level</span>
              <select class="select" name="pl" [(ngModel)]="form.pagbasaLevel">
                <option [ngValue]="null">Not assessed yet</option>
                @for (lv of levels; track lv) { <option [ngValue]="lv">{{ word('Pagbasa', lv) }}</option> }
              </select>
            </label>
            <label class="field"><span>Reading level</span>
              <select class="select" name="rl" [(ngModel)]="form.readingLevel">
                <option [ngValue]="null">Not assessed yet</option>
                @for (lv of levels; track lv) { <option [ngValue]="lv">{{ lv }}</option> }
              </select>
            </label>
          </div>
          <p class="hint dlg-note">The levels change by themselves with the teacher’s assessments and recorded moves. Change one here only to correct it.</p>
          <label class="check"><input type="checkbox" name="as" [(ngModel)]="form.assentSigned" /><span>Assent form signed (paper)</span></label>
          <p class="hint">{{ e.parentConsent ? 'The parent’s consent form was signed on ' + day(e.parentConsent) + '.' : 'The parent’s consent form is not recorded yet (Parents and families → Change details).' }}</p>
          <p class="hint dlg-note">At {{ e.center }}. For another center, make the child inactive first, then activate the family there.</p>
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save changes</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    @if (choosing(); as s) {
      <pl-form-dialog #cd [title]="'Choose classes for ' + full(s)" [lead]="s.center + '. A child can be in several classes. Each change here saves at once.'" [width]="700" (closed)="choosingId.set(null)">
        <div class="enr">
          @for (en of enrollments(); track en.id) {
            <div class="enr-row" [class.ended]="en.status !== 'active'">
              <span class="enr-text">
                <strong>{{ en.className }} <span>· {{ en.program }}</span></strong>
                <span class="small muted">{{ yearOf(en) }}From {{ day(en.startedOn) }}{{ en.endedOn ? ' to ' + day(en.endedOn) : '' }}</span>
                @if (en.reason) { <span class="small">{{ en.reason }}</span> }
              </span>
              <span class="pill" [class.pill-teal]="en.status === 'active'" [class.pill-grey]="en.status !== 'active'">{{ statusLabel[en.status] }}</span>
              @if (en.status === 'active') { <button type="button" class="btn btn-ghost btn-sm" (click)="startEnd(en)" [disabled]="busy()">End…</button> }
              @else if (open(en)) { <button type="button" class="btn btn-ghost btn-sm" (click)="setEnrollment(en, { status: 'active' }, $event)" [disabled]="busy()">Active again</button> }
            </div>
            @if (ending()?.id === en.id) {
              <div class="enr-end">
                <label class="field"><span>How it ended</span>
                  <select class="select" name="es" [(ngModel)]="endForm.status">
                    <option value="finished">Finished the program</option>
                    <option value="dropped">Dropped</option>
                    <option value="withdrawn">Withdrawn</option>
                    <option value="inactive">Inactive</option>
                    <option value="moved">Moved to another class</option>
                  </select>
                </label>
                <label class="field"><span>{{ endForm.status === 'inactive' ? 'Since' : 'On' }}</span><input class="input" type="date" name="ed" [max]="today" [(ngModel)]="endForm.endedOn" /></label>
                <label class="field span"><span>Reason {{ needsReason(endForm.status) ? '' : '(optional)' }}</span><input class="input" name="er" [(ngModel)]="endForm.reason" maxlength="200" placeholder="e.g. The family moved away" /></label>
                @if (needsReason(endForm.status)) {
                  <span class="hint span">Only for this class. The child’s row stays in its tracker, marked {{ statusLabel[endForm.status] }} from this day, with the reason.</span>
                }
                <div class="enr-btns span">
                  <button type="button" class="btn btn-ghost btn-sm" (click)="ending.set(null)">Cancel</button>
                  <button type="button" class="btn btn-primary btn-sm" (click)="saveEnd(en, $event)" [disabled]="busy()">Save</button>
                </div>
              </div>
            }
          } @empty { <p class="muted">Not in a class yet.</p> }
          @if (addable().length) {
            <div class="enr-add">
              <label class="field"><span>Add to a class</span>
                <select class="select" name="ac" [(ngModel)]="addForm.classId">
                  <option value="" disabled>Choose a class</option>
                  @for (c of addable(); track c.id) { <option [value]="c.id">{{ c.name }} · {{ c.program }}</option> }
                </select>
              </label>
              <label class="field"><span>From</span><input class="input" type="date" name="ad" [(ngModel)]="addForm.startedOn" /></label>
              <button type="button" class="btn btn-ghost" (click)="addEnrollment($event)" [disabled]="busy() || !addForm.classId">Add</button>
            </div>
          }
        </div>
        @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
        <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="cd.close()">Done</button></div>
      </pl-form-dialog>
    }

    @if (turning(); as s) {
      <pl-off-window
        [title]="'Make ' + full(s) + ' inactive'" lead="Nothing is deleted. The child can be activated again at any time." [groups]="reasons" [effects]="offEffects()"
        [busy]="busy()" [error]="formError()" (send)="makeInactive(s, $event.input, $event.event)" (closed)="turning.set(null)"
      />
    }

    @if (back(); as b) {
      <pl-family-on [family]="b" [centers]="centers()" [classes]="classes()" [(place)]="place" [(to)]="to" [busy]="busy()" [error]="formError()" (send)="activate(b, $event.on, $event.event)" (closed)="back.set(null)" />
    }
  `,
  styles: `
    .name3 { display: grid; grid-template-columns: 1fr 1fr 84px; gap: 12px; }
    .check { display: inline-flex; gap: 8px; align-items: center; min-height: 40px; font-weight: 600; margin-top: 6px; }
    .check input { width: 18px; height: 18px; accent-color: var(--accent); }
    .enr { display: grid; gap: 8px; }
    .enr-row { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border: 1px solid var(--line-strong); border-radius: 11px; }
    .enr-row.ended { background: var(--surface-2); border-color: var(--line); }
    .enr-row.ended strong { color: var(--ink-2); }
    .enr-text { display: grid; gap: 1px; flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .enr-text strong { font-size: 15px; }
    .enr-text strong span { font-weight: 400; color: var(--muted); }
    .enr-end { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 14px; border-radius: 11px; background: var(--accent-tint); }
    .enr-end .span { grid-column: 1 / -1; }
    .enr-btns { display: flex; justify-content: flex-end; gap: 8px; }
    .enr-add { display: grid; grid-template-columns: minmax(0, 1fr) 170px auto; gap: 10px; align-items: end; margin-top: 6px; padding-top: 14px; border-top: 1px solid var(--line); }
    @media (max-width: 599px) {
      .name3 { grid-template-columns: 1fr 1fr; }
      .enr-row { flex-wrap: wrap; }
      .enr-text { flex-basis: 100%; }
      .enr-add, .enr-end { grid-template-columns: 1fr; }
    }
  `,
})
export class AdminStudentsPage extends FamilyData {
  readonly grades = GRADES;
  readonly levels = LEVELS;
  readonly word = levelWord;
  readonly reasons = REASONS;
  readonly full = fullName;
  readonly day = fmtDay;
  readonly today = todayPh();
  readonly statusLabel = ENROLL_LABEL;
  private readonly page = viewChild<PeoplePage<AdminStudent>>(PeoplePage);

  readonly active = computed(() => this.students().filter((s) => !s.left));
  readonly inactive = computed(() => this.students().filter((s) => s.left));

  // ---------------------------------------------------------------- the page and its lists
  readonly cfg = computed<PeopleConfig<AdminStudent>>(() => {
    const classes = this.classes();
    const grade: Filter<AdminStudent> = {
      key: 'grade', label: 'Grade', all: 'All grades', width: 180,
      options: (rows) => [...new Set(rows.map((s) => s.grade))].sort((a, b) => a - b).map((g) => ({ value: gradeText(g), label: gradeText(g) })),
      match: (s, v) => gradeText(s.grade) === v,
    };
    const search = (s: AdminStudent) => `${fullName(s)} ${formalName(s)} ${s.parentName ?? ''}`;
    return {
      key: 'students',
      title: 'Students',
      offTitle: 'Inactive students',
      unit: ['child', 'children'],
      marked: 'new and moved children stay marked for 14 days',
      quiet: `No one new ${LATELY}`,
      id: (s) => s.id,
      centerId: (s) => s.centerId,
      search: 'Child or parent, in every center',
      filters: [grade, LEVEL],
      stats: (rows) => tally(rows, [['In a class', (s) => classesNow(s).length > 0], ['No class yet', (s) => !classesNow(s).length], ['Assent signed', (s) => !!s.assentSigned], ['Not assessed yet', (s) => !levelsOf(s).length]]),
      news: (rows) => markTags(rows.map((s) => markOf(s)), ['new', 'moved', 'back']),
      offStats: (rows) => [
        ...tally(rows, [['Dropped', (s) => why(s) === 'dropped'], ['Withdrawn', (s) => why(s) === 'withdrawn'], ['Inactive', (s) => why(s) === 'inactive'], ['Moving centers', (s) => why(s) === 'moving']]),
        ...extraStats(rows, [['Added by mistake', (s: AdminStudent) => why(s) === 'mistake'], ['Graduated', (s: AdminStudent) => why(s) === 'graduated'], ['Left', (s: AdminStudent) => why(s) === '']]),
      ],
      list: {
        search: 'Child or parent',
        searchWidth: 250,
        text: search,
        filters: [
          {
            key: 'class', label: 'Class', all: 'All classes', width: 190,
            // Every class of the center, also one without children.
            options: (rows) => classes.filter((c) => rows.some((s) => s.centerId === c.centerId)).map((c) => ({ value: c.id, label: `${c.name} · ${c.program}` })).sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true })),
            match: (s, v) => classesNow(s).some((e) => e.classId === v),
          },
          { ...grade, width: 150 },
          { ...LEVEL, width: 160 },
        ],
        shows: [
          { key: '', label: 'Everyone', match: () => true },
          { key: 'new', label: 'New', match: (s) => markOf(s)?.kind === 'new' },
          { key: 'moved', label: 'Moved here', match: (s) => markOf(s)?.kind === 'moved' },
          { key: 'back', label: 'Active again', rare: true, match: (s) => markOf(s)?.kind === 'back' },
          { key: 'free', label: 'No class yet', match: (s) => !classesNow(s).length },
        ],
        sort: { key: 'name' },
        cols: [
          ...NAMES,
          col('grade', 'Grade', 'At school', 74, (s) => text(s.grade || null), { phoneW: 78, num: true, sort: (s) => s.grade || null }),
          col('school', 'School', 'At school', 206, (s) => text(s.school), { sort: (s) => s.school }),
          col('pagbasa', 'Pagbasa level', 'Learning', 160, (s) => levelCell(s.pagbasaLevel, LEVEL_FIL), { sort: (s) => step(s.pagbasaLevel) }),
          col('reading', 'Reading level', 'Learning', 150, (s) => levelCell(s.readingLevel), { sort: (s) => step(s.readingLevel) }),
          col('classes', 'Classes', 'Learning', 210, (s) => pairs(classesNow(s).map((e) => [e.className, e.program]), 'No class yet'), { sort: (s) => classesNow(s)[0]?.className }),
          col('parent', 'Parent', 'Family', 138, (s) => (s.parentName ? text(s.parentName) : none('No family yet')), { sort: (s) => s.parentName }),
          col('assent', 'Assent form', 'Family', 118, (s) => (s.assentSigned ? text('Signed') : pill('sun', 'Not yet', 'clock')), { sort: (s) => (s.assentSigned ? 'Signed' : 'Not yet') }),
          col('added', 'Date added', 'Record at this center', 116, (s) => text(fmtDay(phDay(s.createdAt))), { phoneW: 112, sort: (s) => s.createdAt }),
          col('mark', 'New or moved', 'Record at this center', 222, (s) => markCell(markOf(s)), { sort: (s) => markSort(markOf(s)) }),
        ],
        count: (rows) => plural(rows.length, 'child', 'children'),
        name: fullName,
        who: (s) => `${gradeText(s.grade)} · ${s.center}`,
        acts: (s) => this.rowActs(s),
        empty: 'No children at this center yet. Add a family with the Actions button.',
      },
      off: {
        search: 'Child or parent',
        searchWidth: 250,
        text: search,
        filters: [
          { key: 'center', label: 'Old center', all: 'All centers', width: 200, options: (rows) => optionsOf(rows.map((s) => s.center)), match: (s, v) => s.center === v },
          { key: 'reason', label: 'Reason', all: 'All reasons', width: 200, options: (rows) => optionsOf(rows.map((s) => offLabel(STUDENT_OFF, why(s)))), match: (s, v) => offLabel(STUDENT_OFF, why(s)) === v },
        ],
        shows: [],
        sort: { key: 'since', desc: true },
        cols: [
          ...NAMES,
          col('center', 'Old center', 'Before', 200, (s) => text(s.center), { sort: (s) => s.center }),
          col('classes', 'Old classes', 'Before', 210, (s) => pairs((s.inactive?.classes ?? []).map((c) => [c.name, c.program]), 'None')),
          col('reason', 'Reason', 'Inactive', 190, (s) => text(offLabel(STUDENT_OFF, why(s))), { sort: (s) => offLabel(STUDENT_OFF, why(s)) }),
          col('since', 'Since', 'Inactive', 116, (s) => text(fmtDay(s.inactive?.since)), { phoneW: 112, sort: (s) => s.inactive?.since }),
          col('note', 'In a few words', 'Inactive', 262, (s) => text(s.inactive?.note)),
        ],
        count: (rows) => plural(rows.length, 'child', 'children'),
        name: fullName,
        who: (s) => `${gradeText(s.grade)} · was at ${s.center}`,
        acts: (s) => this.offActs(s),
        empty: 'Nobody is inactive.',
      },
      acts: (centerId) => [
        { icon: 'plus', title: 'Add a family', text: 'One account for parent and children', run: () => void this.router.navigate(['/admin/families'], { queryParams: { add: 1, center: centerId } }) },
        { icon: 'import', title: 'Import learners', text: 'From AHA’s Centralized Database', run: () => void this.router.navigate(['/admin/import']) },
      ],
      guides: GUIDES,
    };
  });

  private rowActs(s: AdminStudent): Act[] {
    const n = classesNow(s).length;
    return [
      { icon: 'pencil', title: 'Change details', text: 'Name, grade, school and level', run: () => this.openEdit(s) },
      { icon: 'board', title: 'Choose classes', text: n ? `${plural(n, 'class', 'classes')} now` : 'No class yet', run: () => this.choose(s) },
      { icon: 'pause', title: 'Make inactive', text: 'Records stay. Can be activated again.', run: () => this.turnOff(s) },
    ];
  }

  private offActs(s: AdminStudent): Act[] {
    const can = !!s.inactive?.canDelete;
    return [
      { icon: 'back', title: 'Activate again', text: s.familyId ? `At ${s.center}, or with the family at a new center` : `At ${s.center}, or at a new center`, run: () => this.openChild(s) },
      {
        icon: 'bin', title: 'Delete for good', off: !can, run: (e) => void this.remove(s, e),
        text: can ? 'Added by mistake, with no records.' : why(s) === 'mistake' ? 'Not possible: this child has records.' : 'Only for a child added by mistake, with no records.',
      },
      { icon: 'eraser', title: 'Erase at the parent’s request', text: 'Consent form, clause 7. The names go, the numbers stay.', run: (e) => void this.erase(s, e) },
    ];
  }

  constructor() {
    super();
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    void this.load().then(() => {
      // "18 children" of a class, on the Classes page: its center's list, with only that class.
      const klass = this.classOf().get(params.get('class') ?? '');
      const center = params.get('center') ?? klass?.centerId;
      if (center && this.centerName(center)) this.page()?.open(center, klass ? { f: { class: klass.id } } : undefined);
    });
  }

  // ---------------------------------------------------------------- details
  readonly editing = signal<AdminStudent | null>(null);
  form = { name: '', surname: '', middleInitial: '', grade: 1, school: '', assentSigned: false, pagbasaLevel: null as Level | null, readingLevel: null as Level | null };

  openEdit(s: AdminStudent): void {
    this.form = {
      name: s.name, surname: s.surname ?? '', middleInitial: s.middleInitial ?? '', grade: s.grade, school: s.school ?? '', assentSigned: !!s.assentSigned,
      pagbasaLevel: s.pagbasaLevel ?? null, readingLevel: s.readingLevel ?? null,
    };
    this.formError.set('');
    this.editing.set(s);
  }

  async saveEdit(event?: Event): Promise<void> {
    const s = this.editing();
    if (!s) return;
    const f = { ...this.form, name: this.form.name.trim(), surname: this.form.surname.trim(), middleInitial: this.form.middleInitial.trim(), school: this.form.school.trim() };
    if (!f.name) return this.formError.set('Enter the child’s first name.');
    const patch: StudentPatch = {};
    if (f.name !== s.name) patch.name = f.name;
    if (f.surname !== (s.surname ?? '')) patch.surname = f.surname;
    if (f.middleInitial !== (s.middleInitial ?? '')) patch.middleInitial = f.middleInitial;
    if (f.grade !== s.grade) patch.grade = f.grade;
    if (f.school !== (s.school ?? '')) patch.school = f.school;
    if (f.assentSigned !== !!s.assentSigned) patch.assentSigned = f.assentSigned;
    if (f.pagbasaLevel !== (s.pagbasaLevel ?? null)) patch.pagbasaLevel = f.pagbasaLevel;
    if (f.readingLevel !== (s.readingLevel ?? null)) patch.readingLevel = f.readingLevel;
    if (!Object.keys(patch).length) return this.editing.set(null);
    const ok = await this.change(
      { title: `Saving ${own(fullName(f))} details`, detail: `${gradeText(f.grade)} · ${s.center}`, from: event, done: { title: 'Details saved', detail: fullName(f) } },
      () => this.admin.updateStudent(s.id, patch),
    );
    if (ok) this.editing.set(null);
  }

  // ---------------------------------------------------------------- classes
  readonly choosingId = signal<string | null>(null);
  /** Read from the list again after each change. */
  readonly choosing = computed(() => this.childOf().get(this.choosingId() ?? '') ?? null);
  readonly enrollments = computed(() => this.choosing()?.enrollments ?? (this.choosing() ? classesNow(this.choosing()!) : []));
  readonly ending = signal<Enrollment | null>(null);
  endForm = { status: 'finished' as Exclude<EnrollStatus, 'active'>, endedOn: '', reason: '' };
  addForm = { classId: '', startedOn: '' };

  choose(s: AdminStudent): void {
    this.formError.set('');
    this.ending.set(null);
    this.addForm = { classId: '', startedOn: this.today };
    this.choosingId.set(s.id);
  }

  yearOf(en: Enrollment): string {
    return en.schoolYear ? `A.Y. ${en.schoolYear.replace('-', '–')} · ` : '';
  }

  /** The class is active, at the child's center: a place in another one cannot go on. */
  open(en: Enrollment): boolean {
    return this.classOf().get(en.classId)?.centerId === this.choosing()?.centerId;
  }

  /** Classes of the child's center that they are not in now. */
  readonly addable = computed<AdminClass[]>(() => {
    const now = new Set(this.enrollments().filter((en) => en.status === 'active').map((en) => en.classId));
    return this.classes().filter((c) => c.centerId === this.choosing()?.centerId && !now.has(c.id));
  });

  startEnd(en: Enrollment): void {
    this.formError.set('');
    this.endForm = { status: 'finished', endedOn: this.today, reason: '' };
    this.ending.set(en);
  }

  /** Dropped, Withdrawn and Inactive need the reason (AHA's monthly report counts them with their reasons, Q24). */
  needsReason(status: EnrollStatus): boolean {
    return OUT_STATUSES.includes(status);
  }

  async saveEnd(en: Enrollment, event?: Event): Promise<void> {
    const { status, endedOn, reason } = this.endForm;
    if (this.needsReason(status) && !reason.trim()) return this.formError.set(REASONS[0].list.find((r) => r.key === status)!.needed!);
    if (this.needsReason(status) && !endedOn) return this.formError.set('Pick the date.');
    if (await this.setEnrollment(en, { status, endedOn: endedOn || null, reason: reason.trim() }, event)) this.ending.set(null);
  }

  setEnrollment(en: Enrollment, patch: { status: EnrollStatus; endedOn?: string | null; reason?: string }, event?: Event): Promise<boolean> {
    return this.enrollment(() => this.admin.updateEnrollment(en.id, patch), patch.status === 'active' ? `${en.className}: active again` : `${en.className}: ${ENROLL_LABEL[patch.status].toLowerCase()}`, event);
  }

  async addEnrollment(event?: Event): Promise<void> {
    const c = this.classOf().get(this.addForm.classId);
    const s = this.choosing();
    if (!c || !s) return;
    if (await this.enrollment(() => this.admin.enrol(s.id, c.id, this.addForm.startedOn || undefined), `Added to ${c.name}`, event)) this.addForm = { classId: '', startedOn: this.today };
  }

  private enrollment(call: () => Promise<unknown>, done: string, event?: Event): Promise<boolean> {
    const name = fullName(this.choosing()!);
    return this.change({ title: 'Saving the classes', detail: name, from: event, quick: true, done: { title: done, detail: name } }, call);
  }

  // ---------------------------------------------------------------- inactive
  readonly turning = signal<AdminStudent | null>(null);

  turnOff(s: AdminStudent): void {
    this.formError.set('');
    this.turning.set(s);
  }

  readonly offEffects = computed(() => {
    const s = this.turning();
    const classes = s ? classesNow(s).map((e) => e.className) : [];
    const others = s ? this.siblings(s).filter((k) => !k.left).map((k) => fullName(k)) : [];
    const kin = others.map((n) => n.split(' ')[0]);
    return (reason: string, day: string): Effect[] => {
      if (!s) return [];
      const first = s.name;
      const counted = OUT_STATUSES.includes(reason as EnrollStatus);
      const stay = others.length === 1 ? 'stays' : 'stay';
      return [
        ...(counted && day
          ? [{ icon: 'report' as const, text: classes.length ? `The ${monthOf(day)} report of ${s.center} counts ${first} as **${offLabel(STUDENT_OFF, reason)}**, with this reason.` : `${first} is in no class now. The monthly report counts by class, so ${first} is not in it.` }]
          : []),
        ...(classes.length ? [{ icon: 'board' as const, text: `${first} leaves ${joinNames(classes)}. The attendance already marked there stays.` }] : []),
        ...(others.length
          ? [{ icon: 'family' as const, text: `${joinNames(others)}, in the same family, ${stay} active${reason === 'moving' ? ` at ${s.center} until the family is activated at the new center.` : `, and the family’s phone keeps ${joinNames(kin)}’s lessons.`}` }]
          : s.familyId && reason !== 'moving'
            ? [{ icon: 'family' as const, text: `The family stays active, with no active child. When the parent leaves too, use **Make inactive** on the Parents and families page instead.` }]
            : []),
        { icon: 'shield', text: `Assessments, lesson results and sent photos stay in ${own(first)} record.` },
        ...(reason === 'mistake' ? [{ icon: 'bin' as const, text: 'With no records, the child can then be deleted for good, in the Inactive list.' }] : []),
      ];
    };
  });

  async makeInactive(s: AdminStudent, input: OffInput, event?: Event): Promise<void> {
    const name = fullName(s);
    const ok = await this.change(
      { title: `Making ${name} inactive`, detail: s.center, from: event, done: { title: `${name} is inactive`, detail: input.reason === 'moving' ? 'Next: activate the family at the new center' : 'In the Inactive list, with every record' } },
      () => this.admin.studentOff(s.id, input),
    );
    if (ok) this.turning.set(null);
  }

  async remove(s: AdminStudent, event?: Event): Promise<void> {
    const name = fullName(s);
    const yes = await this.confirm.ask({ title: `Delete ${own(name)} record for good?`, detail: 'It was added by mistake and has no assessments, attendance or lesson results.', warning: 'This cannot be undone.', action: 'Delete for good' });
    if (yes) await this.change({ title: `Deleting ${own(name)} record`, from: event, done: { title: 'Record deleted', detail: name } }, () => this.admin.deleteStudent(s.id));
  }

  /** AHA's consent form, clause 7: the parent may ask AHA to erase the child's information. */
  async erase(s: AdminStudent, event?: Event): Promise<void> {
    const name = fullName(s);
    const yes = await this.confirm.ask({
      title: `Erase ${own(name)} information?`,
      detail: 'Only when the parent asked AHA to erase it (consent form, clause 7). The name, school, notes, photos and recordings are erased, in the trackers too. Marks, levels and days stay in AHA’s totals, without a name.',
      warning: 'This cannot be undone.',
      action: 'Erase for good',
    });
    if (yes) await this.change({ title: `Erasing ${own(name)} information`, from: event, done: { title: 'Information erased', detail: 'The numbers in AHA’s totals stay' } }, () => this.admin.deleteStudent(s.id, 'parent'));
  }
}

const why = (s: AdminStudent): string => s.inactive?.reason ?? '';
const step = (level: Level | null | undefined): number | null => (level ? LEVELS.indexOf(level) : null);
const bySurname = (s: AdminStudent): string => `${s.surname || s.name} ${s.name}`;
/** The name in three columns, as in AHA's own lists; on a phone in one. They share a key, so the list opens in the same order. */
const NAMES: Col<AdminStudent>[] = [
  col('name', 'Name', 'Child', 150, (s) => text(formalName(s)), { pin: true, only: 'phone', phoneW: 134, sort: bySurname }),
  col('name', 'Surname', 'Child', 118, (s) => text(s.surname), { pin: true, only: 'wide', sort: bySurname }),
  col('first', 'First name', 'Child', 116, (s) => text(s.name), { pin: true, plain: true, only: 'wide', sort: (s) => s.name }),
  col('mi', 'M.I.', 'Child', 54, (s) => text(s.middleInitial ? `${s.middleInitial.replace(/\.$/, '')}.` : ''), { pin: true, plain: true, only: 'wide' }),
];
/** A level says its program ("Pagbasa – Titik"), as each child has one in each. */
const LEVEL: Filter<AdminStudent> = {
  key: 'level', label: 'Level', all: 'All levels', width: 180,
  options: (rows) => {
    const have = new Set(rows.flatMap((s) => (levelsOf(s).length ? levelsOf(s).map((p) => levelText(p.program, p.level)) : [NO_LEVEL])));
    return [...LADDER.map((p) => levelText(p.program, p.level)), NO_LEVEL].filter((l) => have.has(l)).map((l) => ({ value: l, label: l }));
  },
  match: (s, v) => (v === NO_LEVEL ? !levelsOf(s).length : levelsOf(s).some((p) => levelText(p.program, p.level) === v)),
};
const NO_LEVEL = 'Not assessed yet';

import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminClass, AdminStaff, AdminStudent, OffInput, Program, SchoolYear, programChoices } from '../../core/admin-models';
import { ClassRequest, askFor } from '../../core/class-request';
import { readSchedule, scheduleLine, timesProblem } from '../../core/class-schedule';
import { LEVELS, plural, uid } from '../../core/models';
import { CLASS_OFF, fmtDay, joinNames, markOf, offLabel, own, phDay, recordsText } from '../../core/people';
import { FormDialog } from '../../shared/form-dialog';
import { ChooseClasses, classesFor } from '../../shared/people/choose-classes';
import { ChooseTeachers, classCount } from '../../shared/people/choose-teachers';
import { classesNow } from '../../shared/people/family-data';
import { Effect, OffWindow, Reason, ReasonGroup } from '../../shared/people/off-window';
import { OnWindow, Place } from '../../shared/people/on-window';
import { PeopleData } from '../../shared/people/people-data';
import {
  Act, Cell, Filter, LATELY, LIST_GUIDES, PeopleConfig, Topic, col, extraStats, levelCell, markCell, markSort, markTags, none, optionsOf, tally, text,
} from '../../shared/people/people-model';
import { PeoplePage } from '../../shared/people/people-page';
import { ScheduleField } from '../../shared/schedule-field';

/** The boxes a class cannot be saved without, in the order they appear on the form. */
type ClassNeed = 'center' | 'name' | 'program' | 'level';
const NEED_ASK: Record<ClassNeed, string> = { center: 'choose a center', name: 'enter the class name', program: 'choose a program', level: 'choose the reading level' };

const REASONS: Reason[] = [
  { key: 'ended', title: 'Program ended', text: 'Its children have finished the program.' },
  { key: 'noteacher', title: 'No teacher', text: 'It waits until it has a teacher again.' },
  { key: 'joined', title: 'Joined another class', text: 'Its children go on in the other class.' },
  { key: 'mistake', title: 'Added by mistake', text: 'This class should not exist.' },
];
/** Why it is inactive, in the first line of "Activate again". */
const BECAUSE: Record<string, string> = {
  ended: ', because its program ended', noteacher: ', because it had no teacher', joined: ', because it joined another class', mistake: ', because it was added by mistake',
};

const GUIDES: Topic[] = [
  {
    title: 'Add a class',
    steps: [
      'Open **Actions** at the top of the page and choose **Add a class**.',
      'Write its name, and choose the center, the program, the reading level, the days and the time.',
      'Tick its teachers. They can also be chosen later.',
    ],
    after: 'Children are added on the **Students** page, with **Choose classes** in their row.',
  },
  {
    title: 'Give a class its teachers',
    steps: ['In the class’s row, open **Actions** and choose **Choose teachers**.', 'Tick one or more people of the center.', 'Choose **Save teachers**.'],
    after: 'Each teacher can send the class lessons and see its children. All of them are equal.',
  },
  {
    title: 'What “No teacher” means',
    text: 'Nobody teaches the class now. The day beside it is the day its last teacher left, or the day the class was made.',
    after: 'Its children stay in it. These classes are under **No teacher**, beside “Show”.',
  },
  {
    title: 'When a program ends',
    steps: ['In the class’s row, open **Actions** and choose **Make inactive**.', 'Choose the reason **Program ended**, and the last day.'],
    after: 'Its children have finished the program. Their attendance and results stay, and so do their other classes.',
  },
  {
    title: 'Join two classes into one',
    steps: ['In the row of the class that stops, open **Actions** and choose **Make inactive**.', 'Choose the reason **Joined another class**, then the class its children go on in.'],
    after: 'From that day the children are in the other class. The attendance of both classes stays.',
  },
  {
    title: 'Bring a class back with its children',
    steps: ['Open the **Inactive** card.', 'In the class’s row, open **Actions** and choose **Activate again**.', 'Keep **Back to the old center**, choose the teacher and tick the children who come back.'],
    after: 'Its attendance, tracker and lessons go on from where they stopped.',
  },
  {
    title: 'Start a class at another center',
    text: 'Children and teachers belong to one center, so a class starts at a new center without them.',
    steps: ['Make the class inactive, with the reason that fits.', 'Close this list and open the **Inactive** card.', 'In the class’s row, open **Actions** and choose **Activate again**, then **To a new center**.'],
    after: 'The name, program, level and schedule go along. The attendance and tracker stay at the old center.',
  },
  {
    title: 'What the marks mean',
    points: [
      '**New**: made in the last 14 days.',
      '**Moved here**: came from another center in the last 14 days. The old center is written under the day.',
      '**New teacher**: a teacher joined the class in the last 14 days.',
      '**Active again**: came back to the same center in the last 14 days.',
    ],
    after: 'After 14 days the mark goes away. For a class that moved, the day and the old center stay readable.',
  },
  {
    title: 'Another school year, or the list of programs',
    text: 'The cards and lists show the classes of the current school year. Choose another one under **School year**.',
    after: 'The programs and school years themselves are under **Actions** at the top of the page.',
  },
  ...LIST_GUIDES,
  {
    title: 'When a class can be deleted',
    text: 'Classes are made inactive, not deleted, so their attendance, trackers and lessons stay.',
    after: 'Only a class **added by mistake**, with no records, can be deleted for good: open its **Actions** in the Inactive list.',
  },
];

/**
 * A-07 Classes: a card per center, each center's classes as a register, and the inactive ones. A class can have several
 * teachers from its center, all equal: each can send it lessons, see its children and run Hub Mode for it. "Give a class"
 * on the dashboard opens here (?center=…&give=<teacher>) with a window for that teacher.
 */
@Component({
  selector: 'pl-admin-classes',
  imports: [FormsModule, RouterLink, FormDialog, ScheduleField, PeoplePage, OffWindow, OnWindow, ChooseClasses, ChooseTeachers],
  template: `
    <pl-people [cfg]="cfg()" [centers]="centers()" [active]="active()" [inactive]="inactive()" [loaded]="loaded()" [error]="error()" />

    @if (editing()) {
      <pl-form-dialog #fd [title]="editId ? 'Change ' + editName : 'Add a class'" [lead]="editId ? 'Its children and teachers stay in the class.' : 'A group of children at one center, with its program, level, schedule and teachers.'" (closed)="editing.set(false)">
        <form (ngSubmit)="save($event)" novalidate>
        @let miss = missing();
        <div class="dlg-grid">
          @if (!editId) {
            <label class="field span"><span>Center</span>
              <select #centerBox class="select" name="c" [(ngModel)]="form.centerId" (ngModelChange)="form.teacherIds = []"
                [class.miss]="miss.includes('center')" [attr.aria-invalid]="miss.includes('center') || null" [attr.aria-describedby]="miss.includes('center') ? 'cls-missing' : null">
                @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
              </select>
            </label>
          }
          <label class="field"><span>Class name</span>
            <input #nameBox class="input" name="n" [(ngModel)]="form.name" placeholder="e.g. Group D" maxlength="60" autocomplete="off"
              [class.miss]="miss.includes('name')" [attr.aria-invalid]="miss.includes('name') || null" [attr.aria-describedby]="miss.includes('name') ? 'cls-missing' : null" />
          </label>
          <label class="field"><span>School year</span>
            <select class="select" name="y" [(ngModel)]="form.schoolYear">
              @for (y of years(); track y.id) { <option [value]="y.id">{{ y.label }}{{ y.current ? ' (current)' : '' }}</option> }
            </select>
          </label>
          <label class="field"><span>Program</span>
            <select #programBox class="select" name="p" [(ngModel)]="form.program" [class.miss]="miss.includes('program')" [attr.aria-invalid]="miss.includes('program') || null"
              [attr.aria-describedby]="miss.includes('program') ? 'cls-missing' : olderProgram && form.program === olderProgram ? 'prog-note' : null">
              <option value="" disabled>Choose a program</option>
              @for (p of programOptions(); track p) { <option [value]="p">{{ p }}{{ p === olderProgram ? ' (not on the list)' : '' }}</option> }
            </select>
            @if (olderProgram && form.program === olderProgram) {
              <span class="hint" id="prog-note">Not on the programs list. Choose one from the list.</span>
            }
          </label>
          <label class="field"><span>Reading level</span>
            <select #levelBox class="select" name="l" [(ngModel)]="form.level" [class.miss]="miss.includes('level')" [attr.aria-invalid]="miss.includes('level') || null"
              [attr.aria-describedby]="miss.includes('level') ? 'cls-missing' : null">
              <option value="" disabled>Choose the reading level</option>
              @for (lv of levels; track lv) { <option [value]="lv">{{ lv }}</option> }
            </select>
          </label>
          <pl-schedule-field [(times)]="form.times" />
          @if (!editId) {
            <fieldset class="field span picks">
              <legend class="label">Teachers</legend>
              <span class="hint">Tick one or more, now or later. Each teacher can send lessons to the class and see its children.</span>
              <div class="pw">
                <div class="many">
                  @for (t of peopleAt(form.centerId); track t.id) {
                    <label class="tick">
                      <input type="checkbox" [checked]="form.teacherIds.includes(t.id)" (change)="toggleTeacher(t.id)" />
                      <span><b>{{ t.name }}</b><small>{{ t.role }} · {{ classCount(t) }}</small></span>
                    </label>
                  } @empty { <p class="note">Nobody at this center yet. Add a teacher under <a routerLink="/admin/staff">Teachers and staff</a>.</p> }
                </div>
              </div>
            </fieldset>
          }
        </div>
        @if (editId) { <p class="hint dlg-note">At {{ centerName(form.centerId) }}. For another center, make the class inactive first, then activate it there.</p> }
        @if (sameOff(); as x) {
          <div class="known" role="status">
            <p><strong>{{ x.name }} · {{ x.program }}</strong> is at this center already, inactive{{ x.inactive?.since ? ' since ' + day(x.inactive?.since) : '' }}. It can be activated again, with its children and records.</p>
            <button type="button" class="btn btn-ghost btn-sm" (click)="editing.set(false); openBack(x)">Activate again</button>
          </div>
        }
        @if (miss.length) { <p class="dlg-error" role="alert" id="cls-missing">{{ missingText(miss) }}</p> }
        @else if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
          <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ editId ? 'Save changes' : 'Add class' }}</button>
        </div>
        </form>
      </pl-form-dialog>
    }

    @if (giving(); as g) {
      <pl-choose-classes [teacher]="g" [classes]="active()" [busy]="busy()" [error]="formError()" (send)="saveGive(g, $event.classIds, $event.event)" (make)="newClassFor(g)" (closed)="giving.set(null)" />
    }

    @if (teaching(); as c) {
      <pl-choose-teachers [group]="c" [people]="peopleAt(c.centerId)" [busy]="busy()" [error]="formError()" (send)="saveTeachers(c, $event.teacherIds, $event.event)" (closed)="teaching.set(null)" />
    }

    @if (turning(); as c) {
      <pl-off-window
        [title]="'Make ' + c.name + ' inactive'" lead="Nothing is deleted. The class can be activated again at any time." [groups]="reasons()" [effects]="offEffects()"
        [busy]="busy()" [error]="formError()" [(reason)]="reason" (send)="makeInactive(c, $event.input, $event.event)" (closed)="turning.set(null)"
      >
        @if (reason() === 'joined') {
          <label class="field join"><span>The class its children go on in</span>
            <select class="select" name="join" [class.miss]="joinAsked() && !join()" (change)="join.set($any($event.target).value); formError.set('')">
              <option value="" disabled [selected]="!join()">Choose the class</option>
              @for (x of joinable(); track x.id) { <option [value]="x.id" [selected]="x.id === join()">{{ x.name }} · {{ x.program }} ({{ kids(x.children) }})</option> }
            </select>
          </label>
        }
      </pl-off-window>
    }

    @if (back(); as c) {
      <pl-on-window
        [title]="'Activate ' + c.name + ' again'" [lead]="because(c)" [centers]="centers()" [oldId]="c.centerId" [oldCenter]="c.center" [oldText]="had().length ? c.center + ', with the same children' : ''"
        newText="The class starts there with no children." [since]="c.inactive?.since" [effects]="onEffects()" [(place)]="place" [(to)]="to" [busy]="busy()" [error]="formError()"
        (toChange)="teacherThere.set('')" (send)="activate(c, $event.centerId, $event.day, $event.event)" (closed)="back.set(null)"
      >
        <div old>
          <label class="field"><span>Teacher</span>
            <select class="select" name="teacher" (change)="teacher.set($any($event.target).value)">
              @if (before().length) { <option value="before" [selected]="teacher() === 'before'">{{ names(before()) }} (as before)</option> }
              @for (t of peopleAt(c.centerId); track t.id) {
                @if (before().length !== 1 || t.id !== before()[0].id) { <option [value]="t.id" [selected]="teacher() === t.id">{{ t.name }} ({{ classCount(t) }})</option> }
              }
              <option value="" [selected]="!teacher()">No teacher yet</option>
            </select>
          </label>
          <p class="sub">Its children{{ c.inactive?.since ? ' on ' + day(c.inactive?.since) : '' }}</p>
          @if (free().length) {
            <label class="tick"><input type="checkbox" name="free" [checked]="bring()" (change)="bring.set(!bring())" /><span>{{ kids(free().length) }}<small>In no other {{ c.program }} class now</small></span></label>
          }
          @if (busyKids().length) {
            <label class="tick"><input type="checkbox" name="busy" [checked]="also()" (change)="also.set(!also())" /><span>{{ kids(busyKids().length) }}<small>{{ busyText() }}</small></span></label>
          }
          @if (gone(); as n) { <p class="note">{{ kids(n) }} {{ n === 1 ? 'is' : 'are' }} inactive or at another center now.</p> }
          @if (!had().length) { <p class="note">No children were in it. They can be added on the Students page.</p> }
        </div>
        <div new>
          @if (to()) {
            <label class="field"><span>Teacher</span>
              <select class="select" name="there" (change)="teacherThere.set($any($event.target).value)">
                <option value="" [selected]="!teacherThere()">No teacher yet</option>
                @for (t of peopleAt(to()); track t.id) { <option [value]="t.id" [selected]="teacherThere() === t.id">{{ t.name }} ({{ classCount(t) }})</option> }
              </select>
            </label>
          }
          <p class="note">Its children and teachers belong to {{ c.center }}, so they stay. The name, program, level and schedule go along.</p>
        </div>
      </pl-on-window>
    }
  `,
  styles: `
    .picks { border: 0; margin: 0; padding: 0; min-width: 0; }
    .picks legend { padding: 0; margin-bottom: 4px; }
    .picks .pw { margin-top: 6px; }
    .known { display: grid; gap: 10px; justify-items: start; margin-top: 14px; padding: 12px 14px; border-radius: 10px; background: var(--warn-bg); font-size: 14px; }
    .join { margin-top: 14px; }
  `,
})
export class AdminClassesPage extends PeopleData {
  readonly levels = LEVELS;
  readonly day = fmtDay;
  readonly classCount = classCount;
  /** The active and the inactive ones, by name: "Section 2" before "Section 10". */
  readonly classes = signal<AdminClass[]>([]);
  readonly staff = signal<AdminStaff[]>([]);
  readonly students = signal<AdminStudent[]>([]);
  readonly programs = signal<Program[]>([]);
  readonly years = signal<SchoolYear[]>([]);
  private readonly page = viewChild<PeoplePage<AdminClass>>(PeoplePage);

  readonly active = computed(() => this.classes().filter((c) => !c.inactive));
  readonly inactive = computed(() => this.classes().filter((c) => !!c.inactive));
  private readonly childOf = computed(() => new Map(this.students().map((s) => [s.id, s])));
  /** The active children of each class. */
  private readonly kidsIn = computed(() => {
    const out = new Map<string, AdminStudent[]>();
    for (const s of this.students())
      if (!s.left) for (const e of classesNow(s)) out.set(e.classId, [...(out.get(e.classId) ?? []), s]);
    return out;
  });
  private readonly thisYear = computed(() => this.years().find((y) => y.current));

  /** "A.Y. 2026–2027"; a class without a year is of the current one. */
  private yearOf(c: AdminClass): string {
    return (c.schoolYear ? this.years().find((y) => y.id === c.schoolYear) : this.thisYear())?.label ?? '';
  }

  // ---------------------------------------------------------------- the page and its lists
  readonly cfg = computed<PeopleConfig<AdminClass>>(() => {
    const kidsIn = this.kidsIn();
    const mark = (c: AdminClass) => markOf(c);
    const search = (c: AdminClass) => [c.name, c.program, ...c.teachers, ...(c.inactive?.teachers ?? []).map((t) => t.name)].join(' ');
    const year: Filter<AdminClass> = {
      key: 'year', label: 'School year', all: 'All years', width: 180,
      start: () => this.thisYear()?.label ?? '',
      options: () => this.years().map((y) => ({ value: y.label, label: y.label })),
      match: (c, v) => this.yearOf(c) === v,
    };
    const program: Filter<AdminClass> = {
      key: 'program', label: 'Program', all: 'All programs', width: 180,
      options: () => [...new Set([...this.programs().map((p) => p.name), ...this.active().map((c) => c.program)])].map((v) => ({ value: v, label: v })),
      match: (c, v) => c.program === v,
    };
    const name = col<AdminClass>('name', 'Class name', 'Class', 144, (c) => text(c.name), { pin: true, phoneW: 126, sort: (c) => c.name });
    return {
      key: 'classes',
      title: 'Classes',
      offTitle: 'Inactive classes',
      unit: ['class', 'classes'],
      marked: 'new and moved classes, and new teachers, stay marked for 14 days',
      quiet: `Nothing new ${LATELY}`,
      id: (c) => c.id,
      centerId: (c) => c.centerId,
      search: 'Class or teacher, in every center',
      filters: [program, year],
      stats: (rows) => [
        ...tally(rows, [['With a teacher', (c) => c.teachers.length > 0], ['No teacher', (c) => !c.teachers.length]]),
        ['Programs', new Set(rows.map((c) => c.program)).size],
        ['Children', new Set(rows.flatMap((c) => (kidsIn.get(c.id) ?? []).map((s) => s.id))).size],
      ],
      news: (rows) => markTags(rows.map(mark), ['new', 'moved', 'teacher', 'back']),
      offStats: (rows) => [
        ...tally(rows, [['Program ended', (c) => why(c) === 'ended'], ['No teacher', (c) => why(c) === 'noteacher'], ['Joined another', (c) => why(c) === 'joined'], ['Added by mistake', (c) => why(c) === 'mistake']]),
        ...extraStats(rows, [['Inactive', (c: AdminClass) => why(c) === '']]),
      ],
      list: {
        search: 'Class or teacher',
        searchWidth: 280,
        text: search,
        filters: [
          { ...program, width: 200 },
          { key: 'level', label: 'Reading level', all: 'All levels', width: 180, options: () => LEVELS.map((v) => ({ value: v, label: v })), match: (c, v) => c.level === v },
          year,
        ],
        shows: [
          { key: '', label: 'All classes', match: () => true },
          { key: 'new', label: 'New', match: (c) => mark(c)?.kind === 'new' },
          { key: 'moved', label: 'Moved here', match: (c) => mark(c)?.kind === 'moved' },
          { key: 'teacher', label: 'New teacher', match: (c) => mark(c)?.kind === 'teacher' },
          { key: 'back', label: 'Active again', rare: true, match: (c) => mark(c)?.kind === 'back' },
          { key: 'noteacher', label: 'No teacher', match: (c) => !c.teachers.length },
        ],
        sort: { key: 'mark', desc: true },
        cols: [
          name,
          col('program', 'Program', 'Learning', 184, (c) => text(c.program), { sort: (c) => c.program }),
          col('level', 'Reading level', 'Learning', 250, (c) => levelCell(c.level), { phoneW: 190, sort: (c) => LEVELS.indexOf(c.level as (typeof LEVELS)[number]) }),
          col('schedule', 'Schedule', 'Time', 228, (c) => (c.schedule ? text(c.schedule) : none('Not set yet')), { sort: (c) => c.schedule }),
          col('year', 'School year', 'Time', 146, (c) => text(this.yearOf(c)), { sort: (c) => this.yearOf(c) }),
          col('teachers', 'Teachers', 'People', 262, teachersCell, { sort: (c) => c.teachers[0] }),
          col('kids', 'Children', 'People', 104, kidsCell, { phoneW: 92, num: true, sort: (c) => c.children }),
          col('added', 'Date created', 'Record at this center', 126, (c) => text(fmtDay(c.createdAt && phDay(c.createdAt))), { sort: (c) => c.createdAt }),
          col('mark', 'New or moved', 'Record at this center', 239, (c) => markCell(mark(c)), { sort: (c) => markSort(mark(c)) }),
        ],
        count: (rows) => plural(rows.length, 'class', 'classes'),
        name: (c) => c.name,
        who: (c) => `${c.program} · ${c.center}`,
        acts: (c) => this.rowActs(c),
        empty: 'No classes at this center yet. Add a class with the Actions button.',
      },
      off: {
        search: 'Class or program',
        searchWidth: 250,
        text: search,
        filters: [
          { key: 'center', label: 'Old center', all: 'All centers', width: 200, options: (rows) => optionsOf(rows.map((c) => c.center)), match: (c, v) => c.center === v },
          { key: 'reason', label: 'Reason', all: 'All reasons', width: 200, options: (rows) => optionsOf(rows.map((c) => offLabel(CLASS_OFF, why(c)))), match: (c, v) => offLabel(CLASS_OFF, why(c)) === v },
        ],
        shows: [],
        sort: { key: 'since', desc: true },
        cols: [
          { ...name, w: 140 },
          col('program', 'Program', 'Before', 170, (c) => text(c.program), { sort: (c) => c.program }),
          col('center', 'Old center', 'Before', 236, (c) => text(c.center), { sort: (c) => c.center }),
          col('kids', 'Children', 'Before', 96, (c) => text(c.inactive?.kids.length ?? 0), { num: true, sort: (c) => c.inactive?.kids.length }),
          col('reason', 'Reason', 'Inactive', 176, (c) => text(offLabel(CLASS_OFF, why(c))), { sort: (c) => offLabel(CLASS_OFF, why(c)) }),
          col('since', 'Since', 'Inactive', 116, (c) => text(fmtDay(c.inactive?.since)), { phoneW: 112, sort: (c) => c.inactive?.since }),
          col('records', 'Records kept', 'Inactive', 238, (c) => kept(c)),
          col('note', 'Note', 'Inactive', 262, (c) => text(c.inactive?.note)),
        ],
        count: (rows) => plural(rows.length, 'class', 'classes'),
        name: (c) => c.name,
        who: (c) => `${c.program} · was at ${c.center}`,
        acts: (c) => this.offActs(c),
        empty: 'No class is inactive.',
      },
      acts: (centerId) => [
        { icon: 'plus', title: 'Add a class', text: 'With its program, schedule and teachers', run: () => this.startNew({ centerId: centerId ?? '' }) },
        { icon: 'years', title: 'Programs and school years', text: 'The lists that classes choose from', run: () => void this.router.navigate(['/admin/programs']) },
      ],
      guides: GUIDES,
    };
  });

  private rowActs(c: AdminClass): Act[] {
    return [
      { icon: 'pencil', title: 'Change details', text: 'Name, program, level and schedule', run: () => this.edit(c) },
      { icon: 'person', title: 'Choose teachers', text: joinNames(c.teachers) || 'No teacher now', run: () => this.chooseTeachers(c) },
      { icon: 'pause', title: 'Make inactive', text: 'Children and attendance are kept.', run: () => this.turnOff(c) },
    ];
  }

  private offActs(c: AdminClass): Act[] {
    const can = !!c.inactive?.canDelete;
    return [
      { icon: 'back', title: 'Activate again', text: `At ${c.center}${c.inactive?.kids.length ? ' with its children' : ''}, or at a new center`, run: () => this.openBack(c) },
      {
        icon: 'bin', title: 'Delete for good', off: !can, run: (e) => void this.erase(c, e),
        text: can ? 'Added by mistake, with no records.' : why(c) === 'mistake' ? 'Not possible: this class has records.' : 'Only for a class added by mistake, with no records.',
      },
    ];
  }

  constructor() {
    super();
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    void this.load().then(() => {
      const center = params.get('center') ?? '';
      const give = params.get('give');
      if (give) {
        this.used('give');
        this.openGive(give);
      } else if (params.get('add')) {
        // From the Teachers page: "+ New class with …"
        const t = this.staff().find((s) => s.id === params.get('teacher') && s.active);
        this.used('add', 'teacher');
        this.startNew({ centerId: center, teacherIds: t ? [t.id] : [], request: t?.request });
      } else if (this.centerName(center)) this.page()?.open(center);
    });
  }

  protected async fetch(): Promise<void> {
    const [centers, classes, staff, students, programs, years] = await Promise.all([
      this.admin.centers(),
      this.admin.classes(undefined, true),
      this.admin.staff(),
      this.admin.students({ includeLeft: true }),
      this.admin.programs(),
      this.admin.schoolYears(),
    ]);
    this.programs.set(programs);
    this.years.set(years);
    this.centers.set(centers);
    this.classes.set([...classes].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })));
    this.staff.set(staff);
    this.students.set(students);
  }

  kids(n: number): string {
    return plural(n, 'child', 'children');
  }
  names(people: { name: string }[]): string {
    return joinNames(people.map((p) => p.name));
  }
  /** The active people of a center, by name. */
  peopleAt(centerId: string): AdminStaff[] {
    return this.staff().filter((s) => s.active && s.centerId === centerId);
  }

  // ---------------------------------------------------------------- add and change
  readonly editing = signal(false);
  /** Set when saving was tried with something missing: from then on the missing boxes show in red until filled. */
  readonly tried = signal(false);
  private readonly centerBox = viewChild<ElementRef<HTMLSelectElement>>('centerBox');
  private readonly nameBox = viewChild<ElementRef<HTMLInputElement>>('nameBox');
  private readonly programBox = viewChild<ElementRef<HTMLSelectElement>>('programBox');
  private readonly levelBox = viewChild<ElementRef<HTMLSelectElement>>('levelBox');
  private readonly schedule = viewChild(ScheduleField);
  editId = '';
  editName = '';
  /** The class's program when the form opened, if it is not on the programs list (classes made before the list). */
  olderProgram = '';
  form = this.blank();

  private blank() {
    return { centerId: '', name: '', program: '', level: 'Word', times: readSchedule(''), schoolYear: (this.thisYear()?.id ?? null) as string | null, teacherIds: [] as string[] };
  }

  /** The program list, with the class's older program name first: it saves unchanged until another is picked. */
  programOptions(): string[] {
    return programChoices(
      this.programs().map((p) => p.name),
      this.olderProgram,
    );
  }

  /** What the class still needs before it can be saved, in the order of the boxes. */
  private needs(): ClassNeed[] {
    const out: ClassNeed[] = [];
    if (!this.form.centerId) out.push('center');
    if (!this.form.name.trim()) out.push('name');
    if (!this.form.program.trim()) out.push('program');
    if (!this.form.level) out.push('level');
    return out;
  }

  /** The boxes shown in red: only after saving was tried, and each only until it is filled. */
  missing(): ClassNeed[] {
    return this.tried() ? this.needs() : [];
  }

  /** Only what is missing: "Choose a program." or "Enter the class name and choose a program." */
  missingText(miss: ClassNeed[]): string {
    return askFor(miss.map((k) => NEED_ASK[k]));
  }

  /** An inactive class of this center with the same name and program: offered instead of a second one. */
  sameOff(): AdminClass | undefined {
    const plain = (s: string) => s.trim().toLowerCase();
    const { centerId, name, program } = this.form;
    return this.editId || !name.trim() ? undefined : this.inactive().find((c) => c.centerId === centerId && c.program === program && plain(c.name) === plain(name));
  }

  toggleTeacher(id: string): void {
    const ids = this.form.teacherIds;
    this.form.teacherIds = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  }

  startNew(preset: { centerId?: string; teacherIds?: string[]; request?: ClassRequest | null } = {}): void {
    this.editId = '';
    this.editName = '';
    this.olderProgram = '';
    // A teacher's request fills in the class's name, program (if still on the list), reading level, days and time. A level
    // the teacher left on "Not sure yet" stays empty: the administrator chooses it (live QA run of 23 Dec 2026, P-06).
    const r = preset.request;
    const blank = this.blank();
    this.show({
      ...blank,
      centerId: preset.centerId || this.centers()[0]?.id || '',
      name: r?.name ?? '',
      program: r?.program && this.programs().some((p) => p.name === r.program) ? r.program : '',
      level: !r ? blank.level : r.level && (LEVELS as readonly string[]).includes(r.level) ? r.level : '',
      times: readSchedule(r?.schedule),
      teacherIds: preset.teacherIds ?? [],
    });
  }

  edit(c: AdminClass): void {
    this.editId = c.id;
    this.editName = c.name;
    this.olderProgram = this.programs().some((p) => p.name === c.program) ? '' : c.program;
    this.show({ centerId: c.centerId, name: c.name, program: c.program, level: c.level, times: readSchedule(c.schedule), schoolYear: c.schoolYear ?? null, teacherIds: this.teachersOf(c) });
  }

  private show(form: typeof this.form): void {
    this.form = form;
    this.formError.set('');
    this.tried.set(false);
    this.editing.set(true);
  }

  /** Only active people of its own center can teach a class. */
  private teachersOf(c: AdminClass): string[] {
    const here = new Set(this.peopleAt(c.centerId).map((s) => s.id));
    return c.teacherIds.filter((id) => here.has(id));
  }

  async save(event?: Event): Promise<void> {
    this.formError.set('');
    const needs = this.needs();
    if (needs.length) {
      this.tried.set(true);
      // The cursor goes to the first box still needed.
      ({ center: this.centerBox, name: this.nameBox, program: this.programBox, level: this.levelBox })[needs[0]]()?.nativeElement.focus();
      return;
    }
    const { times, ...form } = this.form;
    const problem = timesProblem(times);
    if (problem) {
      this.formError.set(problem);
      this.schedule()?.focus(times.start ? 'end' : 'start');
      return;
    }
    const id = this.editId || uid('cls');
    const name = this.form.name.trim();
    const isNew = !this.editId;
    const ok = await this.change(
      { title: isNew ? `Adding ${name}` : `Saving ${name}`, detail: this.centerName(form.centerId), from: event, done: { title: isNew ? 'Class added' : 'Class saved', detail: name } },
      () => this.admin.saveClass(id, { ...form, schedule: scheduleLine(times), teacherIds: [...form.teacherIds] }),
    );
    if (ok) this.editing.set(false);
  }

  // ---------------------------------------------------------------- teachers
  /** The class whose teachers are being chosen. */
  readonly teaching = signal<AdminClass | null>(null);

  chooseTeachers(c: AdminClass): void {
    this.formError.set('');
    this.teaching.set(c);
  }

  async saveTeachers(c: AdminClass, teacherIds: string[], event?: Event): Promise<void> {
    const names = this.names(this.staff().filter((s) => teacherIds.includes(s.id)));
    const { centerId, name, program, level, schedule } = c;
    const ok = await this.change(
      { title: `Saving the teachers of ${name}`, detail: c.center, from: event, done: { title: teacherIds.length ? `${name} has ${plural(teacherIds.length, 'teacher')}` : `${name} has no teacher now`, detail: names || c.center } },
      () => this.admin.saveClass(c.id, { centerId, name, program, level, schedule, schoolYear: c.schoolYear ?? null, teacherIds }),
    );
    if (ok) this.teaching.set(null);
  }

  /** "Give a class" on the dashboard: the teacher who asked. */
  readonly giving = signal<AdminStaff | null>(null);

  /** The teacher's center's classes, the ones that fit what they asked for first. */
  classesFor(t: AdminStaff): AdminClass[] {
    return classesFor(t, this.active());
  }

  private openGive(teacherId: string): void {
    const t = this.staff().find((s) => s.id === teacherId);
    if (!t) return this.error.set('That teacher was not found.');
    if (!t.active) return this.error.set(`${own(t.name)} account is inactive. Activate it first, on the Teachers and staff page.`);
    this.formError.set('');
    this.giving.set(t);
  }

  /** "+ New class with …": the class form, at the teacher's center, with the teacher ticked and what they asked for filled in. */
  newClassFor(t: AdminStaff): void {
    this.giving.set(null);
    this.startNew({ centerId: t.centerId, teacherIds: [t.id], request: t.request });
  }

  async saveGive(t: AdminStaff, classIds: string[], event?: Event): Promise<void> {
    const n = classIds.length;
    const ok = await this.change(
      {
        title: `Saving ${own(t.name)} classes`, detail: t.center, from: event,
        done: { title: `${t.name} has ${n ? plural(n, 'class', 'classes') : 'no class now'}`, detail: this.names(this.active().filter((c) => classIds.includes(c.id))) || t.center },
      },
      () => this.admin.setTeacherClasses(t.id, classIds),
    );
    if (ok) this.giving.set(null);
  }

  // ---------------------------------------------------------------- inactive
  readonly turning = signal<AdminClass | null>(null);
  readonly reason = signal('');
  /** "Joined another class": the class its children go on in. */
  readonly join = signal('');
  readonly joinAsked = signal(false);
  /** The other active classes of its center, the same program first. */
  readonly joinable = computed(() => {
    const c = this.turning();
    return c ? this.active().filter((x) => x.centerId === c.centerId && x.id !== c.id).sort((a, b) => +(b.program === c.program) - +(a.program === c.program)) : [];
  });
  readonly reasons = computed<ReasonGroup[]>(() => (this.joinable().length ? [{ list: REASONS }] : [{ three: true, list: REASONS.filter((r) => r.key !== 'joined') }]));

  turnOff(c: AdminClass): void {
    this.formError.set('');
    this.reason.set('');
    this.join.set('');
    this.joinAsked.set(false);
    this.turning.set(c);
  }

  readonly offEffects = computed(() => {
    const c = this.turning();
    const kids = c ? (this.kidsIn().get(c.id) ?? []) : [];
    const to = this.joinable().find((x) => x.id === this.join());
    return (reason: string): Effect[] => {
      if (!c) return [];
      const n = kids.length;
      const its = n === 1 ? 'Its child' : `Its ${n} children`;
      const joins = reason === 'joined' && !!to;
      const alone = joins ? 0 : kids.filter((s) => classesNow(s).every((e) => e.classId === c.id)).length;
      return [
        ...(alone ? [{ icon: 'alert' as const, warn: true, text: `**${plural(alone, 'child', 'children')} will have no class.**`, sub: 'Choose another class for them on the Students page.' }] : []),
        ...(n
          ? [{
              icon: 'board' as const,
              text: joins
                ? `${its} ${n === 1 ? 'goes' : 'go'} on in ${to!.name} from that day. The attendance already marked here stays.`
                : reason === 'ended'
                  ? `${its} ${n === 1 ? 'has' : 'have'} finished ${c.program}. Other classes stay as they are.`
                  : `${its} ${n === 1 ? 'leaves' : 'leave'} this class. Activating it again brings them back.`,
            }]
          : []),
        ...(c.teachers.length ? [{ icon: 'person' as const, text: `${joinNames(c.teachers)} no longer ${c.teachers.length === 1 ? 'teaches' : 'teach'} it.` }] : []),
        { icon: 'shield', text: 'Attendance, trackers and lessons stay as they are.' },
        ...(reason === 'mistake' ? [{ icon: 'bin' as const, text: 'With no records, the class can then be deleted for good, in the Inactive list.' }] : []),
      ];
    };
  });

  async makeInactive(c: AdminClass, input: OffInput, event?: Event): Promise<void> {
    const joined = input.reason === 'joined';
    this.joinAsked.set(true);
    if (joined && !this.join()) return this.formError.set('Choose the class its children go on in.');
    const to = this.joinable().find((x) => x.id === this.join());
    const ok = await this.change(
      { title: `Making ${c.name} inactive`, detail: c.center, from: event, done: { title: `${c.name} is inactive`, detail: joined && c.children ? `Its children go on in ${to?.name}` : 'In the Inactive list, with every record' } },
      () => this.admin.classOff(c.id, { ...input, ...(joined ? { joinClassId: this.join() } : {}) }),
    );
    if (ok) this.turning.set(null);
  }

  // ---------------------------------------------------------------- active again
  readonly back = signal<AdminClass | null>(null);
  readonly place = signal<Place>('old');
  readonly to = signal('');
  /** The teacher at the old center ("before": the same ones), and at the new one. */
  readonly teacher = signal('');
  readonly teacherThere = signal('');
  /** The children who come back: those free for it, and those in another class of the program. */
  readonly bring = signal(true);
  readonly also = signal(false);

  openBack(c: AdminClass): void {
    this.formError.set('');
    this.place.set('old');
    this.to.set('');
    this.teacherThere.set('');
    this.bring.set(true);
    this.also.set(false);
    this.back.set(c);
    this.teacher.set(this.before().length ? 'before' : '');
  }

  because(c: AdminClass): string {
    const since = c.inactive?.since;
    return `${c.program} · inactive${since ? ` since ${fmtDay(since)}` : ''}${BECAUSE[why(c)] ?? ''}.`;
  }

  /** Its teachers from before who are active at the center. */
  readonly before = computed(() => {
    const had = new Set((this.back()?.inactive?.teachers ?? []).map((t) => t.id));
    return this.peopleAt(this.back()?.centerId ?? '').filter((t) => had.has(t.id));
  });
  /** The children who were in it (their ids). */
  readonly had = computed(() => this.back()?.inactive?.kids ?? []);
  /** Those active at the center now. */
  private readonly hereNow = computed(() => this.had().map((id) => this.childOf().get(id)).filter((s): s is AdminStudent => !!s && !s.left && s.centerId === this.back()?.centerId));
  private sameProgram(s: AdminStudent) {
    return classesNow(s).filter((e) => e.program === this.back()?.program);
  }
  readonly free = computed(() => this.hereNow().filter((s) => !this.sameProgram(s).length));
  readonly busyKids = computed(() => this.hereNow().filter((s) => this.sameProgram(s).length));
  readonly gone = computed(() => this.had().length - this.hereNow().length);
  readonly busyText = computed(() => {
    const names = [...new Set(this.busyKids().flatMap((s) => this.sameProgram(s).map((e) => e.className)))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const one = this.busyKids().length === 1;
    return `In ${joinNames(names)} · ${this.back()?.program} now, ${this.also() ? `and in both from this day` : `so ${one ? 'this child stays' : 'they stay'} there`}`;
  });

  readonly onEffects = computed<Effect[]>(() => {
    const c = this.back();
    if (!c) return [];
    if (this.place() === 'new') return [{ icon: 'shield', text: `The attendance, tracker and lessons of ${c.name} stay at ${c.center}.` }];
    const left = (c.inactive?.teachers ?? []).filter((t) => !this.before().some((b) => b.id === t.id));
    return [
      ...(left.length ? [{ icon: 'person' as const, text: `${this.names(left)} taught it before, and ${left.length === 1 ? 'is' : 'are'} inactive or at another center now.` }] : []),
      { icon: 'shield', text: `The attendance, tracker and lessons of ${c.name} were never deleted. They go on from where they stopped.` },
    ];
  });

  async activate(c: AdminClass, centerId: string, day: string, event?: Event): Promise<void> {
    const moved = centerId !== c.centerId;
    const pick = moved ? this.teacherThere() : this.teacher();
    const teacherIds = pick === 'before' ? this.before().map((t) => t.id) : pick ? [pick] : [];
    const childIds = moved ? [] : [...(this.bring() ? this.free() : []), ...(this.also() ? this.busyKids() : [])].map((s) => s.id);
    const at = this.centerName(centerId);
    const detail = [this.names(this.staff().filter((s) => teacherIds.includes(s.id))) || 'No teacher yet', childIds.length ? this.kids(childIds.length) : ''].filter(Boolean).join(' · ');
    const ok = await this.change(
      { title: `Activating ${c.name}`, detail: at, from: event, done: { title: moved ? `${c.name} starts at ${at}` : `${c.name} is active again`, detail } },
      () => this.admin.classOn(c.id, { centerId, teacherIds, childIds, day }),
    );
    if (ok) this.back.set(null);
  }

  async erase(c: AdminClass, event?: Event): Promise<void> {
    const yes = await this.confirm.ask({ title: `Delete ${c.name} for good?`, detail: 'It was added by mistake and has no records.', warning: 'This cannot be undone.', action: 'Delete for good' });
    if (yes) await this.change({ title: `Deleting ${c.name}`, from: event, done: { title: 'Class deleted', detail: c.name } }, () => this.admin.deleteClass(c.id));
  }
}

const why = (c: AdminClass): string => c.inactive?.reason ?? '';
/** Its teachers; or since when it has none (never had one: since it was made). */
const teachersCell = (c: AdminClass): Cell =>
  c.teachers.length ? c.teachers.flatMap((t) => text(t)) : [{ bits: [{ text: 'No teacher', tone: 'sun', icon: 'alert' }, { text: `since ${fmtDay(c.noTeacherSince ?? (c.createdAt && phDay(c.createdAt)))}` }] }];
/** The number opens the class's children, on the Students page. */
const kidsCell = (c: AdminClass): Cell =>
  c.children ? [{ bits: [{ text: String(c.children), link: '/admin/students', query: { center: c.centerId, class: c.id }, label: `${plural(c.children, 'child', 'children')} in ${c.name}: open the list` }] }] : text(0);
function kept(c: AdminClass): Cell {
  const line = c.inactive ? recordsText(c.inactive.records) : '';
  return line ? text(line) : none(c.inactive?.records.any ? 'Other records' : 'No records');
}

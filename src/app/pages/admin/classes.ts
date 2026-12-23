import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Confirm } from '../../core/confirm';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminCenter, AdminClass, AdminStaff, Program, SchoolYear, programChoices } from '../../core/admin-models';
import { AdminService, adminError } from '../../core/admin.service';
import { LEVELS, plural, uid } from '../../core/models';
import { Processing } from '../../core/processing';
import { ClassRequest, askFor, requestFit, requestSummary } from '../../core/class-request';
import { readSchedule, scheduleLine, timesProblem } from '../../core/class-schedule';
import { FormDialog } from '../../shared/form-dialog';
import { ScheduleField } from '../../shared/schedule-field';

/** The boxes a class cannot be saved without, in the order they appear on the form. */
type ClassNeed = 'center' | 'name' | 'program' | 'level';
const NEED_ASK: Record<ClassNeed, string> = { center: 'choose a center', name: 'enter the class name', program: 'choose a program', level: 'choose the reading level' };

/**
 * A-07 Classes per center. A class can have several teachers from its center, all equal: each can send it lessons,
 * see its children and run Hub Mode for it. "Give a class" on the dashboard opens here (?center=…&give=<teacher>)
 * with a pop-up for that teacher.
 */
@Component({
  selector: 'pl-admin-classes',
  imports: [FormsModule, RouterLink, FormDialog, ScheduleField],
  template: `
    <div class="page-head">
      <div>
        <h1>Classes</h1>
        <p>Groups of children at a center, with their program, level, schedule and teachers. A child can be in several classes.</p>
      </div>
      <div class="head-actions">
        <a class="btn btn-ghost" routerLink="/admin/programs">Programs and school years</a>
        <button type="button" class="btn btn-primary" (click)="startNew()">+ New class</button>
      </div>
    </div>

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    @if (editing()) {
      <pl-form-dialog #fd [title]="editId ? 'Change ' + editName : 'New class'" [lead]="editId ? 'Its children stay in the class.' : 'A group of children at one center, with its program, level, schedule and teachers.'" (closed)="editing.set(false)">
        <form (ngSubmit)="save($event)" novalidate>
        @let miss = missing();
        <div class="dlg-grid">
          <label class="field span"><span>Center</span>
            <select #centerBox class="select" name="c" [(ngModel)]="form.centerId" (ngModelChange)="form.teacherIds = []"
              [class.miss]="miss.includes('center')" [attr.aria-invalid]="miss.includes('center') || null" [attr.aria-describedby]="miss.includes('center') ? 'cls-missing' : null">
              @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </label>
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
              <span class="hint prog-note" id="prog-note">Not on the programs list — choose one from the list.</span>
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
          <fieldset class="field span picks">
            <legend class="label">Teachers</legend>
            <span class="hint">Tick one or more. Each teacher can send lessons to the class and see its children.</span>
            <div class="tick-list">
              @for (t of teachersFor(form.centerId); track t.id) {
                <label class="tick-row" [class.on]="form.teacherIds.includes(t.id)">
                  <input type="checkbox" [checked]="form.teacherIds.includes(t.id)" (change)="toggleTeacher(t.id)" />
                  <span class="tick-text">
                    <strong>{{ t.name }}</strong>
                    <span class="small muted">{{ t.role }}{{ t.active ? '' : ' · turned off' }} · {{ classCount(t) }}</span>
                  </span>
                </label>
              } @empty {
                <p class="small muted">No teachers at this center yet. Add one under <a routerLink="/admin/staff">Teachers and staff</a>.</p>
              }
            </div>
          </fieldset>
        </div>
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
      <pl-form-dialog #gd [title]="'Give ' + g.name + ' a class'" [lead]="g.center + '. Tick one or more classes. Each class keeps its other teachers.'" (closed)="giving.set(null)">
        <form (ngSubmit)="saveGive(g, $event)" novalidate>
          @if (requestSummary(g.request); as wants) {
            <p class="wants"><span class="small muted">{{ g.name }} asked for</span> <strong>{{ wants }}</strong></p>
          }
          @if (classesAt(g.centerId).length) {
            <div class="tick-list" role="group" [attr.aria-label]="'Classes at ' + g.center">
              @for (c of classesFor(g); track c.id) {
                <label class="tick-row" [class.on]="givePick().includes(c.id)">
                  <input type="checkbox" [checked]="givePick().includes(c.id)" (change)="toggleGive(c.id)" />
                  <span class="tick-text">
                    <strong>{{ c.name }}@switch (requestFit(c, g.request)) { @case (2) { <span class="fit">Fits the request</span> } @case (1) { <span class="fit part">Same program</span> } }</strong>
                    <span class="small muted">{{ c.program }} · {{ c.level }}{{ c.schedule ? ' · ' + c.schedule : '' }} · {{ c.children }}&nbsp;{{ c.children === 1 ? 'child' : 'children' }}</span>
                    <span class="small">{{ c.teachers.length ? 'Teachers: ' + c.teachers.join(', ') : 'No teacher yet' }}</span>
                  </span>
                </label>
              }
            </div>
          } @else {
            <p class="small muted">No classes at {{ g.center }} yet. Make one with {{ g.name }} as its teacher.</p>
          }
          <button type="button" class="btn btn-ghost btn-sm new-with" (click)="newClassFor(g)">+ New class {{ g.request?.name ? '“' + g.request?.name + '” ' : '' }}with {{ g.name }}</button>
          @if (giveError()) { <p class="dlg-error" role="alert">{{ giveError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="gd.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy() || !giveChanged()">Save classes</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    <div class="card adm-table">
      <div class="adm-tools">
        <label class="field"><span>Center</span>
          <select class="select" [ngModel]="center()" (ngModelChange)="center.set($event)" name="fc">
            <option value="">All centers</option>
            @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
        </label>
        <label class="field"><span>Program</span>
          <select class="select" [ngModel]="program()" (ngModelChange)="program.set($event)" name="fp">
            <option value="">All programs</option>
            @for (p of programsInUse(); track p) { <option [value]="p">{{ p }}</option> }
          </select>
        </label>
        <label class="field"><span>School year</span>
          <select class="select" [ngModel]="year()" (ngModelChange)="year.set($event)" name="fy">
            <option value="">All years</option>
            @for (y of years(); track y.id) { <option [value]="y.id">{{ y.label }}</option> }
          </select>
        </label>
      </div>
      @if (rows().length) {
        <table class="table stack-md">
          <thead><tr><th>Class</th><th>Level</th><th class="hide-xs">Schedule</th><th class="hide-xs">Teachers</th><th>Children</th><th class="hide-xs">Center</th><th></th></tr></thead>
          <tbody>
            @for (c of rows(); track c.id) {
              <tr>
                <td><strong>{{ c.name }}</strong><span class="adm-sub">{{ c.program }}{{ yearLabel(c.schoolYear) ? ' · ' + yearLabel(c.schoolYear) : '' }}</span></td>
                <td><span class="lvl" [attr.data-level]="c.level">{{ c.level }}</span></td>
                <td class="small hide-xs" data-label="Schedule">{{ c.schedule || '—' }}</td>
                <td class="small hide-xs" data-label="Teachers">{{ c.teachers.length ? c.teachers.join(', ') : 'No teacher yet' }}</td>
                <td data-label="Children"><a class="count-link" [routerLink]="['/admin/students']" [queryParams]="{ center: c.centerId, class: c.id }">{{ c.children }}</a></td>
                <td class="small hide-xs" data-label="Center">{{ c.center }}</td>
                <td>
                  <div class="adm-actions">
                    <button type="button" class="btn btn-ghost btn-sm" (click)="edit(c)" [disabled]="busy()">Change</button>
                    <button type="button" class="btn btn-danger btn-sm" (click)="remove(c, $event)" [disabled]="busy()">Remove</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <div class="empty">{{ loaded() ? (classes().length ? 'No classes match these choices.' : 'No classes yet.') : 'Loading…' }}</div>
      }
    </div>
  `,
  // The children count is a one- or two-digit link: on touch screens it gets a full 44 px touch area.
  // Tick rows: the same look as the teacher's "Send to classes" list.
  styles: `
    .head-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    @media (pointer: coarse) { .count-link { position: relative; } .count-link::after { content: ""; position: absolute; inset: -14px -18px; } }
    .picks { border: 0; margin: 0; padding: 0; min-width: 0; }
    .picks legend { padding: 0; margin-bottom: 6px; }
    .tick-list { display: grid; gap: 8px; }
    .picks .tick-list { margin-top: 4px; max-height: 248px; overflow-y: auto; overscroll-behavior: contain; }
    .tick-row {
      display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 10px;
      border: 1px solid var(--line); background: var(--white); cursor: pointer;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }
    .tick-row input { width: 18px; height: 18px; margin: 2px 0 0; accent-color: var(--accent); flex: none; }
    .tick-row.on { border-color: var(--accent); background: var(--accent-tint); }
    /* One focus ring, around the whole row (not a second one on the box). */
    .tick-row:has(input:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
    .tick-row input:focus-visible { outline: none; }
    .tick-text { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
    .new-with { margin-top: 14px; }
    /* What the teacher asked for, above their center's classes; classes that fit are listed first and tagged. */
    .wants { margin: 0 0 12px; padding: 10px 12px; border-radius: 10px; background: var(--accent-tint); display: grid; gap: 2px; }
    .fit { margin-left: 8px; padding: 1px 8px; border-radius: 999px; font-size: 12px; font-weight: 700; white-space: nowrap; background: var(--good-bg); color: var(--good); }
    .fit.part { background: #eef1ee; color: var(--muted); }
    @media (prefers-reduced-motion: reduce) { .tick-row { transition: none; } }
  `,
})
export class AdminClassesPage {
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly levels = LEVELS;
  readonly centers = signal<AdminCenter[]>([]);
  readonly classes = signal<AdminClass[]>([]);
  readonly staff = signal<AdminStaff[]>([]);
  readonly loaded = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly editing = signal(false);
  readonly formError = signal('');
  /** Set when saving was tried with something missing: from then on the missing boxes show in red until filled. */
  readonly tried = signal(false);
  private readonly centerBox = viewChild<ElementRef<HTMLSelectElement>>('centerBox');
  private readonly nameBox = viewChild<ElementRef<HTMLInputElement>>('nameBox');
  private readonly programBox = viewChild<ElementRef<HTMLSelectElement>>('programBox');
  private readonly levelBox = viewChild<ElementRef<HTMLSelectElement>>('levelBox');
  private readonly schedule = viewChild(ScheduleField);
  readonly center = signal('');
  readonly program = signal('');
  /** The school year shown: the current one at first. */
  readonly year = signal('');
  readonly programs = signal<Program[]>([]);
  readonly years = signal<SchoolYear[]>([]);
  /** "Give a class": the teacher who asked, and the classes ticked for them. */
  readonly giving = signal<AdminStaff | null>(null);
  readonly givePick = signal<string[]>([]);
  readonly giveError = signal('');
  readonly giveChanged = computed(() => {
    const before = this.giving()?.classIds ?? [];
    const now = this.givePick();
    return now.length !== before.length || now.some((id) => !before.includes(id));
  });
  editId = '';
  editName = '';
  /** The class's teachers when the form opened: a teacher turned off since then still shows (and may stay). */
  private editKeep: string[] = [];
  form = this.blank();

  readonly rows = computed(() =>
    this.classes().filter(
      (c) => (!this.center() || c.centerId === this.center()) && (!this.program() || c.program === this.program()) && (!this.year() || c.schoolYear === this.year()),
    ),
  );
  readonly programsInUse = computed(() => [...new Set([...this.programs().map((p) => p.name), ...this.classes().map((c) => c.program)])]);
  /** The class's program when the form opened, if it is not on the programs list (classes made before the list). */
  olderProgram = '';
  /** The program list, with the class's older program name first: it saves unchanged until another is picked. */
  programOptions(): string[] {
    return programChoices(
      this.programs().map((p) => p.name),
      this.olderProgram,
    );
  }

  yearLabel(id: string | null | undefined): string {
    return (id && this.years().find((y) => y.id === id)?.label) || '';
  }

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    if (params.get('center')) this.center.set(params.get('center')!);
    void this.load().then(() => {
      if (params.get('add')) this.startNew();
      const give = params.get('give');
      if (give) this.openGive(give);
    });
  }

  private blank() {
    const current = this.years().find((y) => y.current)?.id ?? null;
    return { centerId: '', name: '', program: '', level: 'Word', times: readSchedule(''), schoolYear: current as string | null, teacherIds: [] as string[] };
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

  teachersFor(centerId: string): AdminStaff[] {
    return this.staff().filter((s) => s.centerId === centerId && (s.active || this.editKeep.includes(s.id)));
  }

  classesAt(centerId: string): AdminClass[] {
    return this.classes().filter((c) => c.centerId === centerId);
  }

  readonly requestSummary = requestSummary;
  readonly requestFit = requestFit;

  /** "Give a class": the teacher's center's classes, the ones that fit what they asked for first. */
  classesFor(t: AdminStaff): AdminClass[] {
    return this.classesAt(t.centerId)
      .map((c, i) => ({ c, i, fit: requestFit(c, t.request) }))
      .sort((a, b) => b.fit - a.fit || a.i - b.i)
      .map((x) => x.c);
  }

  classCount(t: AdminStaff): string {
    const n = t.classes.length;
    return n === 0 ? 'no class yet' : n === 1 ? '1 class' : `${n} classes`;
  }

  toggleTeacher(id: string): void {
    const ids = this.form.teacherIds;
    this.form.teacherIds = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  }

  async load(): Promise<void> {
    try {
      const [centers, classes, staff, programs, years] = await Promise.all([
        this.admin.centers(),
        this.admin.classes(),
        this.admin.staff(),
        this.admin.programs(),
        this.admin.schoolYears(),
      ]);
      this.programs.set(programs);
      this.years.set(years);
      if (!this.route.snapshot.queryParamMap.get('class')) this.year.set(years.find((y) => y.current)?.id ?? '');
      this.centers.set(centers);
      this.classes.set(classes);
      this.staff.set(staff);
    } catch (e) {
      this.error.set(adminError(e));
    } finally {
      this.loaded.set(true);
    }
  }

  startNew(preset: { centerId?: string; teacherIds?: string[]; request?: ClassRequest | null } = {}): void {
    this.editId = '';
    this.editName = '';
    this.editKeep = [];
    this.olderProgram = '';
    // A teacher's request fills in the class's name, program (if still on the list), reading level, days and time. A level
    // the teacher left on "Not sure yet" stays empty: the administrator chooses it (live QA run of 23 Dec 2026, P-06).
    const r = preset.request;
    const blank = this.blank();
    this.form = {
      ...blank,
      centerId: preset.centerId || this.center() || this.centers()[0]?.id || '',
      name: r?.name ?? '',
      program: r?.program && this.programs().some((p) => p.name === r.program) ? r.program : '',
      level: !r ? blank.level : r.level && (LEVELS as readonly string[]).includes(r.level) ? r.level : '',
      times: readSchedule(r?.schedule),
      teacherIds: preset.teacherIds ?? [],
    };
    this.formError.set('');
    this.tried.set(false);
    this.editing.set(true);
  }

  edit(c: AdminClass): void {
    this.editId = c.id;
    this.editName = c.name;
    // Only teachers of the class's own center can be on it (one who moved to another center drops off when saved).
    const here = new Set(this.staff().filter((s) => s.centerId === c.centerId).map((s) => s.id));
    this.editKeep = c.teacherIds.filter((id) => here.has(id));
    this.olderProgram = this.programs().some((p) => p.name === c.program) ? '' : c.program;
    this.form = {
      centerId: c.centerId,
      name: c.name,
      program: c.program,
      level: c.level,
      times: readSchedule(c.schedule),
      schoolYear: c.schoolYear ?? null,
      teacherIds: [...this.editKeep],
    };
    this.formError.set('');
    this.tried.set(false);
    this.editing.set(true);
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
    this.busy.set(true);
    const r = await this.processing.run({
      title: isNew ? `Adding ${name}` : `Saving ${name}`,
      detail: this.centers().find((c) => c.id === this.form.centerId)?.name,
      from: event,
      errorText: adminError,
      run: async () => {
        await this.admin.saveClass(id, { ...form, schedule: scheduleLine(times), teacherIds: [...form.teacherIds] });
        await this.refresh();
        this.editing.set(false);
      },
      done: { title: isNew ? 'Class added' : 'Class saved', detail: name },
    });
    this.busy.set(false);
    if (!r.ok) this.formError.set(r.error);
  }

  /** Classes and teachers both change when a teacher is given a class. */
  private async refresh(): Promise<void> {
    const [classes, staff] = await Promise.all([this.admin.classes(), this.admin.staff()]);
    this.classes.set(classes);
    this.staff.set(staff);
  }

  /** From the dashboard's "Give a class": a pop-up for that teacher, over their center's classes. */
  private openGive(teacherId: string): void {
    // The link has done its job: a refresh or Back does not open the pop-up again.
    void this.router.navigate([], { relativeTo: this.route, queryParams: { give: null }, queryParamsHandling: 'merge', replaceUrl: true });
    const t = this.staff().find((s) => s.id === teacherId);
    if (!t) return this.error.set('That teacher was not found. They may have been removed.');
    if (!t.active) return this.error.set(`${t.name}'s account is turned off. Turn it back on under Teachers and staff first.`);
    this.center.set(t.centerId);
    this.givePick.set([...t.classIds]);
    this.giveError.set('');
    this.giving.set(t);
  }

  toggleGive(classId: string): void {
    this.givePick.update((ids) => (ids.includes(classId) ? ids.filter((x) => x !== classId) : [...ids, classId]));
  }

  /** "+ New class with …": the class form, at the teacher's center, with the teacher ticked and what they asked for filled in. */
  newClassFor(t: AdminStaff): void {
    this.giving.set(null);
    this.startNew({ centerId: t.centerId, teacherIds: [t.id], request: t.request });
  }

  async saveGive(t: AdminStaff, event?: Event): Promise<void> {
    this.giveError.set('');
    const pick = this.givePick();
    const names = this.classes()
      .filter((c) => pick.includes(c.id))
      .map((c) => c.name);
    const n = pick.length;
    this.busy.set(true);
    const r = await this.processing.run({
      title: n ? `Giving ${t.name} ${n === 1 ? 'a class' : `${n} classes`}` : `Saving ${t.name}'s classes`,
      detail: t.center,
      from: event,
      errorText: adminError,
      run: async () => {
        await this.admin.setTeacherClasses(t.id, pick);
        await this.refresh();
        this.giving.set(null);
      },
      done: { title: n ? `${t.name} has ${n === 1 ? 'a class' : `${n} classes`}` : 'Classes saved', detail: names.join(', ') || 'No class for now' },
    });
    this.busy.set(false);
    if (!r.ok) this.giveError.set(r.error);
  }

  async remove(c: AdminClass, event?: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Remove ${c.name}?`,
      detail: `${c.center}. Its ${plural(c.children, 'child leaves', 'children leave')} this class; their other classes and records stay. Lessons sent to it stay with their teachers, who can send them to another class.`,
      action: 'Remove class',
    });
    if (!ok) return;
    this.busy.set(true);
    const r = await this.processing.run({
      title: `Removing ${c.name}`,
      detail: `${c.center} · the children stay in the program`,
      from: event,
      errorText: adminError,
      run: async () => {
        await this.admin.deleteClass(c.id);
        await this.refresh();
      },
      done: { title: 'Class removed', detail: c.name },
    });
    this.busy.set(false);
    if (!r.ok) this.error.set(r.error);
  }
}

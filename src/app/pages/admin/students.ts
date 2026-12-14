import { Component, computed, inject, signal } from '@angular/core';
import { Confirm } from '../../core/confirm';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminCenter, AdminClass, AdminStudent, ENROLL_LABEL, Enrollment, EnrollStatus, OUT_STATUSES, StudentPatch, fmtDate, formalName } from '../../core/admin-models';
import { KidAvatar } from '../../shared/kid-avatar';
import { FormDialog } from '../../shared/form-dialog';
import { AdminService, adminError } from '../../core/admin.service';
import { Processing } from '../../core/processing';

/**
 * A-16 Students in every center. A child can be in several classes, so several programs (Plan 02): each enrollment
 * has a start date and a status (active, finished, dropped, withdrawn or inactive with the reason and date (Plan 13,
 * step 17), or moved). Mark as left keeps the records.
 */
@Component({
  selector: 'pl-admin-students',
  imports: [FormsModule, KidAvatar, RouterLink, FormDialog],
  template: `
    <div class="page-head">
      <div>
        <h1>Students</h1>
        <p>Every child in the program. Children are added with their family, by their parent on the phone, or from AHA's Centralized Database.</p>
      </div>
      <div class="head-actions">
        <a class="btn btn-ghost" routerLink="/admin/import">Import learners</a>
        <a class="btn btn-primary" routerLink="/admin/families" [queryParams]="{ add: 1 }">+ Add a family</a>
      </div>
    </div>

    @if (editing(); as e) {
      <pl-form-dialog #fd [title]="'Change ' + full(e)" [lead]="e.center + (e.parentName ? ' · parent: ' + e.parentName : '')" (closed)="editing.set(null)">
        <form (ngSubmit)="saveEdit($event)" novalidate>
          <div class="dlg-grid">
            <div class="name3 span">
              <label class="field"><span>Surname</span><input class="input" name="sn" [(ngModel)]="form.surname" maxlength="80" autocomplete="off" /></label>
              <label class="field"><span>First name</span><input class="input" name="n" [(ngModel)]="form.name" maxlength="60" autocomplete="off" /></label>
              <label class="field mi"><span>M.I.</span><input class="input" name="mi" [(ngModel)]="form.middleInitial" maxlength="10" autocomplete="off" /></label>
            </div>
            <label class="field"><span>Grade</span>
              <select class="select" name="g" [(ngModel)]="form.grade">
                @if (form.grade === 0) { <option [ngValue]="0">Not set yet</option> }
                @for (g of [1, 2, 3, 4]; track g) { <option [ngValue]="g">Grade {{ g }}</option> }
              </select>
            </label>
            <label class="field"><span>Learning Center</span>
              <select class="select" name="lc" [(ngModel)]="form.centerId">
                @for (c of centers(); track c.id) { <option [ngValue]="c.id">{{ c.name }}</option> }
              </select>
            </label>
            <label class="field"><span>School</span><input class="input" name="sch" [(ngModel)]="form.school" maxlength="160" placeholder="e.g. Tondo Elementary School" /></label>
          </div>
          <label class="check"><input type="checkbox" name="as" [(ngModel)]="form.assentSigned" /><span>Assent form signed (paper)</span></label>
          @if (form.centerId === e.centerId) {
            <fieldset class="enr">
              <legend class="label">Classes and programs</legend>
              <span class="hint">A child can be in several classes, for example Achievers English and SEL. Changes here save at once.</span>
              @for (en of enr(); track en.id) {
                <div class="enr-row" [class.ended]="en.status !== 'active'">
                  <span class="enr-text">
                    <strong>{{ en.className }}</strong>
                    <span class="small muted">{{ en.program }}{{ yearOf(en) }} · from {{ fmt(en.startedOn) }}{{ en.endedOn ? ' to ' + fmt(en.endedOn) : '' }}</span>
                    @if (en.reason) { <span class="small">{{ en.reason }}</span> }
                  </span>
                  <span class="pill" [class.pill-teal]="en.status === 'active'" [class.pill-grey]="en.status !== 'active'">{{ statusLabel[en.status] }}</span>
                  @if (en.status === 'active') {
                    <button type="button" class="btn btn-ghost btn-sm" (click)="startEnd(en)" [disabled]="busy()">End…</button>
                  } @else {
                    <button type="button" class="btn btn-ghost btn-sm" (click)="setEnrollment(en, { status: 'active' }, $event)" [disabled]="busy()">Active again</button>
                  }
                </div>
                @if (ending()?.id === en.id) {
                  <div class="enr-end">
                    <label class="field"><span>How it ended</span>
                      <select class="select" name="es" [(ngModel)]="endForm.status">
                        <option value="finished">Finished the program</option>
                        <option value="dropped">Dropped</option>
                        <option value="withdrawn">Withdrawn</option>
                        <option value="inactive">Inactive</option>
                        <option value="moved">Moved to another class or center</option>
                      </select>
                    </label>
                    <label class="field"><span>{{ endForm.status === 'inactive' ? 'Since' : 'On' }}</span><input class="input" type="date" name="ed" [(ngModel)]="endForm.endedOn" /></label>
                    <label class="field span"><span>Reason {{ needsReason(endForm.status) ? '' : '(optional)' }}</span><input class="input" name="er" [(ngModel)]="endForm.reason" maxlength="200" placeholder="e.g. The family moved away" /></label>
                    @if (needsReason(endForm.status)) {
                      <span class="hint span">The child's row stays in the class's tracker, marked {{ statusLabel[endForm.status] }} from this day, with the reason. “Active again” brings them back.</span>
                    }
                    <div class="enr-btns span">
                      <button type="button" class="btn btn-ghost btn-sm" (click)="ending.set(null)">Cancel</button>
                      <button type="button" class="btn btn-primary btn-sm" (click)="saveEnd(en, $event)" [disabled]="busy()">Save</button>
                    </div>
                  </div>
                }
              } @empty {
                <p class="small muted">Not in a class yet.</p>
              }
              @if (addable(e).length) {
                <div class="enr-add">
                  <label class="field"><span>Add to a class</span>
                    <select class="select" name="ac" [(ngModel)]="addForm.classId">
                      <option value="" disabled>Choose a class</option>
                      @for (c of addable(e); track c.id) { <option [value]="c.id">{{ c.name }} · {{ c.program }}</option> }
                    </select>
                  </label>
                  <label class="field"><span>From</span><input class="input" type="date" name="ad" [(ngModel)]="addForm.startedOn" /></label>
                  <button type="button" class="btn btn-ghost btn-sm" (click)="addEnrollment(e, $event)" [disabled]="busy() || !addForm.classId">+ Add</button>
                </div>
              }
            </fieldset>
          }
          <p class="hint">{{ e.parentConsent ? 'Parent’s consent form signed ' + fmt(e.parentConsent) + '.' : 'The parent’s consent form is not recorded yet (Parents and families → Edit).' }} The child picks an avatar on the phone.</p>
          @if (form.centerId !== e.centerId) {
            <!-- The family's phone serves one center, so the whole family moves. -->
            <p class="dlg-note move-note" role="status">
              {{ e.name }} moves to <b>{{ centerName(form.centerId) }}</b> with the whole family, so the family's phone gets that center's lessons.
              @if (siblings(e).length) { {{ names(siblings(e)) }} {{ siblings(e).length === 1 ? 'moves' : 'move' }} too and will need a class there. }
              Reading checks and lesson results move along. Their classes here end as “moved”; choose new classes after saving.
            </p>
          }
          <p class="hint dlg-note">Reading level: <span class="lvl" [attr.data-level]="e.level">{{ e.level }}</span> · it changes with the teacher's reading checks.</p>
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save changes</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    <div class="card adm-table">
      <div class="adm-tools">
        <label class="field"><span>Center</span>
          <select class="select" [ngModel]="center()" (ngModelChange)="center.set($event); klass.set('')" name="fc">
            <option value="">All centers</option>
            @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
        </label>
        <label class="field"><span>Class</span>
          <select class="select" [ngModel]="klass()" (ngModelChange)="klass.set($event)" name="fk">
            <option value="">All classes</option>
            @for (c of classesFor(center()); track c.id) { <option [value]="c.id">{{ c.name }}{{ center() ? '' : ' · ' + c.center }}</option> }
          </select>
        </label>
        <label class="field"><span>Search</span><input class="input" type="search" [ngModel]="q()" (ngModelChange)="q.set($event)" name="q" placeholder="Child or parent" /></label>
        <label class="adm-check"><input type="checkbox" [ngModel]="showLeft()" (ngModelChange)="showLeft.set($event)" name="sl" /> Show children who left</label>
      </div>
      <p class="small muted count">{{ rows().length }} {{ rows().length === 1 ? 'child' : 'children' }}</p>
      @if (rows().length) {
        <table class="table stack-md">
          <thead><tr><th>Child</th><th class="hide-xs">Grade</th><th>Level</th><th>Classes</th><th class="hide-xs">Parent</th><th class="hide-xs hide-md">Center</th><th></th></tr></thead>
          <tbody>
            @for (s of rows(); track s.id) {
              <tr [class.dim]="s.left">
                <td>
                  <pl-kid class="adm-avatar" [avatar]="s.avatar" [name]="s.name" aria-hidden="true" />
                  <strong>{{ full(s) }}</strong>
                  @if (s.addedBy === 'parent') { <span class="pill pill-grey by">Added by parent</span> }
                  @if (s.left) { <span class="pill pill-grey by">Left</span> }
                  @if (s.assentSigned) { <span class="pill pill-teal by" title="Assent form signed (paper)">Assent ✓</span> }
                </td>
                <td class="hide-xs" data-label="Grade">{{ s.grade || '—' }}</td>
                <td><span class="lvl" [attr.data-level]="s.level">{{ s.level }}</span></td>
                <td data-label="Classes">
                  @for (en of active(s); track en.id) { <span class="cls">{{ en.className }}<span class="adm-sub">{{ en.program }}</span></span> } @empty { No class }
                </td>
                <td class="small hide-xs" data-label="Parent">{{ s.parentName || '—' }}@if (s.school) { <span class="adm-sub">{{ s.school }}</span> }</td>
                <td class="small hide-xs hide-md" data-label="Center">{{ s.center }}</td>
                <td>
                  <div class="adm-actions">
                    @if (!s.left) {
                      <button type="button" class="btn btn-ghost btn-sm" (click)="openEdit(s)" [disabled]="busy()">Change</button>
                    }
                    @if (s.left) {
                      <button type="button" class="btn btn-ghost btn-sm" (click)="setLeft(s, false, $event)" [disabled]="busy()">Back in the program</button>
                    } @else {
                      <button type="button" class="btn btn-ghost btn-sm" (click)="setLeft(s, true, $event)" [disabled]="busy()">Mark as left</button>
                    }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <div class="empty">{{ loaded() ? 'No children match.' : 'Loading…' }}</div>
      }
    </div>
  `,
  styles: `
    .count { padding: 0 12px 6px; }
    .head-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .name3 { display: grid; grid-template-columns: 1fr 1fr 84px; gap: 12px; }
    @media (max-width: 560px) { .name3 { grid-template-columns: 1fr 1fr; } }
    .cls { display: block; }
    .cls + .cls { margin-top: 4px; }
    .enr { border: 0; margin: 14px 0 0; padding: 0; min-width: 0; display: grid; gap: 8px; }
    .enr legend { padding: 0; margin-bottom: 4px; }
    .enr-row { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--white); }
    .enr-row.ended { background: var(--bg, #f6f7f6); }
    .enr-text { display: grid; gap: 2px; flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .enr-end { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 12px; border-radius: 10px; background: var(--accent-tint); }
    .enr-end .span { grid-column: 1 / -1; }
    .enr-btns { display: flex; justify-content: flex-end; gap: 8px; }
    .enr-add { display: grid; grid-template-columns: 1fr 160px auto; gap: 10px; align-items: end; }
    @media (max-width: 560px) { .enr-add, .enr-end { grid-template-columns: 1fr; } }
    .by { margin-left: 6px; }
    .check { display: inline-flex; gap: 8px; align-items: center; min-height: 40px; font-weight: 600; margin-top: 6px; }
    .check input { width: 18px; height: 18px; accent-color: var(--accent); }
    .adm-avatar { margin-right: 6px; }
    tr.dim td { opacity: .6; }
    .move-note { padding: 10px 12px; border-radius: 10px; background: var(--sun-soft, #fff6dc); color: var(--ink); }
  `,
})
export class AdminStudentsPage {
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  readonly centers = signal<AdminCenter[]>([]);
  readonly classes = signal<AdminClass[]>([]);
  readonly students = signal<AdminStudent[]>([]);
  readonly loaded = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly center = signal('');
  readonly klass = signal('');
  readonly q = signal('');
  readonly showLeft = signal(false);
  readonly editing = signal<AdminStudent | null>(null);
  readonly formError = signal('');
  readonly fmt = fmtDate;
  readonly full = formalName;
  readonly statusLabel = ENROLL_LABEL;
  form = { name: '', surname: '', middleInitial: '', grade: 1, centerId: '', school: '', assentSigned: false };
  /** The classes of the child being changed, and the one being ended. */
  readonly enr = signal<Enrollment[]>([]);
  readonly ending = signal<Enrollment | null>(null);
  endForm = { status: 'finished' as Exclude<EnrollStatus, 'active'>, endedOn: '', reason: '' };
  addForm = { classId: '', startedOn: '' };

  readonly rows = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.students().filter(
      (s) =>
        (!this.center() || s.centerId === this.center()) &&
        (!this.klass() || this.active(s).some((en) => en.classId === this.klass())) &&
        (this.showLeft() || !s.left) &&
        (!q || formalName(s).toLowerCase().includes(q) || (s.parentName ?? '').toLowerCase().includes(q)),
    );
  });

  constructor() {
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    if (params.get('center')) this.center.set(params.get('center')!);
    if (params.get('class')) this.klass.set(params.get('class')!);
    void this.load();
  }

  /** The classes a child is in now (older data: their one class). */
  active(s: AdminStudent): Enrollment[] {
    if (s.enrollments) return s.enrollments.filter((en) => en.status === 'active');
    return s.classId
      ? [{ id: s.classId, classId: s.classId, className: s.className ?? '', program: '', schoolYear: null, status: 'active', startedOn: '', endedOn: null, reason: '' }]
      : [];
  }

  yearOf(en: Enrollment): string {
    return en.schoolYear ? ` · A.Y. ${en.schoolYear.replace('-', '–')}` : '';
  }

  /** Classes of the child's center that they are not in now. */
  addable(s: AdminStudent): AdminClass[] {
    const now = new Set(this.enr().filter((en) => en.status === 'active').map((en) => en.classId));
    return this.classes().filter((c) => c.centerId === s.centerId && !now.has(c.id));
  }

  private today(): string {
    return new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
  }

  startEnd(en: Enrollment): void {
    this.endForm = { status: 'finished', endedOn: this.today(), reason: '' };
    this.ending.set(en);
  }

  /** Dropped, Withdrawn and Inactive need the reason (AHA's monthly report counts them with their reasons, Q24). */
  needsReason(status: EnrollStatus): boolean {
    return OUT_STATUSES.includes(status);
  }

  async saveEnd(en: Enrollment, event?: Event): Promise<void> {
    const ask: Partial<Record<EnrollStatus, string>> = {
      dropped: 'Write why the child dropped.',
      withdrawn: 'Write why the child was withdrawn.',
      inactive: 'Write why the child is inactive.',
    };
    if (this.needsReason(this.endForm.status) && !this.endForm.reason.trim()) return this.formError.set(ask[this.endForm.status] ?? '');
    if (this.needsReason(this.endForm.status) && !this.endForm.endedOn) return this.formError.set('Pick the date.');
    await this.setEnrollment(en, { status: this.endForm.status, endedOn: this.endForm.endedOn || null, reason: this.endForm.reason.trim() }, event);
  }

  async setEnrollment(en: Enrollment, patch: { status: EnrollStatus; endedOn?: string | null; reason?: string }, event?: Event): Promise<void> {
    const s = this.editing();
    if (!s) return;
    await this.enrollmentCall(s, () => this.admin.updateEnrollment(en.id, patch), patch.status === 'active' ? `${en.className}: active again` : `${en.className}: ${ENROLL_LABEL[patch.status].toLowerCase()}`, event);
    this.ending.set(null);
  }

  async addEnrollment(s: AdminStudent, event?: Event): Promise<void> {
    const c = this.classes().find((x) => x.id === this.addForm.classId);
    if (!c) return;
    await this.enrollmentCall(s, () => this.admin.enrol(s.id, c.id, this.addForm.startedOn || undefined), `Added to ${c.name}`, event);
    this.addForm = { classId: '', startedOn: this.today() };
  }

  private async enrollmentCall(s: AdminStudent, call: () => Promise<Enrollment[]>, done: string, event?: Event): Promise<void> {
    this.formError.set('');
    this.busy.set(true);
    const r = await this.processing.run({
      title: 'Saving the classes',
      detail: formalName(s),
      from: event,
      quick: true,
      errorText: adminError,
      run: async () => {
        const list = await call();
        this.enr.set(list);
        const main = list.filter((x) => x.status === 'active').sort((a, b) => a.startedOn.localeCompare(b.startedOn))[0];
        const updated = { ...s, enrollments: list, classId: main?.classId ?? null, className: main?.className ?? null };
        this.students.update((all) => all.map((x) => (x.id === s.id ? updated : x)));
        this.classes.set(await this.admin.classes());
      },
      done: { title: done, detail: formalName(s) },
    });
    this.busy.set(false);
    if (!r.ok) this.formError.set(r.error);
  }

  centerName(id: string): string {
    return this.centers().find((c) => c.id === id)?.name ?? '';
  }

  /** Brothers and sisters: the other children of the same family. */
  siblings(s: AdminStudent): AdminStudent[] {
    return s.familyId ? this.students().filter((x) => x.familyId === s.familyId && x.id !== s.id) : [];
  }

  names(list: AdminStudent[]): string {
    const n = list.map((x) => x.name);
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0] ?? '';
  }

  classesFor(centerId: string): AdminClass[] {
    return this.classes().filter((c) => !centerId || c.centerId === centerId);
  }

  async load(): Promise<void> {
    try {
      const [centers, classes, students] = await Promise.all([this.admin.centers(), this.admin.classes(), this.admin.students({ includeLeft: true })]);
      this.centers.set(centers);
      this.classes.set(classes);
      this.students.set(students);
    } catch (e) {
      this.error.set(adminError(e));
    } finally {
      this.loaded.set(true);
    }
  }

  openEdit(s: AdminStudent): void {
    this.form = {
      name: s.name,
      surname: s.surname ?? '',
      middleInitial: s.middleInitial ?? '',
      grade: s.grade,
      centerId: s.centerId,
      school: s.school ?? '',
      assentSigned: !!s.assentSigned,
    };
    this.enr.set(s.enrollments ?? this.active(s));
    this.ending.set(null);
    this.addForm = { classId: '', startedOn: this.today() };
    this.formError.set('');
    this.editing.set(s);
  }

  async saveEdit(event?: Event): Promise<void> {
    const s = this.editing();
    if (!s) return;
    this.formError.set('');
    const name = this.form.name.trim();
    if (!name) return this.formError.set("Enter the child's first name.");
    const patch: StudentPatch = {};
    if (name !== s.name) patch.name = name;
    if (this.form.surname.trim() !== (s.surname ?? '')) patch.surname = this.form.surname.trim();
    if (this.form.middleInitial.trim() !== (s.middleInitial ?? '')) patch.middleInitial = this.form.middleInitial.trim();
    if (this.form.grade !== s.grade) patch.grade = this.form.grade;
    const moving = this.form.centerId !== s.centerId;
    if (moving) patch.centerId = this.form.centerId;
    if (moving) patch.classId = null;
    if (this.form.school.trim() !== (s.school ?? '')) patch.school = this.form.school.trim();
    if (this.form.assentSigned !== !!s.assentSigned) patch.assentSigned = this.form.assentSigned;
    if (!Object.keys(patch).length) return this.editing.set(null);
    this.busy.set(true);
    const r = await this.processing.run({
      title: `Saving ${name}'s details`,
      detail: `${this.form.grade ? `Grade ${this.form.grade} · ` : ''}${this.centerName(this.form.centerId)}`,
      from: event,
      errorText: adminError,
      run: async () => {
        const updated = await this.admin.updateStudent(s.id, patch);
        // A move takes the family along (brothers and sisters lose their old classes): reload everyone.
        if (moving) this.students.set(await this.admin.students({ includeLeft: true }));
        else this.students.update((list) => list.map((x) => (x.id === s.id ? updated : x)));
        this.editing.set(null);
      },
      done: { title: 'Details saved', detail: moving ? `${name} · now at ${this.centerName(this.form.centerId)}` : name },
    });
    this.busy.set(false);
    if (!r.ok) this.formError.set(r.error);
  }

  async setLeft(s: AdminStudent, left: boolean, event?: Event): Promise<void> {
    if (
      left &&
      !(await this.confirm.ask({
        title: `Mark ${s.name} as left the program?`,
        detail: 'Their reading checks and history are kept, and you can bring them back later.',
        action: 'Mark as left',
        icon: 'alert',
      }))
    )
      return;
    await this.patch(s, { left }, left ? `Marking ${s.name} as left` : `Bringing ${s.name} back`, left ? 'Marked as left' : 'Back in the program', event);
  }

  /** Small changes: the loader only shows if the server takes a moment. */
  private async patch(s: AdminStudent, patch: { left: boolean }, title: string, doneTitle: string, event?: Event): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    const r = await this.processing.run({
      title,
      detail: s.center,
      from: event,
      quick: true,
      errorText: adminError,
      run: async () => {
        const updated = await this.admin.updateStudent(s.id, patch);
        this.students.update((list) => list.map((x) => (x.id === s.id ? updated : x)));
      },
      done: { title: doneTitle, detail: s.name },
    });
    this.busy.set(false);
    if (!r.ok) this.error.set(r.error);
  }
}

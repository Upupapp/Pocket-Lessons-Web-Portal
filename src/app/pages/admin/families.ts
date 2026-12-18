import { Component, computed, inject, signal } from '@angular/core';
import { ApiError } from '../../core/api';
import { Confirm } from '../../core/confirm';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ActivationCodeInfo, AdminCenter, AdminClass, AdminFamily, fmtDate, formalName } from '../../core/admin-models';
import { KidAvatar } from '../../shared/kid-avatar';
import { AdminService, adminError } from '../../core/admin.service';
import { GRADES, plural } from '../../core/models';
import { Processing } from '../../core/processing';
import { CopyButton } from '../../shared/copy-button';
import { FormDialog } from '../../shared/form-dialog';
import { CodeSlips } from '../../shared/code-slips';
import type { CodeSlip } from '../../core/phone-codes';

interface ChildRow {
  name: string;
  surname: string;
  middleInitial: string;
  grade: number;
  classId: string | null;
  avatar: string | null;
  school: string;
  assentSigned: boolean;
  /** Children already in Students with this name (from the import or a tracker), when the server found any. */
  same?: SameChild[];
  /** The administrator's answer: a child's id (the same child joins this family) or "new" (a different child). */
  pick?: string;
}

/** A child already in Students with the same name as one on the form. */
interface SameChild {
  id: string;
  name: string;
  grade: number;
  school: string;
  parentName: string | null;
  classes: string[];
}

/** The "Edit" pop-up: the parent's details and AHA's paper forms. */
interface EditForm {
  id: string;
  parentName: string;
  phone: string;
  address: string;
  consent: boolean;
  consentOn: string;
  children: { id: string; name: string; surname: string; middleInitial: string; school: string; assentSigned: boolean }[];
}

/** Today in the Philippines, "2026-12-11". */
const todayPh = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

/**
 * A-10/A-11/A-12 Parents and families: add a parent with children, print the activation code, new code, reset PIN.
 * Also AHA's paper forms (Q1, Q3): the parent's consent form with its date and each child's assent form, ticked from
 * the paper, and the details AHA keeps (Q2): the parent's address and each child's school.
 */
@Component({
  selector: 'pl-admin-families',
  imports: [FormsModule, CopyButton, KidAvatar, FormDialog, CodeSlips],
  template: `
    <div class="page-head no-print">
      <div>
        <h1>Parents and families</h1>
        <p>One account per family. The parent links the phone once with a 6-digit code, then keeps their own 3-digit PIN.</p>
      </div>
      <div class="head-actions">
        <button type="button" class="btn btn-ghost" (click)="openSlips()" [disabled]="!loaded()">Print codes…</button>
        <button type="button" class="btn btn-primary" (click)="openAdd()">+ Add a family</button>
      </div>
    </div>

    @if (error()) { <p class="adm-msg no-print" role="alert">{{ error() }}</p> }

    @if (code(); as c) {
      <section class="card adm-result adm-gap code-card" aria-live="polite">
        <p class="code-for">Activation code for the {{ codeFamily() }} family</p>
        <p class="adm-code">{{ c.code.slice(0, 3) }} {{ c.code.slice(3) }}</p>
        <p class="small">The parent opens Pocket Lessons, chooses <strong>Parent and child</strong> and types this code once. It works one time and is valid until <strong>{{ fmt(c.expiresAt) }}</strong>.</p>
        <p class="adm-print-only small">AHA Learning Center × UpUp Technologies · Pocket Lessons · Keep this paper safe until the phone is linked.</p>
        <div class="row-actions no-print">
          <button type="button" class="btn btn-primary btn-sm" (click)="print()">Print for the parent</button>
          <pl-copy [text]="c.code" label="Copy code" what="activation code" />
          <button type="button" class="btn btn-ghost btn-sm" (click)="code.set(null)">Done</button>
        </div>
      </section>
    }

    @if (slipsOpen()) {
      <pl-form-dialog #sd class="no-print" title="Print codes for several families" [lead]="slips() ? 'Give each parent their slip.' : 'One 6-digit code per family, on slips to cut and hand out. Each code works once, for 7 days.'" [wide]="true" (closed)="closeSlips()">
        @if (slips(); as list) {
          <pl-code-slips [slips]="list" />
          <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="sd.close()">Close</button></div>
        } @else {
          <p class="hint">Families whose phone is not linked yet{{ center() ? ' at ' + centerName(center()) : '' }}. A new code stops the family's older code, so a slip already handed out stops working.</p>
          @if (unlinked().length) {
            <div class="pick-tools">
              <button type="button" class="btn btn-ghost btn-sm" (click)="pickAll(true)">Choose all</button>
              <button type="button" class="btn btn-ghost btn-sm" (click)="pickAll(false)">Choose none</button>
              <span class="small muted">{{ picked().size }} of {{ unlinked().length }} chosen</span>
            </div>
            <ul class="pick">
              @for (f of unlinked(); track f.id) {
                <li>
                  <label class="check">
                    <input type="checkbox" [checked]="picked().has(f.id)" (change)="togglePick(f.id)" />
                    <span class="who"><strong>{{ f.parentName }}</strong><span class="small muted">{{ kidsOf(f) }}</span></span>
                    @if (f.noPhone) { <span class="pill pill-grey">No phone · Hub Mode</span> }
                    @else if (f.codeWaiting) { <span class="pill pill-sun">Code waiting · until {{ fmt(f.codeExpiresAt) }}</span> }
                    @else { <span class="pill pill-grey">No active code</span> }
                    @if (!center()) { <span class="small muted">{{ f.center }}</span> }
                  </label>
                </li>
              }
            </ul>
          } @else {
            <div class="empty">Every family{{ center() ? ' at ' + centerName(center()) : '' }} has a linked phone. For a new phone, use New code on the family's row.</div>
          }
          @if (slipsError()) { <p class="dlg-error" role="alert">{{ slipsError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="sd.close()">Cancel</button>
            <button type="button" class="btn btn-primary" (click)="makeSlips($event)" [disabled]="busy() || !picked().size">Make new codes ({{ picked().size }})</button>
          </div>
        }
      </pl-form-dialog>
    }

    @if (adding()) {
      <pl-form-dialog #fd class="no-print" title="Add a family" lead="A parent and their children. You get a 6-digit code for the parent's phone." [wide]="true" (closed)="adding.set(false)">
      <form class="fam-form" (ngSubmit)="add($event)" novalidate>
        <div class="dlg-grid three">
          <label class="field"><span>Center</span>
            <select class="select" name="c" [(ngModel)]="form.centerId" (ngModelChange)="clearClasses()">
              @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
            </select>
          </label>
          <label class="field"><span>Parent's name</span><input class="input" name="p" [(ngModel)]="form.parentName" placeholder="e.g. Mercy Santos" maxlength="120" /></label>
          <label class="field"><span>Phone number (optional)</span><input class="input" name="ph" [(ngModel)]="form.phone" placeholder="0917 …" maxlength="40" inputmode="tel" /></label>
        </div>
        <div class="dlg-grid consent-row">
          <label class="field"><span>Home address (optional)</span><input class="input" name="ad" [(ngModel)]="form.address" maxlength="300" placeholder="Street, barangay, city" /></label>
          <div class="paper">
            <label class="check"><input type="checkbox" name="cs" [(ngModel)]="form.consent" (ngModelChange)="$event && !form.consentOn && (form.consentOn = today)" /><span>Consent form signed (paper)</span></label>
            @if (form.consent) { <label class="field on-date"><span>Date on the form</span><input class="input" type="date" name="co" [(ngModel)]="form.consentOn" [max]="today" /></label> }
          </div>
        </div>
        <h3 class="kids-title">Children</h3>
        <div class="kids">
          @for (k of form.children; track $index; let i = $index) {
            <div class="kid">
              <label class="field"><span>Surname</span><input class="input" [name]="'ksn' + i" [(ngModel)]="k.surname" (ngModelChange)="forget(k)" maxlength="80" /></label>
              <label class="field"><span>First name</span><input class="input" [name]="'kn' + i" [(ngModel)]="k.name" (ngModelChange)="forget(k)" maxlength="60" /></label>
              <label class="field"><span>M.I. (optional)</span><input class="input" [name]="'kmi' + i" [(ngModel)]="k.middleInitial" maxlength="10" /></label>
              <label class="field"><span>Grade</span>
                <select class="select" [name]="'kg' + i" [(ngModel)]="k.grade">
                  @for (g of grades; track g) { <option [ngValue]="g">Grade {{ g }}</option> }
                </select>
              </label>
              <label class="field"><span>Class</span>
                <select class="select" [name]="'kc' + i" [(ngModel)]="k.classId">
                  <option [ngValue]="null">No class yet</option>
                  @for (cl of classesFor(form.centerId); track cl.id) { <option [ngValue]="cl.id">{{ cl.name }} · {{ cl.program }}</option> }
                </select>
              </label>
              <label class="field"><span>School (optional)</span><input class="input" [name]="'ks' + i" [(ngModel)]="k.school" maxlength="160" placeholder="e.g. Tondo Elementary School" /></label>
              @if (form.children.length > 1) {
                <button type="button" class="btn btn-ghost btn-sm remove" (click)="form.children.splice(i, 1)" [attr.aria-label]="'Remove child ' + (i + 1)">Remove</button>
              }
              <label class="check assent"><input type="checkbox" [name]="'ka' + i" [(ngModel)]="k.assentSigned" /><span>Assent form signed (paper)</span></label>
              @if (k.same?.length) {
                <fieldset class="same" [class.need]="!k.pick">
                  <legend>Already in Students: is this the same child?</legend>
                  @for (c of k.same; track c.id) {
                    <label class="check opt" [class.off]="!!c.parentName">
                      <input type="radio" [name]="'kp' + i" [value]="c.id" [(ngModel)]="k.pick" [disabled]="!!c.parentName" />
                      <span>Yes, {{ c.name }} · Grade {{ c.grade || '—' }}{{ c.classes.length ? ' · ' + c.classes.join(', ') : '' }}{{ c.school ? ' · ' + c.school : '' }}
                        <span class="adm-sub">{{ c.parentName ? 'Already in ' + c.parentName + '’s family' : 'No family yet: joins this family' }}</span></span>
                    </label>
                  }
                  <label class="check opt"><input type="radio" [name]="'kp' + i" value="new" [(ngModel)]="k.pick" /><span>No, a different child with the same name</span></label>
                </fieldset>
              }
            </div>
          }
        </div>
        @if (form.children.length < 8) {
          <button type="button" class="btn btn-ghost btn-sm" (click)="form.children.push(blankChild())">+ Add another child</button>
        }
        <p class="hint dlg-note">Tick the forms from AHA's signed paper forms. Each child picks an avatar on the phone (no photos). A child already in Students (from AHA's Centralized Database or a tracker) is found by name, so no child is added twice.</p>
        @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
          <button class="btn btn-primary" type="submit" [disabled]="busy()">Add family and make the code</button>
        </div>
      </form>
      </pl-form-dialog>
    }

    @if (editing(); as e) {
      <pl-form-dialog #ed class="no-print" [title]="'Edit ' + e.parentName + '’s family'" lead="The parent's details and AHA's paper forms. Every change is kept in the audit log." [wide]="true" (closed)="editing.set(null)">
        <form (ngSubmit)="saveEdit($event)" novalidate>
          <div class="dlg-grid three">
            <label class="field"><span>Parent's name</span><input class="input" name="ep" [(ngModel)]="e.parentName" maxlength="120" /></label>
            <label class="field"><span>Phone number</span><input class="input" name="eph" [(ngModel)]="e.phone" maxlength="40" inputmode="tel" /></label>
            <label class="field"><span>Home address</span><input class="input" name="ead" [(ngModel)]="e.address" maxlength="300" placeholder="Street, barangay, city" /></label>
          </div>
          <div class="paper">
            <label class="check"><input type="checkbox" name="ecs" [(ngModel)]="e.consent" (ngModelChange)="$event && !e.consentOn && (e.consentOn = today)" /><span>Consent form signed (paper)</span></label>
            @if (e.consent) { <label class="field on-date"><span>Date on the form</span><input class="input" type="date" name="eco" [(ngModel)]="e.consentOn" [max]="today" /></label> }
          </div>
          <h3 class="kids-title">Children</h3>
          <div class="kids">
            @for (k of e.children; track k.id; let i = $index) {
              <div class="kid edit">
                <strong class="kid-name">{{ k.name }}</strong>
                <label class="field"><span>Surname</span><input class="input" [name]="'esn' + i" [(ngModel)]="k.surname" maxlength="80" /></label>
                <label class="field"><span>M.I.</span><input class="input" [name]="'emi' + i" [(ngModel)]="k.middleInitial" maxlength="10" /></label>
                <label class="field"><span>School</span><input class="input" [name]="'es' + i" [(ngModel)]="k.school" maxlength="160" /></label>
                <label class="check"><input type="checkbox" [name]="'ea' + i" [(ngModel)]="k.assentSigned" /><span>Assent form signed (paper)</span></label>
              </div>
            }
          </div>
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="ed.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save changes</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    <div class="card adm-table no-print">
      <div class="adm-tools">
        <label class="field"><span>Center</span>
          <select class="select" [ngModel]="center()" (ngModelChange)="center.set($event)" name="fc">
            <option value="">All centers</option>
            @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
        </label>
        <label class="field"><span>Search</span><input class="input" type="search" [ngModel]="q()" (ngModelChange)="q.set($event)" name="q" placeholder="Parent or child" /></label>
      </div>
      @if (rows().length) {
        <table class="table stack-md">
          <thead><tr><th>Parent</th><th>Children</th><th class="hide-xs">Consent</th><th class="hide-xs">Phone</th><th class="hide-xs hide-md">PIN</th><th class="hide-xs hide-md">Center</th><th></th></tr></thead>
          <tbody>
            @for (f of rows(); track f.id) {
              <tr>
                <td><strong>{{ f.parentName }}</strong><span class="adm-sub">{{ f.phone || 'No phone number' }}</span>@if (f.address) { <span class="adm-sub">{{ f.address }}</span> }</td>
                <td>
                  <div class="chips">
                    @for (k of f.children; track k.id) {
                      <span class="adm-chip">
                        <pl-kid class="adm-avatar" [avatar]="k.avatar" [name]="k.name" [size]="20" aria-hidden="true" />{{ full(k) }}
                        @if (k.assentSigned) { <span class="tag ok" title="Assent form signed (paper)">assent ✓</span> }
                      </span>
                    }
                  </div>
                </td>
                <td class="hide-xs" data-label="Consent">
                  @if (f.consentSignedOn) { <span class="pill pill-teal" title="AHA's consent form, signed on paper">Form signed {{ fmt(f.consentSignedOn) }}</span> }
                  @else { <span class="pill pill-sun">No consent form yet</span> }
                  @if (f.phoneConsent; as pc) { <span class="adm-sub">Agreed on the phone {{ fmt(pc.at) }}</span> }
                </td>
                <td class="hide-xs">
                  @if (f.activated) { <span class="pill pill-teal">Linked {{ fmt(f.activatedAt) }}</span> }
                  @else if (f.noPhone) { <span class="pill pill-grey">No phone · Hub Mode</span> }
                  @else if (f.codeWaiting) { <span class="pill pill-sun">Code waiting · until {{ fmt(f.codeExpiresAt) }}</span> }
                  @else { <span class="pill pill-grey">No active code</span> }
                </td>
                <td class="hide-xs hide-md" data-label="PIN">
                  @if (f.pinSet) { <span class="pill pill-teal">Set</span> }
                  @else if (f.pinResetAt) { <span class="pill pill-sun">Reset {{ fmt(f.pinResetAt) }}</span><span class="adm-sub">New PIN chosen on the phone</span> }
                  @else { <span class="pill pill-grey">Not set yet</span> }
                </td>
                <td class="small hide-xs hide-md" data-label="Center">{{ f.center }}</td>
                <td>
                  <div class="adm-actions">
                    <button type="button" class="btn btn-ghost btn-sm" (click)="openEdit(f)" [disabled]="busy()">Edit</button>
                    <button type="button" class="btn btn-ghost btn-sm" (click)="newCode(f, $event)" [disabled]="busy()">New code</button>
                    @if (f.pinSet) {
                      <button type="button" class="btn btn-danger btn-sm" (click)="resetPin(f, $event)" [disabled]="busy()">Reset PIN</button>
                    }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <div class="empty">{{ loaded() ? 'No families match.' : 'Loading…' }}</div>
      }
    </div>
  `,
  styles: `
    .code-card { text-align: center; display: grid; gap: 10px; justify-items: center; }
    .head-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .pick-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 4px 0 8px; }
    .pick { list-style: none; margin: 0 0 4px; padding: 0; display: grid; gap: 6px; max-height: min(52vh, 460px); overflow: auto; }
    .pick li { border: 1px solid var(--line); border-radius: var(--r-md); padding: 4px 12px; background: var(--white); }
    .pick .check { width: 100%; flex-wrap: wrap; font-weight: 500; }
    .pick .who { display: grid; gap: 1px; flex: 1 1 200px; min-width: 0; }
    .code-for { font-family: var(--serif); font-weight: 700; font-size: 18px; color: var(--title); }
    .row-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
    .kids-title { font-size: 15px; margin: 18px 0 8px; }
    .kids { display: grid; gap: 10px; margin-bottom: 10px; }
    .kid { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1.3fr) 84px 118px; gap: 10px; align-items: end; background: var(--cream); border-radius: var(--r-md); padding: 10px; }
    .kid .assent { grid-column: 1 / -1; }
    .kid.edit { grid-template-columns: minmax(0, .8fr) minmax(0, 1fr) 70px minmax(0, 1.4fr) auto; align-items: end; }
    .kid-name { font-size: 15px; }
    .consent-row { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); margin-top: 12px; align-items: end; }
    .paper { display: flex; gap: 14px; align-items: end; flex-wrap: wrap; margin-top: 10px; }
    .check { display: inline-flex; gap: 8px; align-items: center; min-height: 40px; font-weight: 600; }
    .check input { width: 18px; height: 18px; accent-color: var(--accent); }
    .on-date { min-width: 170px; }
    .tag.ok { color: var(--teal-dark, var(--title)); background: var(--accent-tint, #e6f2ee); }
    .remove { align-self: end; }
    .same { grid-column: 1 / -1; border: 1px solid var(--line); border-radius: var(--r-md); padding: 8px 12px 10px; margin: 0; background: var(--white, #fff); display: grid; gap: 2px; }
    .same.need { border-color: var(--amber); background: var(--sun-soft); }
    .same legend { font-weight: 700; padding: 0 4px; }
    .same .opt { align-items: start; font-weight: 500; min-height: 36px; }
    .same .opt input { margin-top: 3px; flex: none; }
    .same .opt.off { opacity: .6; }
    .dlg-grid.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .tag { font-size: 11px; font-weight: 700; color: var(--amber); background: var(--sun-soft); border-radius: 999px; padding: 1px 6px; }
    /* In the family pop-up: each child's row folds to two columns, then one, as the pop-up gets narrower. */
    .fam-form { container: famform / inline-size; }
    @container famform (max-width: 680px) { .kid { grid-template-columns: 1fr 1fr; } .dlg-grid.three { grid-template-columns: 1fr 1fr; } .consent-row { grid-template-columns: 1fr; } }
    @container famform (max-width: 520px) { .kid, .dlg-grid.three { grid-template-columns: 1fr; } .remove { justify-self: start; } }
    @media (max-width: 640px) { .kid.edit, .consent-row { grid-template-columns: 1fr; } }
    /* Phones: nothing to read under 12 px. */
    @media (max-width: 599px) { .tag { font-size: 12px; } }
    @media print { .code-card { border: 2px solid #000; box-shadow: none; margin: 40px auto; max-width: 520px; } }
  `,
})
export class AdminFamiliesPage {
  readonly grades = GRADES;
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  readonly fmt = fmtDate;
  readonly centers = signal<AdminCenter[]>([]);
  readonly classes = signal<AdminClass[]>([]);
  readonly families = signal<AdminFamily[]>([]);
  readonly loaded = signal(false);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly adding = signal(false);
  readonly formError = signal('');
  readonly code = signal<ActivationCodeInfo | null>(null);
  readonly codeFamily = signal('');
  readonly editing = signal<EditForm | null>(null);
  readonly today = todayPh();
  readonly full = formalName;
  readonly center = signal('');
  readonly q = signal('');
  /** "Print codes…" (18 Dec): the families chosen for new codes, then their slips (shown once). */
  readonly slipsOpen = signal(false);
  readonly picked = signal<Set<string>>(new Set());
  readonly slips = signal<CodeSlip[] | null>(null);
  readonly slipsError = signal('');
  form = { centerId: '', parentName: '', phone: '', address: '', consent: false, consentOn: '', children: [this.blankChild()] as ChildRow[] };

  readonly rows = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.families().filter(
      (f) =>
        (!this.center() || f.centerId === this.center()) &&
        (!q || f.parentName.toLowerCase().includes(q) || f.children.some((k) => formalName(k).toLowerCase().includes(q))),
    );
  });

  /** Families without a linked phone, in the chosen center. */
  readonly unlinked = computed(() => this.families().filter((f) => !f.activated && (!this.center() || f.centerId === this.center())));

  constructor() {
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    if (params.get('add')) this.adding.set(true);
    if (params.get('center')) this.center.set(params.get('center')!);
    void this.load();
  }

  blankChild(): ChildRow {
    return { name: '', surname: '', middleInitial: '', grade: 1, classId: null, avatar: null, school: '', assentSigned: false };
  }

  classesFor(centerId: string): AdminClass[] {
    return this.classes().filter((c) => c.centerId === centerId);
  }

  /** A changed name is checked again. */
  forget(k: ChildRow): void {
    delete k.same;
    delete k.pick;
  }

  clearClasses(): void {
    for (const k of this.form.children) k.classId = null;
  }

  async load(): Promise<void> {
    try {
      const [centers, classes, families] = await Promise.all([this.admin.centers(), this.admin.classes(), this.admin.families()]);
      this.centers.set(centers);
      this.classes.set(classes);
      this.families.set(families);
      if (!this.form.centerId) this.form.centerId = this.center() || centers.find((c) => c.id === 'ctr_tondo')?.id || centers[0]?.id || '';
    } catch (e) {
      this.error.set(adminError(e));
    } finally {
      this.loaded.set(true);
    }
  }

  openAdd(): void {
    this.form = { centerId: this.center() || this.form.centerId, parentName: '', phone: '', address: '', consent: false, consentOn: '', children: [this.blankChild()] };
    this.code.set(null);
    this.formError.set('');
    this.adding.set(true);
  }

  async add(event?: Event): Promise<void> {
    this.formError.set('');
    const named = this.form.children.filter((k) => k.name.trim());
    const children = named.map((k) => ({
      name: k.name.trim(),
      surname: k.surname,
      middleInitial: k.middleInitial,
      grade: k.grade,
      classId: k.classId,
      avatar: k.avatar,
      school: k.school.trim(),
      assentSigned: k.assentSigned,
      ...(k.pick && k.pick !== 'new' ? { useId: k.pick } : {}),
      ...(k.pick === 'new' ? { notSame: true } : {}),
    }));
    const parent = this.form.parentName.trim();
    if (!this.form.centerId || !parent) return this.formError.set("Fill in the center and the parent's name.");
    if (!children.length) return this.formError.set("Add at least one child's first name.");
    if (this.form.consent && !this.form.consentOn) return this.formError.set('Enter the date on the consent form.');
    const open = named.find((k) => k.same?.length && !k.pick);
    if (open) return this.formError.set(`Choose whether ${formalName(open)} is the child already in Students.`);
    this.busy.set(true);
    const r = await this.processing.run({
      title: `Adding ${parent}'s family`,
      detail: `${plural(children.length, 'child', 'children')} · making a 6-digit phone code`,
      from: event,
      errorText: adminError,
      run: async () => {
        const res = await this.admin
          .createFamily({
            centerId: this.form.centerId,
            parentName: parent,
            phone: this.form.phone.trim(),
            address: this.form.address.trim(),
            consentSignedOn: this.form.consent ? this.form.consentOn : null,
            children,
          })
          .catch((e: unknown) => {
            // Children already in Students with the same name: the form asks about each one (AHA's Q20, no duplicates).
            const same = e instanceof ApiError && e.status === 409 ? (e.detail as { sameName?: { index: number; candidates: SameChild[] }[] } | undefined)?.sameName : undefined;
            for (const m of same ?? []) if (named[m.index]) named[m.index].same = m.candidates;
            throw e;
          });
        this.codeFamily.set(res.family.parentName);
        this.code.set(res.code);
        this.families.set(await this.admin.families());
        this.adding.set(false);
      },
      done: () => ({ title: 'Family added', detail: `${parent} · phone code ${this.code()?.code ?? 'ready'}` }),
    });
    this.busy.set(false);
    if (!r.ok) return this.formError.set(r.error);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  openEdit(f: AdminFamily): void {
    this.formError.set('');
    this.editing.set({
      id: f.id,
      parentName: f.parentName,
      phone: f.phone,
      address: f.address ?? '',
      consent: !!f.consentSignedOn,
      consentOn: f.consentSignedOn ?? '',
      children: f.children.map((k) => ({
        id: k.id,
        name: k.name,
        surname: k.surname ?? '',
        middleInitial: k.middleInitial ?? '',
        school: k.school ?? '',
        assentSigned: !!k.assentSigned,
      })),
    });
  }

  async saveEdit(event?: Event): Promise<void> {
    const e = this.editing();
    const before = this.families().find((f) => f.id === e?.id);
    if (!e || !before) return;
    this.formError.set('');
    if (!e.parentName.trim()) return this.formError.set("Enter the parent's name.");
    if (e.consent && !e.consentOn) return this.formError.set('Enter the date on the consent form.');
    const consentOn = e.consent ? e.consentOn : null;
    const kids = e.children.filter((k) => {
      const was = before.children.find((x) => x.id === k.id);
      return (
        k.school.trim() !== (was?.school ?? '') ||
        k.assentSigned !== !!was?.assentSigned ||
        k.surname.trim() !== (was?.surname ?? '') ||
        k.middleInitial.trim() !== (was?.middleInitial ?? '')
      );
    });
    this.busy.set(true);
    const r = await this.processing.run({
      title: 'Saving the family',
      detail: e.parentName.trim(),
      from: event,
      errorText: adminError,
      run: async () => {
        const updated = await this.admin.updateFamily(e.id, {
          parentName: e.parentName.trim(),
          phone: e.phone.trim(),
          address: e.address.trim(),
          ...(consentOn !== (before.consentSignedOn ?? null) ? { consentSignedOn: consentOn } : {}),
          ...(kids.length ? { children: kids.map((k) => ({ id: k.id, school: k.school.trim(), assentSigned: k.assentSigned, surname: k.surname.trim(), middleInitial: k.middleInitial.trim() })) } : {}),
        });
        this.families.update((list) => list.map((x) => (x.id === e.id ? updated : x)));
        this.editing.set(null);
      },
      done: { title: 'Family saved', detail: e.parentName.trim() },
    });
    this.busy.set(false);
    if (!r.ok) this.formError.set(r.error);
  }

  async newCode(f: AdminFamily, event?: Event): Promise<void> {
    if (
      f.activated &&
      !(await this.confirm.ask({
        title: 'Make a new link code?',
        detail: `${f.parentName}'s phone is already linked. Make a new code only when the family needs one, for example for a new phone.`,
        action: 'Make new code',
        icon: 'alert',
      }))
    )
      return;
    this.busy.set(true);
    const r = await this.processing.run({
      title: 'Making a new phone code',
      detail: f.parentName,
      from: event,
      errorText: adminError,
      run: async () => {
        const res = await this.admin.newCode(f.id);
        this.codeFamily.set(f.parentName);
        this.code.set(res.code);
        this.families.set(await this.admin.families());
      },
      done: () => ({ title: 'New phone code ready', detail: `${f.parentName} · ${this.code()?.code ?? ''}` }),
    });
    this.busy.set(false);
    if (!r.ok) return this.error.set(r.error);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async resetPin(f: AdminFamily, event?: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Reset ${f.parentName}'s PIN?`,
      detail: 'The parent chooses a new 3-digit PIN on the phone the next time it connects.',
      action: 'Reset PIN',
      icon: 'alert',
    });
    if (!ok) return;
    this.busy.set(true);
    const r = await this.processing.run({
      title: 'Resetting the PIN',
      detail: f.parentName,
      from: event,
      errorText: adminError,
      run: async () => {
        const updated = await this.admin.resetPin(f.id);
        this.families.update((list) => list.map((x) => (x.id === f.id ? updated : x)));
      },
      done: { title: 'PIN reset', detail: `${f.parentName} chooses a new PIN on the phone` },
    });
    this.busy.set(false);
    if (!r.ok) this.error.set(r.error);
  }

  print(): void {
    window.print();
  }

  centerName(id: string): string {
    return this.centers().find((c) => c.id === id)?.name ?? '';
  }

  kidsOf(f: AdminFamily): string {
    return f.children.map((k) => formalName(k)).join(' · ') || 'No children yet';
  }

  openSlips(): void {
    this.slips.set(null);
    this.slipsError.set('');
    // Families without a working code come first ticked; a waiting code is only replaced when chosen, and a family without
    // a phone gets a code only when chosen (it has one now).
    this.picked.set(new Set(this.unlinked().filter((f) => !f.codeWaiting && !f.noPhone).map((f) => f.id)));
    this.slipsOpen.set(true);
  }

  closeSlips(): void {
    this.slipsOpen.set(false);
    this.slips.set(null);
  }

  togglePick(id: string): void {
    const next = new Set(this.picked());
    if (!next.delete(id)) next.add(id);
    this.picked.set(next);
  }

  pickAll(on: boolean): void {
    this.picked.set(on ? new Set(this.unlinked().map((f) => f.id)) : new Set());
  }

  async makeSlips(event?: Event): Promise<void> {
    const ids = this.unlinked().filter((f) => this.picked().has(f.id)).map((f) => f.id);
    if (!ids.length) return;
    const replacing = this.unlinked().filter((f) => f.codeWaiting && this.picked().has(f.id)).length;
    if (
      replacing &&
      !(await this.confirm.ask({
        title: replacing === 1 ? 'Replace a waiting code?' : `Replace ${replacing} waiting codes?`,
        detail: `${plural(replacing, 'family', 'families')} already ${replacing === 1 ? 'has a code' : 'have codes'} that ${replacing === 1 ? 'was' : 'were'} not used yet. The new slips replace them; the old ones stop working.`,
        action: 'Make new codes',
        icon: 'alert',
      }))
    )
      return;
    this.busy.set(true);
    this.slipsError.set('');
    const r = await this.processing.run({
      title: 'Making the codes',
      detail: plural(ids.length, 'family', 'families'),
      from: event,
      errors: 'inline',
      errorText: adminError,
      run: async () => {
        const res = await this.admin.familyCodes(ids);
        this.slips.set(res.slips);
        this.families.set(await this.admin.families());
      },
      done: () => ({ title: 'Codes ready', detail: 'Print the slips now' }),
    });
    this.busy.set(false);
    if (!r.ok) this.slipsError.set(r.error);
  }
}

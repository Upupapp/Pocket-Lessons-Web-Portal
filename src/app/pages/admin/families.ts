import { Component, computed, inject, signal } from '@angular/core';
import { Confirm } from '../../core/confirm';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ActivationCodeInfo, AdminCenter, AdminClass, AdminFamily, fmtDate } from '../../core/admin-models';
import { KidAvatar } from '../../shared/kid-avatar';
import { AdminService, adminError } from '../../core/admin.service';
import { plural } from '../../core/models';
import { Processing } from '../../core/processing';
import { CopyButton } from '../../shared/copy-button';
import { FormDialog } from '../../shared/form-dialog';

interface ChildRow {
  name: string;
  grade: number;
  classId: string | null;
  avatar: string | null;
}

/** A-10/A-11/A-12 Parents and families: add a parent with children, print the activation code, new code, reset PIN. */
@Component({
  selector: 'pl-admin-families',
  imports: [FormsModule, CopyButton, KidAvatar, FormDialog],
  template: `
    <div class="page-head no-print">
      <div>
        <h1>Parents and families</h1>
        <p>One account per family. The parent links the phone once with a 6-digit code, then keeps their own 3-digit PIN.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="openAdd()">+ Add a family</button>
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
        <h3 class="kids-title">Children</h3>
        <div class="kids">
          @for (k of form.children; track $index; let i = $index) {
            <div class="kid">
              <label class="field"><span>First name</span><input class="input" [name]="'kn' + i" [(ngModel)]="k.name" maxlength="60" /></label>
              <label class="field"><span>Grade</span>
                <select class="select" [name]="'kg' + i" [(ngModel)]="k.grade">
                  @for (g of [1, 2, 3, 4]; track g) { <option [ngValue]="g">Grade {{ g }}</option> }
                </select>
              </label>
              <label class="field"><span>Class</span>
                <select class="select" [name]="'kc' + i" [(ngModel)]="k.classId">
                  <option [ngValue]="null">No class yet</option>
                  @for (cl of classesFor(form.centerId); track cl.id) { <option [ngValue]="cl.id">{{ cl.name }} · {{ cl.program }}</option> }
                </select>
              </label>
              <label class="field"><span>Avatar</span>
                <input class="input" value="Default" disabled title="The child picks an avatar on the phone" />
              </label>
              @if (form.children.length > 1) {
                <button type="button" class="btn btn-ghost btn-sm remove" (click)="form.children.splice(i, 1)" [attr.aria-label]="'Remove child ' + (i + 1)">Remove</button>
              }
            </div>
          }
        </div>
        @if (form.children.length < 8) {
          <button type="button" class="btn btn-ghost btn-sm" (click)="form.children.push(blankChild())">+ Add another child</button>
        }
        <p class="hint dlg-note">Parents can also add more children themselves on the phone, even without signal. Those children are approved automatically.</p>
        @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
          <button class="btn btn-primary" type="submit" [disabled]="busy()">Add family and make the code</button>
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
          <thead><tr><th>Parent</th><th>Children</th><th class="hide-xs">Phone</th><th class="hide-xs hide-md">PIN</th><th class="hide-xs hide-md">Center</th><th></th></tr></thead>
          <tbody>
            @for (f of rows(); track f.id) {
              <tr>
                <td><strong>{{ f.parentName }}</strong><span class="adm-sub">{{ f.phone || 'No phone number' }}</span></td>
                <td>
                  <div class="chips">
                    @for (k of f.children; track k.id) {
                      <span class="adm-chip" [title]="k.addedBy === 'parent' ? 'Added by the parent on the phone' : ''">
                        <pl-kid class="adm-avatar" [avatar]="k.avatar" [name]="k.name" [size]="20" aria-hidden="true" />{{ k.name }}
                        @if (k.addedBy === 'parent') { <span class="tag">by parent</span> }
                      </span>
                    }
                  </div>
                </td>
                <td class="hide-xs">
                  @if (f.activated) { <span class="pill pill-teal">Linked {{ fmt(f.activatedAt) }}</span> }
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
    .code-for { font-family: var(--serif); font-weight: 700; font-size: 18px; color: var(--title); }
    .row-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
    .kids-title { font-size: 15px; margin: 18px 0 8px; }
    .kids { display: grid; gap: 10px; margin-bottom: 10px; }
    .kid { display: grid; grid-template-columns: minmax(0, 1.2fr) 118px minmax(0, 1.3fr) minmax(0, 1.3fr) auto; gap: 10px; align-items: end; background: var(--cream); border-radius: var(--r-md); padding: 10px; }
    .remove { align-self: end; }
    .dlg-grid.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .tag { font-size: 11px; font-weight: 700; color: var(--amber); background: var(--sun-soft); border-radius: 999px; padding: 1px 6px; }
    /* In the family pop-up: each child's row folds to two columns, then one, as the pop-up gets narrower. */
    .fam-form { container: famform / inline-size; }
    @container famform (max-width: 680px) { .kid { grid-template-columns: 1fr 1fr; } .dlg-grid.three { grid-template-columns: 1fr 1fr; } }
    @container famform (max-width: 520px) { .kid, .dlg-grid.three { grid-template-columns: 1fr; } .remove { justify-self: start; } }
    /* Phones: nothing to read under 12 px. */
    @media (max-width: 599px) { .tag { font-size: 12px; } }
    @media print { .code-card { border: 2px solid #000; box-shadow: none; margin: 40px auto; max-width: 520px; } }
  `,
})
export class AdminFamiliesPage {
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
  readonly center = signal('');
  readonly q = signal('');
  form = { centerId: '', parentName: '', phone: '', children: [this.blankChild()] as ChildRow[] };

  readonly rows = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.families().filter(
      (f) =>
        (!this.center() || f.centerId === this.center()) &&
        (!q || f.parentName.toLowerCase().includes(q) || f.children.some((k) => k.name.toLowerCase().includes(q))),
    );
  });

  constructor() {
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    if (params.get('add')) this.adding.set(true);
    if (params.get('center')) this.center.set(params.get('center')!);
    void this.load();
  }

  blankChild(): ChildRow {
    return { name: '', grade: 1, classId: null, avatar: null };
  }

  classesFor(centerId: string): AdminClass[] {
    return this.classes().filter((c) => c.centerId === centerId);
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
    this.form = { centerId: this.center() || this.form.centerId, parentName: '', phone: '', children: [this.blankChild()] };
    this.code.set(null);
    this.formError.set('');
    this.adding.set(true);
  }

  async add(event?: Event): Promise<void> {
    this.formError.set('');
    const children = this.form.children.filter((k) => k.name.trim()).map((k) => ({ ...k, name: k.name.trim() }));
    const parent = this.form.parentName.trim();
    if (!this.form.centerId || !parent) return this.formError.set("Fill in the center and the parent's name.");
    if (!children.length) return this.formError.set("Add at least one child's first name.");
    this.busy.set(true);
    const r = await this.processing.run({
      title: `Adding ${parent}'s family`,
      detail: `${plural(children.length, 'child', 'children')} · making a 6-digit phone code`,
      from: event,
      errorText: adminError,
      run: async () => {
        const res = await this.admin.createFamily({ centerId: this.form.centerId, parentName: parent, phone: this.form.phone.trim(), children });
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
}

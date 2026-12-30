import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AdminClass, AdminStaff, InactiveAccount, OffInput, ROLE_HELP, STAFF_ROLES, SetupLinkInfo, StaffPatch, StaffRoleKey, fmtDate } from '../../core/admin-models';
import { ApiError } from '../../core/api';
import { plural } from '../../core/models';
import { STAFF_OFF, firstName, fmtDay, joinNames, markOf, offLabel, own, phDay, recordsText } from '../../core/people';
import { CopyButton } from '../../shared/copy-button';
import { FormDialog } from '../../shared/form-dialog';
import { Qr } from '../../shared/qr';
import { ChooseClasses } from '../../shared/people/choose-classes';
import { Effect, OffWindow, ReasonGroup } from '../../shared/people/off-window';
import { OnWindow, Place } from '../../shared/people/on-window';
import { PeopleData } from '../../shared/people/people-data';
import {
  Act, LATELY, LIST_GUIDES, PeopleConfig, Show, Topic, col, extraStats, markCell, markSort, markTags, none, optionsOf, pairs, pill, tally, text,
} from '../../shared/people/people-model';
import { PeoplePage } from '../../shared/people/people-page';

const REASONS: ReasonGroup[] = [
  {
    list: [
      { key: 'moving', title: 'Moving to another center', text: 'Next, activate them at the new center.' },
      { key: 'leave', title: 'On leave', text: 'They will come back later.' },
      { key: 'left', title: 'Left AHA', text: 'They no longer work with AHA.' },
      { key: 'mistake', title: 'Added by mistake', text: 'This account should not exist.' },
    ],
  },
];

const GUIDES: Topic[] = [
  {
    title: 'Move a teacher to another center',
    text: 'A teacher belongs to one center at a time, so they leave the old one first.',
    steps: [
      "In the teacher's row, open **Actions** and choose **Make inactive**.",
      'Choose the reason **Moving to another center**.',
      'Close this list and open the **Inactive** card.',
      'In their row, open **Actions** and choose **Activate again**, then the new center.',
    ],
  },
  {
    title: 'Bring a teacher back to the old classes',
    steps: ['Open the **Inactive** card.', 'In their row, open **Actions** and choose **Activate again**.', 'Keep **Back to the old center**. The old classes are ticked: untick one they no longer teach.'],
    after: 'The same email and password work again, and their trackers, teaching hours and lessons are still there.',
  },
  {
    title: 'Add a teacher',
    steps: ['Open **Actions** at the top of the page and choose **Add a teacher**.', 'Write the name and email, and choose the center and the role.', 'Send them the setup link, or let them scan its QR code. They choose their own password.'],
    after: "Until then they are **Waiting for setup**. Teachers can also join with their center's invitation code, which is on the Centers page.",
  },
  {
    title: 'Send a new setup link',
    steps: ['In the row of someone who is **Waiting for setup**, open **Actions** and choose **New setup link**.', 'Copy the link and send it, or show them the QR code.'],
    after: 'The older link stops working. Each link works once, until the day written beside it.',
  },
  {
    title: 'Give a teacher a class',
    steps: ['In their row, open **Actions** and choose **Choose classes**.', 'Tick one or more classes. Each class keeps its other teachers.', 'Choose **Save classes**.'],
    after: 'For a class that is not there yet, choose **+ New class** in the same window.',
  },
  {
    title: 'What “New” and “Moved here” mean',
    points: [
      '**New**: added to Pocket Lessons in the last 14 days.',
      '**Moved here**: came from another center in the last 14 days. The old center is written under the day.',
      '**Active again**: came back to the same center in the last 14 days.',
    ],
    after: 'After 14 days the mark goes away. For someone who moved, the day and the old center stay readable.',
  },
  ...LIST_GUIDES,
  {
    title: 'When an account can be deleted',
    text: 'Accounts are made inactive, not deleted, so their trackers, hours and lessons stay.',
    after: 'Only an account **added by mistake**, with no records, can be deleted for good: open its **Actions** in the Inactive list.',
  },
];

/**
 * A-05/A-06/W-01 Teachers and staff: a card per center, each center's list as a register, and the inactive ones. People are
 * added with a one-time setup link. Nobody changes center directly: made inactive first, then active at the new center.
 */
@Component({
  selector: 'pl-admin-staff',
  imports: [FormsModule, CopyButton, Qr, FormDialog, PeoplePage, OffWindow, OnWindow, ChooseClasses],
  template: `
    <pl-people [cfg]="cfg()" [centers]="centers()" [active]="active()" [inactive]="inactive()" [loaded]="loaded()" [error]="error()" />

    @if (dialog(); as d) {
      <pl-form-dialog
        #fd
        [title]="d === 'add' ? 'Add a teacher' : 'Change ' + before()?.name"
        [lead]="d === 'add' ? 'You get a one-time setup link to send them. They choose their own password.' : 'Their lessons and records stay with them.'"
        (closed)="dialog.set(null)"
      >
        <form (ngSubmit)="d === 'add' ? add($event) : saveEdit($event)" novalidate>
          <div class="dlg-grid">
            <label class="field"><span>Full name</span><input class="input" name="n" [(ngModel)]="form.name" maxlength="120" placeholder="e.g. Nora Lim" autocomplete="off" /></label>
            <label class="field"><span>Email</span><input class="input" type="email" name="e" [(ngModel)]="form.email" (ngModelChange)="known.set(null)" maxlength="200" placeholder="nora.lim@aha.example" autocomplete="off" /></label>
            @if (d === 'add') {
              <label class="field"><span>Center</span>
                <select class="select" name="c" [(ngModel)]="form.centerId">
                  <option value="" disabled>Choose a center</option>
                  @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                </select>
              </label>
            }
            <label class="field" [class.span]="d === 'edit'"><span>Role</span>
              <select class="select" name="r" [(ngModel)]="form.role">
                @for (r of roles; track r.key) { <option [value]="r.key">{{ r.label }}</option> }
              </select>
            </label>
          </div>
          <p class="hint dlg-note">{{ roleHelp[form.role] }}</p>
          @if (form.role === 'ME_OFFICER') {
            <fieldset class="follow">
              <legend>Centers they follow</legend>
              <p class="hint">They open and edit these centers' trackers. Their own center is always included.</p>
              <div class="follow-list">
                @for (c of centers(); track c.id) {
                  <label class="check">
                    <input type="checkbox" [checked]="c.id === form.centerId || form.follow.includes(c.id)" [disabled]="c.id === form.centerId" (change)="toggleFollow(c.id, $any($event.target).checked)" />
                    <span>{{ c.name }}</span>
                  </label>
                }
              </div>
            </fieldset>
          }
          @if (d === 'edit') { <p class="hint dlg-note">At {{ before()?.center }}. For another center, make them inactive first, then activate them there.</p> }
          @if (known(); as k) {
            <div class="known" role="alert">
              <p><strong>{{ k.name }}</strong> already has an account with this email: inactive{{ k.since ? ' since ' + day(k.since) : '' }}, from {{ k.center }}. The account can be activated again, at any center.</p>
              <button type="button" class="btn btn-ghost btn-sm" (click)="activateKnown(k)">Activate again</button>
            </div>
          } @else if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">{{ d === 'add' ? 'Add and make a setup link' : 'Save changes' }}</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    @if (link(); as l) {
      <pl-form-dialog #ld [title]="'Send this setup link to ' + l.name" lead="They open it, choose their own password and start right away." [width]="620" (closed)="link.set(null)">
        <div class="result">
          <div class="text">
            <p class="adm-link">{{ l.url }}</p>
            <pl-copy [text]="l.url" label="Copy link" what="setup link" />
            <p class="small">It works once, until <strong>{{ fmt(l.expiresAt) }}</strong>.</p>
            <p class="hint">No email is sent from here: share the link by text message or chat, or let them scan the QR code.</p>
          </div>
          <pl-qr [text]="l.url" [size]="164" label="QR code of the setup link" />
        </div>
        <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="ld.close()">Done</button></div>
      </pl-form-dialog>
    }

    @if (choosing(); as t) {
      <pl-choose-classes [teacher]="t" [classes]="classes()" [busy]="busy()" [error]="formError()" (send)="saveClasses(t, $event.classIds, $event.event)" (make)="newClass(t)" (closed)="choosing.set(null)" />
    }

    @if (turning(); as s) {
      <pl-off-window
        [title]="'Make ' + s.name + ' inactive'" lead="Nothing is deleted. The account can be activated again at any time." [groups]="reasons" [effects]="offEffects()"
        [busy]="busy()" [error]="formError()" (send)="makeInactive(s, $event.input, $event.event)" (closed)="turning.set(null)"
      />
    }

    @if (back(); as s) {
      <pl-on-window
        [title]="'Activate ' + s.name + ' again'" lead="The same email and password work again, and every record is still there." [centers]="centers()" [oldId]="s.centerId" [oldCenter]="s.center" [lean]="false"
        newText="The same account, at another center." [since]="s.inactive?.since" [effects]="onEffects()" [(place)]="place" [(to)]="to" [busy]="busy()" [error]="formError()"
        (toChange)="there.set(none)" (send)="activate(s, $event.centerId, $event.day, $event.event)" (closed)="back.set(null)"
      >
        <div old>
          <p class="sub">Old classes</p>
          @for (c of oldClasses(); track c.id) {
            <label class="tick" [class.off]="!c.now">
              <input type="checkbox" name="old" [checked]="c.now && old().has(c.id)" [disabled]="!c.now" (change)="flip(old, c.id)" />
              <span>{{ c.name }} · {{ c.program }}<small>{{ c.now ? kids(c.now) + ' · ' + (c.now.teachers.length ? 'with ' + names(c.now.teachers) : 'no teacher now') : 'This class is inactive. Activate it first, on the Classes page.' }}</small></span>
            </label>
          } @empty { <p class="note">None. Classes can be chosen later.</p> }
        </div>
        <div new>
          <p class="sub">Classes there <i>(can be chosen later)</i></p>
          @if (!to()) { <p class="note">After the center, its classes can be ticked here.</p> }
          @else {
            <div class="many">
              @for (c of classesThere(); track c.id) {
                <label class="tick">
                  <input type="checkbox" name="there" [checked]="there().has(c.id)" (change)="flip(there, c.id)" />
                  <span>{{ c.name }} · {{ c.program }}<small>{{ kids(c) }} · {{ c.teachers.length === 0 ? 'no teacher yet' : c.teachers.length === 1 ? 'has a teacher' : 'has ' + c.teachers.length + ' teachers' }}</small></span>
                </label>
              } @empty { <p class="note">No classes there yet.</p> }
            </div>
          }
        </div>
      </pl-on-window>
    }
  `,
  styles: `
    .follow { border: 1px solid var(--line); border-radius: var(--r-md); padding: 10px 14px 12px; margin: 6px 0 4px; }
    .follow legend { font-weight: 700; font-size: 14px; padding: 0 6px; }
    .follow-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 6px 14px; margin-top: 8px; }
    .check { display: flex; gap: 8px; align-items: center; min-height: 32px; }
    .known { display: grid; gap: 10px; justify-items: start; margin-top: 14px; padding: 12px 14px; border-radius: 10px; background: var(--warn-bg); font-size: 14px; }
    .result { display: flex; gap: 24px; align-items: center; flex-wrap: wrap; }
    .text { flex: 1 1 280px; display: grid; gap: 10px; justify-items: start; min-width: 0; }
  `,
})
export class AdminStaffPage extends PeopleData {
  readonly roles = STAFF_ROLES;
  readonly roleHelp = ROLE_HELP;
  readonly reasons = REASONS;
  readonly fmt = fmtDate;
  readonly day = fmtDay;
  readonly names = joinNames;
  readonly none: ReadonlySet<string> = new Set();
  readonly staff = signal<AdminStaff[]>([]);
  readonly classes = signal<AdminClass[]>([]);
  private readonly page = viewChild<PeoplePage<AdminStaff>>(PeoplePage);

  readonly active = computed(() => this.staff().filter((s) => s.active));
  readonly inactive = computed(() => this.staff().filter((s) => !s.active));
  private readonly byId = computed(() => new Map(this.classes().map((c) => [c.id, c])));

  // ---------------------------------------------------------------- the page and its lists
  readonly cfg = computed<PeopleConfig<AdminStaff>>(() => {
    const classOf = this.byId();
    const mark = (s: AdminStaff) => markOf(s);
    const taught = (s: AdminStaff) =>
      s.classIds.length || s.roleKey === 'TEACHER' || s.roleKey === 'FACILITATOR'
        ? pairs(s.classIds.map((id, i) => [s.classes[i], classOf.get(id)?.program ?? '']), 'No class yet')
        : s.roleKey === 'PROGRAM_STAFF'
          ? none('Every class of the center')
          : none(this.follows(s) ? `Follows ${plural(this.follows(s), 'other center')}` : 'Follows this center');
    const shows: Show<AdminStaff>[] = [
      { key: '', label: 'Everyone', match: () => true },
      { key: 'new', label: 'New', match: (s) => mark(s)?.kind === 'new' },
      { key: 'moved', label: 'Moved here', match: (s) => mark(s)?.kind === 'moved' },
      { key: 'back', label: 'Active again', rare: true, match: (s) => mark(s)?.kind === 'back' },
      { key: 'waiting', label: 'Waiting for setup', match: (s) => s.setupPending },
    ];
    const role = { key: 'role', label: 'Role', all: 'All roles', options: () => STAFF_ROLES.map((r) => ({ value: r.label, label: r.label })), match: (s: AdminStaff, v: string) => s.role === v };
    const name = col<AdminStaff>('name', 'Full name', 'Person', 172, (s) => text(s.name), { pin: true, phoneW: 134, sort: (s) => s.name });
    return {
      key: 'staff',
      title: 'Teachers and staff',
      offTitle: 'Inactive teachers and staff',
      unit: ['person', 'people'],
      marked: 'new and moved people stay marked for 14 days',
      quiet: `No one new ${LATELY}`,
      id: (s) => s.id,
      centerId: (s) => s.centerId,
      search: 'Name or email, in every center',
      filters: [
        { ...role, width: 180 },
        {
          key: 'show', label: 'Status', all: 'All statuses', width: 180,
          options: () => shows.slice(1).map((s) => ({ value: s.key, label: s.label })),
          match: (s, v) => !!shows.find((x) => x.key === v)?.match(s),
        },
      ],
      stats: (rows) => tally(rows, [['Teachers', (s) => s.roleKey === 'TEACHER'], ['Facilitators', (s) => s.roleKey === 'FACILITATOR'], ['Center Lead', (s) => s.roleKey === 'PROGRAM_STAFF'], ['M&E Officer', (s) => s.roleKey === 'ME_OFFICER']]),
      news: (rows) => {
        const waiting = rows.filter((s) => s.setupPending).length;
        return [...markTags(rows.map(mark), ['new', 'moved', 'back']), ...(waiting ? [{ tone: 'sun' as const, text: `Waiting for setup ${waiting}` }] : [])];
      },
      offStats: (rows) => [
        ...tally(rows, [['Moving centers', (s) => why(s) === 'moving'], ['Left AHA', (s) => why(s) === 'left'], ['Added by mistake', (s) => why(s) === 'mistake'], ['On leave', (s) => why(s) === 'leave']]),
        ...extraStats(rows, [['Turned off', (s: AdminStaff) => why(s) === '']]),
      ],
      list: {
        search: 'Name or email',
        searchWidth: 250,
        text: (s) => `${s.name} ${s.email}`,
        filters: [
          { ...role, width: 160 },
          {
            key: 'class', label: 'Class', all: 'All classes', width: 190,
            options: (rows) => [...new Set(rows.flatMap((s) => s.classIds))].map((id) => ({ value: id, label: classLine(classOf.get(id)) })).sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true })),
            match: (s, v) => s.classIds.includes(v),
          },
        ],
        shows,
        sort: { key: 'name' },
        cols: [
          name,
          col('email', 'Email', 'Account', 232, (s) => text(s.email), { sort: (s) => s.email }),
          col('role', 'Role', 'Account', 116, (s) => text(s.role), { phoneW: 118, sort: (s) => s.role }),
          col('classes', 'Classes', 'Teaching', 236, taught, { phoneW: 196, sort: (s) => s.classes[0] }),
          col('kids', 'Children', 'Teaching', 96, (s) => text(kidsOf(s)), { phoneW: 92, num: true, sort: kidsOf }),
          col('status', 'Status', 'Record at this center', 172, (s) => (s.setupPending ? pill('sun', 'Waiting for setup', 'clock') : pill('teal', 'Active')), { phoneW: 170, sort: (s) => (s.setupPending ? 'Waiting' : 'Active') }),
          col('added', 'Date added', 'Record at this center', 118, (s) => text(fmtDay(phDay(s.createdAt))), { phoneW: 112, sort: (s) => s.createdAt }),
          col('mark', 'New or moved', 'Record at this center', 229, (s) => markCell(mark(s)), { phoneW: 222, sort: (s) => markSort(mark(s)) }),
        ],
        count: (rows) => plural(rows.length, 'person', 'people'),
        name: (s) => s.name,
        who: (s) => `${s.role} · ${s.center}`,
        acts: (s) => this.rowActs(s),
        empty: 'Nobody at this center yet. Add a teacher with the Actions button.',
      },
      off: {
        search: 'Name or email',
        searchWidth: 250,
        text: (s) => `${s.name} ${s.email}`,
        filters: [
          { key: 'center', label: 'Old center', all: 'All centers', width: 200, options: (rows) => optionsOf(rows.map((s) => s.center)), match: (s, v) => s.center === v },
          { key: 'reason', label: 'Reason', all: 'All reasons', width: 200, options: (rows) => optionsOf(rows.map((s) => offLabel(STAFF_OFF, why(s)))), match: (s, v) => offLabel(STAFF_OFF, why(s)) === v },
          { ...role, width: 160 },
        ],
        shows: [],
        sort: { key: 'since', desc: true },
        cols: [
          name,
          col('role', 'Role', 'Before', 108, (s) => text(s.role), { phoneW: 118, sort: (s) => s.role }),
          col('center', 'Old center', 'Before', 186, (s) => text(s.center), { sort: (s) => s.center }),
          col('classes', 'Old classes', 'Before', 206, (s) => pairs((s.inactive?.classes ?? []).map((c) => [c.name, c.program]), 'None')),
          col('reason', 'Reason', 'Inactive', 186, (s) => text(offLabel(STAFF_OFF, why(s))), { sort: (s) => offLabel(STAFF_OFF, why(s)) }),
          col('since', 'Since', 'Inactive', 116, (s) => text(fmtDay(s.inactive?.since)), { phoneW: 112, sort: (s) => s.inactive?.since }),
          col('records', 'Records kept', 'Inactive', 240, (s) => kept(s)),
          col('note', 'Note', 'Inactive', 230, (s) => text(s.inactive?.note)),
          col('email', 'Email', 'Inactive', 220, (s) => text(s.email), { sort: (s) => s.email }),
        ],
        count: (rows) => plural(rows.length, 'person', 'people'),
        name: (s) => s.name,
        who: (s) => `${s.role} · was at ${s.center}`,
        acts: (s) => this.offActs(s),
        empty: 'Nobody is inactive.',
      },
      acts: (centerId) => [{ icon: 'plus', title: 'Add a teacher', text: 'Or a facilitator, Center Lead or M&E Officer', run: () => this.openAdd(centerId) }],
      guides: GUIDES,
    };
  });

  /** The other centers an M&E Officer follows. */
  private follows(s: AdminStaff): number {
    return (s.followCenterIds ?? []).filter((id) => id !== s.centerId).length;
  }

  private rowActs(s: AdminStaff): Act[] {
    return [
      { icon: 'pencil', title: 'Change details', text: 'Name, email and role', run: () => this.openEdit(s) },
      { icon: 'board', title: 'Choose classes', text: s.request ? 'They asked for a class' : s.classIds.length ? `${plural(s.classIds.length, 'class', 'classes')} now` : 'No class yet', run: () => this.choose(s) },
      ...(s.setupPending ? [{ icon: 'key' as const, title: 'New setup link', text: 'The older link stops working.', run: (e?: Event) => void this.newLink(s, e) }] : []),
      { icon: 'pause', title: 'Make inactive', text: 'Records stay. Can be activated again.', run: () => this.turnOff(s) },
    ];
  }

  private offActs(s: AdminStaff): Act[] {
    const can = !!s.inactive?.canDelete;
    return [
      { icon: 'back', title: 'Activate again', text: `At ${s.center}${s.inactive?.classes.length ? ' with the old classes' : ''}, or at a new center`, run: () => this.openBack(s) },
      {
        icon: 'bin', title: 'Delete for good', off: !can, run: (e) => void this.erase(s, e),
        text: can ? 'Added by mistake, with no records.' : why(s) === 'mistake' ? 'Not possible: this account has records.' : `Not possible: ${s.inactive && recordsText(s.inactive.records) ? 'this account has records. ' : ''}Only for one added by mistake${s.inactive && recordsText(s.inactive.records) ? '' : ', with no records'}.`,
      },
    ];
  }

  constructor() {
    super();
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    void this.load().then(() => {
      const center = params.get('center');
      if (center && this.centerName(center)) this.page()?.open(center);
      if (params.get('add')) {
        this.used('add');
        this.openAdd(center);
      }
    });
  }

  protected async fetch(): Promise<void> {
    const [centers, staff, classes] = await Promise.all([this.admin.centers(), this.admin.staff(), this.admin.classes()]);
    this.centers.set(centers);
    this.staff.set(staff);
    this.classes.set(classes);
  }

  // ---------------------------------------------------------------- add and change
  readonly dialog = signal<'add' | 'edit' | null>(null);
  /** The person being changed. */
  readonly before = signal<AdminStaff | null>(null);
  /** The email belongs to someone inactive. */
  readonly known = signal<InactiveAccount | null>(null);
  readonly link = signal<(SetupLinkInfo & { name: string }) | null>(null);
  form = { name: '', email: '', centerId: '', role: 'TEACHER' as StaffRoleKey, follow: [] as string[] };

  private openForm(kind: 'add' | 'edit', form: typeof this.form): void {
    this.form = form;
    this.formError.set('');
    this.known.set(null);
    this.dialog.set(kind);
  }

  openAdd(centerId: string | null = null): void {
    this.openForm('add', { name: '', email: '', centerId: centerId || (this.centers().length === 1 ? this.centers()[0].id : ''), role: 'TEACHER', follow: [] });
  }

  openEdit(s: AdminStaff): void {
    this.before.set(s);
    this.openForm('edit', { name: s.name, email: s.email, centerId: s.centerId, role: s.roleKey, follow: [...(s.followCenterIds ?? [])] });
  }

  /** The centers an M&E Officer follows, always with their own center. */
  followIds(): string[] {
    return [...new Set([this.form.centerId, ...this.form.follow].filter(Boolean))];
  }

  toggleFollow(id: string, on: boolean): void {
    this.form.follow = on ? [...new Set([...this.form.follow, id])] : this.form.follow.filter((x) => x !== id);
  }

  /** Someone inactive has this email: the window offers their account instead of a second one. */
  private async asking<T>(call: Promise<T>): Promise<T> {
    return call.catch((e: unknown) => {
      if (e instanceof ApiError && e.status === 409) this.known.set((e.detail as { inactive?: InactiveAccount } | undefined)?.inactive ?? null);
      throw e;
    });
  }

  async add(event?: Event): Promise<void> {
    const name = this.form.name.trim();
    const email = this.form.email.trim();
    if (!name || !email || !this.form.centerId) return this.formError.set('Fill in the name, email and center.');
    const { follow, ...rest } = this.form;
    let link: SetupLinkInfo | undefined;
    const ok = await this.change(
      { title: `Adding ${name}`, detail: `${this.centerName(rest.centerId)} · making a one-time setup link`, from: event, errors: 'inline', done: { title: `${name} added`, detail: 'The setup link is ready to share' } },
      async () => {
        link = (await this.asking(this.admin.createStaff({ ...rest, name, email, ...(rest.role === 'ME_OFFICER' ? { followCenterIds: follow } : {}) }))).setupLink;
      },
    );
    if (!ok) return;
    this.dialog.set(null);
    this.link.set({ ...link!, name });
  }

  async saveEdit(event?: Event): Promise<void> {
    const before = this.before()!;
    const name = this.form.name.trim();
    const email = this.form.email.trim().toLowerCase();
    if (!name || !email) return this.formError.set('Fill in the name and email.');
    const patch: StaffPatch = {};
    if (name !== before.name) patch.name = name;
    if (email !== before.email) patch.email = email;
    if (this.form.role !== before.roleKey) patch.role = this.form.role;
    if (this.form.role === 'ME_OFFICER' && [...(before.followCenterIds ?? [])].sort().join() !== this.followIds().sort().join()) patch.followCenterIds = this.followIds();
    if (!Object.keys(patch).length) return this.dialog.set(null);
    const role = STAFF_ROLES.find((r) => r.key === this.form.role)?.label ?? '';
    const ok = await this.change({ title: `Saving ${own(name)} details`, detail: `${role} · ${before.center}`, from: event, errors: 'inline', done: { title: 'Details saved', detail: name } }, () => this.asking(this.admin.updateStaff(before.id, patch)));
    if (ok) this.dialog.set(null);
  }

  activateKnown(k: InactiveAccount): void {
    const s = this.staff().find((x) => x.id === k.id);
    this.dialog.set(null);
    if (s) this.openBack(s, this.form.centerId);
  }

  async newLink(s: AdminStaff, event?: Event): Promise<void> {
    if (!(await this.confirm.ask({ title: `Make a new setup link for ${s.name}?`, detail: 'Any older link stops working.', action: 'Make new link', icon: 'alert' }))) return;
    let link: SetupLinkInfo | undefined;
    const ok = await this.change(
      { title: 'Making a new setup link', detail: s.name, from: event, done: { title: 'New setup link ready', detail: `For ${s.name} · older links stop working` } },
      async () => (link = (await this.admin.newSetupLink(s.id)).setupLink),
    );
    if (ok) this.link.set({ ...link!, name: s.name });
  }

  // ---------------------------------------------------------------- classes
  readonly choosing = signal<AdminStaff | null>(null);

  choose(s: AdminStaff): void {
    this.formError.set('');
    this.choosing.set(s);
  }

  async saveClasses(s: AdminStaff, classIds: string[], event?: Event): Promise<void> {
    const names = classIds.map((id) => this.byId().get(id)?.name ?? '');
    const ok = await this.change(
      { title: `Saving ${own(s.name)} classes`, detail: s.center, from: event, done: { title: `${s.name} has ${names.length ? plural(names.length, 'class', 'classes') : 'no class now'}`, detail: joinNames(names) || s.center } },
      () => this.admin.setTeacherClasses(s.id, classIds),
    );
    if (ok) this.choosing.set(null);
  }

  /** The class form of the Classes page, with this teacher and what they asked for. */
  newClass(s: AdminStaff): void {
    this.choosing.set(null);
    void this.router.navigate(['/admin/classes'], { queryParams: { add: 1, center: s.centerId, teacher: s.id } });
  }

  // ---------------------------------------------------------------- inactive, and active again
  readonly turning = signal<AdminStaff | null>(null);

  turnOff(s: AdminStaff): void {
    this.formError.set('');
    this.turning.set(s);
  }

  readonly offEffects = computed(() => {
    const s = this.turning();
    const taught = (s?.classIds ?? []).map((id) => this.byId().get(id)).filter((c): c is AdminClass => !!c);
    return (reason: string): Effect[] => {
      if (!s) return [];
      const others = (c: AdminClass) => c.teachers.filter((_, i) => c.teacherIds[i] !== s.id);
      const alone = taught.filter((c) => !others(c).length);
      return [
        ...alone.map((c): Effect => ({ icon: 'alert', warn: true, text: `**${classLine(c)} will have no teacher.**`, sub: `${c.children ? `Its ${plural(c.children, 'child stays', 'children stay')} in the class. ` : ''}Give it another teacher on the Classes page.` })),
        ...taught.filter((c) => others(c).length).map((c): Effect => ({ icon: 'board', text: `${classLine(c)} still has ${joinNames(others(c))}.` })),
        { icon: 'key', text: s.setupPending ? 'The setup link stops working.' : `${firstName(s.name)} can no longer sign in, on the website or in the phone app.` },
        { icon: 'shield', text: 'Trackers, teaching hours, lessons and reports stay as they are.' },
        ...(reason === 'mistake' ? [{ icon: 'bin' as const, text: 'With no records, the account can then be deleted for good, in the Inactive list.' }] : []),
      ];
    };
  });

  async makeInactive(s: AdminStaff, input: OffInput, event?: Event): Promise<void> {
    const ok = await this.change(
      { title: `Making ${s.name} inactive`, detail: s.center, from: event, done: { title: `${s.name} is inactive`, detail: input.reason === 'moving' ? 'Next: activate them at the new center' : 'In the Inactive list, with every record' } },
      () => this.admin.staffOff(s.id, input),
    );
    if (ok) this.turning.set(null);
  }

  readonly back = signal<AdminStaff | null>(null);
  readonly place = signal<Place>('old');
  readonly to = signal('');
  /** The classes ticked: of the old center, and of the new one. */
  readonly old = signal<ReadonlySet<string>>(new Set());
  readonly there = signal<ReadonlySet<string>>(new Set());

  openBack(s: AdminStaff, centerId = ''): void {
    this.formError.set('');
    const moving = centerId ? centerId !== s.centerId : why(s) === 'moving';
    this.place.set(moving ? 'new' : 'old');
    this.to.set(moving ? centerId : '');
    this.old.set(new Set((s.inactive?.classes ?? []).map((c) => c.id)));
    this.there.set(this.none);
    this.back.set(s);
  }

  /** The classes they had, each with what it is like now (nothing: inactive, or at another center). */
  readonly oldClasses = computed(() => (this.back()?.inactive?.classes ?? []).map((c) => ({ ...c, now: this.byId().get(c.id) })));
  readonly classesThere = computed(() => this.classes().filter((c) => c.centerId === this.to()));

  kids(c: AdminClass): string {
    return plural(c.children, 'child', 'children');
  }

  flip(of: typeof this.old, id: string): void {
    const next = new Set(of());
    if (!next.delete(id)) next.add(id);
    of.set(next);
  }

  readonly onEffects = computed<Effect[]>(() => {
    const s = this.back();
    if (!s) return [];
    const to = this.centerName(this.to());
    return [
      this.place() === 'old'
        ? { icon: 'shield', text: 'Trackers, teaching hours and lessons go on from where they stopped.' }
        : { icon: 'shield', text: `Trackers and lessons made at ${s.center} stay at ${s.center}, for its other teachers.` },
      ...(this.place() === 'new' && s.roleKey === 'ME_OFFICER' && to ? [{ icon: 'board' as const, text: `As an M&E Officer, they also follow ${to} from now on.` }] : []),
      ...(s.setupPending ? [{ icon: 'key' as const, text: 'This account was never set up: send a **New setup link** afterwards.' }] : []),
    ];
  });

  async activate(s: AdminStaff, centerId: string, day: string, event?: Event): Promise<void> {
    const at = this.centerName(centerId);
    const moved = centerId !== s.centerId;
    const classIds = moved ? [...this.there()] : [...this.old()].filter((id) => this.byId().has(id));
    const ok = await this.change(
      { title: `Activating ${s.name}`, detail: at, from: event, done: { title: moved ? `${s.name} moved to ${at}` : `${s.name} is active again`, detail: classIds.length ? joinNames(classIds.map((id) => this.byId().get(id)?.name ?? '')) : 'No class yet' } },
      () => this.admin.staffOn(s.id, { centerId, classIds, day }),
    );
    if (ok) this.back.set(null);
  }

  async erase(s: AdminStaff, event?: Event): Promise<void> {
    const yes = await this.confirm.ask({ title: `Delete ${own(s.name)} account for good?`, detail: 'It was added by mistake and has no records.', warning: 'This cannot be undone.', action: 'Delete for good' });
    if (yes) await this.change({ title: `Deleting ${own(s.name)} account`, from: event, done: { title: 'Account deleted', detail: s.name } }, () => this.admin.deleteStaff(s.id));
  }
}

const why = (s: AdminStaff): string => s.inactive?.reason ?? '';
const classLine = (c: AdminClass | undefined): string => (c ? `${c.name} · ${c.program}` : '');
/** Each child once; nothing for a Center Lead or an M&E Officer without a class of their own. */
const kidsOf = (s: AdminStaff): number | null => (s.classIds.length || s.roleKey === 'TEACHER' || s.roleKey === 'FACILITATOR' ? (s.children ?? null) : null);
function kept(s: AdminStaff) {
  const line = s.inactive ? recordsText(s.inactive.records) : '';
  return line ? text(line) : none(why(s) === 'mistake' && !s.inactive?.canDelete ? 'Other records' : 'No records');
}

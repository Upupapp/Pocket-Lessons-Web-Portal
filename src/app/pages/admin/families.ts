import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ActivationCodeInfo, AdminClass, AdminFamily, FamilyChild, OffInput, fmtDate, formalName } from '../../core/admin-models';
import { ApiError } from '../../core/api';
import { GRADES, gradeText, plural } from '../../core/models';
import { FAMILY_OFF, STUDENT_OFF, firstName, fmtDay, fullName, joinNames, markOf, monthOf, offLabel, own, phDay } from '../../core/people';
import { CodeSlip, printSlips, spaced } from '../../core/phone-codes';
import { todayPh } from '../../core/time';
import { CodeSlips } from '../../shared/code-slips';
import { CopyButton } from '../../shared/copy-button';
import { FormDialog } from '../../shared/form-dialog';
import { FamilyData, classesNow } from '../../shared/people/family-data';
import { FamilyOn } from '../../shared/people/family-on';
import { Ic } from '../../shared/people/ic';
import { Effect, OffWindow, ReasonGroup } from '../../shared/people/off-window';
import {
  Act, Cell, Filter, LATELY, LIST_GUIDES, PeopleConfig, Tag, Topic, col, extraStats, markCell, markSort, markTags, none, optionsOf, pill, tally, text,
} from '../../shared/people/people-model';
import { PeoplePage } from '../../shared/people/people-page';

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
  /** Inactive, at any center: activated again instead of added a second time. */
  inactive?: { reason: string; since: string | null; note: string; center: string; familyId: string | null } | null;
}

/** "Change details": the parent's details and AHA's paper forms. */
interface EditForm {
  id: string;
  parentName: string;
  phone: string;
  address: string;
  consent: boolean;
  consentOn: string;
  children: { id: string; name: string; surname: string; middleInitial: string; school: string; assentSigned: boolean }[];
}

const REASONS: ReasonGroup[] = [
  {
    three: true,
    list: [
      { key: 'left', title: 'Left the program', text: 'The family no longer takes part.', ask: 'The reason in a few words, for the report', needed: 'Write the reason in a few words, for the report.' },
      { key: 'moving', title: 'Moving to another center', text: 'Next, activate the family there.' },
      { key: 'mistake', title: 'Added by mistake', text: 'This account should not exist.' },
    ],
  },
];
/** The same for a family without an active child: nobody for the report to count. */
const REASONS_ALONE: ReasonGroup[] = [{ three: true, list: REASONS[0].list.map(({ key, title, text }) => ({ key, title, text })) }];
const WORDS = ['dropped', 'withdrawn', 'inactive'] as const;

const GUIDES: Topic[] = [
  {
    title: 'Add a family',
    steps: [
      'Open **Actions** at the top of the page and choose **Add a family**.',
      'Write the parent’s name and up to 8 children, and tick the paper forms that are signed.',
      'Give the parent the 6-digit phone code that appears, printed or copied.',
    ],
    after: 'A child already in Students is found by name, so nobody is added twice.',
  },
  {
    title: 'Link the parent’s phone',
    steps: ['In the family’s row, open **Actions** and choose **New phone code**.', 'On the phone, the parent opens Pocket Lessons, chooses **Parent and child** and types the code.', 'The parent chooses a 3-digit PIN.'],
    after: 'A code works once, for 7 days. A new code stops the older one.',
  },
  {
    title: 'Print codes for many families',
    steps: ['Open **Actions** at the top of the page and choose **Print phone codes**.', 'Families without a working code are ticked already. Choose **Make new codes**.', 'Print the slips, cut them and give one to each parent.'],
    after: 'Open a center’s list first to print only the codes of that center.',
  },
  {
    title: 'A new phone, or a forgotten PIN',
    points: ['**New phone**: choose **New phone code** in the family’s row, and type it on the new phone.', '**Forgotten PIN**: choose **Reset PIN**. The parent chooses a new one the next time the phone connects.'],
  },
  {
    title: 'Move a family to another center',
    text: 'The phone follows one center, so the parent and the children move together.',
    steps: [
      'In the family’s row, open **Actions** and choose **Make inactive**.',
      'Choose the reason **Moving to another center**.',
      'Close this list and open the **Inactive** card.',
      'In the family’s row, open **Actions** and choose **Activate again**, then the new center.',
    ],
    after: 'The phone and the PIN stay the same, and the children’s assessments and lesson results go with them.',
  },
  {
    title: 'Bring a family back to the old classes',
    steps: ['Open the **Inactive** card.', 'In the family’s row, open **Actions** and choose **Activate again**.', 'Keep **Back to the old center**. The old classes of each child are ticked: untick one they no longer go to.'],
    after: 'A class that is inactive itself has to be activated first, on the Classes page.',
  },
  {
    title: 'What AHA’s monthly report counts',
    text: 'For a family that **left the program**, choose AHA’s own word for the children: Dropped, Withdrawn or Inactive. The report of that month counts them, with the reason you write.',
    after: 'A family that moves to another center, or was added by mistake, is not counted.',
  },
  {
    title: 'Record the consent and assent forms',
    steps: ['In the family’s row, open **Actions** and choose **Change details**.', 'Tick **Consent form signed** and write the date on the paper. Tick the assent form of each child.'],
    after: 'Families without a consent form are under **No consent form**, beside “Show”.',
  },
  {
    title: 'What “New” and “Moved here” mean',
    points: [
      '**New**: added to Pocket Lessons in the last 14 days.',
      '**Moved here**: came from another center in the last 14 days. The old center is written under the day.',
      '**Active again**: came back to the same center in the last 14 days.',
    ],
    after: 'After 14 days the mark goes away. For a family that moved, the day and the old center stay readable.',
  },
  ...LIST_GUIDES,
  {
    title: 'When a family’s account can be deleted',
    text: 'Families are made inactive, not deleted, so the children’s records stay.',
    points: [
      'An account **added by mistake**, with no records, can be deleted for good.',
      'When a parent asks AHA to erase their information (consent form, clause 7), choose **Erase at the parent’s request**. The names go; the numbers in the totals stay.',
    ],
    after: 'Both are under **Actions** in the Inactive list.',
  },
];

/**
 * A-10/A-11/A-12 Parents and families: a card per center, each center's families as a school register, and the inactive
 * ones. A parent is added with the children, gets a 6-digit code once (on screen, or on slips for many families), and keeps
 * a PIN of their own. Also AHA's paper forms (Q1, Q3): the parent's consent form with its date and each child's assent
 * form, ticked from the paper, and the details AHA keeps (Q2): the parent's address and each child's school.
 */
@Component({
  selector: 'pl-admin-families',
  imports: [FormsModule, CopyButton, FormDialog, CodeSlips, Ic, PeoplePage, OffWindow, FamilyOn],
  template: `
    <pl-people [cfg]="cfg()" [centers]="centers()" [active]="active()" [inactive]="inactive()" [loaded]="loaded()" [error]="error()" />

    @if (adding()) {
      <pl-form-dialog #fd title="Add a family" lead="A parent and their children. You get a 6-digit code for the parent's phone." [wide]="true" (closed)="adding.set(false)">
        <form class="fam-form" (ngSubmit)="add($event)" novalidate>
          <div class="dlg-grid three">
            <label class="field"><span>Center</span>
              <select class="select" name="c" [(ngModel)]="form.centerId" (ngModelChange)="clearClasses()">
                <option value="" disabled>Choose a center</option>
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
              <div class="child">
                <label class="field"><span>Surname</span><input class="input" [name]="'ksn' + i" [(ngModel)]="k.surname" (ngModelChange)="forget(k)" maxlength="80" /></label>
                <label class="field"><span>First name</span><input class="input" [name]="'kn' + i" [(ngModel)]="k.name" (ngModelChange)="forget(k)" maxlength="60" /></label>
                <label class="field"><span>M.I.</span><input class="input" [name]="'kmi' + i" [(ngModel)]="k.middleInitial" maxlength="10" /></label>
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
                      <label class="check opt" [class.off]="taken(c)">
                        <input type="radio" [name]="'kp' + i" [value]="c.id" [(ngModel)]="k.pick" [disabled]="taken(c)" />
                        <span>Yes, {{ c.name }} · {{ gradeText(c.grade) }}{{ c.classes.length ? ' · ' + c.classes.join(', ') : '' }}{{ c.school ? ' · ' + c.school : '' }}
                          <span class="adm-sub">{{ sameLine(c) }}</span></span>
                      </label>
                      @if (c.inactive && taken(c)) { <button type="button" class="btn btn-ghost btn-sm again" (click)="activateSame(c)">Activate again</button> }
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
      <pl-form-dialog #ed [title]="'Change ' + own(e.parentName) + ' family'" lead="The parent's details and AHA's paper forms. Every change is kept in the audit log." [wide]="true" (closed)="editing.set(null)">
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
              <div class="child edit">
                <strong class="child-name">{{ k.name }}</strong>
                <label class="check"><input type="checkbox" [name]="'ea' + i" [(ngModel)]="k.assentSigned" /><span>Assent form signed (paper)</span></label>
                <label class="field"><span>Surname</span><input class="input" [name]="'esn' + i" [(ngModel)]="k.surname" maxlength="80" /></label>
                <label class="field"><span>M.I.</span><input class="input" [name]="'emi' + i" [(ngModel)]="k.middleInitial" maxlength="10" /></label>
                <label class="field"><span>School</span><input class="input" [name]="'es' + i" [(ngModel)]="k.school" maxlength="160" /></label>
              </div>
            } @empty { <p class="hint">No active child.</p> }
          </div>
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="ed.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="busy()">Save changes</button>
          </div>
        </form>
      </pl-form-dialog>
    }

    @if (code(); as c) {
      <pl-form-dialog #cd [title]="'Phone code for ' + own(c.parentName) + ' family'" lead="The parent opens Pocket Lessons, chooses Parent and child, and types this code once." [width]="560" (closed)="code.set(null)">
        <div class="code" aria-live="polite">
          <p class="digits" [attr.aria-label]="'Code ' + c.code.split('').join(' ')">{{ spaced(c.code) }}</p>
          <p>It works one time, until <strong>{{ fmt(c.expiresAt) }}</strong>. It cannot be shown again after this window is closed.</p>
          <div class="code-btns">
            <button type="button" class="btn btn-ghost btn-sm" (click)="print(c)"><pl-ic n="print" [s]="18" />Print for the parent</button>
            <pl-copy [text]="c.code" label="Copy code" what="activation code" />
          </div>
          @if (blocked()) { <p class="dlg-error" role="alert">The browser blocked the new tab. Allow pop-ups for this site, then print again.</p> }
        </div>
        <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="cd.close()">Done</button></div>
      </pl-form-dialog>
    }

    @if (slipsAt(); as at) {
      <pl-form-dialog #sd title="Print phone codes" [lead]="slips() ? 'Give each parent their slip.' : 'One 6-digit code per family, on slips to cut and hand out. Each code works once, for 7 days.'" [wide]="true" (closed)="closeSlips()">
        @if (slips(); as list) {
          <pl-code-slips [slips]="list" />
          <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="sd.close()">Close</button></div>
        } @else {
          <p class="hint">Families whose phone is not linked yet{{ at.center ? ' at ' + centerName(at.center) : '' }}. A new code stops the family's older code, so a slip already handed out stops working.</p>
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
                    @let p = phone(f);
                    <span class="pill pill-{{ p.tone }}">{{ p.text }}</span>
                    @if (!at.center) { <span class="small muted">{{ f.center }}</span> }
                  </label>
                </li>
              }
            </ul>
          } @else {
            <div class="empty">Every family{{ at.center ? ' at ' + centerName(at.center) : '' }} has a linked phone. For a new phone, use New phone code in the family's row.</div>
          }
          @if (formError()) { <p class="dlg-error" role="alert">{{ formError() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="sd.close()">Cancel</button>
            <button type="button" class="btn btn-primary" (click)="makeSlips($event)" [disabled]="busy() || !picked().size">Make new codes ({{ picked().size }})</button>
          </div>
        }
      </pl-form-dialog>
    }

    @if (turning(); as f) {
      <pl-off-window
        [title]="'Make ' + own(f.parentName) + ' family inactive'" lead="Nothing is deleted. The parent and the children can be activated again at any time." [groups]="here(f).length ? reasons : reasonsAlone" [effects]="offEffects()"
        [busy]="busy()" [error]="formError()" [(reason)]="reason" (send)="makeInactive(f, $event.input, $event.event)" (closed)="turning.set(null)"
      >
        @if (reason() === 'left' && here(f).length) {
          <fieldset class="word" [class.needed]="wordAsked() && !word()">
            <legend class="legend">How AHA’s monthly report counts {{ here(f).length === 1 ? here(f)[0].name : 'the ' + here(f).length + ' children' }}</legend>
            <div class="choices three">
              @for (w of words; track w) { <label class="choice"><input type="radio" name="word" [value]="w" [checked]="word() === w" (change)="word.set(w); formError.set('')" /><span><b>{{ wordLabel[w] }}</b></span></label> }
            </div>
          </fieldset>
        }
      </pl-off-window>
    }

    @if (back(); as b) {
      <pl-family-on [family]="b" [centers]="centers()" [classes]="classes()" [(place)]="place" [(to)]="to" [busy]="busy()" [error]="formError()" (send)="activate(b, $event.on, $event.event)" (closed)="back.set(null)" />
    }
  `,
  styles: `
    .pick-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 4px 0 8px; }
    .pick { list-style: none; margin: 0 0 4px; padding: 0; display: grid; gap: 6px; max-height: min(52vh, 460px); overflow: auto; }
    .pick li { border: 1px solid var(--line); border-radius: var(--r-md); padding: 4px 12px; background: var(--white); }
    .pick .check { width: 100%; flex-wrap: wrap; font-weight: 500; }
    .pick .who { display: grid; gap: 1px; flex: 1 1 200px; min-width: 0; }
    .code { display: grid; gap: 14px; justify-items: center; padding: 20px 18px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface-2); text-align: center; }
    .digits { font: 700 46px/1 var(--font); letter-spacing: .12em; color: var(--title); font-variant-numeric: tabular-nums; }
    .code-btns { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
    .word { margin-top: 16px; }
    .kids-title { font-size: 15px; margin: 18px 0 8px; }
    .kids { display: grid; gap: 10px; margin-bottom: 10px; }
    .child { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1.3fr) 84px 118px; gap: 10px; align-items: end; background: var(--cream); border-radius: var(--r-md); padding: 10px; }
    .child .assent { grid-column: 1 / -1; }
    .child.edit { grid-template-columns: minmax(0, 1fr) 84px minmax(0, 1.7fr); gap: 4px 10px; }
    .child-name { grid-column: 1 / 3; align-self: center; font-size: 15px; overflow-wrap: anywhere; }
    .child.edit .check { justify-self: end; }
    .consent-row { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); margin-top: 12px; align-items: end; }
    .paper { display: flex; gap: 14px; align-items: end; flex-wrap: wrap; margin-top: 10px; }
    .check { display: inline-flex; gap: 8px; align-items: center; min-height: 40px; font-weight: 600; }
    .check input { width: 18px; height: 18px; accent-color: var(--accent); }
    .on-date { min-width: 170px; }
    .remove { align-self: end; }
    .same { grid-column: 1 / -1; border: 1px solid var(--line); border-radius: var(--r-md); padding: 8px 12px 10px; margin: 0; background: var(--white, #fff); display: grid; gap: 2px; }
    .same.need { border-color: var(--amber); background: var(--sun-soft); }
    .same legend { font-weight: 700; padding: 0 4px; }
    .same .opt { align-items: start; font-weight: 500; min-height: 36px; }
    .same .opt input { margin-top: 3px; flex: none; }
    .same .opt.off { opacity: .7; }
    .same .again { justify-self: start; margin: 0 0 8px 26px; }
    .dlg-grid.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    /* In the family pop-up: each child's row folds to two columns, then one, as the pop-up gets narrower. */
    .fam-form { container: famform / inline-size; }
    @container famform (max-width: 680px) { .child { grid-template-columns: 1fr 1fr; } .dlg-grid.three { grid-template-columns: 1fr 1fr; } .consent-row { grid-template-columns: 1fr; } }
    @container famform (max-width: 520px) { .child, .dlg-grid.three { grid-template-columns: 1fr; } .remove { justify-self: start; } }
    @media (max-width: 640px) { .child.edit, .consent-row, .dlg-grid.three { grid-template-columns: 1fr; } .child-name { grid-column: 1; } .child.edit .check { justify-self: start; } }
  `,
})
export class AdminFamiliesPage extends FamilyData {
  readonly grades = GRADES;
  readonly gradeText = gradeText;
  readonly reasons = REASONS;
  readonly reasonsAlone = REASONS_ALONE;
  readonly words = WORDS;
  readonly wordLabel = STUDENT_OFF;
  readonly fmt = fmtDate;
  readonly own = own;
  readonly spaced = spaced;
  readonly today = todayPh();
  private readonly page = viewChild<PeoplePage<AdminFamily>>(PeoplePage);

  readonly active = computed(() => this.families().filter((f) => !f.inactive));
  readonly inactive = computed(() => this.families().filter((f) => !!f.inactive));

  // ---------------------------------------------------------------- the page and its lists
  readonly cfg = computed<PeopleConfig<AdminFamily>>(() => {
    const search = (f: AdminFamily) => [f.parentName, f.phone, ...f.children.flatMap((k) => [fullName(k), formalName(k)])].join(' ');
    const who = (f: AdminFamily) => plural(here(f).length, 'child', 'children');
    return {
      key: 'families',
      title: 'Parents and families',
      offTitle: 'Inactive families',
      unit: ['family', 'families'],
      marked: 'new and moved families stay marked for 14 days',
      quiet: `No one new ${LATELY}`,
      id: (f) => f.id,
      centerId: (f) => f.centerId,
      search: 'Parent or child, in every center',
      filters: [PHONE_APP, CONSENT],
      stats: (rows) => tally(rows, [['Phone linked', (f) => phoneOf(f) === 'Phone linked'], ['Code waiting', (f) => phoneOf(f) === 'Code waiting'], ['No phone', (f) => phoneOf(f) === 'No phone'], ['No active code', (f) => phoneOf(f) === 'No active code']]),
      news: (rows) => {
        const missing = rows.filter((f) => !f.consentSignedOn).length;
        return [...markTags(rows.map((f) => markOf(f)), ['new', 'moved', 'back']), ...(missing ? [{ tone: 'sun' as const, text: `No consent form ${missing}` }] : [])];
      },
      offStats: (rows) => [
        ...tally(rows, [['Left the program', (f) => why(f) === 'left' || why(f) === ''], ['Moving centers', (f) => why(f) === 'moving'], ['Added by mistake', (f) => why(f) === 'mistake']]),
        ['Children', rows.reduce((n, f) => n + f.children.length, 0)],
      ],
      list: {
        search: 'Parent or child',
        searchWidth: 280,
        text: search,
        filters: [PHONE_APP, CONSENT],
        shows: [
          { key: '', label: 'All families', match: () => true },
          { key: 'new', label: 'New', match: (f) => markOf(f)?.kind === 'new' },
          { key: 'moved', label: 'Moved here', match: (f) => markOf(f)?.kind === 'moved' },
          { key: 'back', label: 'Active again', rare: true, match: (f) => markOf(f)?.kind === 'back' },
          { key: 'waiting', label: 'Code waiting', match: (f) => phoneOf(f) === 'Code waiting' },
          { key: 'consent', label: 'No consent form', match: (f) => !f.consentSignedOn },
        ],
        sort: { key: 'name' },
        cols: [
          NAME,
          col('kids', 'Children', 'Family', 168, childLines, { sort: (f) => here(f)[0]?.name }),
          col('phone', 'Phone number', 'Family', 142, (f) => (f.phone ? text(f.phone) : none('None')), { sort: (f) => f.phone }),
          col('address', 'Address', 'Family', 254, (f) => text(f.address), { sort: (f) => f.address }),
          col('consent', 'Consent form', 'Consent and phone app', 186, consentCell, { sort: (f) => f.consentSignedOn }),
          col('app', 'Phone app', 'Consent and phone app', 248, (f) => [{ bits: [phoneTag(f)] }], { sort: (f) => phoneOf(f) }),
          col('pin', 'PIN', 'Consent and phone app', 168, (f) => (f.pinSet ? text('Set') : f.pinResetAt ? pill('sun', `Reset ${fmtDay(phDay(f.pinResetAt))}`) : none('Not set yet')), { sort: (f) => (f.pinSet ? 'Set' : f.pinResetAt ? 'Reset' : 'Not set') }),
          col('added', 'Date added', 'Record at this center', 118, (f) => text(f.createdAt ? fmtDay(phDay(f.createdAt)) : ''), { phoneW: 112, sort: (f) => f.createdAt }),
          col('mark', 'New or moved', 'Record at this center', 230, (f) => markCell(markOf(f)), { sort: (f) => markSort(markOf(f)) }),
        ],
        count: (rows) => `${plural(rows.length, 'family', 'families')}, ${plural(rows.reduce((n, f) => n + here(f).length, 0), 'child', 'children')}`,
        name: (f) => f.parentName,
        who: (f) => `${who(f)} · ${f.center}`,
        acts: (f) => this.rowActs(f),
        empty: 'No families at this center yet. Add a family with the Actions button.',
      },
      off: {
        search: 'Parent or child',
        searchWidth: 250,
        text: search,
        filters: [
          { key: 'center', label: 'Old center', all: 'All centers', width: 200, options: (rows) => optionsOf(rows.map((f) => f.center)), match: (f, v) => f.center === v },
          { key: 'reason', label: 'Reason', all: 'All reasons', width: 200, options: (rows) => optionsOf(rows.map((f) => offLabel(FAMILY_OFF, why(f)))), match: (f, v) => offLabel(FAMILY_OFF, why(f)) === v },
        ],
        shows: [],
        sort: { key: 'since', desc: true },
        cols: [
          { ...NAME, w: 172 },
          col('kids', 'Children', 'Before', 158, (f) => (f.children.length ? f.children.map(kidLine) : none('None'))),
          col('center', 'Old center', 'Before', 200, (f) => text(f.center), { sort: (f) => f.center }),
          col('reason', 'Reason', 'Inactive', 190, (f) => text(offLabel(FAMILY_OFF, why(f))), { sort: (f) => offLabel(FAMILY_OFF, why(f)) }),
          col('since', 'Since', 'Inactive', 116, (f) => text(fmtDay(f.inactive?.since)), { phoneW: 112, sort: (f) => f.inactive?.since }),
          col('app', 'Phone app', 'Inactive', 200, (f) => [{ bits: [phoneTag(f)] }], { sort: (f) => phoneOf(f) }),
          col('note', 'Note', 'Inactive', 230, (f) => text(f.inactive?.note)),
        ],
        count: (rows) => `${plural(rows.length, 'family', 'families')} with ${plural(rows.reduce((n, f) => n + f.children.length, 0), 'child', 'children')}`,
        name: (f) => f.parentName,
        who: (f) => `${plural(f.children.length, 'child', 'children')} · was at ${f.center}`,
        acts: (f) => this.offActs(f),
        empty: 'No family is inactive.',
      },
      acts: (centerId) => [
        { icon: 'plus', title: 'Add a family', text: 'One account for parent and children', run: () => this.openAdd(centerId) },
        { icon: 'print', title: 'Print phone codes', text: 'For families whose phone is not linked yet', run: () => this.openSlips(centerId) },
      ],
      guides: GUIDES,
    };
  });

  private rowActs(f: AdminFamily): Act[] {
    const n = here(f).length;
    return [
      { icon: 'pencil', title: 'Change details', text: 'Name, phone, address and consent form', run: () => this.openEdit(f) },
      { icon: 'phone', title: 'New phone code', text: f.activated ? 'For example, for a new phone' : f.codeWaiting ? 'The older code stops working.' : 'The parent types it once, in the phone app.', run: (e) => void this.newCode(f, e) },
      ...(f.pinSet ? [{ icon: 'lock' as const, title: 'Reset PIN', text: 'The parent chooses a new one.', run: (e?: Event) => void this.resetPin(f, e) }] : []),
      { icon: 'pause', title: 'Make inactive', text: n ? `With the ${n === 1 ? 'child' : `${n} children`}. Records stay.` : 'Records stay. Can be activated again.', run: () => this.turnOff(f) },
    ];
  }

  private offActs(f: AdminFamily): Act[] {
    const can = !!f.inactive?.canDelete;
    return [
      { icon: 'back', title: 'Activate again', text: `At ${f.center}, or at a new center`, run: () => this.openFamily(f) },
      {
        icon: 'bin', title: 'Delete for good', off: !can, run: (e) => void this.remove(f, e),
        text: can ? 'Added by mistake, with no records.' : why(f) === 'mistake' ? 'Not possible: this family has records.' : 'Only for a family added by mistake, with no records.',
      },
      { icon: 'eraser', title: 'Erase at the parent’s request', text: 'Consent form, clause 7. The names go, the numbers stay.', run: (e) => void this.erase(f, e) },
    ];
  }

  constructor() {
    super();
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    void this.load().then(() => {
      const center = params.get('center');
      if (params.get('add')) {
        this.used('add');
        this.openAdd(center);
      } else if (center && this.centerName(center)) this.page()?.open(center);
    });
  }

  kidsOf(f: AdminFamily): string {
    return here(f).map((k) => formalName(k)).join(' · ') || 'No active child';
  }
  readonly here = here;
  readonly phone = phoneTag;

  // ---------------------------------------------------------------- add a family
  readonly adding = signal(false);
  form = { centerId: '', parentName: '', phone: '', address: '', consent: false, consentOn: '', children: [this.blankChild()] as ChildRow[] };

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

  /** At another center the classes are others, and so are the children with the same name. */
  clearClasses(): void {
    for (const k of this.form.children) {
      k.classId = null;
      this.forget(k);
    }
  }

  openAdd(centerId: string | null = null): void {
    this.form = { centerId: centerId || (this.centers().length === 1 ? this.centers()[0].id : ''), parentName: '', phone: '', address: '', consent: false, consentOn: '', children: [this.blankChild()] };
    this.formError.set('');
    this.adding.set(true);
  }

  /** In a family already, or inactive with one: this child cannot simply join the new family. */
  taken(c: SameChild): boolean {
    return c.inactive ? !!c.inactive.familyId || c.inactive.center !== this.centerName(this.form.centerId) : !!c.parentName;
  }
  sameLine(c: SameChild): string {
    if (!c.inactive) return c.parentName ? `Already in ${own(c.parentName)} family` : 'No family yet: joins this family';
    const off = `Inactive${c.inactive.since ? ` since ${fmtDay(c.inactive.since)}` : ''}, from ${c.inactive.center}`;
    return c.inactive.familyId ? `${off}, in ${own(c.parentName ?? 'another')} family` : this.taken(c) ? off : `${off}: active again, in this family`;
  }

  /** Someone inactive with this name: the window of that child or family, for the center chosen on the form. */
  activateSame(c: SameChild): void {
    const s = this.childOf().get(c.id);
    const f = c.inactive?.familyId ? this.familyOf().get(c.inactive.familyId) : undefined;
    this.adding.set(false);
    if (f?.inactive) this.openFamily(f, this.form.centerId);
    else if (s) this.openChild(s, this.form.centerId);
  }

  async add(event?: Event): Promise<void> {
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
    const { centerId, consent, consentOn } = this.form;
    const parent = this.form.parentName.trim();
    if (!centerId || !parent) return this.formError.set("Fill in the center and the parent's name.");
    if (!children.length) return this.formError.set("Add at least one child's first name.");
    if (consent && !consentOn) return this.formError.set('Enter the date on the consent form.');
    const open = named.find((k) => k.same?.length && !k.pick);
    if (open) return this.formError.set(`Choose whether ${formalName(open)} is the child already in Students.`);
    let slip: CodeSlip | undefined;
    const ok = await this.change(
      {
        title: `Adding ${own(parent)} family`,
        detail: `${plural(children.length, 'child', 'children')} · making a 6-digit phone code`,
        from: event,
        errors: 'inline',
        done: { title: 'Family added', detail: `${parent} · the phone code is ready` },
      },
      async () => {
        const res = await this.admin
          .createFamily({ centerId, parentName: parent, phone: this.form.phone.trim(), address: this.form.address.trim(), consentSignedOn: consent ? consentOn : null, children })
          .catch((e: unknown) => {
            // Children already in Students with the same name: the form asks about each one (AHA's Q20, no duplicates).
            const same = e instanceof ApiError && e.status === 409 ? (e.detail as { sameName?: { index: number; candidates: SameChild[] }[] } | undefined)?.sameName : undefined;
            for (const m of same ?? []) if (named[m.index]) named[m.index].same = m.candidates;
            throw e;
          });
        slip = this.slipOf(res.family, res.code);
      },
    );
    // The question about a child with the same name comes into view.
    if (!ok) return void setTimeout(() => document.querySelector('.fam-form .same.need')?.scrollIntoView({ block: 'center' }));
    this.adding.set(false);
    this.show1(slip!);
  }

  // ---------------------------------------------------------------- details
  readonly editing = signal<EditForm | null>(null);

  openEdit(f: AdminFamily): void {
    this.formError.set('');
    this.editing.set({
      id: f.id,
      parentName: f.parentName,
      phone: f.phone,
      address: f.address ?? '',
      consent: !!f.consentSignedOn,
      consentOn: f.consentSignedOn ?? '',
      children: here(f).map((k) => ({ id: k.id, name: k.name, surname: k.surname ?? '', middleInitial: k.middleInitial ?? '', school: k.school ?? '', assentSigned: !!k.assentSigned })),
    });
  }

  async saveEdit(event?: Event): Promise<void> {
    const e = this.editing();
    const before = this.familyOf().get(e?.id ?? '');
    if (!e || !before) return;
    if (!e.parentName.trim()) return this.formError.set("Enter the parent's name.");
    if (e.consent && !e.consentOn) return this.formError.set('Enter the date on the consent form.');
    const consentOn = e.consent ? e.consentOn : null;
    const kids = e.children.filter((k) => {
      const was = before.children.find((x) => x.id === k.id);
      return k.school.trim() !== (was?.school ?? '') || k.assentSigned !== !!was?.assentSigned || k.surname.trim() !== (was?.surname ?? '') || k.middleInitial.trim() !== (was?.middleInitial ?? '');
    });
    const ok = await this.change({ title: 'Saving the family', detail: e.parentName.trim(), from: event, done: { title: 'Family saved', detail: e.parentName.trim() } }, () =>
      this.admin.updateFamily(e.id, {
        parentName: e.parentName.trim(),
        phone: e.phone.trim(),
        address: e.address.trim(),
        ...(consentOn !== (before.consentSignedOn ?? null) ? { consentSignedOn: consentOn } : {}),
        ...(kids.length ? { children: kids.map((k) => ({ id: k.id, school: k.school.trim(), assentSigned: k.assentSigned, surname: k.surname.trim(), middleInitial: k.middleInitial.trim() })) } : {}),
      }),
    );
    if (ok) this.editing.set(null);
  }

  // ---------------------------------------------------------------- the phone code and the PIN
  /** A new code, shown once: only a hash of it is kept. */
  readonly code = signal<CodeSlip | null>(null);
  readonly blocked = signal(false);

  private slipOf(f: AdminFamily, c: ActivationCodeInfo): CodeSlip {
    return { familyId: f.id, center: f.center, parentName: f.parentName, children: here(f).map((k) => formalName(k)), ...c };
  }
  private show1(slip: CodeSlip): void {
    this.blocked.set(false);
    this.code.set(slip);
  }
  print(c: CodeSlip): void {
    this.blocked.set(!printSlips([c]));
  }

  async newCode(f: AdminFamily, event?: Event): Promise<void> {
    if (
      f.activated &&
      !(await this.confirm.ask({
        title: 'Make a new phone code?',
        detail: `${own(f.parentName)} phone is already linked. Make a new code only when the family needs one, for example for a new phone.`,
        action: 'Make new code',
        icon: 'alert',
      }))
    )
      return;
    let slip: CodeSlip | undefined;
    const ok = await this.change({ title: 'Making a new phone code', detail: f.parentName, from: event, done: { title: 'New phone code ready', detail: f.parentName } }, async () => (slip = this.slipOf(f, (await this.admin.newCode(f.id)).code)));
    if (ok) this.show1(slip!);
  }

  async resetPin(f: AdminFamily, event?: Event): Promise<void> {
    if (!(await this.confirm.ask({ title: `Reset ${own(f.parentName)} PIN?`, detail: 'The parent chooses a new 3-digit PIN on the phone the next time it connects.', action: 'Reset PIN', icon: 'alert' }))) return;
    await this.change({ title: 'Resetting the PIN', detail: f.parentName, from: event, done: { title: 'PIN reset', detail: `${f.parentName} chooses a new PIN on the phone` } }, () => this.admin.resetPin(f.id));
  }

  // ---------------------------------------------------------------- codes for many families, on slips (18 Dec)
  /** Open: for one center, or for all of them. */
  readonly slipsAt = signal<{ center: string | null } | null>(null);
  readonly picked = signal<Set<string>>(new Set());
  readonly slips = signal<CodeSlip[] | null>(null);
  /** Families without a linked phone. */
  readonly unlinked = computed(() => {
    const at = this.slipsAt();
    return this.active().filter((f) => !f.activated && (!at?.center || f.centerId === at.center));
  });

  openSlips(center: string | null): void {
    this.slips.set(null);
    this.formError.set('');
    this.slipsAt.set({ center });
    // Families without a working code come first ticked; a waiting code is only replaced when chosen, and a family without
    // a phone gets a code only when chosen (it has one now).
    this.picked.set(new Set(this.unlinked().filter((f) => !f.codeWaiting && !f.noPhone).map((f) => f.id)));
  }

  closeSlips(): void {
    this.slipsAt.set(null);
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
    const chosen = this.unlinked().filter((f) => this.picked().has(f.id));
    if (!chosen.length) return;
    const n = chosen.filter((f) => f.codeWaiting).length;
    if (
      n &&
      !(await this.confirm.ask({
        title: n === 1 ? 'Replace a waiting code?' : `Replace ${n} waiting codes?`,
        detail: `${plural(n, 'family', 'families')} already ${n === 1 ? 'has a code' : 'have codes'} that ${n === 1 ? 'was' : 'were'} not used yet. The new slips replace them; the old ones stop working.`,
        action: 'Make new codes',
        icon: 'alert',
      }))
    )
      return;
    let slips: CodeSlip[] = [];
    const ok = await this.change({ title: 'Making the codes', detail: plural(chosen.length, 'family', 'families'), from: event, errors: 'inline', done: { title: 'Codes ready', detail: 'Print the slips now' } }, async () => {
      slips = (await this.admin.familyCodes(chosen.map((f) => f.id))).slips;
    });
    if (ok) this.slips.set(slips);
  }

  // ---------------------------------------------------------------- inactive
  readonly turning = signal<AdminFamily | null>(null);
  readonly reason = signal('');
  /** How the report counts the children of a family that left: Dropped, Withdrawn or Inactive. */
  readonly word = signal<string>('');
  readonly wordAsked = signal(false);

  turnOff(f: AdminFamily): void {
    this.formError.set('');
    this.reason.set('');
    this.word.set('');
    this.wordAsked.set(false);
    this.turning.set(f);
  }

  readonly offEffects = computed(() => {
    const f = this.turning();
    const word = this.word();
    const kids = f ? here(f) : [];
    const names = joinNames(kids.map((k) => k.name));
    const classes = [...new Set(kids.flatMap((k) => (this.childOf().get(k.id) ? classesNow(this.childOf().get(k.id)!) : [])).map((e) => e.className))];
    return (reason: string, day: string): Effect[] => {
      if (!f) return [];
      const phone = f.activated
        ? 'The phone stays linked, and gets no lessons until the family is active again.'
        : f.codeWaiting
          ? 'The phone code that was not used yet stops working.'
          : '';
      return [
        ...(reason === 'left' && word && day && classes.length ? [{ icon: 'report' as const, text: `The ${monthOf(day)} report of ${f.center} counts ${names} as **${offLabel(STUDENT_OFF, word)}**, with this reason.` }] : []),
        ...(classes.length ? [{ icon: 'board' as const, text: `${names} ${kids.length === 1 ? 'leaves' : 'leave'} ${joinNames(classes)}. The attendance already marked there stays.` }] : []),
        ...(phone ? [{ icon: 'phone' as const, text: phone }] : []),
        { icon: 'shield', text: `${own(firstName(f.parentName))} details, the forms${kids.length ? ` and every record of the ${kids.length === 1 ? 'child' : 'children'}` : ''} stay.` },
        ...(reason === 'mistake' ? [{ icon: 'bin' as const, text: 'With no records, the family can then be deleted for good, in the Inactive list.' }] : []),
      ];
    };
  });

  async makeInactive(f: AdminFamily, input: OffInput, event?: Event): Promise<void> {
    const left = input.reason === 'left' && here(f).length > 0;
    this.wordAsked.set(true);
    if (left && !this.word()) return this.formError.set('Choose how AHA’s monthly report counts the children: Dropped, Withdrawn or Inactive.');
    const ok = await this.change(
      {
        title: `Making ${own(f.parentName)} family inactive`, detail: f.center, from: event,
        done: { title: `${own(f.parentName)} family is inactive`, detail: input.reason === 'moving' ? 'Next: activate the family at the new center' : 'In the Inactive list, with every record' },
      },
      () => this.admin.familyOff(f.id, { ...input, ...(left ? { word: this.word() } : {}) }),
    );
    if (ok) this.turning.set(null);
  }

  async remove(f: AdminFamily, event?: Event): Promise<void> {
    const yes = await this.confirm.ask({
      title: `Delete ${own(f.parentName)} family for good?`,
      detail: `It was added by mistake and has no records.${f.children.length ? ` ${joinNames(f.children.map((k) => k.name))} ${f.children.length === 1 ? 'is' : 'are'} deleted too.` : ''}`,
      warning: 'This cannot be undone.',
      action: 'Delete for good',
    });
    if (yes) await this.change({ title: `Deleting ${own(f.parentName)} family`, from: event, done: { title: 'Family deleted', detail: f.parentName } }, () => this.admin.deleteFamily(f.id));
  }

  /** AHA's consent form, clause 7: the parent may ask AHA to erase the family's information. */
  async erase(f: AdminFamily, event?: Event): Promise<void> {
    const yes = await this.confirm.ask({
      title: `Erase the information of ${own(f.parentName)} family?`,
      detail: 'Only when the parent asked AHA to erase it (consent form, clause 7). The names, phone number, address, schools, notes, photos and recordings are erased, in the trackers too, and the phone is unlinked. Marks, levels and days stay in AHA’s totals, without a name.',
      list: f.children.map((k) => fullName(k)),
      warning: 'This cannot be undone.',
      action: 'Erase for good',
    });
    if (yes) await this.change({ title: 'Erasing the information', detail: f.center, from: event, done: { title: 'Information erased', detail: 'The numbers in AHA’s totals stay' } }, () => this.admin.deleteFamily(f.id, 'parent'));
  }
}

const why = (f: AdminFamily): string => f.inactive?.reason ?? '';
/** The active children. */
const here = (f: AdminFamily): FamilyChild[] => f.children.filter((k) => !k.left);

type PhoneAt = 'Phone linked' | 'Code waiting' | 'No phone' | 'No active code';
const phoneOf = (f: AdminFamily): PhoneAt => (f.activated ? 'Phone linked' : f.noPhone ? 'No phone' : f.codeWaiting ? 'Code waiting' : 'No active code');
const phoneTag = (f: AdminFamily): Tag => {
  const at = phoneOf(f);
  if (at === 'Phone linked') return { tone: 'teal', text: `Linked ${fmtDay(f.activatedAt ? phDay(f.activatedAt) : '')}` };
  if (at === 'Code waiting') return { tone: 'sun', text: `Code waiting · until ${fmtDay(f.codeExpiresAt ? phDay(f.codeExpiresAt) : '')}` };
  return { tone: 'grey', text: at === 'No phone' ? 'No phone · Hub Mode' : at };
};
const kidLine = (k: FamilyChild): Cell[number] => ({ bits: [{ text: k.name }, { text: ` · ${gradeText(k.grade)}`, soft: true }] });
/** The active children, then in grey the ones made inactive on their own. */
const childLines = (f: AdminFamily): Cell => [
  ...(here(f).length ? here(f).map(kidLine) : none('No active child')),
  ...f.children.filter((k) => k.left).map((k) => ({ bits: [{ text: `${k.name} · inactive`, soft: true }] })),
];
const consentCell = (f: AdminFamily): Cell => [
  ...(f.consentSignedOn ? text(`Signed ${fmtDay(f.consentSignedOn)}`) : pill('sun', 'No consent form yet')),
  ...(f.phoneConsent ? [{ bits: [{ text: `Agreed on the phone ${fmtDay(phDay(f.phoneConsent.at))}` }], sub: true }] : []),
];
const NAME = col<AdminFamily>('name', 'Full name', 'Parent', 168, (f) => text(f.parentName), { pin: true, phoneW: 134, sort: (f) => f.parentName });
const PHONE_APP: Filter<AdminFamily> = {
  key: 'app', label: 'Phone app', all: 'All', width: 180,
  options: () => ['Phone linked', 'Code waiting', 'No phone', 'No active code'].map((v) => ({ value: v, label: v })),
  match: (f, v) => phoneOf(f) === v,
};
const CONSENT: Filter<AdminFamily> = {
  key: 'consent', label: 'Consent form', all: 'All', width: 180,
  options: () => ['Signed', 'Not yet'].map((v) => ({ value: v, label: v })),
  match: (f, v) => (v === 'Signed') === !!f.consentSignedOn,
};

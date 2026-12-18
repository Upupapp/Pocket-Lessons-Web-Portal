import { DatePipe, formatDate } from '@angular/common';
import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminService, adminError } from '../../core/admin.service';
import { Confirm } from '../../core/confirm';
import { PHONE_STATE, PhoneCodeItem, PhoneCodesResult, PhoneRequestDetail, PhoneRequestItem } from '../../core/phone-codes';
import { Processing } from '../../core/processing';
import { CodeSlips } from '../../shared/code-slips';
import { FormDialog } from '../../shared/form-dialog';

interface Choice {
  item: PhoneRequestItem;
  on: boolean;
  /** For a child not in Students: '' a new child, else the child in Students with a similar name. */
  sameAs: string;
  parentName: string;
  phone: string;
  noPhone: boolean;
}
const settled = (i: PhoneRequestItem) => i.state === 'linked' || i.state === 'coded';

/**
 * A teacher's request from a tracker for the phone app's codes (18 Dec 2026), on the administrator's dashboard. Each child:
 * on a linked phone or given a code since (done); in Students with a family (a code is made); without a family (their
 * parent is typed: children with the same parent share one family and one code); not in Students yet (added, or the
 * child in Students with a similar name). "Add and make codes" does it in one go and shows the codes once, as slips.
 */
@Component({
  selector: 'pl-phone-request',
  imports: [DatePipe, FormsModule, FormDialog, CodeSlips],
  template: `
    <pl-form-dialog
      #fd
      [title]="result() ? 'Codes ready to print' : 'Phone codes asked for by ' + (detail()?.teacher ?? 'a teacher')"
      [lead]="lead()"
      [wide]="true"
      (closed)="closed.emit()"
    >
      @if (result(); as r) {
        <p class="sum">
          <strong>{{ r.slips.length }} {{ r.slips.length === 1 ? 'code' : 'codes' }} made</strong>{{ r.added ? ' · ' + r.added + (r.added === 1 ? ' child' : ' children') + ' added to Students' : '' }}.
          {{ r.done ? 'The request is answered.' : 'The request stays open for the children still without a code.' }}
        </p>
        @if (r.onPhone.length) { <p class="small">On a linked phone already, no code needed: {{ r.onPhone.join(', ') }}.</p> }
        @if (r.noPhone.length) { <p class="small">No phone, no code made (Hub Mode at the center): {{ r.noPhone.join(', ') }}.</p> }
        @for (p of r.problems; track p.name) { <p class="dlg-error" role="alert">{{ p.name }}: {{ p.why }}</p> }
        @if (r.slips.length) { <pl-code-slips [slips]="r.slips" /> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-primary" (click)="fd.close()">Close</button>
        </div>
      } @else if (detail(); as d) {
        @if (d.note) { <p class="note"><span class="small muted">Note from {{ d.teacher }}</span>{{ d.note }}</p> }
        <form (ngSubmit)="make($event)" novalidate>
          <datalist id="pr-parents">
            @for (n of parentNames(); track n) { <option [value]="n"></option> }
          </datalist>
          <ul class="items">
            @for (c of choices(); track c.item.index) {
              <li [class.off]="!c.on && !isDone(c)">
                <label class="who">
                  @if (!isDone(c)) { <input type="checkbox" [(ngModel)]="c.on" [name]="'on' + c.item.index" /> }
                  <span>
                    <strong>{{ c.item.name }}</strong>
                    <span class="small muted">{{ c.item.sheetName }}</span>
                  </span>
                </label>
                <span class="pill" [class.pill-teal]="isDone(c)" [class.pill-sun]="c.item.state === 'new'" [class.pill-grey]="!isDone(c) && c.item.state !== 'new'">{{ label[c.item.state] }}</span>
                @if (!isDone(c) && c.on) {
                  <div class="what">
                    @if (c.item.similar.length) {
                      <label class="field">
                        <span>Is this a child already in Students?</span>
                        <select class="select" [(ngModel)]="c.sameAs" [name]="'same' + c.item.index">
                          <option value="">No, a new child</option>
                          @for (k of c.item.similar; track k.id) {
                            <option [value]="k.id">Yes: {{ k.name }}{{ k.grade ? ' · Grade ' + k.grade : '' }}{{ k.parentName ? ' · ' + k.parentName : '' }}</option>
                          }
                        </select>
                      </label>
                    }
                    @if (familyOf(c); as f) {
                      <p class="small">
                        Parent: <strong>{{ f }}</strong>.
                        @if (c.item.family?.codeUntil) { A code made earlier works until {{ c.item.family!.codeUntil | date: 'd MMM' }}; a new one replaces it. }
                      </p>
                    } @else {
                      <div class="parent">
                        <label class="field"><span>Parent who holds the phone</span>
                          <input class="input" list="pr-parents" [(ngModel)]="c.parentName" [name]="'pn' + c.item.index" maxlength="120" placeholder="e.g. Lorna Santos" autocomplete="off" />
                        </label>
                        <label class="field"><span>Mobile number <span class="hint">(optional)</span></span>
                          <input class="input" [(ngModel)]="c.phone" [name]="'ph' + c.item.index" maxlength="40" inputmode="tel" placeholder="e.g. 0917 123 4567" autocomplete="off" />
                        </label>
                      </div>
                    }
                    <label class="nophone"><input type="checkbox" [(ngModel)]="c.noPhone" [name]="'np' + c.item.index" /> No phone in the family (no code; Hub Mode at the center)</label>
                  </div>
                }
              </li>
            }
          </ul>
          <p class="small muted hintline">Children with the same parent share one family and one code. Each code works once and for 7 days.</p>
          @if (error()) { <p class="dlg-error" role="alert">{{ error() }}</p> }
          <div class="dlg-actions spread">
            <button type="button" class="btn btn-ghost" (click)="markDone($event)">Mark as done</button>
            <span class="end">
              <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
              <button class="btn btn-primary" type="submit" [disabled]="!chosen().length">Add and make codes ({{ chosen().length }})</button>
            </span>
          </div>
        </form>
      } @else if (loadError()) {
        <p class="dlg-error" role="alert">{{ loadError() }}</p>
      } @else {
        <p class="muted" role="status">Opening the request…</p>
      }
    </pl-form-dialog>
  `,
  styles: `
    .note { display: grid; gap: 2px; margin: 0 0 12px; padding: 10px 12px; border-radius: var(--r-md); background: var(--surface-2, #f9faf8); border: 1px solid var(--line); }
    .items { list-style: none; margin: 0; padding: 0; display: grid; border: 1px solid var(--line); border-radius: var(--r-md); max-height: min(52vh, 520px); overflow: auto; }
    .items li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; align-items: center; padding: 10px 14px; }
    .items li + li { border-top: 1px solid var(--line); }
    .items li.off { opacity: .6; }
    .who { display: flex; align-items: center; gap: 10px; cursor: pointer; }
    .who > span { display: grid; }
    .who input, .nophone input { width: 18px; height: 18px; accent-color: var(--accent); flex: none; }
    .what { grid-column: 1 / -1; display: grid; gap: 8px; padding-left: 28px; }
    .what p { margin: 0; }
    .parent { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 10px; }
    .nophone { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--muted); cursor: pointer; }
    .hintline { margin: 8px 0 0; }
    .sum { margin: 0 0 8px; }
    .spread { justify-content: space-between; }
    .spread .end { display: flex; gap: 10px; flex-wrap: wrap; }
    @media (max-width: 599px) { .parent { grid-template-columns: 1fr; } .what { padding-left: 0; } }
  `,
})
export class PhoneRequestDialog {
  readonly requestId = input.required<string>();
  readonly closed = output<void>();
  /** Codes were made or the request was closed: the dashboard reads its notices again. */
  readonly changed = output<void>();
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  readonly detail = signal<PhoneRequestDetail | null>(null);
  readonly choices = signal<Choice[]>([]);
  readonly result = signal<PhoneCodesResult | null>(null);
  readonly loadError = signal('');
  readonly error = signal('');
  readonly label = PHONE_STATE;

  constructor() {
    queueMicrotask(() => void this.load());
  }

  private async load(): Promise<void> {
    try {
      const d = await this.admin.phoneRequest(this.requestId());
      this.detail.set(d);
      // The children still to do first, each chosen; the ones done after them.
      const list = [...d.items].sort((a, b) => Number(settled(a)) - Number(settled(b)));
      this.choices.set(list.map((item) => ({ item, on: !settled(item), sameAs: '', parentName: '', phone: '', noPhone: false })));
    } catch (e) {
      this.loadError.set(adminError(e));
    }
  }

  lead(): string {
    const d = this.detail();
    if (this.result()) return 'One slip per family. The parent types the code once on their phone.';
    if (!d) return '';
    return `${d.trackerTitle} · ${d.center} · asked ${formatDate(d.requestedAt, 'd MMM', 'en-US')}. A code is for a family (the parent's phone): brothers and sisters share one.`;
  }

  isDone(c: Choice): boolean {
    return settled(c.item);
  }

  /** The parent the child has already: their family's, or the one of the child in Students chosen for the name. */
  familyOf(c: Choice): string | null {
    if (c.item.family) return c.item.family.parentName;
    if (c.sameAs) return c.item.similar.find((k) => k.id === c.sameAs)?.parentName ?? null;
    return null;
  }

  chosen(): Choice[] {
    return this.choices().filter((c) => c.on && !this.isDone(c));
  }

  /** The parents' names typed so far, so a brother or sister is given the same one with a click. */
  parentNames(): string[] {
    return [...new Set(this.choices().map((c) => c.parentName.trim()).filter(Boolean))];
  }

  async make(event: Event): Promise<void> {
    const list = this.chosen();
    const missing = list.filter((c) => !this.familyOf(c) && !c.parentName.trim());
    if (missing.length) {
      this.error.set(`Enter the parent's name for ${missing.map((c) => c.item.name).join(', ')}.`);
      return;
    }
    this.error.set('');
    const items: PhoneCodeItem[] = list.map((c) => ({
      index: c.item.index,
      ...(c.sameAs ? { sameAs: c.sameAs } : {}),
      ...(this.familyOf(c) ? {} : { parentName: c.parentName.trim(), phone: c.phone.trim() }),
      ...(c.noPhone ? { noPhone: true } : {}),
    }));
    let out: PhoneCodesResult | null = null;
    const res = await this.processing.run({
      title: 'Making the codes',
      detail: `${list.length} ${list.length === 1 ? 'child' : 'children'}`,
      from: event,
      run: async () => {
        out = await this.admin.makePhoneCodes(this.requestId(), items);
      },
      done: () => ({ title: 'Codes made', detail: 'Print the slips now: the codes cannot be shown again', quiet: true }),
      errors: 'inline',
      errorText: adminError,
    });
    if (!res.ok) {
      this.error.set(res.error);
      return;
    }
    this.result.set(out);
    this.changed.emit();
  }

  async markDone(event: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Mark this request as done?',
      detail: 'It leaves your dashboard and the teacher’s tracker. Children without a code get none; the teacher can ask again.',
      action: 'Mark as done',
      tone: 'go',
      icon: 'check',
    });
    if (!ok) return;
    const res = await this.processing.run({
      title: 'Closing the request',
      from: event,
      run: () => this.admin.closePhoneRequest(this.requestId()),
      done: { title: 'Request marked as done' },
      errorText: adminError,
    });
    if (res.ok) {
      this.changed.emit();
      this.closed.emit();
    }
  }
}

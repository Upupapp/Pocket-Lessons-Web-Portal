import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, OnDestroy, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api } from '../../core/api';
import { Confirm } from '../../core/confirm';
import { PHONE_STATE, PhoneState, TrackerPhones } from '../../core/phone-codes';
import { Processing } from '../../core/processing';
import { FormDialog } from '../../shared/form-dialog';

type Askable = TrackerPhones['askable'][number];
const keyOf = (a: Pick<Askable, 'sheet' | 'sur' | 'first' | 'mi'>) => `${a.sheet}|${a.sur}|${a.first}|${a.mi}`;
/** Children who need the administrator: not in Students, no parent, or no code. A code made and not used yet is asked for again only on purpose. */
const NEEDS: PhoneState[] = ['new', 'parent', 'code'];

/**
 * The tracker's children and the phone app (18 Dec 2026). A bar over the sheet says how many children on the tracker do
 * not have the app yet, and "Ask the administrator for codes" sends the chosen ones in one request. The administrator
 * adds the children not in Students yet and makes one 6-digit code per family, printed as slips. Shown only when there
 * is something to do or a request is open.
 */
@Component({
  selector: 'pl-phone-ask',
  imports: [DatePipe, FormsModule, FormDialog],
  template: `
    @if (info(); as p) {
      @if (need().length || p.requests.length || unused().length) {
        <div class="bar" role="region" aria-label="Phone app for this tracker's children">
          <span class="ic" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2.2" /><path d="M11 18.5h2" /></svg>
          </span>
          <p>
            @if (latest(); as r) {
              <strong>Asked the administrator on {{ r.requestedAt | date: 'd MMM' }} for codes for {{ r.children }} {{ r.children === 1 ? 'child' : 'children' }}</strong>
              <span class="muted"> · {{ r.done }} of {{ r.children }} done{{ p.requests.length > 1 ? ' · ' + (p.requests.length - 1) + ' more ' + (p.requests.length === 2 ? 'request' : 'requests') + ' open' : '' }}.</span>
              @if (need().length) { <span> {{ need().length }} more {{ need().length === 1 ? 'child does' : 'children do' }} not have the phone app yet.</span> }
            } @else if (need().length) {
              <strong>{{ need().length }} {{ need().length === 1 ? 'child' : 'children' }} on this tracker {{ need().length === 1 ? 'does' : 'do' }} not have the phone app yet.</strong>
              <span class="muted"> {{ p.linked }} of {{ p.total }} {{ p.linked === 1 ? 'has' : 'have' }} it.</span>
            } @else {
              <strong>{{ unused().length }} {{ unused().length === 1 ? 'child has a code' : 'children have codes' }} that {{ unused().length === 1 ? 'is' : 'are' }} not used yet.</strong>
              <span class="muted"> A lost slip? Ask for a new code.</span>
            }
          </p>
          <span class="acts">
            @if (need().length || (!p.requests.length && unused().length)) {
              <button type="button" class="btn btn-primary btn-sm" (click)="openAsk()">{{ need().length ? 'Ask the administrator for codes' : 'Ask for new codes' }}</button>
            }
            @if (latest(); as r) {
              @if (r.canTakeBack) { <button type="button" class="btn btn-ghost btn-sm" (click)="takeBack(r.id, $event)">Take back request</button> }
            }
          </span>
        </div>
      }
    }

    @if (asking() && info(); as p) {
      <pl-form-dialog
        #fd
        title="Ask the administrator for phone codes"
        lead="The administrator adds the children who are not in Students yet and makes one 6-digit code for each family. The codes come as slips to give the parents."
        [wide]="true"
        (closed)="asking.set(false)"
      >
        <form (ngSubmit)="send($event)" novalidate>
          @if (unused().length || phoneless().length) {
            <p class="hint lost">
              @if (unused().length) { Children marked <strong>Code made · not used yet</strong> have a slip already. Tick them only when the slip was lost: a new code stops the old one. }
              @if (phoneless().length) { <strong>No phone · Hub Mode</strong> means the family has no phone. Tick them only when the family has one now. }
            </p>
          }
          <div class="pick-head">
            <span class="small muted">{{ picked().size }} of {{ p.askable.length }} chosen</span>
            <span class="links">
              <button type="button" class="link-btn" (click)="pickAll(true)">Choose all</button>
              <button type="button" class="link-btn" (click)="pickAll(false)">Choose none</button>
            </span>
          </div>
          <div class="list">
            @for (g of groups(); track g.sheet) {
              <fieldset>
                <legend>{{ g.sheetName }}</legend>
                @for (a of g.rows; track key(a)) {
                  <label class="row">
                    <input type="checkbox" [checked]="picked().has(key(a))" (change)="toggle(a)" />
                    <span class="nm">{{ a.sur ? a.sur + ', ' : '' }}{{ a.first }}{{ a.mi ? ' ' + a.mi.replace('.', '') + '.' : '' }}</span>
                    <span class="pill" [class.pill-sun]="a.state === 'new'" [class.pill-grey]="a.state !== 'new'">{{ label[a.state] }}</span>
                  </label>
                }
              </fieldset>
            }
          </div>
          <label class="field note">
            <span>A note for the administrator <span class="hint">(optional)</span></span>
            <textarea class="input" name="note" rows="2" maxlength="300" [(ngModel)]="note" placeholder="e.g. New enrollees, Grade 3"></textarea>
          </label>
          @if (error()) { <p class="dlg-error" role="alert">{{ error() }}</p> }
          <div class="dlg-actions">
            <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
            <button class="btn btn-primary" type="submit" [disabled]="!picked().size">Send to the administrator ({{ picked().size }})</button>
          </div>
        </form>
      </pl-form-dialog>
    }
  `,
  styles: `
    :host { display: block; }
    .bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; min-height: 48px; box-sizing: border-box; padding: 7px 20px;
      background: var(--white); border-bottom: 1px solid var(--line); font-size: 14px;
    }
    .ic { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; flex: none; background: var(--accent-tint); color: var(--accent); }
    .ic svg * { fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .bar p { flex: 1 1 240px; margin: 0; }
    .lost { margin: 0 0 10px; }
    .acts { display: flex; flex-wrap: wrap; gap: 8px; }
    .pick-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px; }
    .links { display: flex; gap: 14px; }
    .link-btn { border: 0; background: none; padding: 0; font: 700 14px var(--font); color: var(--accent); cursor: pointer; }
    .link-btn:hover { text-decoration: underline; }
    .list { max-height: min(46vh, 420px); overflow: auto; border: 1px solid var(--line); border-radius: var(--r-md); padding: 4px 12px; }
    fieldset { border: 0; margin: 0; padding: 8px 0 4px; }
    fieldset + fieldset { border-top: 1px solid var(--line); }
    legend { padding: 0; font-weight: 700; font-size: 13px; color: var(--muted); }
    .row { display: flex; align-items: center; gap: 10px; padding: 7px 0; cursor: pointer; }
    .row input { width: 18px; height: 18px; accent-color: var(--accent); flex: none; }
    .nm { flex: 1; font-weight: 600; }
    .note { margin-top: 14px; }
    textarea { resize: vertical; }
  `,
})
export class PhoneAsk implements OnDestroy {
  /** The tracker open on the page. */
  readonly trackerId = input.required<string>();
  /** Goes up after each save of the sheet: the names may have changed, so the list is read again (a moment later). */
  readonly saved = input(0);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  readonly info = signal<TrackerPhones | null>(null);
  readonly asking = signal(false);
  readonly picked = signal<ReadonlySet<string>>(new Set());
  readonly error = signal('');
  readonly label = PHONE_STATE;
  readonly key = keyOf;
  note = '';
  private timer?: ReturnType<typeof setTimeout>;

  readonly need = computed(() => (this.info()?.askable ?? []).filter((a) => NEEDS.includes(a.state)));
  readonly unused = computed(() => (this.info()?.askable ?? []).filter((a) => a.state === 'waiting'));
  /** Families without a phone (the administrator said so): listed, never ticked first. */
  readonly phoneless = computed(() => (this.info()?.askable ?? []).filter((a) => a.state === 'nophone'));
  readonly latest = computed(() => this.info()?.requests.at(-1) ?? null);
  /** The pop-up's names by class sheet: the ones who need the administrator first, then codes not used yet. */
  readonly groups = computed(() => {
    const out: { sheet: string; sheetName: string; rows: Askable[] }[] = [];
    const list = [...(this.info()?.askable ?? [])].sort((a, b) => Number(a.state === 'waiting') - Number(b.state === 'waiting'));
    for (const a of list) {
      let g = out.find((x) => x.sheet === a.sheet);
      if (!g) out.push((g = { sheet: a.sheet, sheetName: a.sheetName, rows: [] }));
      g.rows.push(a);
    }
    return out;
  });

  constructor() {
    // A new tracker: read at once. A save: read a moment after the typing stops.
    effect(() => {
      const id = this.trackerId();
      untracked(() => {
        this.info.set(null);
        void this.load(id);
      });
    });
    effect(() => {
      if (!this.saved()) return;
      untracked(() => {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.load(this.trackerId()), 2500);
      });
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }

  private async load(id: string): Promise<void> {
    try {
      const p = await api.get<TrackerPhones>(`/trackers/${id}/phones`);
      if (id === this.trackerId()) this.info.set(p);
    } catch {
      /* without the server the bar stays away; the tracker works as before */
    }
  }

  openAsk(): void {
    const list = this.info()?.askable ?? [];
    // Children who have a slip already are never ticked first: a new code would stop the slip the parent holds.
    this.picked.set(new Set(list.filter((a) => NEEDS.includes(a.state)).map(keyOf)));
    this.note = '';
    this.error.set('');
    this.asking.set(true);
  }

  toggle(a: Askable): void {
    const next = new Set(this.picked());
    if (!next.delete(keyOf(a))) next.add(keyOf(a));
    this.picked.set(next);
  }

  pickAll(on: boolean): void {
    this.picked.set(new Set(on ? (this.info()?.askable ?? []).map(keyOf) : []));
  }

  async send(event: Event): Promise<void> {
    const chosen = (this.info()?.askable ?? []).filter((a) => this.picked().has(keyOf(a)));
    if (!chosen.length) return;
    const n = chosen.length;
    let result: TrackerPhones | null = null;
    const res = await this.processing.run({
      title: 'Sending to the administrator',
      detail: `${n} ${n === 1 ? 'child' : 'children'}`,
      from: event,
      run: async () => {
        result = await api.post<TrackerPhones>(`/trackers/${this.trackerId()}/phones`, {
          names: chosen.map(({ sheet, sur, first, mi }) => ({ sheet, sur, first, mi })),
          note: this.note.trim(),
        });
      },
      done: { title: 'Sent to the administrator', detail: `Codes for ${n} ${n === 1 ? 'child' : 'children'} · the administrator sees it on their dashboard` },
      errors: 'inline',
    });
    if (!res.ok) {
      this.error.set(res.error);
      return;
    }
    if (result) this.info.set(result);
    this.asking.set(false);
  }

  async takeBack(id: string, event: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Take back this request?',
      detail: 'The administrator will no longer see it. You can ask again later.',
      action: 'Take back request',
      icon: 'alert',
    });
    if (!ok) return;
    await this.processing.run({
      title: 'Taking back the request',
      from: event,
      run: () => api.delete(`/phone-requests/${id}`),
      done: { title: 'Request taken back' },
    });
    await this.load(this.trackerId());
  }
}

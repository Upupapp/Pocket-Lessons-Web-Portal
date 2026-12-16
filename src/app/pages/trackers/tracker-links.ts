import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { api, ApiError, OFFLINE_MESSAGE } from '../../core/api';
import { FormDialog } from '../../shared/form-dialog';

interface Candidate {
  id: string;
  name: string;
  grade: number;
  left: boolean;
  classes: string[];
}
interface LinkRow {
  index: number;
  sur: string;
  first: string;
  name: string;
  dropped: boolean;
  /** How the row left the class: dropped, withdrawn or inactive (Plan 13, step 17). */
  out?: 'dropped' | 'withdrawn' | 'inactive' | null;
  lid: string | null;
  match: 'exact' | 'several' | 'close' | 'none';
  candidates: Candidate[];
}
interface LinkSheet {
  key: string;
  name: string;
  teacher: string;
  classId: string | null;
  suggestedClassId: string | null;
  rows: LinkRow[];
}
interface Links {
  classes: { id: string; name: string; program: string; schoolYear: string | null }[];
  sheets: LinkSheet[];
}

/**
 * "Link to classes" (Plan 02, step 4): each class sheet of a tracker becomes a class in Pocket Lessons, and each row a
 * child. Rows with the same name as a child are matched. Any other row is the review step's: it stays "not in Students
 * yet" until someone picks the child, or picks "A new child" on purpose. Children come from AHA's Centralized Database
 * (the administrator's import, Q20), so a list never makes children by itself. Once linked, the sheet lists every child
 * enrolled in the class, "+ Add achiever" enrols the child, Dropped ends their enrollment, and every teacher of the class
 * opens the tracker.
 */
@Component({
  selector: 'pl-tracker-links',
  imports: [FormsModule, FormDialog],
  template: `
    <pl-form-dialog #fd title="Link to classes" [wide]="true" lead="Each class sheet becomes a class in Pocket Lessons, and each row a child already in Students. A name that matches no child stays “not in Students yet” until you choose. Every teacher of the class then opens this tracker." (closed)="closed.emit()">
      @if (!data()) {
        <p class="small muted" role="status">{{ error() || 'Reading the tracker…' }}</p>
      } @else {
        @for (s of data()!.sheets; track s.key) {
          <section class="sheet">
            <div class="sheet-head">
              <div><strong>{{ s.name }}</strong>@if (s.teacher) { <span class="small muted"> · {{ s.teacher }}</span> }</div>
              <label class="field"><span>Class in Pocket Lessons</span>
                <select class="select" [name]="'c' + s.key" [ngModel]="pick()[s.key]" (ngModelChange)="setClass(s.key, $event)">
                  <option value="">Not linked</option>
                  @for (c of data()!.classes; track c.id) { <option [value]="c.id">{{ c.name }} · {{ c.program }}</option> }
                </select>
              </label>
            </div>
            @if (pick()[s.key]) {
              <p class="small muted">{{ tally(s) }}</p>
              <div class="rows">
                @for (r of s.rows; track r.index) {
                  <div class="row" [class.need]="needs(s, r)">
                    <span class="nm">{{ r.index + 1 }}. {{ r.name }}@if (r.dropped) { <span class="tag">{{ r.out === 'withdrawn' ? 'Withdrawn' : r.out === 'inactive' ? 'Inactive' : 'Dropped' }}</span> }</span>
                    <select class="select" [name]="'r' + s.key + r.index" [ngModel]="rowPick()[s.key + '|' + r.index] ?? ''" (ngModelChange)="setRow(s.key, r.index, $event)" [attr.aria-label]="'Child for ' + r.name">
                      <option value="">{{ autoLabel(r) }}</option>
                      @for (c of r.candidates; track c.id) {
                        @if (c.id !== r.lid) { <option [value]="c.id">{{ c.name }}{{ c.classes.length ? ' · ' + c.classes.join(', ') : '' }}{{ c.left ? ' · left' : '' }}</option> }
                      }
                      <option value="new">A new child (not in Students yet)</option>
                    </select>
                  </div>
                }
              </div>
            }
          </section>
        }
        @if (error()) { <p class="dlg-error" role="alert">{{ error() }}</p> }
      }
      <div class="dlg-actions">
        <button type="button" class="btn btn-ghost" (click)="fd.close()">Cancel</button>
        <button type="button" class="btn btn-primary" (click)="save()" [disabled]="busy() || !data()">{{ busy() ? 'Saving…' : 'Save links' }}</button>
      </div>
    </pl-form-dialog>
  `,
  styles: `
    .sheet { border: 1px solid var(--line); border-radius: 12px; padding: 12px; margin-bottom: 12px; }
    .sheet-head { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: end; justify-content: space-between; margin-bottom: 6px; }
    .sheet-head .field { min-width: 240px; }
    .rows { display: grid; gap: 6px; max-height: 300px; overflow-y: auto; overscroll-behavior: contain; }
    .row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 10px; align-items: center; padding: 4px 6px; border-radius: 8px; }
    .row.need { background: var(--sun-soft, #fff6dc); }
    .nm { overflow-wrap: anywhere; }
    .tag { margin-left: 6px; font-size: 12px; padding: 1px 6px; border-radius: 6px; background: var(--bg, #f1f3f1); }
    @media (max-width: 560px) { .row { grid-template-columns: 1fr; } }
  `,
})
export class TrackerLinks {
  readonly trackerId = input.required<string>();
  readonly closed = output<void>();
  readonly saved = output<void>();
  readonly data = signal<Links | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  /** The class chosen for each sheet, and the child chosen for a row ("" = automatic). */
  readonly pick = signal<Record<string, string>>({});
  readonly rowPick = signal<Record<string, string>>({});
  readonly anyLinked = computed(() => Object.values(this.pick()).some(Boolean));

  constructor() {
    queueMicrotask(() => void this.load());
  }

  private async load(): Promise<void> {
    try {
      const d = await api.get<Links>(`/trackers/${this.trackerId()}/links`);
      this.data.set(d);
      this.pick.set(Object.fromEntries(d.sheets.map((s) => [s.key, s.classId ?? s.suggestedClassId ?? ''])));
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  setClass(key: string, id: string): void {
    this.pick.update((p) => ({ ...p, [key]: id }));
  }

  setRow(key: string, index: number, v: string): void {
    this.rowPick.update((p) => ({ ...p, [`${key}|${index}`]: v }));
  }

  /** What happens to a row left on "automatic". */
  autoLabel(r: LinkRow): string {
    if (r.lid) return `Linked: ${r.candidates.find((c) => c.id === r.lid)?.name ?? r.name}`;
    if (r.match === 'exact') return `Same name: ${r.candidates[0]?.name ?? r.name}`;
    if (r.match === 'several') return 'Two or more children have this name: choose one';
    return r.match === 'close' ? 'Not in Students yet: choose a child below, or leave it' : 'Not in Students yet (left unlinked)';
  }

  needs(s: LinkSheet, r: LinkRow): boolean {
    return !r.lid && r.match === 'several' && !this.rowPick()[`${s.key}|${r.index}`];
  }

  tally(s: LinkSheet): string {
    const linked = s.rows.filter((r) => r.lid).length;
    const same = s.rows.filter((r) => !r.lid && r.match === 'exact').length;
    const choose = s.rows.filter((r) => this.needs(s, r)).length;
    const picked = (r: LinkRow) => this.rowPick()[`${s.key}|${r.index}`];
    const fresh = s.rows.filter((r) => picked(r) === 'new').length;
    const waiting = s.rows.filter((r) => !r.lid && (r.match === 'none' || r.match === 'close') && !picked(r)).length;
    return [
      linked && `${linked} linked`,
      same && `${same} matched by name`,
      fresh && `${fresh} new ${fresh === 1 ? 'child' : 'children'}`,
      waiting && `${waiting} not in Students yet`,
      choose && `${choose} to choose (highlighted)`,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  async save(): Promise<void> {
    const d = this.data();
    if (!d) return;
    // Each chosen row's name goes along: the list may have changed places since (Plan 14, step 4).
    const sheets: Record<string, { classId: string | null; rows: Record<string, string | null>; names: Record<string, { sur: string; first: string }> }> = {};
    for (const s of d.sheets) {
      const classId = this.pick()[s.key] || null;
      const rows: Record<string, string | null> = {};
      const names: Record<string, { sur: string; first: string }> = {};
      if (classId)
        for (const r of s.rows) {
          const v = this.rowPick()[`${s.key}|${r.index}`];
          if (!v) continue;
          rows[String(r.index)] = v;
          names[String(r.index)] = { sur: r.sur, first: r.first };
        }
      sheets[s.key] = { classId, rows, names };
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await api.put(`/trackers/${this.trackerId()}/links`, { sheets });
      this.saved.emit();
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      this.busy.set(false);
    }
  }
}

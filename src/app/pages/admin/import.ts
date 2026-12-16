import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminCenter, DatabaseState, ImportPreviewRow, ImportResult } from '../../core/admin-models';
import { AdminService, adminError } from '../../core/admin.service';
import { Confirm } from '../../core/confirm';
import { IMPORT_FIELDS, ImportField, guessColumns, headingRow, learnersSheet, readLearners } from '../../core/database-import';
import { Processing } from '../../core/processing';
import { ReadSheet, readWorkbook } from '../../core/xlsx-read';
import { DatabaseStateTag } from '../../shared/database-state';

type Show = 'all' | 'ready' | 'check' | 'out';
/** Rows on the page at once: a center's list has up to a few thousand. */
const PAGE = 200;
const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/**
 * Import learners from AHA's Centralized Database (Plan 02, AHA's answer to Q20; Plan 14, steps 12 and 14). The
 * administrator uploads a center's Excel export; it is read in this browser (core/database-import.ts). They check which
 * column is which, then the server previews what each row becomes: a new child, one already in Students (no second one is
 * made), or a similar name, where they choose. Nothing is saved until they confirm.
 * Try it on the test database first; the real one only with the go-ahead.
 */
@Component({
  selector: 'pl-admin-import',
  imports: [FormsModule, RouterLink, DatabaseStateTag],
  template: `
    <div class="page-head">
      <div>
        <h1>Import learners</h1>
        <p>From AHA's Centralized Database: upload a center's Excel export, check the columns and the preview, then confirm. Nothing is saved before you confirm.</p>
      </div>
      <a class="btn btn-ghost" routerLink="/admin/students">Students</a>
    </div>

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    @if (state(); as s) {
      @if (s.lists.length) {
        <section class="card step" aria-label="AHA's Centralized Databases">
          <h2>AHA's Centralized Databases</h2>
          <p class="small muted">The names teachers type in a tracker are checked against the lists that are loaded here.</p>
          <ul class="lists">
            @for (l of s.lists; track l.key) {
              <li [class.off]="l.state === 'unbuilt'"><strong>{{ l.name }}</strong><pl-database-state [of]="l" /></li>
            }
          </ul>
          @if (s.others.length) { <p class="small muted">AHA keeps no list for {{ otherNames() }}. Names there are checked against the children in Students.</p> }
        </section>
      }
    }

    <section class="card step">
      <h2><span class="num">1</span> Choose the file</h2>
      <p class="small muted">An Excel file (.xlsx) or .csv. It is read on this computer; only the rows you confirm are sent.</p>
      <label class="btn btn-ghost file">
        <input type="file" accept=".xlsx,.csv" (change)="pick($event)" />
        {{ fileName() || 'Choose a file…' }}
      </label>
      @if (sheets().length > 1) {
        <label class="field narrow"><span>Sheet with the learners</span>
          <select class="select" [ngModel]="sheetIx()" (ngModelChange)="useSheet($event)" name="sh">
            @for (s of sheets(); track $index; let i = $index) { <option [ngValue]="i">{{ s.name }} · {{ s.rows.length }} rows</option> }
          </select>
        </label>
      }
    </section>

    @if (headers().length) {
      <section class="card step">
        <h2><span class="num">2</span> Which column is which</h2>
        <p class="small muted">Guessed from the headings in row {{ headerRow() + 1 }}. Change any that are wrong; leave out what the file does not have.</p>
        <div class="map">
          @for (f of fields; track f.key) {
            <label class="field"><span>{{ f.label }}</span>
              <select class="select" [ngModel]="map()[f.key]" (ngModelChange)="setMap(f.key, $event)" [name]="'m' + f.key">
                <option [ngValue]="-1">Not in the file</option>
                @for (h of headers(); track $index; let i = $index) { <option [ngValue]="i">{{ h.trim() || 'Column ' + (i + 1) + ' (no heading)' }}</option> }
              </select>
            </label>
          }
        </div>
        <label class="field narrow"><span>Center for rows with no center (optional)</span>
          <select class="select" [(ngModel)]="centerId" name="dc">
            <option value="">None</option>
            @for (c of centers(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
          </select>
        </label>
        @if (map().section < 0) {
          <p class="small muted">This file has no sections, so no classes are made: the children join a class in a tracker (“Link to classes”) or in Students.</p>
        }
        <p class="small">{{ rows().length }} learner rows found.@if (rows().length) { First: {{ sample() }} }</p>
        <button type="button" class="btn btn-primary" (click)="check($event)" [disabled]="busy() || !rows().length">Check the rows</button>
      </section>
    }

    @if (preview().length) {
      <section class="card step adm-table">
        <h2 class="pad"><span class="num">3</span> Preview</h2>
        <p class="small muted pad">Untick any row you do not want. A child who is already in Students is not made twice; where a name is similar, choose who it is.</p>
        <div class="show pad" role="group" aria-label="Which rows to show">
          @for (f of filters(); track f.key) {
            <button type="button" [class.on]="show() === f.key" [attr.aria-pressed]="show() === f.key" (click)="showRows(f.key)">{{ f.label }} <b>{{ f.n }}</b></button>
          }
        </div>
        <table class="table stack-md">
          <thead><tr><th></th><th>Row</th><th>Child</th><th>Center</th><th>Membership status</th><th class="hide-xs">Program</th><th class="hide-xs">Parent or guardian</th><th>Notes</th></tr></thead>
          <tbody>
            @for (i of visible(); track i) {
              @let p = preview()[i];
              <tr [class.bad]="p.problems.length" [class.dim]="!p.problems.length && skip()[i]">
                <td><input type="checkbox" [checked]="!p.problems.length && !skip()[i]" [disabled]="!!p.problems.length" (change)="toggle(i)" [attr.aria-label]="'Bring in ' + p.name" /></td>
                <td class="small" data-label="Row">{{ p.sheetRow }}</td>
                <td><strong>{{ p.name }}</strong></td>
                <td class="small" data-label="Center">{{ p.center || '—' }}</td>
                <td class="small" data-label="Status">{{ p.status || '—' }}</td>
                <td class="small hide-xs" data-label="Program">{{ p.program || '—' }}{{ p.section && p.section !== p.program ? ' · ' + p.section : '' }}@if (p.classId) { <span class="tag">class found</span> }</td>
                <td class="small hide-xs" data-label="Parent">{{ p.parentName || '—' }}</td>
                <td class="small" [attr.data-label]="p.problems.length || p.similar.length || p.notes.length ? 'Notes' : null">
                  @for (m of p.problems; track m) { <span class="prob">{{ m }}</span> }
                  @if (p.similar.length && !p.problems.length) {
                    <label class="who"><span>A similar name is in Students. This child is</span>
                      <select class="select" [ngModel]="choice()[i] ?? ''" (ngModelChange)="choose(i, $event)" [name]="'w' + i">
                        <option value="" disabled>Choose…</option>
                        @for (k of p.similar; track k.id) { <option [value]="k.id">the same as {{ k.name }}{{ k.grade ? ' (Grade ' + k.grade + ')' : '' }}</option> }
                        <option value="new">a new child</option>
                      </select>
                    </label>
                  }
                  @for (m of p.notes; track m) { <span class="note" [class.dup]="p.sameAsRow && m.startsWith('Same name')">{{ m }}</span> }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="8" class="muted">No rows here.</td></tr>
            }
          </tbody>
        </table>
        <div class="pad actions">
          @if (listed().length > visible().length) {
            <button type="button" class="btn btn-ghost more" (click)="most.set(most() + 200)">Show 200 more of {{ listed().length }}</button>
          }
          <button type="button" class="btn btn-primary" (click)="commit($event)" [disabled]="busy() || !chosen()">Bring in {{ chosen() }} {{ chosen() === 1 ? 'row' : 'rows' }}</button>
        </div>
      </section>
    }

    @if (result(); as r) {
      <section class="card step done" role="status">
        <h2>Done</h2>
        <p>{{ summary(r) }}</p>
        <a class="btn btn-ghost" routerLink="/admin/students">See the students</a>
      </section>
    }
  `,
  styles: `
    .step { padding: 16px; margin-bottom: 16px; }
    .step.adm-table { padding: 0; }
    .step > .small { margin-top: 8px; }
    .step > h2 + .small { margin-top: 0; }
    .pad { padding: 0 16px; }
    h2.pad { padding-top: 16px; }
    h2 { margin: 0 0 6px; font-size: 18px; display: flex; align-items: center; gap: 10px; }
    .num { width: 26px; height: 26px; border-radius: 50%; display: inline-grid; place-items: center; background: var(--accent-tint); color: var(--accent); font-size: 14px; }
    .lists { list-style: none; margin: 12px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(230px, 100%), 1fr)); gap: 10px; }
    .lists li { display: grid; gap: 8px; align-content: start; padding: 12px 14px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--surface-2); }
    .lists li.off strong { color: var(--muted); }
    .file { position: relative; margin: 10px 0; }
    .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
    .narrow { max-width: 360px; margin-top: 8px; }
    .map { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px 14px; margin: 10px 0; }
    .step > .btn-primary { margin-top: 12px; }
    .show { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0 6px; }
    .show button { min-height: 36px; padding: 0 14px; border: 1px solid var(--line-strong); border-radius: 999px; background: var(--surface); color: var(--ink-2); font: 600 14px var(--font); cursor: pointer; }
    .show button.on { background: var(--accent-tint); border-color: var(--accent); color: var(--accent); }
    .show b { margin-left: 4px; font-variant-numeric: tabular-nums; }
    .prob { display: block; color: var(--bad); font-weight: 600; }
    .note { display: block; color: var(--muted); }
    .note.dup { color: var(--warn); font-weight: 600; }
    .who { display: grid; gap: 4px; max-width: 320px; }
    .who span { color: var(--warn); font-weight: 600; }
    .who .select { min-height: 38px; padding: 6px 10px; font-size: 14px; }
    .tag { margin-left: 6px; font-size: 12px; padding: 1px 6px; border-radius: 6px; background: var(--accent-tint); }
    .table tbody tr.bad, tr.bad td { background: var(--bad-bg); }
    .table tbody td:last-child:not(:first-child) { margin-left: 0; }
    tr.dim td:not(:last-child) { opacity: .6; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; padding: 12px 16px 16px; }
    .more { margin-right: auto; }
    .done { border-left: 4px solid var(--accent); display: grid; gap: 10px; justify-items: start; }
    @media (pointer: coarse) { .show button, .who .select { min-height: 44px; } }
  `,
})
export class AdminImportPage {
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  readonly fields = IMPORT_FIELDS;
  readonly centers = signal<AdminCenter[]>([]);
  readonly state = signal<DatabaseState | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly fileName = signal('');
  readonly sheets = signal<ReadSheet[]>([]);
  readonly sheetIx = signal(0);
  readonly headerRow = signal(0);
  readonly headers = signal<string[]>([]);
  readonly map = signal<Record<ImportField, number>>(guessColumns([]));
  readonly preview = signal<ImportPreviewRow[]>([]);
  /** Rows left out: unticked, or with a similar name that nobody has chosen for yet. */
  readonly skip = signal<boolean[]>([]);
  /** Who a row with a similar name is: "new", or the child's id. */
  readonly choice = signal<Record<number, string>>({});
  readonly show = signal<Show>('all');
  readonly most = signal(PAGE);
  readonly result = signal<ImportResult | null>(null);
  centerId = '';

  readonly otherNames = computed(() => new Intl.ListFormat('en').format((this.state()?.others ?? []).map((c) => c.name)));
  /** The learners' rows, read with the chosen columns. */
  readonly rows = computed(() => {
    const sheet = this.sheets()[this.sheetIx()];
    return sheet ? readLearners(sheet.rows, this.headerRow(), this.map()) : [];
  });
  readonly sample = computed(() => {
    const r = this.rows()[0];
    return r ? [r.surname && `${r.surname},`, r.firstName, r.middleInitial && `${r.middleInitial}.`].filter(Boolean).join(' ') + (r.center ? ` · ${r.center}` : '') : '';
  });

  private readonly kinds = computed(() => this.preview().map((p): Show => (p.problems.length ? 'out' : p.similar.length || p.sameAsRow ? 'check' : 'ready')));
  readonly filters = computed(() => {
    const n = (k: Show) => this.kinds().filter((x) => x === k).length;
    return [
      { key: 'all' as Show, label: 'All', n: this.kinds().length },
      { key: 'ready' as Show, label: 'Ready', n: n('ready') },
      { key: 'check' as Show, label: 'To check', n: n('check') },
      { key: 'out' as Show, label: 'Left out', n: n('out') },
    ];
  });
  /** The rows of the chosen filter, by their place in the preview, and the ones on the page. */
  readonly listed = computed(() => this.kinds().flatMap((k, i) => (this.show() === 'all' || this.show() === k ? [i] : [])));
  readonly visible = computed(() => this.listed().slice(0, this.most()));
  readonly chosen = computed(() => this.preview().filter((p, i) => !p.problems.length && !this.skip()[i]).length);

  constructor() {
    Promise.all([this.admin.centers(), this.admin.databaseState()]).then(
      ([c, s]) => {
        this.centers.set(c);
        this.state.set(s);
      },
      (e) => this.error.set(adminError(e)),
    );
  }

  async pick(ev: Event): Promise<void> {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.error.set('');
    this.preview.set([]);
    this.result.set(null);
    try {
      const sheets = await readWorkbook(file);
      if (!sheets.length) throw new Error('No sheets were found in this file.');
      this.fileName.set(file.name);
      this.sheets.set(sheets);
      this.useSheet(learnersSheet(sheets));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'This file could not be read.');
    }
  }

  useSheet(i: number): void {
    this.sheetIx.set(i);
    this.preview.set([]);
    const rows = this.sheets()[i]?.rows ?? [];
    const at = Math.max(0, headingRow(rows));
    this.headerRow.set(at);
    this.headers.set(rows[at] ?? []);
    this.map.set(guessColumns(rows[at] ?? []));
  }

  setMap(key: ImportField, ix: number): void {
    this.map.update((m) => ({ ...m, [key]: ix }));
    this.preview.set([]);
  }

  showRows(which: Show): void {
    this.show.set(which);
    this.most.set(PAGE);
  }

  private leaveOut(i: number, out: boolean): void {
    this.skip.update((s) => s.map((v, k) => (k === i ? out : v)));
  }

  toggle(i: number): void {
    const on = this.skip()[i];
    // Ticking a row with a similar name, with nothing chosen: a new child.
    if (on && this.preview()[i].similar.length && !this.choice()[i]) this.choice.update((c) => ({ ...c, [i]: 'new' }));
    this.leaveOut(i, !on);
  }

  choose(i: number, who: string): void {
    this.choice.update((c) => ({ ...c, [i]: who }));
    this.leaveOut(i, false);
  }

  async check(event?: Event): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    const r = await this.processing.run({
      title: 'Checking the rows',
      detail: count(this.rows().length, 'learner', 'learners'),
      from: event,
      errorText: adminError,
      run: async () => {
        const p = await this.admin.importPreview(this.rows(), this.centerId || undefined);
        this.choice.set({});
        // A similar name, or the same name twice in the file: unticked until the administrator decides.
        this.skip.set(p.map((x) => !!x.similar.length || !!x.sameAsRow));
        this.preview.set(p);
        this.showRows('all');
      },
      done: { title: 'Preview ready', detail: count(this.rows().length, 'row', 'rows') },
    });
    this.busy.set(false);
    if (!r.ok) this.error.set(r.error);
  }

  async commit(event?: Event): Promise<void> {
    const n = this.chosen();
    const ok = await this.confirm.ask({
      title: `Bring in ${count(n, 'row', 'rows')}?`,
      detail:
        'New children and families are made. A child who is already in Students is not made twice: only their empty details are filled in.' +
        (Object.entries(this.choice()).some(([i, who]) => who && who !== 'new' && !this.skip()[+i]) ? " A child you chose for a similar name takes the name as AHA's list has it." : '') +
        (this.map().section < 0 ? '' : ' Classes are made from the sections, and each child is enrolled in theirs.'),
      action: 'Bring them in',
      tone: 'go',
      icon: 'check',
    });
    if (!ok) return;
    const rows = this.rows().map((r, i) => {
      const who = this.choice()[i];
      return { ...r, skip: !!this.skip()[i], ...(who && who !== 'new' ? { sameAs: who } : {}) };
    });
    this.busy.set(true);
    this.error.set('');
    const res = await this.processing.run({
      title: 'Bringing in the learners',
      detail: count(n, 'row', 'rows'),
      from: event,
      errorText: adminError,
      run: async () => {
        this.result.set(await this.admin.importCommit(rows, this.centerId || undefined));
        this.preview.set([]);
        this.state.set(await this.admin.databaseState());
      },
      done: { title: 'Learners imported', detail: count(n, 'row', 'rows') },
    });
    this.busy.set(false);
    if (!res.ok) this.error.set(res.error);
  }

  summary(r: ImportResult): string {
    const made = [count(r.children, 'new child', 'new children'), count(r.matched, 'child was in Students already', 'children were in Students already'), count(r.families, 'new family', 'new families')];
    if (r.classes || r.enrollments) made.push(count(r.classes, 'new class', 'new classes'), count(r.enrollments, 'class enrollment', 'class enrollments'));
    return `${new Intl.ListFormat('en').format(made)}. ${count(r.skipped, 'row was', 'rows were')} left out.`;
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminCenter, ImportPreviewRow, ImportResult, ImportRow } from '../../core/admin-models';
import { AdminService, adminError } from '../../core/admin.service';
import { Confirm } from '../../core/confirm';
import { Processing } from '../../core/processing';
import { ReadSheet, readWorkbook } from '../../core/xlsx-read';

type Field = 'center' | 'program' | 'section' | 'teacher' | 'surname' | 'firstName' | 'middleInitial' | 'fullName' | 'grade' | 'school' | 'parentName' | 'phone' | 'address';

/** The columns the import looks for, with the headings AHA's sheets use for them. Only the details AHA allows (Plan 01). */
const FIELDS: { key: Field; label: string; words: string[] }[] = [
  { key: 'center', label: 'Learning center', words: ['center', 'learning center', 'lc', 'site', 'community', 'centre'] },
  { key: 'program', label: 'Program', words: ['program', 'programme', 'program name'] },
  { key: 'section', label: 'Section or class', words: ['section', 'class', 'group', 'class name', 'section name'] },
  { key: 'teacher', label: 'Teacher', words: ['teacher', 'facilitator', 'tutor', 'teacher name', 'assigned teacher'] },
  { key: 'surname', label: 'Surname', words: ['surname', 'last name', 'lastname', 'family name', 'apelyido'] },
  { key: 'firstName', label: 'First name', words: ['first name', 'firstname', 'given name', 'pangalan'] },
  { key: 'middleInitial', label: 'M.I.', words: ['m.i.', 'mi', 'm.i', 'middle initial', 'middle name'] },
  { key: 'fullName', label: 'Full name (one column)', words: ['name', 'full name', 'learner', 'student', 'student name', 'learner name', 'name of learner', 'achiever'] },
  { key: 'grade', label: 'Grade', words: ['grade', 'grade level', 'year level', 'baitang', 'gr.'] },
  { key: 'school', label: 'School', words: ['school', 'school name', 'paaralan', 'school attended'] },
  { key: 'parentName', label: "Parent's name", words: ['parent', 'guardian', 'parent name', 'parent/guardian', 'name of parent', 'parent or guardian', "parent's name"] },
  { key: 'phone', label: 'Phone number', words: ['contact', 'phone', 'mobile', 'cellphone', 'contact number', 'contact no.', 'mobile number'] },
  { key: 'address', label: 'Home address', words: ['address', 'home address', 'tirahan'] },
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9./ ]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Import learners from AHA's Centralized Database (Plan 02, AHA's answer to Q20). The administrator uploads the
 * Excel export; it is read in this browser. They check which column is which, then the server previews what each
 * row becomes (center, program, section, teacher; possible duplicates flagged). Nothing is saved until they confirm.
 * Try it on the test database first; the real one only with the go-ahead.
 */
@Component({
  selector: 'pl-admin-import',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="page-head">
      <div>
        <h1>Import learners</h1>
        <p>From AHA's Centralized Database: upload the Excel export, check the columns and the preview, then confirm. Nothing is saved before you confirm.</p>
      </div>
      <a class="btn btn-ghost" routerLink="/admin/students">Students</a>
    </div>

    @if (error()) { <p class="adm-msg" role="alert">{{ error() }}</p> }

    <section class="card step">
      <h2><span class="num">1</span> Choose the file</h2>
      <p class="small muted">An Excel file (.xlsx) or .csv. It is read on this computer; only the rows you confirm are sent.</p>
      <label class="btn btn-ghost file">
        <input type="file" accept=".xlsx,.csv" (change)="pick($event)" />
        {{ fileName() || 'Choose a file…' }}
      </label>
      @if (sheets().length > 1) {
        <label class="field narrow"><span>Sheet with the students</span>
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
                @for (h of headers(); track $index; let i = $index) { <option [ngValue]="i">{{ h || 'Column ' + (i + 1) }}</option> }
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
        <p class="small">{{ rows().length }} student rows found.@if (rows().length) { First: {{ sample() }} }</p>
        <button type="button" class="btn btn-primary" (click)="check($event)" [disabled]="busy() || !rows().length">Check the rows</button>
      </section>
    }

    @if (preview().length) {
      <section class="card step adm-table">
        <h2 class="pad"><span class="num">3</span> Preview</h2>
        <p class="small muted pad">
          {{ okCount() }} ready · {{ problemCount() }} with a problem (left out) · {{ dupCount() }} possible duplicates. Untick any row you do not want.
        </p>
        <table class="table stack-md">
          <thead><tr><th></th><th>Row</th><th>Child</th><th>Center</th><th>Program · section</th><th class="hide-xs">Parent</th><th>Notes</th></tr></thead>
          <tbody>
            @for (p of preview(); track p.sheetRow; let i = $index) {
              <tr [class.bad]="p.problems.length" [class.dim]="skip()[i]">
                <td><input type="checkbox" [checked]="!p.problems.length && !skip()[i]" [disabled]="!!p.problems.length" (change)="toggle(i)" [attr.aria-label]="'Bring in ' + p.name" /></td>
                <td class="small" data-label="Row">{{ p.sheetRow }}</td>
                <td><strong>{{ p.name }}</strong></td>
                <td class="small" data-label="Center">{{ p.center || '—' }}</td>
                <td class="small" data-label="Program">{{ p.program || '—' }}{{ p.section && p.section !== p.program ? ' · ' + p.section : '' }}@if (p.classId) { <span class="tag ok">class found</span> }</td>
                <td class="small hide-xs" data-label="Parent">{{ p.parentName || '—' }}</td>
                <td class="small" data-label="Notes">
                  @for (m of p.problems; track m) { <span class="prob">{{ m }}</span> }
                  @for (m of p.notes; track m) { <span class="note" [class.dup]="!!p.duplicateOf || p.sameAsRow">{{ m }}</span> }
                </td>
              </tr>
            }
          </tbody>
        </table>
        <div class="pad actions">
          <button type="button" class="btn btn-primary" (click)="commit($event)" [disabled]="busy() || !chosen()">Bring in {{ chosen() }} {{ chosen() === 1 ? 'row' : 'rows' }}</button>
        </div>
      </section>
    }

    @if (result(); as r) {
      <section class="card step done" role="status">
        <h2>Done</h2>
        <p>{{ r.children }} new children, {{ r.families }} new families, {{ r.classes }} new classes and {{ r.enrollments }} class enrollments. {{ r.skipped }} rows were left out.</p>
        <a class="btn btn-ghost" routerLink="/admin/students">See the students</a>
      </section>
    }
  `,
  styles: `
    .step { padding: 16px; margin-bottom: 16px; }
    .step.adm-table { padding: 0; }
    .pad { padding: 0 16px; }
    h2.pad { padding-top: 16px; }
    h2 { margin: 0 0 6px; font-size: 18px; display: flex; align-items: center; gap: 10px; }
    .num { width: 26px; height: 26px; border-radius: 50%; display: inline-grid; place-items: center; background: var(--accent-tint); color: var(--accent); font-size: 14px; }
    .file { position: relative; margin: 6px 0 10px; }
    .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
    .narrow { max-width: 360px; margin-top: 8px; }
    .map { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 10px 14px; margin: 10px 0; }
    .prob { display: block; color: var(--danger, #b42318); font-weight: 600; }
    .note { display: block; }
    .note.dup { color: var(--warn-ink, #8a5a00); font-weight: 600; }
    .tag { margin-left: 6px; font-size: 12px; padding: 1px 6px; border-radius: 6px; background: var(--accent-tint); }
    tr.bad td { background: #fff5f4; }
    tr.dim td { opacity: .55; }
    .actions { display: flex; justify-content: flex-end; padding: 12px 16px 16px; }
    .done { border-left: 4px solid var(--accent); }
  `,
})
export class AdminImportPage {
  private readonly admin = inject(AdminService);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  readonly fields = FIELDS;
  readonly centers = signal<AdminCenter[]>([]);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly fileName = signal('');
  readonly sheets = signal<ReadSheet[]>([]);
  readonly sheetIx = signal(0);
  readonly headerRow = signal(0);
  readonly headers = signal<string[]>([]);
  readonly map = signal<Record<Field, number>>(Object.fromEntries(FIELDS.map((f) => [f.key, -1])) as Record<Field, number>);
  readonly preview = signal<ImportPreviewRow[]>([]);
  readonly skip = signal<boolean[]>([]);
  readonly result = signal<ImportResult | null>(null);
  centerId = '';

  /** The student rows, read with the chosen columns. */
  readonly rows = computed<ImportRow[]>(() => {
    const sheet = this.sheets()[this.sheetIx()];
    if (!sheet) return [];
    const m = this.map();
    const at = (r: string[], f: Field) => (m[f] >= 0 ? (r[m[f]] ?? '').trim() : '');
    const out: ImportRow[] = [];
    sheet.rows.forEach((r, i) => {
      if (i <= this.headerRow()) return;
      let surname = at(r, 'surname');
      let firstName = at(r, 'firstName');
      let middleInitial = at(r, 'middleInitial');
      if (!firstName && at(r, 'fullName')) ({ surname, firstName, middleInitial } = splitName(at(r, 'fullName'), surname));
      if (!firstName && !surname) return;
      if (middleInitial.length > 2 && !middleInitial.endsWith('.')) middleInitial = middleInitial[0];
      const g = at(r, 'grade');
      const grade = /k/i.test(g) ? 0 : /\d+/.test(g) ? Math.min(12, Number(g.match(/\d+/)![0])) : null;
      out.push({
        sheetRow: i + 1,
        center: at(r, 'center'),
        program: at(r, 'program'),
        section: at(r, 'section'),
        teacher: at(r, 'teacher'),
        surname,
        firstName,
        middleInitial: middleInitial.replace(/\.$/, ''),
        grade,
        school: at(r, 'school'),
        parentName: at(r, 'parentName'),
        phone: at(r, 'phone'),
        address: at(r, 'address'),
      });
    });
    return out;
  });
  readonly sample = computed(() => {
    const r = this.rows()[0];
    return r ? [r.surname && `${r.surname},`, r.firstName, r.middleInitial && `${r.middleInitial}.`].filter(Boolean).join(' ') + (r.program ? ` · ${r.program}` : '') : '';
  });
  readonly okCount = computed(() => this.preview().filter((p) => !p.problems.length).length);
  readonly problemCount = computed(() => this.preview().filter((p) => p.problems.length).length);
  readonly dupCount = computed(() => this.preview().filter((p) => p.duplicateOf || p.sameAsRow).length);
  readonly chosen = computed(() => this.preview().filter((p, i) => !p.problems.length && !this.skip()[i]).length);

  constructor() {
    this.admin.centers().then(
      (c) => this.centers.set(c),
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
      // The students' sheet: one named for students or learners, else the one with the most rows.
      const named = sheets.findIndex((s) => /student|learner|achiever|bata/i.test(s.name));
      const biggest = sheets.reduce((b, s, i) => (s.rows.length > sheets[b].rows.length ? i : b), 0);
      this.useSheet(named >= 0 ? named : biggest);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'This file could not be read.');
    }
  }

  useSheet(i: number): void {
    this.sheetIx.set(i);
    this.preview.set([]);
    const rows = this.sheets()[i]?.rows ?? [];
    // The heading row: the first of the top 15 rows with three or more known headings.
    const known = (r: string[]) => r.filter((c) => FIELDS.some((f) => f.words.includes(norm(c)))).length;
    let hr = rows.slice(0, 15).findIndex((r) => known(r) >= 3);
    if (hr < 0) hr = 0;
    this.headerRow.set(hr);
    const heads = rows[hr] ?? [];
    this.headers.set(heads);
    const map = {} as Record<Field, number>;
    const used = new Set<number>();
    for (const f of FIELDS) {
      let ix = heads.findIndex((h, k) => !used.has(k) && f.words.includes(norm(h)));
      if (ix < 0 && f.key !== 'fullName' && f.key !== 'middleInitial') ix = heads.findIndex((h, k) => !used.has(k) && f.words.some((w) => w.length > 3 && norm(h).includes(w)));
      map[f.key] = ix;
      if (ix >= 0) used.add(ix);
    }
    this.map.set(map);
  }

  setMap(key: Field, ix: number): void {
    this.map.update((m) => ({ ...m, [key]: ix }));
    this.preview.set([]);
  }

  toggle(i: number): void {
    this.skip.update((s) => {
      const n = [...s];
      n[i] = !n[i];
      return n;
    });
  }

  async check(event?: Event): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    const r = await this.processing.run({
      title: 'Checking the rows',
      detail: `${this.rows().length} students`,
      from: event,
      errorText: adminError,
      run: async () => {
        const p = await this.admin.importPreview(this.rows(), this.centerId || undefined);
        this.preview.set(p);
        // Possible duplicates start unticked: the administrator decides.
        this.skip.set(p.map((x) => !!x.duplicateOf || !!x.sameAsRow));
      },
      done: { title: 'Preview ready', detail: `${this.rows().length} rows` },
    });
    this.busy.set(false);
    if (!r.ok) this.error.set(r.error);
  }

  async commit(event?: Event): Promise<void> {
    const n = this.chosen();
    const ok = await this.confirm.ask({
      title: `Bring in ${n} ${n === 1 ? 'row' : 'rows'}?`,
      detail: 'New children, families and classes are made, and each child is enrolled in their class. Children already in Pocket Lessons only get the class added.',
      action: 'Bring them in',
    });
    if (!ok) return;
    const rows = this.rows().map((r, i) => ({ ...r, skip: !!this.skip()[i] }));
    this.busy.set(true);
    this.error.set('');
    const res = await this.processing.run({
      title: 'Bringing in the learners',
      detail: `${n} rows`,
      from: event,
      errorText: adminError,
      run: async () => {
        this.result.set(await this.admin.importCommit(rows, this.centerId || undefined));
        this.preview.set([]);
      },
      done: { title: 'Learners imported', detail: `${n} rows` },
    });
    this.busy.set(false);
    if (!res.ok) this.error.set(res.error);
  }
}

/** "Dizon, Rosa M." or "Rosa M. Dizon" → its parts (a surname column, if there is one, wins). */
function splitName(full: string, surname: string): { surname: string; firstName: string; middleInitial: string } {
  let sur = surname;
  let rest = full.trim();
  if (rest.includes(',')) {
    const [a, ...b] = rest.split(',');
    sur = sur || a.trim();
    rest = b.join(' ').trim();
  }
  const parts = rest.split(/\s+/).filter(Boolean);
  let mi = '';
  const last = parts[parts.length - 1] ?? '';
  if (parts.length > 1 && /^[A-Za-zÑñ]\.?$/.test(last)) {
    mi = last.replace('.', '');
    parts.pop();
  } else if (!sur && parts.length > 1) {
    sur = parts.pop()!;
    const m = parts[parts.length - 1] ?? '';
    if (parts.length > 1 && /^[A-Za-zÑñ]\.?$/.test(m)) {
      mi = m.replace('.', '');
      parts.pop();
    }
  }
  return { surname: sur, firstName: parts.join(' '), middleInitial: mi };
}

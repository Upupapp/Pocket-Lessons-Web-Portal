import { Component, computed, effect, HostListener, inject, input, OnInit, output, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { api, ApiError, apiMode, OFFLINE_MESSAGE } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { aboutMatch, checkedAgainst, checkNames, NameCheck, nameId, NameMatch, NameResult, repeatOf, sourceOf } from '../../core/name-check';
import { readRoster, ROSTER_ACCEPT } from '../../core/roster-read';
import { FOLDERS, Folder, TrackerMeta, typeInfo, typesWith } from '../../core/tracker-types';
import { WaveBand } from '../../shared/wave-band';

export interface Achiever {
  sur: string;
  first: string;
  mi: string;
}

/** A family record, for ABKS and Suporta Eskwela Club (GET /trackers/families): the parent as AHA's three name columns. */
export interface FamilyPick extends Achiever {
  id: string;
  group: string;
  teacher: string;
  children: number;
}

const DAYS = [
  { n: 1, s: 'Mon' }, { n: 2, s: 'Tue' }, { n: 3, s: 'Wed' }, { n: 4, s: 'Thu' }, { n: 5, s: 'Fri' }, { n: 6, s: 'Sat' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nice = (s: string) => { const [y, m, d] = s.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

/** One achiever per line: "Surname, First Name, M.I.", "Surname, First Name M.I." or three columns pasted from Excel. */
export function parseAchievers(text: string): Achiever[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      let parts = (line.includes('\t') ? line.split('\t') : line.split(',')).map((p) => p.trim()).filter(Boolean);
      if (parts.length === 1) {
        // "Maria Santos": the last word is the surname.
        const w = parts[0].split(/\s+/);
        if (w.length > 1) parts = [w[w.length - 1], w.slice(0, -1).join(' ')];
      }
      let [sur = '', first = '', mi = ''] = parts;
      if (!mi) {
        const m = first.match(/^(.*\S)\s+([A-Za-zÑñ])\.?$/);
        if (m) [first, mi] = [m[1], m[2]];
      }
      if (/^[A-Za-zÑñ]\.?$/.test(mi)) mi = `${mi.replace('.', '').toUpperCase()}.`;
      return { sur, first, mi };
    })
    .slice(0, 50); // AHA's sheet has 50 achiever rows
}

/** Every class day from the first to the last class on the chosen weekdays (AHA's sheet numbers them 1, 2, 3…). */
export function classDays(first: string, last: string, days: ReadonlySet<number>): string[] {
  if (!first || !last || !days.size) return [];
  const out: string[] = [];
  const d = new Date(`${first}T00:00`), end = new Date(`${last}T00:00`);
  while (d <= end && out.length < 200) {
    if (days.has(d.getDay())) out.push(iso(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

/**
 * Starting a tracker: AHA's folder and the program (Plan 13), then the class and its schedule, then the achievers. It
 * is created on the server in AHA's layout (one class sheet, every class day as a column, every achiever as a row) and
 * opens right away. Programs whose own columns and AHA file are still being prepared are shown, but not started yet.
 * Drawn like the Trackers page (13 Dec): AHA's folders as tabs, the programs as cards, the tracker to be made beside them.
 */
@Component({
  selector: 'pl-new-tracker',
  imports: [FormsModule, NgTemplateOutlet, RouterLink, WaveBand],
  template: `
    <div class="scrim" (click)="close()"></div>
    <section class="dlg" role="dialog" aria-modal="true" aria-labelledby="nt-h" aria-describedby="nt-steps">
      <header class="hd">
        <div class="waves" aria-hidden="true"><pl-wave-band variant="bar" /><pl-wave-band variant="bar" class="flip" /></div>
        <h2 id="nt-h"><span class="sr-only">New tracker: </span>{{ headings()[step() - 1] }}</h2>
        <ol class="steps" id="nt-steps" aria-label="Steps">
          @for (s of stepNames(); track $index) {
            <li [class.on]="step() === $index + 1" [class.done]="step() > $index + 1" [attr.aria-current]="step() === $index + 1 ? 'step' : null">
              <span class="sn" aria-hidden="true">
                @if (step() > $index + 1) {
                  <svg class="i" viewBox="0 0 24 24"><path d="M19.5 6.5 9.5 16.5 4.5 11.5" /></svg>
                } @else {
                  {{ $index + 1 }}
                }
              </span>
              {{ s }}@if (step() > $index + 1) { <span class="sr-only"> (done)</span> }
            </li>
          }
        </ol>
      </header>

      <div class="bd">
        @switch (step()) {
          @case (1) {
            <div class="ftabs" role="tablist" aria-label="AHA’s folders">
              @for (f of folders; track f.key) {
                <button
                  type="button"
                  role="tab"
                  class="ftab"
                  [id]="'nt-tab-' + f.key"
                  aria-controls="nt-panel"
                  [attr.aria-selected]="folder() === f.key"
                  [attr.tabindex]="folder() === f.key ? 0 : -1"
                  (click)="pickFolder(f.key)"
                  (keydown)="tabKey($event)"
                >
                  @if (folder() === f.key) {
                    <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 17V7a2 2 0 0 1 2-2h3.8a2 2 0 0 1 1.6.8L12 7.5h5.5a2 2 0 0 1 2 2V11" /><path d="M3.6 17.6 6.2 12.2a1.6 1.6 0 0 1 1.45-.95H20.4a1 1 0 0 1 .9 1.42L18.8 18a1.8 1.8 0 0 1-1.62 1H5.2a1.6 1.6 0 0 1-1.6-1.4z" /></svg>
                  } @else {
                    <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7a2 2 0 0 1 2-2h3.8a2 2 0 0 1 1.6.8L12 7.5h6.5a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /></svg>
                  }
                  {{ f.key }}
                </button>
              }
            </div>
            <div class="fpanel" id="nt-panel" role="tabpanel" [attr.aria-labelledby]="'nt-tab-' + folder()">
              <p class="holds">{{ holds() }}</p>
              @if (folder() === 'General') {
                <div class="gen">
                  <span class="fi people" aria-hidden="true">
                    <svg class="i" viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.2" /><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" /><circle cx="16.8" cy="9.6" r="2.5" /><path d="M15.8 14.3a4.7 4.7 0 0 1 4.7 4.7" /></svg>
                  </span>
                  <div class="gt">
                    <h3>No tracker to start here</h3>
                    <p>Super Parents check in and out on the teacher’s phone, and the Super Parents page adds up their hours. It exports as AHA’s Volunteering Tracker.</p>
                  </div>
                  <a class="btn btn-ghost btn-sm" routerLink="/app/super-parents" (click)="cancelled.emit()">Open Super Parents</a>
                </div>
              } @else {
                <div class="cols">
                  <div class="progs" role="radiogroup" aria-label="Program">
                    @for (p of inFolder(); track p.key) {
                      <button type="button" class="prog" role="radio" [attr.aria-checked]="type() === p.key" [class.on]="type() === p.key" [disabled]="!p.ready" (click)="type.set(p.key)">
                        <span class="radio" aria-hidden="true"></span>
                        <span class="pt">
                          <b>{{ p.program }}</b>
                          <small>{{ p.ready ? keepWords(p.note) : 'Its own columns and AHA file come next' }}</small>
                        </span>
                        @if (!p.ready) {
                          <span class="pill pill-grey">
                            <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>Being prepared
                          </span>
                        } @else if (p.group) {
                          <span class="pill pill-teal">{{ p.group }}</span>
                        }
                      </button>
                    }
                  </div>
                  <aside class="yours" aria-live="polite">
                    @if (program()) {
                      <div class="yh">
                        <span class="fi sheet" aria-hidden="true">
                          <svg class="i" viewBox="0 0 24 24"><path d="M7 3.5h7l4.5 4.5v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8.5h5" /><path d="M8.8 12h6.4v5.2H8.8zM8.8 14.6h6.4M12 12v5.2" /></svg>
                        </span>
                        <h3>{{ title() }}</h3>
                      </div>
                      <p class="yd">Your new tracker keeps AHA’s own layout for {{ program() }}: the same columns, levels and colours as the Excel tracker, and exports as AHA’s own file.</p>
                      <label class="f"><span class="lab">Center</span><input [value]="center()" disabled /></label>
                      <label class="f">
                        <span class="lab">School year</span>
                        <select [ngModel]="year()" (ngModelChange)="year.set($event)">
                          @for (y of years; track y) {
                            <option [value]="y">A.Y. {{ y }}</option>
                          }
                        </select>
                      </label>
                    } @else {
                      <div class="yh">
                        <span class="fi prep" aria-hidden="true">
                          <svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
                        </span>
                        <h3>Being prepared</h3>
                      </div>
                      <p class="yd">Pick a program to start its tracker.</p>
                    }
                  </aside>
                </div>
              }
            </div>
          }
          @case (2) {
            <div class="row2">
              <label class="f"><span class="lab">{{ parents() ? 'Group name' : 'Class name' }}</span><input id="nt-class" [ngModel]="className()" (ngModelChange)="className.set($event)" [placeholder]="parents() ? 'e.g. ' + program() + ' ' + center().replace('AHA ', '') : typeInfo(type()).key === 'digital-lipad' ? 'e.g. Batch 01' : 'e.g. Sampaguita'" maxlength="60" /></label>
              <label class="f"><span class="lab">Teacher</span><input id="nt-teacher" [ngModel]="teacher()" (ngModelChange)="teacher.set($event)" maxlength="80" /></label>
            </div>
            <div class="f">
              <span class="lab">{{ parents() ? 'Session days' : 'Class days' }}@if (parents()) { <small class="opt">(optional)</small> }</span>
              <div class="days">
                @for (d of dayList; track d.n) {
                  <button type="button" [class.on]="days().has(d.n)" [attr.aria-pressed]="days().has(d.n)" (click)="toggleDay(d.n)">{{ d.s }}</button>
                }
              </div>
            </div>
            <div class="row2">
              <label class="f"><span class="lab">First class</span><input id="nt-first" type="date" [ngModel]="first()" (ngModelChange)="first.set($event)" /></label>
              <label class="f"><span class="lab">Last class</span><input id="nt-last" type="date" [ngModel]="last()" (ngModelChange)="last.set($event)" /></label>
            </div>
            <div class="pv">
              <span>Session columns</span>
              <b>{{ sessions().length }} {{ parents() ? 'sessions' : 'class days' }}{{ sessions().length ? ' · ' + range() : '' }}</b>
              @if (parents()) {
                <small>Each session becomes a numbered column (1 to {{ typeInfo(type()).sessions }}), as in AHA's sheet. Meeting once a month or so? Leave the days empty and add each session's date in the sheet (Class details › Add one class day).</small>
              } @else {
                <small>Each class day becomes a numbered column (1, 2, 3…), as in AHA's sheet. A class that is cancelled later goes on the CDT list.</small>
              }
              @if (overCap(); as cap) {
                <small class="warn" role="status">AHA's {{ program() }} sheet has {{ cap }} session columns{{ typeInfo(type()).key === 'digital-lipad' ? ' for a batch' : '' }}: the {{ parents() ? 'sessions' : 'class days' }} after the {{ cap }}th stay in Pocket Lessons and are not in the export. Pick a closer last {{ parents() ? 'session' : 'class' }} to fit.</small>
              }
            </div>
          }
          @case (3) {
            @if (parents()) {
              <div class="fam-bar">
                <input type="search" class="fam-q" [ngModel]="famQuery()" (ngModelChange)="famQuery.set($event)" placeholder="Find a parent" aria-label="Find a parent in the family records" />
                <button type="button" class="btn btn-ghost btn-sm" (click)="pickShown()" [disabled]="!shownFamilies().length">Select all shown</button>
                <button type="button" class="btn btn-ghost btn-sm" (click)="picked.set(none)" [disabled]="!picked().size">Clear</button>
              </div>
              @if (families(); as list) {
                @if (list.length) {
                  <div class="tbl fam">
                    <table>
                      <thead><tr><th class="ck"><span class="sr-only">Add</span></th><th>Surname</th><th>First Name</th><th>M.I.</th><th>{{ groupLabel() }}</th></tr></thead>
                      <tbody>
                        @for (f of shownFamilies(); track f.id) {
                          <tr [class.on]="picked().has(f.id)" (click)="togglePick(f.id)">
                            <td class="ck"><input type="checkbox" [checked]="picked().has(f.id)" (click)="$event.stopPropagation()" (change)="togglePick(f.id)" [attr.aria-label]="'Add ' + f.first + ' ' + f.sur" /></td>
                            <td>{{ f.sur }}</td><td>{{ f.first }}</td><td>{{ f.mi }}</td><td [class.none]="!groupOf(f)">{{ groupOf(f) || '—' }}</td>
                          </tr>
                        } @empty {
                          <tr><td colspan="5" class="none">No parent's name has “{{ famQuery() }}”.</td></tr>
                        }
                      </tbody>
                    </table>
                  </div>
                  <p class="hint">From the center's family records. {{ type() === 'abks' ? 'The Kababaihan Group is the one kept with the family.' : 'The assigned AHA teacher is the teacher of their children’s class; it can be changed in the sheet.' }}</p>
                } @else {
                  <p class="hint">This center has no family records yet. Type the Super Parents' names below.</p>
                }
              } @else if (famError()) {
                <p class="err" role="alert">{{ famError() }}</p>
              } @else {
                <p class="hint" role="status">Finding the family records…</p>
              }
              <ng-container *ngTemplateOutlet="upload" />
              <label class="f">
                <span class="lab">Not in the family records? Upload a list above, or type one per line: Surname, First Name, M.I.</span>
                <textarea id="nt-names" rows="3" [ngModel]="namesText()" (ngModelChange)="namesText.set($event)" placeholder="Dela Cruz, Liza, S."></textarea>
              </label>
              @if (overRows()) { <p class="warn-t" role="status">AHA's sheet has 50 rows: the first 50 Super Parents are added.</p> }
            } @else {
            <ng-container *ngTemplateOutlet="upload" />
            <label class="f">
              <span class="lab">The achievers · one per line: Surname, First Name, M.I. (check or change them here)</span>
              <textarea id="nt-names" rows="6" [ngModel]="namesText()" (ngModelChange)="namesText.set($event)" placeholder="Dela Cruz, Juan, S.&#10;Santos, Maria, A."></textarea>
            </label>
            <p class="hint">The uploaded names land here; they can also be typed, or pasted as three columns from Excel. {{ typeInfo(type()).key.startsWith('tarl') || type() === 'alpabasa' ? 'Baseline levels' : type() === 'digital-lipad' ? 'Anecdotes' : 'Scores' }} go in the sheet.</p>
            @if (achievers().length) {
              <!-- Each name against AHA's Centralized Database and the children in Students (Plan 14, step 13). -->
              @if (checkedWith(); as c) { <p class="hint" role="status">{{ against(c) }}@if (toCheck()) { <b class="tocheck"> {{ toCheck() }} to check below.</b> }</p> }
              @else if (checkFailed()) { <p class="hint" role="status">The names could not be checked against the Centralized Database just now. They can still be added.</p> }
              <div class="tbl names" [class.ck]="checkedWith()">
                <table>
                  <thead><tr><th>No.</th><th>Surname</th><th>First Name</th><th>M.I.</th>@if (checkedWith()) { <th>Name check</th> }</tr></thead>
                  <tbody>
                    @for (a of achievers(); track $index; let i = $index) {
                      <tr>
                        <td class="no">{{ i + 1 }}</td><td>{{ a.sur }}</td><td>{{ a.first }}</td><td>{{ a.mi }}</td>
                        @if (checkedWith()) {
                          @let k = nameRows()[i];
                          <td class="who">
                            @if (k.repeat) {
                              <span class="dup">On this list already (No. {{ k.repeat }})</span>
                            } @else if (k.child) {
                              <span class="yes"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 6.5 9.5 16.5 4.5 11.5" /></svg>{{ source(k.child) }}</span>
                              <small>{{ about(k.child) }}</small>
                            } @else if (k.ask) {
                              <select [ngModel]="''" (ngModelChange)="pickChild(i, $event)" [attr.aria-label]="'Who is ' + a.first + ' ' + a.sur + '?'" [name]="'who' + i">
                                <option value="" disabled>{{ k.ask.state === 'several' ? k.ask.matches.length + ' children have this name: choose' : 'A similar name is there: choose' }}</option>
                                @for (m of k.ask.matches; track m.id) { <option [value]="m.id">This is {{ m.name }}{{ about(m) ? ' · ' + about(m) : '' }}</option> }
                                <option value="keep">Another child: keep the name as typed</option>
                              </select>
                            } @else if (k.kept) {
                              <span class="new">Another child, as typed</span>
                              <button type="button" class="again" (click)="pickChild(i, '')">Change</button>
                            } @else {
                              <span class="new">{{ k.waiting ? 'Checking…' : 'Not found' }}</span>
                            }
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
            }
          }
        }
        @if (error()) {
          <p class="err" role="alert">{{ error() }}</p>
        }
      </div>

      <!-- The list of names as a file: Excel, Word or text, read in the browser into the names box. -->
      <ng-template #upload>
        <div class="up" [class.drag]="dragging()" (dragover)="$event.preventDefault(); dragging.set(true)" (dragleave)="dragging.set(false)" (drop)="dropFile($event)">
          <span class="fi sheet" aria-hidden="true"><svg class="i" viewBox="0 0 24 24"><path d="M12 15V4" /><path d="m7.5 8.5 4.5-4.5 4.5 4.5" /><path d="M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" /></svg></span>
          <div class="ut">
            <b>Upload the list of {{ parents() ? 'Super Parents' : 'achievers' }}</b>
            <small>Excel (.xlsx, .csv), Word (.docx) or a text file (.txt) · a Surname, First Name, M.I. row each, or drop the file here</small>
          </div>
          <label class="btn up-btn">
            {{ reading() ? 'Reading…' : namesText().trim() ? 'Choose another file' : 'Choose a file' }}
            <input type="file" class="sr-only" [accept]="rosterAccept" (change)="pickFile($event)" [disabled]="reading()" />
          </label>
        </div>
        @if (upMsg()) { <p class="up-ok" role="status">{{ upMsg() }}</p> }
        @if (upError()) { <p class="err" role="alert">{{ upError() }}</p> }
      </ng-template>

      <footer class="ft">
        <button type="button" class="btn quiet" (click)="step() === 1 ? close() : step.set(step() - 1)">{{ step() === 1 ? 'Cancel' : 'Back' }}</button>
        <span class="sum" aria-live="polite">{{ summary() }}</span>
        @if (step() < 3) {
          <button type="button" class="btn btn-primary next" (click)="next()" [disabled]="!canNext()">
            Next: {{ stepNames()[step()] }}
            <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13.5" /><path d="m13 6.5 5.5 5.5-5.5 5.5" /></svg>
          </button>
        } @else {
          <button type="button" class="btn btn-primary next" (click)="create()" [disabled]="!canNext() || busy()">{{ busy() ? 'Creating…' : 'Create tracker' }}</button>
        }
      </footer>
    </section>
  `,
  styles: `
    /* The Trackers page's look (13 Dec): AHA's folders as tabs over a tinted panel, programs as cards with their state,
       the tracker to be made as a small card with the sheet icon, and the wave band along the top. */
    :host { --panel: #f3f8f5; --hatch: repeating-linear-gradient(135deg, #f2f4f2 0 5px, #e6ebe8 5px 10px); }
    svg.i { width: 18px; height: 18px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .scrim { position: fixed; inset: 0; background: rgba(20, 27, 24, .45); backdrop-filter: blur(2px); z-index: 60; }
    /* One fixed size for all three steps (1040 x 740, smaller only when the screen is): the pop-up never grows or
       shrinks between steps, folders or uploads; the body between the header and the footer scrolls instead. */
    .dlg {
      position: fixed; z-index: 61; left: 50%; top: max(16px, calc(var(--screen-h, 100vh) / 2 - 370px)); transform: translateX(-50%);
      width: min(1040px, calc(100vw - 32px)); height: min(740px, calc(var(--screen-h, 100vh) - 32px)); display: flex; flex-direction: column;
      background: var(--surface, #fff); border-radius: 20px; box-shadow: 0 30px 80px -20px rgba(0, 0, 0, .45); overflow: hidden;
    }

    .hd { position: relative; isolation: isolate; flex: none; padding: 26px 28px 18px; text-align: center; }
    .waves { position: absolute; inset: 0 0 auto 0; height: 78px; z-index: -1; overflow: hidden; pointer-events: none; }
    .waves pl-wave-band.flip { transform: scaleX(-1); }
    h2 { margin: 0 0 14px; font: 700 30px/1.15 var(--serif); color: var(--title); letter-spacing: -0.012em; }
    .steps { list-style: none; margin: 0; padding: 0; display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; }
    .steps li {
      display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 15px 0 6px; border-radius: 999px; border: 1px solid var(--line);
      background: var(--surface); font-size: 14px; font-weight: 700; color: var(--ink-2);
    }
    .sn { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--accent-tint); color: var(--accent-strong); font-size: 13px; font-variant-numeric: tabular-nums; }
    .sn svg.i { width: 15px; height: 15px; stroke-width: 2.6; }
    .steps li.on { background: var(--accent); border-color: var(--accent); color: #fff; }
    .steps li.on .sn { background: #fff; color: var(--accent-strong); }
    .steps li.done { border-color: var(--accent-tint-2); }
    .steps li.done .sn { background: var(--accent); color: #fff; }

    /* Rows keep their full height (max-content), so a long step scrolls the body. With plain auto rows, a body
       squeezed by the dialog's max-height shrank its own scroll boxes (the names table) to a sliver instead. */
    .bd { flex: 1 1 auto; min-height: 0; padding: 6px 28px 22px; overflow: auto; display: grid; grid-auto-rows: max-content; gap: 16px; align-content: start; }
    .f { display: grid; gap: 6px; min-width: 0; }
    .lab { font-size: 13px; font-weight: 700; color: var(--ink-2, #34403b); }
    input, select, textarea { font: inherit; font-size: 15px; border: 1px solid var(--line-strong); border-radius: 10px; padding: 10px 12px; background: var(--surface, #fff); color: var(--ink); min-width: 0; }
    input:focus, select:focus, textarea:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-tint); }
    input:disabled { background: var(--surface-2, #f3f5f3); color: var(--ink-2); font-weight: 700; }
    select { font-weight: 700; }
    textarea { resize: vertical; font-family: "Nunito", var(--font, sans-serif); line-height: 1.5; }
    .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }

    /* AHA's folders: four tabs of one height, the chosen one joined to its panel. */
    .ftabs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; position: relative; z-index: 1; }
    .ftab {
      display: flex; align-items: center; justify-content: center; gap: 8px; height: 48px; margin-bottom: -1px; padding: 0 10px;
      border: 1px solid var(--line); border-radius: 14px 14px 0 0; background: var(--surface); cursor: pointer;
      font: 700 18px/1 var(--serif); color: var(--ink-2); letter-spacing: -0.005em;
    }
    .ftab svg.i { width: 19px; height: 19px; color: var(--icon); }
    .ftab:hover { background: var(--surface-2); color: var(--title); }
    .ftab[aria-selected='true'] { background: var(--panel); border-bottom-color: var(--panel); color: var(--title); box-shadow: inset 0 2px 0 var(--accent); }
    .ftab:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
    .fpanel { padding: 16px 20px 20px; border: 1px solid var(--line); border-radius: 0 0 16px 16px; background: var(--panel); }
    .holds { margin: 0 0 12px; font-size: 13.5px; color: var(--muted); }
    .cols { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 20px; align-items: start; }

    /* The programs: one card each, its state on the right (the group it belongs to, or "Being prepared"). */
    .progs { display: grid; gap: 10px; }
    .prog {
      display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 14px; min-height: 72px; padding: 12px 16px;
      border-radius: 14px; border: 1px solid var(--line); background: var(--surface); text-align: left; cursor: pointer; font: inherit; color: inherit;
      box-shadow: 0 1px 2px rgba(20, 27, 24, .04);
    }
    .prog:hover:not(:disabled) { border-color: var(--accent-tint-2); box-shadow: 0 1px 2px rgba(20, 27, 24, .05), 0 10px 22px -16px rgba(20, 27, 24, .3); }
    .prog:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .radio { width: 22px; height: 22px; border-radius: 50%; box-shadow: inset 0 0 0 2px var(--line-strong); background: var(--surface); }
    .pt { display: grid; gap: 3px; min-width: 0; }
    .pt b { font: 700 18px/1.2 var(--serif); color: var(--title); }
    .pt small { font-size: 13px; line-height: 1.4; color: var(--muted); }
    .prog .pill { align-self: center; }
    .prog .pill svg.i { width: 14px; height: 14px; stroke-width: 2.3; }
    .prog.on { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent), 0 10px 22px -16px rgba(20, 107, 96, .45); }
    .prog.on .radio { box-shadow: inset 0 0 0 2px var(--accent), inset 0 0 0 6px #fff; background: var(--accent); }
    .prog:disabled { cursor: not-allowed; background: transparent; border-style: dashed; border-color: var(--line-strong); box-shadow: none; }
    .prog:disabled .radio { box-shadow: none; border: 2px dashed var(--line-strong); background: transparent; }
    .prog:disabled .pt b { font-weight: 400; color: var(--ink-2); }

    /* The tracker to be made: a small card like a tracker on the Trackers page. */
    .yours { display: grid; gap: 12px; padding: 18px; border-radius: 16px; border: 1px solid var(--line); background: var(--surface); box-shadow: var(--shadow-raise); }
    .yh { display: flex; align-items: flex-start; gap: 12px; }
    .yh h3 { margin: 0; font: 700 21px/1.2 var(--serif); color: var(--title); letter-spacing: -0.01em; overflow-wrap: anywhere; }
    .yd { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--muted); }
    .fi { width: 32px; height: 32px; border-radius: 9px; display: grid; place-items: center; flex: none; }
    .fi.sheet { background: var(--accent-tint); color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent-tint-2); }
    .fi.prep { background: var(--hatch); color: var(--faint); box-shadow: inset 0 0 0 1px var(--line); }
    .fi.people { background: #fff6e6; color: #8a5a00; box-shadow: inset 0 0 0 1px #f1dfb9; }

    .gen { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 16px 18px; border-radius: 16px; border: 1px solid var(--line); background: var(--surface); }
    .gt { flex: 1 1 320px; display: grid; gap: 4px; }
    .gt h3 { margin: 0; font: 700 19px/1.2 var(--serif); color: var(--title); }
    .gt p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--muted); }

    .days { display: flex; gap: 8px; flex-wrap: wrap; }
    .days button { min-width: 58px; padding: 8px 12px; border-radius: 99px; border: 1px solid var(--line-strong); background: var(--surface, #fff); font: inherit; font-weight: 700; cursor: pointer; color: var(--ink-2, #34403b); }
    .days button.on { background: var(--accent); border-color: var(--accent); color: #fff; }
    .days button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .pv { display: grid; gap: 3px; padding: 14px 16px; border-radius: 14px; background: var(--panel); border: 1px solid var(--line); }
    .pv span { font-size: 12.5px; font-weight: 700; color: var(--muted); }
    .pv b { font: 700 18px/1.3 var(--serif); color: var(--title); }
    .pv small { font-size: 13px; color: var(--muted); line-height: 1.45; }
    .pv small.warn { color: #8a5a00; font-weight: 600; }
    .hint { margin: -6px 0 0; font-size: 12.5px; color: var(--muted); }
    .tbl { max-height: 200px; overflow: auto; border-radius: 10px; border: 1px solid var(--line); }
    table { border-collapse: separate; border-spacing: 0; width: 100%; font-family: "Nunito", var(--font, sans-serif); font-size: 13.5px; }
    th { position: sticky; top: 0; background: #232323; color: #fff; font-weight: 800; text-align: left; padding: 6px 10px; }
    td { padding: 5px 10px; border-bottom: 1px dotted #777; font-weight: 600; }
    td.no { background: #d9d9d9; text-align: center; width: 44px; }
    .err { margin: 0; color: var(--bad); font-weight: 700; }
    /* The name check beside each name: found, on the list twice, or a choice when a name is similar. */
    .tbl.names { max-height: 320px; }
    .tocheck { color: var(--warn); }
    .who { min-width: 230px; }
    .who span { display: inline-flex; align-items: center; gap: 5px; }
    .who .yes { color: var(--good); font-weight: 700; }
    .who .yes svg.i { width: 15px; height: 15px; stroke-width: 2.6; }
    .who .dup { color: var(--bad); font-weight: 700; }
    .who .new { color: var(--muted); }
    .who small { display: block; color: var(--muted); font-size: 12.5px; font-weight: 400; }
    .who select { width: 100%; padding: 6px 8px; font-size: 13.5px; border-color: var(--warn); background: var(--warn-bg); }
    .again { margin-left: 8px; padding: 4px 6px; border: 0; background: none; color: var(--accent); font: 700 13px var(--font); text-decoration: underline; cursor: pointer; }
    .opt { font-weight: 600; color: var(--muted); }
    /* ABKS and Suporta Eskwela Club: the family records to pick Super Parents from. */
    .fam-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .fam-q { flex: 1 1 220px; }
    .tbl.fam { max-height: 300px; }
    .tbl.fam tbody tr { cursor: pointer; }
    .tbl.fam tbody tr:hover td { background: var(--surface-2); }
    .tbl.fam tbody tr.on td { background: var(--accent-tint); }
    .tbl.fam .ck { width: 40px; text-align: center; }
    .tbl.fam input[type='checkbox'] { width: 17px; height: 17px; padding: 0; accent-color: var(--accent); cursor: pointer; }
    .tbl.fam td.none { color: var(--muted); font-weight: 400; }
    .warn-t { margin: 0; font-size: 13px; color: #8a5a00; font-weight: 600; }
    /* The list of names as a file: a dashed drop area with its file button. */
    .up {
      display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 14px 16px; border-radius: 14px;
      border: 1.5px dashed var(--accent-tint-2); background: var(--panel); transition: border-color .15s, background-color .15s;
    }
    .up.drag { border-color: var(--accent); background: var(--accent-tint); }
    .ut { flex: 1 1 260px; display: grid; gap: 3px; min-width: 0; }
    .ut b { font: 700 17px/1.25 var(--serif); color: var(--title); }
    .ut small { font-size: 13px; line-height: 1.45; color: var(--muted); }
    .up-btn { position: relative; min-height: 42px; padding: 0 16px; cursor: pointer; background: var(--surface); border: 1px solid var(--accent); color: var(--accent-strong); font-weight: 700; }
    .up-btn:hover { background: var(--accent-tint); }
    .up-btn:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
    .up-ok { margin: -6px 0 0; font-size: 13px; font-weight: 700; color: var(--accent-strong); }

    /* Cancel or Back on the left, where the person is in the middle, the next step on the right. */
    .ft { flex: none; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 10px; padding: 16px 28px; border-top: 1px solid var(--line); }
    .ft .quiet { justify-self: start; background: none; border-color: transparent; color: var(--ink-2); padding: 0 12px; }
    .ft .quiet:hover { background: var(--surface-2); color: var(--title); }
    .sum { font-size: 13.5px; color: var(--muted); text-align: center; font-variant-numeric: tabular-nums; }
    .ft .next { justify-self: end; min-height: 46px; padding: 0 20px; font-size: 15px; }
    .ft .next svg.i { width: 18px; height: 18px; stroke-width: 2.3; }

    @media (max-width: 860px) {
      .cols { grid-template-columns: minmax(0, 1fr); }
    }
    @media (max-width: 640px) {
      .row2 { grid-template-columns: 1fr; }
      .hd { padding: 20px 16px 14px; }
      h2 { font-size: 23px; }
      .steps li { height: 34px; padding-right: 12px; font-size: 13px; }
      .bd { padding: 4px 14px 16px; }
      .ftabs { gap: 4px; }
      .ftab { height: 44px; font-size: 15px; gap: 5px; padding: 0 4px; }
      .ftab svg.i { display: none; }
      .fpanel { padding: 12px 12px 14px; }
      .prog { grid-template-columns: 22px minmax(0, 1fr); padding: 12px 14px; }
      .prog .pill { grid-column: 2; justify-self: start; }
      /* Phones: what the name check says goes under the name. */
      .names.ck th:last-child { display: none; }
      .names.ck tr { display: grid; grid-template-columns: 44px minmax(0, 1fr) minmax(0, 1fr) 44px; }
      .names.ck td { overflow-wrap: anywhere; }
      .names.ck td:not(.who) { border-bottom: 0; }
      .names.ck .who { grid-column: 2 / -1; min-width: 0; }
      .who select { min-height: 44px; }
      /* Phones: where the person is on its own line, the two buttons below it. */
      .ft { padding: 10px 16px 12px; grid-template-columns: auto 1fr; grid-template-areas: 'sum sum' 'back next'; row-gap: 8px; }
      .ft .quiet { grid-area: back; }
      .sum { grid-area: sum; font-size: 12.5px; }
      .ft .next { grid-area: next; padding: 0 14px; }
    }
  `,
})
export class NewTracker implements OnInit {
  private readonly auth = inject(AuthService);
  /** The program to start on (a program's "Start" on the Trackers page); empty lets the person choose. */
  readonly preset = input('');
  readonly cancelled = output<void>();
  readonly created = output<string>();

  readonly folders = FOLDERS;
  readonly dayList = DAYS;
  readonly years = ['2026–2027', '2027–2028'];
  /** ABKS and Suporta Eskwela Club keep Super Parents as rows, from the family records (Plan 13, Phase 3). */
  readonly parents = computed(() => !!typeInfo(this.type()).parents);
  readonly stepNames = computed(() => (this.parents() ? ['Program', 'Sessions', 'Super Parents'] : ['Program', 'Class & schedule', 'Achievers']));
  readonly headings = computed(() =>
    this.parents() ? ['Which AHA folder and program?', 'The group and its sessions', 'Which Super Parents?'] : ['Which AHA folder and program?', 'The class and its schedule', 'Who is in the class?'],
  );
  readonly none: ReadonlySet<string> = new Set();
  readonly families = signal<FamilyPick[] | null>(null);
  readonly famError = signal('');
  readonly famQuery = signal('');
  readonly picked = signal<ReadonlySet<string>>(new Set());
  readonly groupLabel = computed(() => (this.type() === 'abks' ? 'Kababaihan Group' : 'Assigned AHA Teacher'));
  readonly shownFamilies = computed(() => {
    const q = this.famQuery().trim().toLowerCase();
    const list = this.families() ?? [];
    return q ? list.filter((f) => `${f.sur} ${f.first} ${f.mi} ${this.groupOf(f)}`.toLowerCase().includes(q)) : list;
  });

  readonly step = signal(1);
  /** The types, with the server's word on which can be started now. */
  private readonly types = signal(typesWith(null));
  readonly folder = signal<Folder>('ACADS');
  readonly type = signal('tarl-pagbasa');
  readonly inFolder = computed(() => this.types().filter((t) => t.folder === this.folder()));
  /** What AHA keeps in the chosen folder. */
  readonly holds = computed(() => FOLDERS.find((f) => f.key === this.folder())?.holds ?? '');
  readonly program = computed(() => this.types().find((t) => t.key === this.type() && t.ready)?.program ?? '');
  readonly year = signal('2026–2027');
  readonly className = signal('');
  readonly teacher = signal(this.auth.user()?.name ?? '');
  readonly days = signal<ReadonlySet<number>>(new Set());
  readonly first = signal(iso(new Date()));
  readonly last = signal('2027-03-26');
  readonly namesText = signal('');
  /** The uploaded list of names: being read, dragged over, what came of it. */
  readonly rosterAccept = ROSTER_ACCEPT;
  readonly reading = signal(false);
  readonly dragging = signal(false);
  readonly upMsg = signal('');
  readonly upError = signal('');
  readonly busy = signal(false);
  readonly error = signal('');

  readonly center = computed(() => this.auth.user()?.center ?? '');
  readonly title = computed(() => `${this.program()} · ${this.center()} · A.Y. ${this.year()}`);
  readonly sessions = computed(() => classDays(this.first(), this.last(), this.days()));
  readonly typeInfo = typeInfo;
  /** More class days than AHA's file has session columns for (Digital Lipad's batch has 12). */
  readonly overCap = computed(() => {
    const cap = typeInfo(this.type()).sessions;
    return cap && this.sessions().length > cap ? cap : 0;
  });
  readonly range = computed(() => {
    const s = this.sessions();
    return s.length ? `${nice(s[0])} to ${nice(s[s.length - 1])}` : '';
  });
  /** The rows: the achievers typed in; for the parents' groups, the family records picked first, then the names typed. */
  readonly rows = computed<(Achiever & { fam?: string; grp?: string })[]>(() => {
    const typed = parseAchievers(this.namesText());
    if (!this.parents()) return typed;
    const fams = (this.families() ?? []).filter((f) => this.picked().has(f.id)).map((f) => ({ sur: f.sur, first: f.first, mi: f.mi, fam: f.id, grp: this.groupOf(f) }));
    return [...fams, ...typed].slice(0, 50);
  });
  readonly achievers = this.rows;

  /** The name check: what the server said of each name, so a name is asked about once (by nameId). */
  private readonly checked = signal<Record<string, NameResult>>({});
  /** The center, with the state of its Centralized Database, once the server has answered. */
  readonly checkedWith = signal<NameCheck['center'] | null>(null);
  readonly checkFailed = signal(false);
  /** Who a name with several or similar children is: the child's id, or "keep" for another child. */
  private readonly picks = signal<Record<string, string>>({});
  readonly against = checkedAgainst;
  readonly about = aboutMatch;
  readonly source = sourceOf;
  /** For each achiever: on the list twice, the child they are, the choice to make, or not found. */
  readonly nameRows = computed(() => {
    const names = this.achievers(), results = this.checked(), picks = this.picks();
    const taken = new Map<string, number>();
    return names.map((n, i) => {
      const id = nameId(n), r = results[id] as NameResult | undefined, pick = picks[id] ?? '';
      const child: NameMatch | null = r?.matches.find((m) => m.id === pick) ?? (r?.state === 'found' && pick !== 'keep' ? r.matches[0] : null);
      const repeat = repeatOf(names, i) || (child ? (taken.get(child.id) ?? 0) : 0);
      if (child && !repeat) taken.set(child.id, i + 1);
      const open = !repeat && !child && pick !== 'keep' && !!r && r.state !== 'new';
      return { repeat, child: repeat ? null : child, ask: open ? r : null, kept: !repeat && pick === 'keep', waiting: !r };
    });
  });
  readonly toCheck = computed(() => (this.checkedWith() ? this.nameRows().filter((k) => k.repeat || k.ask).length : 0));
  private readonly askNames = effect((onCleanup) => {
    if (this.step() !== 3 || this.parents()) return;
    const known = untracked(this.checked);
    const ask = this.achievers().filter((n) => !known[nameId(n)]);
    if (!ask.length) return;
    const timer = setTimeout(async () => {
      const r = await checkNames(ask);
      this.checkFailed.set(!r && apiMode);
      if (!r) return;
      this.checked.update((c) => ({ ...c, ...Object.fromEntries(ask.map((n, i) => [nameId(n), r.names[i]])) }));
      this.checkedWith.set(r.center);
    }, 450);
    onCleanup(() => clearTimeout(timer));
  });

  readonly overRows = computed(() => this.parents() && (this.families() ?? []).filter((f) => this.picked().has(f.id)).length + parseAchievers(this.namesText()).length > 50);
  readonly canNext = computed(() => {
    if (this.step() === 1) return this.inFolder().some((t) => t.key === this.type() && t.ready);
    if (this.step() === 2) return !!this.className().trim() && (this.sessions().length > 0 || this.parents());
    return this.achievers().length > 0;
  });
  readonly summary = computed(() => {
    if (this.step() === 1) return 'Step 1 of 3';
    const word = this.parents() ? 'session' : 'class day';
    if (this.step() === 2) return `Step 2 of 3 · ${this.sessions().length ? `${this.sessions().length} ${word}s` : this.parents() ? 'sessions can be added later' : 'pick the class days'}`;
    const n = this.achievers().length, who = this.parents() ? 'Super Parent' : 'achiever', check = this.parents() ? 0 : this.toCheck();
    return `Step 3 of 3 · ${n ? `${n} ${who}${n > 1 ? 's' : ''}` : `add at least one ${who}`}${check ? ` · ${check} to check` : ''}`;
  });

  pickFile(e: Event): void {
    const box = e.target as HTMLInputElement;
    const file = box.files?.[0];
    box.value = ''; // the same file can be chosen again
    if (file) void this.loadRoster(file);
  }

  dropFile(e: DragEvent): void {
    e.preventDefault();
    this.dragging.set(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) void this.loadRoster(file);
  }

  /** Reads the file's names into the names box, where the teacher checks them (the table below shows how they're read). */
  async loadRoster(file: File): Promise<void> {
    this.upMsg.set('');
    this.upError.set('');
    this.reading.set(true);
    try {
      const { lines, from } = await readRoster(file);
      if (!lines.length) {
        this.upError.set(`No names were found in ${file.name}. Put one name on each row: Surname, First Name, M.I.`);
        return;
      }
      this.namesText.set(lines.join('\n'));
      const n = lines.length;
      this.upMsg.set(`${n} name${n > 1 ? 's' : ''} read from ${from}.${n > 50 ? " AHA's sheet has 50 rows: the first 50 are added." : ' Check them below.'}`);
    } catch (err) {
      this.upError.set(err instanceof Error && err.message ? err.message : `${file.name} could not be read.`);
    } finally {
      this.reading.set(false);
    }
  }

  /**
   * The teacher's choice for a name with several or similar children: one of them (the row takes the name as the
   * Centralized Database has it), "keep" for another child, or '' to choose again.
   */
  pickChild(i: number, who: string): void {
    const typed = this.achievers()[i], id = nameId(typed);
    const child = this.checked()[id]?.matches.find((m) => m.id === who);
    this.picks.update((p) => ({ ...p, [id]: who }));
    if (!child?.sur) return;
    const name = { sur: child.sur, first: child.first, mi: child.mi ? `${child.mi.replace(/\.$/, '')}.` : typed.mi };
    if (nameId(name) === id) return;
    this.checked.update((c) => ({ ...c, [nameId(name)]: { state: 'found', matches: [child] } }));
    this.picks.update((p) => ({ ...p, [nameId(name)]: who }));
    let at = -1;
    const line = [name.sur, name.first, name.mi].filter(Boolean).join(', ');
    this.namesText.update((text) =>
      text
        .split(/\r?\n/)
        .map((l) => (l.trim() && ++at === i ? line : l))
        .join('\n'),
    );
  }

  ngOnInit(): void {
    const p = this.preset();
    if (p) {
      this.type.set(p);
      this.folder.set(typeInfo(p).folder);
    }
    api.get<TrackerMeta>('/trackers/meta').then(
      (m) => this.types.set(typesWith(m)),
      () => undefined,
    );
  }

  /** The next step; the parents' groups load the center's family records for their last step. */
  next(): void {
    this.step.set(this.step() + 1);
    if (this.step() === 3 && this.parents() && !this.families()) void this.loadFamilies();
  }

  private async loadFamilies(): Promise<void> {
    this.famError.set('');
    try {
      this.families.set((await api.get<{ parents: FamilyPick[] }>('/trackers/families')).parents);
    } catch (err) {
      this.famError.set(err instanceof ApiError ? err.message : OFFLINE_MESSAGE);
    }
  }

  /** The Kababaihan Group (ABKS) or the assigned AHA teacher (Suporta Eskwela) of a family. */
  groupOf(f: FamilyPick): string {
    return this.type() === 'abks' ? f.group : f.teacher;
  }

  togglePick(id: string): void {
    const next = new Set(this.picked());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.picked.set(next);
  }

  pickShown(): void {
    this.picked.set(new Set([...this.picked(), ...this.shownFamilies().map((f) => f.id)]));
  }

  /** Another folder: its first program that can be started is chosen. */
  pickFolder(f: Folder): void {
    this.folder.set(f);
    if (typeInfo(this.type()).folder !== f) this.type.set(this.types().find((t) => t.folder === f && t.ready)?.key ?? '');
  }

  /** The folder tabs move with ← → (and Home, End), as tabs do. */
  tabKey(e: KeyboardEvent): void {
    const i = FOLDERS.findIndex((f) => f.key === this.folder()), last = FOLDERS.length - 1;
    const j = e.key === 'ArrowRight' ? (i + 1) % FOLDERS.length : e.key === 'ArrowLeft' ? (i + last) % FOLDERS.length : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1;
    if (j < 0) return;
    e.preventDefault();
    this.pickFolder(FOLDERS[j].key);
    document.getElementById(`nt-tab-${FOLDERS[j].key}`)?.focus();
  }

  /** A program's note keeps "Pang-unawa" on one line. */
  keepWords(s: string): string {
    return s.replace(/-/g, '‑');
  }

  toggleDay(n: number): void {
    const next = new Set(this.days());
    if (next.has(n)) next.delete(n);
    else next.add(n);
    this.days.set(next);
  }

  @HostListener('document:keydown.escape')
  close(): void {
    if (!this.busy()) this.cancelled.emit();
  }

  async create(): Promise<void> {
    if (!this.canNext() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const dates = this.sessions();
    const id = `trk_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const data = {
      center: this.center(),
      program: this.program(),
      source: 'Started in Pocket Lessons',
      asOf: iso(new Date()),
      unused: [],
      sections: {
        cls_1: {
          name: this.className().trim(),
          teacher: this.teacher().trim(),
          dates,
          days: [...this.days()].sort((a, b) => a - b),
          // A name found in the Centralized Database or in Students keeps its child (lid), so no second one is made later.
          rows: this.achievers().map((a, i) => ({ ...a, ...(!this.parents() && this.nameRows()[i].child ? { lid: this.nameRows()[i].child!.id } : {}), marks: '.'.repeat(dates.length), notes: {}, bl: 'No Assessment', ml: 'No Assessment', el: 'No Assessment', anec: '' })),
        },
      },
      cdt: [],
    };
    try {
      await api.post('/trackers', { id, type: this.type(), program: this.program(), title: this.title(), data });
      this.created.emit(id);
    } catch (err) {
      this.error.set(err instanceof ApiError ? err.message : OFFLINE_MESSAGE);
      this.busy.set(false);
    }
  }
}

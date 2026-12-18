import { Component, computed, ElementRef, HostListener, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { api, ApiError, apiMode, OFFLINE_MESSAGE } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { Confirm } from '../../core/confirm';
import { DataService } from '../../core/data.service';
import { Move, MoveOptions, MoveSaved, RowPlace } from '../../core/literacy';
import { aboutMatch, checkedAgainst, checkNames, sourceOf, TypedName } from '../../core/name-check';
import { describeError, Processing, ProcessError } from '../../core/processing';
import { TRACKER_TYPES, typeInfo, typeKeyOf } from '../../core/tracker-types';
import { downloadBlob } from '../../core/xlsx';
import { FormDialog } from '../../shared/form-dialog';
import { MoveDialog } from '../../shared/move-dialog';
import { WaveBand } from '../../shared/wave-band';
import { WaveBg } from '../../shared/wave-bg';
import { FamilyPick, NewTracker } from './new-tracker';
import { PhoneAsk } from './phone-ask';
import { TrackerLinks } from './tracker-links';

/** Each class sheet's names as they were sent, in their order ([surname, first name]). */
const rowNames = (doc: unknown) =>
  Object.fromEntries(
    Object.entries((doc as { sections?: Record<string, { rows?: { sur: string; first: string }[] }> } | null)?.sections ?? {}).map(([k, s]) => [k, (s.rows ?? []).map((r) => [r.sur, r.first])]),
  );

interface TrackerSummary {
  id: string;
  /** AHA's program as a tracker type (Plan 13): it decides the AHA file the tracker exports to. */
  type?: string;
  program: string;
  title: string;
  ownerName: string;
  updatedAt: string;
  /** The teacher who keeps it, the Center Lead or an administrator may move it to the Trash (14 Dec). */
  canTrash?: boolean;
}
interface TrackerFull extends TrackerSummary {
  center?: string;
  schoolYear?: string | null;
  /** The months under its round headings (Plan 13, step 16): the administrator's for its program and year, else AHA's. */
  rounds?: Record<string, string> | null;
  /** Recorded moves by class sheet, newest first (Plan 14, step 8). */
  moves?: Record<string, Move[]>;
  data: unknown;
}
type SaveState = 'saved' | 'saving' | 'error';

/**
 * Attendance & assessment trackers on their own page, like the lesson editor: no side menu, a top bar back to the
 * dashboard with the tracker's name, its save state and its buttons, and the whole rest of the screen for the sheet.
 * The sheet is /tracker/index.html in a frame: this page loads the tracker from the server, hands it over, runs the
 * top bar's buttons in it, and saves every change the teacher makes (a moment after the last one).
 */
@Component({
  selector: 'pl-trackers',
  imports: [DatePipe, RouterLink, FormDialog, MoveDialog, WaveBand, WaveBg, NewTracker, TrackerLinks, PhoneAsk],
  template: `
    <header class="topbar">
      <pl-wave-band variant="bar" />
      <a [routerLink]="home().link" class="tb-back" [title]="'Back to ' + home().label">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg><span class="tb-back-text">{{ home().label }}</span>
      </a>
      <span class="tb-rule" aria-hidden="true"></span>
      <span class="tb-undo">
        <button type="button" class="tb-icon" (click)="act('undo')" [disabled]="state() !== 'ready' || !canUndo()" [title]="undoLabel() ? 'Undo: ' + undoLabel() + ' (Ctrl+Z)' : 'Undo (Ctrl+Z)'" aria-label="Undo">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
        </button>
        <button type="button" class="tb-icon" (click)="act('redo')" [disabled]="state() !== 'ready' || !canRedo()" [title]="redoLabel() ? 'Redo: ' + redoLabel() + ' (Ctrl+Y)' : 'Redo (Ctrl+Y)'" aria-label="Redo">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>
        </button>
      </span>
      <!-- Where it is in AHA's folders, the tracker's name, then where and when; with more than one tracker the name also
           switches between them, grouped the same way. -->
      <div class="tb-name">
        @if (current()) {
          <nav class="tb-crumb" aria-label="Breadcrumb">
            <a [routerLink]="home().link">Trackers</a><span aria-hidden="true">›</span><span>{{ folder() }}</span>
          </nav>
        }
        <div class="tb-pickwrap" [class.switch]="list().length > 1">
          <h1 class="tb-title">
            <span class="tb-title-text">{{ current()?.program || 'Attendance & assessment trackers' }}</span>
            @if (list().length > 1) {
              <svg class="caret" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 9.5l5.5 5.5 5.5-5.5" /></svg>
            }
          </h1>
          @if (list().length > 1) {
            <select class="tb-pick" [value]="current()?.id ?? ''" (change)="go($any($event.target).value)" aria-label="Switch to another tracker" title="Switch to another tracker">
              @for (g of groups(); track g.label) {
                <optgroup [label]="g.label">
                  @for (t of g.rows; track t.id) {
                    <option [value]="t.id" [selected]="t.id === current()?.id">{{ t.title }}@if (wide()) { {{ ' · ' + t.ownerName }} }</option>
                  }
                </optgroup>
              }
            </select>
          }
        </div>
        <span class="tb-sub">{{ subtitle() }}</span>
      </div>
      @if (canCreate()) {
      <button type="button" class="btn btn-ghost btn-sm tb-new" (click)="creating.set(true)" title="Start a tracker for another class or program" aria-label="New tracker">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg><span class="lbl">New tracker</span>
      </button>
      }
      @if (current()) {
        <span class="tb-state" aria-live="polite">
          @switch (save()) {
            @case ('saving') { <span class="pill pill-grey">Saving…</span> }
            @case ('error') { <span class="pill pill-bad" [title]="saveError()">Not saved · will retry</span> }
            @default {
              <span class="pill pill-teal"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 6.5l-10 10-5-5" /></svg>Saved</span>
            }
          }
          <span class="saved">{{ savedAt() | date: 'h:mm a' }}@if (owner()) { · kept by {{ owner() }} }</span>
        </span>
      }
      @if (state() !== 'none' && state() !== 'preview') {
      <div class="tb-end">
        @if (canTrash()) {
          <button type="button" class="tb-icon tb-trash" (click)="moveToTrash($event)" [disabled]="state() !== 'ready'" title="Move to Trash" aria-label="Move this tracker to the Trash">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" /></svg>
          </button>
        }
        @if (!parentsGroup()) {
        <button type="button" class="btn btn-ghost btn-sm" (click)="openLinks()" [disabled]="state() !== 'ready'" title="Link the class sheets to classes and their rows to children">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>
          <span class="lbl">Link to classes</span>
        </button>
        }
        <button type="button" class="btn btn-ghost btn-sm" (click)="act('cancel')" [disabled]="state() !== 'ready'" title="Cancel a class (C)">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v3M16 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM9.5 12.5l5 5M14.5 12.5l-5 5" /></svg>
          <span class="lbl">Cancel a class</span>
        </button>
        <button type="button" class="btn btn-ghost btn-sm" (click)="exportFile($event)" [disabled]="state() !== 'ready'" title="AHA's own file for this program, with this tracker filled in">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 9h16M9 9v11M14 9v11" /></svg>
          <span class="lbl">Export AHA file</span>
        </button>
        <button type="button" class="btn btn-primary btn-sm" (click)="act('mark')" [disabled]="state() !== 'ready' || markDisabled()" title="Mark today (M) · all shortcuts: ?">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v3M16 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8.5 14l2.2 2.2 4.8-4.8" /></svg>
          {{ markLabel() }}
        </button>
      </div>
      }
      @if (modalOpen()) {
        <!-- A pop-up is open in the sheet: the top bar dims with it, and a click here closes it. -->
        <button type="button" class="tb-dim" (click)="act('close')" aria-label="Close the pop-up" tabindex="-1"></button>
      }
    </header>

    <main class="work">
      <pl-wave-bg [class.under-tabs]="state() === 'ready'" />
      @switch (state()) {
        @case ('loading') {
          <p class="msg" role="status">Opening your tracker…</p>
        }
        @case ('none') {
          <div class="empty">
            <span class="empty-ic" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg></span>
            <h2>No tracker yet</h2>
            @if (canCreate()) {
              <p>Start one for your class: pick the program, set the class days, and list your achievers.</p>
              <div class="row"><button type="button" class="btn btn-primary" (click)="creating.set(true)">+ Start a tracker</button><a class="btn btn-ghost" [routerLink]="home().link">Back to {{ home().label }}</a></div>
            } @else {
              <p>Teachers start the trackers for their classes. They appear here once they do.</p>
              <div class="row"><a class="btn btn-ghost" [routerLink]="home().link">Back to {{ home().label }}</a></div>
            }
          </div>
        }
        @case ('preview') {
          <div class="empty">
            <span class="empty-ic" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg></span>
            <h2>Trackers are kept on the server</h2>
            <p>This preview saves in the browser only, so trackers are not shown here.</p>
            <a class="btn btn-ghost" [routerLink]="home().link">Back to {{ home().label }}</a>
          </div>
        }
        @case ('error') {
          <div class="empty" role="alert">
            <span class="empty-ic" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg></span>
            <h2>The tracker did not open</h2>
            <p>{{ error() }}</p>
            <div class="row"><button type="button" class="btn btn-primary" (click)="load()">Try again</button><a class="btn btn-ghost" [routerLink]="home().link">Back to {{ home().label }}</a></div>
          </div>
        }
      }
      @if (state() === 'ready' && current(); as t) {
        <!-- The children on this tracker and the phone app: ask the administrator for codes (18 Dec). -->
        <pl-phone-ask [trackerId]="t.id" [saved]="savedTick()" />
      }
      <iframe #frame [class.shown]="state() === 'ready'" src="/tracker/index.html?embed=1" title="Attendance and assessment tracker"></iframe>
    </main>
    @if (linking() && current(); as t) {
      <pl-tracker-links [trackerId]="t.id" (closed)="linking.set(false)" (saved)="afterLinks()" />
    }
    @if (creating()) {
      <pl-new-tracker (cancelled)="creating.set(false)" (created)="afterCreate($event)" />
    }
    @if (enrolling(); as f) {
      <!-- An Alpabasa finisher joins a TaRL or Achievers English or Math class (Plan 13, step 8). -->
      <pl-form-dialog #ed [title]="'Enrol ' + f.first + ' in a class'" [lead]="f.name + ' · ' + f.cls + ' · reached Reading-Ready'" (closed)="enrolling.set(null)">
        @if (finClasses(); as list) {
          @if (list.length) {
            <label class="field"><span>Class</span>
              <select class="select" (change)="finPick.set($any($event.target).value)" [value]="finPick()">
                @for (c of list; track c.id) { <option [value]="c.id">{{ c.program }} · {{ c.name }}@if (c.schoolYear) { (A.Y. {{ c.schoolYear }}) }</option> }
              </select>
            </label>
            <p class="xn-lead fin-note">Their Alpabasa row, its marks and levels stay in this tracker.</p>
          } @else {
            <p class="xn-lead">There is no TaRL or Achievers English or Math class at this center yet. An administrator adds classes in Classes.</p>
          }
        } @else {
          <p class="msg" role="status">Finding the classes…</p>
        }
        @if (finError()) { <p class="fin-err" role="alert">{{ finError() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="ed.close()">Cancel</button>
          <button type="button" class="btn btn-primary" (click)="enrol(ed)" [disabled]="!finPick() || finBusy()">{{ finBusy() ? 'Enrolling…' : 'Enrol' }}</button>
        </div>
      </pl-form-dialog>
    }
    @if (moving(); as m) {
      <!-- Up a level, or to another program (Plan 14, step 8): kept with the child, and shown in the sheet. -->
      <pl-move-dialog [who]="{ target: m.target }" [options]="m.options" [place]="m.cls" (saved)="moved($event)" (closed)="moving.set(null)" />
    }
    @if (addingParents(); as ap) {
      <!-- ABKS and Suporta Eskwela Club: Super Parents from the center's family records (Plan 13, step 12). -->
      <pl-form-dialog #pd title="Add Super Parents" [lead]="'From the family records · ' + ap.room + ' of AHA’s 50 rows free'" (closed)="addingParents.set(null)">
        @if (parentList(); as list) {
          @if (list.length) {
            <input type="search" class="pq" [value]="parentQuery()" (input)="parentQuery.set($any($event.target).value)" placeholder="Find a parent" aria-label="Find a parent" />
            <div class="plist" role="group" aria-label="Family records">
              @for (f of shownParents(); track f.id) {
                <label class="prow" [class.on]="parentPick().has(f.id)">
                  <input type="checkbox" [checked]="parentPick().has(f.id)" (change)="togglePar(f.id)" />
                  <span class="pn"><b>{{ f.sur }}, {{ f.first }}{{ f.mi ? ' ' + f.mi : '' }}</b>
                    <small>{{ ap.abks ? (f.group || 'No Kababaihan Group in the family record') : (f.teacher || 'No class teacher yet') }}</small></span>
                </label>
              } @empty {
                <p class="fin-note">No parent's name has “{{ parentQuery() }}”.</p>
              }
            </div>
            @if (parentPick().size > ap.room) { <p class="fin-err" role="status">AHA's sheet has {{ ap.room }} rows free: pick {{ ap.room }} at most.</p> }
          } @else {
            <p class="xn-lead fin-note">Every family of this center is in the sheet already, or the center has no family records yet. Someone who is not in the records can be typed in with “Type a name”.</p>
          }
        } @else if (!finError()) {
          <p class="msg" role="status">Finding the family records…</p>
        }
        @if (finError()) { <p class="fin-err" role="alert">{{ finError() }}</p> }
        <div class="dlg-actions">
          <button type="button" class="btn btn-ghost" (click)="pd.close()">Cancel</button>
          <button type="button" class="btn btn-primary" (click)="addParents(pd)" [disabled]="!parentPick().size || parentPick().size > ap.room">
            Add {{ parentPick().size || '' }} Super Parent{{ parentPick().size === 1 ? '' : 's' }}
          </button>
        </div>
      </pl-form-dialog>
    }
    @if (exportNote(); as n) {
      <pl-form-dialog #xn title="AHA’s file is ready" [lead]="n.name" (closed)="exportNote.set(null)">
        <p class="xn-lead">AHA’s file has no place for these, so they stay in Pocket Lessons:</p>
        <ul class="xn-list">
          @for (l of n.lines; track $index) { <li>{{ l }}</li> }
        </ul>
        <div class="dlg-actions"><button type="button" class="btn btn-primary" (click)="xn.close()">OK</button></div>
      </pl-form-dialog>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: var(--screen-h, 100vh); min-height: 520px; background: var(--ground); }

    .topbar {
      flex: none; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 16px; flex-wrap: wrap;
      background: var(--surface); border-bottom: 1px solid var(--line); position: relative; z-index: 6;
    }
    .tb-back {
      display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px 6px 8px; border-radius: 10px; border: 1px solid var(--line);
      color: var(--title); font-weight: 700; font-size: 14px; text-decoration: none; white-space: nowrap; position: relative;
    }
    .tb-back svg path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .tb-back:hover { border-color: var(--accent); background: var(--accent-tint); }
    .tb-rule { width: 1px; height: 30px; background: var(--line); }
    .tb-undo { display: inline-flex; gap: 2px; position: relative; }
    .tb-icon {
      width: 34px; height: 34px; border-radius: 8px; border: 1px solid transparent; background: none; color: var(--ink-2); cursor: pointer;
      display: grid; place-items: center; padding: 0;
    }
    .tb-icon svg path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .tb-icon:hover:not(:disabled) { border-color: var(--line); background: var(--surface-2); color: var(--title); }
    .tb-icon:disabled { opacity: .35; cursor: default; }
    /* The name takes the room that is left (up to its full length), so the bar stays one row on a laptop. */
    .tb-name { display: grid; gap: 1px; flex: 1 1 160px; min-width: 120px; max-width: max-content; position: relative; }
    .tb-crumb { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 11.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); white-space: nowrap; }
    .tb-crumb a { color: var(--accent); text-decoration: none; }
    .tb-crumb a:hover { text-decoration: underline; }
    .tb-pickwrap { position: relative; min-width: 0; }
    .tb-title { display: flex; align-items: center; gap: 6px; min-width: 0; margin: 0; font: 700 21px/1.15 var(--serif); color: var(--title); letter-spacing: -0.01em; }
    .tb-title-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tb-title .caret { flex: none; margin-top: 2px; }
    .tb-title .caret path { fill: none; stroke: var(--icon, #3f7a6b); stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .tb-sub { font-size: 12.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    /* With more than one tracker, the name is the switch: a native list lies over it, invisible. */
    .tb-pickwrap.switch { padding: 1px 8px; margin: -1px -8px; border-radius: 10px; cursor: pointer; }
    .tb-pickwrap.switch:hover { background: var(--surface-2); }
    .tb-pickwrap.switch:focus-within { outline: 2px solid var(--accent); outline-offset: 1px; }
    .tb-pick { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; font: inherit; border: 0; }
    .tb-new { position: relative; display: inline-flex; align-items: center; gap: 6px; }
    .tb-new svg path { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
    .tb-state { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; position: relative; margin-left: auto; }
    .tb-state .pill { display: inline-flex; align-items: center; gap: 5px; }
    .tb-state .pill svg path { fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
    .tb-state .saved { font-size: 13px; color: var(--muted); }
    .pill-bad { background: var(--bad-bg); color: var(--bad); }
    .tb-end { display: flex; align-items: center; gap: 8px; position: relative; }
    .tb-end .btn { display: inline-flex; align-items: center; gap: 7px; }
    .tb-end svg path { fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .tb-trash:hover:not(:disabled) { color: var(--bad); border-color: #ecc8c1; background: var(--bad-bg); }
    .tb-trash:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    @media (pointer: coarse) { .tb-trash { width: 44px; height: 44px; } }
    /* A pop-up is open in the sheet: the same dim as the sheet's own, over the top bar. */
    .tb-dim {
      position: absolute; inset: 0; z-index: 20; border: 0; padding: 0; cursor: default; background: rgba(20, 27, 24, .45);
      backdrop-filter: blur(2px);
    }

    /* The sheet sits on the portal's wave background; its tab row is white, so the waves start under it. */
    .work { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; }
    pl-wave-bg.under-tabs { top: 46px; }
    .work > :not(pl-wave-bg) { position: relative; z-index: 1; }
    iframe { flex: 1; min-height: 0; width: 100%; border: 0; display: none; background: transparent; }
    iframe.shown { display: block; }
    .msg { margin: auto; color: var(--muted); padding: 24px 4px; }
    /* No tracker (or it did not open): one card in the very centre of the page. */
    .empty {
      margin: auto; width: min(520px, calc(100% - 24px)); box-sizing: border-box; padding: 36px 32px 32px; display: grid; gap: 12px; justify-items: center;
      text-align: center; background: #fff; border: 1px solid var(--line); border-radius: 18px; box-shadow: 0 12px 32px rgba(20, 40, 34, .07);
    }
    .empty-ic { width: 60px; height: 60px; border-radius: 50%; display: grid; place-items: center; background: var(--accent-tint, #edf5f0); color: var(--accent, #146b60); }
    .empty h2 { margin: 2px 0 0; font-family: var(--serif); color: var(--title); }
    .empty p { margin: 0; max-width: 40ch; color: var(--muted); line-height: 1.5; }
    .empty .row { justify-content: center; margin-top: 8px; }
    @media (max-width: 599px) { .empty { padding: 28px 18px 22px; } .empty .row .btn { flex: 1 1 100%; } }
    .row { display: flex; gap: 10px; flex-wrap: wrap; }
    .xn-lead { margin: 14px 0 6px; font-weight: 700; color: var(--ink-2); }
    .fin-note { font-weight: 400; color: var(--muted); font-size: 13.5px; }
    .fin-err { margin: 10px 0 0; color: var(--bad); font-weight: 600; }
    .pq { width: 100%; box-sizing: border-box; margin: 14px 0 8px; font: inherit; font-size: 15px; border: 1px solid var(--line-strong); border-radius: 10px; padding: 9px 12px; }
    .pq:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-tint); }
    .plist { display: grid; gap: 2px; max-height: 46vh; overflow: auto; margin: 0 -6px; padding: 2px 6px; }
    .prow { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border-radius: 10px; cursor: pointer; }
    .prow:hover { background: var(--surface-2); }
    .prow.on { background: var(--accent-tint); }
    .prow input { width: 18px; height: 18px; flex: none; accent-color: var(--accent); cursor: pointer; }
    .pn { display: grid; gap: 1px; min-width: 0; }
    .pn b { color: var(--title); font-size: 14.5px; }
    .pn small { color: var(--muted); font-size: 12.5px; }
    .xn-list { margin: 0; padding-left: 20px; display: grid; gap: 5px; max-height: 46vh; overflow: auto; color: var(--ink-2); font-size: 14px; line-height: 1.45; }

    @media (max-width: 1360px) {
      .tb-new { width: 36px; padding: 0; justify-content: center; }
      .tb-new .lbl { display: none; }
    }
    @media (max-width: 1100px) {
      .tb-rule, .saved { display: none; }
      .tb-end { order: 5; flex-basis: 100%; margin-left: 0; flex-wrap: wrap; }
    }
    @media (max-width: 640px) {
      .topbar { gap: 8px; padding: 6px 8px; }
      .tb-back { width: 44px; height: 44px; padding: 0; justify-content: center; gap: 0; }
      .tb-back-text, .tb-sub, .tb-crumb { display: none; }
      .tb-name { flex-basis: 80px; min-width: 80px; }
      .tb-new { width: 44px; }
      .tb-title { font-size: 18px; }
      .tb-end .btn-ghost .lbl { display: none; }
      .tb-end .btn-primary { flex: 1; justify-content: center; }
    }
  `,
})
export class Trackers implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');
  readonly list = signal<TrackerSummary[]>([]);
  readonly current = signal<TrackerFull | null>(null);
  readonly state = signal<'loading' | 'ready' | 'none' | 'error' | 'preview'>('loading');
  readonly error = signal('');
  readonly save = signal<SaveState>('saved');
  readonly saveError = signal('');
  readonly savedAt = signal('');
  /** Goes up after each save: the phone bar reads the tracker's children again. */
  readonly savedTick = signal(0);
  readonly markLabel = signal('Mark today');
  readonly markDisabled = signal(true);
  readonly creating = signal(false);
  /** The "Link to classes" pop-up (Plan 02). */
  readonly linking = signal(false);
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  /** What AHA's file had no place for, after an export (shown in a pop-up). */
  readonly exportNote = signal<{ name: string; lines: string[] } | null>(null);
  readonly undoLabel = signal('');
  /** An Alpabasa finisher being enrolled in a class, the classes they can join, and the one picked. */
  readonly enrolling = signal<{ section: string; row: number; name: string; sur: string; first: string; cls: string } | null>(null);
  readonly finClasses = signal<{ id: string; name: string; program: string; schoolYear: string | null }[] | null>(null);
  readonly finPick = signal('');
  readonly finBusy = signal(false);
  readonly finError = signal('');
  readonly redoLabel = signal('');
  /** The row whose move is being recorded, with what can be chosen for it. */
  readonly moving = signal<{ target: RowPlace; cls: string; options: MoveOptions } | null>(null);
  private readonly data = inject(DataService);
  /** ABKS and Suporta Eskwela Club: the sheet asked for Super Parents from the family records (Plan 13, step 12). */
  readonly addingParents = signal<{ section: string; have: string[]; room: number; abks: boolean } | null>(null);
  readonly parentList = signal<FamilyPick[] | null>(null);
  readonly parentQuery = signal('');
  readonly parentPick = signal<ReadonlySet<string>>(new Set());
  readonly shownParents = computed(() => {
    const q = this.parentQuery().trim().toLowerCase(), ap = this.addingParents();
    const list = this.parentList() ?? [];
    return q ? list.filter((f) => `${f.sur} ${f.first} ${f.mi} ${ap?.abks ? f.group : f.teacher}`.toLowerCase().includes(q)) : list;
  });
  /** Super Parents are the rows (ABKS, Suporta Eskwela Club): there is no class to link. */
  readonly parentsGroup = computed(() => {
    const t = this.current();
    return !!t && !!typeInfo(typeKeyOf(t)).parents;
  });
  /** A centred pop-up (or the phone's bottom sheet) is open in the sheet. */
  readonly modalOpen = signal(false);
  /** Achievers in the classes today, and the classes, as the sheet counts them. */
  readonly counts = signal<{ achievers: number; classes: number } | null>(null);
  /** Under the name: the center and school year (from the title), then the achievers and classes. */
  readonly subtitle = computed(() => {
    const t = this.current(), c = this.counts();
    const rest = t ? t.title.split(' · ').slice(1).join(' · ') : '';
    const n = c ? `${c.achievers} achiever${c.achievers === 1 ? '' : 's'} in ${c.classes} class${c.classes === 1 ? '' : 'es'}` : '';
    return [rest || 'Attendance & Assessment Tracker', n].filter(Boolean).join(' · ');
  });
  /** Who opens this page: a teacher keeps their own trackers; a Center Lead, an M&E Officer or an administrator opens their centers'. */
  private readonly role = computed(() => this.auth.user()?.role ?? 'Teacher');
  readonly wide = computed(() => ['Center Lead', 'M&E Officer', 'Admin'].includes(this.role()));
  /** Administrators and M&E Officers keep no class, so they start no tracker. */
  readonly canCreate = computed(() => this.role() !== 'Admin' && this.role() !== 'M&E Officer');
  /** Where the back button and the breadcrumb go: the Trackers page, set out like AHA's folders. */
  readonly home = computed(() =>
    this.role() === 'Admin'
      ? { link: '/admin/trackers', label: 'Trackers' }
      : this.wide()
        ? { link: '/app/center-trackers', label: 'Trackers' }
        : { link: '/trackers', label: 'Trackers' },
  );
  /** The tracker's AHA folder (ACADS, SP, SSS), for the breadcrumb. */
  readonly folder = computed(() => {
    const t = this.current();
    return t ? typeInfo(typeKeyOf(t)).folder : '';
  });
  /** The switcher's trackers, grouped like AHA's folders: "ACADS › TaRL Pagbasa". */
  readonly groups = computed(() =>
    TRACKER_TYPES.map((x) => ({ label: `${x.folder} › ${x.program}`, rows: this.list().filter((t) => typeKeyOf(t) === x.key) })).filter((g) => g.rows.length),
  );
  /** The tracker open can go to the Trash by this person (its teacher, the Center Lead, an administrator). */
  readonly canTrash = computed(() => {
    const id = this.current()?.id;
    return !!id && !!this.list().find((t) => t.id === id)?.canTrash;
  });
  /** Shown only when the tracker is someone else's (an administrator opening a teacher's tracker). */
  readonly owner = computed(() => {
    const t = this.current();
    return t && t.ownerName !== this.auth.user()?.name ? t.ownerName : '';
  });
  private frameReady = false;
  private pending: unknown = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private saving = false;
  private sub?: Subscription;

  private readonly onMessage = (e: MessageEvent) => {
    const win = this.frame()?.nativeElement.contentWindow;
    if (e.origin !== location.origin || e.source !== win || !e.data) return;
    if (e.data.type === 'ready') {
      this.frameReady = true;
      this.handOver();
    } else if (e.data.type === 'meta') {
      this.markLabel.set(String(e.data.markLabel || 'Mark today'));
      this.markDisabled.set(!!e.data.markDisabled);
      this.canUndo.set(!!e.data.canUndo);
      this.canRedo.set(!!e.data.canRedo);
      this.undoLabel.set(String(e.data.undoLabel || ''));
      this.redoLabel.set(String(e.data.redoLabel || ''));
      const achievers = Number(e.data.achievers), classes = Number(e.data.classes);
      this.counts.set(Number.isFinite(achievers) && Number.isFinite(classes) && classes > 0 ? { achievers, classes } : null);
    } else if (e.data.type === 'enrol') {
      void this.openEnrol(e.data);
    } else if (e.data.type === 'parents') {
      void this.openParents(e.data);
    } else if (e.data.type === 'modal') {
      this.modalOpen.set(!!e.data.open);
    } else if (e.data.type === 'contacts') {
      void this.sendContacts(e.data.lids);
    } else if (e.data.type === 'move') {
      void this.openMove(e.data);
    } else if (e.data.type === 'names') {
      void this.checkName(e.data);
    } else if (e.data.type === 'moveRemove') {
      void this.takeBack(e.data);
    } else if (e.data.type === 'assess') {
      void this.assess(e.data);
    } else if (e.data.type === 'change') {
      this.pending = e.data.doc;
      this.save.set('saving');
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.flush(), 700);
    }
  };

  ngOnInit(): void {
    window.addEventListener('message', this.onMessage);
    this.sub = this.route.paramMap.subscribe((p) => void this.load(p.get('id')));
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.onMessage);
    this.sub?.unsubscribe();
    clearTimeout(this.timer);
    void this.flush();
  }

  async load(wanted: string | null = this.route.snapshot.paramMap.get('id')): Promise<void> {
    if (!apiMode) {
      this.state.set('preview');
      return;
    }
    try {
      if (!this.list().length) {
        this.state.set('loading');
        this.list.set(await api.get<TrackerSummary[]>('/trackers'));
      }
      const rows = this.list();
      // A tracker that is not (or no longer) on the list: the Trackers page, set out like AHA's folders.
      if (!rows.length || !wanted || !rows.some((t) => t.id === wanted)) {
        if (rows.length || wanted) {
          await this.router.navigate([this.home().link]);
          return;
        }
        this.state.set('none');
        return;
      }
      await this.open(wanted);
    } catch (err) {
      this.fail(err);
    }
  }

  /** A new tracker was created: list it, then open it. */
  async afterCreate(id: string): Promise<void> {
    this.creating.set(false);
    this.list.set(await api.get<TrackerSummary[]>('/trackers'));
    await this.router.navigate(['/trackers', id]);
  }

  /** Saves what is waiting first, so the review sees the rows as they are. */
  async openLinks(): Promise<void> {
    clearTimeout(this.timer);
    await this.flush();
    this.linking.set(true);
  }

  /** The links changed the tracker on the server (children's ids, rows of enrolled children): open it again. */
  async afterLinks(): Promise<void> {
    this.linking.set(false);
    const id = this.current()?.id;
    if (!id) return;
    this.state.set('loading');
    this.current.set(null);
    await this.open(id);
  }

  go(id: string): void {
    void this.router.navigate(['/trackers', id]);
  }

  /**
   * The sheet's keyboard shortcuts (P / E / A, the arrows, T, L, M, F, C, ?, Ctrl+Z …) work wherever the focus is: a key
   * pressed on this page's top bar is passed into the sheet, and the focus moves into it for the next keys. Never while
   * typing in a box or with the "+ New tracker" form open; Tab keeps moving between the page's buttons.
   */
  @HostListener('document:keydown', ['$event'])
  passKey(e: KeyboardEvent): void {
    if (this.state() !== 'ready' || this.creating() || this.moving()) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest('input, textarea, select, dialog, [contenteditable="true"]')) return;
    const mod = e.ctrlKey || e.metaKey;
    // Alt only with ↑ and ↓: they move the selected achiever in the list.
    if ((e.altKey && (mod || !['ArrowUp', 'ArrowDown'].includes(e.key))) || (mod && !['z', 'y'].includes(e.key.toLowerCase()))) return;
    // Enter and Space on a focused button or link keep their own meaning.
    if ((e.key === 'Enter' || e.key === ' ') && t?.closest('button, a')) return;
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Delete', 'Backspace', 'F2', 'Escape'];
    if (e.key.length !== 1 && !keys.includes(e.key)) return;
    e.preventDefault();
    const frame = this.frame()?.nativeElement;
    frame?.contentWindow?.postMessage({ type: 'key', key: e.key, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey }, location.origin);
    frame?.focus();
  }

  /**
   * AHA's own file for the tracker's program, made on the server from AHA's copy with only the typed-in cells filled
   * in (Plan 13). The latest changes are saved first, so the file has them.
   */
  async exportFile(event: Event): Promise<void> {
    const t = this.current();
    if (!t) return;
    let name = '';
    let note: string[] = [];
    const r = await this.processing.run({
      title: 'Exporting AHA’s file',
      detail: t.program,
      from: event,
      errorText: describeError,
      run: async () => {
        if (!(await this.settle())) throw new ProcessError('The latest changes are not saved yet, so the file would miss them. Try again in a moment.');
        const f = await api.file(`/trackers/${t.id}/export`);
        name = f.name || `${t.title}.xlsx`;
        note = f.note;
        downloadBlob(f.blob, name);
      },
      done: () => ({ title: 'AHA’s file is ready', detail: name, quiet: note.length > 0 }),
    });
    if (r.ok && note.length) this.exportNote.set({ name, lines: note });
  }

  /** The classes an Alpabasa finisher can join; the latest changes are saved first, so the server has the row. */
  private async openEnrol(d: { section: unknown; row: unknown; name: unknown; sur: unknown; first: unknown; cls: unknown }): Promise<void> {
    const t = this.current();
    if (!t || this.enrolling()) return;
    this.enrolling.set({ section: String(d.section), row: Number(d.row), name: String(d.name), sur: String(d.sur ?? ''), first: String(d.first), cls: String(d.cls) });
    this.finClasses.set(null);
    this.finPick.set('');
    this.finError.set('');
    try {
      await this.settle();
      const r = await api.get<{ classes: { id: string; name: string; program: string; schoolYear: string | null }[] }>(`/trackers/${t.id}/finishers`);
      this.finClasses.set(r.classes);
      this.finPick.set(r.classes[0]?.id ?? '');
    } catch (err) {
      this.finClasses.set([]);
      this.finError.set(err instanceof ApiError ? err.message : OFFLINE_MESSAGE);
    }
  }

  async enrol(dlg: FormDialog): Promise<void> {
    const t = this.current(), f = this.enrolling(), c = this.finClasses()?.find((x) => x.id === this.finPick());
    if (!t || !f || !c || this.finBusy()) return;
    this.finBusy.set(true);
    this.finError.set('');
    try {
      if (!(await this.settle())) throw new ProcessError('The latest changes are not saved yet. Try again in a moment.');
      await api.post(`/trackers/${t.id}/finishers`, { section: f.section, row: f.row, sur: f.sur, first: f.first, classId: c.id });
      // The sheet writes it in its change history, and its Finishers list shows the class.
      this.frame()?.nativeElement.contentWindow?.postMessage({ type: 'enrolled', section: f.section, row: f.row, sur: f.sur, first: f.first, className: c.name, program: c.program }, location.origin);
      dlg.close();
    } catch (err) {
      this.finError.set(err instanceof ApiError || err instanceof ProcessError ? err.message : OFFLINE_MESSAGE);
    } finally {
      this.finBusy.set(false);
    }
  }

  /**
   * A name typed in the sheet, against AHA's Centralized Database and the children in Students (Plan 14, step 13). The
   * sheet shows what was found; nothing found, or no answer, never stops the teacher.
   */
  private async checkName(d: { no: unknown; name?: Partial<TypedName> }): Promise<void> {
    const r = await checkNames([{ sur: String(d.name?.sur ?? ''), first: String(d.name?.first ?? ''), mi: String(d.name?.mi ?? '') }], this.current()?.id);
    const found = r && {
      state: r.names[0].state,
      text: checkedAgainst(r.center),
      matches: r.names[0].matches.map((m) => ({ ...m, about: [sourceOf(m), aboutMatch(m)].filter(Boolean).join(' · ') })),
    };
    this.post({ type: 'names', no: d.no, found });
  }

  private post(message: object): void {
    this.frame()?.nativeElement.contentWindow?.postMessage(message, location.origin);
  }

  /** "Record a move" on an achiever: the latest changes are saved first, so the server has the row as it is. */
  private async openMove(d: { section: unknown; row: unknown; sur: unknown; first: unknown; cls: unknown }): Promise<void> {
    const t = this.current();
    if (!t || this.moving()) return;
    const target: RowPlace = { trackerId: t.id, sheet: String(d.section), row: Number(d.row), sur: String(d.sur ?? ''), first: String(d.first ?? '') };
    try {
      if (!(await this.settle())) throw new ProcessError('The latest changes are not saved yet. Try again in a moment.');
      this.moving.set({ target, cls: String(d.cls ?? ''), options: await this.data.moveOptions({ target }) });
    } catch (err) {
      this.post({ type: 'moveError', text: describeError(err) });
    }
  }

  /** Saved: the sheet shows the move, and greys the row when it went to another program. */
  moved(saved: MoveSaved): void {
    const { target } = this.moving()!;
    this.post({ type: 'moved', section: target.sheet, row: target.row, sur: target.sur, first: target.first, move: saved.move, out: saved.row });
  }

  /** A move recorded by mistake is taken back (the sheet asked first). */
  private async takeBack(d: { id: unknown; section: unknown; row: unknown; sur: unknown; first: unknown }): Promise<void> {
    try {
      if (!(await this.settle())) throw new ProcessError('The latest changes are not saved yet. Try again in a moment.');
      const r = await this.data.removeMove(String(d.id));
      this.post({ type: 'moveRemoved', id: r.id, back: r.back, section: d.section, row: d.row, sur: d.sur, first: d.first });
    } catch (err) {
      this.post({ type: 'moveError', text: describeError(err) });
    }
  }

  /**
   * The For Home Visitation list (Plan 13, step 19): the address and the parent's contact of the children the sheet
   * flags, from their family records. The server answers only for this tracker's rows, and only for the people who may
   * open it. The sheet keeps them on screen; they are never saved in the tracker.
   */
  private async sendContacts(lids: unknown): Promise<void> {
    const t = this.current(), win = this.frame()?.nativeElement.contentWindow;
    if (!t || !win || !Array.isArray(lids)) return;
    const asked = lids.map(String).slice(0, 1000);
    try {
      const r = await api.post<{ contacts: Record<string, { parent: string; phone: string; address: string }> }>(`/trackers/${t.id}/contacts`, { lids: asked });
      win.postMessage({ type: 'contacts', lids: asked, contacts: r.contacts }, location.origin);
    } catch (err) {
      win.postMessage({ type: 'contacts', lids: asked, error: err instanceof ApiError ? err.message : OFFLINE_MESSAGE }, location.origin);
    }
  }

  /**
   * "Assess with AHA's … cards" on a round's level cell (14 Dec): the latest changes are saved first, then the
   * Assessments page opens on that achiever and round. The level the teacher gives there goes into this cell.
   */
  private async assess(d: { section: unknown; row: unknown; round: unknown; sur?: unknown; first?: unknown }): Promise<void> {
    const t = this.current();
    const row = Number(d.row), round = String(d.round);
    if (!t || !Number.isInteger(row) || !['bl', 'ml', 'el'].includes(round)) return;
    await this.settle();
    // The name goes along outside the address, so the row is found even if the list changed places (Plan 14, step 4).
    void this.router.navigate(['/assessment'], {
      queryParams: { tracker: t.id, sheet: String(d.section), row, round, from: 'tracker' },
      state: { rowName: { sur: String(d.sur ?? ''), first: String(d.first ?? '') } },
    });
  }

  /**
   * Into the Trash (14 Dec): out of the lists until it is restored. The latest changes are saved first; the Trackers
   * page then says so, with Undo.
   */
  async moveToTrash(event: Event): Promise<void> {
    const t = this.current();
    if (!t) return;
    const ok = await this.confirm.ask({
      title: 'Move this tracker to the Trash?',
      detail: `“${t.title}” leaves the Trackers page, the Assessments page and phone marking. It stays in the Trash until it is restored or deleted for good.`,
      action: 'Move to Trash',
      icon: 'bin',
    });
    if (!ok) return;
    const r = await this.processing.run({
      title: 'Moving to the Trash',
      detail: t.title,
      from: event,
      quick: true,
      errorText: describeError,
      run: async () => {
        if (!(await this.settle())) throw new ProcessError('The latest changes are not saved yet. Try again in a moment.');
        await api.put(`/trackers/${t.id}/trash`, { trashed: true });
      },
      done: { title: 'Moved to the Trash', detail: t.title },
    });
    if (!r.ok) return;
    this.list.set(this.list().filter((x) => x.id !== t.id));
    this.current.set(null);
    void this.router.navigate([this.home().link], { state: { trashed: { id: t.id, title: t.title } } });
  }

  /** The center's family records that are not in the sheet yet. */
  private async openParents(d: { section: unknown; have: unknown; room: unknown }): Promise<void> {
    const t = this.current();
    if (!t || this.addingParents()) return;
    const have = Array.isArray(d.have) ? d.have.map(String) : [];
    this.addingParents.set({ section: String(d.section), have, room: Math.max(0, Number(d.room) || 0), abks: typeKeyOf(t) === 'abks' });
    this.parentList.set(null);
    this.parentQuery.set('');
    this.parentPick.set(new Set());
    this.finError.set('');
    try {
      const r = await api.get<{ parents: FamilyPick[] }>(`/trackers/families?trackerId=${encodeURIComponent(t.id)}`);
      this.parentList.set(r.parents.filter((f) => !have.includes(f.id)));
    } catch (err) {
      this.finError.set(err instanceof ApiError ? err.message : OFFLINE_MESSAGE);
    }
  }

  togglePar(id: string): void {
    const next = new Set(this.parentPick());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.parentPick.set(next);
  }

  /** The picked parents go into the sheet as rows (it saves them, and writes them in its change history). */
  addParents(dlg: FormDialog): void {
    const ap = this.addingParents(), pick = this.parentPick();
    if (!ap || !pick.size || pick.size > ap.room) return;
    const parents = (this.parentList() ?? []).filter((f) => pick.has(f.id)).map((f) => ({ fam: f.id, sur: f.sur, first: f.first, mi: f.mi, grp: ap.abks ? f.group : f.teacher }));
    this.frame()?.nativeElement.contentWindow?.postMessage({ type: 'addParents', section: ap.section, parents }, location.origin);
    dlg.close();
  }

  /** Waits for a save on its way, then saves what is still waiting. True when everything is saved. */
  private async settle(): Promise<boolean> {
    clearTimeout(this.timer);
    for (let i = 0; i < 50 && this.saving; i++) await new Promise((r) => setTimeout(r, 100));
    if (this.pending !== null && !this.saving) await this.flush();
    return this.pending === null && !this.saving && this.save() !== 'error';
  }

  act(name: 'mark' | 'cancel' | 'undo' | 'redo' | 'close'): void {
    this.frame()?.nativeElement.contentWindow?.postMessage({ type: 'action', name }, location.origin);
    this.frame()?.nativeElement.focus();
  }

  private async open(id: string): Promise<void> {
    if (this.current()?.id === id && this.state() === 'ready') return;
    await this.flush();
    this.state.set('loading');
    this.modalOpen.set(false);
    this.counts.set(null);
    const t = await api.get<TrackerFull>(`/trackers/${id}`);
    this.current.set(t);
    this.savedAt.set(t.updatedAt);
    this.save.set('saved');
    if (this.frameReady) {
      // Another tracker: reload the sheet so it starts clean; it says "ready" again, and gets the tracker then.
      this.frameReady = false;
      this.frame()?.nativeElement.contentWindow?.location.reload();
    } else this.handOver();
  }

  private handOver(): void {
    const t = this.current(), win = this.frame()?.nativeElement.contentWindow;
    if (!t || !this.frameReady || !win) return;
    // From the Trackers page: the class sheet to open (?section=, "sum" is the Summary) and "Continue marking" (?mark=1).
    const q = this.route.snapshot.queryParamMap;
    const open = q.has('section') ? { section: q.get('section'), mark: q.get('mark') === '1' } : null;
    win.postMessage({ type: 'load', doc: t.data, me: { name: this.auth.user()?.name ?? '' }, open, rounds: t.rounds ?? null, moves: t.moves ?? {} }, location.origin);
    this.state.set('ready');
    // Once used, the address loses them: opening the page again starts as usual.
    if (open) void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
  }

  private async flush(): Promise<void> {
    const t = this.current();
    if (!t || this.pending === null || this.saving) return;
    const data = this.pending;
    this.pending = null;
    this.saving = true;
    try {
      const res = await api.put<{ updatedAt: string; lids?: Record<string, (string | null)[]> }>(`/trackers/${t.id}`, { data });
      this.savedAt.set(res.updatedAt);
      // Rows of linked class sheets: the children they are, so the sheet keeps them with its rows.
      // The names that were sent go along: the list may have changed places since (Plan 14, step 4).
      if (res.lids && Object.keys(res.lids).length) this.frame()?.nativeElement.contentWindow?.postMessage({ type: 'lids', lids: res.lids, names: rowNames(data) }, location.origin);
      this.current.set({ ...t, data, updatedAt: res.updatedAt });
      this.savedTick.update((n) => n + 1);
      if (this.pending === null) this.save.set('saved');
    } catch (err) {
      this.pending ??= data; // kept for the next try
      this.save.set('error');
      this.saveError.set(err instanceof ApiError ? err.message : OFFLINE_MESSAGE);
    } finally {
      this.saving = false;
      if (this.pending !== null) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.flush(), 1500);
      }
    }
  }

  private fail(err: unknown): void {
    this.error.set(err instanceof ApiError ? err.message : OFFLINE_MESSAGE);
    this.state.set('error');
  }
}

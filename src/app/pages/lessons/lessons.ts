import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { Confirm } from '../../core/confirm';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ImportDraft, ImportDraftData } from '../../core/import-draft';
import { ImportDialog } from '../../shared/import-dialog';
import { DataService, LessonOrUnit } from '../../core/data.service';
import { LEVELS, Lesson, LessonPage, Level, PACK_LIMIT_BYTES, TRASH_DAYS, Unit, formatBytes, languageLabel, levelName, noClass, onPhones, plural } from '../../core/models';
import { leftForLater, lessonIssues, stillNeeded } from '../../core/lesson-checks';
import { silentParts, withoutSound } from '../../core/lesson-sound';
import { needsVoice } from '../../core/lesson-parts';
import { SUBJECTS, SubjectTheme, subjectIcon, subjectOf } from '../../core/subjects';
import { isActivityPage } from '../../core/play-order';
import { ACTION_ICONS, LessonAction, LessonActions } from '../../shared/lesson-actions';
import { LessonMenu } from '../../shared/lesson-menu';
import { SendDialog } from '../../shared/send-dialog';
import { ArchivePanel } from './archive-panel';
import { TrashPanel } from './trash-panel';

/** The colours of a card whose lesson has no subject yet: quiet greys (the card asks for a subject). */
const NO_SUBJECT: Pick<SubjectTheme, 'deep' | 'main' | 'on' | 'hl' | 'tint' | 'hero' | 'childEn' | 'world'> = {
  deep: '#3e4b45',
  main: '#7f8f88',
  on: '#ffffff',
  hl: '#d5dcd8',
  tint: '#f3f5f3',
  hero: '',
  childEn: '',
  world: '',
};

type Filter = 'all' | 'draft' | 'published';

/** Lesson library (WEB-05). */
@Component({
  selector: 'pl-lessons',
  imports: [RouterLink, FormsModule, DatePipe, ArchivePanel, ImportDialog, LessonMenu, SendDialog, TrashPanel],
  template: `
    <div class="page-head">
      <div>
        <h1>Lessons</h1>
        <p>Short voice lessons for each reading level. Drafts save as you work.</p>
      </div>
      <div class="head-actions">
        <div class="shelves">
          <!-- The Archive: lessons put away for as long as the teacher wants. -->
          <button type="button" class="shelf-btn" (click)="archiveOpen.set(true)" [title]="archiveCount() ? 'Archive (' + archiveCount() + ')' : 'Archive'" [attr.aria-label]="archiveCount() ? 'Archive, ' + plural(archiveCount(), 'item') : 'Archive, empty'">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.archive" /></svg>
          </button>
          <!-- The Trash: lessons moved there wait 30 days before they are deleted for good. -->
          <button type="button" class="shelf-btn" (click)="trashOpen.set(true)" [title]="trashCount() ? 'Trash (' + trashCount() + ')' : 'Trash'" [attr.aria-label]="trashCount() ? 'Trash, ' + plural(trashCount(), 'item') : 'Trash, empty'">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.trash" /></svg>
            @if (trashCount()) { <span class="badge">{{ trashCount() > 99 ? '99+' : trashCount() }}</span> }
          </button>
        </div>
        <a class="btn btn-ghost" routerLink="/edit/new">+ New lesson</a>
        <button type="button" class="btn btn-primary" (click)="importing.set(true)" aria-label="Import a lesson file">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M5 15v4h14v-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <span class="lbl-long">Import a lesson file</span><span class="lbl-short">Import file</span>
        </button>
      </div>
    </div>

    @if (importing()) {
      <pl-import-dialog (closed)="importing.set(false)" (done)="review($event)" />
    }

    @if (trashOpen()) {
      <pl-trash-panel (closed)="trashOpen.set(false)" (restored)="clearMessage()" />
    }

    @if (archiveOpen()) {
      <pl-archive-panel (closed)="archiveOpen.set(false)" />
    }

    @if (sending(); as what) {
      <pl-send-dialog [what]="what" (closed)="sending.set(null)" />
    }

    <!-- "Moved to the Trash", with Undo, at the bottom of the page: in the browser's top layer, above the footer. -->
    <div #msgLayer popover="manual" class="msg-slot" role="status" aria-live="polite">
      @if (message(); as m) {
        <div class="msg">
          <span>{{ m.text }}</span>
          @if (m.undo) { <button type="button" class="msg-undo" (click)="undoMessage()">Undo</button> }
          <button type="button" class="msg-x" (click)="clearMessage()" aria-label="Close the message">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
      }
    </div>

    @if (justCreated(); as u) {
      <div class="toast" role="status">
        <strong>"{{ u.title }}" is ready as drafts in {{ world(u.subject).childEn }} · {{ world(u.subject).world }}.</strong>
        Next: open Part 1, record your voice on each page, and press <em>Preview the Whole Lesson</em> to see it in its world.
      </div>
    }

    @if (shownUnits().length) {
      <h2 class="section-title">Story units</h2>
      <div class="units">
        @for (u of shownUnits(); track u.unit.id) {
          @let w = pal(u.unit.subject);
          <!-- A story unit in the colours of its subject world, with its path of lessons. -->
          <section
            class="ucard"
            [class.fresh]="u.unit.id === unit()"
            [style.--deep]="w.deep"
            [style.--main]="w.main"
            [style.--on]="w.on"
            [style.--hl]="w.hl"
            [style.--tint]="w.tint"
          >
            <div class="u-inner">
              <div class="u-head">
                <span class="medal u-medal" aria-hidden="true">
                  @if (w.hero) {
                    <img [src]="icon(w.hero)" alt="" width="34" height="34" />
                  } @else {
                    <svg width="24" height="24" viewBox="0 0 24 24"><path [attr.d]="askIcon" /></svg>
                  }
                </span>
                <div class="u-text">
                  <h3>{{ u.unit.title }}</h3>
                  <p>
                    {{ lvName(u.unit.level, u.unit.language) }} level · {{ langOf(u.unit.language) }}@if (u.unit.sourceLabel) { · {{ u.unit.sourceLabel }} }@if (u.unit.author) { · by {{ u.unit.author }} }
                  </p>
                </div>
                <pl-lesson-menu class="u-more" [what]="{ kind: 'unit', id: u.unit.id }" (pick)="act({ kind: 'unit', id: u.unit.id }, $event)" />
              </div>
              <div class="u-body">
                <p class="u-meta">
                  @if (u.unit.subject) {
                    <span class="u-world">{{ w.childEn }} · {{ w.world }}</span>
                  } @else {
                    <a class="need" [routerLink]="['/edit', u.lessons[0]?.id]">Choose a subject</a>
                  }
                  <span>{{ plural(u.lessons.length, 'circle') }}@if (u.pages) { · {{ u.recorded }} of {{ plural(u.pages, 'reading page') }} recorded } · {{ u.published }} published</span>
                  @if (u.noClass) {
                    <!-- Their class was removed: the unit can go to another one. -->
                    <button type="button" class="need" (click)="sending.set({ kind: 'unit', id: u.unit.id })">No class: send to a class</button>
                  }
                </p>
                <div class="meter"><span [style.width.%]="u.pages ? (u.recorded / u.pages) * 100 : 0"></span></div>
                <ol class="trail">
                  @for (l of u.lessons; track l.id; let i = $index) {
                    <li [style.--lift.px]="lift(i)">
                      <a [routerLink]="['/edit', l.id]" class="stop" [class.cp]="l.kind === 'checkpoint'" [class.live]="l.status === 'published'" [class.ready]="!notes(l).needs.length">
                        <span class="disc">
                          @if (l.kind === 'checkpoint') {
                            <svg class="star" width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" /></svg>
                          } @else {
                            {{ i + 1 }}
                          }
                        </span>
                        <span class="cap">{{ l.kind === 'checkpoint' ? 'Checkpoint' : 'Part ' + (i + 1) }}</span>
                        <span class="state" [title]="notes(l).all">@for (line of stateLines(l); track $index) { <span>{{ line }}</span> }</span>
                      </a>
                    </li>
                  }
                </ol>
              </div>
            </div>
          </section>
        }
      </div>
      <h2 class="section-title">Single lessons</h2>
    }

    <div class="bar">
      <div class="seg" role="tablist" aria-label="Filter by status">
        @for (f of filters; track f.id) {
          <button type="button" role="tab" [attr.aria-selected]="filter() === f.id" [class.on]="filter() === f.id" (click)="filter.set(f.id)">
            {{ f.label }} <span>{{ count(f.id) }}</span>
          </button>
        }
      </div>
      <div class="right">
        <select class="select" [ngModel]="subject()" (ngModelChange)="subject.set($event)" aria-label="Filter by subject">
          <option value="">All subjects</option>
          @for (s of subjects; track s.key) { <option [value]="s.key">{{ s.childEn }}</option> }
          <option value="none">No subject yet</option>
        </select>
        <select class="select" [ngModel]="level()" (ngModelChange)="level.set($event)" aria-label="Filter by reading level">
          <option value="">All levels</option>
          @for (lv of levels; track lv) { <option [value]="lv">{{ lv }}</option> }
        </select>
        <input class="input" type="search" placeholder="Search lessons" [ngModel]="q()" (ngModelChange)="q.set($event)" aria-label="Search lessons" />
      </div>
    </div>

    @if (shown().length) {
      <div class="grid">
        @for (l of shown(); track l.id) {
          @let w = pal(l.subject);
          @let st = stats(l);
          <!-- In the colours of the lesson's subject world, as the children see it on the phone. The whole card opens
               the lesson (its title link covers it); the "⋯" menu sits above that. -->
          <article class="lcard" [class.bare]="!l.subject" [style.--deep]="w.deep" [style.--main]="w.main" [style.--hl]="w.hl" [style.--tint]="w.tint">
            <div class="lc-inner">
              <div class="lc-head">
                <div class="lc-frame">
                  <div class="lc-pills">
                    @if (l.status === 'published') {
                      <span class="lc-pill status"><svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>Published v{{ l.version }}</span>
                    } @else {
                      <span class="lc-pill status">{{ l.unpublishedAt ? 'Unpublished' : l.publishedAt ? 'Draft of v' + (l.version + 1) : 'Draft' }}</span>
                    }
                    @let nt = notes(l);
                    @if (l.status === 'published' && nt.later) {
                      <span class="lc-pill warn" [title]="nt.all"><b aria-hidden="true">!</b>{{ nt.later }} missing</span>
                    }
                    @if (l.status === 'draft' && nt.needs.length) {
                      <span class="lc-pill warn" [title]="nt.all"><b aria-hidden="true">!</b>{{ needsLine(nt.needs) }}</span>
                    }
                    @if (nt.silent) {
                      <span class="lc-pill quiet" [title]="withoutSound(nt.silent) + ': the child sees a note there and reads the words'"><svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5" /></svg>{{ nt.silent }} without sound</span>
                    }
                    @if (noClass(l)) {
                      <span class="lc-pill warn"><b aria-hidden="true">!</b>No class</span>
                    }
                    <span class="lc-pill lang">{{ langOf(l.language) }}</span>
                  </div>
                  <h2 class="lc-title"><a class="stretch" [routerLink]="['/edit', l.id]">{{ l.title || 'Untitled lesson' }}</a></h2>
                  <p class="lc-goal" [title]="l.objective">{{ l.objective || 'No learning goal yet' }}</p>
                </div>
                <pl-lesson-menu class="lc-more" [what]="{ kind: 'lesson', id: l.id }" (pick)="act({ kind: 'lesson', id: l.id }, $event)" />
              </div>
              <span class="medal lc-medal" aria-hidden="true">
                @if (w.hero) {
                  <img [src]="icon(w.hero)" alt="" width="40" height="40" />
                } @else {
                  <svg width="28" height="28" viewBox="0 0 24 24"><path [attr.d]="askIcon" /></svg>
                }
              </span>
              <div class="lc-body">
                <p class="lc-level">{{ l.numeracyLevel ?? lvName(l.level, l.language) + ' level' }}</p>
                @if (l.subject) {
                  <p class="lc-world" [title]="w.world"><span>{{ subjectName(l.subject) }}</span></p>
                } @else {
                  <p class="lc-world"><span class="need">Choose a subject</span></p>
                }
                @if (noClass(l)) {
                  <!-- Its class was removed: one press sends it to another. -->
                  <button type="button" class="need lc-send" (click)="sending.set({ kind: 'lesson', id: l.id })" [attr.aria-label]="'Send ' + (l.title || 'Untitled lesson') + ' to a class'">Send to a class</button>
                }
                <div class="lc-stats" [style.--n]="st.length">
                  @for (x of st; track x.label) {
                    <div class="lc-stat"><b>{{ x.value }}</b><span>{{ x.label }}</span></div>
                  }
                </div>
                <div class="lc-size">
                  <div class="meter"><span [style.width.%]="pct(l)" [class.over]="data.packBytes(l) > limit"></span></div>
                  <div class="lc-size-row">
                    <span>{{ fmt(data.packBytes(l)) }} of 2 MB</span>
                    <span>updated {{ l.updatedAt | date: 'd MMM' }}</span>
                  </div>
                </div>
              </div>
            </div>
          </article>
        }
      </div>
    } @else {
      <div class="empty">
        <h2 class="serif">No lessons here yet</h2>
        <p>Make your first voice lesson. It takes about 15 minutes.</p>
        <a class="btn btn-primary" routerLink="/edit/new" style="margin-top:14px">Create a lesson</a>
      </div>
    }
  `,
  styles: `
    .head-actions { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
    :host { display: block; position: relative; }
    .shelf-btn path, .lc-pill path, .medal path {
      fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round;
    }
    /* The Archive and the Trash: icons only, before "+ New lesson", so the other buttons stay where they are. */
    .shelves { display: flex; gap: 8px; }
    .shelf-btn {
      position: relative; width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--line-strong); background: var(--surface);
      color: var(--ink-2); cursor: pointer; display: grid; place-items: center; padding: 0;
    }
    .shelf-btn:hover { border-color: var(--accent); color: var(--accent); }
    .shelf-btn:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    .badge {
      position: absolute; top: -7px; right: -7px; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; display: grid; place-items: center;
      background: var(--bad); color: #fff; font: 700 11.5px var(--font); box-shadow: 0 0 0 2px var(--ground, #fff);
    }
    .msg-slot {
      position: fixed; inset: auto auto 20px 50%; transform: translateX(-50%); margin: 0; padding: 0; border: 0; background: transparent; overflow: visible;
      width: max-content; max-width: calc(100% - 32px); pointer-events: none;
    }
    .msg {
      pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 16px; border-radius: 12px;
      background: #141b18; color: #fff; font-size: 14px; line-height: 1.35; box-shadow: 0 16px 40px -16px rgba(20, 27, 24, .6);
      animation: msg-in .18s ease-out both;
    }
    .msg-undo { background: none; border: 0; padding: 6px 8px; border-radius: 6px; color: #f6cc59; font: 700 14px var(--font); cursor: pointer; }
    .msg-x { width: 30px; height: 30px; flex: none; border-radius: 50%; border: 0; padding: 0; display: grid; place-items: center; background: rgba(255, 255, 255, .1); color: #fff; cursor: pointer; }
    .msg-x:hover { background: rgba(255, 255, 255, .18); }
    .msg-x svg path { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }
    .msg-undo:focus-visible, .msg-x:focus-visible { outline: 3px solid #f6cc59; outline-offset: 2px; }
    @keyframes msg-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    .toast { margin-bottom: 18px; padding: 12px 16px; border-radius: var(--r-md); background: var(--mint); color: var(--teal-dark); }
    .section-title { font-family: var(--serif); font-size: 20px; margin: 4px 0 14px; }

    /* ---------- Shared by both cards: the subject's colours (set on the card), the frame, the medallion ---------- */
    .lcard, .ucard {
      --frame: linear-gradient(155deg, color-mix(in srgb, var(--hl) 55%, #fff) 0%, var(--hl) 32%, color-mix(in srgb, var(--hl) 62%, var(--deep)) 68%, color-mix(in srgb, var(--hl) 80%, #fff) 100%);
      --lip: color-mix(in srgb, var(--hl) 48%, var(--deep));
      --ink-soft: color-mix(in srgb, var(--deep) 86%, #fff);
      position: relative; padding: 3px; border-radius: 22px; background: var(--frame);
      box-shadow: 0 5px 0 var(--lip), 0 18px 30px -18px rgba(20, 27, 24, .45);
    }
    /* Before a subject is chosen: a quiet grey card. */
    .lcard.bare { --deep: #3e4b45; --main: #7f8f88; --hl: #d5dcd8; --tint: #f3f5f3; }
    .medal {
      display: grid; place-items: center; border-radius: 50%; background: radial-gradient(circle at 50% 32%, #fff 0 45%, var(--tint) 100%); color: var(--deep);
      box-shadow: 0 0 0 4px var(--hl), 0 4px 0 4px var(--lip), 0 12px 18px -8px rgba(0, 0, 0, .4);
    }
    .medal img { object-fit: contain; }
    .need {
      display: inline-block; padding: 3px 10px; border-radius: 999px; background: var(--warn-bg); color: var(--warn); border: 1px solid #efd99a;
      font: 700 12px var(--font); letter-spacing: 0; text-transform: none; text-decoration: none;
    }
    button.need { cursor: pointer; }
    button.need:hover { border-color: currentColor; }
    button.need:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    /* Above the title link's cover, so it does its own thing. */
    .lc-send { position: relative; z-index: 2; align-self: center; padding: 5px 14px; font-size: 13px; }

    /* ---------- A lesson card ---------- */
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr)); gap: 24px 18px; padding-bottom: 6px; }
    .lcard { transition: transform .22s cubic-bezier(.2, .8, .2, 1), box-shadow .22s cubic-bezier(.2, .8, .2, 1); }
    .lcard:hover { transform: translateY(-3px); box-shadow: 0 8px 0 var(--lip), 0 26px 36px -18px rgba(20, 27, 24, .5); }
    .lc-inner { height: 100%; display: flex; flex-direction: column; border-radius: 19px; background: var(--tint); overflow: hidden; }
    /* The dark band: the world's deepest colour, a soft light from above and a fine lattice. */
    .lc-head { padding: 10px 10px 32px; color: #fff; background:
        radial-gradient(120% 85% at 50% -12%, rgba(255, 255, 255, .16), transparent 60%),
        repeating-linear-gradient(45deg, rgba(255, 255, 255, .055) 0 1px, transparent 1px 13px),
        repeating-linear-gradient(-45deg, rgba(255, 255, 255, .055) 0 1px, transparent 1px 13px),
        var(--deep); }
    .lc-frame {
      display: grid; justify-items: center; gap: 5px; padding: 10px 12px 12px; text-align: center; border-radius: 14px;
      border: 1px solid color-mix(in srgb, var(--hl) 42%, transparent);
    }
    .lc-pills { display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; padding: 0 26px; }
    .lc-pill {
      display: inline-flex; align-items: center; gap: 3px; padding: 4px 8px; border-radius: 999px; white-space: nowrap;
      font: 800 10px/1.1 var(--font); letter-spacing: .06em; text-transform: uppercase;
    }
    .lc-pill.status { background: linear-gradient(180deg, color-mix(in srgb, var(--hl) 70%, #fff), var(--hl)); color: var(--deep); box-shadow: 0 2px 0 var(--lip); }
    .lc-pill.status svg path { stroke-width: 3.2; }
    .lc-pill.warn { background: #fff4d6; color: #7a5200; box-shadow: 0 2px 0 #d9a440; }
    .lc-pill.warn b { font-size: 11px; }
    .lc-pill.quiet { background: #fff; color: #4b5753; box-shadow: 0 2px 0 #b9c4bf; }
    .lc-pill.lang { color: var(--hl); border: 1px solid color-mix(in srgb, var(--hl) 60%, transparent); padding: 3px 8px; }
    .lc-title { margin: 2px 0 0; font: 700 20px/1.2 var(--serif); color: #fff; text-wrap: balance; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .lc-goal {
      margin: 0; font-size: 13px; line-height: 1.4; color: color-mix(in srgb, #fff 80%, var(--deep));
      display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden;
    }
    /* The "⋯" menu, on the dark band of a card or a unit. */
    .lc-more, .u-more { --am-bg: rgba(255, 255, 255, .14); --am-ink: #fff; --am-ink-on: var(--deep); --am-ring: var(--hl); }
    .lc-more { --am-size: 28px; position: absolute; z-index: 2; top: 19px; right: 19px; }
    .u-more { --am-size: 38px; flex: none; }
    /* Above the band (it comes later), below the title link's cover (z-index 1), so it opens the lesson too. */
    .lc-medal { position: relative; width: 56px; height: 56px; margin: -29px auto 0; flex: none; }
    .lc-medal img { width: 34px; height: 34px; }
    .lc-body { flex: 1; display: flex; flex-direction: column; gap: 7px; padding: 8px 14px 14px; text-align: center; color: var(--deep); }
    /* AHA's longer level names ("Maikling Kwento na may Pang-unawa") take a second line rather than being cut. */
    .lc-level { margin: 2px 0 0; font: 700 17px/1.25 var(--serif); color: var(--deep); text-wrap: balance; overflow-wrap: break-word; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    /* The world's name under the level, between two fine rules. */
    .lc-world { margin: -3px 0 0; display: flex; align-items: center; gap: 10px; font: 800 10.5px/1.3 var(--font); letter-spacing: .12em; text-transform: uppercase; color: var(--ink-soft); }
    .lc-world::before, .lc-world::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--hl) 55%, var(--deep))); }
    .lc-world::after { background: linear-gradient(90deg, color-mix(in srgb, var(--hl) 55%, var(--deep)), transparent); }
    .lc-world > span { max-width: 78%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* The numbers and the size sit at the bottom, so cards in a row line up. */
    .lc-stats { display: grid; grid-template-columns: repeat(var(--n, 2), minmax(0, 1fr)); gap: 8px; margin-top: auto; padding-top: 4px; }
    .lc-stat {
      display: grid; gap: 1px; padding: 6px 4px; border-radius: 12px; background: #fff; border: 1px solid color-mix(in srgb, var(--hl) 62%, #fff);
      box-shadow: 0 3px 0 color-mix(in srgb, var(--hl) 62%, var(--deep)), 0 8px 14px -10px rgba(0, 0, 0, .25);
    }
    .lc-stat b { font: 700 18px/1.1 var(--serif); color: var(--deep); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .lc-stat span { font: 800 9.5px/1.2 var(--font); letter-spacing: .1em; text-transform: uppercase; color: var(--ink-soft); }
    .lc-size { display: grid; gap: 5px; margin-top: 3px; }
    .lc-size-row { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--ink-soft); }
    .meter { height: 8px; border-radius: 999px; background: color-mix(in srgb, var(--deep) 12%, #fff); overflow: hidden; box-shadow: inset 0 1px 2px rgba(0, 0, 0, .14); }
    .meter span { display: block; height: 100%; min-width: 8px; border-radius: inherit; background: linear-gradient(90deg, var(--main), color-mix(in srgb, var(--main) 65%, #fff)); }
    .meter span.over { background: var(--bad); }
    /* Cards side by side share the height of their coloured bands, so the medallions and the numbers line up across
       the row (the tallest band sets it; the others centre their words in the extra room). */
    @supports (grid-template-rows: subgrid) {
      .lcard { display: grid; grid-row: span 3; grid-template-rows: subgrid; row-gap: 0; }
      .lc-inner { grid-row: 1 / -1; display: grid; grid-template-rows: subgrid; row-gap: 0; height: auto; }
      .lc-head { display: flex; flex-direction: column; }
      .lc-frame { flex: 1; align-content: center; }
    }
    /* The title link covers the whole card, so the card opens the lesson anywhere it is clicked. */
    .stretch { color: inherit; text-decoration: none; }
    .stretch::after { content: ""; position: absolute; inset: 0; z-index: 1; border-radius: 22px; }
    .stretch:focus-visible { outline: none; }
    .stretch:focus-visible::after { outline: 3px solid var(--accent); outline-offset: 3px; }

    /* ---------- A story unit ---------- */
    .units { display: grid; gap: 22px; margin-bottom: 30px; }
    .ucard.fresh { box-shadow: 0 5px 0 var(--lip), 0 0 0 4px rgba(20, 107, 96, .18), 0 18px 30px -18px rgba(20, 27, 24, .45); }
    .u-inner { border-radius: 19px; background: var(--tint); overflow: hidden; }
    .u-head { display: flex; align-items: center; gap: 16px; padding: 16px 18px; color: #fff; background:
        radial-gradient(120% 120% at 20% -30%, rgba(255, 255, 255, .16), transparent 60%),
        repeating-linear-gradient(45deg, rgba(255, 255, 255, .055) 0 1px, transparent 1px 13px),
        repeating-linear-gradient(-45deg, rgba(255, 255, 255, .055) 0 1px, transparent 1px 13px),
        var(--deep); }
    .u-medal { width: 56px; height: 56px; flex: none; }
    .u-medal img { width: 34px; height: 34px; }
    .u-text { flex: 1; min-width: 0; }
    .u-text h3 { margin: 0; font: 700 23px/1.2 var(--serif); color: #fff; overflow-wrap: anywhere; }
    .u-text p { margin: 3px 0 0; font-size: 13px; color: color-mix(in srgb, #fff 80%, var(--deep)); }
    .u-body { display: grid; gap: 10px; padding: 14px 18px 8px; }
    .u-meta { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; font-size: 13.5px; color: var(--ink-soft); }
    .u-world { font: 800 11px/1.3 var(--font); letter-spacing: .1em; text-transform: uppercase; color: var(--deep); }
    .trail { list-style: none; margin: 4px 0 0; padding: 22px 4px 8px; display: flex; gap: 6px; overflow-x: auto; }
    .trail li { flex: 1 0 108px; display: flex; justify-content: center; transform: translateY(var(--lift, 0)); position: relative; }
    .trail li:not(:last-child)::after {
      content: ""; position: absolute; top: 29px; left: calc(50% + 34px); right: calc(-50% + 34px); border-top: 2px dotted color-mix(in srgb, var(--hl) 50%, var(--deep));
    }
    .stop { display: grid; justify-items: center; gap: 4px; text-decoration: none; color: inherit; text-align: center; }
    .disc {
      width: 58px; height: 58px; border-radius: 50%; display: grid; place-items: center; font: 700 20px var(--font);
      background: #fff; color: var(--ink-soft); border: 2px solid color-mix(in srgb, var(--hl) 60%, var(--deep));
      box-shadow: 0 3px 0 color-mix(in srgb, var(--hl) 55%, var(--deep)); transition: transform .15s;
    }
    .disc .star path { fill: currentColor; stroke: none; }
    .stop:hover .disc { transform: translateY(-2px); }
    .stop:focus-visible { outline: none; }
    .stop:focus-visible .disc { outline: 3px solid var(--accent); outline-offset: 3px; }
    .stop.ready .disc { border-color: var(--main); color: var(--deep); }
    .stop.live .disc { background: var(--main); border-color: var(--main); color: var(--on, #fff); }
    .stop.cp .disc { color: #b8891f; }
    .stop.cp.live .disc { color: #f6cc59; }
    .cap { font-weight: 700; font-size: 14px; color: var(--deep); }
    .state { display: grid; font-size: 12px; line-height: 1.35; color: var(--ink-soft); }
    /* Phones: the menu goes to the unit's corner, as on the lesson cards; the name keeps the row. */
    @media (max-width: 599px) {
      .u-head { padding-right: 64px; }
      .u-more { position: absolute; z-index: 2; top: 16px; right: 16px; }
    }
    /* Phones: the path wraps into an even grid of smaller circles instead of running off the card. */
    @media (max-width: 599px) {
      .trail { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 14px 6px; padding: 12px 0 4px; overflow: visible; }
      .trail li { transform: none; }
      .trail li::after { display: none; }
      .disc { width: 46px; height: 46px; font-size: 17px; }
      .cap { font-size: 13px; }
      .state { font-size: 11.5px; }
    }

    /* ---------- Filters ---------- */
    .bar { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 18px; }
    .seg { display: inline-flex; background: var(--white); border: 1px solid var(--line); border-radius: 999px; padding: 4px; }
    .seg button { border: 0; background: none; border-radius: 999px; padding: 8px 14px; font: 700 14px var(--font); color: var(--muted); cursor: pointer; }
    .seg button span { margin-left: 4px; opacity: .7; }
    .seg button.on { background: var(--accent-tint); color: var(--title); }
    @media (pointer: coarse) { .seg button { min-height: 44px; } }
    .right { display: flex; gap: 10px; }
    .right .select { width: 150px; } .right .input { width: 220px; }
    /* Narrow screens: the two filters side by side, the search on its own full-width line. */
    @media (max-width: 599px) {
      .right { width: 100%; display: grid; grid-template-columns: 1fr 1fr; }
      .right .input, .right .select { width: 100%; min-width: 0; }
      .right .input { grid-column: 1 / -1; }
    }
    @media (prefers-reduced-motion: reduce) {
      .msg { animation: none; }
      .lcard, .disc { transition: none; }
      .lcard:hover, .stop:hover .disc { transform: none; }
    }
    .lbl-short { display: none; }
    /* Phones: the Archive and the Trash beside the page's name, the two main buttons in one even row under it, and
       nothing a teacher needs to read under 12 px. */
    @media (max-width: 599px) {
      .shelves { position: absolute; top: 0; right: 0; }
      .page-head h1 { min-height: 44px; display: flex; align-items: center; padding-right: 104px; }
      .head-actions { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
      .head-actions .btn { padding: 0 10px; }
      .lbl-long { display: none; }
      .lbl-short { display: inline; }
      .badge { font-size: 12px; }
      .lc-pill { font-size: 12px; letter-spacing: .04em; }
      .lc-pill.warn b { font-size: 12px; }
      .lc-world { font-size: 12px; letter-spacing: .08em; }
      .lc-stat span { font-size: 12px; letter-spacing: .02em; }
      .u-world { font-size: 12px; }
      .state { font-size: 12px; }
    }
    @media (pointer: coarse) {
      button.need { position: relative; }
      button.need::after { content: ""; position: absolute; inset: -10px 0; border-radius: 999px; }
    }
  `,
})
export class Lessons {
  readonly data = inject(DataService);
  /** Set after an import, to highlight the new unit. */
  readonly unit = input<string>();
  readonly levels = LEVELS;
  readonly limit = PACK_LIMIT_BYTES;
  readonly fmt = formatBytes;
  readonly filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'draft', label: 'Drafts' },
    { id: 'published', label: 'Published' },
  ];
  readonly filter = signal<Filter>('all');
  readonly level = signal<Level | ''>('');
  readonly subject = signal('');
  /** The import pop-ups (subject first, then the file). */
  readonly importing = signal(false);
  private readonly router = inject(Router);
  private readonly drafts = inject(ImportDraft);
  readonly subjects = SUBJECTS;
  readonly world = subjectOf;
  /** "Tagalog", "Mother tongue · Cebuano". */
  readonly langOf = languageLabel;
  /** AHA's Filipino level names on Filipino lessons, the English ones on the rest. */
  readonly lvName = levelName;
  readonly icon = subjectIcon;
  readonly plural = plural;
  private readonly confirm = inject(Confirm);
  readonly q = signal('');

  readonly justCreated = computed(() => (this.unit() ? this.data.unit(this.unit()!) : undefined));

  private readonly msgLayer = viewChild<ElementRef<HTMLElement>>('msgLayer');

  constructor() {
    // The message layer is shown only while there is a message.
    effect(() => {
      const on = !!this.message();
      const el = this.msgLayer()?.nativeElement;
      if (!el?.showPopover) return;
      if (on && !el.matches(':popover-open')) el.showPopover();
      if (!on && el.matches(':popover-open')) el.hidePopover();
    });
    // Moved to the Trash from the editor: say so here, with Undo.
    const state = (this.router.currentNavigation()?.extras.state ?? history.state) as { trashed?: { kind: 'lesson' | 'unit'; id: string; title: string } } | null;
    const t = state?.trashed;
    if (t && (t.kind === 'unit' ? this.data.trashedUnits() : this.data.trashedLessons()).some((x) => x.id === t.id)) this.showTrashed(t.kind, t.id, t.title);
    inject(DestroyRef).onDestroy(() => clearTimeout(this.messageTimer));
  }

  readonly shownUnits = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.data
      .units()
      .filter((u) => !this.level() || u.level === this.level())
      .filter((u) => this.matchesSubject(u.subject))
      .filter((u) => !q || `${u.title} ${u.author ?? ''}`.toLowerCase().includes(q))
      .map((unit) => {
        const lessons = this.data.unitLessons(unit.id);
        return {
          unit,
          lessons,
          pages: lessons.reduce((s, l) => s + this.voicePages(l.pages), 0),
          recorded: lessons.reduce((s, l) => s + this.recorded(l.pages), 0),
          published: lessons.filter((l) => l.status === 'published').length,
          noClass: lessons.some(noClass),
        };
      });
  });

  readonly shown = computed(() => {
    const q = this.q().trim().toLowerCase();
    return this.data
      .lessons()
      .filter((l) => !this.inUnit(l))
      .filter((l) => this.filter() === 'all' || l.status === this.filter())
      .filter((l) => !this.level() || l.level === this.level())
      .filter((l) => this.matchesSubject(l.subject))
      .filter((l) => !q || `${l.title} ${l.objective}`.toLowerCase().includes(q))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  });

  count(f: Filter): number {
    return this.data.lessons().filter((l) => !this.inUnit(l) && (f === 'all' || l.status === f)).length;
  }

  /** The file was read: review it on the import page. */
  review(d: ImportDraftData): void {
    this.drafts.draft.set(d);
    this.importing.set(false);
    void this.router.navigateByUrl('/app/lessons/import');
  }

  private matchesSubject(key: string | undefined): boolean {
    const f = this.subject();
    return !f || (f === 'none' ? !key : key === f);
  }

  private inUnit(l: Lesson): boolean {
    return !!l.unitId && !!this.data.unit(l.unitId);
  }

  /** A question mark, in the medallion of a card that has no subject yet. */
  readonly askIcon = 'M9.2 9.2a2.9 2.9 0 1 1 4 2.7c-.8.4-1.2 1-1.2 1.9v.5M12 17.6h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z';

  /** The subject's name on a card ("Math", "Science and Health"); its world shows on hover. */
  subjectName(key: string | undefined): string {
    const w = subjectOf(key);
    return w.key === 'general' ? 'General' : w.childEn;
  }

  /** A card's colours: its subject world's (as on the children's phones), or quiet greys before a subject is chosen. */
  pal(key: string | undefined): typeof NO_SUBJECT {
    return key ? subjectOf(key) : NO_SUBJECT;
  }

  /** The numbers on a card: pages always; recorded only with reading pages; activities only when there are some. */
  stats(l: Lesson): { value: string; label: string }[] {
    const out = [{ value: String(l.pages.length), label: l.pages.length === 1 ? 'Page' : 'Pages' }];
    const reading = this.voicePages(l.pages);
    if (reading) out.push({ value: `${this.recorded(l.pages)} of ${reading}`, label: 'Recorded' });
    const acts = l.pages.filter(isActivityPage).length + l.activities.length;
    if (acts) out.push({ value: String(acts), label: acts === 1 ? 'Activity' : 'Activities' });
    return out;
  }

  /** A gentle zig-zag, like a path of stepping stones. */
  lift(i: number): number {
    return [0, -12, 4, -8][i % 4];
  }

  /**
   * What each lesson still needs before it can be published, what is left for later, and the parts without sound (a
   * recording is never needed: core/lesson-sound.ts).
   */
  private readonly allNotes = computed(
    () =>
      new Map(
        this.data.lessons().map((l) => {
          const issues = lessonIssues(l, this.data.packBytes(l), true, this.data.dayMinutes(l));
          const needs = stillNeeded(issues);
          const silent = silentParts(l).length;
          const later = issues.filter((i) => !i.required && i.check !== 'voice');
          const all = [needs.length ? `Needs ${needs.join(', ')}` : '', ...leftForLater(later), silent ? withoutSound(silent) : ''].filter(Boolean).join(' · ');
          return [l.id, { needs, silent, later: later.length, all }] as const;
        }),
      ),
  );
  notes(l: Lesson): { needs: string[]; silent: number; later: number; all: string } {
    return this.allNotes().get(l.id) ?? { needs: [], silent: 0, later: 0, all: '' };
  }
  readonly withoutSound = withoutSound;

  /** "Needs a story source", "Needs 3 things". */
  needsLine(needs: string[]): string {
    return `Needs ${needs.length === 1 ? needs[0] : `${needs.length} things`}`;
  }

  readonly noClass = noClass;
  /** The lesson or unit in the "Send to another class" pop-up. */
  readonly sending = signal<LessonOrUnit | null>(null);

  /** Under a circle of a story unit: where the lesson is, then what it needs or goes without. */
  stateLines(l: Lesson): string[] {
    if (noClass(l)) return ['No class'];
    const n = this.notes(l);
    const silent = n.silent ? [`${n.silent} without sound`] : [];
    if (l.status === 'published') return ['Published', ...(n.later ? [`${n.later} missing`] : []), ...silent];
    if (l.unpublishedAt) return ['Unpublished', ...silent];
    return n.needs.length ? ['Draft', this.needsLine(n.needs)] : ['Ready to publish', ...silent];
  }

  // ---------- The "⋯" menu ----------
  private readonly actions = inject(LessonActions);
  readonly icons = ACTION_ICONS;
  readonly archiveOpen = signal(false);
  readonly archiveCount = computed(() => this.data.archiveItems().length);

  /** What was chosen in the menu of a lesson or a story unit. */
  act(what: LessonOrUnit, { id, from }: { id: LessonAction; from: HTMLElement }): void {
    switch (id) {
      case 'send':
        return this.sending.set(what);
      case 'unpublish':
        return void this.actions.unpublish(what, from);
      case 'copy':
        return void this.actions.copy(what, from);
      case 'archive':
        return void this.actions.archive(what, from);
      case 'trash':
        return void (what.kind === 'unit' ? this.trashUnit(this.data.unit(what.id)!) : this.trashLesson(this.data.lesson(what.id)!));
    }
  }

  // ---------- The Trash ----------
  readonly trashOpen = signal(false);
  readonly trashCount = computed(() => this.data.trash().length);
  /** The message at the bottom: what went to the Trash, with Undo. */
  readonly message = signal<{ text: string; undo?: () => void } | null>(null);
  private messageTimer?: ReturnType<typeof setTimeout>;

  /** Asks first (a published lesson leaves the family phones), then offers Undo. */
  async trashLesson(l: Lesson): Promise<void> {
    const name = l.title || 'Untitled lesson';
    const live = onPhones(l);
    const ok = await this.confirm.ask({
      title: 'Move this lesson to the Trash?',
      detail: `“${name}”${live ? ' leaves the family phones at their next check-in.' : ''} You can restore it from the Trash for ${TRASH_DAYS} days; after that it is deleted for good.`,
      action: 'Move to Trash',
    });
    if (!ok) return;
    this.data.trashLesson(l.id);
    this.showTrashed('lesson', l.id, name);
  }

  /** A whole unit, with every lesson in it. */
  async trashUnit(u: Unit): Promise<void> {
    const n = this.data.unitLessons(u.id).length;
    const live = this.data.unitLessons(u.id).some(onPhones);
    const ok = await this.confirm.ask({
      title: 'Move this unit to the Trash?',
      detail: `“${u.title}” and its ${plural(n, 'lesson')} go to the Trash${live ? ' and leave the family phones at their next check-in' : ''}. You can restore them together for ${TRASH_DAYS} days.`,
      action: 'Move to Trash',
    });
    if (!ok) return;
    this.data.trashUnit(u.id);
    this.showTrashed('unit', u.id, u.title);
  }

  private showTrashed(kind: 'lesson' | 'unit', id: string, title: string): void {
    this.say(`“${title}” moved to the Trash.`, () => (kind === 'unit' ? this.data.restoreUnit(id) : this.data.restoreLesson(id)));
  }

  private say(text: string, undo?: () => void): void {
    clearTimeout(this.messageTimer);
    this.message.set({ text, undo });
    this.messageTimer = setTimeout(() => this.clearMessage(), 10_000);
  }

  undoMessage(): void {
    this.message()?.undo?.();
    this.clearMessage();
  }

  clearMessage(): void {
    clearTimeout(this.messageTimer);
    this.message.set(null);
  }

  /** Reading pages with the teacher's voice. */
  recorded(pages: LessonPage[]): number {
    return pages.filter((p) => needsVoice(p) && p.audioId).length;
  }

  /** Reading pages: the pages that need the teacher's voice (not those published without sound on purpose). */
  voicePages(pages: LessonPage[]): number {
    return pages.filter((p) => needsVoice(p) && p.voice !== 'none').length;
  }

  pct(l: Parameters<DataService['packBytes']>[0]): number {
    return Math.min(100, (this.data.packBytes(l) / PACK_LIMIT_BYTES) * 100);
  }
}

import { DatePipe } from '@angular/common';
import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OwnWork } from '../core/class-results';
import { OwnEntry } from '../core/models';
import { PaperCheck } from './paper-check';

/** Shown first; "Show more" adds as many again. */
const STEP = 6;

/**
 * What a child wrote in one activity: the words side by side, then each sentence on its own line. An answer to a question
 * (core/child-tasks.ts) stands under that question: what they chose, rated or wrote.
 */
@Component({
  selector: 'pl-own-words',
  template: `
    @if (words().length) { <p class="w">@for (e of words(); track $index) { <span [class.main]="e.k === 'main'">{{ e.t }}</span> }</p> }
    @for (e of sentences(); track $index) { <p class="s">{{ e.t }}@if (e.by) { <small>by someone at home</small> }</p> }
    @if (answers().length) {
      <dl>
        @for (e of answers(); track $index) { <div><dt>{{ e.q }}</dt><dd [class.short]="e.k !== 'sentence'">{{ e.t }}</dd></div> }
      </dl>
    }
  `,
  styles: `
    :host { display: grid; gap: 4px; min-width: 0; }
    p { margin: 0; }
    .w { display: flex; flex-wrap: wrap; gap: 4px 6px; }
    .w span { padding: 1px 10px; border-radius: 999px; background: var(--accent-tint); border: 1px solid var(--accent-tint-2); color: var(--title); font-size: 13.5px; font-weight: 600; overflow-wrap: anywhere; }
    .w .main { background: var(--accent); border-color: var(--accent); color: #fff; }
    .s { padding-left: 10px; border-left: 3px solid var(--accent-tint-2); font-size: 14px; line-height: 1.45; color: var(--ink); overflow-wrap: anywhere; }
    .s small { margin-left: 6px; color: var(--muted); font-size: 12px; }
    dl { margin: 0; display: grid; gap: 8px; }
    dt { font-size: 13px; line-height: 1.4; color: var(--ink-2); overflow-wrap: anywhere; }
    dd { margin: 2px 0 0; font-size: 14px; font-weight: 600; line-height: 1.45; color: var(--ink); overflow-wrap: anywhere; white-space: pre-line; }
    dd.short { width: fit-content; max-width: 100%; padding: 1px 10px; border-radius: 12px; background: var(--accent-tint); color: var(--title); }
  `,
})
export class OwnWords {
  readonly own = input.required<OwnEntry[]>();
  readonly words = computed(() => this.own().filter((e) => !e.q && e.k !== 'sentence'));
  readonly sentences = computed(() => this.own().filter((e) => !e.q && e.k === 'sentence'));
  readonly answers = computed(() => this.own().filter((e) => e.q));
}

/** What children wrote in the talking and writing activities, newest first, each with the teacher's check beside it. */
@Component({
  selector: 'pl-own-words-list',
  imports: [DatePipe, RouterLink, OwnWords, PaperCheck],
  template: `
    <ul>
      @for (w of shown(); track w.resultId + w.page) {
        <li>
          <div class="hd">
            <a class="name" [routerLink]="['/app/learners', w.learnerId]">{{ w.child }}</a>
            <span class="small muted">{{ w.title }} · {{ w.lesson }} · {{ w.at | date: 'd MMM, h:mm a' }}</span>
          </div>
          <pl-own-words [own]="w.own" />
          <pl-paper-check [resultId]="w.resultId" [page]="w.page" [items]="w.items" [checked]="w.checked" [activity]="w.title" />
        </li>
      }
    </ul>
    @if (rows().length > count()) { <button type="button" class="btn btn-ghost btn-sm more" (click)="count.set(count() + step)">Show {{ rows().length - count() < step ? rows().length - count() : step }} more</button> }
  `,
  styles: `
    ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 12px; }
    li { display: grid; gap: 8px; align-content: start; justify-items: start; padding: 12px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--white); }
    .hd { display: grid; gap: 1px; }
    .name { font-weight: 700; text-decoration: none; font-size: 15px; }
    .more { margin-top: 12px; }
  `,
})
export class OwnWordsList {
  readonly rows = input.required<OwnWork[]>();
  readonly step = STEP;
  readonly count = signal(STEP);
  readonly shown = computed(() => this.rows().slice(0, this.count()));
}

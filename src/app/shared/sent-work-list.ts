import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { paperOf } from '../core/class-results';
import { Confirm } from '../core/confirm';
import { DataService } from '../core/data.service';
import { formalName } from '../core/admin-models';
import { SentWork } from '../core/models';
import { clock } from '../core/part-timers';
import { Processing } from '../core/processing';
import { SentWorkFiles } from '../core/sent-work';
import { FormDialog } from './form-dialog';
import { PaperCheck } from './paper-check';

/** Shown first; "Show more" adds as many again. */
const STEP = 6;

/**
 * What parents sent from the parent area, newest first (Plans 11 and 12): a photo of the written work, opened large and
 * checked beside it ("Checked: 4 of 5 right"), and a recording of the child reading a page, played here.
 */
@Component({
  selector: 'pl-sent-work-list',
  imports: [DatePipe, RouterLink, FormDialog, PaperCheck],
  template: `
    <ul class="sent">
      @for (w of shown(); track w.id) {
        <li>
          @if (w.kind === 'photo') {
            <button type="button" class="pic" (click)="open.set(w.id)" [attr.aria-label]="'Open the photo: ' + w.title + ', ' + w.child">
              @if (urls()[w.id]; as u) { <img [src]="u" alt="" /> }
              @else { <span class="wait">{{ failed()[w.id] ? 'Not found' : '…' }}</span> }
            </button>
          } @else {
            <span class="mic" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM6 11v1a6 6 0 0 0 12 0v-1M12 18v3" /></svg>
            </span>
          }
          <div class="txt">
            @if (child()) { <a class="name" [routerLink]="['/app/learners', w.learnerId]">{{ w.child }}</a> }
            <strong class="what">{{ w.what }}</strong>
            <span class="small muted">{{ w.lesson }} · {{ w.takenAt | date: 'd MMM, h:mm a' }}</span>
            @if (w.kind === 'photo') {
              @if (w.paper; as p) { <pl-paper-check [resultId]="p.resultId" [page]="w.page" [items]="p.items" [checked]="p.checked" [activity]="p.title" /> }
            } @else if (playing() === w.id && urls()[w.id]) {
              <audio controls autoplay [src]="urls()[w.id]"></audio>
            } @else {
              <button type="button" class="btn btn-ghost btn-sm play" (click)="play(w.id)" [disabled]="loading() === w.id">
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor" /></svg>
                {{ loading() === w.id ? 'Getting it…' : failed()[w.id] ? 'Not found' : 'Listen' }}{{ w.seconds ? ' · ' + clock(w.seconds) : '' }}
              </button>
            }
          </div>
          <button type="button" class="rm tap-area" (click)="remove(w, $event)" [attr.aria-label]="'Remove the ' + (w.kind === 'photo' ? 'photo' : 'recording') + ' of ' + w.child">Remove</button>
        </li>
      }
    </ul>
    @if (rows().length > count()) {
      <button type="button" class="btn btn-ghost btn-sm more" (click)="count.set(count() + step)">Show {{ more() }} more</button>
    }

    @if (opened(); as w) {
      <pl-form-dialog #fd [title]="w.child" [lead]="w.what + ' · ' + w.lesson" [wide]="true" (closed)="open.set(null)">
        <div class="view" [class.zoom]="zoom()">
          @if (urls()[w.id]; as u) { <img [src]="u" [alt]="'Written work: ' + w.what" (click)="zoom.set(!zoom())" /> }
          @else { <p class="muted">{{ failed()[w.id] ? 'The photo could not be opened. Close it and try again.' : 'Opening the photo…' }}</p> }
        </div>
        <div class="dlg-actions">
          <button type="button" class="btn btn-danger start" (click)="remove(w, $event)">Remove photo</button>
          @if (w.paper; as p) { <pl-paper-check [resultId]="p.resultId" [page]="w.page" [items]="p.items" [checked]="p.checked" [activity]="p.title" /> }
          @else { <span class="small muted">The lesson’s result has not arrived yet: check it once it does.</span> }
          <button type="button" class="btn btn-primary" (click)="fd.close()">Done</button>
        </div>
      </pl-form-dialog>
    }
  `,
  styles: `
    .sent { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 12px; }
    li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px; align-items: start; padding: 12px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--white); }
    .pic { width: 84px; height: 84px; padding: 0; border: 1px solid var(--line-strong, var(--line)); border-radius: 10px; overflow: hidden; background: var(--cream-2); cursor: zoom-in; display: grid; place-items: center; }
    .pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .wait { font-size: 12px; color: var(--muted); }
    .mic { width: 84px; height: 84px; border-radius: 10px; display: grid; place-items: center; background: var(--mint); color: var(--teal-dark); }
    .txt { display: grid; gap: 4px; justify-items: start; min-width: 0; }
    .name { font-weight: 700; text-decoration: none; font-size: 15px; }
    .what { font-weight: 600; font-size: 14px; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    audio { width: 100%; min-width: 0; height: 40px; }
    .rm { border: 0; background: none; color: var(--muted); font: 700 12.5px var(--font); cursor: pointer; padding: 2px 4px; border-radius: 6px; }
    .rm:hover { color: var(--red); text-decoration: underline; }
    .more { margin-top: 12px; }
    /* Small phones: a smaller picture, and the text uses the whole width under Remove. */
    @media (max-width: 479px) {
      li { position: relative; grid-template-columns: auto minmax(0, 1fr); }
      .pic, .mic { width: 64px; height: 64px; }
      .name, .txt > .what:first-child { padding-right: 62px; }
      .rm { position: absolute; top: 12px; right: 10px; }
    }
    .view { display: grid; place-items: center; min-height: 200px; max-height: 64vh; overflow: auto; border-radius: 12px; background: var(--cream-2); }
    .view img { max-width: 100%; max-height: 64vh; display: block; cursor: zoom-in; }
    .view.zoom { place-items: start; }
    .view.zoom img { max-width: none; max-height: none; width: 180%; cursor: zoom-out; }
  `,
})
export class SentWorkList {
  private readonly data = inject(DataService);
  private readonly files = inject(SentWorkFiles);
  private readonly confirm = inject(Confirm);
  private readonly processing = inject(Processing);
  readonly items = input.required<SentWork[]>();
  /** With the child's name (the class results); off on the child's own page. */
  readonly child = input(true);

  readonly clock = clock;
  readonly step = STEP;
  readonly count = signal(STEP);
  readonly open = signal<string | null>(null);
  readonly zoom = signal(false);
  readonly playing = signal<string | null>(null);
  readonly loading = signal<string | null>(null);
  readonly urls = signal<Record<string, string>>({});
  readonly failed = signal<Record<string, boolean>>({});

  readonly rows = computed(() => {
    const lessons = new Map(this.data.keptLessons().map((l) => [l.id, l]));
    const names = new Map(this.data.learners().map((l) => [l.id, formalName(l)]));
    return this.items().map((w) => {
      const lesson = lessons.get(w.lessonId);
      const page = lesson?.pages.findIndex((p) => p.id === w.page) ?? -1;
      const reading = w.kind === 'reading';
      return {
        ...w,
        child: names.get(w.learnerId) ?? 'A child',
        lesson: lesson?.title || 'A lesson that was removed',
        what: reading ? `${page >= 0 ? `Page ${page + 1}` : 'Reading'}${w.title ? ` · ${w.title}` : ''}` : w.title || 'Written work',
        paper: paperOf(w, this.data.results()),
      };
    });
  });
  readonly shown = computed(() => this.rows().slice(0, this.count()));
  readonly more = computed(() => Math.min(STEP, this.rows().length - this.count()));
  readonly opened = computed(() => this.rows().find((w) => w.id === this.open()));

  constructor() {
    // The photos on view load by themselves; a recording is downloaded when the teacher taps Listen.
    effect(() => {
      const photos = this.shown().filter((w) => w.kind === 'photo').map((w) => w.id);
      untracked(() => photos.forEach((id) => void this.load(id)));
    });
    effect(() => {
      if (this.open() === null) untracked(() => this.zoom.set(false));
    });
  }

  private async load(id: string): Promise<boolean> {
    if (this.urls()[id]) return true;
    try {
      const url = await this.files.url(id);
      this.urls.update((u) => ({ ...u, [id]: url }));
      return true;
    } catch {
      this.failed.update((f) => ({ ...f, [id]: true }));
      return false;
    }
  }

  async play(id: string): Promise<void> {
    this.loading.set(id);
    if (await this.load(id)) this.playing.set(id);
    this.loading.set(null);
  }

  async remove(w: { id: string; kind: string; child: string }, event?: Event): Promise<void> {
    const what = w.kind === 'photo' ? 'photo' : 'recording';
    const ok = await this.confirm.ask({
      title: `Remove this ${what}?`,
      detail: w.kind === 'photo' ? 'For a photo that shows the child, or the wrong page. Only the written work is photographed.' : 'For a recording that is not the child reading.',
      warning: 'It is deleted from the server. This cannot be undone.',
      action: `Remove ${what}`,
    });
    if (!ok) return;
    await this.processing.run({
      title: `Removing the ${what}`,
      detail: w.child,
      from: event,
      run: async () => {
        await this.data.removeSentWork(w.id);
        this.open.set(null);
        this.files.drop(w.id);
      },
      done: { title: `The ${what} was removed`, detail: w.child },
    });
  }
}

import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { lessonParts, PAGE_KIND_LABEL, PageKind, pageKind } from '../../core/lesson-parts';
import { partNote, TemplateKey, templateLesson, templatesFor, TEMPLATES } from '../../core/lesson-templates';
import { RoutineTime, suggestedTime } from '../../core/part-timers';
import { SUBJECTS, SubjectKey, subjectIcon, subjectOf } from '../../core/subjects';
import { WaveBg } from '../../shared/wave-bg';
import { PageThumb } from './page-thumb';

/** A part of a start, as its row shows it: its name, the line under it, its pages and AHA's suggested minutes. */
interface StartPart {
  name: string;
  note: string;
  pages: { kind: PageKind; label: string }[];
  minutes: number | null;
}

/** A start (a template): what it makes, part by part. */
interface Start {
  key: TemplateKey;
  parts: StartPart[];
  pages: number;
}

/** "To-Do" and "Warm-up" stay on one line. */
const keepHyphens = (s: string) => s.replace(/-/g, '‑');

/**
 * A new lesson, in two steps: first its subject world (as in the import), then how it starts. Each start shows what it
 * makes: how many parts and pages, each part with its name and the page it starts with (Option 2 of the 15 Dec 2026
 * mock-ups). AHA's routine is one start with its English or Filipino part names. Nothing is saved until both are
 * chosen; then the editor makes the lesson.
 */
@Component({
  selector: 'pl-new-lesson',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, WaveBg, PageThumb],
  styleUrl: './new-lesson.scss',
  template: `
    <!-- The portal's soft green essence: it stays put while the steps scroll over it. -->
    <pl-wave-bg />
    <div class="start-scroll">
      <div class="start-wrap" [class.wide]="!!chosen()">
        @if (!chosen()) {
          <h1 class="start-title">Which subject is this lesson for?</h1>
          <p class="start-lead">Step 1 of 2. Children find the lesson in this subject’s world on their phones. You can change it later in Lesson Details.</p>
          <div class="subj-grid" role="list">
            @for (s of subjects; track s.key) {
              <button
                type="button"
                role="listitem"
                class="subj-tile"
                [style.--deep]="s.deep"
                [style.--main]="s.main"
                [style.--hl]="s.hl"
                [style.--tint]="s.tint"
                (click)="choose(s.key)"
              >
                <span class="st-band" aria-hidden="true"></span>
                <span class="st-medal" aria-hidden="true"><img [src]="icon(s.hero)" alt="" width="34" height="34" /></span>
                <strong>{{ name(s.key) }}</strong>
                <span class="st-world">{{ s.world }}</span>
              </button>
            }
          </div>
          <p class="small muted start-import">Have an AHA worksheet or a story file? <a class="tap-area" routerLink="/app/lessons/import">Import a lesson file</a> instead.</p>
        } @else {
          @let w = theme();
          <div class="start-subject" [style.--deep]="w.deep" [style.--hl]="w.hl" [style.--tint]="w.tint">
            <span class="st-medal small" aria-hidden="true"><img [src]="icon(w.hero)" alt="" width="24" height="24" /></span>
            <span class="ss-text"><strong>{{ name(w.key) }}</strong><span>{{ w.world }}</span></span>
            <button type="button" class="ss-change" (click)="chosen.set(null)">Change subject</button>
          </div>
          <h1 class="start-title">How do you want to start?</h1>
          <p class="start-lead">Step 2 of 2. A lesson is made of parts, and each part holds its pages. Start from one of these, then change anything in it.</p>

          <!-- How many parts and pages a start makes: the first thing read on each row. -->
          <ng-template #count let-s>
            <p class="np-count" [class.zero]="!s.parts.length">
              <!-- The space keeps "7 parts" two words for screen readers and copying (the gap is drawn by the flex layout). -->
              <span><b>{{ s.parts.length }}</b> {{ s.parts.length === 1 ? 'part' : 'parts' }}</span>
              <span><b>{{ s.pages }}</b> {{ s.pages === 1 ? 'page' : 'pages' }}</span>
            </p>
          </ng-template>

          <!-- One row per start, the same columns on every row, so the starts' lengths compare at a glance. -->
          <div class="np-list" [style.--cols]="cols()">
            @if (routine(); as r) {
              <section class="np-row rec" aria-labelledby="np-aha">
                <span class="np-flag"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 12.5 4 4 9-9.5" /></svg>AHA’s standard · recommended</span>
                <div class="np-info">
                  <h2 id="np-aha">{{ title('aha') }}</h2>
                  <p>AHA’s {{ r.parts.length }} parts in AHA’s order, one page each to start. Remove the parts you don’t need.</p>
                  @if (offersEnglish()) {
                    <div class="np-names">
                      <span class="np-names-label" id="np-names">Part names</span>
                      <div class="np-seg" role="group" aria-labelledby="np-names">
                        <button type="button" [class.on]="english()" [attr.aria-pressed]="english()" (click)="english.set(true)">English</button>
                        <button type="button" [class.on]="!english()" [attr.aria-pressed]="!english()" (click)="english.set(false)">Filipino</button>
                      </div>
                      <small>AHA uses the English names for English and Math.</small>
                    </div>
                  }
                </div>
                <ol class="np-strip track" aria-label="The parts, in order">
                  @for (p of r.parts; track $index) {
                    <li class="np-stop part">
                      <span class="np-dot" aria-hidden="true">{{ $index + 1 }}</span>
                      <b>{{ p.name }}</b>
                      <small>{{ p.note }}</small>
                      <span class="np-pg">
                        @if (p.minutes; as m) {
                          <span class="np-time" title="AHA’s suggested time for this part. The editor sets it with “Use AHA’s suggested times”.">
                            <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>{{ m }} min
                          </span>
                        }
                        <pl-page-thumb [kind]="p.pages[0].kind" />
                      </span>
                      <em>{{ p.pages[0].label }}</em>
                    </li>
                  }
                </ol>
                <div class="np-side">
                  <ng-container *ngTemplateOutlet="count; context: { $implicit: r }" />
                  <button
                    type="button"
                    class="btn btn-primary np-go"
                    autofocus
                    (click)="pick(r.key)"
                    [attr.aria-label]="'Start with the AHA Lesson Routine, ' + (r.key === 'aha-en' ? 'English' : 'Filipino') + ' part names'"
                  >
                    Start<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13.5" /><path d="m13 6.5 5.5 5.5-5.5 5.5" /></svg>
                  </button>
                </div>
              </section>
            }
            @if (story(); as s) {
              <section class="np-row" aria-labelledby="np-story">
                <div class="np-info">
                  <h2 id="np-story">{{ title('story') }}</h2>
                  <p>A short story on three reading pages, each with its picture and your voice.</p>
                </div>
                <div class="np-strip">
                  @for (p of s.parts; track $index) {
                    <div class="np-group" [style.grid-column]="'span ' + p.pages.length">
                      <div class="np-group-head">
                        <span class="np-dot" aria-hidden="true">{{ $index + 1 }}</span><b>{{ p.name }}</b><small>{{ p.note }}</small>
                      </div>
                      <ol class="np-pages" [style.--n]="p.pages.length" [attr.aria-label]="p.name + ', ' + p.pages.length + ' pages'">
                        @for (pg of p.pages; track $index) {
                          <li class="np-stop page"><pl-page-thumb [kind]="pg.kind" /><em>{{ pg.label }} {{ $index + 1 }}</em></li>
                        }
                      </ol>
                    </div>
                  }
                </div>
                <div class="np-side">
                  <ng-container *ngTemplateOutlet="count; context: { $implicit: s }" />
                  <button type="button" class="btn btn-ghost np-go" (click)="pick(s.key)" aria-label="Start a story lesson">Start</button>
                </div>
              </section>
            }
            @if (blank(); as b) {
              <section class="np-row void" aria-labelledby="np-blank">
                <div class="np-info">
                  <h2 id="np-blank">{{ title('blank') }}</h2>
                  <p>Nothing in it yet. Add parts, pages and activities from the ribbon, in any order.</p>
                </div>
                <div class="np-strip">
                  <div class="np-stop slot"><pl-page-thumb kind="empty" /></div>
                  <div class="np-none"><b>No parts yet</b><small>The parts you add line up here, in the order you choose.</small></div>
                </div>
                <div class="np-side">
                  <ng-container *ngTemplateOutlet="count; context: { $implicit: b }" />
                  <button type="button" class="btn btn-ghost np-go" (click)="pick(b.key)" aria-label="Start an empty lesson">Start</button>
                </div>
              </section>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class NewLesson {
  /** Both chosen: the editor makes the lesson. */
  readonly start = output<{ template: TemplateKey; subject: SubjectKey }>();
  /** AHA's suggested part times (the administrator's list), shown on the parts they belong to. */
  readonly routineTimes = input<readonly RoutineTime[]>([]);

  readonly subjects = SUBJECTS;
  readonly icon = subjectIcon;
  readonly chosen = signal<SubjectKey | null>(null);
  readonly theme = computed(() => subjectOf(this.chosen()));
  /** The starts that suit the subject (AHA's routine first; its English names only for English and Math). */
  readonly templates = computed(() => templatesFor(this.chosen()));
  /** English and Math lessons can use AHA's English part names (Q31): the switch shows only there. */
  readonly offersEnglish = computed(() => this.has('aha-en'));
  /** The routine's part names: English first where they are offered. */
  readonly english = signal(true);
  readonly routine = computed(() => (this.has('aha') ? this.startOf(this.offersEnglish() && this.english() ? 'aha-en' : 'aha') : null));
  readonly story = computed(() => (this.has('story') ? this.startOf('story') : null));
  readonly blank = computed(() => (this.has('blank') ? this.startOf('blank') : null));
  /** One column per page of the longest start (AHA's routine: 7), so the rows' pages line up. */
  readonly cols = computed(() => Math.max(1, ...[this.routine(), this.story(), this.blank()].map((s) => s?.pages ?? 0)));

  /** The subject's name for teachers ("General" rather than the children's "Lessons"). */
  name(key: SubjectKey | null | undefined): string {
    const w = subjectOf(key);
    return w.key === 'general' ? 'General' : w.childEn;
  }

  title(key: TemplateKey): string {
    return TEMPLATES.find((t) => t.key === key)?.title ?? '';
  }

  choose(subject: SubjectKey): void {
    this.english.set(true);
    this.chosen.set(subject);
  }

  pick(template: TemplateKey): void {
    const subject = this.chosen();
    if (subject) this.start.emit({ template, subject });
  }

  private has(key: TemplateKey): boolean {
    return this.templates().some((t) => t.key === key);
  }

  /** What a template makes: its parts in order, each with its pages and the line under its name. */
  private startOf(key: TemplateKey): Start {
    const t = templateLesson(key);
    const times = this.routineTimes();
    const parts = lessonParts(t.pages).map((pt) => {
      const pages = t.pages.slice(pt.from, pt.to + 1).map((p) => {
        const kind = pageKind(p);
        return { kind, label: PAGE_KIND_LABEL[kind] };
      });
      const s = suggestedTime(times, pt.section);
      return { name: pt.section ?? pt.title, note: keepHyphens(partNote(pt.section, t.partNotes)), pages, minutes: s ? Math.round(s.seconds / 60) : null };
    });
    return { key, parts, pages: t.pages.length };
  }
}

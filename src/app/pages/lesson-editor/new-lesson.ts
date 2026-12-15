import { ChangeDetectionStrategy, Component, computed, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TemplateKey, templatesFor } from '../../core/lesson-templates';
import { SUBJECTS, SubjectKey, subjectIcon, subjectOf } from '../../core/subjects';

/**
 * A new lesson, in two steps: first its subject world (as in the import), then a template. Nothing is saved until
 * both are chosen; then the editor makes the lesson.
 */
@Component({
  selector: 'pl-new-lesson',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  styleUrl: './new-lesson.scss',
  template: `
    <div class="start-wrap">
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
              (click)="chosen.set(s.key)"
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
        <p class="start-lead">
          Step 2 of 2. Every lesson is made the same way: parts you name, holding reading pages, content and activities. Start from one of these, then change
          anything in it.
        </p>
        <div class="tpl-grid">
          @for (t of templates(); track t.key; let first = $first) {
            <button type="button" class="tpl" [class.rec]="first" [attr.autofocus]="first ? '' : null" (click)="pick(t.key)">
              @if (first) { <span class="tpl-rec">AHA’s standard · recommended</span> }
              <span class="tpl-art" aria-hidden="true">
                @switch (t.key) {
                  @case ('blank') { <i class="pg empty-pg"></i> }
                  @case ('aha') { @for (n of [1, 2, 3, 4, 5, 6, 7]; track n) { <i class="bar"></i> } }
                  @case ('aha-en') { @for (n of [1, 2, 3, 4, 5, 6, 7]; track n) { <i class="bar"></i> } }
                  @case ('story') { <i class="pg pic"></i><i class="pg pic"></i><i class="pg pic"></i> }
                }
              </span>
              <strong>{{ t.title }}</strong>
              <span>{{ t.detail }}</span>
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class NewLesson {
  /** Both chosen: the editor makes the lesson. */
  readonly start = output<{ template: TemplateKey; subject: SubjectKey }>();

  readonly subjects = SUBJECTS;
  readonly icon = subjectIcon;
  readonly chosen = signal<SubjectKey | null>(null);
  readonly theme = computed(() => subjectOf(this.chosen()));
  /** In the order that suits the subject: AHA's routine first for Math. */
  readonly templates = computed(() => templatesFor(this.chosen()));

  /** The subject's name for teachers ("General" rather than the children's "Lessons"). */
  name(key: SubjectKey | null | undefined): string {
    const w = subjectOf(key);
    return w.key === 'general' ? 'General' : w.childEn;
  }

  pick(template: TemplateKey): void {
    const subject = this.chosen();
    if (subject) this.start.emit({ template, subject });
  }
}

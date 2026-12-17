import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AhaLesson } from '../../core/aha-format';
import { apiMode } from '../../core/api';
import { PAGE_KIND_LABEL, isReadingPage, pageDetail, pageKind, setOf } from '../../core/lesson-parts';
import { DataService } from '../../core/data.service';
import { LEVELS, LessonPage, Level, NUMERACY_LEVELS, NumeracyLevel, levelName, plural, uid } from '../../core/models';
import { Processing } from '../../core/processing';
import { media } from '../../core/storage';
import { SUBJECTS, SubjectKey, subjectOf } from '../../core/subjects';
import { Guide } from '../../shared/guide';
import { LanguageField } from '../../shared/language-field';
import { shrinkPicture } from '../../shared/picture';

/** A lesson holds this many pages (the server checks the same). */
const MAX_PAGES = 60;

/** One lesson of the file, with what the teacher chose for it. */
interface Row {
  lesson: AhaLesson;
  make: boolean;
  title: string;
  subject: SubjectKey;
  level: Level;
  numeracyLevel: NumeracyLevel | '';
  language: string;
  storySource: string;
  pages: number;
  /** It has reading pages, so its source is asked before publishing. */
  story: boolean;
  tooLong: boolean;
}

/**
 * The review of a file in AHA's "Pocket / Digital Lesson Format": each lesson of the file with its nine parts, its
 * activities and their answers, and what is still to add. The teacher ticks the lessons to create.
 */
@Component({
  selector: 'pl-aha-review',
  imports: [FormsModule, Guide, LanguageField],
  templateUrl: './aha-review.html',
  styleUrls: ['./lesson-import.scss', './aha-review.scss'],
})
export class AhaReview {
  readonly lessons = input.required<AhaLesson[]>();
  readonly pictures = input<Blob[]>([]);
  readonly fileName = input('');
  /** The subject chosen before the upload, for a lesson whose own label names none. */
  readonly subject = input.required<SubjectKey>();
  readonly other = output<void>();

  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly processing = inject(Processing);

  readonly levels = LEVELS;
  readonly numeracyLevels = NUMERACY_LEVELS;
  readonly subjects = SUBJECTS;
  readonly levelName = levelName;
  readonly maxPages = MAX_PAGES;

  readonly rows = linkedSignal<Row[]>(() =>
    this.lessons().map((lesson) => {
      const all = lesson.parts.flatMap((p) => p.pages);
      const tooLong = all.length > MAX_PAGES;
      const story = all.some(isReadingPage);
      return {
        lesson,
        make: !tooLong,
        title: lesson.title,
        subject: lesson.subject ?? this.subject(),
        level: story ? 'Short Story' : 'Paragraph',
        numeracyLevel: '',
        language: lesson.language,
        storySource: lesson.source,
        pages: all.length,
        story,
        tooLong,
      };
    }),
  );
  readonly chosen = computed(() => this.rows().filter((r) => r.make));
  readonly canCreate = computed(() => this.chosen().length > 0 && this.chosen().every((r) => r.title.trim() && r.language.trim()));

  set(i: number, change: Partial<Row>): void {
    this.rows.update((all) => all.map((r, j) => (j === i ? { ...r, ...change } : r)));
  }

  kind(page: LessonPage): string {
    const set = setOf(page);
    return set?.title.trim() || PAGE_KIND_LABEL[pageKind(page)];
  }

  /** What is on the page; what is done on paper says so. */
  about(page: LessonPage): string {
    const set = setOf(page);
    return set?.where === 'paper' && set.paper !== 'phone' ? 'On paper' : pageDetail(page);
  }

  /** The questions of a page that the phone checks, with their right answers as the teacher would say them. */
  answers(page: LessonPage): { n: number; prompt: string; right: string }[] {
    const set = setOf(page);
    if (set?.kind !== 'quiz') return [];
    return set.items.map((it, i) => {
      const q = it.q;
      const word = (n: number) => q?.choices[n]?.trim() || (q?.choiceMedia?.[n]?.pictureId ? `picture ${n + 1}` : `choice ${n + 1}`);
      let right = '';
      if (q && q.answer >= 0) {
        if (q.kind === 'order') right = q.choices.join(' ');
        else if (q.kind === 'match') right = (q.pairs ?? []).map((p) => `${p.left} → ${p.right}`).join(' · ');
        else if (q.kind === 'multi') right = (q.answers ?? []).map(word).join(' · ');
        else right = word(q.answer);
      }
      return { n: i + 1, prompt: (q?.sentence || q?.prompt || it.prompt).trim(), right };
    });
  }

  /** Creates the ticked lessons behind the loader: pictures first, then the lessons, then their page. */
  async create(event?: Event): Promise<void> {
    const rows = this.chosen();
    if (!this.canCreate()) return;
    const used = [...new Set(rows.flatMap((r) => Object.values(r.lesson.pictureOf)).filter((n) => this.pictures()[n]))];
    const saved = new Map<number, { id: string; bytes: number }>();
    const questions = rows.reduce((n, r) => n + r.lesson.questions, 0);
    const answered = rows.reduce((n, r) => n + r.lesson.answered, 0);
    let made = false;
    await this.processing.run({
      title: rows.length === 1 ? 'Creating your lesson' : 'Creating your lessons',
      detail: `${plural(rows.length, 'lesson')} · from ${this.fileName() || 'your file'}`,
      from: event,
      steps: [
        ...(used.length
          ? [
              {
                label: `Adding ${plural(used.length, 'picture')} from the file`,
                detail: apiMode ? 'Made phone-sized and sent to the server' : 'Made phone-sized for the phone',
                run: async () => {
                  for (const n of used) {
                    if (saved.has(n)) continue;
                    const src = this.pictures()[n];
                    const blob = await shrinkPicture(new File([src], `picture-${n + 1}`, { type: src.type }));
                    const id = uid('img');
                    await media.put(id, blob);
                    saved.set(n, { id, bytes: blob.size });
                  }
                },
              },
            ]
          : []),
        {
          label: 'Setting up the parts and activities',
          detail: questions ? `${plural(questions, 'question')} · ${answered} with an answer` : 'As in your document',
          run: () => {
            if (made) return;
            this.data.createAhaLessons(
              rows.map((r) => ({
                lesson: r.lesson,
                title: r.title.trim(),
                subject: r.subject,
                level: r.level,
                language: r.language,
                storySource: r.storySource.trim(),
                numeracyLevel: r.subject === 'math' ? r.numeracyLevel || undefined : undefined,
              })),
              this.fileName(),
              saved,
            );
            made = true;
          },
        },
        {
          label: apiMode ? 'Saving to the Pocket Lessons server' : 'Saving in this browser',
          detail: apiMode ? 'Keep this page open' : 'Kept on this computer for the preview',
          run: () => this.data.flush(),
        },
        {
          label: 'Opening your lessons',
          detail: [...new Set(rows.map((r) => subjectOf(r.subject).childEn))].join(' · '),
          run: async () => {
            await this.router.navigateByUrl('/app/lessons');
          },
        },
      ],
      done: { title: `${plural(rows.length, 'lesson')} created`, detail: 'Saved as drafts' },
    });
  }
}

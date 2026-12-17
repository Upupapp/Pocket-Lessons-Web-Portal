import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ImportDraft, ImportDraftData } from '../../core/import-draft';
import { AhaLesson } from '../../core/aha-format';
import { AhaReview } from './aha-review';
import { ImportDialog } from '../../shared/import-dialog';
import { DataService } from '../../core/data.service';
import {
  ParsedLesson,
  PlannedLesson,
  WORDS_PER_LESSON,
  countWords,
  planUnit,
  suggestedLessonCount,
} from '../../core/lesson-import';
import { AnswerType, BlockType, LEVELS, LEVEL_HINT, LessonPage, Level, NUMERACY_HINT, NUMERACY_LEVELS, NumeracyLevel, PASS_MARK, Unit, levelName, plural, uid } from '../../core/models';
import { ANSWER_TYPES, MathLesson, setsOf } from '../../core/math-import';
import { apiMode } from '../../core/api';
import { Processing } from '../../core/processing';
import { media } from '../../core/storage';
import { shrinkPicture } from '../../shared/picture';
import { Guide } from '../../shared/guide';
import { SubjectPicker } from '../../shared/subject-picker';
import { SubjectKey, detectLanguage, subjectOf, suggestSubject } from '../../core/subjects';
import { LanguageField } from '../../shared/language-field';

/**
 * Import a lesson file (WEB-06 extension): the portal reads the story, questions and answer key,
 * and sets them up as a unit of short lessons plus a checkpoint. The file never leaves this browser.
 */
@Component({
  selector: 'pl-lesson-import',
  imports: [AhaReview, FormsModule, RouterLink, Guide, SubjectPicker, ImportDialog, LanguageField],
  templateUrl: './lesson-import.html',
  styleUrl: './lesson-import.scss',
})
export class LessonImport {
  private readonly data = inject(DataService);
  private readonly router = inject(Router);
  private readonly processing = inject(Processing);

  readonly levels = LEVELS;
  /** AHA's Filipino level names on Filipino lessons, the English ones on the rest. */
  readonly lvName = levelName;
  readonly levelHint = LEVEL_HINT;
  readonly perLesson = WORDS_PER_LESSON;
  readonly passMark = PASS_MARK;
  readonly letters = 'ABCD';

  readonly fileName = signal('');
  /** The subject and file pop-ups: open until a file is read. */
  readonly dialogOpen = signal(false);
  readonly dialogSubject = signal<SubjectKey | null>(null);
  /** Shows the ten worlds again on the review page. */
  readonly changing = signal(false);

  readonly parsed = signal<ParsedLesson | null>(null);
  /** An AHA Math lesson (the section table with its keys), read instead of a story. */
  readonly math = signal<MathLesson | null>(null);
  /** The lessons of a file in AHA's lesson format, with the file's pictures: they have a review of their own. */
  readonly aha = signal<{ lessons: AhaLesson[]; pictures: Blob[] } | null>(null);
  readonly mathSets = computed(() => {
    const m = this.math();
    return m ? setsOf(m) : [];
  });
  readonly answerTypes = ANSWER_TYPES;
  readonly title = signal('');
  readonly level = signal<Level>('Short Story');
  /** AHA Math files: the lessons' numeracy level (optional; it can be set later in each lesson). */
  readonly numeracyLevel = signal<NumeracyLevel | ''>('');
  readonly numeracyLevels = NUMERACY_LEVELS;
  readonly numeracyHint = computed(() => {
    const lv = this.numeracyLevel();
    return lv ? NUMERACY_HINT[lv] : "AHA's level for these Math lessons. You can also set it later in each lesson.";
  });
  readonly language = signal<string>('Tagalog');
  /** "Original", or the book's title and author: from the file's "Story source" line, or its title and author. */
  readonly storySource = signal('');
  /** Pictures from a Word file or slide deck that stand on a story page. */
  readonly pictureCount = computed(() => new Set((this.parsed()?.pictureOf ?? []).filter((n) => n >= 0)).size);
  readonly count = signal(1);
  readonly suggested = signal(1);
  /** The subject world the teacher confirmed. Lessons can't be created until there is one. */
  readonly subject = signal<SubjectKey | null>(null);
  readonly suggestion = computed(() => {
    const p = this.parsed();
    return p ? suggestSubject({ title: this.title() || p.title, label: p.label, text: p.paragraphs.join(' '), language: this.language() }) : null;
  });
  /** The chosen world, or the suggested one until the teacher chooses. */
  readonly theme = computed(() => subjectOf(this.subject() ?? this.suggestion()?.key));

  readonly totalWords = computed(() => this.parsed()?.paragraphs.reduce((s, p) => s + countWords(p), 0) ?? 0);
  readonly maxCount = computed(() => Math.min(6, this.parsed()?.paragraphs.length ?? 1));
  readonly counts = computed(() => Array.from({ length: this.maxCount() }, (_, i) => i + 1));
  readonly keyed = computed(() => this.parsed()?.questions.filter((q) => q.answer >= 0).length ?? 0);
  readonly plan = computed(() => {
    const p = this.parsed();
    return p ? planUnit(p, this.count(), this.title().trim() || p.title) : null;
  });
  readonly passNeeded = computed(() => Math.ceil((this.parsed()?.questions.length ?? 0) * PASS_MARK));
  readonly canCreate = computed(() => (!!this.parsed()?.paragraphs.length || !!this.math()?.parts.length) && !!this.title().trim() && !!this.subject());

  private readonly drafts = inject(ImportDraft);

  constructor() {
    // The pop-ups on the Lessons page hand over the subject and the file; opened directly, the pop-ups open here.
    const d = this.drafts.take();
    if (d) this.use(d);
    else this.dialogOpen.set(true);
  }

  /** The file the pop-ups read, with the subject chosen first. */
  use(d: ImportDraftData): void {
    this.dialogOpen.set(false);
    this.fileName.set(d.fileName);
    this.aha.set(d.aha ? { lessons: d.aha, pictures: d.pictures } : null);
    if (d.aha) {
      this.parsed.set(null);
      this.math.set(null);
      this.subject.set(d.subject);
      return;
    }
    if (d.math) {
      // AHA Math lesson: no splitting to choose; the parts follow the lesson routine.
      this.parsed.set(null);
      this.math.set(d.math);
      this.title.set(d.math.title);
      this.subject.set(d.subject);
      this.changing.set(false);
      this.level.set('Paragraph');
      // AHA Math lessons explain in Tagalog and English together.
      this.language.set('Tag-lish');
      return;
    }
    const parsed = d.parsed;
    this.math.set(null);
    this.parsed.set(parsed);
    this.title.set(parsed.title);
    this.storySource.set(parsed.source ?? (parsed.author ? `${parsed.title}, ${parsed.author}` : ''));
    this.subject.set(d.subject);
    this.changing.set(false);
    const lang = detectLanguage(parsed.paragraphs.join(' '));
    if (lang) this.language.set(lang === 'English' ? 'English' : 'Tagalog');
    const n = suggestedLessonCount(parsed.paragraphs);
    this.suggested.set(n);
    this.count.set(n);
  }

  /** The file names a different subject than the one chosen (e.g. it says "Matematika"). */
  readonly mismatch = computed(() => {
    const s = this.suggestion();
    return s && s.reason.startsWith('The file says') && s.key !== this.subject() ? s : null;
  });

  /** Closing the pop-ups without a file goes back to the lessons. */
  dialogClosed(): void {
    this.dialogOpen.set(false);
    if (!this.parsed() && !this.math() && !this.aha()) void this.router.navigateByUrl('/app/lessons');
  }

  /** Creates the Math unit: one draft lesson per part of the routine, with every activity and its key. */
  async createMath(event?: Event): Promise<void> {
    const math = this.math();
    const subject = this.subject();
    if (!math || !subject || !this.canCreate()) return;
    const title = this.title().trim();
    const world = subjectOf(subject);
    const n = math.parts.length;
    let unit: Unit | undefined;
    await this.processing.run({
      title: 'Creating your lessons',
      detail: `${title} · from ${this.fileName() || 'your file'}`,
      from: event,
      steps: [
        { label: 'Setting up the lesson parts', detail: math.parts.map((p) => p.name).join(' · ') },
        {
          label: `Adding ${plural(math.questions, 'question')} with your answer keys`,
          detail: `${math.answered} answers · ${math.verified} checked by the portal`,
          run: () => {
            unit ??= this.data.createMathUnit(
              { title, level: this.level(), language: this.language(), sourceFile: this.fileName() || undefined, sourceLabel: math.label || undefined, subject },
              { ...math, parts: math.parts.map((p) => ({ ...p, title: p.title.replace(/^[^·]+·/, `${title} ·`) })) },
              this.numeracyLevel() || undefined,
            );
          },
        },
        {
          label: apiMode ? 'Saving to the Pocket Lessons server' : 'Saving in this browser',
          detail: apiMode ? `Sending ${n} lessons · keep this page open` : 'Kept on this computer for the preview',
          run: () => this.data.flush(),
        },
        {
          label: `Getting the ${world.childEn} world ready`,
          detail: `${world.world} · colours and pictures`,
          run: async () => {
            await this.router.navigate(['/app/lessons'], { queryParams: { unit: unit!.id } });
          },
        },
      ],
      done: { title: `${n} lessons created`, detail: `${title} · ${world.childEn}` },
    });
  }

  /** What a page of the Math lesson is made of, in the teacher's words. */
  pageParts(page: LessonPage): string {
    if (!page.blocks?.length) return 'Reading page';
    const names: Record<BlockType, string> = {
      text: 'Text',
      route: 'Lesson route',
      terms: 'Word cards',
      bullets: 'Bullet points',
      steps: 'Step path',
      numbers: 'Number cards',
      examples: 'Worked examples',
      set: 'Activity',
      affirm: 'Affirmation',
    };
    return [...new Set((page.blocks ?? []).map((b) => (b.type === 'set' ? `${b.title} · ${plural(b.items.length, 'question')}` : names[b.type])))].join(' + ');
  }

  answerLabel(key: AnswerType): string {
    return ANSWER_TYPES.find((a) => a.key === key)?.label ?? key;
  }

  /** "Choose another file": the file pop-up again, keeping the subject. */
  reset(): void {
    this.dialogSubject.set(this.subject());
    this.dialogOpen.set(true);
  }

  /** Creates the unit behind the loader: split, save, get the subject world ready, then open the Lessons page. */
  async create(event?: Event): Promise<void> {
    const parsed = this.parsed();
    const plan = this.plan();
    const subject = this.subject();
    if (!parsed || !plan || !subject || !this.canCreate()) return;
    const title = this.title().trim();
    const world = subjectOf(subject);
    const n = plan.lessons.length;
    const q = parsed.questions.length;
    const p = parsed.paragraphs.length;
    const lessons = `${n} short lesson${n === 1 ? '' : 's'}`;
    let unit: Unit | undefined;
    // Pictures from a Word file or slide deck: made phone-sized and saved before the lessons that show them.
    const used = [...new Set((parsed.pictureOf ?? []).filter((i) => i >= 0 && parsed.pictures?.[i]))];
    const saved = new Map<number, { id: string; bytes: number }>();
    await this.processing.run({
      title: 'Creating your lessons',
      detail: `${title} · from ${this.fileName() || 'your file'}`,
      from: event,
      steps: [
        { label: 'Reading the story and questions', detail: `${p} paragraph${p === 1 ? '' : 's'} and ${q} question${q === 1 ? '' : 's'} found` },
        ...(used.length
          ? [
              {
                label: `Adding ${plural(used.length, 'picture')} to the pages`,
                detail: apiMode ? 'Made phone-sized and sent to the server' : 'Made phone-sized for the phone',
                run: async () => {
                  for (const i of used) {
                    if (saved.has(i)) continue;
                    const src = parsed.pictures![i];
                    const blob = await shrinkPicture(new File([src], `picture-${i + 1}`, { type: src.type }));
                    const id = uid('img');
                    await media.put(id, blob);
                    saved.set(i, { id, bytes: blob.size });
                  }
                },
              },
            ]
          : []),
        {
          label: `Splitting it into ${lessons}`,
          detail: `${plan.lessons.map((_, i) => `Part ${i + 1}`).join(', ')} and a checkpoint`,
          run: () => {
            unit ??= this.data.createUnit(
              {
                title,
                author: parsed.author || undefined,
                level: this.level(),
                language: this.language(),
                sourceFile: this.fileName() || undefined,
                sourceLabel: parsed.label || undefined,
                subject,
              },
              plan,
              saved,
              this.storySource().trim() || undefined,
            );
          },
        },
        {
          label: apiMode ? 'Saving to the Pocket Lessons server' : 'Saving in this browser',
          detail: apiMode ? `Sending ${n + 1} lessons · keep this page open` : 'Kept on this computer for the preview',
          run: () => this.data.flush(),
        },
        {
          label: `Getting the ${world.childEn} world ready`,
          detail: `${world.world} · colours and pictures`,
          run: async () => {
            await this.router.navigate(['/app/lessons'], { queryParams: { unit: unit!.id } });
          },
        },
      ],
      done: { title: `${n} lesson${n === 1 ? '' : 's'} created`, detail: `${title} · ${world.childEn}` },
    });
  }

  picturesIn(l: PlannedLesson): number {
    return l.pictures.filter((n) => n >= 0).length;
  }

  subjectName(key: SubjectKey): string {
    return subjectOf(key).childEn;
  }

  excerpt(text: string, words = 14): string {
    const w = text.split(/\s+/);
    return w.length <= words ? text : `${w.slice(0, words).join(' ')}…`;
  }
}

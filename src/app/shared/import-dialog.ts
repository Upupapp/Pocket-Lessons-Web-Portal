import { Component, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { AhaLesson, isAhaFormat, parseAhaFormat } from '../core/aha-format';
import { AuthService } from '../core/auth.service';
import { ImportDraftData } from '../core/import-draft';
import { ParsedLesson, parseLessonText } from '../core/lesson-import';
import { MathLesson, parseMathLesson } from '../core/math-import';
import { formatBytes, plural, uid } from '../core/models';
import { PdfLockedError, pdfToItems, readPdf } from '../core/pdf-text';
import { OfficeText, docxToText, garbledShare, pptxToText } from '../core/office-text';
import { ProcessError, Processing } from '../core/processing';
import { SubjectKey, subjectIcon, subjectOf } from '../core/subjects';
import { SubjectPicker } from './subject-picker';

const sum = (lessons: AhaLesson[], k: 'questions' | 'answered') => lessons.reduce((n, l) => n + l[k], 0);

/**
 * Importing a lesson file, in two centred pop-ups: first the subject (so the lessons get the right
 * world), then the file. Either can be closed; Back returns from the file to the subject.
 */
@Component({
  selector: 'pl-import-dialog',
  imports: [SubjectPicker],
  template: `
    <dialog #dlg class="dlg" [attr.aria-labelledby]="step() === 'subject' ? 'imp-subject-title' : 'imp-file-title'" (cancel)="$event.preventDefault(); close()" (click)="backdrop($event)">
      <div class="panel" [class.wide]="step() === 'subject'">
        <button type="button" class="x" (click)="close()" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
        </button>

        @if (step() === 'subject') {
          <p class="step">Step 1 of 2</p>
          <h2 id="imp-subject-title">Which subject is this lesson for?</h2>
          <p class="lead">The lessons will show in this subject's world on the children's phones, with its colours and pictures.</p>
          <pl-subject-picker [value]="subject()" label="Subject of the lesson file" (picked)="subject.set($event)" />
          <div class="actions">
            <button type="button" class="btn btn-ghost" (click)="close()">Cancel</button>
            <button type="button" class="btn btn-primary" [disabled]="!subject()" (click)="step.set('file')">Next: choose the file</button>
          </div>
        } @else {
          <p class="step">Step 2 of 2</p>
          <h2 id="imp-file-title">Upload the lesson file</h2>
          @if (theme(); as t) {
            <p class="chosen-row">
              <span class="chosen" [style.--main]="t.main" [style.--tint]="t.tint" [style.--deep]="t.deep">
                <img [src]="icon(t.hero)" alt="" width="20" height="20" />{{ t.childEn }} · {{ t.world }}
              </span>
              <button type="button" class="link" (click)="step.set('subject')">Change subject</button>
            </p>
          }
          <label
            #drop
            class="drop"
            [class.over]="dragging()"
            [class.busy]="busy()"
            (dragover)="$event.preventDefault(); dragging.set(true)"
            (dragleave)="dragging.set(false)"
            (drop)="onDrop($event)"
          >
            <input type="file" accept=".pdf,.docx,.pptx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation" class="sr-only" (change)="onFile($event)" [disabled]="busy()" />
            @if (theme(); as t) { <img class="hero" [src]="icon(t.hero)" alt="" width="64" height="64" /> }
            @if (busy()) {
              <strong>Reading {{ fileName() }}…</strong>
              <span class="muted small">This takes a few seconds.</span>
            } @else {
              <strong>Drop the lesson file here, or click to choose it</strong>
              <span class="muted small">Word (.docx from Google Docs), PDF (from Canva), slides (.pptx from Google Slides) or .txt · read in this browser, nothing is uploaded</span>
            }
          </label>
          @if (error()) { <p class="error-text" role="alert">{{ error() }}</p> }
          @if (subject() === 'math') {
            <p class="small muted finds">The portal reads the <strong>AHA Math lesson table</strong>: Magic Word, Bata Break, Kwentalakayan, #OOTD and Pabaong Ensayo, with each <strong>Key to Correction</strong>. Bullets, steps and number lists become their own parts, and the phone checks every answer.</p>
          } @else {
            <p class="small muted finds">The portal looks for the <strong>Story</strong> (title, author, paragraphs), <strong>Comprehension Questions</strong> with A to D choices, and the <strong>Key to Correction</strong>, as in the AHA lesson template (Word, PDF or slides). The template's <strong>Story source</strong> and <strong>Magic Words</strong> are read, and pictures in a Word file or slide deck come in on their pages. AHA Math lesson tables are read too.</p>
          }
          <p class="small muted finds"><strong>AHA’s Pocket / Digital Lesson Format</strong> is read part by part: the nine parts, the story, and every activity with its answer. A file can hold several lessons.</p>
          <div class="actions">
            <button type="button" class="btn btn-ghost" (click)="step.set('subject')">Back</button>
          </div>
        }
      </div>
    </dialog>
  `,
  styles: `
    .dlg {
      border: 0; padding: 0; background: transparent; max-width: none; max-height: none; width: 100%; height: 100%;
      display: grid; place-items: center; overflow: auto;
    }
    .dlg:not([open]) { display: none; }
    .dlg::backdrop { background: rgba(20, 27, 24, .45); backdrop-filter: blur(2px); }
    .panel {
      position: relative; width: min(560px, calc(100% - 32px)); margin: 24px auto; padding: 26px 26px 22px; border-radius: 18px;
      background: #fff; color: var(--ink); box-shadow: 0 24px 60px -20px rgba(0, 0, 0, .45); display: grid; gap: 14px;
      animation: pop .22s cubic-bezier(.2, .8, .2, 1) both;
    }
    .panel.wide { width: min(760px, calc(100% - 32px)); }
    .x { position: absolute; top: 14px; right: 14px; width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line); background: #fff; color: var(--muted); display: grid; place-items: center; cursor: pointer; }
    .x:hover { color: var(--ink); border-color: var(--line-strong); }
    .step { font-size: 12.5px; font-weight: 700; color: var(--muted); }
    h2 { font-family: var(--serif); font-size: 24px; color: var(--title); margin: -6px 0 0; padding-right: 40px; }
    .lead { color: var(--muted); font-size: 14.5px; margin-top: -4px; }
    .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 4px; }
    .chosen-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: -4px; }
    .chosen {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 6px; border-radius: 999px; font-size: 13px; font-weight: 700;
      background: var(--tint); color: var(--deep); border: 1px solid color-mix(in srgb, var(--main) 35%, white);
    }
    .link { background: none; border: 0; padding: 4px; color: var(--accent); font: 700 13.5px var(--font); cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
    .drop {
      display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; padding: 28px 18px;
      border: 2px dashed var(--line-strong); border-radius: 14px; background: var(--surface-2); cursor: pointer; transition: background .15s, border-color .15s;
    }
    .drop:hover, .drop.over { background: var(--accent-tint); border-color: var(--accent); }
    .drop.busy { cursor: progress; opacity: .8; }
    .drop:focus-within { outline: 3px solid var(--accent); outline-offset: 2px; }
    .drop strong { font-size: 16px; }
    .hero { width: 64px; height: 64px; object-fit: contain; margin-bottom: 4px; filter: drop-shadow(0 6px 8px rgba(0, 0, 0, .14)); }
    .finds { line-height: 1.5; }
    @keyframes pop { from { opacity: 0; transform: translateY(10px) scale(.98); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .panel { animation: none; } }
    /* Phones: a sheet rising from the bottom of the screen, the whole width (long steps scroll). */
    @media (max-width: 599px) {
      .dlg { place-items: end stretch; }
      .panel, .panel.wide { width: 100%; margin: 24px 0 0; padding: 22px 16px calc(18px + env(safe-area-inset-bottom)); border-radius: 18px 18px 0 0; }
      .x { top: 12px; right: 12px; }
      h2 { font-size: 21px; }
    }
    @media (pointer: coarse) { .x { width: 44px; height: 44px; } .link { min-height: 44px; } }
  `,
})
export class ImportDialog {
  /** Start at the file step with this subject (e.g. "Choose another file" on the review page). */
  readonly startSubject = input<SubjectKey | null>(null);
  readonly closed = output<void>();
  readonly done = output<ImportDraftData>();

  readonly step = signal<'subject' | 'file'>('subject');
  readonly subject = signal<SubjectKey | null>(null);
  readonly theme = computed(() => (this.subject() ? subjectOf(this.subject()) : null));
  readonly icon = subjectIcon;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly dragging = signal(false);
  readonly fileName = signal('');

  private readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');
  private readonly drop = viewChild<ElementRef<HTMLElement>>('drop');
  private readonly processing = inject(Processing);
  private readonly auth = inject(AuthService);

  constructor() {
    afterNextRender(() => {
      const start = this.startSubject();
      if (start) {
        this.subject.set(start);
        this.step.set('file');
      }
      this.dlg()?.nativeElement.showModal();
    });
  }

  close(): void {
    this.dlg()?.nativeElement.close();
    this.closed.emit();
  }

  /** A click on the dimmed area around the panel closes it. */
  backdrop(e: MouseEvent): void {
    if (e.target === this.dlg()?.nativeElement) this.close();
  }

  async onFile(event: Event): Promise<void> {
    const el = event.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (file) await this.read(file);
  }

  async onDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) await this.read(file);
  }

  /** Reads the file behind the loader (it grows out of the drop area); a problem is shown here, under it. */
  async read(file: File): Promise<void> {
    this.error.set('');
    this.fileName.set(file.name);
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isText = file.type.startsWith('text/') || /\.txt$/i.test(file.name);
    const isDocx = /\.docx$/i.test(file.name);
    const isPptx = /\.pptx$/i.test(file.name);
    if (/\.(doc|ppt)$/i.test(file.name)) return this.error.set('This is an old Word or PowerPoint file. Save it as .docx or .pptx (or as PDF) and choose that.');
    if (!isPdf && !isText && !isDocx && !isPptx) return this.error.set('Choose a Word file (.docx), a PDF, a slide deck (.pptx) or a .txt file.');
    if (file.size > 15 * 1024 * 1024) return this.error.set('That file is larger than 15 MB. Lesson files are usually under 1 MB.');
    this.busy.set(true);
    let text = '';
    let parsed = null as ParsedLesson | null; // filled in by a step below
    let math = null as MathLesson | null; // an AHA Math lesson (the section table), found in the first step
    let aha = null as AhaLesson[] | null; // AHA's lesson format: every lesson of the file, part by part
    let office = null as OfficeText | null; // a Word file or slide deck: its text, pictures and layout notes
    let notes: string[] = [];
    const r = await this.processing.run({
      title: 'Reading your lesson file',
      detail: file.name,
      from: this.drop()?.nativeElement,
      errors: 'inline',
      steps: [
        {
          label: isPdf ? 'Opening the PDF' : isDocx ? 'Opening the Word file' : isPptx ? 'Opening the slides' : 'Opening the text file',
          detail: `${formatBytes(file.size)} · read in this browser, nothing is uploaded`,
          run: async () => {
            if (isDocx || isPptx) {
              office = await (isDocx ? docxToText(file) : pptxToText(file));
              text = office.text;
              notes = office.notes;
              return;
            }
            if (!isPdf) {
              text = await file.text();
              return;
            }
            // AHA's lesson format first: its parts have the names of the Math table's sections.
            ({ text, notes } = await readPdf(file));
            if (!isAhaFormat(text)) math = parseMathLesson(await pdfToItems(file), uid);
          },
        },
        {
          label: 'Finding the lesson parts, questions and answer keys',
          detail: () =>
            math
              ? `Math lesson: ${math.sections.filter((s) => s.found).length} sections, ${plural(math.questions, 'question')}, ${math.answered} answers in the keys`
              : aha
                ? `AHA’s lesson format: ${plural(aha.length, 'lesson')}, ${plural(sum(aha, 'questions'), 'question')}, ${sum(aha, 'answered')} answers`
                : 'As in the AHA lesson template',
          run: () => {
            if (math) {
              if (!math.parts.length) throw new ProcessError('No lesson parts were found in this Math file. Check that it follows the AHA Math lesson table.');
              return;
            }
            if (!text.trim()) {
              throw new ProcessError(
                isPdf
                  ? 'No text could be read from this file. It may be a scanned picture of the page, or a Canva design saved with its text turned into pictures: download the lesson from Google Docs as Word (.docx) and upload that.'
                  : 'No text was found in this file.',
              );
            }
            // Decorative fonts (often in Canva PDFs) can come out as nonsense letters.
            const garbled = garbledShare(text);
            if (garbled > 0.5) {
              throw new ProcessError(
                'The words in this file came out as nonsense letters. This happens with decorative fonts in Canva: change the story text to a plain font (such as Nunito or Arial) and download the PDF again, or put the lesson in the AHA lesson template in Google Docs and upload the Word file.',
              );
            }
            if (isAhaFormat(text)) {
              aha = parseAhaFormat(text, uid, (this.auth.user()?.name ?? '').trim().split(/\s+/)[0]);
              if (!aha.length) throw new ProcessError('This is AHA’s lesson format, but its parts are still empty. Write the lesson in it, then upload it again.');
              return;
            }
            parsed = parseLessonText(text);
            if (!parsed.paragraphs.length) throw new ProcessError(parsed.warnings[0] ?? 'No story text was found.');
            if (garbled > 0.12) {
              parsed.warnings.unshift(
                `Some words (about ${Math.round(garbled * 100)}%) came out as nonsense letters, likely from a decorative font. Check the pages and fix those words, or change the font to a plain one and upload again.`,
              );
            }
            parsed.warnings.push(...notes);
            if (office?.pictures.length) parsed.pictures = office.pictures;
          },
        },
        {
          label: 'Opening the review',
          detail: () =>
            math
              ? `${math.title}: ${plural(math.parts.length, 'short lesson')}`
              : aha
                ? aha.map((l) => l.title).join(' · ')
                : parsed
                ? `${parsed.title}: ${plural(parsed.paragraphs.length, 'paragraph')}, ${plural(parsed.questions.length, 'question')}`
                : '',
          run: () => {
            // The review page opens under the loader.
            this.dlg()?.nativeElement.close();
            const subject = this.subject()!;
            const fileName = this.fileName();
            if (aha) this.done.emit({ subject, fileName, aha, pictures: office?.pictures ?? [] });
            else this.done.emit(math ? { subject, math, fileName } : { subject, parsed: parsed!, fileName });
          },
        },
      ],
      done: () => ({ title: 'Lesson file read', detail: math?.title ?? aha?.map((l) => l.title).join(' · ') ?? parsed?.title, quiet: true }),
      errorText: (err) => {
        if (err instanceof ProcessError || err instanceof PdfLockedError) return err.message;
        console.error(err);
        return isDocx || isPptx ? 'This file could not be read. Open it and save it again as .docx or .pptx, or as PDF.' : 'This file could not be read. Try saving it again as PDF.';
      },
    });
    this.busy.set(false);
    if (!r.ok) this.error.set(r.error);
  }
}

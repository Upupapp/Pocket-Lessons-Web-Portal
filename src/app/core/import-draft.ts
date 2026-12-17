import { Injectable, signal } from '@angular/core';
import type { AhaLesson } from './aha-format';
import type { ParsedLesson } from './lesson-import';
import type { MathLesson } from './math-import';
import type { SubjectKey } from './subjects';

/**
 * What the import pop-ups collected: the subject chosen first, then the file that was read. A reading lesson
 * (story, questions, key) comes as `parsed`; an AHA Math lesson (the section table with its keys) as `math`; the lessons of
 * AHA's lesson format (nine parts, each with its activities) as `aha`, with the file's pictures.
 */
export type ImportDraftData =
  | { subject: SubjectKey; fileName: string; parsed: ParsedLesson; math?: undefined; aha?: undefined }
  | { subject: SubjectKey; fileName: string; math: MathLesson; parsed?: undefined; aha?: undefined }
  | { subject: SubjectKey; fileName: string; aha: AhaLesson[]; pictures: Blob[]; parsed?: undefined; math?: undefined };

/** Hands the import pop-ups' result to the review page (nothing is saved until the teacher creates the lessons). */
@Injectable({ providedIn: 'root' })
export class ImportDraft {
  readonly draft = signal<ImportDraftData | null>(null);

  take(): ImportDraftData | null {
    const d = this.draft();
    this.draft.set(null);
    return d;
  }
}

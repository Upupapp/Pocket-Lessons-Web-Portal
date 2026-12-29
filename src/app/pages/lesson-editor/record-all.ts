import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { LessonPage } from '../../core/models';
import { needsVoice } from '../../core/lesson-parts';
import { FormDialog } from '../../shared/form-dialog';
import { Recording, VoiceRecorder } from '../../shared/voice-recorder';

/** A reading page that still needs the teacher's voice. */
export const waits = (p: LessonPage) => (!p.audioId && p.voice !== 'none') || p.voice === 'computer';

/**
 * "Record all pages": the teacher reads the lesson aloud page by page without scrolling the editor.
 * One page's words in big letters, the usual recorder under them, then Next. Each take is saved at once,
 * so nothing is lost when they stop halfway. By default it visits only the pages that still need a voice: not those
 * published without sound on purpose (recording one of them turns that off).
 */
@Component({
  selector: 'pl-record-all',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormDialog, VoiceRecorder],
  template: `
    <pl-form-dialog #dlg title="Record all reading pages" [eyebrow]="'Page ' + ((order()[page()]?.i ?? 0) + 1) + ' · ' + (page() + 1) + ' of ' + order().length" [lead]="lead()" [wide]="true" (closed)="closed.emit()">
      @if (order()[page()]; as cur) {
        @let p = cur.p;
        <div class="ra">
          <p class="words" [class.long]="p.text.length > 160">{{ p.text || '(This page has no words yet.)' }}</p>
          @if (p.voice === 'computer') { <p class="cv">Now: computer voice. Record yours to replace it.</p> }
          @if (p.voice === 'none' && !p.audioId) { <p class="cv">Now: published without sound. Record it to turn the sound on.</p> }
          <pl-voice-recorder [audioId]="p.voice === 'computer' ? undefined : p.audioId" label="Record this page" (recorded)="onRecorded($event)" (removed)="removed.emit(cur.i)" />
          <ol class="dots" aria-label="Reading pages">
            @for (x of order(); track x.p.id; let k = $index) {
              <li>
                <button type="button" [class.here]="k === page()" [class.done]="!!x.p.audioId && x.p.voice !== 'computer'" (click)="page.set(k)" [attr.aria-label]="'Page ' + (x.i + 1) + (x.p.audioId ? ', recorded' : x.p.voice === 'none' ? ', without sound' : ', needs your voice')">{{ x.i + 1 }}</button>
              </li>
            }
          </ol>
        </div>
      }
      <div class="dlg-actions">
        <button type="button" class="btn btn-ghost" (click)="step(-1)" [disabled]="page() === 0">‹ Previous</button>
        @if (left() === 0) {
          <button type="button" class="btn btn-primary" (click)="dlg.close()">{{ quiet() ? 'Done' : 'Done · all reading pages recorded' }}</button>
        } @else {
          <button type="button" class="btn btn-primary" (click)="next()">{{ isLast() ? 'Done' : 'Next page ›' }}</button>
        }
      </div>
    </pl-form-dialog>
  `,
  styles: `
    .ra { display: grid; gap: 14px; }
    .words { margin: 0; padding: 18px 20px; border-radius: 14px; background: var(--accent-tint, #edf5f0); font: 700 26px/1.45 var(--serif); color: var(--ink, #141b18); }
    .words.long { font-size: 20px; }
    .cv { margin: 0; font-size: 13px; color: #7a5200; }
    .dots { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
    .dots button { width: 34px; height: 34px; border-radius: 50%; border: 2px solid var(--line, #e3e7e2); background: #fff; font-weight: 700; cursor: pointer; }
    .dots button.done { background: var(--accent-tint, #edf5f0); border-color: var(--accent, #146b60); color: var(--accent, #146b60); }
    .dots button.here { outline: 3px solid #f6cc59; outline-offset: 1px; }
  `,
})
export class RecordAll {
  readonly pages = input.required<LessonPage[]>();
  /** The page to start on (the first one that needs a voice). */
  readonly start = input(0);
  readonly recorded = output<{ index: number; rec: Recording }>();
  readonly removed = output<number>();
  readonly closed = output<void>();

  /** The reading pages, with their place in the lesson (lists, cards and activities need no recording). */
  readonly order = computed(() =>
    this.pages()
      .map((p, i) => ({ p, i }))
      .filter((x) => needsVoice(x.p)),
  );
  /** Where we are among the reading pages. */
  readonly page = signal(0);
  readonly left = computed(() => this.order().filter((x) => waits(x.p)).length);
  /** Pages published without sound. */
  readonly quiet = computed(() => this.order().filter((x) => !x.p.audioId && x.p.voice === 'none').length);
  readonly isLast = computed(() => this.page() >= this.order().length - 1);
  readonly lead = computed(() =>
    this.left()
      ? `${this.left()} reading ${this.left() === 1 ? 'page needs' : 'pages need'} your voice. Each take is saved as you go.`
      : this.quiet()
        ? `Every other reading page has your voice. ${this.quiet() === 1 ? '1 is' : `${this.quiet()} are`} published without sound.`
        : 'Every reading page has your voice.',
  );

  ngOnInit(): void {
    const at = this.order().findIndex((x) => x.i >= this.start());
    this.page.set(Math.max(0, at));
  }

  onRecorded(rec: Recording): void {
    const cur = this.order()[this.page()];
    if (cur) this.recorded.emit({ index: cur.i, rec });
  }

  step(d: -1 | 1): void {
    this.page.update((p) => Math.min(Math.max(0, p + d), this.order().length - 1));
  }

  /** Next reading page that still needs a voice, or simply the next one. */
  next(): void {
    const ps = this.order();
    for (let k = this.page() + 1; k < ps.length; k++) {
      if (waits(ps[k].p)) return this.page.set(k);
    }
    if (!this.isLast()) this.step(1);
  }
}

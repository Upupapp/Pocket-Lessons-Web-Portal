import {
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  BoardAnswer,
  mixed,
  pieceRight,
} from '../core/boards';
import { Activity } from '../core/models';

/**
 * The answer board of a question in the child preview, as the phone shows it (screens/child_question_board.dart):
 * put in order, fill in the blanks, tap the picture, drag and drop, dropdown and slider. It only shows and changes
 * the child's answer; SURIIN, the tries and the answer sheet stay with the preview.
 */
@Component({
  selector: 'pl-question-board',
  template: `
    @let q = a();
    @switch (q.kind) {
      @case ('order') {
        <!-- Tap the items one by one: each takes the next number; a tap on a numbered one takes its number away. -->
        <div class="list">
          @for (i of order(); track i) {
            @let at = placeOf(i);
            <button type="button" class="tile" [class]="stateOf(at)" (click)="tapItem(i)" [attr.aria-label]="q.choices[i] + (at === null ? '' : ', ' + (at + 1))">
              <b [class.none]="at === null">{{ at === null ? '' : at + 1 }}</b><span>{{ q.choices[i] || '…' }}</span>
            </button>
          }
        </div>
      }
    }
  `,
  styles: `
    :host { display: block; padding-bottom: calc(var(--u) * 8); }
    button { font-family: var(--c-title, var(--font)); color: var(--ink); cursor: pointer; }
    .list { display: grid; gap: calc(var(--u) * 8); }
    .tile { display: flex; align-items: center; gap: calc(var(--u) * 10); min-height: calc(var(--u) * 52); padding: calc(var(--u) * 8) calc(var(--u) * 12); text-align: left; border-radius: calc(var(--u) * 16); border: 2px solid var(--line); background: #fff; font-weight: 700; font-size: calc(var(--u) * 16); line-height: 1.25; box-shadow: 0 calc(var(--u) * 3) 0 var(--line); }
    .tile b { flex: none; width: calc(var(--u) * 30); height: calc(var(--u) * 30); border-radius: 50%; display: grid; place-items: center; background: var(--c-teal); color: var(--c-on, #fff); font-size: calc(var(--u) * 15); }
    .tile b.none { background: #fff; border: 2px dashed var(--line); }
    .tile.put { border-color: #8cc7e8; background: #eef7fc; }
    .good { border-color: var(--c-teal) !important; background: var(--mint) !important; }
    .bad { border-color: #e9a99d !important; background: #fdf0ec !important; }
  `,
})
export class QuestionBoard {
  readonly a = input.required<Activity>();
  readonly answer = input.required<BoardAnswer>();
  readonly feedback = input<'good' | 'retry' | 'reveal' | null>(null);
  /** While the guide has its moment, and once the question is done: taps change nothing. */
  readonly locked = input(false);
  readonly english = input(false);
  readonly changed = output<BoardAnswer>();

  /** The right answer is on the board: the child has it, or the last miss showed it. */
  readonly shown = computed(() => this.feedback() === 'good' || this.feedback() === 'reveal');
  /** The items or words in the same mixed order as on the phone. */
  readonly order = computed(() => mixed(this.a().choices.length));

  t(fil: string, en: string): string {
    return this.english() ? en : fil;
  }

  /** The place where item [i] was put, or null. */
  placeOf(i: number): number | null {
    const hit = Object.entries(this.answer().put).find(([, v]) => v === i);
    return hit ? +hit[0] : null;
  }

  /** How piece [k] looks: put down, right, or (after a miss) wrong. Null: nothing is there yet. */
  stateOf(k: number | null): string {
    if (k === null || this.answer().put[k] === undefined) return '';
    if (this.shown()) return 'good';
    if (this.feedback() === 'retry') return pieceRight(this.a(), k, this.answer().put[k]) ? 'good' : 'bad';
    return 'put';
  }

  private put(put: Record<number, number>): void {
    if (!this.locked()) this.changed.emit({ put });
  }

  clear(k: number): void {
    const put = { ...this.answer().put };
    if (put[k] === undefined) return;
    delete put[k];
    this.put(put);
  }

  private firstEmpty(count: number): number | undefined {
    return Array.from({ length: count }, (_, k) => k).find((k) => this.answer().put[k] === undefined);
  }

  tapItem(i: number): void {
    const at = this.placeOf(i);
    if (at !== null) return this.clear(at);
    const next = this.firstEmpty(this.a().choices.length);
    if (next !== undefined) this.put({ ...this.answer().put, [next]: i });
  }
}

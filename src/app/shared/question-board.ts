import {
  Component,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import {
  BoardAnswer,
  blankCount,
  mixed,
  pieceRight,
  sentencePieces,
} from '../core/boards';
import { Activity } from '../core/models';
import { MediaImage } from './media-image';

/**
 * The answer board of a question in the child preview, as the phone shows it (screens/child_question_board.dart):
 * put in order, fill in the blanks, tap the picture, drag and drop, dropdown and slider. It only shows and changes
 * the child's answer; SURIIN, the tries and the answer sheet stay with the preview.
 */
@Component({
  selector: 'pl-question-board',
  imports: [MediaImage],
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
      @case ('blank') {
        <p class="sentence">
          @for (p of pieces(); track $index; let k = $index, last = $last) {
            <span>{{ p }}</span>
            @if (!last) {
              <button type="button" class="slot" [class]="stateOf(answer().put[k] === undefined ? null : k)" (click)="clear(k)" [attr.aria-label]="t('Patlang ', 'Blank ') + (k + 1) + (answer().put[k] === undefined ? '' : ': ' + q.choices[answer().put[k]])">{{ answer().put[k] === undefined ? '' : q.choices[answer().put[k]] }}</button>
            }
          }
        </p>
        <div class="bank">
          @for (i of order(); track i) {
            <button type="button" class="word" [disabled]="placeOf(i) !== null" (click)="fillBlank(i)">{{ q.choices[i] || '…' }}</button>
          }
        </div>
      }
      @case ('hotspot') {
        <div class="pic" [style.aspect-ratio]="q.pictureRatio || 1" [style.--ratio]="q.pictureRatio || 1" (click)="tapPicture($event)" role="button" [attr.aria-label]="t('Tapikin ang larawan', 'Tap the picture')">
          @if (q.pictureId) { <pl-media-image [mediaId]="q.pictureId" alt="" /> } @else { <span class="nopic">{{ t('Wala pang larawan', 'No picture yet') }}</span> }
          @if (shown()) {
            @for (s of q.spots ?? []; track $index) { <i class="spot" [style.left.%]="s.x" [style.top.%]="s.y" [style.width.%]="s.r * 2"></i> }
          } @else if (answer().at; as p) {
            <i class="pin" [class.bad]="feedback() === 'retry'" [style.left.%]="p.x" [style.top.%]="p.y"></i>
          }
        </div>
      }
      @case ('drag') {
        <div class="bank pool">
          @for (i of order(); track i) {
            @if (answer().put[i] === undefined) {
              <button type="button" class="word" [class.held]="held() === i" draggable="true" (dragstart)="held.set(i)" (click)="held.set(held() === i ? null : i)" [attr.aria-pressed]="held() === i">{{ q.choices[i] || '…' }}</button>
            }
          }
        </div>
        <div class="boxes">
          @for (b of q.boxes ?? []; track $index; let j = $index) {
            <div class="box" [class.ready]="held() !== null" (click)="dropIn(j)" (dragover)="$event.preventDefault()" (drop)="$event.preventDefault(); dropIn(j)" role="button" [attr.aria-label]="t('Kahon: ', 'Box: ') + b">
              <strong>{{ b || '…' }}</strong>
              @for (i of inBox(j); track i) {
                <button type="button" class="word" [class]="stateOf(i)" draggable="true" (dragstart)="held.set(i)" (click)="$event.stopPropagation(); clear(i)">{{ q.choices[i] }}</button>
              }
            </div>
          }
        </div>
      }
      @case ('dropdown') {
        <p class="sentence">
          @for (p of pieces(); track $index; let k = $index, last = $last) {
            <span>{{ p }}</span>
            @if (!last) {
              <button type="button" class="slot pick" [class]="stateOf(answer().put[k] === undefined ? null : k)" (click)="toggle(k)" [attr.aria-expanded]="open() === k">{{ answer().put[k] === undefined ? t('pumili', 'choose') : q.lists?.[k]?.options?.[answer().put[k]] }} ▾</button>
            }
          }
        </p>
        @if (open() !== null && !locked()) {
          <div class="menu" role="listbox">
            @for (o of q.lists?.[open()!]?.options ?? []; track $index; let j = $index) {
              <button type="button" role="option" [attr.aria-selected]="answer().put[open()!] === j" (click)="choose(j)">{{ o || '…' }}</button>
            }
          </div>
        }
      }
      @case ('slider') {
        @if (q.slider; as s) {
          <div class="slide" [class]="feedback() === 'retry' ? 'bad' : shown() ? 'good' : ''">
            <output>{{ answer().value ?? s.min }}</output>
            <div class="row" [attr.inert]="locked() ? '' : null">
              <button type="button" class="nudge" (click)="slideTo((answer().value ?? s.min) - s.step)" [attr.aria-label]="t('Bawasan', 'Less')">−</button>
              <input type="range" [min]="s.min" [max]="s.max" [step]="s.step" [value]="answer().value ?? s.min" (input)="slideTo(+$any($event.target).value)" [attr.aria-label]="t('Bilang', 'Number')" />
              <button type="button" class="nudge" (click)="slideTo((answer().value ?? s.min) + s.step)" [attr.aria-label]="t('Dagdagan', 'More')">+</button>
            </div>
            <div class="ends"><span>{{ s.min }}</span><span>{{ s.max }}</span></div>
          </div>
        }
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
    .sentence { margin: 0 0 calc(var(--u) * 14); padding: calc(var(--u) * 12); border-radius: calc(var(--u) * 16); background: #fff; font: 700 calc(var(--u) * 18)/2.1 var(--c-title, var(--font)); color: var(--ink); white-space: pre-wrap; }
    .slot { min-width: calc(var(--u) * 72); min-height: calc(var(--u) * 34); padding: 0 calc(var(--u) * 10); border: 2px dashed #8cc7e8; border-radius: calc(var(--u) * 10); background: #eef7fc; font-weight: 700; font-size: calc(var(--u) * 17); vertical-align: middle; }
    .slot.put, .slot.good, .slot.bad { border-style: solid; }
    .bank { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--u) * 8); }
    .word { min-height: calc(var(--u) * 44); padding: calc(var(--u) * 6) calc(var(--u) * 14); border: 2px solid var(--line); border-radius: calc(var(--u) * 14); background: #fff; font-weight: 700; font-size: calc(var(--u) * 16); box-shadow: 0 calc(var(--u) * 3) 0 var(--line); }
    .word:disabled { opacity: .3; box-shadow: none; cursor: default; }
    .pic { position: relative; margin: 0 auto; width: min(100%, calc(var(--u) * 300 * var(--ratio))); border-radius: calc(var(--u) * 14); overflow: hidden; background: #fff; border: 2px solid var(--line); cursor: crosshair; }
    .pic pl-media-image { height: 100%; --fit: fill; }
    .nopic { position: absolute; inset: 0; display: grid; place-items: center; color: var(--muted); font-weight: 700; }
    .spot { position: absolute; aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; border: calc(var(--u) * 4) solid var(--c-teal); box-shadow: 0 0 0 calc(var(--u) * 3) #fff; }
    .pin { position: absolute; width: calc(var(--u) * 30); height: calc(var(--u) * 30); transform: translate(-50%, -50%); border-radius: 50%; background: #0b3b5c66; border: calc(var(--u) * 4) solid #fff; box-shadow: 0 0 0 calc(var(--u) * 3) #0b3b5c; }
    .pin.bad { box-shadow: 0 0 0 calc(var(--u) * 3) #c4553f; background: #c4553f66 !important; border-color: #fff !important; }
    .pool { min-height: calc(var(--u) * 48); margin-bottom: calc(var(--u) * 12); }
    .word.held { border-color: #8cc7e8; background: #eef7fc; transform: translateY(calc(var(--u) * -3)); }
    .boxes { display: grid; gap: calc(var(--u) * 10); }
    .box { display: flex; flex-wrap: wrap; align-content: flex-start; gap: calc(var(--u) * 6); min-height: calc(var(--u) * 92); padding: calc(var(--u) * 10); border: 2px dashed var(--c-teal); border-radius: calc(var(--u) * 16); background: #ffffffb3; cursor: pointer; }
    .box.ready { background: var(--mint); }
    .box strong { width: 100%; font: 700 calc(var(--u) * 16)/1.2 var(--c-title, var(--font)); color: var(--ink); }
    .slot.pick { border-style: solid; }
    .menu { display: grid; overflow: hidden; border-radius: calc(var(--u) * 14); border: 2px solid #8cc7e8; background: #fff; }
    .menu button { min-height: calc(var(--u) * 46); padding: 0 calc(var(--u) * 14); text-align: left; border: 0; border-bottom: 1px solid var(--line); background: #fff; font-weight: 700; font-size: calc(var(--u) * 16); }
    .menu button:last-child { border-bottom: 0; }
    .menu button[aria-selected='true'] { background: #eef7fc; }
    .slide { padding: calc(var(--u) * 14); border-radius: calc(var(--u) * 16); border: 2px solid var(--line); background: #fff; }
    .slide output { display: block; text-align: center; font: 700 calc(var(--u) * 44)/1.1 var(--c-title, var(--font)); color: var(--ink); }
    .slide .row { display: flex; align-items: center; gap: calc(var(--u) * 8); }
    .slide input { flex: 1; min-width: 0; height: calc(var(--u) * 36); accent-color: var(--c-teal); }
    .nudge { flex: none; width: calc(var(--u) * 40); height: calc(var(--u) * 40); border-radius: 50%; border: 2px solid var(--line); background: #fff; font-weight: 700; font-size: calc(var(--u) * 22); line-height: 1; }
    .ends { display: flex; justify-content: space-between; padding: 0 calc(var(--u) * 52); font-weight: 700; font-size: calc(var(--u) * 13); color: var(--muted); }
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

  // ---------- Fill in the blanks ----------
  readonly pieces = computed(() => sentencePieces(this.a().sentence));

  fillBlank(i: number): void {
    const next = this.firstEmpty(blankCount(this.a().sentence));
    if (next !== undefined) this.put({ ...this.answer().put, [next]: i });
  }

  // ---------- Tap the picture ----------
  tapPicture(e: MouseEvent): void {
    if (this.locked()) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    this.changed.emit({ put: {}, at: { x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 } });
  }

  // ---------- Drag and drop: drag an item into a box, or tap the item and then the box ----------
  readonly held = signal<number | null>(null);

  inBox(j: number): number[] {
    return this.order().filter((i) => this.answer().put[i] === j);
  }

  dropIn(j: number): void {
    const i = this.held();
    this.held.set(null);
    if (i !== null) this.put({ ...this.answer().put, [i]: j });
  }

  // ---------- Dropdown ----------
  readonly open = signal<number | null>(null);

  toggle(k: number): void {
    if (!this.locked()) this.open.set(this.open() === k ? null : k);
  }

  choose(j: number): void {
    const k = this.open();
    this.open.set(null);
    if (k !== null) this.put({ ...this.answer().put, [k]: j });
  }

  // ---------- Slider ----------
  slideTo(v: number): void {
    const s = this.a().slider;
    if (s && !this.locked()) this.changed.emit({ put: {}, value: Math.min(s.max, Math.max(s.min, v)) });
  }
}

import {
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import {
  BoardKind,
  BoardParts,
  MAX_BLANKS,
  MAX_BOXES,
  MAX_ITEMS,
  MAX_SPOTS,
  MIN_BOXES,
  MIN_ITEMS,
  SliderScale,
  Spot,
  blankCount,
  olderApps,
  withSentence,
} from '../../core/boards';
import { Activity } from '../../core/models';
import { MediaImage } from '../../shared/media-image';

/**
 * Writing the answer board of a question in the lesson editor: put in order, fill in the blanks, tap the picture, drag
 * and drop, dropdown and slider (core/boards.ts). It gives back only what changed; the editor keeps the lesson.
 */
@Component({
  selector: 'pl-question-fields',
  imports: [MediaImage],
  template: `
    @let q = a();
    @switch (q.kind) {
      @case ('order') {
        <fieldset>
          <legend>Items · write them in the right order, the first one on top (the phone mixes them up)</legend>
          @for (c of q.choices; track $index; let j = $index, first = $first, last = $last) {
            <div class="row many">
              <span class="no">{{ j + 1 }}</span>
              <input class="input" [value]="c" (input)="setItem(j, val($event))" [placeholder]="['e.g. Nagising si Ana.', 'e.g. Kumain siya ng almusal.', 'e.g. Pumasok siya sa paaralan.'][j] ?? ''" maxlength="80" [attr.aria-label]="'Item ' + (j + 1)" />
              <button type="button" class="icon" (click)="swap(j, -1)" [disabled]="first" [attr.aria-label]="'Move item ' + (j + 1) + ' up'">↑</button>
              <button type="button" class="icon" (click)="swap(j, 1)" [disabled]="last" [attr.aria-label]="'Move item ' + (j + 1) + ' down'">↓</button>
              <button type="button" class="icon" (click)="removeItem(j)" [disabled]="q.choices.length <= minItems" [attr.aria-label]="'Remove item ' + (j + 1)">✕</button>
            </div>
          }
          @if (q.choices.length < maxItems) { <button type="button" class="link" (click)="addItem()">+ Add item {{ q.choices.length + 1 }}</button> }
        </fieldset>
      }
      @case ('blank') {
        <label class="field">
          <span>Sentence with the blanks</span>
          <textarea #s1 class="textarea" rows="2" maxlength="300" [value]="q.sentence ?? ''" (input)="setSentence(val($event))" placeholder="e.g. Si Ana ay ___ sa paaralan."></textarea>
        </label>
        <button type="button" class="btn btn-ghost btn-sm" (click)="putBlank(s1)" [disabled]="blanks() >= maxBlanks">+ Put a blank where the cursor is</button>
        @if (blanks()) {
          <fieldset>
            <legend>The right word of each blank</legend>
            @for (c of q.choices.slice(0, blanks()); track $index; let j = $index) {
              <div class="row"><span class="no">{{ j + 1 }}</span><input class="input right" [value]="c" (input)="setItem(j, val($event))" [placeholder]="'Word of blank ' + (j + 1)" maxlength="80" [attr.aria-label]="'Word of blank ' + (j + 1)" /></div>
            }
          </fieldset>
        }
        <fieldset>
          <legend>Extra words · wrong ones the child also sees</legend>
          @for (c of q.choices.slice(blanks()); track $index; let j = $index) {
            <div class="row">
              <input class="input" [value]="c" (input)="setItem(blanks() + j, val($event))" placeholder="An extra word" maxlength="80" [attr.aria-label]="'Extra word ' + (j + 1)" />
              <button type="button" class="icon" (click)="removeItem(blanks() + j)" [attr.aria-label]="'Remove extra word ' + (j + 1)">✕</button>
            </div>
          }
          @if (q.choices.length < maxItems) { <button type="button" class="link" (click)="addItem()">+ Add an extra word</button> }
        </fieldset>
      }
      @case ('hotspot') {
        @if (q.pictureId) {
          <p class="how">{{ q.spots?.length ? 'A tap inside any circle is right. Click the picture to add a place, up to ' + maxSpots + '.' : 'Click the right place on the picture.' }}</p>
          <div class="pic" [style.aspect-ratio]="q.pictureRatio || 1" [style.--ratio]="q.pictureRatio || 1" (click)="addSpot($event)">
            <pl-media-image [mediaId]="q.pictureId" alt="The picture of this question" />
            @for (s of q.spots ?? []; track $index; let j = $index) { <i class="spot" [style.left.%]="s.x" [style.top.%]="s.y" [style.width.%]="s.r * 2">{{ j + 1 }}</i> }
          </div>
          @for (s of q.spots ?? []; track $index; let j = $index) {
            <div class="row">
              <span class="no">{{ j + 1 }}</span>
              <label class="size">Size of the place
                <select class="select sm" (change)="sizeSpot(j, +val($event))">
                  @for (z of sizes; track z.r) { <option [value]="z.r" [selected]="z.r === s.r">{{ z.label }}</option> }
                </select>
              </label>
              <button type="button" class="icon" (click)="removeSpot(j)" [attr.aria-label]="'Remove place ' + (j + 1)">✕</button>
            </div>
          }
          <button type="button" class="link" (click)="pictureRemoved.emit()">Remove the picture</button>
        } @else {
          <label class="btn btn-ghost btn-sm up"><input type="file" accept="image/*" class="sr-only" (change)="pictureChosen.emit($event)" />+ Add the picture</label>
          <p class="how">Then click the right place on it. For the child, the whole picture can be tapped.</p>
        }
      }
      @case ('drag') {
        <fieldset>
          <legend>Boxes · {{ minBoxes }} or {{ maxBoxes }}</legend>
          @for (b of q.boxes ?? []; track $index; let j = $index) {
            <div class="row">
              <span class="no">{{ j + 1 }}</span>
              <input class="input" [value]="b" (input)="setBox(j, val($event))" [placeholder]="['e.g. Prutas', 'e.g. Gulay', 'e.g. Karne'][j]" maxlength="40" [attr.aria-label]="'Name of box ' + (j + 1)" />
              <button type="button" class="icon" (click)="removeBox(j)" [disabled]="(q.boxes ?? []).length <= minBoxes" [attr.aria-label]="'Remove box ' + (j + 1)">✕</button>
            </div>
          }
          @if ((q.boxes ?? []).length < maxBoxes) { <button type="button" class="link" (click)="addBox()">+ Add box {{ (q.boxes ?? []).length + 1 }}</button> }
        </fieldset>
        <fieldset>
          <legend>Items · choose the box each one belongs in</legend>
          @for (c of q.choices; track $index; let j = $index) {
            <div class="row many">
              <input class="input" [value]="c" (input)="setItem(j, val($event))" [placeholder]="['e.g. mangga', 'e.g. talong', 'e.g. saging', 'e.g. repolyo'][j] ?? ''" maxlength="80" [attr.aria-label]="'Item ' + (j + 1)" />
              <select class="select sm" (change)="setInto(j, +val($event))" [attr.aria-label]="'Box of item ' + (j + 1)">
                <option value="-1" [selected]="(q.into?.[j] ?? -1) < 0">Choose the box</option>
                @for (b of q.boxes ?? []; track $index; let k = $index) { <option [value]="k" [selected]="q.into?.[j] === k">{{ b || 'Box ' + (k + 1) }}</option> }
              </select>
              <button type="button" class="icon" (click)="removeItem(j)" [disabled]="q.choices.length <= 2" [attr.aria-label]="'Remove item ' + (j + 1)">✕</button>
            </div>
          }
          @if (q.choices.length < maxItems) { <button type="button" class="link" (click)="addItem()">+ Add item {{ q.choices.length + 1 }}</button> }
        </fieldset>
      }
      @case ('dropdown') {
        <label class="field">
          <span>Sentence with the blanks</span>
          <textarea #s2 class="textarea" rows="2" maxlength="300" [value]="q.sentence ?? ''" (input)="setSentence(val($event))" placeholder="e.g. Ang araw ay ___ at ang yelo ay ___."></textarea>
        </label>
        <button type="button" class="btn btn-ghost btn-sm" (click)="putBlank(s2)" [disabled]="blanks() >= maxBlanks">+ Put a blank where the cursor is</button>
        @for (l of q.lists ?? []; track $index; let k = $index) {
          <fieldset>
            <legend>List of blank {{ k + 1 }} · tick the right word</legend>
            @for (o of l.options; track $index; let j = $index) {
              <div class="row">
                <input type="radio" [name]="q.id + '-' + k" [checked]="l.answer === j" (change)="setList(k, l.options, j)" [attr.aria-label]="'Word ' + (j + 1) + ' of list ' + (k + 1) + ' is right'" />
                <input class="input" [class.right]="l.answer === j" [value]="o" (input)="setOption(k, j, val($event))" [placeholder]="['e.g. mainit', 'e.g. malamig'][j] ?? ''" maxlength="80" [attr.aria-label]="'Word ' + (j + 1) + ' of list ' + (k + 1)" />
                <button type="button" class="icon" (click)="removeOption(k, j)" [disabled]="l.options.length <= 2" [attr.aria-label]="'Remove word ' + (j + 1) + ' of list ' + (k + 1)">✕</button>
              </div>
            }
            @if (l.options.length < 4) { <button type="button" class="link" (click)="setList(k, l.options.concat(''), l.answer)">+ Add a word</button> }
          </fieldset>
        }
      }
      @case ('slider') {
        @if (q.slider; as s) {
          <div class="nums">
            @for (n of numbers; track n.key) {
              <label class="field"><span>{{ n.label }}</span><input class="input" [class.right]="n.key === 'value'" type="number" step="1" [value]="s[n.key]" (input)="setSlider(n.key, val($event))" /></label>
            }
          </div>
          <p class="how">The child slides from {{ s.min }} to the right number, then taps SURIIN.</p>
        }
      }
    }
  `,
  styles: `
    :host { display: grid; gap: 12px; }
    fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 8px; min-width: 0; }
    legend { margin-bottom: 6px; font-weight: 700; font-size: 13.5px; color: var(--ink-2); }
    .row { display: flex; align-items: center; gap: 8px; }
    .row .input { flex: 1 1 130px; min-width: 0; }
    .no { width: 26px; height: 26px; flex: none; border-radius: 8px; display: grid; place-items: center; background: var(--cream-2); font-weight: 700; font-size: 13px; }
    .icon { flex: none; width: 34px; height: 34px; display: grid; place-items: center; padding: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--white); color: var(--ink); font-size: 14px; cursor: pointer; &:disabled { opacity: .35; cursor: not-allowed; } }
    .link { justify-self: start; padding: 4px 0; border: 0; background: none; color: var(--accent); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
    /* As in the editor: 44 px to tap on a touch screen, and on a phone the buttons go under their row. */
    @media (pointer: coarse) { .icon { width: 44px; height: 44px; } }
    @container (max-width: 599px) { .row.many { flex-wrap: wrap; } .row.many .input { flex-basis: calc(100% - 42px); } }
    .input.right { border-color: var(--accent); background: var(--accent-tint); }
    .btn { justify-self: start; }
    .textarea { min-height: 68px; }
    .field { display: grid; gap: 6px; span { font-weight: 700; font-size: 13.5px; } }
    .how { margin: 0; font-size: 13.5px; color: var(--muted); }
    .up { cursor: pointer; &:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; } }
    .pic { position: relative; width: min(100%, 420px, calc(360px * var(--ratio))); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; cursor: crosshair; }
    .pic pl-media-image { height: 100%; --fit: fill; }
    .spot { position: absolute; aspect-ratio: 1; transform: translate(-50%, -50%); display: grid; place-items: center; border-radius: 50%; border: 3px solid var(--accent); box-shadow: 0 0 0 2px #fff; background: #ffffff66; color: var(--accent); font: 700 14px/1 var(--font); pointer-events: none; }
    .size { display: flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 700; }
    .select.sm { min-height: 34px; padding-block: 4px; font-size: 13.5px; width: auto; max-width: 180px; }
    input[type='radio'] { width: 20px; height: 20px; flex: none; accent-color: var(--accent); }
    .nums { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
  `,
})
export class QuestionFields {
  readonly a = input.required<Activity>();
  readonly changed = output<Partial<Activity>>();
  /** The picture's file, and "Remove the picture": the editor saves and deletes files. */
  readonly pictureChosen = output<Event>();
  readonly pictureRemoved = output<void>();

  readonly minItems = MIN_ITEMS;
  readonly maxItems = MAX_ITEMS;

  val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  // ---------- The items or words (the question's choices) ----------
  setItem(i: number, value: string): void {
    this.changed.emit({ choices: this.a().choices.map((c, j) => (j === i ? value : c)) });
  }

  addItem(): void {
    this.changed.emit({
      choices: [...this.a().choices, ''],
      ...(this.a().into ? { into: [...this.a().into!, -1] } : {}),
    });
  }

  removeItem(i: number): void {
    this.changed.emit({
      choices: this.a().choices.filter((_, j) => j !== i),
      ...(this.a().into ? { into: this.a().into!.filter((_, j) => j !== i) } : {}),
    });
  }

  swap(i: number, by: -1 | 1): void {
    const choices = [...this.a().choices];
    [choices[i], choices[i + by]] = [choices[i + by], choices[i]];
    this.changed.emit({ choices });
  }

  // ---------- The sentence and its blanks ----------
  readonly maxBlanks = MAX_BLANKS;
  readonly blanks = computed(() => blankCount(this.a().sentence));

  setSentence(value: string, at?: number): void {
    this.changed.emit(withSentence(this.a(), value, at));
  }

  /** A blank where the cursor is, with a space on each side where a word would touch it. */
  putBlank(box: HTMLTextAreaElement): void {
    const from = box.selectionStart ?? box.value.length, to = box.selectionEnd ?? from;
    const before = box.value.slice(0, from), after = box.value.slice(to);
    const gap = (text: string, edge: RegExp) => (text && !edge.test(text) ? ' ' : '');
    const left = `${before}${gap(before, /[\s(]$/)}___`;
    this.setSentence(left + gap(after, /^[\s.,!?;:)]/) + after, blankCount(before));
    setTimeout(() => {
      box.focus();
      box.setSelectionRange(left.length, left.length);
    });
  }

  // ---------- The right places on the picture ----------
  readonly maxSpots = MAX_SPOTS;
  readonly sizes = [
    { r: 8, label: 'Small' },
    { r: 12, label: 'Medium' },
    { r: 18, label: 'Large' },
  ];

  private setSpots(spots: Spot[]): void {
    this.changed.emit({ spots });
  }

  addSpot(e: MouseEvent): void {
    const spots = this.a().spots ?? [];
    if (spots.length >= MAX_SPOTS) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const pct = (v: number) => Math.round(v * 1000) / 10;
    this.setSpots([...spots, { x: pct((e.clientX - box.left) / box.width), y: pct((e.clientY - box.top) / box.height), r: spots.at(-1)?.r ?? 12 }]);
  }

  sizeSpot(i: number, r: number): void {
    this.setSpots((this.a().spots ?? []).map((s, j) => (j === i ? { ...s, r } : s)));
  }

  removeSpot(i: number): void {
    this.setSpots((this.a().spots ?? []).filter((_, j) => j !== i));
  }

  // ---------- The boxes ----------
  readonly minBoxes = MIN_BOXES;
  readonly maxBoxes = MAX_BOXES;

  setBox(i: number, value: string): void {
    this.changed.emit({ boxes: (this.a().boxes ?? []).map((b, j) => (j === i ? value : b)) });
  }

  addBox(): void {
    this.changed.emit({ boxes: [...(this.a().boxes ?? []), ''] });
  }

  /** The items of a removed box need a box again. */
  removeBox(i: number): void {
    this.changed.emit({
      boxes: (this.a().boxes ?? []).filter((_, j) => j !== i),
      into: (this.a().into ?? []).map((k) => (k === i ? -1 : k > i ? k - 1 : k)),
    });
  }

  setInto(i: number, box: number): void {
    this.changed.emit({ into: this.a().choices.map((_, j) => (j === i ? box : (this.a().into?.[j] ?? -1))) });
  }

  // ---------- The lists of a Dropdown ----------
  private change(kind: BoardKind, parts: BoardParts): void {
    this.changed.emit({ ...parts, ...olderApps(kind, parts) });
  }

  setList(k: number, options: string[], answer: number): void {
    this.change('dropdown', { lists: (this.a().lists ?? []).map((l, i) => (i === k ? { options, answer } : l)) });
  }

  setOption(k: number, j: number, value: string): void {
    const l = this.a().lists![k];
    this.setList(k, l.options.map((o, i) => (i === j ? value : o)), l.answer);
  }

  removeOption(k: number, j: number): void {
    const l = this.a().lists![k];
    this.setList(k, l.options.filter((_, i) => i !== j), j === l.answer ? 0 : j < l.answer ? l.answer - 1 : l.answer);
  }

  // ---------- The slider's numbers ----------
  readonly numbers: { key: keyof SliderScale; label: string }[] = [
    { key: 'min', label: 'First number' },
    { key: 'max', label: 'Last number' },
    { key: 'step', label: 'Each step' },
    { key: 'value', label: 'Right number' },
  ];

  /** An emptied number box counts as 0 until a number is typed. */
  setSlider(key: keyof SliderScale, value: string): void {
    this.change('slider', { slider: { ...this.a().slider!, [key]: Math.trunc(Math.max(-1e6, Math.min(1e6, Number(value)))) || 0 } });
  }
}

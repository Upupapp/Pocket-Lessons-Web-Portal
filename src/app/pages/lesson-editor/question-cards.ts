import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiError } from '../../core/api';
import { MAX_ITEMS, QUESTION_TYPES, asType, boardKind, isBoard, looksAtPicture, questionTypeLabel } from '../../core/boards';
import { choiceFilled, choiceMediaOf, withChoiceMedia, withoutChoice } from '../../core/choices';
import { Confirm } from '../../core/confirm';
import { questionFiles } from '../../core/lesson-files';
import { silentChoices } from '../../core/lesson-sound';
import { MediaTrash } from '../../core/media-trash';
import { Activity, ActivityKind, ChoiceMedia, MAX_CHOICES, MAX_PAIRS, MIN_CHOICES, MIN_PAIRS, MatchPair, uid } from '../../core/models';
import { Processing } from '../../core/processing';
import { media } from '../../core/storage';
import { MediaImage } from '../../shared/media-image';
import { shrinkPicture } from '../../shared/picture';
import { Recording, VoiceRecorder } from '../../shared/voice-recorder';
import { NoSound } from './no-sound';
import { QuestionFields } from './question-fields';

/** Removing a question with something in it asks first; an empty one goes at once. */
export async function mayRemove(confirm: Confirm, a: Activity, n: number): Promise<boolean> {
  const text = a.prompt.trim().replace(/\s+/g, ' ');
  if (!text && !questionFiles(a).length && !a.choices.some((_, i) => choiceFilled(a, i))) return true;
  return confirm.ask({
    title: `Remove question ${n}?`,
    detail: `The question${text ? ` “${text.length > 60 ? text.slice(0, 60).trimEnd() + '…' : text}”` : ''} is removed with its choices${a.audioId ? ' and recording' : ''}. Right after, Undo (Ctrl+Z) can bring it back.`,
    action: 'Remove question',
  });
}

/**
 * Writing questions in the lesson editor, one card each: the questions at the end of a lesson, and those inside a part
 * (an activity of questions, core/child-tasks.ts). It gives back the whole list after every change; the editor keeps the
 * lesson. Files that are no longer used wait in the trash until the editor closes, so Undo can bring them back.
 */
@Component({
  selector: 'pl-question-cards',
  imports: [FormsModule, MediaImage, NoSound, QuestionFields, VoiceRecorder],
  template: `
    @for (a of questions(); track a.id; let i = $index, first = $first, last = $last) {
      @let multi = a.kind === 'multi';
      <div class="activity" [id]="'act-' + a.id" [class.land]="landed() === a.id">
        <div class="act-head">
          <strong>Question {{ i + 1 }}</strong>
          <label class="kind-pick">
            <span class="sr-only">Type of question {{ i + 1 }}</span>
            <select class="select" [ngModel]="a.kind ?? 'choice'" (ngModelChange)="setType(a, i, $event)">
              @for (t of types; track t.key) { <option [value]="t.key">{{ t.label }}</option> }
            </select>
          </label>
          @if (a.auto) {
            <span class="pill pill-sun">Suggested · please check</span>
            <button type="button" class="btn btn-ghost btn-sm" (click)="patch(a.id, { auto: false })">Looks right</button>
          }
          <div class="tools">
            <button type="button" class="icon" (click)="move(i, -1)" [disabled]="first" [attr.aria-label]="'Move question ' + (i + 1) + ' up'">
              <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
            </button>
            <button type="button" class="icon" (click)="move(i, 1)" [disabled]="last" [attr.aria-label]="'Move question ' + (i + 1) + ' down'">
              <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
            </button>
            <button type="button" class="icon danger" (click)="remove(a)" [disabled]="keepOne() && questions().length < 2" [attr.aria-label]="'Remove question ' + (i + 1)">✕</button>
          </div>
        </div>
        @if ((a.kind ?? 'choice') === 'choice' && a.prompt.includes('maririnig mo') && a.choices[a.answer]) {
          <p class="say">When you record this question, say: <strong>“Tapikin ang salitang {{ a.choices[a.answer] }}.”</strong> The word isn't written in the question, so the child has to listen for it.</p>
        }
        <label class="field">
          <span>Question the child hears and reads</span>
          <textarea class="textarea ask" rows="1" [ngModel]="a.prompt" (ngModelChange)="patch(a.id, { prompt: $event, auto: false })" [placeholder]="a.kind === 'truefalse' ? 'e.g. Si Mika ay pumunta sa paaralan.' : a.kind === 'match' ? 'e.g. Itugma ang salita sa kahulugan nito.' : (boardKind(a.kind)?.prompt ?? 'e.g. Alin ang pusa?')" maxlength="300"></textarea>
        </label>
        <pl-voice-recorder [audioId]="a.audioId" label="Record this question" (recorded)="patch(a.id, $event)" (removed)="removeRecording(a)" />
        @if (looksAtPicture(a) && a.pictureId) {
          <!-- The picture the child looks at before answering. -->
          <div class="look">
            <span class="q-pic"><pl-media-image [mediaId]="a.pictureId" [alt]="'Picture of question ' + (i + 1)" /></span>
            <span class="small muted">The child sees this picture above the choices.</span>
            <button type="button" class="link" (click)="removePicture(a)">Remove the picture</button>
          </div>
        }
        @if (a.kind === 'truefalse') {
          <fieldset class="choices tf">
            <legend class="label">The sentence is · tick one</legend>
            @for (c of a.choices; track $index; let j = $index) {
              <label class="choice" [class.right]="a.answer === j">
                <input type="radio" [name]="'ans-' + a.id" [checked]="a.answer === j" (change)="patch(a.id, { answer: j })" />
                <span>{{ c }}</span>
              </label>
            }
          </fieldset>
        } @else if (a.kind === 'match') {
          <fieldset class="choices">
            <legend class="label">Pairs · each left item with its right one, words or a picture (the phone mixes up the right side)</legend>
            @for (pr of a.pairs ?? []; track $index; let j = $index) {
              <div class="choice">
                <span class="letter">{{ j + 1 }}</span>
                <input class="input" [ngModel]="pr.left" (ngModelChange)="setPair(a, j, { left: $event })" [placeholder]="['matulungin', 'palengke', 'basket', 'kamatis'][j]" maxlength="80" [attr.aria-label]="'Pair ' + (j + 1) + ', left'" />
                <span class="arrow" aria-hidden="true">↔</span>
                @if (pr.pictureId) {
                  <span class="c-pic"><pl-media-image [mediaId]="pr.pictureId" [alt]="'Picture of pair ' + (j + 1)" /><button type="button" (click)="removePairPicture(a, j)" [attr.aria-label]="'Remove the picture of pair ' + (j + 1)">✕</button></span>
                }
                <input class="input" [ngModel]="pr.right" (ngModelChange)="setPair(a, j, { right: $event })" [placeholder]="pr.pictureId ? 'What the picture shows' : ['mahilig tumulong', 'pamilihan', 'lalagyan', 'gulay'][j]" maxlength="80" [attr.aria-label]="pr.pictureId ? 'What the picture of pair ' + (j + 1) + ' shows' : 'Pair ' + (j + 1) + ', right'" />
                @if (!pr.pictureId) {
                  <label class="icon add-file" [title]="'Show a picture on the right side of pair ' + (j + 1)"><input type="file" accept="image/*" class="sr-only" (change)="addPicture(a.id, 'pair', j, $event)" [attr.aria-label]="'Show a picture on the right side of pair ' + (j + 1)" /><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="PICTURE" /></svg></label>
                }
                <button type="button" class="icon" (click)="removePair(a, j)" [disabled]="(a.pairs ?? []).length <= minPairs" [attr.aria-label]="'Remove pair ' + (j + 1)">✕</button>
              </div>
            }
            @if ((a.pairs ?? []).length < maxPairs) { <button type="button" class="link" (click)="addPair(a)">+ Add pair {{ (a.pairs ?? []).length + 1 }}</button> }
          </fieldset>
        } @else if (isBoard(a) && !multi) {
          <pl-question-fields [a]="a" (changed)="patch(a.id, $event)" (pictureChosen)="addPicture(a.id, 'question', 0, $event)" (pictureRemoved)="removePicture(a)" />
        } @else {
          <!-- Multiple Choice has one right choice, Multiple Select one or more. -->
          <fieldset class="choices">
            <legend class="label">Choices · tick {{ multi ? 'every right one' : 'the right one' }}. A choice can be words, a picture, a sound, or all of them.</legend>
            @for (c of a.choices; track $index; let j = $index) {
              @let cm = choiceMediaOf(a, j);
              @let right = multi ? !!a.answers?.includes(j) : a.answer === j;
              <div class="choice" [class.right]="right">
                <span class="letter">{{ letters[j] }}</span>
                <input [type]="multi ? 'checkbox' : 'radio'" [name]="'ans-' + a.id" [checked]="right" (change)="tick(a, j)" [attr.aria-label]="'Choice ' + letters[j] + ' is correct'" />
                @if (cm.pictureId) {
                  <span class="c-pic"><pl-media-image [mediaId]="cm.pictureId" [alt]="'Picture of choice ' + letters[j]" /><button type="button" (click)="removeChoicePicture(a.id, j)" [attr.aria-label]="'Remove the picture of choice ' + letters[j]">✕</button></span>
                }
                <input class="input" [ngModel]="c" (ngModelChange)="setChoice(a, j, $event)" [placeholder]="cm.pictureId || cm.audioId || cm.sound ? 'Words (optional)' : 'Choice ' + letters[j] + ', e.g. ' + ['pusa', 'aso', 'ibon', 'isda', 'bata', 'bola'][j]" maxlength="120" [attr.aria-label]="'Words of choice ' + letters[j]" />
                @if (!cm.pictureId) {
                  <label class="icon add-file" [title]="'Add a picture to choice ' + letters[j]"><input type="file" accept="image/*" class="sr-only" (change)="addPicture(a.id, 'choice', j, $event)" [attr.aria-label]="'Add a picture to choice ' + letters[j]" /><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="PICTURE" /></svg></label>
                }
                @if (!cm.audioId) {
                  <!-- Pressed, the choice is a sound: it can be recorded now, or later (a missing voice, not an empty choice). -->
                  <button type="button" class="icon" [class.on]="cm.sound" [attr.aria-pressed]="!!cm.sound" (click)="setSound(a.id, j, !cm.sound)" [title]="cm.sound ? 'Choice ' + letters[j] + ' is a sound. Press to take it off.' : 'Add a sound to choice ' + letters[j]" [attr.aria-label]="'Choice ' + letters[j] + ' is a sound'"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></svg></button>
                }
                <button type="button" class="icon" (click)="removeChoice(a, j)" [disabled]="a.choices.length <= minChoices" [attr.aria-label]="'Remove choice ' + letters[j]">✕</button>
              </div>
              @if (cm.audioId || cm.sound) {
                <div class="choice-sound">
                  <pl-voice-recorder [audioId]="cm.audioId" [label]="'Record choice ' + letters[j]" hint="The child taps the choice to hear it." (recorded)="onChoiceRecorded(a.id, j, $event)" (removed)="onChoiceRecordingRemoved(a.id, j)" />
                </div>
              }
            }
            @if (a.choices.length < (multi ? maxItems : maxChoices)) { <button type="button" class="link" (click)="addChoice(a)">+ Add choice {{ letters[a.choices.length] }}</button> }
          </fieldset>
          @if (canBeSilent() && silentChoices(a).length) {
            <pl-no-sound [on]="a.voice === 'none'" what="question" [choices]="true" (changed)="noSound.emit({ id: a.id, on: $event })" />
          }
        }
        @if (error(); as e) { @if (e.id === a.id) { <p class="error-text" role="alert">{{ e.text }}</p> } }
        @if (a.hint !== undefined) {
          <label class="field">
            <span>Hint after a wrong answer <small>(optional)</small></span>
            <input class="input hint-box" [ngModel]="a.hint" (ngModelChange)="patch(a.id, { hint: $event })" (blur)="tidyHint(a)" maxlength="300" placeholder="e.g. Basahin ulit ang unang pangungusap." />
          </label>
        }
        @if ((looksAtPicture(a) && !a.pictureId) || a.hint === undefined) {
          <div class="extras">
            @if (looksAtPicture(a) && !a.pictureId) { <label class="link"><input type="file" accept="image/*" class="sr-only" (change)="addPicture(a.id, 'question', 0, $event)" />+ Add a picture to look at</label> }
            @if (a.hint === undefined) { <button type="button" class="link" (click)="addHint(a)">+ Add a hint for a wrong answer</button> }
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host { display: grid; gap: 12px; min-width: 0; }
    .activity { border: 1px solid var(--line); border-radius: var(--r-lg); padding: 14px; display: grid; gap: 12px; background: var(--surface); scroll-margin: 24px 0 80px; min-width: 0; }
    .act-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .tools { display: flex; gap: 6px; margin-left: auto; }
    .kind-pick .select { min-height: 34px; padding-block: 4px; font-size: 13.5px; width: auto; }
    .ask { min-height: 44px; resize: none; field-sizing: content; }
    .say { margin: 0; padding: 10px 12px; border-radius: var(--r-md); background: var(--surface-2); border: 1px solid var(--line); color: var(--ink-2); font-size: 14px; }
    .field small { font-weight: 400; color: var(--muted); }
    .choices { border: 0; padding: 0; margin: 0; display: grid; gap: 8px; min-width: 0; }
    .choices legend { margin-bottom: 6px; }
    .choice { display: flex; align-items: center; gap: 10px; }
    .choice input:is([type='radio'], [type='checkbox']) { width: 20px; height: 20px; accent-color: var(--teal); flex: none; }
    .choice .input { flex: 1 1 130px; min-width: 0; }
    .letter { width: 26px; height: 26px; flex: none; border-radius: 8px; display: grid; place-items: center; background: var(--cream-2); font-weight: 700; font-size: 13px; }
    .choice.right .letter { background: var(--teal); color: #fff; }
    .choice.right .input { border-color: var(--accent); background: var(--accent-tint); }
    .arrow { color: var(--muted); font-weight: 700; }
    .tf { display: flex; flex-wrap: wrap; gap: 10px; }
    .tf .choice { padding: 8px 14px; border: 1.5px solid var(--line); border-radius: 12px; cursor: pointer; font-weight: 700; }
    .tf .choice.right { border-color: var(--teal); background: var(--mint); color: var(--teal); }
    .icon {
      flex: none; width: 34px; height: 34px; display: inline-grid; place-items: center; padding: 0; border: 1px solid var(--line); border-radius: 10px;
      background: var(--white); color: var(--ink); font-size: 14px; cursor: pointer;
      &:disabled { opacity: .35; cursor: not-allowed; }
      &.danger:hover:not(:disabled) { color: var(--red); border-color: #e9c3bb; }
      &.on { background: var(--accent-tint); border-color: var(--accent); color: var(--accent); }
      svg path { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    }
    .add-file:hover { border-color: var(--teal); color: var(--teal); }
    .add-file:focus-within, .extras label:focus-within { outline: 3px solid var(--accent); outline-offset: 1px; }
    .link { justify-self: start; padding: 4px 0; border: 0; background: none; color: var(--accent); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
    .extras { display: flex; flex-wrap: wrap; gap: 2px 20px; }
    /* A picture: the question's own, or a small one on a choice or a pair. */
    .look { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; }
    .q-pic { width: 132px; height: 92px; border-radius: 12px; border: 1px solid var(--line); background: var(--white); overflow: hidden; --fit: contain; }
    .q-pic pl-media-image { height: 100%; }
    .c-pic { position: relative; flex: none; width: 58px; height: 46px; border-radius: 10px; border: 1px solid var(--line); background: var(--white); --fit: contain; }
    .c-pic pl-media-image { height: 100%; border-radius: inherit; }
    .c-pic button { position: absolute; top: -7px; right: -7px; width: 22px; height: 22px; border-radius: 50%; border: 0; padding: 0; background: rgba(22, 60, 59, .85); color: #fff; font-size: 11px; cursor: pointer; }
    .c-pic button::after { content: ''; position: absolute; inset: -8px; }
    .choice-sound { margin: 0 0 4px 36px; padding: 6px 10px; border-radius: 12px; background: var(--surface-2); border: 1px solid var(--line); }
    @container (max-width: 820px) { .choice { flex-wrap: wrap; } .choice-sound { margin-left: 0; } }
    @media (pointer: coarse) { .icon { width: 44px; height: 44px; } .link { padding: 10px 0; } }
    /* A new question rises into place; "Show me" makes one glow for a moment (as in the editor). */
    .land { animation: card-in .46s cubic-bezier(.2, .8, .2, 1) both, card-ring 1.3s ease-out .3s; }
    .jump-glow { animation: card-glow 2.1s ease-out; }
    @keyframes card-in { from { opacity: 0; transform: translateY(16px) scale(.985); } to { opacity: 1; transform: none; } }
    @keyframes card-ring { 0% { box-shadow: 0 0 0 0 rgba(20, 107, 96, 0); } 20% { box-shadow: 0 0 0 4px rgba(20, 107, 96, .24); } 100% { box-shadow: 0 0 0 12px rgba(20, 107, 96, 0); } }
    @keyframes card-glow { 0%, 30% { box-shadow: 0 0 0 4px #f6cc59, 0 0 0 10px rgba(246, 204, 89, .35); } 100% { box-shadow: 0 0 0 0 rgba(246, 204, 89, 0); } }
    @media (prefers-reduced-motion: reduce) { .land { animation: none; } .jump-glow { animation: none; outline: 3px solid #f6cc59; outline-offset: 3px; } }
  `,
})
export class QuestionCards {
  readonly questions = input.required<Activity[]>();
  /** The lesson's language: "True or False" has its two words in it. */
  readonly language = input('');
  /** A question just added: it rises into place. */
  readonly landed = input<string | null>(null);
  /** The last question cannot be removed (an activity inside a part is removed with its page). */
  readonly keepOne = input(false);
  /** Each question can be published without sound (those at the end of the lesson; inside a part, the page is). */
  readonly canBeSilent = input(false);
  readonly changed = output<Activity[]>();
  /** Something was removed or changed at once (after `changed`): the editor shows the message with Undo. */
  readonly removed = output<string>();
  /** "Publish without sound" was turned on or off for a question. */
  readonly noSound = output<{ id: string; on: boolean }>();

  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  private readonly trash = inject(MediaTrash);

  readonly types = QUESTION_TYPES;
  readonly letters = 'ABCDEF';
  readonly maxItems = MAX_ITEMS;
  readonly minChoices = MIN_CHOICES;
  readonly maxChoices = MAX_CHOICES;
  readonly minPairs = MIN_PAIRS;
  readonly maxPairs = MAX_PAIRS;
  readonly boardKind = boardKind;
  readonly isBoard = isBoard;
  readonly looksAtPicture = looksAtPicture;
  readonly choiceMediaOf = choiceMediaOf;
  readonly silentChoices = silentChoices;
  readonly PICTURE = 'M3.5 5.5h17v13h-17zM4 16.5l4.5-4 4 3.5 3-2.5 4.5 3.5M9 10.2a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0z';
  /** A picture could not be used: which question, and why. */
  readonly error = signal<{ id: string; text: string } | null>(null);

  patch(id: string, change: Partial<Activity>): void {
    this.changed.emit(this.questions().map((a) => (a.id === id ? { ...a, ...change } : a)));
  }

  private now(id: string): Activity | undefined {
    return this.questions().find((a) => a.id === id);
  }

  /** A change that can take files off the question: they wait in the trash. */
  private without(a: Activity, change: Partial<Activity>, message = ''): void {
    const kept = new Set(questionFiles({ ...a, ...change }).map((f) => f.id));
    this.patch(a.id, change);
    for (const f of questionFiles(a)) if (!kept.has(f.id)) void this.trash.drop(f.id);
    if (message) this.removed.emit(message);
  }

  setType(a: Activity, i: number, kind: ActivityKind): void {
    if ((a.kind ?? 'choice') !== kind) this.without(a, asType(a, kind, this.language()), `Question ${i + 1} is now “${questionTypeLabel(kind)}”.`);
  }

  move(i: number, delta: -1 | 1): void {
    const list = [...this.questions()];
    if (!list[i + delta]) return;
    [list[i], list[i + delta]] = [list[i + delta], list[i]];
    this.changed.emit(list);
  }

  async remove(a: Activity): Promise<void> {
    const n = this.questions().indexOf(a) + 1;
    if (!(await mayRemove(this.confirm, a, n))) return;
    const cur = this.now(a.id);
    if (!cur) return;
    this.changed.emit(this.questions().filter((x) => x.id !== a.id));
    for (const f of questionFiles(cur)) void this.trash.drop(f.id);
    this.removed.emit(`Question ${n} removed.`);
  }

  removeRecording(a: Activity): void {
    this.patch(a.id, { audioId: undefined, audioBytes: undefined, audioSeconds: undefined });
    this.removed.emit('Recording deleted.');
  }

  // ---------- A hint ----------
  addHint(a: Activity): void {
    this.patch(a.id, { hint: '' });
    setTimeout(() => document.querySelector<HTMLElement>(`#act-${a.id} .hint-box`)?.focus());
  }

  tidyHint(a: Activity): void {
    if (!a.hint?.trim()) this.patch(a.id, { hint: undefined });
  }

  // ---------- Pictures ----------
  /** A picture to look at (or to tap), on a choice, or on the right side of a pair. */
  async addPicture(id: string, on: 'question' | 'choice' | 'pair', at: number, event: Event): Promise<void> {
    const box = event.target as HTMLInputElement;
    const file = box.files?.[0];
    box.value = '';
    if (!file) return;
    this.error.set(null);
    const r = await this.processing.run({
      title: 'Adding the picture',
      detail: `${on === 'choice' ? `Choice ${this.letters[at]} · ` : on === 'pair' ? `Pair ${at + 1} · ` : ''}${file.name}`,
      from: box.closest('label'),
      quick: true,
      errors: 'inline',
      run: async () => {
        // On a choice or a pair it is small on the phone (half a screen at most), so small in the lesson too.
        const blob = await (on === 'question' ? shrinkPicture(file) : shrinkPicture(file, 320));
        const pictureId = uid('img');
        const picture = { pictureId, pictureBytes: blob.size };
        let ratio = 1;
        if (on === 'question') {
          const size = await createImageBitmap(blob);
          ratio = Math.round(Math.min(10, Math.max(0.1, size.width / size.height)) * 1000) / 1000;
          size.close();
        }
        await media.put(pictureId, blob);
        const a = this.now(id);
        if (!a) return;
        if (on === 'choice') this.setChoiceMedia(id, at, picture);
        else if (on === 'pair') this.setPair(a, at, picture);
        // "Tap the picture": its places are marked again, they belong to the old picture.
        else this.without(a, { ...picture, pictureRatio: ratio, ...(a.kind === 'hotspot' ? { spots: [] } : {}) });
      },
      errorText: (err) => (err instanceof ApiError ? `The picture was not saved. ${err.message}` : 'That file could not be used as a picture. Try a JPG or PNG.'),
    });
    if (!r.ok) this.error.set({ id, text: r.error });
  }

  removePicture(a: Activity): void {
    this.without(a, { pictureId: undefined, pictureBytes: undefined, pictureRatio: undefined, ...(a.kind === 'hotspot' ? { spots: [] } : {}) }, 'Picture removed.');
  }

  // ---------- Choices ----------
  tick(a: Activity, j: number): void {
    if (a.kind !== 'multi') return this.patch(a.id, { answer: j });
    const was = a.answers ?? [];
    const answers = (was.includes(j) ? was.filter((x) => x !== j) : [...was, j]).sort((x, y) => x - y);
    this.patch(a.id, { answers, answer: answers[0] ?? 0 });
  }

  setChoice(a: Activity, j: number, value: string): void {
    this.patch(a.id, { choices: a.choices.map((c, i) => (i === j ? value : c)) });
  }

  addChoice(a: Activity): void {
    this.patch(a.id, { choices: [...a.choices, ''], ...(a.choiceMedia ? { choiceMedia: [...a.choiceMedia, {}] } : {}) });
  }

  removeChoice(a: Activity, j: number): void {
    if (a.choices.length <= MIN_CHOICES) return;
    const change: Partial<Activity> = { choices: a.choices.filter((_, i) => i !== j), choiceMedia: withoutChoice(a, j) };
    if (a.kind === 'multi') {
      change.answers = (a.answers ?? []).filter((x) => x !== j).map((x) => (x > j ? x - 1 : x));
      change.answer = change.answers[0] ?? 0;
    } else change.answer = j === a.answer ? 0 : j < a.answer ? a.answer - 1 : a.answer;
    this.without(a, change, `Choice ${this.letters[j]} removed.`);
  }

  setChoiceMedia(id: string, j: number, change: ChoiceMedia): void {
    const a = this.now(id);
    if (a) this.without(a, { choiceMedia: withChoiceMedia(a, j, change), auto: false });
  }

  removeChoicePicture(id: string, j: number): void {
    this.setChoiceMedia(id, j, { pictureId: undefined, pictureBytes: undefined });
    this.removed.emit(`Picture of choice ${this.letters[j]} removed.`);
  }

  /** The choice is a sound (recorded now or later), or no longer one. */
  setSound(id: string, j: number, on: boolean): void {
    this.setChoiceMedia(id, j, { sound: on ? true : undefined });
  }

  /** With a recording, the question is no longer published without sound. */
  onChoiceRecorded(id: string, j: number, rec: Recording): void {
    const a = this.now(id);
    if (a) this.without(a, { choiceMedia: withChoiceMedia(a, j, rec), auto: false, voice: undefined });
  }

  /** The choice stays a sound, to be recorded again; its speaker button takes that off. */
  onChoiceRecordingRemoved(id: string, j: number): void {
    this.setChoiceMedia(id, j, { audioId: undefined, audioBytes: undefined, audioSeconds: undefined, sound: true });
    this.removed.emit('Recording deleted.');
  }

  // ---------- Pairs ----------
  private setPairs(a: Activity, pairs: MatchPair[], message = ''): void {
    this.without(a, { pairs, choices: pairs.map((p) => p.right) }, message);
  }

  setPair(a: Activity, j: number, change: Partial<MatchPair>): void {
    this.setPairs(a, (a.pairs ?? []).map((p, i) => (i === j ? { ...p, ...change } : p)));
  }

  addPair(a: Activity): void {
    this.setPairs(a, [...(a.pairs ?? []), { left: '', right: '' }]);
  }

  removePair(a: Activity, j: number): void {
    if ((a.pairs ?? []).length > MIN_PAIRS) this.setPairs(a, (a.pairs ?? []).filter((_, i) => i !== j), `Pair ${j + 1} removed.`);
  }

  removePairPicture(a: Activity, j: number): void {
    const { left, right } = a.pairs![j];
    this.setPairs(a, a.pairs!.map((p, i) => (i === j ? { left, right } : p)), `Picture of pair ${j + 1} removed.`);
  }
}

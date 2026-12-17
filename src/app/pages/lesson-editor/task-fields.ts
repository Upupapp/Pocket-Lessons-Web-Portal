import { Component, computed, inject, input, output } from '@angular/core';
import { MAX_PICKS, MIN_PICKS, TaskKind, framed, nextFormat, rateWords, saidWell, taskProblem } from '../../core/child-tasks';
import { MAX_SET_ITEMS } from '../../core/math-builder';
import { MediaTrash } from '../../core/media-trash';
import { SetBlock, SetItem } from '../../core/models';
import { Recording, VoiceRecorder } from '../../shared/voice-recorder';

/** The words of each kind's fields. */
const WORDS: Record<TaskKind, { name: string; label: string; example: string; add: string; voice: string }> = {
  checkin: { name: 'Question', label: 'Question for the child', example: 'e.g. Kumusta ka ngayong araw?', add: '+ Add a question', voice: 'Read the question aloud (optional)' },
  rating: { name: 'Statement', label: 'What the child says about themself', example: 'e.g. Nababasa ko ang mga bagong salita.', add: '+ Add a statement', voice: 'Read the statement aloud (optional)' },
  typed: { name: 'Question', label: 'Question for the child', example: 'e.g. Ano ang natutunan mo sa kuwento?', add: '+ Add a question', voice: 'Read the question aloud (optional)' },
  speak: { name: 'Speaking task', label: 'What the child says', example: 'e.g. Magandang umaga po! Ako si Ben.', add: '+ Add a level', voice: 'Say it for the child to hear' },
  role: { name: 'Line', label: 'What they say', example: 'e.g. Kumusta ka na?', add: '+ Add a line', voice: 'Say this line: the phone plays it' },
};

/**
 * Writing the activities of AHA's lesson format that a child does without right or wrong (core/child-tasks.ts): a
 * Check-in, a Self-Rating, an answer in the child's own words, a Speaking Task and a Role-Play.
 */
@Component({
  selector: 'pl-task-fields',
  imports: [VoiceRecorder],
  template: `
    @let w = words();
    @for (it of set().items; track $index; let i = $index) {
      @let trouble = problem(it);
      <div class="item" [class.warn]="!!trouble">
        <span class="no">{{ i + 1 }}.</span>
        <div class="fields">
          @if (kind() === 'speak' || kind() === 'role') {
            <label class="who"><span>{{ kind() === 'role' ? 'Who speaks' : 'Level or title ' }}@if (kind() === 'speak') {<small>(optional)</small>}</span>
              <input class="input" maxlength="60" [value]="it.who ?? ''" (input)="put(i, { who: val($event) || undefined })" [placeholder]="kind() === 'role' ? (i % 2 ? 'e.g. Leo' : 'e.g. Maya') : 'e.g. Level 1'" />
            </label>
          }
          <label class="main"><span>{{ w.label }}</span>
            <textarea class="textarea" rows="1" maxlength="1000" [value]="it.prompt" (input)="put(i, { prompt: val($event) })" [placeholder]="w.example"></textarea>
          </label>
          @if (kind() === 'checkin') {
            <div class="wide" role="group" [attr.aria-label]="'What the child chooses from, question ' + (i + 1)">
              <span class="lab">What the child chooses from <small>(an emoji in front becomes a big face)</small></span>
              <div class="picks">
                @for (c of it.cards ?? []; track $index; let j = $index) {
                  <span class="pick">
                    <input class="input" maxlength="80" [value]="c" (input)="setPick(i, j, val($event))" [placeholder]="j ? 'e.g. 😢 Malungkot' : 'e.g. 😀 Masaya'" [attr.aria-label]="'Choice ' + (j + 1)" />
                    <button type="button" class="icon" (click)="removePick(i, j)" [disabled]="(it.cards ?? []).length <= minPicks" [attr.aria-label]="'Remove choice ' + (j + 1)">✕</button>
                  </span>
                }
              </div>
              @if ((it.cards ?? []).length < maxPicks) { <button type="button" class="add" (click)="addPick(i)">+ Add a choice</button> }
            </div>
            <label class="wide"><span>Sentence after the choice, with ____ in its place <small>(optional)</small></span>
              <input class="input" maxlength="300" [value]="it.text ?? ''" (input)="put(i, { text: val($event) || undefined })" placeholder="e.g. Ngayon, ako ay ____." />
            </label>
            @if (example(it); as x) { <p class="shown">The child then reads: “{{ x }}”</p> }
          }
          @if (kind() === 'typed') {
            <label class="wide"><span>Sentence to complete, with ____ , or an example <small>(optional)</small></span>
              <input class="input" maxlength="300" [value]="it.text ?? ''" (input)="put(i, { text: val($event) || undefined })" placeholder="e.g. Natutunan ko na ____." />
            </label>
            <label class="wide"><span>Your sample answer <small>(optional, shown to the child after they answer)</small></span>
              <textarea class="textarea" rows="1" maxlength="1000" [value]="it.answer" (input)="put(i, { answer: val($event) })" placeholder="e.g. Tumulong siya dahil mahal niya ang kaibigan niya."></textarea>
            </label>
          }
          @if (trouble) { <p class="trouble">{{ trouble }}.</p> }
          <pl-voice-recorder class="wide" [audioId]="it.audioId" [label]="w.voice" hint="" (recorded)="onRecorded(i, $event)" (removed)="onRecordingRemoved(i)" />
        </div>
        <button type="button" class="icon" (click)="remove(i)" [disabled]="set().items.length < 2" [attr.aria-label]="'Remove ' + w.name.toLowerCase() + ' ' + (i + 1)">✕</button>
      </div>
    }
    @if (set().items.length < maxItems) { <button type="button" class="add" (click)="add()">{{ w.add }}</button> }
    @if (note(); as n) { <p class="note">{{ n }}</p> }
  `,
  styles: `
    :host { display: grid; gap: 8px; min-width: 0; }
    p { margin: 0; }
    .item { display: grid; grid-template-columns: 30px minmax(0, 1fr) 32px; gap: 8px; align-items: start; padding: 8px 8px 8px 10px; border-radius: 10px; background: #fff; border: 1px solid var(--line); }
    .item.warn { border-color: #e0b04d; background: var(--warn-bg); }
    .no { font-weight: 700; color: var(--title); padding-top: 24px; }
    .item > .icon { margin-top: 20px; }
    .fields { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-start; min-width: 0; }
    label { display: grid; gap: 3px; min-width: 0; }
    label > span, .lab { font-size: 12.5px; font-weight: 700; color: var(--ink-2); }
    small { font-weight: 400; color: var(--muted); }
    .who { flex: 0 1 150px; }
    .main { flex: 1 1 260px; }
    .wide, .trouble, .shown { flex: 1 1 100%; }
    .lab { display: block; margin-bottom: 4px; }
    .input { min-height: 36px; padding: 6px 10px; font-size: 14px; }
    .textarea { min-height: 36px; padding: 6px 10px; font-size: 14px; resize: none; field-sizing: content; }
    .main .textarea, .who .input { font-weight: 700; }
    .input::placeholder, .textarea::placeholder { font-weight: 400; color: #9aa59f; opacity: 1; }
    .picks { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 6px; margin-bottom: 4px; }
    .pick { display: grid; grid-template-columns: minmax(0, 1fr) 30px; gap: 6px; align-items: center; }
    .shown { font-size: 13px; color: var(--ink-2); }
    .trouble { font-size: 12.5px; color: var(--warn, #8a5a00); }
    .note { font-size: 12.5px; line-height: 1.45; color: var(--muted); }
    .icon { position: relative; width: 30px; height: 30px; padding: 0; border-radius: 8px; border: 1px solid var(--line); background: #fff; color: var(--muted); cursor: pointer; }
    .icon:hover:not(:disabled) { color: var(--bad); border-color: var(--bad); }
    .icon:disabled { opacity: .4; cursor: default; }
    .add { position: relative; justify-self: start; border: 0; background: none; padding: 2px 0; font: 700 13px var(--font); color: var(--accent); cursor: pointer; }
    @media (max-width: 599px) { .who { flex-basis: 100%; } }
    @media (pointer: coarse) {
      .input, .textarea { min-height: 44px; }
      .icon::after { content: ''; position: absolute; inset: -7px; }
      .add::after { content: ''; position: absolute; inset: -12px -6px; }
    }
  `,
})
export class TaskFields {
  readonly set = input.required<SetBlock>();
  /** The lesson is in English: the child's words on the buttons are too. */
  readonly english = input(false);
  readonly changed = output<SetItem[]>();
  /** Something was removed (after `changed`): the editor shows the message with Undo. */
  readonly removed = output<string>();
  private readonly trash = inject(MediaTrash);

  readonly minPicks = MIN_PICKS;
  readonly maxPicks = MAX_PICKS;
  readonly maxItems = MAX_SET_ITEMS;
  readonly kind = computed(() => this.set().kind as TaskKind);
  readonly words = computed(() => WORDS[this.kind()]);
  /** What the child does with these, where the fields do not say it. */
  readonly note = computed(() => {
    const own = (words: string[]) => words.map((x) => `“${x}”`).join(', ');
    switch (this.kind()) {
      case 'rating':
        return `For each statement the child taps ${own(rateWords(this.english()))}.`;
      case 'speak':
        return `The child listens, records themself, plays it back and taps “${saidWell(this.english())}”, or tries again. The recording stays on the family phone.`;
      case 'role':
        return 'The child chooses who they are. The phone plays the other lines in your voice; a line without a recording is shown to read.';
      default:
        return '';
    }
  });

  problem(it: SetItem): string {
    return taskProblem(this.kind(), it, this.set().items);
  }

  /** The sentence with the first choice in it. */
  example(it: SetItem): string {
    const first = (it.cards ?? []).find((c) => c.trim());
    return first ? framed(it.text, first) : '';
  }

  val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  put(i: number, change: Partial<SetItem>): void {
    this.changed.emit(
      this.set().items.map((it, j) => {
        if (j !== i) return it;
        const next = { ...it, ...change };
        for (const k of Object.keys(change) as (keyof SetItem)[]) if (next[k] === undefined) delete next[k];
        return next;
      }),
    );
  }

  add(): void {
    const items = this.set().items;
    this.changed.emit([...items, nextFormat(this.kind(), items, items.length + 1)]);
  }

  /** One entry: no question first, Undo right after (its recording waits in the trash until the editor closes). */
  remove(i: number): void {
    const gone = this.set().items[i];
    this.changed.emit(this.set().items.filter((_, j) => j !== i).map((it, j) => ({ ...it, n: j + 1 })));
    void this.trash.drop(gone?.audioId);
    this.removed.emit(`${this.words().name} ${i + 1} removed.`);
  }

  setPick(i: number, j: number, words: string): void {
    this.put(i, { cards: (this.set().items[i].cards ?? []).map((c, k) => (k === j ? words : c)) });
  }

  addPick(i: number): void {
    this.put(i, { cards: [...(this.set().items[i].cards ?? []), ''] });
  }

  removePick(i: number, j: number): void {
    this.put(i, { cards: (this.set().items[i].cards ?? []).filter((_, k) => k !== j) });
    this.removed.emit('Choice removed.');
  }

  onRecorded(i: number, rec: Recording): void {
    this.put(i, { audioId: rec.audioId, audioBytes: rec.audioBytes, audioSeconds: rec.audioSeconds });
  }

  onRecordingRemoved(i: number): void {
    this.put(i, { audioId: undefined, audioBytes: undefined, audioSeconds: undefined });
    this.removed.emit('Recording deleted.');
  }
}

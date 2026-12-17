import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';

const LETTERS = [...'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ-'];
const DIGITS = [...'1234567890+−×÷=/%():₱"\'&'];

/**
 * The letters a child writes with on the phone (lib/screens/child_type_pad.dart), never the phone's own keyboard. Sentences
 * start with a capital by themselves; "123" opens the numbers where an answer can have them.
 */
@Component({
  selector: 'pl-letter-keys',
  template: `
    <div class="lk">
      @for (k of numbers() ? digitKeys : letterKeys; track k) { <button type="button" (click)="press(k)">{{ shown(k) }}</button> }
    </div>
    <div class="lk last">
      @if (digits()) { <button type="button" class="wide" [class.on]="numbers()" (click)="numbers.set(!numbers())" [attr.aria-label]="numbers() ? t('Letters', 'Mga titik') : t('Numbers', 'Mga numero')">{{ numbers() ? 'abc' : '123' }}</button> }
      <button type="button" [class.on]="capital()" (click)="capital.set(!capital())" [disabled]="numbers()" [attr.aria-label]="t('Capital letter', 'Malaking titik')">⇧</button>
      @for (k of ['.', ',', '?', '!']; track k) { <button type="button" (click)="press(k)">{{ k }}</button> }
      <button type="button" class="wide" (click)="press(' ')" [attr.aria-label]="t('Space', 'Espasyo')">␣</button>
      <button type="button" (click)="erase()" [attr.aria-label]="t('Erase', 'Bura')">⌫</button>
    </div>
  `,
  styles: `
    :host { display: grid; gap: calc(var(--u) * 4); }
    .lk { display: grid; grid-template-columns: repeat(7, 1fr); grid-auto-rows: calc(var(--u) * 35); gap: calc(var(--u) * 4); min-height: calc(var(--u) * 152); align-content: start; }
    .lk.last { display: flex; min-height: 0; height: calc(var(--u) * 35); }
    .last button { flex: 1; }
    .last .wide { flex: 1.5; font-size: calc(var(--u) * 14); }
    button { min-width: 0; padding: 0; cursor: pointer; border-radius: calc(var(--u) * 9); border: 2px solid var(--c-soft, var(--line)); border-bottom-width: 4px; background: #fff; font: 700 calc(var(--u) * 17) / 1 var(--c-title); color: var(--ink); }
    button.on { background: var(--c-sun); border-color: var(--c-teal); }
    button:disabled { opacity: .45; cursor: default; }
  `,
})
export class LetterKeys {
  readonly text = input.required<string>();
  /** Writing sentences: a capital at the start, and after a full stop. */
  readonly sentence = input(false);
  readonly digits = input(false);
  readonly max = input(120);
  readonly english = input(false);
  readonly changed = output<string>();

  readonly letterKeys = LETTERS;
  readonly digitKeys = DIGITS;
  readonly numbers = signal(false);
  private readonly starts = computed(() => this.sentence() && (!this.text().trim() || /[.!?]["”]?\s*$/.test(this.text())));
  /** The next letter is a capital: by itself at the start of a sentence, or after ⇧ (for one letter). */
  readonly capital = linkedSignal({ source: () => ({ starts: this.starts(), text: this.text() }), computation: (s) => s.starts });

  shown(k: string): string {
    return this.capital() ? k : k.toLowerCase();
  }

  press(k: string): void {
    const t = this.text();
    if (t.length >= this.max() || (k === ' ' && (!t || t.endsWith(' ')))) return;
    this.changed.emit(t + this.shown(k));
  }

  erase(): void {
    this.changed.emit(this.text().slice(0, -1));
  }

  t(en: string, fil: string): string {
    return this.english() ? en : fil;
  }
}

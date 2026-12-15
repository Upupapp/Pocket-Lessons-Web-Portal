import { Component, computed, input, output, signal } from '@angular/core';
import { AHA_MOTHER_TONGUES, LANGUAGES, Language, MOTHER_TONGUES, lessonLanguage, motherTongueOf } from '../core/models';

/**
 * A lesson's language: English, Tag-lish, Tagalog or Mother tongue. Choosing Mother tongue shows "Which mother
 * tongue?" with the Philippines' main mother tongues, and Other to type one. The value is the language's own name
 * ("Tagalog", "Cebuano"), so lessons need no new field.
 */
@Component({
  selector: 'pl-language-field',
  template: `
    <label class="field">
      <span>Language</span>
      <select class="select" (change)="pickMain(val($event))" aria-label="Language">
        @for (l of languages; track l) { <option [value]="l" [selected]="l === main()">{{ l }}</option> }
      </select>
      @if (hint()) { <span class="hint">{{ hint() }}</span> }
    </label>
    @if (main() === 'Mother tongue') {
      <label class="field">
        <span>Which mother tongue?</span>
        <select class="select" [class.need]="!tongue() && !otherOpen()" (change)="pickTongue(val($event))" aria-label="Which mother tongue?">
          <option value="" disabled [selected]="!listed() && !otherOpen()">Choose a language</option>
          <optgroup label="AHA’s home languages">
            @for (t of ahaTongues; track t.value) { <option [value]="t.value" [selected]="t.value === listed()">{{ t.label }}</option> }
          </optgroup>
          <optgroup label="Other mother tongues">
            @for (t of otherTongues; track t.value) { <option [value]="t.value" [selected]="t.value === listed()">{{ t.label }}</option> }
          </optgroup>
          <option value="__other" [selected]="otherOpen()">Other (type it)</option>
        </select>
        @if (!tongue() && !otherOpen()) { <span class="hint">Choose the language the lesson is written in.</span> }
      </label>
      @if (otherOpen()) {
        <label class="field">
          <span>Type the language</span>
          <input class="input" [value]="listed() ? '' : rawTongue()" (input)="typed(val($event))" (change)="typed(val($event).trim())" maxlength="40" placeholder="e.g. Ibanag" />
        </label>
      }
    }
  `,
  styles: `
    :host { display: grid; gap: 12px; align-content: start; }
    .select.need { border-color: #e0b04d; }
  `,
})
export class LanguageField {
  /** The lesson's language as saved ("Tagalog", "Cebuano", …). */
  readonly value = input<string>('');
  readonly hint = input('');
  readonly changed = output<string>();

  readonly languages = LANGUAGES;
  readonly ahaTongues = AHA_MOTHER_TONGUES;
  readonly otherTongues = MOTHER_TONGUES.slice(AHA_MOTHER_TONGUES.length);
  readonly main = computed(() => lessonLanguage(this.value()));
  readonly tongue = computed(() => motherTongueOf(this.value()));
  /** The typed name exactly as saved (spaces included), so the box never rewrites what the teacher is typing. */
  readonly rawTongue = computed(() => (this.tongue() ? (this.value() ?? '') : ''));
  /** The chosen mother tongue when it is on the list ('' otherwise). */
  readonly listed = computed(() => MOTHER_TONGUES.find((t) => t.value.toLowerCase() === this.tongue().toLowerCase())?.value ?? '');
  private readonly otherPicked = signal(false);
  /** "Other": the teacher types the language (also for a saved one that is not on the list). */
  readonly otherOpen = computed(() => this.otherPicked() || (!!this.tongue() && !this.listed()));

  val(e: Event): string {
    return (e.target as HTMLInputElement | HTMLSelectElement).value;
  }

  pickMain(l: string): void {
    this.otherPicked.set(false);
    // Back to Mother tongue keeps nothing to choose from yet: the second field asks which one.
    this.changed.emit(l === 'Mother tongue' ? 'Mother tongue' : (l as Language));
  }

  pickTongue(v: string): void {
    if (v === '__other') {
      this.otherPicked.set(true);
      this.changed.emit('Mother tongue');
      return;
    }
    this.otherPicked.set(false);
    this.changed.emit(v);
  }

  /** While typing, spaces stay (a name can have two words); the finished name is trimmed when the field is left. */
  typed(text: string): void {
    this.changed.emit(text.trim() ? text : 'Mother tongue');
  }
}

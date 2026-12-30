import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** "Open **Actions**." in pieces, the words between the stars bold. */
export const words = (s: string): { text: string; bold: boolean }[] =>
  s
    .split('**')
    .map((text, i) => ({ text, bold: i % 2 === 1 }))
    .filter((w) => w.text);

/** A sentence with bold words: "Open **Actions**." */
@Component({
  selector: 'pl-words',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (w of list(); track $index) {<span [class.b]="w.bold">{{ w.text }}</span>}`,
  styles: `.b { font-weight: 700; }`,
})
export class Words {
  readonly t = input.required<string>();
  readonly list = computed(() => words(this.t()));
}

import { DatePipe } from '@angular/common';
import { Component, input, signal } from '@angular/core';
import { CodeSlip, printSlips, spaced } from '../core/phone-codes';

/**
 * The families' new 6-digit codes, once (18 Dec 2026): only a hash is kept, so they cannot be shown again. "Print slips"
 * opens them as a page of slips to cut and give the parents (or to save as a PDF).
 */
@Component({
  selector: 'pl-code-slips',
  imports: [DatePipe],
  template: `
    <div class="head">
      <p class="warn" role="note">
        <strong>Print or save {{ slips().length === 1 ? 'this code' : 'these codes' }} now.</strong> They cannot be shown again. A lost slip needs a new code from
        <em>Parents and families</em>.
      </p>
      <button type="button" class="btn btn-primary" (click)="print()">Print slips ({{ slips().length }})</button>
    </div>
    @if (blocked()) { <p class="blocked" role="alert">The browser blocked the new tab. Allow pop-ups for this site, then press Print slips again.</p> }
    <ul class="slips">
      @for (s of slips(); track s.familyId) {
        <li>
          <span class="who"><strong>{{ s.parentName }}</strong><span class="small muted">{{ s.children.join(' · ') }}</span></span>
          <span class="code" [attr.aria-label]="'Code ' + s.code.split('').join(' ')">{{ spaced(s.code) }}</span>
          <span class="small muted">until {{ s.expiresAt | date: 'd MMM' }}</span>
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: grid; gap: 12px; }
    .head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
    .warn { flex: 1 1 300px; margin: 0; padding: 10px 12px; border-radius: var(--r-md); background: var(--sun-soft); border: 1px solid #f0d98d; font-size: 14px; }
    .blocked { margin: 0; color: var(--red); font-size: 14px; }
    .slips { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px; }
    .slips li { display: grid; gap: 4px; padding: 12px 14px; border: 1px dashed var(--line-strong); border-radius: var(--r-md); background: var(--white); }
    .who { display: grid; gap: 2px; }
    .code { font: 700 28px/1.1 var(--font); letter-spacing: .14em; color: var(--title); }
  `,
})
export class CodeSlips {
  readonly slips = input.required<CodeSlip[]>();
  readonly blocked = signal(false);
  readonly spaced = spaced;

  print(): void {
    this.blocked.set(!printSlips(this.slips()));
  }
}

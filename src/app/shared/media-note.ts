import { Component, DestroyRef, effect, inject } from '@angular/core';
import { mediaNote } from '../core/storage';

/** Says, for a few seconds, that a recording could not be loaded: pressing play never just stays silent. */
@Component({
  selector: 'pl-media-note',
  template: `<div role="alert">@if (note()) { <p>{{ note() }}</p> }</div>`,
  styles: `
    p {
      position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 1300; width: max-content; max-width: min(460px, calc(100vw - 32px));
      margin: 0; padding: 12px 18px; border-radius: 10px; background: #2b302d; color: #fff; font-weight: 600; font-size: 14px; line-height: 1.45; text-align: center;
    }
  `,
})
export class MediaNote {
  readonly note = mediaNote;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      clearTimeout(this.timer);
      if (mediaNote()) this.timer = setTimeout(() => mediaNote.set(''), 6000);
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }
}

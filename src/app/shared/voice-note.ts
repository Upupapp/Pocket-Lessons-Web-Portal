import { Component, computed, input } from '@angular/core';
import { NO_VOICE } from '../core/lesson-sound';

/**
 * On the child's screen, in the place of a Listen button that has no recording behind it: what to do instead, in words
 * the child can read (on the phone: lib/widgets/voice_note.dart).
 */
@Component({
  selector: 'pl-voice-note',
  host: { role: 'note' },
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" /><path d="M16 9.5l5 5M21 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
    <span>{{ words() }}</span>
  `,
  styles: `
    :host {
      flex: none; display: flex; align-items: center; gap: calc(var(--u) * 10); padding: calc(var(--u) * 9) calc(var(--u) * 12); text-align: left;
      border-radius: calc(var(--u) * 16); border: 2px solid var(--c-soft, var(--line)); background: #fff; color: var(--c-deep, var(--ink));
      font: 700 max(10px, calc(var(--u) * 14)) / 1.35 var(--font);
    }
    svg { flex: none; width: calc(var(--u) * 26); height: calc(var(--u) * 26); }
  `,
})
export class VoiceNote {
  readonly kind = input<keyof typeof NO_VOICE>('later');
  readonly english = input(false);
  readonly words = computed(() => NO_VOICE[this.kind()][this.english() ? 0 : 1]);
}

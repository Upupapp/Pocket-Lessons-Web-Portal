import { DestroyRef, inject, signal } from '@angular/core';
import { media } from '../core/storage';

/**
 * The teacher's recordings on a child's screen, one at a time. A component makes its own (`new VoicePlayer()` in a field);
 * it goes quiet when the component goes away.
 */
export class VoicePlayer {
  /** The recording being heard (the id of its file), or null. */
  readonly playing = signal<string | null>(null);
  private audio?: HTMLAudioElement;
  private url = '';
  /** Goes up with every stop, so a recording still loading does not start afterwards. */
  private turn = 0;
  private ended?: (whole: boolean) => void;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Plays a recording from its start: true once it was heard to the end, false when it was stopped or cannot play. */
  async play(id: string | undefined): Promise<boolean> {
    this.stop();
    if (!id) return false;
    const turn = this.turn;
    this.playing.set(id);
    const blob = await media.sound(id);
    if (turn !== this.turn) return false;
    if (!blob) {
      this.playing.set(null);
      return false;
    }
    this.url = URL.createObjectURL(blob);
    const audio = new Audio(this.url);
    this.audio = audio;
    return new Promise((done) => {
      this.ended = done;
      audio.onended = () => this.finish(true);
      audio.play().catch(() => this.finish(false));
    });
  }

  /** A tap on a "Listen" button: plays, or stops what it is playing. */
  toggle(id: string | undefined): void {
    if (id && this.playing() === id) this.stop();
    else void this.play(id);
  }

  stop(): void {
    this.turn++;
    this.finish(false);
  }

  private finish(whole: boolean): void {
    this.audio?.pause();
    this.audio = undefined;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = '';
    this.playing.set(null);
    const done = this.ended;
    this.ended = undefined;
    done?.(whole);
  }
}

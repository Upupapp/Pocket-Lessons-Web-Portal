import { Component, DestroyRef, ElementRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { ApiError } from '../core/api';
import { Confirm } from '../core/confirm';
import { DataService } from '../core/data.service';
import { MediaTrash } from '../core/media-trash';
import { uid } from '../core/models';
import { Processing } from '../core/processing';
import { media, sending } from '../core/storage';
import { SoundFileError, lightSound } from '../core/audio-file';

export interface Recording {
  audioId: string;
  audioBytes: number;
  audioSeconds: number;
}

/** About 16 kbps speech, which keeps a minute of voice near 120 KB (the brief's target). */
export const BITRATE = 16000;
export const MAX_SECONDS = 90;

export function pickMime(): string {
  const options = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'];
  return options.find((t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? '';
}

/**
 * Records the teacher reading one page aloud. The take plays at once: it is kept in this browser and sent to the
 * server in the background (a lesson is saved after its recordings arrived, see media.arrived).
 * If recording fails (no microphone, permission blocked, lost connection), the existing take is kept.
 */
@Component({
  selector: 'pl-voice-recorder',
  template: `
    <div class="rec" [class.live]="state() === 'recording'">
      @switch (state()) {
        @case ('recording') {
          <button type="button" class="round stop" (click)="stop()" aria-label="Stop recording">
            <span class="sq"></span>
          </button>
          <div class="meter" aria-hidden="true">
            @for (b of bars(); track $index) { <span [style.height.%]="b"></span> }
          </div>
          <span class="time">{{ clock(elapsed()) }} / {{ clock(max) }}</span>
        }
        @case ('asking') {
          <span class="muted small">Allow the microphone in your browser…</span>
        }
        @default {
          @if (url()) {
            <audio [src]="url()" controls preload="metadata"></audio>
            <button type="button" class="btn btn-ghost btn-sm" (click)="start()">Record again</button>
            <button type="button" class="btn btn-ghost btn-sm" (click)="remove()" aria-label="Delete recording">Delete</button>
            <label class="file"><input type="file" accept="audio/*,.m4a,.mp3,.wav,.ogg" class="sr-only" (change)="choose($event)" />Use a sound file</label>
            @switch (upload()) {
              @case ('sending') { <span class="muted small" role="status">Saving… you can play it already.</span> }
              @case ('failed') {
                <span class="late" role="alert">Not saved on the server yet.</span>
                <button type="button" class="btn btn-ghost btn-sm" (click)="sendAgain()">Save again</button>
              }
            }
          } @else if (loading()) {
            <span class="muted small" role="status">Loading your recording…</span>
          } @else if (missing()) {
            <span class="late" role="alert">Your recording could not be loaded. It is still in the lesson.</span>
            <button type="button" class="btn btn-ghost btn-sm" (click)="load()">Load again</button>
            <button type="button" class="btn btn-ghost btn-sm" (click)="start()">Record again</button>
          } @else {
            <button type="button" class="btn btn-primary btn-sm" (click)="start()">
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" fill="currentColor" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" /></svg>
              {{ label() }}
            </button>
            <!-- Another voice: a sound file, for example a colleague or a parent reading. -->
            <label class="file"><input type="file" accept="audio/*,.m4a,.mp3,.wav,.ogg" class="sr-only" (change)="choose($event)" />or choose a sound file</label>
            @if (hint()) { <span class="muted small">{{ hint() }}</span> }
          }
        }
      }
    </div>
    @if (error()) { <p class="error-text" role="alert">{{ error() }}</p> }
  `,
  styles: `
    .rec { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-height: 44px; }
    audio { height: 36px; max-width: 260px; }
    .round { width: 44px; height: 44px; border-radius: 50%; border: 0; cursor: pointer; display: grid; place-items: center; }
    .stop { background: var(--red); box-shadow: 0 0 0 6px rgba(180, 71, 58, .18); animation: pulse 1.4s ease-in-out infinite; }
    .sq { width: 14px; height: 14px; border-radius: 3px; background: #fff; }
    .meter { display: flex; align-items: center; gap: 3px; height: 32px; flex: 1; min-width: 120px; max-width: 260px; }
    .meter span { flex: 1; min-height: 8%; background: var(--teal); border-radius: 3px; transition: height .08s; }
    .file { color: var(--accent); font-weight: 700; font-size: 13.5px; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; padding: 6px 2px; border-radius: 6px; }
    .file:hover { color: var(--title); }
    .file:focus-within { outline: 3px solid var(--accent); outline-offset: 1px; }
    .late { font-size: 13px; font-weight: 600; color: var(--red); }
    .time { font-variant-numeric: tabular-nums; font-weight: 700; color: var(--red); }
    @keyframes pulse { 50% { box-shadow: 0 0 0 10px rgba(180, 71, 58, .08); } }
  `,
})
export class VoiceRecorder {
  readonly audioId = input<string | undefined>();
  readonly label = input('Record this page');
  readonly hint = input('Read it aloud in your own voice.');
  readonly recorded = output<Recording>();
  readonly removed = output<void>();
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  private readonly trash = inject(MediaTrash);
  private readonly data = inject(DataService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly state = signal<'idle' | 'asking' | 'recording'>('idle');
  readonly url = signal<string>('');
  readonly loading = signal(false);
  /** The lesson has a recording, but it could not be fetched now. */
  readonly missing = signal(false);
  /** Whether this recording is still on its way to the server. */
  readonly upload = computed(() => sending()[this.audioId() ?? '']);
  readonly error = signal('');
  readonly elapsed = signal(0);
  readonly bars = signal<number[]>(Array(18).fill(8));
  readonly max = MAX_SECONDS;

  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private audioCtx?: AudioContext;
  private chunks: Blob[] = [];
  private timer?: ReturnType<typeof setInterval>;
  private startedAt = 0;
  /** The recording now in the player, when it was just made here. */
  private shown?: string;
  private gone = false;

  constructor() {
    // Track only the audio id. setUrl reads url(), so it must run untracked or the effect clears itself in a loop.
    effect(() => {
      this.audioId();
      untracked(() => void this.load());
    });
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      this.cleanup();
      this.setUrl('');
    });
  }

  /** Fetches the lesson's recording (from this browser when it is here, as a new take always is). */
  async load(): Promise<void> {
    const id = this.audioId();
    // The take just recorded is already in the player.
    if (id && id === this.shown) return;
    this.setUrl('');
    this.shown = undefined;
    this.missing.set(false);
    this.loading.set(!!id);
    if (!id) return;
    const blob = await media.get(id);
    if (id !== this.audioId() || this.gone) return;
    this.loading.set(false);
    this.missing.set(!blob);
    if (blob) this.setUrl(URL.createObjectURL(blob));
  }

  /** The recording once more, then the lesson that was waiting for it. */
  sendAgain(): void {
    const id = this.audioId();
    if (!id) return;
    media.sendAgain(id);
    void this.data.flush().catch(() => undefined); // the bar at the top says what is still not saved
  }

  clock(s: number): string {
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  }

  async start(): Promise<void> {
    this.error.set('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.error.set('This browser cannot record audio. Use a recent Chrome, Edge or Firefox.');
      return;
    }
    this.state.set('asking');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      this.state.set('idle');
      const name = (err as DOMException)?.name;
      this.error.set(
        name === 'NotAllowedError'
          ? 'The microphone is blocked. Allow it in the browser address bar, then try again. Your earlier take is kept.'
          : 'No microphone was found. Plug one in or use a laptop with a built-in microphone.',
      );
      return;
    }
    const mimeType = pickMime();
    this.recorder = new MediaRecorder(this.stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: BITRATE });
    this.chunks = [];
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.onstop = () => void this.save(mimeType);
    this.recorder.start(250);
    this.startedAt = performance.now();
    this.elapsed.set(0);
    this.state.set('recording');
    this.watchLevel();
    this.timer = setInterval(() => {
      const s = (performance.now() - this.startedAt) / 1000;
      this.elapsed.set(s);
      if (s >= MAX_SECONDS) this.stop();
    }, 200);
  }

  stop(): void {
    if (this.recorder?.state === 'recording') this.recorder.stop();
  }

  /** Asks first: a recording takes the teacher time to make. Undo can bring it back right after. */
  async remove(): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Delete this recording?',
      detail: 'Your recorded voice is removed from the lesson. Right after, Undo (Ctrl+Z) can bring it back.',
      action: 'Delete recording',
    });
    if (!ok) return;
    void this.trash.drop(this.audioId());
    this.setUrl('');
    this.removed.emit();
  }

  private async save(mimeType: string): Promise<void> {
    const seconds = Math.max(1, Math.round((performance.now() - this.startedAt) / 1000));
    this.cleanup();
    this.state.set('idle');
    const blob = new Blob(this.chunks, { type: mimeType || 'audio/webm' });
    if (blob.size < 500) {
      this.error.set('Nothing was recorded. Check that the microphone is not muted. Your earlier take is kept.');
      return;
    }
    await this.keep(blob, seconds);
  }

  /**
   * A sound file instead of a recording: another person reading, with their permission. It is checked and made as light
   * as a recording first. The song page says which songs may be used.
   */
  async choose(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error.set('');
    let sound: { blob: Blob; seconds: number } | undefined;
    const r = await this.processing.run({
      title: 'Reading the sound file',
      detail: file.name,
      from: this.host.nativeElement,
      quick: true,
      errors: 'inline',
      run: async () => {
        sound = await lightSound(file);
      },
      errorText: (err) => (err instanceof SoundFileError ? err.message : 'That file could not be used as a sound. Try an MP3, M4A or WAV file.'),
    });
    if (!r.ok) return this.error.set(r.error);
    if (sound && !this.gone) await this.keep(sound.blob, sound.seconds);
  }

  /** The new sound takes the place of the one before it. */
  private async keep(blob: Blob, seconds: number): Promise<void> {
    const previous = this.audioId();
    const id = uid('aud');
    // Kept in this browser at once; the upload goes on in the background (the loader shows only without room here).
    const r = await this.processing.run({
      title: 'Saving your recording',
      detail: `${seconds} s of sound`,
      from: this.host.nativeElement,
      quick: true,
      errors: 'inline',
      run: () => media.putSoon(id, blob),
      errorText: (err) => `The recording was not saved. ${err instanceof ApiError ? err.message : 'This browser could not store it.'} Your earlier take is kept.`,
    });
    if (!r.ok) return this.error.set(r.error);
    // The earlier take is kept until the editor closes, so Undo can bring it back.
    void this.trash.drop(previous);
    if (this.gone) return;
    this.setUrl(URL.createObjectURL(blob));
    this.shown = id;
    this.missing.set(false);
    this.recorded.emit({ audioId: id, audioBytes: blob.size, audioSeconds: seconds });
  }

  private watchLevel(): void {
    if (!this.stream) return;
    try {
      this.audioCtx = new AudioContext();
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 64;
      this.audioCtx.createMediaStreamSource(this.stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (this.state() !== 'recording') return;
        analyser.getByteFrequencyData(data);
        this.bars.set(Array.from({ length: 18 }, (_, i) => Math.max(8, Math.min(100, (data[i + 1] / 255) * 130))));
        requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* the meter is decoration only */
    }
  }

  private cleanup(): void {
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    void this.audioCtx?.close().catch(() => undefined);
    this.audioCtx = undefined;
  }

  private setUrl(url: string): void {
    if (this.url()) URL.revokeObjectURL(this.url());
    this.url.set(url);
  }
}

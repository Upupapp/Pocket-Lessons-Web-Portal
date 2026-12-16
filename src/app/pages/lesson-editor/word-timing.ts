import { Component, DestroyRef, ElementRef, HostListener, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { ApiError } from '../../core/api';
import { LessonPage, uid } from '../../core/models';
import { paceTimings } from '../../core/word-timing';
import { Processing } from '../../core/processing';
import { MediaTrash } from '../../core/media-trash';
import { media } from '../../core/storage';
import { FormDialog } from '../../shared/form-dialog';
import { BITRATE, MAX_SECONDS, Recording, pickMime } from '../../shared/voice-recorder';

type Mode = 'tap' | 'word' | 'pace';
type Phase = 'choose' | 'ready' | 'live' | 'done';

/**
 * The word timing tools (batch G): when each word of a page starts in the recording, so the phone lights it up
 * exactly with the teacher's voice. Three ways: tap along to the recording already made; record one word at a
 * time; or read along while the words light up at a steady pace. The last two make a new recording with it.
 */
@Component({
  selector: 'pl-word-timing',
  imports: [FormDialog],
  template: `
    <pl-form-dialog #dlg title="Word timing" lead="Set when each word lights up on the phone, so the highlight follows your voice exactly." [wide]="true" (closed)="finish()">
      @if (phase() === 'choose') {
        <div class="modes" role="group" aria-label="How to set the timing">
          <button type="button" class="mode" (click)="pick('tap')" [disabled]="!page().audioId">
            <b>Tap along to your recording</b>
            <span>Play the recording you made and tap as each word starts.</span>
            @if (!page().audioId) { <em>Record the page first.</em> }
          </button>
          <button type="button" class="mode" (click)="pick('word')">
            <b>Record one word at a time</b>
            <span>Each word shows on its own. Say it, then tap Next. This makes a new recording.</span>
          </button>
          <button type="button" class="mode" (click)="pick('pace')">
            <b>Read along with the highlight</b>
            <span>The words light up at a steady pace while you read and record. This makes a new recording.</span>
          </button>
        </div>
        @if (page().timings) { <p class="small muted">This page has a word timing already. A new one replaces it.</p> }
      } @else {
        <div class="work">
          <div class="head-row">
            <strong>{{ modeTitle() }}</strong>
            <span class="small muted">Word {{ Math.min(at() + 1, words().length) }} of {{ words().length }}</span>
          </div>

          @if (mode() === 'word' && phase() === 'live') {
            <!-- One word at a time, big. -->
            <div class="one" aria-live="polite">{{ words()[at()] }}</div>
          } @else {
            <p class="words" aria-live="off">
              @for (w of words(); track $index; let i = $index) {
                <span [class.lit]="i === lit()" [class.done]="i < lit()">{{ w }}</span>{{ ' ' }}
              }
            </p>
          }

          @if (mode() === 'pace' && phase() === 'ready') {
            <div class="pace">
              <span class="label" id="pace-l">Pace</span>
              <div class="seg" role="radiogroup" aria-labelledby="pace-l">
                @for (p of paces; track p.wpm) {
                  <button type="button" role="radio" [attr.aria-checked]="wpm() === p.wpm" [class.on]="wpm() === p.wpm" (click)="wpm.set(p.wpm)">{{ p.label }}</button>
                }
              </div>
            </div>
          }

          <div class="controls">
            @switch (phase()) {
              @case ('ready') {
                <button type="button" class="btn btn-primary" (click)="begin()">{{ mode() === 'tap' ? 'Play and start tapping' : 'Start recording' }}</button>
                <span class="small muted">{{ readyHint() }}</span>
              }
              @case ('live') {
                @if (mode() === 'tap') {
                  <button type="button" class="btn btn-primary big" (click)="mark()">Tap · word starts</button>
                  <span class="small muted">Or press the space bar.</span>
                } @else if (mode() === 'word') {
                  <button type="button" class="btn btn-primary big" (click)="mark()">{{ at() >= words().length - 1 ? 'Done' : 'Next word' }}</button>
                  <span class="small muted">Say the word, then tap (or press the space bar).</span>
                } @else {
                  <span class="rec-dot" aria-hidden="true"></span><span class="small">Recording · read each word as it lights up</span>
                  <button type="button" class="btn btn-ghost btn-sm" (click)="stopNow()">Stop</button>
                }
              }
              @case ('done') {
                <button type="button" class="btn btn-ghost" (click)="playBack()" [disabled]="playing()">{{ playing() ? 'Playing…' : 'Play it back' }}</button>
                <button type="button" class="btn btn-ghost" (click)="again()">Start over</button>
                <button type="button" class="btn btn-primary" (click)="save($event)">Save the timing</button>
              }
            }
          </div>
          @if (error()) { <p class="error-text" role="alert">{{ error() }}</p> }
          @if (phase() !== 'live') { <button type="button" class="link back" (click)="toChoose()">‹ Choose another way</button> }
        </div>
      }
    </pl-form-dialog>
  `,
  styles: `
    /* This pop-up has no button row at the bottom, so it keeps its own space below the last card. */
    .modes, .work { padding-bottom: 26px; }
    .modes + p { margin: -14px 0 0; padding-bottom: 24px; }
    .modes { display: grid; gap: 10px; }
    .mode {
      display: grid; gap: 4px; text-align: left; padding: 14px 16px; border-radius: 14px; border: 1px solid var(--line);
      background: var(--white); cursor: pointer; font: inherit; color: var(--ink);
    }
    .mode:hover:not(:disabled), .mode:focus-visible { border-color: var(--accent); background: var(--accent-tint); }
    .mode:disabled { opacity: .6; cursor: not-allowed; }
    .mode b { font-size: 15.5px; color: var(--title); }
    .mode span { font-size: 14px; color: var(--ink-2); }
    .mode em { font-style: normal; font-size: 12.5px; color: var(--warn, #8a5a00); font-weight: 700; }
    .work { display: grid; gap: 14px; }
    .head-row { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
    .words { margin: 0; padding: 16px; border-radius: 14px; background: var(--surface-2); border: 1px solid var(--line); font: 400 22px/1.7 var(--serif); color: var(--ink); }
    .words span { border-radius: 6px; padding: 0 .06em; transition: background .08s; }
    .words .done { color: var(--ink-2); }
    .words .lit { background: #f6cc59; color: var(--ink); }
    .one { display: grid; place-items: center; min-height: 150px; border-radius: 16px; background: #fff9ed; border: 2px solid #f6cc59; font: 700 54px/1.1 var(--serif); color: var(--title); text-align: center; }
    .pace { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .label { font-weight: 700; font-size: 14px; }
    .seg { display: inline-flex; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
    .seg button { border: 0; border-right: 1px solid var(--line); background: var(--white); padding: 8px 14px; font: 700 14px var(--font); color: var(--ink-2); cursor: pointer; }
    .seg button:last-child { border-right: 0; }
    .seg button.on { background: var(--accent); color: #fff; }
    .controls { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .btn.big { min-height: 52px; padding: 0 26px; font-size: 16px; }
    .rec-dot { width: 12px; height: 12px; border-radius: 50%; background: #d6453b; animation: pulse 1s ease-in-out infinite; }
    @keyframes pulse { 50% { opacity: .35; } }
    @media (prefers-reduced-motion: reduce) { .rec-dot { animation: none; } }
    .link { justify-self: start; background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; font: 700 13px var(--font); text-decoration: underline; text-underline-offset: 3px; }
  `,
})
export class WordTiming {
  readonly page = input.required<LessonPage>();
  /** The timing, and the new recording when one was made with it. */
  readonly saved = output<{ timings: number[]; recording?: Recording }>();
  readonly closed = output<void>();
  private readonly processing = inject(Processing);
  private readonly trash = inject(MediaTrash);
  private readonly dlg = viewChild.required<FormDialog>('dlg');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly Math = Math;
  readonly paces = [
    { label: 'Slow', wpm: 40 },
    { label: 'Steady', wpm: 60 },
    { label: 'Quick', wpm: 80 },
  ];
  readonly words = computed(() => this.page().text.split(/\s+/).filter(Boolean));
  readonly mode = signal<Mode>('tap');
  readonly phase = signal<Phase>('choose');
  readonly wpm = signal(60);
  /** The word now: the next one to tap, or the one on screen. */
  readonly at = signal(0);
  /** The word lit in the list. */
  readonly lit = signal(-1);
  readonly times = signal<number[]>([]);
  readonly playing = signal(false);
  readonly error = signal('');
  readonly modeTitle = computed(() => ({ tap: 'Tap along to your recording', word: 'Record one word at a time', pace: 'Read along with the highlight' })[this.mode()]);
  readonly readyHint = computed(() =>
    this.mode() === 'tap'
      ? 'Your recording plays. Tap once as each word starts, from the first word to the last.'
      : this.mode() === 'word'
        ? 'The first word shows as recording starts. Say it, then tap Next for the next word.'
        : 'Recording starts after a short count. Read each word as it lights up.',
  );

  private audio?: HTMLAudioElement;
  private audioUrl = '';
  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private chunks: Blob[] = [];
  private mime = '';
  private t0 = 0;
  private raf = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];
  /** A new recording made here (word or pace mode), kept until saved. */
  private take?: { blob: Blob; seconds: number };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopAll());
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (e.code === 'Space' && this.phase() === 'live' && this.mode() !== 'pace') {
      e.preventDefault();
      this.mark();
    }
  }

  pick(mode: Mode): void {
    this.mode.set(mode);
    this.again();
  }

  toChoose(): void {
    this.stopAll();
    this.phase.set('choose');
  }

  again(): void {
    this.stopAll();
    this.at.set(0);
    this.lit.set(-1);
    this.times.set([]);
    this.take = undefined;
    this.error.set('');
    this.phase.set('ready');
  }

  async begin(): Promise<void> {
    this.error.set('');
    this.at.set(0);
    this.times.set([]);
    if (this.mode() === 'tap') {
      const blob = this.page().audioId ? await media.get(this.page().audioId!) : null;
      if (!blob) return this.error.set('The recording could not be found. Record the page again.');
      this.audioUrl = URL.createObjectURL(blob);
      this.audio = new Audio(this.audioUrl);
      this.audio.onended = () => this.endTap();
      this.phase.set('live');
      await this.audio.play().catch(() => this.error.set('The recording could not be played.'));
      return;
    }
    if (!(await this.startRecording())) return;
    this.phase.set('live');
    if (this.mode() === 'word') {
      this.times.set([0]);
      this.lit.set(0);
      return;
    }
    // Pace: a short lead-in, then the words light up one by one at the chosen pace.
    const lead = 1200;
    const schedule = paceTimings(this.words(), this.wpm()).map((t) => t + lead);
    this.times.set(schedule);
    const end = schedule[schedule.length - 1] + 60000 / this.wpm() + 700;
    const tick = () => {
      const t = performance.now() - this.t0;
      let i = -1;
      while (i + 1 < schedule.length && schedule[i + 1] <= t) i++;
      this.lit.set(i);
      this.at.set(Math.max(0, i));
      if (t >= end) return this.stopNow();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  /** Tap mode: a word starts now. Word mode: the next word shows now. */
  mark(): void {
    if (this.phase() !== 'live') return;
    if (this.mode() === 'tap') {
      const t = Math.round((this.audio?.currentTime ?? 0) * 1000);
      const times = [...this.times(), t];
      this.times.set(times);
      this.lit.set(times.length - 1);
      this.at.set(times.length);
      if (times.length >= this.words().length) this.endTap();
      return;
    }
    // Word mode: after the last word, Done ends the recording.
    if (this.at() >= this.words().length - 1) return this.stopNow();
    const t = Math.round(performance.now() - this.t0);
    this.times.update((x) => [...x, t]);
    this.at.update((a) => a + 1);
    this.lit.set(this.at());
  }

  stopNow(): void {
    cancelAnimationFrame(this.raf);
    if (this.recorder?.state === 'recording') this.recorder.stop();
  }

  /** Plays the recording with the new timing, as the phone will. */
  async playBack(): Promise<void> {
    const blob = this.take?.blob ?? (this.page().audioId ? await media.get(this.page().audioId!) : null);
    if (!blob) return;
    this.stopAudio();
    this.audioUrl = URL.createObjectURL(blob);
    const audio = new Audio(this.audioUrl);
    this.audio = audio;
    const times = this.times();
    const tick = () => {
      if (this.audio !== audio) return;
      const t = audio.currentTime * 1000;
      let i = -1;
      while (i + 1 < times.length && times[i + 1] <= t) i++;
      this.lit.set(i);
      this.raf = requestAnimationFrame(tick);
    };
    audio.onended = () => {
      cancelAnimationFrame(this.raf);
      this.playing.set(false);
      this.lit.set(this.words().length);
    };
    this.playing.set(true);
    this.raf = requestAnimationFrame(tick);
    await audio.play().catch(() => this.playing.set(false));
  }

  /** Saves the timing (and the new recording, which replaces the page's old one). */
  async save(event?: Event): Promise<void> {
    const timings = this.times();
    if (timings.length !== this.words().length) return this.error.set('Every word needs its time. Start over and go to the last word.');
    if (!this.take) {
      this.saved.emit({ timings });
      this.dlg().close();
      return;
    }
    const { blob, seconds } = this.take;
    const id = uid('aud');
    const r = await this.processing.run({
      title: 'Saving your recording and its word timing',
      detail: `${seconds} s of your voice · ${timings.length} words`,
      from: (event?.target as HTMLElement | undefined) ?? this.host.nativeElement,
      quick: true,
      errors: 'inline',
      run: () => media.putSoon(id, blob),
      errorText: (err) => `The recording was not saved. ${err instanceof ApiError ? err.message : 'This browser could not store it.'} Your earlier take is kept.`,
    });
    if (!r.ok) return this.error.set(r.error);
    // The earlier take is kept until the editor closes, so Undo can bring it back.
    void this.trash.drop(this.page().audioId);
    this.saved.emit({ timings, recording: { audioId: id, audioBytes: blob.size, audioSeconds: seconds } });
    this.dlg().close();
  }

  finish(): void {
    this.stopAll();
    this.closed.emit();
  }

  private endTap(): void {
    if (this.phase() !== 'live') return;
    this.stopAudio();
    // Words not tapped before the recording ended start after the last tap, close together.
    const times = [...this.times()];
    while (times.length && times.length < this.words().length) times.push(times[times.length - 1] + 250);
    this.times.set(times.length ? times : []);
    this.phase.set(times.length ? 'done' : 'ready');
    if (!times.length) this.error.set('No taps were made. Tap once as each word starts.');
  }

  private async startRecording(): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.error.set('This browser cannot record audio. Use a recent Chrome, Edge or Firefox.');
      return false;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      const name = (err as DOMException)?.name;
      this.error.set(name === 'NotAllowedError' ? 'The microphone is blocked. Allow it in the browser address bar, then try again.' : 'No microphone was found.');
      return false;
    }
    this.mime = pickMime();
    this.recorder = new MediaRecorder(this.stream, { ...(this.mime ? { mimeType: this.mime } : {}), audioBitsPerSecond: BITRATE });
    this.chunks = [];
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.onstop = () => this.onRecorded();
    this.recorder.start(250);
    this.t0 = performance.now();
    this.timers.push(setTimeout(() => this.stopNow(), MAX_SECONDS * 1000));
    return true;
  }

  private onRecorded(): void {
    const seconds = Math.max(1, Math.round((performance.now() - this.t0) / 1000));
    this.stopStream();
    const blob = new Blob(this.chunks, { type: this.mime || 'audio/webm' });
    if (blob.size < 500) {
      this.phase.set('ready');
      this.error.set('Nothing was recorded. Check that the microphone is not muted.');
      return;
    }
    this.take = { blob, seconds };
    // Word mode stopped early: the words not reached follow the last one closely.
    const times = [...this.times()];
    while (times.length < this.words().length) times.push((times[times.length - 1] ?? 0) + 250);
    this.times.set(times.slice(0, this.words().length));
    this.lit.set(this.words().length);
    this.phase.set('done');
  }

  private stopAudio(): void {
    cancelAnimationFrame(this.raf);
    this.audio?.pause();
    this.audio = undefined;
    if (this.audioUrl) URL.revokeObjectURL(this.audioUrl);
    this.audioUrl = '';
    this.playing.set(false);
  }

  private stopStream(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
  }

  private stopAll(): void {
    cancelAnimationFrame(this.raf);
    if (this.recorder?.state === 'recording') {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.stopStream();
    this.stopAudio();
  }
}

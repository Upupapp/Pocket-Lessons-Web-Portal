import { Component, computed, inject, input, output } from '@angular/core';
import { AhaSong, AhaSongs, songFrom, stillAha } from '../../core/aha-songs';
import { Song, SongVerse } from '../../core/models';
import { songOrder } from '../../core/song';

/**
 * Writing a song on a Sing-Along Page: its name, and its verses line by line. The chorus is written once and
 * marked; the phone sings it where it is written and again after every verse below it (core/song.ts).
 */
@Component({
  selector: 'pl-song-editor',
  template: `
    @if (blank() && choices().length) {
      <!-- Still empty: one click starts from one of AHA's own class songs (the words come from the server). -->
      <div class="aha" role="group" aria-labelledby="aha-songs">
        <span class="fl-l" id="aha-songs">Start from one of AHA’s songs</span>
        <div class="aha-list">
          @for (s of choices(); track s.key) {
            <button type="button" class="aha-song" (click)="start(s)">
              <b>{{ s.title }}</b>
              <small>{{ s.when }}</small>
              <small>Tune: {{ s.tune }}</small>
            </button>
          }
        </div>
      </div>
    }
    <label class="fl">
      <span class="fl-l">Song title <small>(optional)</small></span>
      <input class="input b" [value]="song().title ?? ''" (input)="setTitle(val($event))" placeholder="e.g. Sampung Daliri" maxlength="80" />
    </label>
    <p class="rule">Write each verse once, one line of the song per line. Tick <b>This is the chorus</b> on the part that repeats: it is sung where you write it, and again after every verse below it.</p>
    @for (v of song().verses; track $index; let k = $index, first = $first, last = $last) {
      <div class="verse" [class.koro]="v.koro">
        <div class="vh">
          <span class="vn">{{ v.koro ? 'Chorus' : 'Verse ' + verseNo(k) }}</span>
          <label class="kt"><input type="checkbox" [checked]="!!v.koro" (change)="setChorus(k, $any($event.target).checked)" /> This is the chorus</label>
          <span class="tools">
            <button type="button" class="tool" (click)="move(k, -1)" [disabled]="first" [attr.aria-label]="'Move ' + name(k) + ' up'">
              <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
            </button>
            <button type="button" class="tool" (click)="move(k, 1)" [disabled]="last" [attr.aria-label]="'Move ' + name(k) + ' down'">
              <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
            </button>
            <button type="button" class="tool del" (click)="remove(k)" [disabled]="song().verses.length === 1" [attr.aria-label]="'Remove ' + name(k)">✕</button>
          </span>
        </div>
        <textarea
          class="textarea"
          rows="4"
          maxlength="600"
          [value]="v.lines.join('\\n')"
          (input)="setLines(k, val($event))"
          [attr.aria-label]="'Lines of ' + name(k)"
          [placeholder]="v.koro ? 'e.g. Sabay-sabay tayong kumanta\\nIsa, dalawa, tatlo!' : 'e.g. Isa, dalawa, tatlo ang ibon sa puno\\nApat, lima, anim ang lumipad pababa'"
        ></textarea>
      </div>
    }
    <button type="button" class="add" (click)="addVerse()">+ Add a verse</button>
    @if (order().length) {
      <p class="order"><span class="fl-l">Sung in this order:</span>@for (o of order(); track $index) { <span class="chip" [class.k]="o === 'Chorus'">{{ o }}</span> }</p>
    }
    <p class="rights">
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg>
      Use traditional songs or songs you made, sung in your own voice. Don’t upload recordings from CDs, the radio or the internet.
    </p>
  `,
  styles: `
    :host { display: grid; gap: 10px; }
    .aha { display: grid; gap: 8px; padding: 10px 12px; border-radius: 12px; background: var(--accent-tint, #edf5f0); border: 1px solid var(--accent-tint-2, #d6e7dd); }
    .aha-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; }
    .aha-song {
      display: grid; gap: 2px; align-content: start; text-align: left; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--accent); background: #fff;
      color: var(--ink-2); font: inherit; cursor: pointer;
    }
    .aha-song b { font-size: 14px; color: var(--title); }
    .aha-song small { font-size: 12.5px; line-height: 1.35; }
    .aha-song:hover { background: var(--accent-tint, #edf5f0); }
    .aha-song:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    .fl { display: grid; gap: 4px; }
    .fl-l { font-size: 12.5px; font-weight: 700; color: var(--ink-2); }
    .fl-l small { font-weight: 400; color: var(--muted); }
    .input { min-height: 38px; padding: 6px 10px; font-size: 14px; }
    .input.b { font-weight: 700; }
    .input::placeholder, .textarea::placeholder { font-weight: 400; color: #9aa59f; opacity: 1; }
    .rule { margin: 0; font-size: 13px; line-height: 1.45; color: var(--ink-2); }
    .rule b { color: var(--title); }
    .verse { display: grid; gap: 6px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface-2); }
    .verse.koro { background: var(--accent-tint, #edf5f0); border-color: var(--accent-tint-2, #d6e7dd); }
    .vh { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .vn { font: 700 11.5px var(--font); letter-spacing: .07em; text-transform: uppercase; color: var(--icon); }
    .verse.koro .vn { color: var(--accent); }
    .kt { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink-2); cursor: pointer; }
    .kt input { width: 16px; height: 16px; accent-color: var(--accent); }
    .tools { display: inline-flex; gap: 4px; margin-left: auto; }
    .tool {
      width: 26px; height: 26px; border-radius: 7px; border: 1px solid var(--line); background: #fff; color: var(--muted); font-size: 12px;
      cursor: pointer; display: inline-grid; place-items: center; padding: 0;
    }
    .tool svg path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .tool:hover:not(:disabled) { color: var(--title); border-color: var(--line-2, #c9d3cf); }
    .tool.del:hover:not(:disabled) { color: var(--bad); border-color: var(--bad); }
    .tool:disabled { opacity: .4; cursor: default; }
    .textarea { min-height: 92px; font-size: 14px; line-height: 1.5; }
    .add { justify-self: start; border: 0; background: none; padding: 2px 0; font: 700 13px var(--font); color: var(--accent); cursor: pointer; }
    .order { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0; }
    .order .fl-l { margin-right: 2px; }
    .chip { padding: 2px 10px; border-radius: 999px; background: #fff; border: 1px solid var(--line); font-size: 12.5px; font-weight: 700; color: var(--title); }
    .chip.k { background: var(--accent-tint, #edf5f0); border-color: var(--accent-tint-2, #d6e7dd); color: var(--accent); }
    .rights { display: flex; gap: 7px; align-items: flex-start; margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--muted); }
    .rights svg { flex: none; margin-top: 2px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
    @media (pointer: coarse) {
      .input { min-height: 44px; }
      .tool { position: relative; }
      .tool::after { content: ""; position: absolute; inset: -9px -4px; }
    }
  `,
})
export class SongEditor {
  readonly song = input.required<Song>();
  /** The lesson's language: AHA's songs in it come first. */
  readonly language = input<string>('');
  readonly changed = output<Song>();
  private readonly aha = inject(AhaSongs);

  /** Nothing written yet. */
  readonly blank = computed(() => !this.song().title?.trim() && !this.song().verses.some((v) => v.lines.some((l) => l.trim())));
  readonly choices = computed(() => {
    const own = /^english$/i.test(this.language().trim()) ? 'English' : 'Filipino';
    return [...this.aha.list()].sort((a, b) => Number(b.language === own) - Number(a.language === own));
  });

  constructor() {
    this.aha.load();
  }

  /** One of AHA's songs, word for word (Undo takes it back). */
  start(s: AhaSong): void {
    this.changed.emit(songFrom(s));
  }

  /** "1 · Chorus · 2 · Chorus": the order the phone sings the verses in. */
  readonly order = computed(() => songOrder(this.song()));

  val(e: Event): string {
    return (e.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  /** Verses are numbered without the Chorus. */
  verseNo(k: number): number {
    return this.song()
      .verses.slice(0, k + 1)
      .filter((v) => !v.koro).length;
  }

  name(k: number): string {
    return this.song().verses[k]?.koro ? 'the Chorus' : `verse ${this.verseNo(k)}`;
  }

  private emit(verses: SongVerse[], title = this.song().title): void {
    const song: Song = { verses };
    if (title?.trim()) song.title = title;
    const aha = this.song().aha;
    if (aha && stillAha({ ...song, aha }, this.aha.list())) song.aha = aha;
    this.changed.emit(song);
  }

  setTitle(title: string): void {
    this.emit(this.song().verses, title);
  }

  /** The lines as typed (blank lines are kept while typing; the phone leaves them out). */
  setLines(k: number, text: string): void {
    this.emit(this.song().verses.map((v, i) => (i === k ? { ...v, lines: text.split('\n') } : v)));
  }

  /** One Chorus per song: marking a verse unmarks any other. */
  setChorus(k: number, on: boolean): void {
    this.emit(
      this.song().verses.map((v, i) => {
        const plain: SongVerse = { lines: v.lines };
        return i === k ? (on ? { ...plain, koro: true } : plain) : on ? plain : v;
      }),
    );
  }

  move(k: number, by: number): void {
    const verses = [...this.song().verses];
    const to = k + by;
    if (to < 0 || to >= verses.length) return;
    [verses[k], verses[to]] = [verses[to], verses[k]];
    this.emit(verses);
  }

  remove(k: number): void {
    if (this.song().verses.length > 1) this.emit(this.song().verses.filter((_, i) => i !== k));
  }

  addVerse(): void {
    this.emit([...this.song().verses, { lines: [] }]);
  }
}

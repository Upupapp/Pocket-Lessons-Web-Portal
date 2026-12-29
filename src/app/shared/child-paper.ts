import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { SetBlock, SetItem } from '../core/models';
import { media } from '../core/storage';
import { subjectIcon } from '../core/subjects';
import { choiceOptions, paperKind } from '../core/paper';
import { buildEnds, eachOf, expandParts } from '../core/tarl-activities';
import { BoardKind, limbName, limbs } from '../core/tarl-boards';
import { TarlBoard } from './tarl-board';
import { Guide } from './guide';
import { VoiceNote } from './voice-note';

/**
 * An activity done on paper, as the child sees it on the phone (lib/screens/child_paper.dart): a card saying where to
 * write (notebook or activity sheet) with the teacher's instruction, then every question numbered as on the worksheet,
 * with its picture and choices (A, B, C) so the child can write the answer. TAPOS NA! when the writing is done; nothing
 * is marked right or wrong on the phone.
 */
@Component({
  selector: 'pl-child-paper',
  imports: [Guide, TarlBoard, VoiceNote],
  template: `
    @let s = block();
    <div class="body">
      <div class="head">
        <div><p class="kicker">{{ s.title }}</p><p class="where">{{ floor() ? tr('On the floor', 'Sa sahig') : sheet() ? tr('On paper', 'Sa papel') : tr('In your notebook', 'Sa kuwaderno') }}</p></div>
        <pl-guide [pose]="done() ? 'celebrate' : 'point'" [size]="58" height="calc(var(--u) * 58)" [hops]="false" />
      </div>
      <div class="card" role="note">
        @if (floor()) {
          <svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><path d="M7 7h34v34H7z" fill="#fff" stroke="currentColor" stroke-width="2.6" /><path d="M7 18.300h34M7 29.700h34M18.300 7v34M29.700 7v34" stroke="currentColor" stroke-width="2.200" /></svg>
        } @else if (sheet()) {
          <svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><path d="M13 5h16l9 9v29H13z" fill="#fff" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" /><path d="M29 5v9h9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" /><path d="M18 22h14M18 28h14M18 34h9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
        } @else {
          <svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><rect x="11" y="5" width="28" height="38" rx="3" fill="#fff" stroke="currentColor" stroke-width="2.4" /><path d="M11 5h6v38h-6" fill="var(--c-sun)" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" /><path d="M8 12h6M8 20h6M8 28h6M8 36h6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /><path d="M22 16h12M22 22h12M22 28h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
        }
        <div>
          <strong>{{ floor() ? tr('Play on the floor', 'Maglaro sa sahig') : sheet() ? tr('Write on paper', 'Isulat sa papel') : tr('Write in your notebook', 'Isulat sa kuwaderno') }}</strong>
          <p>{{ s.instruction || paperLine() }}</p>
        </div>
      </div>
      @if (s.cheer) { <p class="cheer">{{ s.cheer }}</p> }
      @if (floor()) {
        <!-- AHA's steps for the family, then the phone calls one after another. -->
        <ol class="how">@for (h of how(); track $index) { <li>{{ h }}</li> }</ol>
        <div class="caller">
          @if (calls()[call()]; as c) { <p><small>{{ call() + 1 }} / {{ calls().length }}</small>{{ c.who }} <b>{{ c.what }}</b></p> }
          @else { <p>{{ call() < 0 ? tr('Ready?', 'Handa na?') : tr('That was the last one!', 'Iyon na ang huli!') }}</p> }
          <button type="button" (click)="next()">{{ call() < 0 ? tr('CALL THE FIRST', 'TAWAGIN ANG UNA') : call() < calls().length - 1 ? tr('NEXT', 'SUSUNOD') : call() < calls().length ? tr('FINISH', 'TAPUSIN') : tr('PLAY AGAIN', 'ULITIN') }}</button>
        </div>
      } @else {
      <p class="count">{{ tr(s.items.length + ' questions · write the number of each question and your answer', s.items.length + ' tanong · isulat ang numero ng bawat tanong at ang sagot mo') }}</p>
      @if (unheard()) { <pl-voice-note [kind]="noSound() ? 'never' : 'later'" [english]="english()" /> }
      <ol class="qs">
        @for (it of s.items; track $index; let i = $index) {
          <li>
            <span class="no">{{ it.n }}.</span>
            <div class="q">
              @switch (kind()) {
                @case ('count') {
                  <div class="objs">@for (o of range(it.count ?? 0); track o) { <img [src]="icon(it.icon)" alt="" /> }</div>
                  <p>{{ it.prompt }}</p>
                }
                @case ('bundles') {
                  <div class="sticks" aria-hidden="true">
                    @for (b of range(tens(it)); track b) { <i class="bundle"><i></i></i> }
                    <span class="gap"></span>
                    @for (b of range(ones(it)); track b) { <i class="stick"></i> }
                  </div>
                  <p>{{ it.prompt }}</p>
                }
                @case ('takeaway') {
                  <div class="objs">@for (o of range(it.total ?? 0); track o) { <img [src]="icon(it.icon)" alt="" [class.gone]="o >= (it.total ?? 0) - (it.take ?? 0)" /> }</div>
                  <p>{{ it.prompt }}</p>
                }
                @case ('share') {
                  <div class="objs">@for (o of range(it.total ?? 0); track o) { <img [src]="icon(it.icon)" alt="" /> }</div>
                  <p>{{ it.prompt }}</p>
                }
                @case ('hear') {
                  @if (it.audioId) {
                    <button type="button" class="play" [class.on]="playing() === i" (click)="play(i)" aria-label="Pakinggan si Teacher">
                      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" /><path d="M15.5 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
                      Pakinggan
                    </button>
                  }
                  <p>@for (line of lines(it.prompt); track $index) { <span class="ln">{{ line }}</span> }</p>
                }
                @case ('story') {
                  @if (it.audioId) {
                    <button type="button" class="play" [class.on]="playing() === i" (click)="play(i)" aria-label="Pakinggan si Teacher">
                      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" /><path d="M15.5 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
                      Pakinggan
                    </button>
                  }
                  <p>{{ it.prompt }}</p>
                }
                @case ('chart') {
                  <p>@for (line of lines(it.prompt); track $index) { <span class="ln">{{ line }}</span> }</p>
                }
                @case ('clap') {
                  <p class="big long">{{ it.prompt }}</p>
                  <p class="key">{{ tr('1 clap = 10 · 1 snap = 1', '1 palakpak = 10 · 1 pitik = 1') }}</p>
                }
                @case ('expand') {
                  <p class="big">{{ it.prompt }} = @for (p of parts(it); track $index; let last = $last) { ____{{ last ? '' : ' + ' }} }</p>
                }
                @case ('money') {
                  <p class="big">{{ it.prompt }}</p>
                  <div class="frame"><span>{{ tr('Hundreds', 'Daanan') }}<i></i></span><span>{{ tr('Tens', 'Sampuan') }}<i></i></span><span>{{ tr('Ones', 'Isahan') }}<i></i></span></div>
                }
                @case ('times') {
                  <div class="bunches" aria-hidden="true">@for (g of range(it.groups ?? 0); track g) { <span>@for (b of range(each(it)); track b) { <i class="stick"></i> }</span> }</div>
                  <p class="big">{{ it.prompt }}</p>
                }
                @case ('ladder') { <pl-tarl-board [kind]="$any(kind())" [item]="it" [wait]="true" [english]="english()" /> }
                @case ('expchart') { <pl-tarl-board [kind]="$any(kind())" [item]="it" [wait]="true" [english]="english()" /> }
                @case ('wheel') { <pl-tarl-board [kind]="$any(kind())" [item]="it" [wait]="true" [english]="english()" /> }
                @case ('picture') { <p>{{ it.prompt }}</p> }
                @case ('build') {
                  <!-- Word Building: the first letter, one long line for a word of any length, the last letter. -->
                  @let e = ends(it);
                  <p class="big ends" [attr.aria-label]="it.prompt">{{ e.first }}<i></i>{{ e.last }}</p>
                }
                @default {
                  @if (it.text) { <p>{{ it.text }}</p> }
                  <p class="big" [class.long]="it.prompt.length > 12">{{ it.prompt }}</p>
                }
              }
              @if (s.answer === 'choice' && kind() !== 'flip') {
                <div class="choices">
                  @for (o of options(i); track $index; let k = $index) { <span><b>{{ 'ABCD'[k] }}</b>{{ o }}</span> }
                </div>
              }
            </div>
          </li>
        }
      </ol>
      }
    </div>
    @if (done()) {
      <div class="sheet" role="status">
        <strong>{{ tr('✓ Great job! You are done.', '✓ Magaling! Tapos ka na.') }}</strong>
        <span>{{ floor() ? tr('You can play it again with your family.', 'Puwede mo itong laruin ulit kasama ang pamilya mo.') : tr('Show your answers to your teacher or your parent.', 'Ipakita ang iyong sagot kay Teacher o sa magulang mo.') }}</span>
        <button type="button" class="cta" (click)="finished.emit()">{{ tr('CONTINUE', 'TULOY') }}</button>
      </div>
    } @else {
      <div class="foot">
        @if (canBack()) {
          <button type="button" class="back" (click)="back.emit()" aria-label="Balik"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
        }
        <button type="button" class="cta" (click)="finish()">{{ tr('DONE!', 'TAPOS NA!') }}</button>
      </div>
    }
  `,
  styles: `
    :host { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; }
    .body { flex: 1; min-height: 0; overflow-y: auto; scrollbar-width: none; display: flex; flex-direction: column; gap: calc(var(--u) * 10); padding: calc(var(--u) * 6) calc(var(--u) * 16) calc(var(--u) * 8); }
    .body::-webkit-scrollbar { display: none; }
    .head { display: flex; align-items: flex-end; justify-content: space-between; gap: calc(var(--u) * 8); }
    .head > div { min-width: 0; }
    .head pl-guide { flex: none; margin-bottom: calc(var(--u) * -4); }
    .kicker { font: 700 max(10px, calc(var(--u) * 12)) var(--font); letter-spacing: .07em; text-transform: uppercase; color: var(--c-deep); }
    .where { display: inline-block; margin-top: calc(var(--u) * 4); padding: 0 calc(var(--u) * 10); border-radius: 999px; background: var(--c-sun); font: 700 max(10px, calc(var(--u) * 12)) / 1.8 var(--font); color: var(--c-deep); }
    .card { display: flex; gap: calc(var(--u) * 12); align-items: center; padding: calc(var(--u) * 12) calc(var(--u) * 14); border-radius: calc(var(--u) * 20); background: #fff; border: 3px solid var(--c-teal); color: var(--c-deep); }
    .card .ic { flex: none; width: calc(var(--u) * 52); height: calc(var(--u) * 52); }
    .card strong { display: block; font: 700 calc(var(--u) * 19) / 1.2 var(--c-title); }
    .card p { font: 700 calc(var(--u) * 15) / 1.35 var(--font); color: var(--ink); margin-top: calc(var(--u) * 2); }
    .cheer { font: 400 calc(var(--u) * 16) / 1.35 var(--c-title); color: var(--ink); background: #fff; border-radius: calc(var(--u) * 14); padding: calc(var(--u) * 8) calc(var(--u) * 12); }
    .count { font: 700 max(10px, calc(var(--u) * 13)) / 1.3 var(--font); color: var(--c-deep); }
    .how { margin: 0; padding: calc(var(--u) * 10) calc(var(--u) * 14) calc(var(--u) * 10) calc(var(--u) * 34); display: grid; gap: calc(var(--u) * 6); border-radius: calc(var(--u) * 18); background: #fff; border: 2px solid var(--c-soft, var(--line)); font: 700 calc(var(--u) * 15.5) / 1.35 var(--font); color: var(--ink); }
    .how li::marker { color: var(--c-deep); }
    .caller { display: grid; gap: calc(var(--u) * 8); padding: calc(var(--u) * 12); border-radius: calc(var(--u) * 20); background: var(--c-sun); border: 2px solid var(--c-teal); text-align: center; }
    .caller p { min-height: calc(var(--u) * 62); display: grid; align-content: center; font: 700 calc(var(--u) * 19) / 1.25 var(--c-title); color: var(--c-deep); }
    .caller b { font-size: calc(var(--u) * 40); line-height: 1.1; color: var(--ink); }
    .caller small { font: 700 max(10px, calc(var(--u) * 12)) var(--font); }
    .caller button { min-height: calc(var(--u) * 48); border: 2px solid var(--c-teal); border-radius: calc(var(--u) * 16); background: #fff; font: 700 calc(var(--u) * 17) var(--font); color: var(--c-deep); cursor: pointer; }
    .qs { list-style: none; margin: 0; padding: 0; display: grid; gap: calc(var(--u) * 8); }
    .qs li { display: flex; gap: calc(var(--u) * 10); align-items: flex-start; padding: calc(var(--u) * 10) calc(var(--u) * 12); border-radius: calc(var(--u) * 18); background: #fff; border: 2px solid var(--c-soft, var(--line)); }
    .no { flex: none; min-width: calc(var(--u) * 30); height: calc(var(--u) * 30); border-radius: 50%; display: grid; place-items: center; background: var(--c-sun); color: var(--c-deep); font: 700 max(10px, calc(var(--u) * 14)) var(--font); }
    .q { flex: 1; min-width: 0; display: grid; gap: calc(var(--u) * 6); }
    .q p { font: 400 calc(var(--u) * 18) / 1.35 var(--c-title); color: var(--ink); }
    .q p.big { font: 700 calc(var(--u) * 28) / 1.15 var(--c-title); }
    .q p.ends { display: flex; align-items: baseline; gap: calc(var(--u) * 4); }
    .q p.ends i { width: calc(var(--u) * 120); border-bottom: calc(var(--u) * 3) solid currentColor; }
    .q p.big.long { font-size: calc(var(--u) * 19); line-height: 1.3; }
    .q .ln { display: block; }
    .objs { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 4); }
    .objs img { width: calc(var(--u) * 26); height: calc(var(--u) * 26); object-fit: contain; }
    .objs img.gone { opacity: .35; }
    .sticks { display: flex; align-items: flex-end; gap: calc(var(--u) * 3); min-height: calc(var(--u) * 46); }
    .sticks .gap { width: calc(var(--u) * 10); }
    .bundle { position: relative; width: calc(var(--u) * 15); height: calc(var(--u) * 46); border-radius: calc(var(--u) * 3); background: repeating-linear-gradient(90deg, #d9a35a 0 calc(var(--u) * 1.6), #b97a2e calc(var(--u) * 1.6) calc(var(--u) * 2)); }
    .bundle i { position: absolute; left: calc(var(--u) * -1); right: calc(var(--u) * -1); top: 48%; height: calc(var(--u) * 5); border-radius: calc(var(--u) * 2); background: #d6453b; }
    .key { font-weight: 700; color: var(--c-deep); }
    .frame { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 6); text-align: center; font: 700 max(10px, calc(var(--u) * 12)) var(--font); color: var(--c-deep); }
    .frame i { display: block; height: calc(var(--u) * 30); margin-top: calc(var(--u) * 2); border: 2px dashed var(--c-teal); border-radius: calc(var(--u) * 8); }
    .bunches { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 6); }
    .bunches span { display: flex; gap: calc(var(--u) * 1.6); padding: calc(var(--u) * 4); border: 2px solid var(--c-soft, var(--line)); border-radius: calc(var(--u) * 8); }
    .bunches .stick { height: calc(var(--u) * 30); }
    .stick { width: calc(var(--u) * 3); height: calc(var(--u) * 46); border-radius: calc(var(--u) * 2); background: linear-gradient(90deg, #e2ad66, #b97a2e); }
    .choices { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 6); }
    .choices span { display: inline-flex; align-items: center; gap: calc(var(--u) * 6); padding: calc(var(--u) * 3) calc(var(--u) * 10) calc(var(--u) * 3) calc(var(--u) * 4); border-radius: calc(var(--u) * 10); border: 2px solid var(--c-soft, var(--line)); font: 700 calc(var(--u) * 16) var(--c-title); color: var(--ink); }
    .choices b { width: calc(var(--u) * 22); height: calc(var(--u) * 22); border-radius: calc(var(--u) * 6); display: grid; place-items: center; background: var(--c-tint, #fff9ed); color: var(--c-deep); font: 700 max(10px, calc(var(--u) * 12)) var(--font); }
    .play { justify-self: start; display: inline-flex; align-items: center; gap: calc(var(--u) * 6); padding: calc(var(--u) * 4) calc(var(--u) * 12); border-radius: 999px; border: 0; background: var(--c-sun); color: var(--c-deep); font: 700 max(10px, calc(var(--u) * 13)) var(--font); cursor: pointer; }
    .play.on { outline: 3px solid color-mix(in srgb, var(--c-sun) 55%, transparent); }
    .foot { display: flex; gap: calc(var(--u) * 10); padding: calc(var(--u) * 10) calc(var(--u) * 16) calc(var(--u) * 24); }
    .foot > .cta { flex: 3 1 0; width: auto; }
    .back {
      flex: none; width: calc(var(--u) * 54); min-height: calc(var(--u) * 54); display: grid; place-items: center; border: 2px solid var(--c-teal);
      border-radius: calc(var(--u) * 16); background: #fff; color: var(--c-deep); box-shadow: 0 5px 0 var(--c-soft, var(--line)); cursor: pointer;
    }
    .cta { width: 100%; min-height: calc(var(--u) * 54); border: 0; border-radius: calc(var(--u) * 16); background: var(--c-teal); color: var(--c-on, #fff); font: 700 calc(var(--u) * 17) var(--font); letter-spacing: .08em; box-shadow: 0 5px 0 var(--c-teal-d); cursor: pointer; }
    .sheet { display: grid; gap: calc(var(--u) * 6); padding: calc(var(--u) * 14) calc(var(--u) * 16) calc(var(--u) * 24); border-radius: calc(var(--u) * 22) calc(var(--u) * 22) 0 0; background: #d9efd3; color: #0d4d45; }
    .sheet strong { font: 700 calc(var(--u) * 18) var(--font); }
    .sheet span { font: 700 calc(var(--u) * 15) var(--c-title); }
    @media (prefers-reduced-motion: no-preference) { .sheet { animation: sheet-in .26s cubic-bezier(.2, .8, .2, 1) both; } }
    @keyframes sheet-in { from { opacity: 0; transform: translateY(30%); } }
  `,
})
export class ChildPaper implements OnInit {
  readonly block = input.required<SetBlock>();
  /** The child's BALIK shows (there is a screen before this activity). */
  readonly canBack = input(false);
  /** An English lesson: the child's lines and buttons in English, as on the phone. */
  readonly english = input(false);
  /** The teacher publishes this page without sound: the note about it says so. */
  readonly noSound = input(false);
  /** Hear and Find: a question has no recording, so the child reads it. */
  readonly unheard = computed(() => this.kind() === 'hear' && this.block().items.some((it) => !it.audioId));
  /** Already done before (back to it with BALIK): it opens as done. */
  readonly saved = input(false);
  readonly back = output<void>();
  /** TAPOS NA!: the seconds since the activity opened, for the child's results. */
  readonly doneIn = output<number>();
  readonly finished = output<void>();

  readonly done = signal(false);
  readonly playing = signal<number | null>(null);
  readonly sheet = computed(() => paperKind(this.block()) === 'sheet');
  /** A game on the floor: what the phone calls, one after another. */
  readonly floor = computed(() => paperKind(this.block()) === 'floor');
  readonly call = signal(-1);
  readonly calls = computed(() =>
    this.block().items.flatMap((it, item) => {
      const kind = this.kind() as BoardKind;
      const twister = it.ask === 'twister';
      const called = it.answer.split(/\s+/).filter(Boolean);
      return called.map((what, i) => ({ who: limbName(limbs(kind, twister)[i] ?? 'jump', this.english()), what, item }));
    }),
  );

  /** AHA's steps for the family: draw the box, stand beside it, and answer each call. */
  readonly how = computed(() => {
    const numbers = this.kind() === 'jump';
    const twister = this.block().items.some((it) => it.ask === 'twister');
    return [
      numbers
        ? this.tr('Draw a 3 × 3 box on the floor with chalk. Write 1 to 9, one in each box.', 'Gumuhit ng 3 × 3 na kahon sa sahig gamit ang chalk. Isulat ang 1 hanggang 9, isa sa bawat kahon.')
        : this.tr('Draw a 5 × 5 box on the floor with chalk. Write a letter in each box: ', 'Gumuhit ng 5 × 5 na kahon sa sahig gamit ang chalk. Isulat ang isang letra sa bawat kahon: ') + (this.block().items[0]?.cards ?? []).join(' '),
      this.tr('Stand beside the box, and let the phone call.', 'Tumayo sa tabi ng kahon, at hayaang tumawag ang phone.'),
      numbers ? this.tr('Jump on the number it calls.', 'Tumalon sa numerong tinawag.') : this.tr('Jump on the letter it calls. Say its name and sound.', 'Tumalon sa letrang tinawag. Sabihin ang pangalan at tunog nito.'),
      ...(twister ? [this.tr('For the twister, keep each hand and foot where it is while you reach for the next.', 'Sa twister, huwag alisin ang bawat kamay at paa habang inaabot ang susunod.')] : []),
    ];
  });

  next(): void {
    const n = this.call() + 1;
    this.call.set(n > this.calls().length ? 0 : n);
    const c = this.calls()[this.call()];
    if (c) void this.play(c.item);
  }
  readonly kind = computed(() => this.block().kind ?? 'practice');
  readonly icon = (key?: string) => subjectIcon(key || 'star');
  private readonly opened = Date.now();
  private audio?: HTMLAudioElement;
  private url = '';

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  ngOnInit(): void {
    if (this.saved()) this.done.set(true);
  }

  finish(): void {
    this.done.set(true);
    this.doneIn.emit(Math.round((Date.now() - this.opened) / 1000));
  }

  tr(en: string, fil: string): string {
    return this.english() ? en : fil;
  }

  /** The line of the card when the teacher wrote no instruction. */
  paperLine(): string {
    return this.sheet()
      ? this.tr('Write your answers on your activity sheet or a piece of paper.', 'Isulat ang iyong mga sagot sa activity sheet o sa isang papel.')
      : this.tr('Write your answers in your notebook.', 'Isulat ang iyong mga sagot sa iyong kuwaderno.');
  }

  /** Number Expansion with Cards on paper: a blank for each card of the number. */
  parts(it: SetItem): number[] {
    return expandParts(Number(it.prompt) || 0);
  }

  /** Word Building on paper: the letters on either side of the line. */
  ends(it: SetItem): { first: string; last: string } {
    return buildEnds(it.prompt);
  }

  each(it: SetItem): number {
    return eachOf(it);
  }

  options(i: number): string[] {
    return choiceOptions(this.block().items, i);
  }

  range(n: number): number[] {
    return Array.from({ length: Math.max(0, Math.min(40, Math.floor(n) || 0)) }, (_, i) => i);
  }

  lines(text: string): string[] {
    return text.split('\n').filter((l) => l.trim());
  }

  tens(it: SetItem): number {
    return Math.floor((Number(it.answer) || 0) / 10);
  }

  ones(it: SetItem): number {
    return (Number(it.answer) || 0) % 10;
  }

  /** The teacher's recording of a question (Hear and Find, Word Problems). */
  async play(i: number): Promise<void> {
    const id = this.block().items[i]?.audioId;
    if (!id) return;
    this.stop();
    const turn = this.turn;
    this.playing.set(i);
    const blob = await media.sound(id);
    if (turn !== this.turn) return; // stopped, or another one was started, while this one was loading
    if (!blob) return this.playing.set(null);
    this.url = URL.createObjectURL(blob);
    this.audio = new Audio(this.url);
    this.playing.set(i);
    this.audio.onended = () => this.stop();
    void this.audio.play().catch(() => this.stop());
  }

  /** Goes up with every stop, so a recording still loading does not start afterwards. */
  private turn = 0;

  private stop(): void {
    this.turn++;
    this.audio?.pause();
    this.audio = undefined;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = '';
    this.playing.set(null);
  }
}

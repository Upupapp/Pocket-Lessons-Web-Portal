import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { TaskKind, askedOf, frameStart, framed, isFrame, ownAnswer, pickParts, rateWords, roleAnswer, roles, saidAloud, saidWell, wroteOwn } from '../core/child-tasks';
import { OwnEntry, SetBlock } from '../core/models';
import { clock } from '../core/part-timers';
import { CHILD_STYLES } from './child-styles';
import { Guide, GuidePose } from './guide';
import { LetterKeys } from './letter-keys';
import { VoiceNote } from './voice-note';
import { VoicePlayer } from './voice-player';

/** A Role-Play: hear it whole, choose who to be, say the lines, then say how it went. */
type RoleStep = 'listen' | 'choose' | 'play' | 'check';

/**
 * The activities of AHA's lesson format that a child does without right or wrong, as on the phone (core/child-tasks.ts,
 * lib/screens/child_tasks.dart): Check-in, Self-Rating, Open-Ended Question, Speaking Task and Role-Play. What the child
 * chose, rated or wrote goes to the teacher with the lesson; recordings stay on the family phone (here, nothing is recorded:
 * the button only shows what happens).
 */
@Component({
  selector: 'pl-child-tasks',
  imports: [Guide, LetterKeys, NgTemplateOutlet, VoiceNote],
  template: `
    @let s = block();
    @let it = item();
    <div class="body">
      <div class="head">
        <div>
          <p class="kicker">{{ s.title }}@if (place(); as p) { <span class="mins">{{ p }}</span> }</p>
          @if (line()) { <p class="instr">{{ line() }}</p> }
        </div>
        <pl-guide [pose]="pose()" [size]="54" height="calc(var(--u) * 54)" [hops]="false" />
      </div>
      @switch (kind()) {
        @case ('checkin') {
          <ng-container [ngTemplateOutlet]="ask" />
          <div class="faces" [class.plain]="!withFaces()" role="group" [attr.aria-label]="it.prompt">
            @for (c of it.cards ?? []; track $index) {
              @let p = pickParts(c);
              <button type="button" [class.on]="mine()?.t === c.trim()" [attr.aria-pressed]="mine()?.t === c.trim()" (click)="answer(c)">@if (p.face) { <i aria-hidden="true">{{ p.face }}</i> }<span>{{ p.words || '…' }}</span></button>
            }
          </div>
          @if (sentence(); as x) { <p class="card final"><small>{{ tr('Say it out loud:', 'Sabihin nang malakas:') }}</small>{{ x }}</p> }
        }
        @case ('rating') {
          @for (r of s.items; track $index; let i = $index) {
            <div class="rate card" [class.now]="i === open()" [attr.data-i]="i">
              <p><b>{{ i + 1 }}.</b><span>{{ r.prompt || '…' }}</span></p>
              @if (r.audioId) { <button type="button" class="lis" [class.on]="voice.playing() === r.audioId" (click)="voice.toggle(r.audioId)"><ng-container [ngTemplateOutlet]="playIcon" />{{ tr('Listen', 'Pakinggan') }}</button> }
              <div role="group" [attr.aria-label]="r.prompt">
                @for (w of rates(); track w; let k = $index) {
                  <button type="button" [class.on]="entries()[i]?.t === w" [attr.aria-pressed]="entries()[i]?.t === w" (click)="rate(i, w)">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path class="low" [attr.d]="STAR" /><path class="lit" [attr.d]="STAR" [style.clip-path]="'inset(0 ' + k * 50 + '% 0 0)'" /></svg>{{ w }}
                  </button>
                }
              </div>
            </div>
          }
        }
        @case ('typed') {
          <ng-container [ngTemplateOutlet]="ask" />
          @if (mine(); as m) {
            <p class="card final"><small>{{ tr('Your answer', 'Ang sagot mo') }}</small>{{ m.t }}</p>
            @if (it.answer.trim()) { <p class="card final model"><small>{{ tr('One good answer', 'Isang magandang sagot') }}</small>{{ it.answer }}</p> }
          } @else {
            @if (it.text) { <p class="card final"><small>{{ isFrame(it.text) ? tr('Finish the sentence', 'Tapusin ang pangungusap') : tr('Example', 'Halimbawa') }}</small>{{ it.text }}</p> }
            <div class="how" role="group" [attr.aria-label]="tr('How you answer', 'Paraan ng pagsagot')">
              <button type="button" [class.on]="!aloud()" [attr.aria-pressed]="!aloud()" (click)="setAloud(false)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19h4L19 9a2.1 2.1 0 0 0-3-3L5 16zM14 8l3 3" /></svg>{{ tr('Write it', 'Isulat') }}</button>
              <button type="button" [class.on]="aloud()" [attr.aria-pressed]="aloud()" (click)="setAloud(true)"><ng-container [ngTemplateOutlet]="micIcon" />{{ tr('Say it', 'Sabihin') }}</button>
            </div>
            @if (aloud()) { <ng-container [ngTemplateOutlet]="record" /> }
          }
        }
        @case ('speak') {
          @if (s.items.length > 1) {
            <div class="levels" role="group" [attr.aria-label]="tr('Start anywhere', 'Magsimula kahit saan')">
              @for (l of s.items; track $index; let i = $index) {
                <button type="button" [class.on]="i === at()" [attr.aria-current]="i === at() ? 'step' : null" (click)="goTo(i)">@if (entries()[i]) { <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-8.5" /></svg> }{{ l.who?.trim() || i + 1 }}</button>
              }
            </div>
          }
          <div class="card story big">
            @if (it.audioId) { <button type="button" class="lis" [class.on]="voice.playing() === it.audioId" (click)="voice.toggle(it.audioId)"><ng-container [ngTemplateOutlet]="playIcon" />{{ tr('Listen first', 'Pakinggan muna') }}</button> } @else { <ng-container [ngTemplateOutlet]="note" /> }
            <p>{{ it.prompt || '…' }}</p>
          </div>
          @if (!done()) { <ng-container [ngTemplateOutlet]="record" /> }
        }
        @case ('role') {
          @if (step() === 'choose') {
            <p class="card ask">{{ tr('Who will you be?', 'Sino ang gagampanan mo?') }}</p>
            <div class="people">
              @for (p of people(); track p; let i = $index) { <button type="button" [class.on]="me() === p" [attr.aria-pressed]="me() === p" (click)="me.set(p)"><i [attr.data-p]="i % 4" aria-hidden="true">{{ first(p) }}</i>{{ p }}</button> }
            </div>
          } @else {
            @if (step() === 'listen' && withVoice()) { <button type="button" class="lis" [class.on]="!!voice.playing()" (click)="hearAll()"><ng-container [ngTemplateOutlet]="playIcon" />{{ voice.playing() ? tr('Stop', 'Ihinto') : tr('Listen to all of it', 'Pakinggan ang buong usapan') }}</button> }
            @if (step() === 'listen' && unheard()) { <ng-container [ngTemplateOutlet]="note" /> }
            @for (l of lines(); track $index; let i = $index) {
              <p class="say-b line" [class.me]="isMe(l.who)" [class.now]="i === lit()" [attr.data-i]="i"><i [attr.data-p]="personOf(l.who) % 4" aria-hidden="true">{{ first(l.who) }}</i><span><small>{{ isMe(l.who) ? tr('You', 'Ikaw') + ' · ' + nameOf(l.who) : nameOf(l.who) }}</small>{{ l.prompt }}</span></p>
            }
          }
        }
      }
    </div>
    @if (done() && kind() !== 'checkin') {
      <div class="sheet" role="status">
        <strong>{{ tr('✓ Great job! You are done.', '✓ Magaling! Tapos ka na.') }}</strong>
        <span>{{ after() }}</span>
        <button type="button" class="cta" (click)="finished.emit()">{{ tr('CONTINUE', 'TULOY') }}</button>
      </div>
    } @else {
      @if (writing()) {
        <div class="write">
          <p class="ans" [class.long]="typed().length > 18">{{ typed() }}<i class="caret"></i></p>
          <pl-letter-keys [text]="typed()" [sentence]="true" [digits]="true" [max]="300" [english]="english()" (changed)="typed.set($event)" />
        </div>
      }
      <div class="foot" [class.two]="checking()">
        @if (checking()) {
          <button type="button" class="cta" (click)="saidIt()">{{ well() }}</button>
          <button type="button" class="cta ghost" (click)="again()">{{ tr('Try again', 'Ulitin') }}</button>
        } @else {
          @if (goesBack()) { <button type="button" class="back" (click)="goBack()" aria-label="Balik"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg></button> }
          <button type="button" class="cta" [class.rec]="take() === 'rec'" (click)="go()" [disabled]="!ready()">{{ action() }}</button>
        }
      </div>
    }
    <ng-template #ask>
      <div class="card ask">
        <p>{{ it.prompt || '…' }}</p>
        @if (it.audioId) { <button type="button" class="lis" [class.on]="voice.playing() === it.audioId" (click)="voice.toggle(it.audioId)"><ng-container [ngTemplateOutlet]="playIcon" />{{ tr('Listen', 'Pakinggan') }}</button> }
      </div>
    </ng-template>
    <ng-template #record>
      <!-- The child records themself, hears it, and says how it went. -->
      <div class="take" [class.rec]="take() === 'rec'">
        @if (take() === 'done') {
          <button type="button" class="lis" [class.on]="replaying()" (click)="replay()"><ng-container [ngTemplateOutlet]="playIcon" />{{ tr('Hear yourself', 'Pakinggan ang sarili') }}</button>
          <p>{{ tr('Was it clear?', 'Malinaw ba ang pagkakasabi mo?') }}</p>
        } @else {
          <button type="button" class="mic" (click)="go()" [attr.aria-label]="take() === 'rec' ? tr('Stop', 'Ihinto') : tr('Record', 'I-record')">@if (take() === 'rec') { <i></i> } @else { <ng-container [ngTemplateOutlet]="micIcon" /> }</button>
          <p aria-live="polite">{{ take() === 'rec' ? clock(seconds()) : tr('Tap and say it', 'Pindutin at sabihin') }}</p>
        }
      </div>
    </ng-template>
    <ng-template #note><pl-voice-note [kind]="noSound() ? 'never' : 'later'" [english]="english()" /></ng-template>
    <ng-template #playIcon><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg></ng-template>
    <ng-template #micIcon><svg class="mic-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a3 3 0 0 1 3 3V12a3 3 0 0 1-6 0V6.5a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7" /></svg></ng-template>
  `,
  styles: [CHILD_STYLES, `
    .ask { display: grid; gap: calc(var(--u) * 7); justify-items: start; }
    small { display: block; margin-bottom: calc(var(--u) * 1); font: 700 max(10px, calc(var(--u) * 12)) / 1.3 var(--font); color: var(--c-deep); }
    .model { border-style: dashed; border-color: var(--c-teal); }
    /* Check-in: a face and its word, or the words alone. */
    .faces { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: calc(var(--u) * 9); }
    .faces.plain { grid-template-columns: minmax(0, 1fr); }
    .faces button { display: grid; justify-items: center; align-content: center; gap: calc(var(--u) * 2); min-height: calc(var(--u) * 92); padding: calc(var(--u) * 8); border-radius: calc(var(--u) * 18); border: 2px solid var(--c-soft, var(--line)); background: #fff; box-shadow: 0 calc(var(--u) * 4) 0 var(--c-soft, var(--line)); font: 700 calc(var(--u) * 18) / 1.2 var(--c-title); color: var(--ink); overflow-wrap: anywhere; }
    .faces button:last-child:nth-child(odd) { grid-column: 1 / -1; }
    .faces.plain button { min-height: calc(var(--u) * 56); font-size: calc(var(--u) * 19); }
    .faces i { font-style: normal; font-size: calc(var(--u) * 42); line-height: 1.15; }
    .faces .on { background: var(--c-sun); border-color: var(--c-deep); box-shadow: 0 calc(var(--u) * 4) 0 var(--c-teal); }
    /* Self-Rating: each statement with its three answers. */
    .rate { display: grid; gap: calc(var(--u) * 8); }
    .rate.now { border-color: var(--c-teal); }
    .rate > p { display: flex; gap: calc(var(--u) * 7); font: 700 calc(var(--u) * 17) / 1.32 var(--c-title); color: var(--ink); overflow-wrap: anywhere; }
    .rate > p b { flex: none; white-space: nowrap; color: var(--c-teal); }
    .rate > div { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: calc(var(--u) * 7); }
    .rate > div button { display: grid; justify-items: center; gap: calc(var(--u) * 1); padding: calc(var(--u) * 6) calc(var(--u) * 2); border-radius: calc(var(--u) * 14); border: 2px solid var(--c-soft, var(--line)); background: #fff; font: 700 max(10px, calc(var(--u) * 14)) / 1.2 var(--font); color: var(--c-deep); }
    .rate > div .on { background: var(--c-sun); border-color: var(--c-deep); }
    .rate > div svg { width: calc(var(--u) * 26); height: calc(var(--u) * 26); }
    .rate .low { fill: #fff; stroke: #c9a13a; stroke-width: 1.6; stroke-linejoin: round; }
    .rate .lit { fill: #f2b822; }
    /* Write it, or say it. */
    .how { display: grid; grid-template-columns: 1fr 1fr; gap: calc(var(--u) * 8); }
    .how button { display: flex; align-items: center; justify-content: center; gap: calc(var(--u) * 6); min-height: calc(var(--u) * 42); border-radius: calc(var(--u) * 14); border: 2px solid var(--c-soft, var(--line)); background: #fff; font: 700 calc(var(--u) * 15) var(--font); color: var(--c-deep); }
    .how .on { background: var(--c-sun); border-color: var(--c-teal); }
    .how svg { width: calc(var(--u) * 20); height: calc(var(--u) * 20); fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .levels { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 7); }
    .levels button { display: inline-flex; align-items: center; gap: calc(var(--u) * 4); min-height: calc(var(--u) * 38); padding: 0 calc(var(--u) * 13); border-radius: 999px; border: 2px solid var(--c-teal); background: #fff; font: 700 max(10px, calc(var(--u) * 14)) var(--font); color: var(--c-deep); }
    .levels .on { background: var(--c-teal); color: var(--c-on, #fff); }
    .levels svg { width: calc(var(--u) * 16); height: calc(var(--u) * 16); fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
    /* Recording oneself. */
    .take { display: grid; justify-items: center; gap: calc(var(--u) * 7); padding: calc(var(--u) * 8) 0; font: 700 calc(var(--u) * 16) / 1.3 var(--font); color: var(--c-deep); text-align: center; }
    .take .lis { align-self: center; min-height: calc(var(--u) * 46); font-size: calc(var(--u) * 16); }
    .mic { width: calc(var(--u) * 84); height: calc(var(--u) * 84); display: grid; place-items: center; border-radius: 50%; border: 0; background: var(--c-teal); color: var(--c-on, #fff); box-shadow: 0 calc(var(--u) * 5) 0 var(--c-teal-d, var(--c-deep)); }
    .mic-i { width: calc(var(--u) * 40); height: calc(var(--u) * 40); fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .how .mic-i { width: calc(var(--u) * 20); height: calc(var(--u) * 20); }
    .rec .mic { background: #c4553f; box-shadow: 0 calc(var(--u) * 5) 0 #96382a; animation: beat 1.2s ease-in-out infinite; }
    .mic > i { width: calc(var(--u) * 28); height: calc(var(--u) * 28); border-radius: calc(var(--u) * 6); background: #fff; }
    .cta.rec { background: #c4553f; }
    @keyframes beat { 50% { transform: scale(1.06); } }
    /* Role-Play: the people, and their lines as speech bubbles. */
    .people { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: calc(var(--u) * 10); }
    .people button { display: grid; justify-items: center; gap: calc(var(--u) * 6); padding: calc(var(--u) * 12) calc(var(--u) * 6); border-radius: calc(var(--u) * 18); border: 2px solid var(--c-soft, var(--line)); background: #fff; font: 700 calc(var(--u) * 18) / 1.2 var(--c-title); color: var(--c-deep); overflow-wrap: anywhere; }
    .people .on { background: var(--c-sun); border-color: var(--c-deep); }
    .people i, .line i { flex: none; display: grid; place-items: center; border-radius: 50%; font-style: normal; font-weight: 700; font-family: var(--c-title); color: #fff; background: #1f6f8f; }
    .people i { width: calc(var(--u) * 62); height: calc(var(--u) * 62); font-size: calc(var(--u) * 30); }
    .line i { width: calc(var(--u) * 32); height: calc(var(--u) * 32); font-size: calc(var(--u) * 16); }
    :is(.people, .line) i[data-p='1'] { background: #a8481f; }
    :is(.people, .line) i[data-p='2'] { background: #6b4a9c; }
    :is(.people, .line) i[data-p='3'] { background: #2f7a3d; }
    .line.now > span { border-color: var(--c-deep); box-shadow: 0 0 0 calc(var(--u) * 3) color-mix(in srgb, var(--c-sun) 80%, transparent); }
    .foot.two { display: grid; gap: calc(var(--u) * 8); }
    .ghost { min-height: calc(var(--u) * 44); background: #fff; color: var(--c-deep); border: 2px solid var(--c-teal); font-size: calc(var(--u) * 16); }
    @media (prefers-reduced-motion: reduce) { .rec .mic { animation: none; } }
  `],
})
export class ChildTasks implements OnInit {
  readonly block = input.required<SetBlock>();
  readonly english = input(false);
  /** The teacher publishes this page without sound: the note about it says so. */
  readonly noSound = input(false);
  /** Done before: it opens as the child left it. */
  readonly saved = input<OwnEntry[] | null>(null);
  readonly canBack = input(false);
  readonly back = output<void>();
  /** Done: how long it took, and what the child chose, rated, wrote or said. */
  readonly doneIn = output<{ seconds: number; own: OwnEntry[] }>();
  readonly finished = output<void>();

  readonly pickParts = pickParts;
  readonly isFrame = isFrame;
  readonly clock = clock;
  readonly STAR = 'M12 3.2l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6L3.3 9.6l6-.9z';
  readonly voice = new VoicePlayer();
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly opened = Date.now();

  readonly kind = computed(() => this.block().kind as TaskKind);
  readonly at = signal(0);
  readonly item = computed(() => this.block().items[this.at()] ?? { n: 1, prompt: '', answer: '' });
  /** The child's answer to each question, by its place. */
  readonly entries = signal<Record<number, OwnEntry>>({});
  readonly mine = computed(() => this.entries()[this.at()]);
  readonly done = signal(false);
  readonly rates = computed(() => rateWords(this.english()));
  readonly well = computed(() => saidWell(this.english()));

  // ---------- What the screen says ----------
  readonly place = computed(() => (this.block().items.length > 1 && ['checkin', 'typed'].includes(this.kind()) ? `${this.at() + 1}/${this.block().items.length}` : ''));
  readonly line = computed(() => {
    if (this.kind() !== 'role') return this.block().instruction;
    switch (this.step()) {
      case 'choose':
        return this.withVoice()
          ? this.tr('Choose one. The phone says the others.', 'Pumili ng isa. Sasabihin ng phone ang iba.')
          : this.tr('Choose one. Read what the others say.', 'Pumili ng isa. Basahin ang sinasabi ng iba.');
      case 'play': {
        const now = this.lines().at(-1);
        if (this.isMe(now?.who)) return this.tr('Your turn! Say it out loud.', 'Ikaw na! Sabihin nang malakas.');
        return now?.audioId ? this.tr('Listen…', 'Makinig…') : this.tr(`Read what ${this.nameOf(now?.who)} says.`, `Basahin ang sinasabi ni ${this.nameOf(now?.who)}.`);
      }
      case 'check':
        return this.done() ? '' : this.tr('How did it go?', 'Kumusta ang pagsasalita mo?');
      default:
        return this.block().instruction;
    }
  });
  readonly pose = computed<GuidePose>(() => {
    if (this.done()) return 'celebrate';
    if (this.take() === 'rec' || this.voice.playing()) return 'listen';
    if (this.kind() === 'checkin') return this.mine() ? 'cheer' : 'wave';
    return this.kind() === 'rating' || this.kind() === 'typed' ? 'think' : 'point';
  });
  /** On the sheet at the end. */
  readonly after = computed(() => {
    switch (this.kind()) {
      case 'rating':
        // AHA: "if the learner taps Not yet on a statement, suggest replaying the matching part of the lesson".
        return Object.values(this.entries()).some((e) => e.t === this.rates()[2])
          ? this.tr('It is okay. Go back to the part you cannot do yet, then try again.', 'Okay lang! Balikan ang bahaging hindi mo pa kaya, saka subukan ulit.')
          : this.tr('You know a lot already!', 'Marami ka nang kaya!');
      case 'typed':
        return this.tr('Your teacher will read what you wrote.', 'Mababasa ni Teacher ang isinulat mo.');
      case 'speak':
        return this.tr('Say it again tomorrow. It gets easier every time!', 'Sabihin ulit bukas. Lalo itong dadali!');
      default:
        return this.tr('You spoke up. Well done!', 'Nagsalita ka nang malakas. Ang husay!');
    }
  });

  // ---------- The button ----------
  readonly last = computed(() => this.at() === this.block().items.length - 1);
  readonly writing = computed(() => this.kind() === 'typed' && !this.mine() && !this.aloud());
  /** After a recording, or at the end of a Role-Play: "I said it clearly", or try again. */
  readonly checking = computed(() => !this.done() && (this.take() === 'done' || (this.kind() === 'role' && this.step() === 'check')));
  readonly ready = computed(() => {
    switch (this.kind()) {
      case 'checkin':
        return !!this.mine();
      case 'rating':
        return this.open() < 0;
      case 'typed':
        return !this.writing() || wroteOwn(this.typed(), this.item().text);
      case 'role':
        return this.step() !== 'choose' || !!this.me();
      default:
        return true;
    }
  });
  readonly action = computed(() => {
    const on = this.tr('CONTINUE', 'TULOY'), end = this.tr('DONE!', 'TAPOS NA!');
    switch (this.kind()) {
      case 'rating':
        return end;
      case 'typed':
        return this.mine() ? (this.last() ? end : on) : this.aloud() ? this.recordWords() : this.tr('ANSWER', 'SAGUTIN');
      case 'speak':
        return this.recordWords();
      case 'role':
        return this.step() === 'choose' ? this.tr('START', 'SIMULAN') : this.step() === 'play' && this.isMe(this.lines().at(-1)?.who) ? this.tr('I SAID IT', 'NASABI KO NA') : on;
      default:
        return on;
    }
  });

  go(): void {
    switch (this.kind()) {
      case 'checkin':
        return this.last() ? this.leave() : this.goTo(this.at() + 1);
      case 'rating':
        return this.finish();
      case 'typed':
        if (this.mine()) return this.last() ? this.finish() : this.goTo(this.at() + 1);
        if (this.aloud()) return this.recordTap();
        this.keep(ownAnswer('typed', this.item(), this.typed()));
        return this.onward();
      case 'speak':
        return this.recordTap();
      case 'role':
        return this.roleGo();
    }
  }

  /** BALIK goes back inside the activity first: to the question before, or the step before of a Role-Play. */
  private readonly inside = computed(() => (this.kind() === 'role' ? this.step() !== 'listen' : this.kind() !== 'speak' && this.at() > 0));
  readonly goesBack = computed(() => this.inside() || this.canBack());

  goBack(): void {
    this.voice.stop();
    if (!this.inside()) return this.back.emit();
    if (this.kind() === 'role') this.step.set(this.step() === 'choose' ? 'listen' : 'choose');
    else this.goTo(this.at() - 1);
  }

  goTo(i: number): void {
    this.voice.stop();
    this.stopTake();
    this.at.set(i);
    this.start();
  }

  /** The sentence to complete is begun for the child. */
  private start(): void {
    this.aloud.set(false);
    this.typed.set(this.kind() === 'typed' ? frameStart(this.item().text) : '');
  }

  private keep(e: OwnEntry): void {
    this.entries.update((all) => ({ ...all, [this.at()]: e }));
  }

  /** An open question is answered: the teacher's sample answer shows first, if there is one. */
  private onward(): void {
    if (this.item().answer.trim()) return;
    if (this.last()) this.finish();
    else this.goTo(this.at() + 1);
  }

  private report(): void {
    const own = Object.keys(this.entries()).map(Number).sort((a, b) => a - b).map((k) => this.entries()[k]);
    this.doneIn.emit({ seconds: Math.round((Date.now() - this.opened) / 1000), own });
  }

  private finish(): void {
    this.voice.stop();
    this.done.set(true);
    this.report();
  }

  /** A Check-in has no sheet at the end: it is one tap on the way. */
  private leave(): void {
    this.voice.stop();
    this.report();
    this.finished.emit();
  }

  // ---------- Check-in and Self-Rating ----------
  readonly withFaces = computed(() => (this.item().cards ?? []).some((c) => pickParts(c).face));
  readonly sentence = computed(() => (this.mine() ? framed(this.item().text, this.mine()!.t) : ''));

  answer(card: string): void {
    this.keep(ownAnswer(this.kind(), this.item(), card));
  }

  /** The first statement without an answer; -1 when all have one. */
  readonly open = computed(() => this.block().items.findIndex((_, i) => !this.entries()[i]));

  rate(i: number, words: string): void {
    const was = this.entries()[i];
    this.entries.update((all) => ({ ...all, [i]: ownAnswer('rating', this.block().items[i], words) }));
    if (!was) this.show(`.rate[data-i="${this.open()}"]`);
  }

  /** Brings the next thing to do into view, when it is below the screen. */
  private show(selector: string): void {
    setTimeout(() => {
      const el = this.host.querySelector<HTMLElement>(selector);
      const body = this.host.querySelector<HTMLElement>('.body');
      if (!el || !body) return;
      const below = el.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom + 10;
      if (below > 0) body.scrollBy?.({ top: below, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }

  // ---------- Open-Ended: write it or say it ----------
  readonly typed = signal('');
  readonly aloud = signal(false);

  setAloud(on: boolean): void {
    this.stopTake();
    this.aloud.set(on);
  }

  // ---------- Recording oneself (shown only: the preview never uses the microphone) ----------
  readonly take = signal<'' | 'rec' | 'done'>('');
  readonly seconds = signal(0);
  readonly replaying = signal(false);
  private ticks?: ReturnType<typeof setInterval>;
  private replayEnd?: ReturnType<typeof setTimeout>;

  private recordWords(): string {
    return this.take() === 'rec' ? this.tr('STOP', 'IHINTO') : this.tr('RECORD', 'I-RECORD');
  }

  private recordTap(): void {
    this.voice.stop();
    if (this.take() === 'rec') {
      clearInterval(this.ticks);
      this.take.set('done');
      return;
    }
    this.seconds.set(0);
    this.take.set('rec');
    this.ticks = setInterval(() => this.seconds.update((n) => n + 1), 1000);
  }

  private stopTake(): void {
    clearInterval(this.ticks);
    clearTimeout(this.replayEnd);
    this.replaying.set(false);
    this.take.set('');
  }

  replay(): void {
    clearTimeout(this.replayEnd);
    this.replaying.set(!this.replaying());
    if (this.replaying()) this.replayEnd = setTimeout(() => this.replaying.set(false), Math.max(1, this.seconds()) * 1000);
  }

  /** "I said it clearly": the next level not said yet, or the end. */
  saidIt(): void {
    if (this.kind() === 'role') {
      this.keep(roleAnswer(this.me(), this.english()));
      return this.finish();
    }
    this.stopTake();
    this.keep(this.kind() === 'typed' ? saidAloud(this.item(), this.english()) : ownAnswer('speak', this.item(), this.well()));
    if (this.kind() === 'typed') return this.onward();
    const next = this.block().items.findIndex((_, i) => i > this.at() && !this.entries()[i]);
    if (next < 0) this.finish();
    else this.goTo(next);
  }

  again(): void {
    if (this.kind() === 'role') this.step.set('choose');
    else this.stopTake();
  }

  // ---------- Role-Play ----------
  readonly step = signal<RoleStep>('listen');
  readonly me = signal('');
  readonly people = computed(() => roles(this.block().items));
  readonly withVoice = computed(() => this.block().items.some((it) => it.audioId));
  /** A line has no recording: the child reads it. */
  readonly unheard = computed(() => this.block().items.some((it) => !it.audioId));
  /** The line being said, while the child hears or plays the conversation. */
  readonly lineAt = signal(-1);
  readonly lit = computed(() => (this.step() === 'play' || (this.step() === 'listen' && this.voice.playing()) ? this.lineAt() : -1));
  /** The lines on screen: all of them, or (while playing) up to the one being said. */
  readonly lines = computed(() => (this.step() === 'play' ? this.block().items.slice(0, this.lineAt() + 1) : this.block().items));

  isMe(who: string | undefined): boolean {
    return this.step() !== 'listen' && !!this.me() && who?.trim().toLowerCase() === this.me().toLowerCase();
  }

  /** The name as it is first written, however a later line types it. */
  nameOf(who: string | undefined): string {
    return this.people()[this.personOf(who)] ?? who ?? '';
  }

  personOf(who: string | undefined): number {
    return Math.max(0, this.people().findIndex((p) => p.toLowerCase() === who?.trim().toLowerCase()));
  }

  first(who: string | undefined): string {
    return [...(who?.trim() || '?')][0].toUpperCase();
  }

  /** The whole conversation, line after line. */
  async hearAll(): Promise<void> {
    if (this.voice.playing()) return this.voice.stop();
    for (const [i, it] of this.block().items.entries()) {
      if (!it.audioId) continue;
      this.lineAt.set(i);
      this.show(`.line[data-i="${i}"]`);
      if (!(await this.voice.play(it.audioId))) return;
    }
  }

  private roleGo(): void {
    this.voice.stop();
    if (this.step() === 'listen') return this.step.set('choose');
    if (this.step() === 'choose') {
      this.step.set('play');
      return this.sayLine(0);
    }
    this.sayLine(this.lineAt() + 1);
  }

  /** The next line: the phone says it and goes on by itself; the child's own line, or one without a voice, waits for a tap. */
  private sayLine(i: number): void {
    const it = this.block().items[i];
    if (!it) return this.step.set('check');
    this.lineAt.set(i);
    this.show(`.line[data-i="${i}"]`);
    if (it.audioId && !this.isMe(it.who)) void this.voice.play(it.audioId).then((whole) => whole && this.step() === 'play' && this.lineAt() === i && this.sayLine(i + 1));
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopTake());
  }

  ngOnInit(): void {
    const own = this.saved();
    const items = this.block().items;
    if (own?.length) {
      const all: Record<number, OwnEntry> = {};
      for (const e of own) {
        const i = this.kind() === 'role' ? 0 : items.findIndex((it, j) => !all[j] && askedOf(it) === e.q);
        if (i >= 0) all[i] = e;
      }
      this.entries.set(all);
      this.at.set(this.kind() === 'checkin' || this.kind() === 'typed' ? items.length - 1 : 0);
      // A Check-in can be changed on the way back; the others open as done.
      this.done.set(this.kind() !== 'checkin');
      return;
    }
    this.start();
  }

  tr(en: string, fil: string): string {
    return this.english() ? en : fil;
  }
}

import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { OwnEntry, SetBlock } from '../core/models';
import { Board, OwnKind, Stage, asParagraph, guideMove, isMainIdea, stagesOf, threeInARow, usedWords, wordTrouble } from '../core/own-words';
import { subjectIcon } from '../core/subjects';
import { kindInfo } from '../core/number-activities';
import { minutesLabel } from '../core/tarl-activities';
import { CHILD_STYLES } from './child-styles';
import { Guide } from './guide';
import { LetterKeys } from './letter-keys';
import { MediaImage } from './media-image';
import { VoicePlayer } from './voice-player';

/** Where the words of a mind map stand around the middle, in percent of the picture. */
const SPOTS: [number, number][] = [[20, 14], [80, 14], [20, 86], [80, 86], [15, 50], [85, 50], [50, 8], [50, 92]];

/**
 * AHA's activities in the child's own words, as the child does them on the phone (Plan 15; core/own-words.ts,
 * lib/screens/child_own.dart): storytelling, picture reading, the mind maps, story making and tic tac toe. One step
 * after another; nothing is marked wrong, and what the child wrote goes to the teacher with the lesson.
 */
@Component({
  selector: 'pl-child-own',
  imports: [Guide, LetterKeys, MediaImage, NgTemplateOutlet],
  template: `
    @let s = block();
    @let it = item();
    @let st = stage();
    <div class="body">
      <div class="head">
        <div>
          <p class="kicker">{{ s.title }}@if (minutes(); as m) { <span class="mins">{{ m }}</span> }</p>
          <p class="instr">{{ line() }}</p>
        </div>
        <pl-guide [pose]="done() ? 'celebrate' : st.do === 'talk' || st.do === 'text' ? 'listen' : st.do === 'read' ? 'cheer' : 'think'" [size]="54" height="calc(var(--u) * 54)" [hops]="false" />
      </div>
      @switch (st.do) {
        @case ('talk') {
          @if (it.text) {
            <div class="card story"><ng-container [ngTemplateOutlet]="hear" [ngTemplateOutletContext]="{ $implicit: tr('Teacher’s story', 'Kuwento ni Teacher') }" /><p>{{ it.text }}</p></div>
          } @else { <ng-container [ngTemplateOutlet]="hear" [ngTemplateOutletContext]="{ $implicit: tr('Listen', 'Pakinggan') }" /> }
          <p class="card ask">{{ it.prompt }}</p>
          @if (it.hint) { <p class="card hint">“{{ it.hint }}”</p> }
          <ul class="cues"><li><b>👀</b>{{ tr('Look', 'Tumingin') }}</li><li><b>👂</b>{{ tr('Listen', 'Makinig') }}</li><li><b>💬</b>{{ tr('Share', 'Magbahagi') }}</li></ul>
          <p class="home"><img [src]="icon('old-woman')" alt="" />{{ tr('Tell it to someone at home. They can record it for your teacher.', 'Ikuwento ito sa kasama mo sa bahay. Puwede nila itong i-record para kay Teacher.') }}</p>
        }
        @case ('game') {
          @if (alone() === null) {
            <p class="card ask">{{ tr('Who plays with you?', 'Sino ang kalaro mo?') }}</p>
            <div class="two-b">
              <button type="button" (click)="alone.set(false)"><img [src]="icon('old-woman')" alt="" />{{ tr('Someone at home', 'Kasama ko sa bahay') }}</button>
              <button type="button" (click)="alone.set(true)"><img src="guide/wave.webp" alt="" />{{ tr('The guide', 'Ang gabay') }}</button>
            </div>
          } @else {
            <div class="turns">
              @for (c of (it.cards ?? []).slice(0, 2); track $index; let p = $index) {
                <div [class.on]="turn() % 2 === p && !over()"><img [src]="p === 0 ? icon('girl') : alone() ? 'guide/point.webp' : icon('old-woman')" alt="" /><span>{{ p === 0 ? tr('You', 'Ikaw') : alone() ? tr('Guide', 'Gabay') : tr('Partner', 'Kasama mo') }}<b [class.b]="p === 1">{{ c }}</b></span></div>
              }
            </div>
            <ng-container [ngTemplateOutlet]="hear" [ngTemplateOutletContext]="{ $implicit: tr('Hear the sounds', 'Pakinggan ang mga tunog') }" />
            <div class="ttt">
              @for (v of game(); track $index; let i = $index) { <button type="button" [class.b]="v === 1" [class.win]="row()?.includes(i)" (click)="place(i)" [disabled]="v !== null || over() || (alone() && turn() % 2 === 1)" [attr.aria-label]="v === null ? tr('Box ', 'Kahon ') + (i + 1) : it.cards?.[v]">{{ v === null ? '' : it.cards?.[v] }}</button> }
            </div>
            @if (over()) { <p class="told">{{ row() ? tr('Three in a row! Well played, both of you.', 'Tatlong magkakasunod! Ang galing ninyo.') : tr('A tie! Well played, both of you.', 'Tabla! Ang galing ninyo.') }} <button type="button" class="link" (click)="restart()">{{ tr('Play again', 'Maglaro ulit') }}</button></p> }
          }
        }
        @case ('pick') {
          <p class="card ask">{{ it.prompt }}</p>
          <div class="picks">@for (c of it.cards ?? []; track c) { <button type="button" [class.on]="middle() === c" [attr.aria-pressed]="middle() === c" (click)="picked.set(c)">{{ c }}</button> }</div>
        }
        @case ('text') {
          <div class="card story big"><ng-container [ngTemplateOutlet]="hear" [ngTemplateOutletContext]="{ $implicit: tr('Listen', 'Pakinggan') }" /><p>{{ it.text }}</p></div>
        }
        @case ('main') {
          <p class="card ask">{{ it.prompt }}</p>
          <div class="card story small"><p>{{ it.text }}</p></div>
        }
        @case ('words') {
          @if (kind() === 'picture') {
            <ng-container [ngTemplateOutlet]="pic" />
            <div class="chips">@for (e of mine('word'); track $index) { <span>{{ e.t }}</span> }@for (n of left(st.n); track n) { <i></i> }</div>
          } @else if (kind() === 'tictac') {
            @if (done()) {
              @for (c of (it.cards ?? []).slice(0, 2); track $index; let p = $index) { <p class="card both"><b [class.b]="p === 1">{{ c }}</b>{{ wordOf(p) }}</p> }
            } @else { <p class="card letter">{{ st.has }}</p> }
          } @else { <ng-container [ngTemplateOutlet]="map" /> }
        }
        @case ('sentences') {
          @if (kind() === 'picture') { <div class="chips">@for (e of mine('word'); track $index) { <span>{{ e.t }}</span> }</div> } @else { <ng-container [ngTemplateOutlet]="map" /> }
          @for (e of mine('sentence'); track $index; let i = $index) { <p class="card sen"><b>{{ i + 1 }}</b><span>@for (w of marked(e.t); track $index) { <span [class.hit]="w.hit">{{ w.t }}</span>{{ ' ' }} }</span></p> }
        }
        @case ('turns') {
          <p class="say-b"><img src="guide/point.webp" alt="" /><span><small>Teacher</small>{{ it.text }}</span></p>
          @for (e of mine('sentence'); track $index) { <p class="say-b" [class.me]="!e.by"><img [src]="icon(e.by ? 'old-woman' : 'girl')" alt="" /><span><small>{{ e.by ? tr('Partner', 'Kasama mo') : tr('You', 'Ikaw') }}</small>{{ e.t }}</span></p> }
        }
        @case ('read') {
          @if (kind() === 'picture') { <ng-container [ngTemplateOutlet]="pic" /> }
          <p class="card final">{{ madeText() }}</p>
          <p class="home"><img [src]="icon('old-woman')" alt="" />{{ kind() === 'picture' ? tr('Tell the picture’s story to someone at home.', 'Ikuwento ang larawan sa kasama mo sa bahay.') : kind() === 'whatsnext' ? tr('Read it aloud. Then write it in your own words in your notebook.', 'Basahin nang malakas. Pagkatapos, isulat ito sa sarili mong salita sa kuwaderno.') : tr('Read it aloud to someone at home.', 'Basahin ito nang malakas sa kasama mo sa bahay.') }}</p>
        }
      }
    </div>
    @if (done()) {
      <div class="sheet" role="status">
        <strong>{{ tr('✓ Great job! You are done.', '✓ Magaling! Tapos ka na.') }}</strong>
        <span>{{ kind() === 'talk' ? tr('Your story is worth telling.', 'Ang ganda ng kuwento mo.') : tr('Your teacher will read what you wrote.', 'Mababasa ni Teacher ang isinulat mo.') }}</span>
        <button type="button" class="cta" (click)="finished.emit()">{{ tr('CONTINUE', 'TULOY') }}</button>
      </div>
    } @else {
      @if (writes() && !looking()) {
        <div class="write">
          @if (trouble() || note(); as t) { <p class="why" role="status">{{ t }}</p> }
          <p class="ans" [class.long]="typed().length > 18">{{ typed() }}<i class="caret"></i></p>
          <pl-letter-keys [text]="typed()" [sentence]="sentence()" [max]="st.do === 'words' || st.do === 'main' ? 40 : 120" [english]="english()" (changed)="write($event)" />
        </div>
      }
      <div class="foot">
        @if (canBack()) { <button type="button" class="back" (click)="back.emit()" aria-label="Balik"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg></button> }
        <button type="button" class="cta" (click)="looking() ? whole.set(false) : go()" [disabled]="!looking() && !ready()">{{ looking() ? tr('WRITE', 'ISULAT') : writes() ? tr('ADD', 'IDAGDAG') : lastStage() ? tr('DONE!', 'TAPOS NA!') : tr('CONTINUE', 'TULOY') }}</button>
      </div>
    }
    <ng-template #hear let-words>@if (item().audioId) { <button type="button" class="lis" [class.on]="voice.playing()" (click)="voice.toggle(item().audioId)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>{{ words }}</button> }</ng-template>
    <ng-template #pic>
      @if (pictureId(); as id) { <button type="button" class="pict" [class.whole]="whole()" (click)="whole.set(!whole())" [attr.aria-label]="whole() ? tr('Make the picture smaller', 'Paliitin ang larawan') : tr('Make the picture bigger', 'Palakihin ang larawan')"><pl-media-image [mediaId]="id" alt="" /><svg class="size" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="whole() ? 'M20 4l-6 6M14 5v5h5M4 20l6-6M10 19v-5H5' : 'M14 10l6-6M15 4h5v5M10 14l-6 6M9 20H4v-5'" /></svg></button> }
      @else { <p class="card nopic">{{ tr('The picture goes here.', 'Dito ang larawan.') }}</p> }
    </ng-template>
    <ng-template #map>
      <div class="map">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">@for (w of around(); track $index; let i = $index) { <line x1="50" y1="50" [attr.x2]="spots[i][0]" [attr.y2]="spots[i][1]" /> }</svg>
        <b [class.word]="middle().length > 2">{{ middle() }}</b>
        @for (w of around(); track $index; let i = $index) { <span [style.left.%]="spots[i][0]" [style.top.%]="spots[i][1]" [class.next]="!w">{{ w || '+' }}</span> }
      </div>
    </ng-template>
  `,
  styles: [CHILD_STYLES, `
    .hint { font: 700 calc(var(--u) * 19) / 1.3 var(--c-title); border-style: dashed; border-color: var(--c-teal); }
    .story.small { max-height: calc(var(--u) * 110); overflow-y: auto; padding-block: calc(var(--u) * 6); }
    .story.small p { font-size: calc(var(--u) * 15); }
    .cues { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 7); }
    .cues li { display: grid; justify-items: center; padding: calc(var(--u) * 5) 0; border-radius: calc(var(--u) * 14); background: #fff; border: 2px solid var(--c-soft, var(--line)); font: 700 max(10px, calc(var(--u) * 12.5)) var(--font); color: var(--c-deep); }
    .cues b { font-size: calc(var(--u) * 23); line-height: 1.25; }
    .told { font: 700 calc(var(--u) * 16) / 1.3 var(--c-title); color: var(--c-deep); text-align: center; }
    .link { border: 0; background: none; color: var(--c-teal); font: inherit; text-decoration: underline; text-underline-offset: 3px; }

    /* Tic Tac Toe */
    .two-b { display: grid; grid-template-columns: 1fr 1fr; gap: calc(var(--u) * 10); }
    .two-b button { display: grid; justify-items: center; gap: calc(var(--u) * 6); padding: calc(var(--u) * 14) calc(var(--u) * 6); border-radius: calc(var(--u) * 18); border: 2px solid var(--c-teal); background: #fff; font: 700 calc(var(--u) * 16) / 1.2 var(--c-title); color: var(--c-deep); }
    .two-b img { height: calc(var(--u) * 58); }
    .turns { display: grid; grid-template-columns: 1fr 1fr; gap: calc(var(--u) * 8); }
    .turns div { display: flex; align-items: center; gap: calc(var(--u) * 8); padding: calc(var(--u) * 4) calc(var(--u) * 9); border-radius: calc(var(--u) * 15); border: 2px solid var(--c-soft, var(--line)); background: #fff; }
    .turns .on { background: var(--c-sun); border-color: var(--c-teal); }
    .turns img { width: calc(var(--u) * 33); height: calc(var(--u) * 36); object-fit: contain; }
    .turns span { display: grid; font: 700 max(10px, calc(var(--u) * 12.5)) / 1.2 var(--font); color: var(--c-deep); }
    .turns b { font: 700 calc(var(--u) * 21) / 1.1 var(--c-title); color: var(--c-teal); }
    .turns b.b, .both b.b, .ttt .b { color: #c2571a; }
    .ttt { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 7); padding: 0 calc(var(--u) * 22); }
    .ttt button { height: calc(var(--u) * 80); border-radius: calc(var(--u) * 15); border: 3px solid var(--c-soft, var(--line)); background: #fff; font: 700 calc(var(--u) * 40) / 1 var(--c-title); color: var(--c-teal); }
    .ttt .win { background: var(--c-sun); border-color: var(--c-deep); }

    .picks { display: grid; gap: calc(var(--u) * 9); }
    .picks button { min-height: calc(var(--u) * 56); border-radius: calc(var(--u) * 17); border: 2px solid var(--c-soft, var(--line)); background: #fff; box-shadow: 0 4px 0 var(--c-soft, var(--line)); font: 700 calc(var(--u) * 25) var(--c-title); color: var(--ink); }
    .picks .on { background: var(--c-sun); border-color: var(--c-deep); }
    .both { display: flex; align-items: center; gap: calc(var(--u) * 10); font: 700 calc(var(--u) * 25) / 1.2 var(--c-title); }
    .both b { width: calc(var(--u) * 92); text-align: center; font: 700 calc(var(--u) * 46) / 1.15 var(--c-title); color: var(--c-teal); }
    .letter { text-align: center; font: 700 calc(var(--u) * 64) / 1.2 var(--c-title); color: var(--c-teal); }

    /* The mind map: the middle, and the words around it. */
    .map { position: relative; height: calc(var(--u) * 158); flex: none; }
    .map svg { position: absolute; inset: 0; width: 100%; height: 100%; }
    .map line { stroke: color-mix(in srgb, var(--c-teal) 50%, #fff); stroke-width: 3; vector-effect: non-scaling-stroke; }
    .map > b { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); min-width: calc(var(--u) * 66); height: calc(var(--u) * 62); padding: 0 calc(var(--u) * 12); box-sizing: border-box; border-radius: 999px; display: grid; place-items: center; background: var(--c-sun); border: 3.5px solid var(--c-deep); font: 700 calc(var(--u) * 33) / 1 var(--c-title); color: var(--c-deep); }
    .map > b.word { font-size: calc(var(--u) * 20); }
    .map > span { position: absolute; transform: translate(-50%, -50%); max-width: 36%; padding: calc(var(--u) * 2) calc(var(--u) * 11) calc(var(--u) * 4); border-radius: 999px; background: #fff; border: 2px solid color-mix(in srgb, var(--c-teal) 45%, #fff); font: 700 calc(var(--u) * 16) / 1.3 var(--c-title); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .map > .next { border-style: dashed; background: var(--c-sun); color: var(--c-deep); min-width: calc(var(--u) * 44); text-align: center; }
    .chips { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 6); }
    .chips span { padding: calc(var(--u) * 2) calc(var(--u) * 11) calc(var(--u) * 4); border-radius: 999px; background: #fff; border: 2px solid color-mix(in srgb, var(--c-teal) 45%, #fff); font: 700 calc(var(--u) * 16) / 1.3 var(--c-title); color: var(--ink); }
    .chips i { width: calc(var(--u) * 52); height: calc(var(--u) * 28); border-radius: 999px; border: 2px dashed color-mix(in srgb, var(--c-teal) 45%, #fff); }
    .pict { position: relative; display: block; width: 100%; height: calc(var(--u) * 138); padding: 0; border: 3px solid #fff; border-radius: calc(var(--u) * 15); overflow: hidden; background: #fff; flex: none; }
    .pict.whole { height: calc(var(--u) * 250); }
    .pict pl-media-image { display: block; width: 100%; height: 100%; }
    .pict ::ng-deep img { width: 100%; height: 100%; object-fit: cover; }
    .pict.whole ::ng-deep img { object-fit: contain; }
    .pict .size { position: absolute; right: calc(var(--u) * 6); bottom: calc(var(--u) * 6); width: calc(var(--u) * 30); height: calc(var(--u) * 30); padding: calc(var(--u) * 7); box-sizing: border-box; border-radius: 50%; border: 2px solid var(--c-teal); background: #fff; fill: none; stroke: var(--c-deep); stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
    .nopic { display: grid; place-items: center; height: calc(var(--u) * 110); border-style: dashed; color: var(--muted); font: 700 max(10px, calc(var(--u) * 14)) var(--font); }
    .sen { display: flex; gap: calc(var(--u) * 9); align-items: baseline; padding: calc(var(--u) * 5) calc(var(--u) * 11); font: 700 calc(var(--u) * 16) / 1.3 var(--c-title); }
    .sen b { color: var(--c-teal); }
    .hit { background: var(--c-sun); border-radius: 5px; padding: 0 2px; }

  `],
})
export class ChildOwn implements OnInit {
  readonly block = input.required<SetBlock>();
  readonly english = input(false);
  readonly timed = input(false);
  /** The page's picture (Picture Reading). */
  readonly pictureId = input<string | undefined>(undefined);
  /** Done before: it opens as done, with what the child wrote. */
  readonly saved = input<OwnEntry[] | null>(null);
  readonly canBack = input(false);
  readonly back = output<void>();
  /** TAPOS NA!: how long it took, and what the child wrote. */
  readonly doneIn = output<{ seconds: number; own: OwnEntry[] }>();
  readonly finished = output<void>();

  readonly icon = subjectIcon;
  readonly spots = SPOTS;
  readonly at = signal(0);
  readonly stageAt = signal(0);
  readonly entries = signal<OwnEntry[]>([]);
  readonly typed = signal('');
  readonly trouble = signal('');
  readonly note = signal('');
  readonly picked = signal<string | null>(null);
  readonly whole = signal(false);
  /** The picture is enlarged to look at: the letters step aside until the child writes again. */
  readonly looking = computed(() => this.whole() && this.writes());
  readonly done = signal(false);
  readonly voice = new VoicePlayer();
  private before: OwnEntry[] = [];
  private readonly opened = Date.now();

  readonly kind = computed(() => this.block().kind as OwnKind);
  readonly item = computed(() => this.block().items[this.at()]);
  readonly stages = computed(() => stagesOf(this.kind(), this.item()));
  readonly stage = computed<Stage>(() => this.stages()[this.stageAt()]);
  readonly lastStage = computed(() => this.stageAt() === this.stages().length - 1 && this.at() === this.block().items.length - 1);
  readonly writes = computed(() => ['main', 'words', 'sentences', 'turns'].includes(this.stage().do));
  readonly minutes = computed(() => {
    const m = kindInfo(this.kind()).minutes;
    return m && !this.timed() ? minutesLabel(m) : '';
  });
  readonly ready = computed(() => (this.writes() ? !!this.typed().trim() : this.stage().do === 'game' ? this.over() : this.stage().do === 'pick' ? !!this.picked() : true));

  /** The middle of the mind map: the letter, the word chosen, or the text's main idea (the teacher's, when there is one). */
  readonly middle = computed(() => {
    const it = this.item();
    return this.kind() === 'paragraph' ? it.answer.trim() || (this.entries().find((e) => e.k === 'main')?.t ?? '') : (this.picked() ?? it.cards?.[0] ?? '');
  });

  mine(k: OwnEntry['k']): OwnEntry[] {
    return this.entries().filter((e) => e.k === k);
  }

  /** The words around the middle, and the places still empty. */
  readonly around = computed(() => {
    const words = this.entries().filter((e) => e.k === 'word').map((e) => e.t);
    const st = this.stages().find((s) => s.do === 'words');
    return [...words, ...Array(Math.max(0, (st?.do === 'words' ? st.n : 0) - words.length)).fill('')].slice(0, SPOTS.length) as string[];
  });

  /** Tic Tac Toe, once it is done: the child's word for each of the two letters. */
  wordOf(p: number): string {
    const words = this.mine('word');
    return words.slice(-2)[p]?.t ?? '';
  }

  left(n: number): number[] {
    return Array.from({ length: Math.max(0, n - this.mine('word').length) }, (_, i) => i);
  }

  marked(sentence: string): { t: string; hit: boolean }[] {
    const hits = usedWords(sentence, this.mine('word').map((e) => e.t));
    return sentence.split(/\s+/).map((t, i) => ({ t, hit: hits[i] }));
  }

  /** What was made, to read aloud: the whole story, the paragraph, or the sentence about the picture. */
  readonly madeText = computed(() => {
    const own = this.mine('sentence').map((e) => e.t);
    if (this.kind() === 'whatsnext') return asParagraph([this.item().text ?? '', ...own]);
    return own.length ? asParagraph(own) : this.mine('word').map((e) => e.t).join(' · ');
  });

  /** What to do now, in one line. */
  readonly line = computed(() => {
    const s = this.stage();
    if (this.done() && this.writes()) return '';
    const n = this.entries().filter((e) => e.k === (s.do === 'words' ? 'word' : 'sentence')).length + 1;
    const of = 'n' in s && s.n > 1 ? ` (${Math.min(n, s.n)}/${s.n})` : '';
    switch (s.do) {
      case 'words':
        if (s.starts) return this.tr(`Write a word that starts with ${s.starts}.`, `Isulat ang salitang nagsisimula sa ${s.starts}.`) + of;
        if (s.has) return this.tr(`Write a word with ${s.has} in it.`, `Sumulat ng salitang may ${s.has}.`);
        return this.kind() === 'picture' ? this.item().prompt + of : this.tr(`What goes with “${this.middle()}”? Ask someone at home too.`, `Ano ang kaugnay ng “${this.middle()}”? Magtanong din sa kasama mo.`) + of;
      case 'sentences':
        return this.tr('Write a sentence with one of the words.', 'Gumawa ng pangungusap gamit ang isa sa mga salita.') + of;
      case 'turns':
        return (n % 2 ? this.tr('Your turn! What happens next?', 'Ikaw na! Ano ang susunod?') : this.tr('Your partner’s turn. What happens next?', 'Kasama mo naman. Ano ang susunod?')) + of;
      case 'main':
        return this.tr('Look at the text again.', 'Tingnan muli ang binasa mo.');
      case 'read':
        return this.kind() === 'picture' ? this.tr('Now tell the story!', 'Ngayon, ikuwento mo!') : this.tr('Read what you made!', 'Basahin ang ginawa mo!');
      default:
        return this.block().instruction;
    }
  });

  write(text: string): void {
    this.trouble.set('');
    this.note.set('');
    this.typed.set(text);
  }

  sentence(): boolean {
    return this.stage().do === 'sentences' || this.stage().do === 'turns';
  }

  /** The button: adds what was written, or goes on to the next step. */
  go(): void {
    const s = this.stage();
    if (!this.writes()) return this.forward();
    const t = this.typed().trim();
    const why = wordTrouble(s, t, this.mine('word'), this.english());
    if (why) return this.trouble.set(why);
    const k = s.do === 'main' ? 'main' : s.do === 'words' ? 'word' : 'sentence';
    const family = s.do === 'turns' && this.mine('sentence').length % 2 === 1;
    this.entries.update((e) => [...e, { t, k, ...(family ? { by: 'family' as const } : {}) }]);
    this.typed.set('');
    if (s.do === 'main') {
      if (this.item().answer.trim() && !isMainIdea(this.item(), t)) this.note.set(this.tr(`Good thinking! The text is about “${this.item().answer.trim()}”.`, `Magandang isip! Ang teksto ay tungkol sa “${this.item().answer.trim()}”.`));
      return this.forward(true);
    }
    const n = 'n' in s ? s.n : 1;
    const made = s.do === 'words' ? (s.has ? 1 : this.mine('word').length) : this.mine('sentence').length;
    if (made >= n) this.forward();
  }

  private forward(keepNote = false): void {
    this.voice.stop();
    if (!keepNote) this.note.set('');
    this.trouble.set('');
    this.whole.set(false);
    if (this.stageAt() < this.stages().length - 1) {
      this.stageAt.update((n) => n + 1);
      return;
    }
    this.before = [...this.before, ...this.entries()];
    if (this.at() < this.block().items.length - 1) {
      this.entries.set([]);
      this.picked.set(null);
      this.restart();
      this.alone.set(null);
      this.stageAt.set(0);
      this.at.update((n) => n + 1);
      return;
    }
    this.done.set(true);
    this.doneIn.emit({ seconds: Math.round((Date.now() - this.opened) / 1000), own: this.before.slice(0, 40) });
  }

  // ---------- Tic Tac Toe ----------
  readonly alone = signal<boolean | null>(null);
  readonly game = signal<Board>(Array(9).fill(null) as Board);
  readonly turn = signal(0);
  readonly row = computed(() => threeInARow(this.game()));
  readonly over = computed(() => !!this.row() || this.game().every((v) => v !== null));
  private timer?: ReturnType<typeof setTimeout>;

  place(i: number): void {
    if (this.over() || this.game()[i] !== null) return;
    const who = (this.turn() % 2) as 0 | 1;
    this.game.update((b) => b.map((v, k) => (k === i ? who : v)) as Board);
    this.turn.update((n) => n + 1);
    if (this.alone() && who === 0 && !this.over()) this.timer = setTimeout(() => this.place(guideMove(this.game(), this.turn())), 900);
  }

  restart(): void {
    clearTimeout(this.timer);
    this.game.set(Array(9).fill(null) as Board);
    this.turn.set(0);
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  ngOnInit(): void {
    const own = this.saved();
    if (!own) return;
    // Back to an activity that is done: its last step, with what the child wrote.
    this.at.set(this.block().items.length - 1);
    this.stageAt.set(this.stages().length - 1);
    this.entries.set(own);
    this.done.set(true);
  }

  tr(en: string, fil: string): string {
    return this.english() ? en : fil;
  }
}

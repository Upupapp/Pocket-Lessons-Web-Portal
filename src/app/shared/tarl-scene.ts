import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, input, model, signal } from '@angular/core';
import { SetItem } from '../core/models';
import { subjectIcon } from '../core/subjects';
import { TarlKind, buildEnds, corrected, eachOf, expandCards, flashLetter, matStart, oralChart, sharedEnding, sumOf, sumPlaces, wrongWords } from '../core/tarl-activities';

/** What a mind map's bubble shows: a pair already found, the one being worked out, or one still to come. */
interface Bubble {
  x: number;
  y: number;
  text: string;
  state: 'done' | 'now' | 'later';
}

/** Where up to six pairs stand around the number in the middle (the picture is 300 wide and 132 high). */
const PLACES: [number, number][] = [[58, 22], [242, 22], [58, 110], [242, 110], [44, 66], [256, 66]];

/**
 * The picture of one question of a TaRL activity (Plan 12; core/tarl-activities.ts), as on the phone
 * (lib/screens/child_tarl.dart): the number chart, the claps and snaps, the number and play money cards, the sticks
 * and the money added or taken away, the oral chart, the mind map, the groups of sticks, the syllable chart, the nine flash cards, the rhyming word, the first and last letters, and the
 * sentence with a wrong word. Where the child answers on the picture itself, `value` is what they have answered so far.
 */
@Component({
  selector: 'pl-tarl-scene',
  template: `
    @let it = item();
    @switch (kind()) {
      @case ('chart') {
        <p class="card words">@for (l of lines(it.prompt); track $index) { <span [class.en]="$index > 0">{{ l }}</span> }</p>
        <div class="nchart" role="group" [attr.aria-label]="tr('Number chart, 1 to 100', 'Number chart, 1 hanggang 100')">
          @for (n of hundred; track n) {
            <button type="button" [class.sel]="value() === '' + n" [attr.aria-pressed]="value() === '' + n" (click)="value.set('' + n)" [disabled]="off()">{{ n }}</button>
          }
        </div>
      }
      @case ('clap') {
        <div class="card beats">
          <span class="hand" [class.now]="beat() === 'clap'"><img [src]="icon('clapping-hands')" alt="" /><b>10</b><small>{{ tr('clap', 'palakpak') }}</small></span>
          <button type="button" class="listen" [class.on]="playing()" (click)="play()" [disabled]="playing()" [attr.aria-label]="tr('Play the claps and snaps', 'Pakinggan ang palakpak at pitik')">
            <svg viewBox="0 0 24 24" aria-hidden="true">@if (heard()) { <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4.5v4h4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /> } @else { <path d="M8 5.5v13l11-6.5z" fill="currentColor" /> }</svg>
            <span>{{ heard() ? tr('AGAIN', 'ULITIN') : tr('PLAY', 'SIMULAN') }}</span>
          </button>
          <span class="hand" [class.now]="beat() === 'snap'"><img [src]="icon('snapping-fingers')" alt="" /><b>1</b><small>{{ tr('snap', 'pitik') }}</small></span>
        </div>
        @if (locked()) { <p class="told">{{ it.prompt }}</p> }
      }
      @case ('expand') {
        <p class="card bignum">{{ it.prompt }}</p>
        <div class="slot sum">
          @for (i of chosen(); track i; let first = $first) {
            @if (!first) { <i class="plus">+</i> }
            <button type="button" class="ncard in" (click)="unpick($index)" [disabled]="off()">{{ cards()[i] }}</button>
          } @empty { <span class="ask-here">{{ tr('Tap the cards below', 'Pindutin ang mga card sa ibaba') }}</span> }
        </div>
        <div class="bank">
          @for (c of cards(); track $index; let i = $index) {
            <button type="button" class="ncard" [class.used]="chosen().includes(i)" (click)="pickCard(i)" [disabled]="off() || chosen().includes(i)">{{ c }}</button>
          }
        </div>
      }
      @case ('money') {
        <p class="card bignum">{{ it.prompt }}</p>
        <div class="frame">
          @for (p of money; track p.v; let k = $index) {
            <div class="place">
              <span class="lab">{{ tr(p.en, p.fil) }}</span>
              <div class="cash">@for (x of range(put()[k]); track x) { <i [class]="'m' + p.v">{{ p.v }}</i> }</div>
              <b class="count">{{ put()[k] }}</b>
              <button type="button" class="more" (click)="pay(k, 1)" [disabled]="off() || put()[k] >= 9" [attr.aria-label]="tr('Add ' + p.v + ' pesos', 'Maglagay ng ' + p.v + ' piso')">₱{{ p.v }}</button>
              <button type="button" class="less" (click)="pay(k, -1)" [disabled]="off() || !put()[k]" [attr.aria-label]="tr('Take back ' + p.v + ' pesos', 'Bawasan ng ' + p.v + ' piso')">−</button>
            </div>
          }
        </div>
      }
      @case ('nine') {
        <p class="card story">{{ it.prompt }}</p>
        <!-- Taking away: a tap takes a stick out. Adding: a tap puts one of the new sticks in. -->
        <div class="nine-st" role="group" [attr.aria-label]="tr('Sticks', 'Mga patpat')">
          @for (n of range(it.op === 'take' ? 9 : 9 + (it.take ?? 0)); track n) {
            <button type="button" [class.out]="stickOut(n)" [class.new]="n >= 9" (click)="tapStick(n)" [disabled]="off() || (it.op !== 'take' && n < 9)" [attr.aria-label]="tr('Stick ' + (n + 1), 'Patpat ' + (n + 1))" [attr.aria-pressed]="chosen().includes(n)"><i></i></button>
          }
        </div>
        <p class="sum-line"><b>{{ sum(it) }}</b></p>
      }
      @case ('addsticks') { <ng-container [ngTemplateOutlet]="mat" /> }
      @case ('addmoney') { <ng-container [ngTemplateOutlet]="mat" /> }
      @case ('oral') {
        @let ch = chart();
        <table class="oral" [attr.aria-label]="it.prompt">
          <thead><tr><th class="op">{{ it.op === 'take' ? '−' : '+' }}</th>@for (c of ch.cols; track c) { <th [class.hit]="c === it.take">{{ c }}</th> }</tr></thead>
          <tbody>
            @for (r of ch.rows; track r; let y = $index) {
              <tr>
                <th [class.hit]="r === it.total">{{ r }}</th>
                @for (c of ch.cols; track c; let x = $index) {
                  <td [class]="ch.cells[y][x]">{{ ch.cells[y][x] === 'done' ? ch.answers[y][x] : ch.cells[y][x] === 'now' ? (locked() ? it.answer : typed() || '?') : '' }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
        <p class="sum-line"><b>{{ it.prompt }}</b></p>
      }
      @case ('mindmap') {
        <svg class="map" viewBox="0 0 300 132" role="img" [attr.aria-label]="it.prompt">
          @for (b of bubbles(); track $index) { <line x1="150" y1="66" [attr.x2]="b.x" [attr.y2]="b.y" /> }
          <circle class="mid" cx="150" cy="66" r="31" />
          <text class="mid-n" x="150" y="77" text-anchor="middle">{{ it.total }}</text>
          @for (b of bubbles(); track $index) {
            <g [class]="b.state">
              <rect [attr.x]="b.x - 42" [attr.y]="b.y - 16" width="84" height="32" rx="16" />
              <text [attr.x]="b.x" [attr.y]="b.y + 6" text-anchor="middle">{{ b.text }}</text>
            </g>
          }
        </svg>
      }
      @case ('times') {
        <div class="groups" [class.wide]="(it.groups ?? 0) > 3">
          @for (g of range(it.groups ?? 0); track g) {
            <button type="button" class="grp" [class.on]="counted().includes(g)" (click)="countGroup(g)" [disabled]="off()" [attr.aria-label]="tr('Group ' + (g + 1), 'Grupo ' + (g + 1))">
              <span class="st">@for (s of range(each()); track s) { <i></i> }</span>
              @if (counted().includes(g)) { <b>{{ (counted().indexOf(g) + 1) * each() }}</b> }
            </button>
          }
        </div>
        <p class="sum-line"><span>{{ tr(it.groups + ' groups of ' + each(), it.groups + ' grupo na tig-' + each()) }}</span><b>{{ it.prompt }}</b></p>
      }
      @case ('syllables') {
        <p class="card bigword">{{ it.prompt }}</p>
        <div class="slot syl">
          @for (i of chosen(); track $index) { <button type="button" class="ncard in" (click)="unpick($index)" [disabled]="off()">{{ cards()[i] }}</button> }
          @for (b of range(syllables() - chosen().length); track b) { <i class="blank"></i> }
        </div>
        <div class="schart" role="group" [attr.aria-label]="tr('Syllable chart', 'Tsart ng pantig')">
          @for (c of cards(); track $index; let i = $index) {
            <button type="button" [class.sel]="chosen().includes(i)" (click)="pickCard(i)" [disabled]="off() || chosen().length >= 8">{{ c }}</button>
          }
        </div>
      }
      @case ('flip') {
        <p class="card find"><span>{{ tr('Find', 'Hanapin') }}</span><b>{{ it.prompt }}</b></p>
        <div class="nine">
          @for (c of cards(); track $index; let i = $index) {
            <button type="button" class="fc" [class.open]="open() === i" (click)="turn(i)" [disabled]="off()" [attr.aria-label]="open() === i ? c : tr('Card ' + (i + 1), 'Card ' + (i + 1))">
              <span class="in"><span class="back" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" /></svg></span><span class="face" aria-hidden="true">{{ flash(c) }}</span></span>
            </button>
          }
        </div>
      }
      @case ('rhyme') {
        <p class="card bigword">{{ it.prompt.slice(0, it.prompt.length - ending().length) }}<mark>{{ ending() }}</mark></p>
      }
      @case ('build') {
        <p class="card ends" [attr.aria-label]="it.prompt"><b [class.none]="!ends().first">{{ ends().first || '?' }}</b><i></i><b [class.none]="!ends().last">{{ ends().last || '?' }}</b></p>
      }
      @case ('correct') {
        @if (fixed()) {
          <p class="card sentence done">{{ fixed() }}</p>
        } @else {
          <p class="card sentence">@for (w of words(); track $index; let i = $index) { <button type="button" [class.sel]="tapped() === i" [attr.aria-pressed]="tapped() === i" (click)="tapWord(i)" [disabled]="off()">{{ w }}</button> }</p>
        }
        @if (tapped() !== null || !hasWrong() || locked()) {
          <p class="told">{{ tr('Which word is right?', 'Alin ang tamang salita?') }}</p>
          <div class="three">
            @for (o of it.choices ?? []; track $index; let i = $index) {
              <button type="button" [class.sel]="choice() === i" [attr.aria-pressed]="choice() === i" (click)="chooseWord(i)" [disabled]="off()">{{ o }}</button>
            }
          </div>
        }
      }
    }
    <!-- Bundles and sticks, or play money, in their places. Adding: ten of a place change for one of the next. Taking
         away: a tap takes one out, and one opens into ten of the place after it. The child types the answer. -->
    <ng-template #mat>
      @let mi = item();
      <p class="card story">{{ mi.prompt }}</p>
      <div class="mat" [class.cash3]="kind() === 'addmoney'">
        @for (p of mats(); track p.v; let k = $index) {
          <div class="mcol">
            <span class="lab">{{ placeName(p.v) }}</span>
            <button type="button" class="pile" [class.tapped]="mi.op === 'take'" (click)="takeOut(k)" [disabled]="off() || mi.op !== 'take' || !canTake(k)" [attr.aria-label]="p.count + ' × ' + p.v + (mi.op === 'take' ? tr(', tap to take one away', ', pindutin para mag-alis ng isa') : '')">
              @for (x of range(p.count); track x) { <i [class]="(kind() === 'addmoney' ? 'm' + p.v : p.v === 10 ? 'bun' : 'stk') + (x >= p.first ? ' b' : '')"></i> }
            </button>
            @if (changeLabel(k); as cl) { <button type="button" class="swap" (click)="change(k)" [disabled]="off() || !canChange(k)">{{ cl }}</button> } @else { <span class="swap none"></span> }
          </div>
        }
      </div>
      <p class="sum-line"><b>{{ sum(mi) }}</b>@if (mi.op === 'take') { <span>{{ tr('Taken away: ', 'Inalis: ') }}{{ kind() === 'addmoney' ? '₱' : '' }}{{ gone() }}</span> }</p>
    </ng-template>
  `,
  imports: [NgTemplateOutlet],
  styles: `
    :host { display: flex; flex-direction: column; gap: calc(var(--u) * 10); }
    p { margin: 0; }
    button { font-family: var(--c-title); }
    .card { padding: calc(var(--u) * 10) calc(var(--u) * 14); border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-soft, var(--line)); text-align: center; color: var(--ink); }
    .told { font: 700 calc(var(--u) * 18) / 1.3 var(--c-title); color: var(--c-deep); text-align: center; }
    .bignum { font: 700 calc(var(--u) * 46) / 1.1 var(--c-title); }
    .bigword { font: 700 calc(var(--u) * 40) / 1.15 var(--c-title); overflow-wrap: anywhere; }
    .bigword mark { background: none; color: var(--c-deep); box-shadow: inset 0 calc(var(--u) * -10) 0 var(--c-sun); }
    .slot { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: calc(var(--u) * 6); min-height: calc(var(--u) * 60); padding: calc(var(--u) * 7) calc(var(--u) * 10); border-radius: calc(var(--u) * 16); border: 2px dashed var(--c-teal); background: #fff; }
    .slot .ask-here { font: 700 max(10px, calc(var(--u) * 14)) var(--font); color: var(--c-deep); opacity: .8; }
    .slot .plus { font: 700 calc(var(--u) * 24) var(--c-title); font-style: normal; color: var(--c-deep); }
    .ncard { min-width: calc(var(--u) * 56); min-height: calc(var(--u) * 46); padding: 0 calc(var(--u) * 10); border-radius: calc(var(--u) * 12); border: 2px solid var(--c-soft, var(--line)); background: #fff; box-shadow: 0 4px 0 var(--c-soft, var(--line)); font-size: calc(var(--u) * 25); font-weight: 700; color: var(--ink); cursor: pointer; }
    .ncard.in { background: var(--c-sun); border-color: var(--c-teal); box-shadow: none; }
    .ncard.used { opacity: .3; }
    .bank { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--u) * 10) calc(var(--u) * 8); }

    /* Number Chart Reading: 1 to 100, ten in a row, as on AHA's chart. */
    .words { display: grid; }
    .words span { font: 700 calc(var(--u) * 27) / 1.2 var(--c-title); color: #6e4b00; }
    .words span.en { font: 400 calc(var(--u) * 19) / 1.3 var(--c-title); color: var(--ink); }
    .nchart { display: grid; grid-template-columns: repeat(10, 1fr); gap: calc(var(--u) * 2.5); padding: calc(var(--u) * 5); border-radius: calc(var(--u) * 14); background: #fff; border: 2px solid var(--c-soft, var(--line)); }
    .nchart button { height: calc(var(--u) * 28.5); padding: 0; border: 0; border-radius: calc(var(--u) * 7); background: var(--c-tint, #f3f8f5); font-size: calc(var(--u) * 14.5); font-weight: 700; color: var(--ink); cursor: pointer; }
    .nchart button:nth-child(10n) { background: color-mix(in srgb, var(--c-teal) 18%, #fff); }
    .nchart button.sel { background: var(--c-sun); box-shadow: 0 0 0 2px var(--c-deep); }

    /* Clap & Snap: the hand that sounds lifts and lights up. */
    .beats { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: calc(var(--u) * 8); padding: calc(var(--u) * 6) calc(var(--u) * 8); }
    .hand { display: grid; justify-items: center; align-content: center; gap: 0; padding: calc(var(--u) * 4); border-radius: calc(var(--u) * 16); border: 3px solid transparent; }
    .hand img { width: calc(var(--u) * 52); height: calc(var(--u) * 52); object-fit: contain; }
    .hand b { font: 700 calc(var(--u) * 20) / 1 var(--c-title); color: var(--c-deep); }
    .hand small { font: 700 max(10px, calc(var(--u) * 12)) / 1.3 var(--font); color: var(--ink); }
    .hand.now { border-color: var(--c-deep); background: var(--c-sun); }
    .listen { display: grid; justify-items: center; gap: calc(var(--u) * 2); border: 0; background: none; color: var(--c-deep); cursor: pointer; }
    .listen svg { width: calc(var(--u) * 54); height: calc(var(--u) * 54); padding: calc(var(--u) * 12); border-radius: 50%; background: var(--c-sun); box-sizing: border-box; }
    .listen span { font: 700 max(10px, calc(var(--u) * 12)) var(--font); letter-spacing: .05em; }
    .listen:disabled { opacity: .6; cursor: default; }
    @media (prefers-reduced-motion: no-preference) { .hand img { transition: transform .12s ease-out; } .hand.now img { transform: translateY(calc(var(--u) * -5)) scale(1.14); } }

    /* Numbers with Play Money: the place value frame. */
    .frame { display: grid; grid-template-columns: repeat(3, 1fr); border-radius: calc(var(--u) * 20); background: #fff; border: 2px solid var(--c-soft, var(--line)); overflow: hidden; }
    .place { display: grid; justify-items: center; align-content: start; gap: calc(var(--u) * 5); padding: calc(var(--u) * 8) calc(var(--u) * 5) calc(var(--u) * 10); }
    .place + .place { border-left: 2px dashed color-mix(in srgb, var(--c-teal) 35%, #fff); }
    .place .lab { font: 700 max(10px, calc(var(--u) * 11)) / 1.6 var(--font); letter-spacing: .06em; color: #8a5a00; }
    .cash { display: grid; grid-template-columns: repeat(3, 1fr); align-content: start; gap: calc(var(--u) * 3); width: 100%; min-height: calc(var(--u) * 78); }
    .cash i { display: grid; place-items: center; height: calc(var(--u) * 24); border-radius: calc(var(--u) * 4); font: 700 max(8px, calc(var(--u) * 11.5)) var(--font); font-style: normal; color: #fff; }
    .cash .m100 { background: #7a5aa8; }
    .cash .m10 { background: #2f7d5b; }
    .cash .m1 { width: calc(var(--u) * 24); justify-self: center; border-radius: 50%; background: #b5782a; }
    .place .count { font: 700 calc(var(--u) * 26) / 1 var(--c-title); color: var(--c-deep); }
    .place .more, .place .less { width: 100%; min-height: calc(var(--u) * 44); padding: 0; border-radius: calc(var(--u) * 12); border: 2px solid var(--c-teal); background: var(--c-tint, #eef6f2); font-size: calc(var(--u) * 19); font-weight: 700; color: var(--c-deep); cursor: pointer; }
    .place .less { min-height: calc(var(--u) * 34); background: #fff; border-color: var(--c-soft, var(--line)); }
    .place button:disabled { opacity: .35; cursor: default; }

    /* Addition and subtraction: the story, then sticks or money to work it out with. */
    .story { font: 700 calc(var(--u) * 19) / 1.3 var(--c-title); padding-block: calc(var(--u) * 7); }
    .nine-st { display: grid; grid-template-columns: repeat(9, 1fr); gap: calc(var(--u) * 4) calc(var(--u) * 3); padding: calc(var(--u) * 6); border-radius: calc(var(--u) * 16); background: #fff; border: 2px solid var(--c-soft, var(--line)); }
    .nine-st button { height: calc(var(--u) * 46); padding: 0; border: 0; border-radius: calc(var(--u) * 8); background: none; display: grid; place-items: center; cursor: pointer; }
    .nine-st i { width: calc(var(--u) * 7); height: calc(var(--u) * 40); border-radius: calc(var(--u) * 3); background: linear-gradient(90deg, #e2ad66, #b97a2e); }
    .nine-st .new i { background: linear-gradient(90deg, #7cc0a4, #2f7d5b); }
    .nine-st .out i { background: none; border: 2px dashed #b09a78; box-sizing: border-box; }
    .mat { display: grid; grid-template-columns: repeat(2, 1fr); border-radius: calc(var(--u) * 16); background: #fff; border: 2px solid var(--c-soft, var(--line)); overflow: hidden; }
    .mat.cash3 { grid-template-columns: repeat(3, 1fr); }
    .mcol { display: grid; align-content: start; gap: calc(var(--u) * 3); padding: calc(var(--u) * 3) calc(var(--u) * 5) calc(var(--u) * 5); min-width: 0; }
    .mcol + .mcol { border-left: 2px dashed color-mix(in srgb, var(--c-teal) 35%, #fff); }
    .mcol .lab { text-align: center; font: 700 max(10px, calc(var(--u) * 11)) / 1.5 var(--font); letter-spacing: .04em; color: #8a5a00; white-space: nowrap; }
    .mat .pile { display: flex; flex-wrap: wrap; align-content: flex-start; justify-content: flex-start; gap: calc(var(--u) * 4) calc(var(--u) * 3); height: calc(var(--u) * 68); padding: calc(var(--u) * 3); border: 2px solid transparent; border-radius: calc(var(--u) * 10); background: none; }
    .mat .pile.tapped:not(:disabled) { border-color: var(--c-teal); background: var(--c-tint, #eef6f2); cursor: pointer; }
    .pile i { flex: none; box-sizing: border-box; }
    .pile .stk { width: calc(var(--u) * 5); height: calc(var(--u) * 26); margin-right: calc(var(--u) * 4); border-radius: calc(var(--u) * 2); background: linear-gradient(90deg, #e2ad66, #b97a2e); }
    .pile .stk:nth-child(5n) { margin-right: calc(var(--u) * 10); }
    .pile .stk:nth-child(10n) { margin-right: 0; }
    .pile .bun { width: calc(var(--u) * 22); height: calc(var(--u) * 26); border-radius: calc(var(--u) * 3); background: linear-gradient(180deg, transparent 42%, #c9503f 42% 58%, transparent 58%), repeating-linear-gradient(90deg, #b97a2e 0 calc(var(--u) * 1), #e2ad66 calc(var(--u) * 1) calc(var(--u) * 4)); }
    .pile .stk.b { background: linear-gradient(90deg, #7cc0a4, #2f7d5b); }
    .pile .bun.b { background: linear-gradient(180deg, transparent 42%, #c9503f 42% 58%, transparent 58%), repeating-linear-gradient(90deg, #2f7d5b 0 calc(var(--u) * 1), #7cc0a4 calc(var(--u) * 1) calc(var(--u) * 4)); }
    .pile .m100, .pile .m10, .pile .m1 { width: calc(var(--u) * 12); height: calc(var(--u) * 12); border-radius: calc(var(--u) * 2); border: 1px solid rgba(0, 0, 0, .25); }
    .pile .m1 { width: calc(var(--u) * 11); height: calc(var(--u) * 11); border-radius: 50%; margin-inline: calc(var(--u) * .5); }
    .pile .m100 { background: #7a5aa8; }
    .pile .m100.b { background: #bda6dc; }
    .pile .m10 { background: #2f7d5b; }
    .pile .m10.b { background: #8ccbb0; }
    .pile .m1 { background: #b5782a; }
    .pile .m1.b { background: #e9c07a; }
    .swap { min-height: calc(var(--u) * 34); padding: 0 calc(var(--u) * 2); border-radius: calc(var(--u) * 10); border: 2px solid var(--c-teal); background: #fff; font-size: calc(var(--u) * 13.5); font-weight: 700; color: var(--c-deep); cursor: pointer; white-space: nowrap; }
    .swap:disabled { opacity: .35; cursor: default; }
    .swap.none { visibility: hidden; }

    /* The oral chart: the first numbers down the side, what is added or taken away along the top. */
    .oral { width: 100%; border-collapse: separate; border-spacing: calc(var(--u) * 3); table-layout: fixed; }
    .oral th, .oral td { height: calc(var(--u) * 31); padding: 0; text-align: center; border-radius: calc(var(--u) * 8); font: 700 calc(var(--u) * 19) var(--c-title); color: var(--ink); }
    .oral th { background: color-mix(in srgb, var(--c-teal) 16%, #fff); }
    .oral th.hit { background: var(--c-deep); color: #fff; }
    .oral th.op { background: none; color: var(--c-deep); font-size: calc(var(--u) * 24); }
    .oral td { background: #fff; box-shadow: inset 0 0 0 2px var(--c-soft, var(--line)); }
    .oral td.done { background: color-mix(in srgb, var(--c-teal) 10%, #fff); }
    .oral td.now { background: var(--c-sun); box-shadow: inset 0 0 0 3px var(--c-deep); }
    .oral td.none { background: none; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c-teal) 14%, #fff); }

    /* The mind map: the number in the middle, its pairs around it. */
    .map { width: 100%; display: block; }
    .map line { stroke: color-mix(in srgb, var(--c-teal) 55%, #fff); stroke-width: 3; stroke-linecap: round; }
    .map .mid { fill: var(--c-sun); stroke: var(--c-deep); stroke-width: 3; }
    .map text { font: 700 18px var(--c-title); fill: var(--ink); }
    .map .mid-n { font-size: 30px; fill: var(--c-deep); }
    .map rect { fill: #fff; stroke: color-mix(in srgb, var(--c-teal) 35%, #fff); stroke-width: 2; }
    .map .done rect { fill: color-mix(in srgb, var(--c-teal) 16%, #fff); }
    .map .now rect { stroke: var(--c-deep); stroke-width: 3; }
    .map .later text { fill: #8f866f; }

    /* Multiplication Using Sticks: equal groups; a tap counts on (2, 4, 6 …). */
    .groups { display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--u) * 7); }
    .grp { position: relative; min-width: calc(var(--u) * 58); padding: calc(var(--u) * 7) calc(var(--u) * 5); border-radius: calc(var(--u) * 14); border: 2px solid var(--c-soft, var(--line)); background: #fff; cursor: pointer; }
    .grp.on { border-color: var(--c-deep); background: color-mix(in srgb, var(--c-sun) 40%, #fff); }
    .grp .st { display: flex; justify-content: center; gap: calc(var(--u) * 2); height: calc(var(--u) * 42); }
    .grp .st i { width: calc(var(--u) * 3.6); border-radius: calc(var(--u) * 2); background: linear-gradient(90deg, #e2ad66, #b97a2e); }
    .groups:not(.wide) .grp { min-width: calc(var(--u) * 92); }
    .groups:not(.wide) .st { gap: calc(var(--u) * 4); height: calc(var(--u) * 54); }
    .groups:not(.wide) .st i { width: calc(var(--u) * 4.6); }
    .grp b { position: absolute; top: calc(var(--u) * -7); right: calc(var(--u) * -5); min-width: calc(var(--u) * 24); height: calc(var(--u) * 24); padding: 0 calc(var(--u) * 4); border-radius: 999px; display: grid; place-items: center; background: var(--c-deep); color: #fff; font: 700 max(10px, calc(var(--u) * 12)) var(--font); }
    .sum-line { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: center; gap: 0 calc(var(--u) * 12); font: 700 calc(var(--u) * 17) / 1.3 var(--c-title); color: var(--c-deep); }
    .sum-line b { font-size: calc(var(--u) * 27); color: var(--ink); }

    /* Syllable Chart Reading: five in a row. */
    .syl .blank { width: calc(var(--u) * 52); height: calc(var(--u) * 42); border-radius: calc(var(--u) * 12); border: 2px dashed color-mix(in srgb, var(--c-teal) 45%, #fff); }
    .schart { display: grid; grid-template-columns: repeat(5, 1fr); gap: calc(var(--u) * 5); }
    .schart button { min-height: calc(var(--u) * 42); padding: 0 calc(var(--u) * 2); border-radius: calc(var(--u) * 10); border: 2px solid var(--c-soft, var(--line)); background: #fff; font-size: calc(var(--u) * 21); font-weight: 700; color: var(--ink); cursor: pointer; }
    .schart button.sel { background: color-mix(in srgb, var(--c-sun) 55%, #fff); border-color: var(--c-teal); }

    /* Flipping of Flash Card: three rows of three, one card open at a time. */
    .find { display: flex; align-items: center; justify-content: center; gap: calc(var(--u) * 12); padding-block: calc(var(--u) * 6); }
    .find span { font: 700 calc(var(--u) * 17) var(--c-title); color: var(--c-deep); }
    .find b { font: 700 calc(var(--u) * 38) / 1.15 var(--c-title); }
    .nine { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 9); max-width: calc(var(--u) * 300); width: 100%; margin: 0 auto; }
    .fc { height: calc(var(--u) * 82); padding: 0; border: 0; background: none; perspective: 600px; cursor: pointer; }
    .fc .in { position: relative; display: block; width: 100%; height: 100%; transform-style: preserve-3d; }
    .fc .back, .fc .face { position: absolute; inset: 0; display: grid; place-items: center; border-radius: calc(var(--u) * 16); backface-visibility: hidden; -webkit-backface-visibility: hidden; }
    .fc .back { background: var(--c-teal); border: 3px solid var(--c-deep); color: var(--c-sun); }
    .fc .back svg { width: calc(var(--u) * 34); height: calc(var(--u) * 34); fill: currentColor; opacity: .9; }
    .fc .face { background: #fff; border: 3px solid var(--c-sun); font: 700 calc(var(--u) * 32) var(--c-title); color: var(--ink); transform: rotateY(180deg); }
    .fc.open .in { transform: rotateY(180deg); }
    @media (prefers-reduced-motion: no-preference) { .fc .in { transition: transform .36s cubic-bezier(.3, .8, .3, 1); } }

    /* Word Building: the first and the last letter, and the gap between them. */
    .ends { display: flex; align-items: center; justify-content: center; gap: calc(var(--u) * 10); }
    .ends b { min-width: calc(var(--u) * 54); padding: 0 calc(var(--u) * 8); border-radius: calc(var(--u) * 14); background: var(--c-sun); font: 700 calc(var(--u) * 38) / 1.4 var(--c-title); color: var(--c-deep); }
    .ends b.none { background: var(--c-tint, #f3f8f5); color: #8f866f; }
    /* One wide solid line, like AHA's "l____s": a word of any length goes there, so it never looks like a letter count. */
    .ends i { flex: 1; max-width: calc(var(--u) * 150); height: calc(var(--u) * 5); margin-top: calc(var(--u) * 30); border-radius: 999px; background: var(--c-teal); }

    /* Correct the Incorrect: every word can be tapped. */
    .sentence { text-align: left; font: 700 calc(var(--u) * 25) / 1.5 var(--c-title); }
    .sentence button { margin: calc(var(--u) * 2) calc(var(--u) * 1); padding: calc(var(--u) * 3) calc(var(--u) * 6); border: 2px solid transparent; border-bottom-color: color-mix(in srgb, var(--c-teal) 45%, #fff); border-radius: calc(var(--u) * 9); background: none; font-size: calc(var(--u) * 24); font-weight: 700; color: var(--ink); cursor: pointer; }
    .sentence button.sel { border-color: #c9503f; background: #fdece8; color: #8f3326; }
    .sentence.done { border-color: var(--c-teal); background: color-mix(in srgb, var(--c-teal) 10%, #fff); text-align: center; }
    .three { display: grid; gap: calc(var(--u) * 8); }
    .three button { min-height: calc(var(--u) * 50); border-radius: calc(var(--u) * 16); border: 2px solid var(--c-soft, var(--line)); background: #fff; box-shadow: 0 4px 0 var(--c-soft, var(--line)); font-size: calc(var(--u) * 22); font-weight: 700; color: var(--ink); cursor: pointer; }
    .three button.sel { background: color-mix(in srgb, var(--c-sun) 60%, #fff); border-color: var(--c-deep); }
  `,
})
export class TarlScene implements OnInit {
  readonly kind = input.required<TarlKind>();
  readonly item = input.required<SetItem>();
  /** The whole activity and the place of this question in it (the mind map shows the pairs already found). */
  readonly items = input<SetItem[]>([]);
  readonly at = input(0);
  /** What is typed on the pad so far (the mind map shows it in the bubble). */
  readonly typed = input('');
  /** Settled: right, or shown after the second try. */
  readonly locked = input(false);
  /** The child has it right (Correct the Incorrect shows the sentence put right). */
  readonly right = input(false);
  /** Taps wait (the guide has its moment). */
  readonly wait = input(false);
  readonly english = input(false);
  /** What the child has answered on the picture so far ('' until there is an answer to check). */
  readonly value = model('');

  readonly icon = subjectIcon;
  readonly flash = flashLetter;
  readonly hundred = Array.from({ length: 100 }, (_, i) => i + 1);
  readonly money = [
    { v: 100, en: 'HUNDREDS', fil: 'DAANAN' },
    { v: 10, en: 'TENS', fil: 'SAMPUAN' },
    { v: 1, en: 'ONES', fil: 'ISAHAN' },
  ];
  readonly off = computed(() => this.locked() || this.wait());
  readonly cards = computed(() => this.item().cards ?? (this.kind() === 'expand' ? expandCards(Number(this.item().prompt) || 0) : []));
  readonly chosen = signal<number[]>([]);
  readonly put = signal([0, 0, 0]);
  readonly counted = signal<number[]>([]);
  readonly open = signal<number | null>(null);
  readonly tapped = signal<number | null>(null);
  readonly choice = signal<number | null>(null);
  readonly each = computed(() => eachOf(this.item()));
  readonly syllables = computed(() => this.item().answer.split(/\s+/).filter(Boolean).length);
  readonly ending = computed(() => sharedEnding(this.item().prompt, this.item().answer));
  readonly ends = computed(() => buildEnds(this.item().prompt));
  readonly words = computed(() => this.item().prompt.split(/\s+/).filter(Boolean));
  readonly hasWrong = computed(() => wrongWords(this.item().prompt, this.item().wrong).length > 0);
  readonly fixed = computed(() => (this.locked() || this.right() ? corrected(this.item().prompt, this.item().wrong, this.item().answer) : ''));

  /** The pairs of the same number: those found, the one being worked out, and those to come (six at most). */
  readonly bubbles = computed<Bubble[]>(() => {
    const it = this.item();
    const items = this.items().length ? this.items() : [it];
    const here = this.items().length ? this.at() : 0;
    const all = items.map((x, i) => ({ x, i })).filter((p) => p.x.total === it.total);
    const me = all.findIndex((p) => p.i === here);
    const from = Math.max(0, Math.min(me - 2, all.length - PLACES.length));
    return all.slice(from, from + PLACES.length).map((p, k) => {
      const state = p.i === here ? (this.locked() ? 'done' : 'now') : p.i < here ? 'done' : 'later';
      const end = state === 'done' ? p.x.answer : state === 'now' && this.typed() ? this.typed() : '__';
      return { x: PLACES[k][0], y: PLACES[k][1], text: `${p.x.take ?? 0} + ${end}`, state };
    });
  });

  // ---------- Addition and subtraction ----------
  readonly sum = sumOf;
  /** Bundles and sticks, or play money: how many lie in each place now, and how many of them are the first number's. */
  readonly mats = signal<{ v: number; count: number; first: number }[]>([]);
  readonly gone = signal(0);
  readonly chart = computed(() => (this.items().length ? oralChart(this.items(), this.at()) : oralChart([this.item()], 0)));

  /** Drawn as an empty place: a stick taken away, or a new one not put in yet. */
  stickOut(n: number): boolean {
    return this.item().op === 'take' ? this.chosen().includes(n) : n >= 9 && !this.chosen().includes(n);
  }

  /** A stick taken out, or a new one put in; a second tap takes it back. No more come out than the question says. */
  tapStick(n: number): void {
    if (this.off()) return;
    const c = this.chosen();
    if (c.includes(n)) this.chosen.set(c.filter((x) => x !== n));
    else if (c.length < (this.item().take ?? 0)) this.chosen.set([...c, n]);
  }

  placeName(v: number): string {
    if (this.kind() === 'addmoney') return `₱${v}`;
    return v === 10 ? this.tr('BUNDLES OF 10', 'BIGKIS NA 10') : this.tr('STICKS', 'PATPAT');
  }

  canTake(k: number): boolean {
    const p = this.mats()[k];
    return p.count > 0 && this.gone() + p.v <= (this.item().take ?? 0);
  }

  takeOut(k: number): void {
    if (this.off() || !this.canTake(k)) return;
    const v = this.mats()[k].v;
    this.mats.update((m) => m.map((p, i) => (i === k ? { ...p, count: p.count - 1, first: p.count - 1 } : p)));
    this.gone.update((g) => g + v);
  }

  /** Adding: "10 → ₱10" under every place but the first. Taking away: "₱10 → 10 × ₱1" under every place but the last. */
  changeLabel(k: number): string {
    const m = this.mats();
    const away = this.item().op === 'take';
    const to = m[away ? k + 1 : k - 1];
    if (!to) return '';
    if (this.kind() === 'addmoney') return away ? `₱${m[k].v} → 10 × ₱${to.v}` : `10 → ₱${to.v}`;
    return away ? this.tr('1 bundle → 10', '1 bigkis → 10') : this.tr('10 → 1 bundle', '10 → 1 bigkis');
  }

  canChange(k: number): boolean {
    const m = this.mats();
    return this.item().op === 'take' ? m[k].count > 0 && m[k + 1].count < 10 : m[k].count >= 10;
  }

  change(k: number): void {
    if (this.off() || !this.canChange(k)) return;
    const away = this.item().op === 'take';
    const to = away ? k + 1 : k - 1;
    this.mats.update((m) =>
      m.map((p, i) => {
        if (i !== k && i !== to) return p;
        const count = p.count + (i === k ? (away ? -1 : -10) : away ? 10 : 1);
        return { ...p, count, first: away ? count : i === k ? Math.max(0, p.first - 10) : p.first };
      }),
    );
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  ngOnInit(): void {
    this.value.set('');
    const places = sumPlaces(this.kind());
    this.mats.set(matStart(this.kind(), this.item()).map((m, i) => ({ v: places[i], ...m })));
    // Clap & Snap starts by itself, as the teacher would.
    if (this.kind() === 'clap' && !this.locked()) this.later(() => void this.play(), 500);
  }

  tr(en: string, fil: string): string {
    return this.english() ? en : fil;
  }

  lines(text: string): string[] {
    return text.split('\n').filter((l) => l.trim());
  }

  range(n: number): number[] {
    return Array.from({ length: Math.max(0, Math.min(20, Math.floor(n) || 0)) }, (_, i) => i);
  }

  // ---------- Number and syllable cards ----------
  pickCard(i: number): void {
    if (this.off()) return;
    this.chosen.update((c) => [...c, i]);
    this.giveCards();
  }

  unpick(at: number): void {
    if (this.off()) return;
    this.chosen.update((c) => c.filter((_, k) => k !== at));
    this.giveCards();
  }

  /** Number cards count in any order (300 and 8 and 20 is still 328); syllables in the order tapped. */
  private giveCards(): void {
    const picked = this.chosen().map((i) => this.cards()[i]);
    if (this.kind() === 'expand') picked.sort((a, b) => Number(b) - Number(a));
    this.value.set(picked.join(' '));
  }

  // ---------- Play money ----------
  pay(k: number, by: 1 | -1): void {
    if (this.off()) return;
    this.put.update((p) => p.map((n, i) => (i === k ? Math.max(0, Math.min(9, n + by)) : n)));
    const total = this.put().reduce((s, n, i) => s + n * this.money[i].v, 0);
    this.value.set(total ? String(total) : '');
  }

  // ---------- Groups of sticks ----------
  countGroup(g: number): void {
    if (!this.off()) this.counted.update((c) => (c.includes(g) ? c.filter((x) => x !== g) : [...c, g]));
  }

  // ---------- Flash cards ----------
  turn(i: number): void {
    if (this.off()) return;
    this.open.update((o) => (o === i ? null : i));
    this.value.set(this.open() === null ? '' : (this.cards()[i] ?? ''));
  }

  // ---------- The wrong word, then the right one ----------
  tapWord(i: number): void {
    if (this.off()) return;
    this.tapped.set(i);
    this.giveWord();
  }

  chooseWord(i: number): void {
    if (this.off()) return;
    this.choice.set(i);
    this.giveWord();
  }

  /** Right only when the word tapped is the wrong one: otherwise the answer says both words ("isda → lumalangoy"). */
  private giveWord(): void {
    const pick = this.choice();
    if (pick === null) return;
    const word = this.item().choices?.[pick] ?? '';
    const at = wrongWords(this.item().prompt, this.item().wrong);
    const t = this.tapped();
    this.value.set(!at.length || (t !== null && at.includes(t)) ? word : `${this.words()[t ?? 0]} → ${word}`);
  }

  // ---------- Clap & Snap ----------
  readonly beat = signal<'clap' | 'snap' | null>(null);
  readonly playing = signal(false);
  readonly heard = signal(false);
  private timers: ReturnType<typeof setTimeout>[] = [];

  private later(run: () => void, ms: number): void {
    this.timers.push(setTimeout(run, ms));
  }

  /** The claps (10 each), a breath, then the snaps (1 each), at a pace the child can count along with. */
  play(): void {
    if (this.playing()) return;
    const n = Number(this.item().answer) || 0;
    const beats: ('clap' | 'snap')[] = [...Array<'clap'>(Math.floor(n / 10)).fill('clap'), ...Array<'snap'>(n % 10).fill('snap')];
    this.playing.set(true);
    let t = 0;
    beats.forEach((b, i) => {
      if (i && beats[i - 1] !== b) t += 450;
      this.later(() => {
        this.beat.set(b);
        void new Audio(`sounds/${b}.wav`).play().catch(() => undefined);
      }, t);
      this.later(() => this.beat.set(null), t + 260);
      t += 620;
    });
    this.later(() => {
      this.playing.set(false);
      this.heard.set(true);
    }, t);
  }

  private stop(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
}

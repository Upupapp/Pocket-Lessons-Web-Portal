import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { SetItem } from '../core/models';
import { subjectIcon } from '../core/subjects';
import {
  BoardKind, STONES, ballSentence, ballSum, blankCells, chartPlaces, chartRows, limbName, limbs, longDivision, patternLines, patternOf, splitZeros, stepsOf, stonePlaces, wheelDigits,
  zerosProduct,
} from '../core/tarl-boards';

/** How long each number stays lit when there is no recording to follow, and how long the basket stays with a child. */
const LIGHT_MS = 750;
const PASS_MS = 420;

/**
 * The picture of one question of AHA's multiplication, division, floor, wheel, chart, diary, ball and basket activities
 * (Plan 15; rules in core/tarl-boards.ts), as on the phone (lib/screens/child_board.dart). Where the child answers on the
 * picture itself, `value` is what they have answered so far; for the basket it says that the card has been taken.
 */
@Component({
  selector: 'pl-tarl-board',
  imports: [NgTemplateOutlet],
  template: `
    @let it = item();
    @switch (kind()) {
      @case ('table') {
        @if (it.ask === 'read') {
          <ng-container [ngTemplateOutlet]="listenTpl" [ngTemplateOutletContext]="{ $implicit: tr('Listen to the table of ' + it.total, 'Pakinggan ang table ng ' + it.total) }" />
          <ng-container [ngTemplateOutlet]="times" [ngTemplateOutletContext]="{ rows: rows(false), table: it.total }" />
          <p class="line"><b>{{ it.total }} × {{ shownAt() + 1 }} = {{ path()[shownAt()] }}</b><span>{{ read() }} / 10</span></p>
        } @else {
          <ng-container [ngTemplateOutlet]="times" [ngTemplateOutletContext]="{ rows: rows(true), table: it.total }" />
          <p class="line"><b>{{ it.prompt }}</b></p>
        }
      }
      @case ('divchart') {
        <p class="line big"><b>{{ it.prompt }}</b></p>
        <div class="grid" [style.grid-template-columns]="'repeat(11, 1fr)'" (pointerdown)="slide($event)" (pointermove)="slide($event)">
          <i class="h">×</i>
          @for (c of ten; track c) { <button type="button" class="h" [class.up]="circle() === c" [class.sel]="value() === '' + c" (click)="pickTop(c)" [disabled]="off()" [attr.aria-label]="c">{{ c }}</button> }
          @for (r of ten; track r) {
            <i class="h" [class.mine]="r === it.groups">{{ r }}</i>
            @for (c of ten; track c) { <i [class.mine]="r === it.groups" [class.dim]="r !== it.groups" [class.col]="r < (it.groups ?? 0) && circle() === c" [class.ring]="r === it.groups && circle() === c" [attr.data-c]="r === it.groups ? c : null">{{ r * c }}</i> }
          }
        </div>
        <p class="told sm">{{ circle() === null ? tr('Slide your finger along the row of ' + it.groups + ' to ' + it.total + '.', 'I-slide ang daliri sa hanay ng ' + it.groups + ' hanggang ' + it.total + '.') : tr('Now tap the number at the top.', 'Ngayon, pindutin ang numero sa itaas.') }}</p>
      }
      @case ('expchart') {
        <div class="bar">
          <ng-container [ngTemplateOutlet]="listenTpl" [ngTemplateOutletContext]="{ $implicit: tr('Listen', 'Pakinggan') }" />
          <span class="way">{{ it.prompt }} <b>{{ pattern().arrow }}</b></span>
        </div>
        <div class="grid exp" [style.grid-template-columns]="'repeat(' + places().length + ', 1fr)'">
          @for (r of expRows(); track r) {
            @for (p of places(); track p) {
              @let k = order().get(r * p) ?? -1;
              <button type="button" [class.lit]="k < read()" [class.now]="k === lit()" [class.bad]="k === bad() && k >= 0" (click)="tapPath(k)" [disabled]="off() || lit() >= 0">{{ (r * p).toLocaleString('en') }}</button>
            }
          }
        </div>
        <p class="line"><span>{{ read() }} / {{ path().length }}</span></p>
      }
      @case ('zeros') {
        <div class="card lines">
          @for (i of lines(); track i) {
            @let x = items()[i] ?? it;
            <p [class.on]="i === at()">
              <b class="q">{{ z(x.total).head }}<em>{{ z(x.total).zeros }}</em> × {{ z(x.take).head }}<em>{{ z(x.take).zeros }}</em></b> =
              @if (i === at() && !locked()) { <b class="ans">{{ typed() }}<i class="caret"></i></b> } @else { <b>{{ product(x).head }}<em>{{ product(x).zeros }}</em></b> }
            </p>
          }
        </div>
      }
      @case ('frame') {
        <ng-container [ngTemplateOutlet]="story" />
        <div class="pv">
          <table>
            <thead><tr><th>{{ tr('HUNDREDS', 'DAANAN') }}</th><th>{{ tr('TENS', 'SAMPUAN') }}</th><th>{{ tr('ONES', 'ISAHAN') }}</th></tr></thead>
            <tbody>
              <tr>@for (d of cols('' + it.total); track $index) { <td>{{ d }}</td> }</tr>
              <tr class="rule"><td>×</td><td></td><td>{{ it.take }}</td></tr>
              @for (s of steps(); track $index; let i = $index) {
                <tr [class.now]="i === step() && !locked()" [class.ok]="i < 2 && filled(i)" [class.sum]="i === 2">@for (d of cols(shownIn(i)); track $index) { <td>{{ d }}</td> }</tr>
              }
            </tbody>
          </table>
          <div class="side">@for (s of steps(); track $index; let i = $index) { <span [class.now]="i === step() && !locked()" [class.ok]="filled(i)">{{ s.label }}{{ filled(i) ? ' ✓' : '' }}</span> }</div>
        </div>
      }
      @case ('box') {
        <ng-container [ngTemplateOutlet]="story" />
        <div class="bx">
          <span></span><b>{{ tensOf(it) }}</b><b>{{ (it.total ?? 0) % 10 }}</b>
          <b>{{ it.take }}</b>
          @for (s of steps().slice(0, 2); track $index; let i = $index) {
            <div [class.now]="i === step() && !locked()"><span>{{ s.label }} =</span><em [class.ok]="filled(i)">{{ shownIn(i) || ' ' }}</em></div>
          }
        </div>
        <p class="line"><b>{{ filled(1) ? steps()[2].label : '… + …' }} =</b><em class="tot" [class.now]="step() === 2 && !locked()" [class.ok]="filled(2)">{{ shownIn(2) || ' ' }}</em></p>
      }
      @case ('divmoney') {
        <ng-container [ngTemplateOutlet]="story" />
        @if (left() < (it.groups ?? 1) || step() > 0 || typed()) {
          <!-- Once the money is shared, or the writing has started, it becomes one line: the number pad needs the room. -->
          <p class="brief">@for (k of range(it.groups ?? 0); track k) { <span><img [src]="icon(k % 2 ? 'girl' : 'boy')" alt="" />₱{{ given() }}</span> }<b>{{ left() < (it.groups ?? 1) ? tr('Left over', 'Sobra') : tr('To share', 'Ipapamahagi') }}: ₱{{ left() }}</b></p>
        } @else {
        <div class="kids">
          @for (k of range(it.groups ?? 0); track k) { <div><img [src]="icon(k % 2 ? 'girl' : 'boy')" alt="" /><span>@for (c of range(given()); track c) { <i></i> }</span><b>₱{{ given() }}</b></div> }
        </div>
        <div class="bar">
          <button type="button" class="deal" (click)="deal()" [disabled]="off() || left() < (it.groups ?? 1)">{{ tr('₱1 for each child', 'Tig-₱1 ang bawat bata') }}</button>
          <span class="rest">{{ left() < (it.groups ?? 1) ? tr('Left over', 'Sobra') : tr('To share', 'Ipapamahagi') }}: <b>₱{{ left() }}</b></span>
        </div>
        }
        @let d = division();
        <div class="card long">
          <div class="work">
            <span class="by">{{ it.groups }}</span>
            <p class="top"><b>{{ boxAt(0) }}</b><b>{{ boxAt(3) }}</b>@if (filled(5) && d.left) { <small>r. {{ d.left }}</small> }</p>
            <p class="n"><b>{{ d.tens }}</b><b>{{ d.ones }}</b></p>
            <p class="m"><b>{{ boxAt(1) }}</b><b class="dn">{{ filled(2) ? '↓' : '' }}</b></p>
            <p><b>{{ filled(2) ? (d.r1 || (d.down > 9 ? '' : '0')) : boxAt(2) }}</b><b>{{ filled(2) ? d.ones : '' }}</b></p>
            <p class="m"><b class="two">{{ boxAt(4) }}</b></p>
            <p><b class="two">{{ boxAt(5) }}</b></p>
          </div>
          <div class="side">
            @for (s of steps(); track $index; let i = $index) { @if (i >= step() - 2 && i <= step() + 1) { <span [class.now]="i === step() && !locked()" [class.ok]="filled(i)">{{ doing(s.does) }}: {{ s.label }}{{ filled(i) ? ' ✓' : '' }}</span> } }
            @if (step() === 3 && !locked()) { <small>{{ tr('Bring down the ' + d.ones + '.', 'Ibinaba ang ' + d.ones + '.') }}</small> }
          </div>
        </div>
      }
      @case ('ladder') {
        <svg class="lad" viewBox="0 0 326 150" role="img" [attr.aria-label]="it.prompt">
          @for (x of standing(); track x) { <line [attr.x1]="x" y1="8" [attr.x2]="x" y2="142" class="v" /> }
          @for (y of across(); track y) { <line [attr.x1]="standing()[0] - 26" [attr.y1]="y" [attr.x2]="standing()[standing().length - 1] + 26" [attr.y2]="y" class="a" /> }
          @for (y of across(); track y; let j = $index) {
            @for (x of standing(); track x; let i = $index) {
              @let k = j * standing().length + i;
              <g class="dot" [class.on]="marks().includes(k)" (click)="mark(k)"><circle [attr.cx]="x" [attr.cy]="y" [attr.r]="dot()" />@if (marks().includes(k)) { <text [attr.x]="x" [attr.y]="y + 4" text-anchor="middle">{{ marks().indexOf(k) + 1 }}</text> }</g>
            }
          }
        </svg>
      }
      @case ('jump') { <ng-container [ngTemplateOutlet]="floor" /> }
      @case ('letterjump') { <ng-container [ngTemplateOutlet]="floor" /> }
      @case ('wheel') {
        @let three = digits()[0] > 0 || (it.ask === 'make' && +it.answer > 99);
        @if (it.ask === 'make') { <p class="card ask">{{ it.prompt }}</p> }
        <svg class="whl" viewBox="0 0 326 196" role="img" [attr.aria-label]="it.prompt">
          <!-- Two circles (a number under 100) stand larger in the picture. -->
          @if (three) { <g (click)="stone(0)" [class.tap]="it.ask === 'make'"><circle cx="163" cy="99" r="95" class="r0" /><text x="163" y="19">{{ tr('HUNDREDS', 'DAANAN') }}</text></g> }
          <g (click)="stone(1)" [class.tap]="it.ask === 'make'" [attr.transform]="three ? null : larger"><circle cx="163" cy="99" r="64" class="r1" /><text x="163" y="51">{{ tr('TENS', 'SAMPUAN') }}</text></g>
          <g (click)="stone(2)" [class.tap]="it.ask === 'make'" [attr.transform]="three ? null : larger"><circle cx="163" cy="99" r="33" class="r2" /><text x="163" y="80">{{ tr('ONES', 'ISAHAN') }}</text></g>
          @for (s of stones(); track $index; let i = $index) { <image [attr.href]="icon('rock')" [attr.x]="three || s.ring === 3 ? s.x - 11 : 152 + (s.x - 163) * 1.4" [attr.y]="three || s.ring === 3 ? s.y - 11 : 88 + (s.y - 99) * 1.4" width="22" height="22" [class.out]="s.ring === 3" [class.on]="marks().includes(i)" (click)="tapStone(i, s.ring, $event)" /> }
        </svg>
        <div class="pvb">
          @for (n of placeNames(three); track $index; let i = $index) { <span><small>{{ n }}</small><b [class.now]="it.ask !== 'make' && i === typed().length && !locked()">{{ frameDigit(i, three) }}</b></span> }
        </div>
        @if (it.ask === 'make') { <p class="told sm">{{ tr('Tap a circle to put a stone in it. Tap a stone to take it back.', 'Pindutin ang bilog para maglagay ng bato. Pindutin ang bato para alisin.') }} {{ sum(put()) }} / {{ most }}</p> }
      }
      @case ('diary') {
        <p class="card ask">{{ it.ask === 'own' && locked() && value() ? tr('“My favorite number is ' + value() + '.”', '“Ang paborito kong numero ay ' + value() + '.”') : it.prompt }}</p>
        <div class="book">
          @for (pg of pages; track pg.i) {
            <div [class]="'leaf l' + pg.i">
              <span class="lab">{{ tr(pg.en, pg.fil) }}</span><b>{{ leaf()[pg.i] }}</b>
              <div><button type="button" (click)="turn(pg.i, -1)" [disabled]="off()" [attr.aria-label]="tr('Back a page', 'Pahina sa likod')">‹</button><button type="button" (click)="turn(pg.i, 1)" [disabled]="off()" [attr.aria-label]="tr('Next page', 'Susunod na pahina')">›</button></div>
            </div>
          }
        </div>
        @if (it.ask === 'own' ? !!value() && !locked() : locked()) { <p class="card say">{{ tr('“My favorite number is ' + (value() || it.answer) + '.”', '“Ang paborito kong numero ay ' + (value() || it.answer) + '.”') }}</p> }
      }
      @case ('toss') {
        <div class="card ring-k">
          @for (p of players; track $index) { <img [src]="icon($index % 2 ? 'boy' : 'girl')" alt="" [style.left.%]="p[0]" [style.top.%]="p[1]" /> }
          <span class="ball"><b>{{ ball(it) }}</b></span>
        </div>
        <p class="card say">“{{ sentence(it, english(), locked() ? it.answer : '____') }}”</p>
      }
      @case ('basket') {
        @if (taken()) {
          <div class="card got"><ng-container [ngTemplateOutlet]="basketTpl" /><b class="lcard">{{ letterCard() }}</b><p class="told">{{ tr('Say the letter’s name and sound.', 'Sabihin ang pangalan at tunog ng letra.') }}</p></div>
          @if (it.audioId) { <button type="button" class="lis" (click)="listen.emit()" [disabled]="off()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>{{ tr('Listen', 'Pakinggan') }}</button> }
          <p class="told">{{ it.prompt }}</p>
        } @else {
        <!-- Once it stops at the child, the basket comes to the middle, big, in a golden light, and wiggles until tapped. -->
        <div class="card ring-k bsk" [class.zoom]="zoomed()">
          @for (p of circleKids; track $index; let i = $index) { <img [src]="icon(i % 2 ? 'girl' : 'boy')" alt="" [style.left.%]="p[0]" [style.top.%]="p[1]" [class.you]="i === holder() && (i !== you || stopped())" /> }
          @if (zoomed()) {
            <i class="glow" aria-hidden="true"></i>
            @for (sp of sparks; track $index) { <i class="spark" aria-hidden="true" [style.left.%]="sp[0]" [style.top.%]="sp[1]" [style.animation-delay.ms]="sp[2]">✦</i> }
          }
          <button type="button" class="basket" [class.big]="zoomed()" [class.tip]="tipping()" [style.left.%]="zoomed() ? 50 : circleKids[holder()][0] + 9" [style.top.%]="zoomed() ? 50 : circleKids[holder()][1] + 22" [class.ready]="stopped() && !taken() && !tipping()" (click)="take()" [disabled]="!stopped() || taken()" [attr.aria-label]="tr('Take a card', 'Bumunot')">
            <ng-container [ngTemplateOutlet]="basketTpl" />
          </button>
        </div>
        <p class="told">{{ stopped() ? tr('It stopped at you! Tap the basket.', 'Sa iyo tumigil! Pindutin ang basket.') : tr('Pass the basket…', 'Ipasa ang basket…') }}</p>
        }
      }
    }
    <ng-template #basketTpl><svg viewBox="0 0 90 70" aria-hidden="true"><path d="M18 30C18 4 72 4 72 30" fill="none" stroke="#8a5a1d" stroke-width="6" /><path d="M8 28h74l-9 36a5 5 0 01-5 4H22a5 5 0 01-5-4z" fill="#d79a45" stroke="#8a5a1d" stroke-width="3.5" /><path d="M13 41h64M16 54h58M30 29l4 38M45 29v38M60 29l-4 38" stroke="#8a5a1d" stroke-width="2.5" fill="none" /></svg></ng-template>

    <ng-template #listenTpl let-words>
      <button type="button" class="lis" (click)="hear()" [disabled]="off() || lit() >= 0"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>{{ words }}</button>
    </ng-template>
    <ng-template #story>@if (!autoPrompt()) { <p class="card tale">{{ item().prompt }}</p> } @if (kind() !== 'divmoney') { <p class="line"><b>{{ item().total }} × {{ item().take }}</b></p> }</ng-template>
    <!-- The multiplication chart: the table asked about is lit; blank boxes are still to come. -->
    <ng-template #times let-rows="rows" let-table="table">
      @let ti = item();
      <div class="grid" [class.pad]="ti.ask !== 'read'" [style.grid-template-columns]="'repeat(11, 1fr)'">
        <i class="h">×</i>@for (c of ten; track c) { <i class="h" [class.dk]="ti.ask === 'read' ? c - 1 === lit() : c === ti.take">{{ c }}</i> }
        @for (r of $any(rows); track r) {
          <i class="h" [class.dk]="r === table">{{ r }}</i>
          @for (c of ten; track c) {
            @if (r !== table) { <i class="dim">{{ r * c }}</i> }
            @else if (ti.ask === 'read') { <button type="button" [class.lit]="c - 1 < read()" [class.now]="c - 1 === lit()" [class.bad]="c - 1 === bad()" (click)="tapPath(c - 1)" [disabled]="off() || lit() >= 0">{{ r * c }}</button> }
            @else if (c === ti.take) { <i class="box">{{ locked() ? ti.answer : typed() || '?' }}</i> }
            @else { <i class="row">{{ blanks().blank.includes(c) ? '' : r * c }}</i> }
          }
        }
      </div>
    </ng-template>
    <!-- The box on the floor: a jump, or a hand and a foot on each card called. -->
    <ng-template #floor>
      @let fi = item();
      <!-- The limb being called moves (the guide hops, a hand waves, a foot taps); in a twister the guide on the right
           twists a little more with each call, then wobbles and spins once all are placed. -->
      <p class="card call"><span class="lb" [class.still]="off()" [attr.data-l]="limbsOf()[calling()]"><ng-container [ngTemplateOutlet]="limb" [ngTemplateOutletContext]="{ $implicit: limbsOf()[calling()] }" /></span><b>{{ limbText(calling()) }} <em>{{ callText(calling()) }}</em></b>@if (fi.ask === 'twister') { <img class="tw" [class.done]="floorFull()" [style.transform]="twist()" src="guide/encourage.webp" alt="" /> }</p>
      <div class="floor" [class.five]="(fi.cards ?? []).length > 9" [class.full]="floorFull()">
        @for (c of fi.cards ?? []; track $index; let i = $index) {
          @let m = marks().indexOf(i);
          <!-- A mark lands: the guide leaps on, or the hand or foot stamps; the tile sinks, a ring ripples, stars puff. -->
          <button type="button" [class.on]="m >= 0" [class.long]="c.length > 2" (click)="step3(i)" [disabled]="off()" [attr.aria-label]="c">{{ c }}@if (m >= 0) {<span class="mk" [class.leap]="limbsOf()[m] === 'jump'" [class.stamp]="limbsOf()[m] !== 'jump'"><ng-container [ngTemplateOutlet]="limb" [ngTemplateOutletContext]="{ $implicit: limbsOf()[m] }" /></span>@if (!locked()) {<i class="ring" aria-hidden="true"></i><i class="puff" aria-hidden="true"><b style="--x: -1; --y: -1"></b><b style="--x: 1; --y: -1.1"></b><b style="--x: -1.2; --y: .6"></b><b style="--x: 1.1; --y: .7"></b></i>}}</button>
        }
      </div>
      @if (kind() === 'letterjump') { <p class="told sm">{{ tr('Then say its name and sound.', 'Saka sabihin ang pangalan at tunog nito.') }}</p> }
    </ng-template>
    <ng-template #limb let-l>
      @if (l === 'jump') { <img [src]="locked() ? 'guide/celebrate.webp' : 'guide/cheer.webp'" alt="" /> }
      @else if (l?.endsWith('hand')) { <svg viewBox="0 0 24 24" [class.flip]="l === 'left-hand'" aria-hidden="true"><path d="M6 13V7M9.6 12V4.4M13.2 12V4M16.8 13V6.2M18.6 16.4l2.6-4" stroke="currentColor" stroke-width="2.9" stroke-linecap="round" /><rect x="4.5" y="11" width="13.8" height="10.4" rx="5" fill="currentColor" /></svg> }
      @else { <svg viewBox="0 0 24 24" [class.flip]="l === 'left-foot'" aria-hidden="true"><path d="M8.2 8.6c3-1.6 6.8-.2 7.4 3 .5 2.8-1 4.2-1 6.6 0 2.400-1.200 4-3.200 4s-3.200-1.700-3.200-4.200c0-2.600-2-6.800 0-9.400z" fill="currentColor" /><circle cx="7" cy="5" r="2.200" fill="currentColor" /><circle cx="10.800" cy="3.700" r="1.800" fill="currentColor" /><circle cx="14" cy="4.300" r="1.600" fill="currentColor" /><circle cx="16.600" cy="5.900" r="1.400" fill="currentColor" /><circle cx="18.300" cy="8.200" r="1.200" fill="currentColor" /></svg> }
    </ng-template>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: calc(var(--u) * 9); }
    p { margin: 0; }
    button { font-family: var(--c-title); cursor: pointer; }
    button:disabled { cursor: default; }
    .card { padding: calc(var(--u) * 8) calc(var(--u) * 12); border-radius: calc(var(--u) * 18); background: #fff; border: 2px solid var(--c-soft, var(--line)); text-align: center; color: var(--ink); }
    .ask { font: 700 calc(var(--u) * 21) / 1.25 var(--c-title); }
    .tale { font: 700 calc(var(--u) * 18) / 1.28 var(--c-title); padding-block: calc(var(--u) * 6); }
    .say { font: 700 calc(var(--u) * 19) / 1.3 var(--c-title); background: var(--c-sun); border-color: var(--c-teal); }
    .told { font: 700 calc(var(--u) * 17) / 1.3 var(--c-title); color: var(--c-deep); text-align: center; }
    .told.sm { font-size: calc(var(--u) * 14.5); }
    .line { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 calc(var(--u) * 12); font: 700 calc(var(--u) * 16) / 1.25 var(--c-title); color: var(--c-deep); }
    .line b { font-size: calc(var(--u) * 26); color: var(--ink); }
    .line.big b { font-size: calc(var(--u) * 31); }
    .bar { display: flex; align-items: center; justify-content: space-between; gap: calc(var(--u) * 8); }
    .lis { align-self: flex-start; display: inline-flex; align-items: center; gap: calc(var(--u) * 7); min-height: calc(var(--u) * 40); padding: 0 calc(var(--u) * 14) 0 calc(var(--u) * 6); border-radius: 999px; border: 2px solid var(--c-teal); background: #fff; color: var(--c-deep); font: 700 max(10px, calc(var(--u) * 14.5)) var(--font); }
    .lis svg { width: calc(var(--u) * 28); height: calc(var(--u) * 28); padding: calc(var(--u) * 6); box-sizing: border-box; border-radius: 50%; background: var(--c-teal); fill: var(--c-on, #fff); }
    .lis:disabled { opacity: .55; }
    .way { padding: calc(var(--u) * 4) calc(var(--u) * 11); border-radius: 999px; background: var(--c-sun); color: var(--c-deep); font: 700 calc(var(--u) * 15) / 1.3 var(--c-title); }

    /* Charts: the multiplication chart and the expansion chart. */
    .grid { display: grid; border-radius: calc(var(--u) * 12); overflow: hidden; background: #fff; border: 2px solid var(--c-soft, var(--line)); touch-action: none; user-select: none; }
    .grid > * { display: grid; place-items: center; height: calc(var(--u) * 28); padding: 0; border: 0; border-right: 1px solid color-mix(in srgb, var(--c-teal) 14%, #fff); border-bottom: 1px solid color-mix(in srgb, var(--c-teal) 14%, #fff); background: none; font: 700 calc(var(--u) * 14) var(--c-title); font-style: normal; color: var(--ink); }
    .grid.pad > * { height: calc(var(--u) * 25); }
    .grid .h { background: color-mix(in srgb, var(--c-teal) 14%, #fff); color: var(--c-deep); }
    .grid .dk { background: var(--c-deep); color: #fff; }
    .grid .dim { color: #8b9a94; }
    .grid .row, .grid .lit { background: var(--c-sun); }
    .grid .box { background: #fff; box-shadow: inset 0 0 0 3px var(--c-teal); }
    .grid .now { background: var(--c-deep); color: #fff; }
    .grid .bad { background: #fdece8; box-shadow: inset 0 0 0 2px #c9503f; }
    .grid .mine { background: #e6f0fb; box-shadow: inset 0 3px 0 #2b5fc1, inset 0 -3px 0 #2b5fc1; font-size: calc(var(--u) * 15); }
    .grid .col { background: linear-gradient(90deg, transparent 42%, #e2574c 42% 58%, transparent 58%); }
    .grid .ring { background: radial-gradient(circle, #fff 52%, #e2574c 54% 66%, #e6f0fb 68%); }
    .grid .up { background: radial-gradient(circle, #fff 52%, #58a55c 54% 66%, transparent 68%); }
    .grid .sel { background: #58a55c; color: #fff; }
    .exp > * { height: calc(var(--u) * 37); font-size: calc(var(--u) * 19); }

    /* Number Pattern with Zeroes. */
    .lines { display: grid; gap: calc(var(--u) * 2); padding: calc(var(--u) * 6); }
    .lines p { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: calc(var(--u) * 7); min-height: calc(var(--u) * 38); border-radius: calc(var(--u) * 12); font: 700 calc(var(--u) * 24) var(--c-title); }
    .lines p.on { background: var(--c-sun); }
    .lines .q { text-align: right; }
    .lines b { text-align: left; font-weight: 700; }
    .lines em { font-style: normal; color: #2b7fd9; }
    .lines .ans { justify-self: start; min-width: calc(var(--u) * 88); padding: 0 calc(var(--u) * 9); border: 3px solid var(--c-teal); border-radius: calc(var(--u) * 11); background: #fff; }
    .caret { display: inline-block; width: 2px; height: .9em; margin-left: 2px; vertical-align: -.1em; background: var(--c-deep); }

    /* Place value frame, and what each row asks. */
    .pv { display: flex; gap: calc(var(--u) * 8); align-items: flex-end; }
    .pv table { flex: 1; border-collapse: collapse; background: #fff; table-layout: fixed; border: 2px solid var(--c-soft, var(--line)); }
    .pv th { padding: calc(var(--u) * 3) 0; font: 700 max(8px, calc(var(--u) * 10)) var(--font); color: #8a5a00; border-right: 1px solid var(--c-soft, var(--line)); }
    .pv td { height: calc(var(--u) * 27); padding: 0; text-align: center; font: 700 calc(var(--u) * 21) / 1 var(--c-title); color: var(--ink); border-right: 1px solid var(--c-soft, var(--line)); }
    .pv .rule td { border-bottom: 3px solid var(--ink); }
    .pv tr.now td { background: var(--c-sun); }
    .pv tr.ok td { background: #eaf5eb; box-shadow: inset 0 2px 0 #58a55c, inset 0 -2px 0 #58a55c; }
    .pv tr.sum td { border-top: 3px solid var(--ink); }
    .side { display: grid; gap: calc(var(--u) * 4); font: 700 calc(var(--u) * 14.5) / 1.35 var(--c-title); color: #8f866f; }
    .pv .side span { min-height: calc(var(--u) * 27); display: grid; align-items: center; }
    .side .now { color: var(--c-deep); }
    .side .ok { color: #2b7d47; }
    .side small { font: 700 max(10px, calc(var(--u) * 12.5)) var(--font); color: #2b5fc1; }

    /* Box Method. */
    .bx { display: grid; grid-template-columns: calc(var(--u) * 34) 1fr 1fr; align-items: center; }
    .bx > b { text-align: center; font: 700 calc(var(--u) * 24) / 1.15 var(--c-title); color: var(--c-deep); }
    .bx > div { display: grid; justify-items: center; gap: calc(var(--u) * 3); padding: calc(var(--u) * 7) calc(var(--u) * 4); background: #fff; border: 3px solid var(--ink); font: 700 calc(var(--u) * 17) / 1.2 var(--c-title); }
    .bx > div + div { border-left-width: 1px; }
    .bx em, .tot { min-width: calc(var(--u) * 66); min-height: calc(var(--u) * 31); padding: 0 calc(var(--u) * 10); border: 2px dashed #c9bd9f; border-radius: 999px; font: 700 calc(var(--u) * 21) / 1.4 var(--c-title); font-style: normal; text-align: center; color: var(--ink); box-sizing: border-box; }
    .bx .now em, .tot.now { border: 3px solid var(--c-teal); background: #fff; }
    .bx em.ok, .tot.ok { border: 3px solid #58a55c; }

    /* Division Using Play Money. */
    .kids { display: flex; justify-content: center; gap: calc(var(--u) * 5); }
    .kids > div { flex: 1; min-width: 0; display: grid; justify-items: center; gap: 1px; padding: calc(var(--u) * 2) calc(var(--u) * 1) calc(var(--u) * 3); border-radius: calc(var(--u) * 12); background: #fff; border: 2px solid var(--c-soft, var(--line)); }
    .kids img { width: calc(var(--u) * 25); height: calc(var(--u) * 25); }
    .kids span { display: flex; flex-wrap: wrap; justify-content: center; gap: 1px; min-height: calc(var(--u) * 8); padding: 0 1px; }
    .kids i { width: calc(var(--u) * 6); height: calc(var(--u) * 6); border-radius: 50%; background: #d79a45; box-shadow: inset 0 0 0 1px #9a6420; }
    .kids b { font: 700 calc(var(--u) * 13.5) / 1.1 var(--c-title); color: var(--c-deep); }
    .brief { display: flex; align-items: center; justify-content: space-between; gap: calc(var(--u) * 5); padding: calc(var(--u) * 3) calc(var(--u) * 9); border-radius: calc(var(--u) * 11); background: #fff; border: 2px solid var(--c-soft, var(--line)); font: 700 calc(var(--u) * 13.5) var(--c-title); color: var(--c-deep); }
    .brief span { display: inline-flex; align-items: center; gap: calc(var(--u) * 2); }
    .brief img { width: calc(var(--u) * 18); height: calc(var(--u) * 18); }
    .brief b { color: var(--ink); white-space: nowrap; }
    .deal { min-height: calc(var(--u) * 36); padding: 0 calc(var(--u) * 12); border-radius: calc(var(--u) * 12); border: 2px solid var(--c-teal); background: var(--c-sun); font-size: calc(var(--u) * 14.5); font-weight: 700; color: var(--c-deep); }
    .deal:disabled { opacity: .45; }
    .rest { font: 700 calc(var(--u) * 14.5) var(--c-title); color: var(--ink); }
    .long { display: flex; gap: calc(var(--u) * 12); align-items: center; padding: calc(var(--u) * 5) calc(var(--u) * 12); text-align: left; }
    .work { position: relative; padding-left: calc(var(--u) * 22); font: 700 calc(var(--u) * 17) / 1.16 var(--c-title); }
    .work p { display: grid; grid-template-columns: repeat(2, calc(var(--u) * 24)); text-align: center; position: relative; }
    .work b { font-weight: 700; min-height: 1.16em; }
    .work .two { grid-column: span 2; letter-spacing: .48em; padding-right: 0; text-align: right; }
    .work .by { position: absolute; left: calc(var(--u) * 4); top: 1.16em; }
    .work .n { border-top: 2.5px solid var(--ink); border-left: 2.5px solid var(--ink); border-top-left-radius: 6px; margin-left: -2.5px; }
    .work .top small { position: absolute; left: 100%; white-space: nowrap; font-size: .85em; padding-left: 4px; }
    .work .m { border-bottom: 1.5px solid #8b9a94; }
    .work .m::before { content: "−"; position: absolute; left: calc(var(--u) * -9); }
    .work .dn { color: #58a55c; }
    .long .side { flex: 1; font-size: calc(var(--u) * 14); }
    .long .side .now { background: var(--c-sun); border-radius: calc(var(--u) * 8); padding: calc(var(--u) * 3) calc(var(--u) * 7); margin-left: calc(var(--u) * -7); }

    /* Ladder Method: the lines that stand, the lines across, and a dot where they meet. */
    .lad { width: 100%; display: block; box-sizing: border-box; background: #fff; border: 2px solid var(--c-soft, var(--line)); border-radius: calc(var(--u) * 18); }
    .lad .v { stroke: #b5782a; stroke-width: 5; stroke-linecap: round; }
    .lad .a { stroke: #2f7d5b; stroke-width: 5; stroke-linecap: round; }
    .dot { cursor: pointer; }
    .dot circle { fill: #fff; stroke: var(--c-deep); stroke-width: 2.6; }
    .dot.on circle { fill: var(--c-deep); }
    .dot text { font: 700 10px var(--font); fill: #fff; pointer-events: none; }

    /* The box on the floor. */
    .call { display: flex; align-items: center; justify-content: center; gap: calc(var(--u) * 10); padding-block: calc(var(--u) * 4); }
    .call .lb { flex: none; width: calc(var(--u) * 36); height: calc(var(--u) * 36); color: var(--c-teal); display: grid; place-items: center; }
    .call .lb img { height: calc(var(--u) * 40); }
    .call b { font: 700 calc(var(--u) * 18) / 1.25 var(--c-title); }
    .call em { font-style: normal; font-size: 1.3em; color: var(--c-deep); overflow-wrap: anywhere; }
    .flip { transform: scaleX(-1); }
    .floor { display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 7); }
    .floor.five { grid-template-columns: repeat(5, 1fr); gap: calc(var(--u) * 5); }
    .floor button { position: relative; height: calc(var(--u) * 92); padding: 0; border-radius: calc(var(--u) * 15); border: 2px solid var(--c-soft, var(--line)); background: #fff; font-size: calc(var(--u) * 38); font-weight: 700; color: var(--ink); }
    .floor.five button { height: calc(var(--u) * 56); border-radius: calc(var(--u) * 12); font-size: calc(var(--u) * 26); }
    .floor.five button.long { font-size: calc(var(--u) * 19); }
    .floor button.on { background: var(--c-sun); border: 3px solid var(--c-teal); color: var(--c-deep); }
    .mk { position: absolute; right: calc(var(--u) * 3); bottom: calc(var(--u) * 2); width: calc(var(--u) * 34); height: calc(var(--u) * 34); color: var(--c-teal); display: grid; place-items: center; }
    .mk img { height: calc(var(--u) * 46); margin-bottom: calc(var(--u) * 14); }
    .five .mk { width: calc(var(--u) * 24); height: calc(var(--u) * 24); right: 1px; bottom: 1px; }
    .five .mk img { height: calc(var(--u) * 34); margin-bottom: calc(var(--u) * 12); }
    .lb svg, .mk svg { width: 100%; height: 100%; fill: none; }
    .call .tw { flex: none; height: calc(var(--u) * 42); margin-left: calc(var(--u) * 2); transform-origin: 50% 90%; }
    .floor button { overflow: visible; }
    .floor.full button.on { box-shadow: 0 0 0 calc(var(--u) * 3) color-mix(in srgb, var(--c-sun) 70%, #fff), 0 0 calc(var(--u) * 14) var(--c-sun); }
    .ring, .puff { position: absolute; inset: 0; pointer-events: none; border-radius: inherit; }
    .ring { border: calc(var(--u) * 3) solid var(--c-teal); opacity: 0; }
    .puff b { position: absolute; left: 50%; top: 50%; width: calc(var(--u) * 9); height: calc(var(--u) * 9); margin: calc(var(--u) * -4.5); background: #f2a516; clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%); opacity: 0; }

    /* Number Wheel. */
    .whl { width: 100%; display: block; background: #fff; border: 2px solid var(--c-soft, var(--line)); border-radius: calc(var(--u) * 18); box-sizing: border-box; }
    .whl text { font: 700 10px var(--font); letter-spacing: .06em; text-anchor: middle; fill: #4b3a12; pointer-events: none; }
    .whl .r0 { fill: #f1e7ff; stroke: #7a5ab5; stroke-width: 3; }
    .whl .r1 { fill: #dff1e4; stroke: #2f7d5b; stroke-width: 3; }
    .whl .r2 { fill: #fdeccd; stroke: #b5782a; stroke-width: 3; }
    .whl .tap { cursor: pointer; }
    .whl image { cursor: pointer; }
    .whl image.out { opacity: .4; }
    .whl image.on { filter: drop-shadow(0 0 2px #146b60) drop-shadow(0 0 2px #146b60); }
    .pvb { display: flex; gap: calc(var(--u) * 8); }
    .pvb span { flex: 1; display: grid; gap: 1px; text-align: center; }
    .pvb small { font: 700 max(9px, calc(var(--u) * 10.5)) var(--font); letter-spacing: .05em; color: #8a5a00; }
    .pvb b { height: calc(var(--u) * 38); display: grid; place-items: center; border-radius: calc(var(--u) * 12); border: 2px solid var(--c-soft, var(--line)); background: #fff; font: 700 calc(var(--u) * 24) var(--c-title); }
    .pvb b.now { border: 3px solid var(--c-teal); }

    /* Number Diary: a page for the tens and a page for the ones. */
    .book { display: flex; gap: calc(var(--u) * 12); padding: 0 calc(var(--u) * 6); }
    .leaf { flex: 1; display: grid; justify-items: center; gap: calc(var(--u) * 2); padding: calc(var(--u) * 12) calc(var(--u) * 6) calc(var(--u) * 8); border-radius: calc(var(--u) * 12); background: linear-gradient(#8d9893, #8d9893) 28% calc(var(--u) * 6) / calc(var(--u) * 14) 3px no-repeat, linear-gradient(#8d9893, #8d9893) 72% calc(var(--u) * 6) / calc(var(--u) * 14) 3px no-repeat, #fff; border: 3px solid #2f7d5b; box-shadow: 5px 5px 0 -2px #fff, 5px 5px 0 0 #2f7d5b66; }
    .leaf.l1 { border-color: #b5782a; box-shadow: 5px 5px 0 -2px #fff, 5px 5px 0 0 #b5782a66; }
    .leaf .lab { font: 700 max(10px, calc(var(--u) * 12)) var(--font); letter-spacing: .06em; color: #2f7d5b; }
    .leaf.l1 .lab { color: #8a5a00; }
    .leaf b { font: 700 calc(var(--u) * 76) / 1.05 var(--c-title); color: var(--ink); }
    .leaf div { display: flex; gap: calc(var(--u) * 10); }
    .leaf button { width: calc(var(--u) * 52); height: calc(var(--u) * 42); border-radius: calc(var(--u) * 13); border: 2px solid var(--c-teal); background: var(--c-sun); font: 700 calc(var(--u) * 24) / 1 var(--font); color: var(--c-deep); }

    /* Toss the Ball and the Basket Game: the children in a circle. */
    .ring-k { position: relative; height: calc(var(--u) * 190); padding: 0; overflow: hidden; }
    .ring-k > img { position: absolute; width: calc(var(--u) * 42); height: calc(var(--u) * 42); transform: translateX(-50%); }
    .ball { position: absolute; left: 50%; top: 56%; width: calc(var(--u) * 120); height: calc(var(--u) * 120); margin: calc(var(--u) * -60) 0 0 calc(var(--u) * -60); display: grid; place-items: center; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ffd873, #f2b01e 62%, #d4920a); color: #3d2a00; }
    .ball b { font: 700 calc(var(--u) * 29) var(--c-title); white-space: nowrap; }
    .bsk .you { filter: drop-shadow(0 0 4px #ffb92e) drop-shadow(0 0 3px #ffb92e); }
    .basket { position: absolute; width: calc(var(--u) * 62); height: calc(var(--u) * 50); padding: 0; border: 0; background: none; transform: translateX(-50%); }
    .basket svg { width: 100%; height: 100%; }
    .basket.big { z-index: 2; transform: translate(-50%, -50%) scale(2.4); }
    .bsk.zoom > img { opacity: .35; }
    .glow { position: absolute; left: 50%; top: 50%; width: calc(var(--u) * 200); height: calc(var(--u) * 200); margin: calc(var(--u) * -100) 0 0 calc(var(--u) * -100); border-radius: 50%; background: radial-gradient(circle, rgb(255 214 102 / .95) 0, rgb(255 196 60 / .55) 38%, rgb(255 196 60 / 0) 70%); pointer-events: none; }
    .spark { position: absolute; z-index: 3; font-style: normal; font-size: calc(var(--u) * 17); line-height: 1; color: #f2a516; text-shadow: 0 0 6px #ffe08a; pointer-events: none; }
    .got { display: flex; align-items: center; gap: calc(var(--u) * 11); }
    .got > svg { flex: none; width: calc(var(--u) * 50); height: calc(var(--u) * 40); }
    .got .told { text-align: left; font-size: calc(var(--u) * 16); }
    .lcard { flex: none; transform: rotate(-4deg); padding: calc(var(--u) * 2) calc(var(--u) * 13); border-radius: calc(var(--u) * 11); background: #fff; border: 3px solid var(--c-teal); font: 700 calc(var(--u) * 34) / 1.2 var(--c-title); color: var(--c-deep); }
    @media (prefers-reduced-motion: no-preference) {
      .ball { animation: fly .55s cubic-bezier(.3, 1.2, .5, 1); }
      @keyframes fly { from { transform: translate(calc(var(--u) * -70), calc(var(--u) * -70)) scale(.35); } to { transform: none; } }
      .basket { transition: left .3s ease, top .3s ease; }
      .basket.ready { animation: hop .7s ease-in-out infinite alternate; }
      .bsk > img { transition: opacity .45s ease; }
      .basket.big { transition: left .55s cubic-bezier(.3, 1.3, .5, 1), top .55s cubic-bezier(.3, 1.3, .5, 1), transform .55s cubic-bezier(.3, 1.3, .5, 1); }
      .basket.big.ready { animation: wiggle 1.4s ease-in-out .6s infinite; }
      @keyframes wiggle {
        0%, 32%, 100% { transform: translate(-50%, -50%) scale(2.4) rotate(0); }
        6% { transform: translate(-50%, -50%) scale(2.5) rotate(-9deg); }
        13% { transform: translate(-50%, -50%) scale(2.5) rotate(8deg); }
        20% { transform: translate(-50%, -50%) scale(2.45) rotate(-5deg); }
        26% { transform: translate(-50%, -50%) scale(2.4) rotate(3deg); }
      }
      .basket.big.tip { animation: tip .38s ease-in forwards; }
      /* The floor box: Letter and Number Jump / Twister. */
      .floor button.on { animation: press .42s cubic-bezier(.3, 1.6, .5, 1); }
      @keyframes press { 30% { transform: scale(.9); } 65% { transform: scale(1.04); } }
      .floor.full button.on { animation: press .42s cubic-bezier(.3, 1.6, .5, 1), shine 1.1s ease-in-out .45s infinite alternate; }
      @keyframes shine { to { box-shadow: 0 0 0 calc(var(--u) * 4) color-mix(in srgb, var(--c-sun) 85%, #fff), 0 0 calc(var(--u) * 24) var(--c-sun); } }
      .mk.leap img { animation: leap .6s cubic-bezier(.25, .8, .35, 1) both; transform-origin: 50% 100%; }
      @keyframes leap {
        0% { transform: translate(-60%, -190%) scale(.7) rotate(-18deg); opacity: 0; }
        12% { opacity: 1; }
        62% { transform: translate(0, 0) scale(1.08, .78) rotate(0); }
        80% { transform: translateY(-8%) scale(.94, 1.08); }
        100% { transform: none; }
      }
      .mk.stamp { animation: stamp .45s cubic-bezier(.3, 1.4, .5, 1) both; }
      @keyframes stamp { 0% { transform: scale(2.4) rotate(-25deg); opacity: 0; } 55% { transform: scale(.8) rotate(0); opacity: 1; } 78% { transform: scale(1.1); } 100% { transform: none; } }
      .ring { animation: ripple .65s ease-out .25s; }
      @keyframes ripple { from { transform: scale(.75); opacity: .9; } to { transform: scale(1.3); opacity: 0; } }
      .puff b { animation: puff .7s ease-out .3s; }
      @keyframes puff { 0% { transform: translate(0, 0) scale(.3); opacity: 1; } 100% { transform: translate(calc(var(--x) * var(--u) * 46), calc(var(--y) * var(--u) * 40)) scale(1) rotate(90deg); opacity: 0; } }
      .lb:not(.still)[data-l='jump'] { animation: bob .8s ease-in-out infinite; }
      @keyframes bob { 50% { transform: translateY(calc(var(--u) * -7)) scale(1.04, .96); } }
      .lb:not(.still)[data-l$='hand'] { animation: wave 1.3s ease-in-out infinite; transform-origin: 50% 95%; }
      @keyframes wave { 0%, 60%, 100% { transform: rotate(0); } 12% { transform: rotate(-16deg); } 26% { transform: rotate(14deg); } 40% { transform: rotate(-10deg); } }
      .lb:not(.still)[data-l$='foot'] { animation: tap 1s ease-in-out infinite; transform-origin: 20% 95%; }
      @keyframes tap { 0%, 50%, 100% { transform: rotate(0); } 18% { transform: rotate(-14deg); } 34% { transform: rotate(0); } 42% { transform: rotate(-8deg); } }
      .call .tw { transition: transform .45s cubic-bezier(.3, 1.5, .5, 1); }
      .call .tw.done { animation: wobble .8s ease-in-out, spin .7s ease-in-out .8s; }
      @keyframes wobble { 20% { transform: rotate(-16deg); } 40% { transform: rotate(14deg); } 60% { transform: rotate(-10deg); } 80% { transform: rotate(6deg); } }
      @keyframes spin { from { transform: rotate(0) scale(1); } 50% { transform: rotate(180deg) scale(1.15); } to { transform: rotate(360deg) scale(1); } }
      @keyframes tip { to { transform: translate(-50%, -58%) scale(2.65) rotate(-20deg); } }
      .glow { animation: glowin .5s ease-out, glow 1.2s ease-in-out .5s infinite alternate; }
      @keyframes glowin { from { transform: scale(.2); opacity: 0; } }
      @keyframes glow { from { transform: scale(.88); opacity: .75; } to { transform: scale(1.08); opacity: 1; } }
      .spark { animation: twinkle 1.3s ease-in-out infinite; }
      @keyframes twinkle { 0%, 100% { transform: scale(.3) rotate(0); opacity: 0; } 50% { transform: scale(1.1) rotate(45deg); opacity: 1; } }
      @keyframes hop { from { transform: translateX(-50%); } to { transform: translateX(-50%) translateY(calc(var(--u) * -7)); } }
      .lcard { animation: pop .3s cubic-bezier(.3, 1.5, .5, 1); }
      @keyframes pop { from { transform: scale(.3); } }
      .grid .bad { animation: no .3s; }
      @keyframes no { 25% { transform: translateX(-3px); } 75% { transform: translateX(3px); } }
    }
  `,
})
export class TarlBoard implements OnInit {
  readonly kind = input.required<BoardKind>();
  readonly item = input.required<SetItem>();
  readonly items = input<SetItem[]>([]);
  readonly at = input(0);
  /** What is typed on the pad so far, and the box of a worked sum it goes in. */
  readonly typed = input('');
  readonly step = input(0);
  readonly locked = input(false);
  /** A second try: the basket has already stopped. */
  readonly again = input(false);
  readonly wait = input(false);
  readonly english = input(false);
  /** The teacher's recording of this question is playing: the numbers light up along with it. */
  readonly playing = input(false);
  /** The child wants to hear the teacher (only when the question has a recording). */
  readonly listen = output<void>();
  readonly value = model('');

  readonly icon = subjectIcon;
  readonly ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  readonly most = STONES;
  readonly larger = 'translate(163 99) scale(1.4) translate(-163 -99)';
  readonly ball = ballSum;
  readonly sentence = ballSentence;
  readonly players = [[14, 22], [36, 4], [64, 4], [86, 22]];
  readonly circleKids = [[18, 30], [36, 5], [64, 5], [82, 30], [66, 55], [34, 55]];
  /** The child who plays: the basket stops here. */
  readonly you = 4;
  readonly pages = [{ i: 0, en: 'TENS', fil: 'SAMPUAN' }, { i: 1, en: 'ONES', fil: 'ISAHAN' }] as const;
  readonly off = computed(() => this.locked() || this.wait());
  readonly z = (n: number | undefined) => splitZeros(n ?? 0);
  readonly product = (x: SetItem) => zerosProduct(x.total ?? 0, x.take ?? 0);

  // ---------- reading along a chart ----------
  readonly path = computed(() => this.item().answer.split(/\s+/).filter(Boolean));
  readonly order = computed(() => new Map(this.path().map((v, i) => [Number(v), i])));
  readonly read = signal(0);
  readonly lit = signal(-1);
  readonly bad = signal(-1);
  /** The number shown large under the chart: the one that is lit, or the last one read. */
  readonly shownAt = computed(() => Math.max(0, this.lit() >= 0 ? this.lit() : Math.min(this.read(), this.path().length) - 1));
  readonly pattern = computed(() => patternOf(this.item().ask));
  readonly places = computed(() => chartPlaces(this.item().groups ?? 2));
  readonly expRows = computed(() => this.ten.slice((this.item().total ?? 1) - 1, this.item().take ?? 9));
  readonly blanks = computed(() => blankCells(this.items().length ? this.items() : [this.item()], this.items().length ? this.at() : 0));
  readonly lines = computed(() => (this.items().length ? patternLines(this.items(), this.at()) : [0]));

  rows(withPad: boolean): number[] {
    return chartRows(this.item().total ?? 1, withPad);
  }

  /** The numbers light up one by one: along the teacher's recording, or at a calm pace when there is none. */
  hear(): void {
    if (this.item().audioId) this.listen.emit();
    else this.light(LIGHT_MS);
  }

  private light(ms: number): void {
    const n = this.path().length;
    for (let i = 0; i < n; i++) this.later(() => this.lit.set(i), i * ms);
    this.later(() => this.lit.set(-1), n * ms);
  }

  /** The next number of the pattern goes on; any other only shakes (nothing is marked wrong while reading). */
  tapPath(k: number): void {
    if (this.off() || this.lit() >= 0 || k < this.read() || k < 0) return;
    if (k !== this.read()) {
      this.bad.set(k);
      this.later(() => this.bad.set(-1), 350);
      return;
    }
    this.read.set(k + 1);
    if (k + 1 === this.path().length) this.value.set(this.path().join(' '));
  }

  // ---------- dividing on the chart ----------
  readonly circle = signal<number | null>(null);

  /** The circle goes to the number of the row nearest the finger. */
  slide(e: PointerEvent): void {
    if (this.off() || (e.type === 'pointermove' && !e.buttons)) return;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const row = (e.currentTarget as HTMLElement).querySelector('[data-c]')?.getBoundingClientRect();
    if (!row || e.clientY < row.top - row.height * 0.6 || e.clientY > row.bottom + row.height * 0.6) return;
    const c = Math.floor(((e.clientX - box.left) / box.width) * 11);
    this.circle.set(Math.min(10, Math.max(1, c)));
    this.value.set('');
  }

  pickTop(c: number): void {
    if (this.off()) return;
    this.value.set(String(c));
  }

  // ---------- worked sums ----------
  readonly steps = computed(() => stepsOf(this.kind(), this.item()));
  readonly division = computed(() => longDivision(this.item().total ?? 0, this.item().groups ?? 1));
  readonly given = signal(0);
  readonly left = computed(() => (this.item().total ?? 0) - this.given() * (this.item().groups ?? 1));

  filled(i: number): boolean {
    return this.locked() || i < this.step();
  }

  /** What stands in box i: its answer once it is right, what is typed while it is open. */
  shownIn(i: number): string {
    return this.filled(i) ? this.steps()[i].answer : i === this.step() ? this.typed() : '';
  }

  boxAt(i: number): string {
    return this.shownIn(i) || (i === this.step() ? '?' : '');
  }

  /** A number in the frame's three columns. */
  cols(n: string): string[] {
    return n.padStart(3, ' ').slice(-3).split('').map((c) => c.trim());
  }

  tensOf(it: SetItem): number {
    return (it.total ?? 0) - ((it.total ?? 0) % 10);
  }

  doing(does: string | undefined): string {
    return does === 'divide' ? this.tr('Divide', 'Hatiin') : does === 'multiply' ? this.tr('Multiply', 'I-multiply') : this.tr('Subtract', 'Ibawas');
  }

  deal(): void {
    if (!this.off() && this.left() >= (this.item().groups ?? 1)) this.given.update((g) => g + 1);
  }

  /** The question is only the numbers (a story of the teacher's own is shown above them). */
  readonly autoPrompt = computed(() => /^\d+ × \d+ = \?$/.test(this.item().prompt.trim()));

  // ---------- dots, stones and the box on the floor ----------
  readonly marks = signal<number[]>([]);
  readonly standing = computed(() => this.spread(this.item().total ?? 1, 163, 52));
  readonly across = computed(() => this.spread(this.item().take ?? 1, 75, 34));
  readonly dot = computed(() => Math.min(9.5, 46 / Math.max(this.item().total ?? 1, (this.item().take ?? 1) * 1.1)  + 3.4));

  private spread(n: number, middle: number, gap: number): number[] {
    const g = Math.min(gap, (middle * 1.72) / Math.max(1, n - 1));
    return Array.from({ length: n }, (_, i) => Math.round((middle + (i - (n - 1) / 2) * g) * 10) / 10);
  }

  mark(k: number): void {
    if (this.off()) return;
    this.marks.update((m) => (m.includes(k) ? m.filter((x) => x !== k) : [...m, k]));
  }

  readonly limbsOf = computed(() => limbs(this.kind(), this.item().ask === 'twister'));
  /** Which call the child is on (the last one stays once all are done). */
  readonly calling = computed(() => Math.min(this.marks().length, this.calls() - 1));
  private readonly calls = computed(() => this.path().length);

  /** Every call has its card. */
  readonly floorFull = computed(() => this.calls() > 0 && this.marks().length >= this.calls());
  /** The twister's guide: a little more twisted with each card placed. */
  readonly twist = computed(() => {
    const t = Math.min(4, this.marks().length);
    const turn = [0, -10, 14, -18, 22][t];
    const skew = [0, 6, -8, 10, -12][t];
    return `rotate(${turn}deg) skewX(${skew}deg) scaleY(${1 + t * 0.05})`;
  });

  limbText(i: number): string {
    return limbName(this.limbsOf()[i] ?? 'jump', this.english());
  }

  /** What is called: the number in words, a letter in its small form, or nothing to read when the teacher says it. */
  callText(i: number): string {
    const it = this.item();
    const own = this.path()[i] ?? '';
    if (it.audioId && it.ask !== 'twister' && !this.locked() && !this.marks().length) return '…';
    if (this.kind() === 'letterjump') return own.toLowerCase();
    return (it.ask === 'twister' ? it.prompt.split(', ')[i] : it.prompt.split('\n')[0]) ?? own;
  }

  /** One card a call; the last card taken can be changed with a tap on it or on another. */
  step3(i: number): void {
    if (this.off()) return;
    const m = this.marks();
    const full = m.length >= this.calls();
    this.marks.set(m.includes(i) ? m.filter((x) => x !== i) : [...(full ? m.slice(0, -1) : m), i]);
    const cards = this.item().cards ?? [];
    this.value.set(this.marks().length === this.calls() ? this.marks().map((k) => cards[k]).join(' ') : '');
  }

  // ---------- Number Wheel ----------
  readonly put = signal<[number, number, number]>([0, 0, 0]);
  readonly digits = computed(() => wheelDigits(Number(this.item().answer) || 0));
  readonly stones = computed(() => {
    if (this.item().ask === 'make') return stonePlaces(this.locked() ? this.digits() : this.put());
    const d = this.digits();
    return stonePlaces([...d, Math.max(0, STONES - this.sum(d))]);
  });

  sum(d: readonly number[]): number {
    return d.reduce((a, b) => a + b, 0);
  }

  stone(ring: 0 | 1 | 2): void {
    if (this.off() || this.item().ask !== 'make' || this.sum(this.put()) >= STONES) return;
    this.setStones(ring, 1);
  }

  tapStone(i: number, ring: number, e: Event): void {
    e.stopPropagation();
    if (this.off()) return;
    if (this.item().ask !== 'make') this.mark(i);
    else this.setStones(ring as 0 | 1 | 2, -1);
  }

  private setStones(ring: 0 | 1 | 2, by: number): void {
    this.put.update((p) => p.map((n, i) => (i === ring ? n + by : n)) as [number, number, number]);
    const [h, t, o] = this.put();
    const n = h * 100 + t * 10 + o;
    this.value.set(n ? String(n) : '');
  }

  placeNames(three: boolean): string[] {
    const all = [this.tr('HUNDREDS', 'DAANAN'), this.tr('TENS', 'SAMPUAN'), this.tr('ONES', 'ISAHAN')];
    return three ? all : all.slice(1);
  }

  frameDigit(i: number, three: boolean): string {
    const at = three ? i : i + 1;
    if (this.item().ask === 'make') return String((this.locked() ? this.digits() : this.put())[at]);
    return this.locked() ? String(this.digits()[at]) : (this.typed()[i] ?? '');
  }

  // ---------- Number Diary ----------
  readonly leaf = signal<[number, number]>([0, 0]);

  turn(page: 0 | 1, by: 1 | -1): void {
    if (this.off()) return;
    this.leaf.update((l) => l.map((n, i) => (i === page ? (n + by + 10) % 10 : n)) as [number, number]);
    const n = this.leaf()[0] * 10 + this.leaf()[1];
    this.value.set(n ? String(n) : '');
  }

  // ---------- Basket Game ----------
  readonly holder = signal(0);
  readonly stopped = signal(false);
  readonly taken = signal(false);
  /** The basket has come to the middle, big; `tipping` while it tips the card out after the tap. */
  readonly zoomed = signal(false);
  readonly tipping = signal(false);
  /** Little sparkles around the big basket: left %, top %, delay. */
  readonly sparks = [[24, 18, 0], [74, 14, 400], [84, 62, 800], [18, 70, 250], [62, 84, 600], [40, 8, 1000]];
  readonly letterCard = computed(() => {
    const l = this.item().cards?.[0] ?? '';
    return l === l.toLowerCase() ? l : `${l[0] ?? ''}${l.slice(1).toLowerCase()} ${l.toLowerCase()}`;
  });

  /** The basket goes around to the clapping and stops at the child. */
  private pass(): void {
    const hops = this.circleKids.length + this.you;
    for (let i = 1; i <= hops; i++) {
      this.later(() => {
        this.holder.set(i % this.circleKids.length);
        void new Audio('sounds/clap.wav').play().catch(() => undefined);
      }, i * PASS_MS);
    }
    this.later(() => this.stopped.set(true), hops * PASS_MS + 250);
    this.later(() => this.zoomed.set(true), hops * PASS_MS + 700);
  }

  take(): void {
    if (this.off() || !this.stopped() || this.taken() || this.tipping()) return;
    const open = () => {
      this.taken.set(true);
      this.value.set('open');
      if (this.item().audioId) this.listen.emit();
    };
    // The basket tips the card out first, unless the device asks for less motion.
    if (!this.zoomed() || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return open();
    this.tipping.set(true);
    this.later(open, 380);
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
    effect(() => {
      if (!this.playing()) return;
      untracked(() => {
        const n = this.path().length;
        if (n > 1 && (this.kind() === 'expchart' || this.item().ask === 'read')) this.light(Math.max(250, ((this.item().audioSeconds ?? n * 0.75) * 1000) / n));
      });
    });
  }

  ngOnInit(): void {
    this.value.set('');
    if (this.kind() !== 'basket') return;
    if (this.again() || this.locked()) {
      this.holder.set(this.you);
      this.stopped.set(true);
      this.taken.set(true);
      this.value.set('open');
    } else this.later(() => this.pass(), 300);
  }

  tr(en: string, fil: string): string {
    return this.english() ? en : fil;
  }

  range(n: number): number[] {
    return Array.from({ length: Math.max(0, Math.min(50, Math.floor(n) || 0)) }, (_, i) => i);
  }

  private timers: ReturnType<typeof setTimeout>[] = [];
  private later(run: () => void, ms: number): void {
    this.timers.push(setTimeout(run, ms));
  }
}

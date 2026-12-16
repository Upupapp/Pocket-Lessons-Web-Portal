import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CardMarks, NumMarks } from '../core/aha-cards';
import { AlpMarks } from '../core/alpabasa';
import { Heads, Item, PARTS, ToolName, ToolText, newIn } from '../core/assessment-tools';

/**
 * One of AHA's assessment cards, to read: while a teacher edits it, an older version of it, or the card a child was
 * tested on with what the teacher marked. With `original`, the items that AHA's original does not have are pointed out;
 * with `marks`, what the child read or answered right.
 */
@Component({
  selector: 'pl-tool-card',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.lang]': 'lang()' },
  template: `
    @let h = heads();
    @switch (tool()) {
      @case ('literacy') {
        <section data-part="story">
          <header><h4>{{ h['story'] }}</h4>@if (lit(); as m) { <span class="st" [class.ok]="m.story">{{ m.story ? 'Read' : 'Not read' }}</span> }</header>
          <div class="story">@for (p of of('story'); track $index) { <p [class.new]="fresh()['story'][$index]">{{ p }}</p> }</div>
        </section>
        <section data-part="questions">
          @if (h['questions']) { <header><h4>{{ h['questions'] }}</h4></header> }
          <ol>@for (q of of('questions'); track $index) { <li [class.new]="fresh()['questions'][$index]"><span>{{ q }}</span><ng-container [ngTemplateOutlet]="answer" [ngTemplateOutletContext]="{ ok: right('questions', $index) }" /></li> }</ol>
        </section>
        <section data-part="paragraph">
          <header><h4>{{ h['paragraph'] }}</h4>@if (lit(); as m) { <span class="st" [class.ok]="m.paragraph">{{ m.paragraph ? 'Read' : 'Not read' }}</span> }</header>
          <div class="para">@for (p of of('paragraph'); track $index) { <span [class.new]="fresh()['paragraph'][$index]">{{ p }}</span> }</div>
        </section>
        @for (part of ['words', 'letters']; track part) {
          <section [attr.data-part]="part">
            <header><h4>{{ h[part] }}</h4>@if (lit()) { <span class="st">{{ count(part) }} of {{ of(part).length }} read</span> }</header>
            <div class="tiles" [class]="'tiles ' + part">
              @for (w of of(part); track $index) { <span class="tile" [class.on]="read(part, $index)" [class.new]="fresh()[part][$index]">{{ w }}@if (read(part, $index)) { <span class="sr-only"> (read)</span> }</span> }
            </div>
          </section>
        }
      }
      @case ('numeracy') {
        <p class="set">{{ h['title'] }}</p>
        <div class="num">
          @for (part of ['oneDigit', 'twoDigit']; track part) {
            <section [attr.data-part]="part">
              <header><h4>{{ h[part] }}</h4>@if (num()) { <span class="st">{{ count(part) }} of {{ of(part).length }}</span> }</header>
              <div class="tiles pairs">
                @for (x of of(part); track $index) { <span class="tile" [class.on]="read(part, $index)" [class.new]="fresh()[part][$index]">{{ x }}@if (read(part, $index)) { <span class="sr-only"> (read)</span> }</span> }
              </div>
            </section>
          }
          <section data-part="subtraction">
            <header><h4>{{ h['subtraction'] }}</h4></header>
            @for (p of pairs('subtraction'); track $index) {
              <div class="sum-item" [class.new]="fresh()['subtraction'][$index]">
                <div class="sum" role="img" [attr.aria-label]="p[0] + ' minus ' + p[1]"><span>{{ p[0] }}</span><span><i aria-hidden="true">−</i>{{ p[1] }}</span></div>
                <ng-container [ngTemplateOutlet]="answer" [ngTemplateOutletContext]="{ ok: right('subtraction', $index) }" />
              </div>
            }
          </section>
          <section data-part="division">
            <header><h4>{{ h['division'] }}</h4></header>
            @for (p of pairs('division'); track $index) {
              <div class="sum-item" [class.new]="fresh()['division'][$index]">
                <div class="div" role="img" [attr.aria-label]="p[0] + ' divided by ' + p[1]"><span class="dv">{{ p[1] }}</span><span class="dd">{{ p[0] }}</span></div>
                <ng-container [ngTemplateOutlet]="answer" [ngTemplateOutletContext]="{ ok: right('division', $index) }" />
              </div>
            }
          </section>
        </div>
        <section data-part="problems">
          <header><h4>{{ h['problems'] }}</h4></header>
          <ol>@for (q of of('problems'); track $index) { <li [class.new]="fresh()['problems'][$index]"><span>{{ q }}</span><ng-container [ngTemplateOutlet]="answer" [ngTemplateOutletContext]="{ ok: right('problems', $index) }" /></li> }</ol>
        </section>
      }
      @case ('alpabasa') {
        <section data-part="pa">
          <header><h4>{{ h['pa'] }}</h4></header>
          @for (s of skills(); track $index; let si = $index) {
            <div class="skill">
              <span class="sk"><b>{{ s.slide }}</b><small>{{ s.name }}</small></span>
              <span class="its">
                @for (i of [si * 2, si * 2 + 1]; track i) {
                  <span class="it" [class.new]="fresh()['pa'][i]">{{ of('pa')[i] }}<ng-container [ngTemplateOutlet]="point" [ngTemplateOutletContext]="{ m: alpMark('pa', i) }" /></span>
                }
              </span>
            </div>
          }
        </section>
        @for (part of ['small', 'capital']; track part) {
          <section [attr.data-part]="part">
            <header><h4>{{ h[part] }}</h4></header>
            <div class="tiles alpha">
              @for (x of of(part); track $index) { <span class="tile" [class.new]="fresh()[part][$index]">{{ x }}<ng-container [ngTemplateOutlet]="point" [ngTemplateOutletContext]="{ m: alpMark(part, $index) }" /></span> }
            </div>
          </section>
        }
        <div class="two">
          @for (part of ['decodable', 'sight']; track part) {
            <section [attr.data-part]="part">
              <header><h4>{{ h[part] }}</h4></header>
              <div class="its down">
                @for (x of of(part); track $index) { <span class="it" [class.new]="fresh()[part][$index]">{{ x }}<ng-container [ngTemplateOutlet]="point" [ngTemplateOutletContext]="{ m: alpMark(part, $index) }" /></span> }
              </div>
            </section>
          }
        </div>
      }
    }

    <!-- A question or a sum: answered right or not (only with marks). -->
    <ng-template #answer let-ok="ok">
      @if (ok !== null) { <span class="st" [class.ok]="ok">{{ ok ? 'Right' : 'Not right' }}</span> }
    </ng-template>
    <!-- An Alpabasa item's mark as AHA's file has it: 1 or 0, and 2, 1n, 1s or 0 for a letter. -->
    <ng-template #point let-m="m">
      @if (m) { <b class="pt" [class.ok]="m === '1' || m === '2'" [class.part]="m === '1n' || m === '1s'">{{ m }}</b> }
    </ng-template>
  `,
  styles: `
    :host {
      display: block; container-type: inline-size; background: var(--surface); border: 1px solid var(--line); border-radius: 16px;
      box-shadow: 0 1px 0 #fff inset, 0 18px 36px -30px rgba(14, 63, 54, .5); color: var(--ink); overflow: hidden;
    }
    section { padding: 14px 18px; display: grid; gap: 10px; align-content: start; min-width: 0; }
    section + section, .num + section, section + .two, .set + .num { border-top: 1px dashed var(--line); }
    header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; }
    h4 { margin: 0; font: 700 13.5px/1.3 var(--font); color: var(--title); letter-spacing: .02em; }
    .st { font-size: 12.5px; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
    .st.ok { color: var(--good); font-weight: 700; }
    .st.ok::before { content: ''; display: inline-block; width: 4px; height: 8px; margin: 0 7px 1px 2px; border: solid currentColor; border-width: 0 2px 2px 0; rotate: 45deg; }
    p, li, .para span, .it { overflow-wrap: anywhere; }
    .story { display: grid; gap: 8px; }
    .story p { font-size: 16.5px; line-height: 1.6; text-wrap: pretty; }
    ol { list-style: none; counter-reset: q; margin: 0; padding: 0; display: grid; gap: 7px; }
    li { counter-increment: q; display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; gap: 8px; align-items: baseline; font-size: 15.5px; line-height: 1.45; }
    li::before { content: counter(q) '.'; font-weight: 700; color: var(--title); }
    .para { display: grid; gap: 4px; text-align: center; font-size: 19px; line-height: 1.45; }
    .tiles { display: grid; gap: 7px; }
    .tiles.words { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .tiles.letters { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    .tiles.pairs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .tiles.alpha { grid-template-columns: repeat(auto-fill, minmax(46px, 1fr)); }
    .tile {
      position: relative; display: grid; justify-items: center; align-content: center; gap: 2px; min-height: 40px; padding: 5px 6px; border: 1px solid var(--line); border-radius: 10px;
      font: 700 18px/1.2 var(--font); text-align: center; overflow-wrap: anywhere; font-variant-numeric: tabular-nums;
    }
    .letters .tile { font-size: 22px; }
    .tile.on { background: var(--accent-tint); border-color: var(--accent); color: var(--title); }
    .tile.on::after { content: ''; position: absolute; top: 5px; right: 7px; width: 4px; height: 7px; border: solid var(--accent); border-width: 0 2px 2px 0; rotate: 45deg; }
    .set { padding: 12px 18px; font: 700 11.5px var(--font); letter-spacing: .12em; color: var(--muted); }
    .num { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .num section + section { border-top: 0; }
    .num section:nth-child(even) { border-left: 1px dashed var(--line); }
    .num section:nth-child(n + 3) { border-top: 1px dashed var(--line); }
    .sum-item { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; padding: 2px 0 4px; }
    .sum { display: grid; justify-items: end; font: 700 20px/1.3 var(--font); padding: 0 6px 2px 14px; border-bottom: 2px solid var(--ink); font-variant-numeric: tabular-nums; }
    .sum i { font-style: normal; margin-right: 8px; }
    .div { display: flex; align-items: flex-end; font: 700 20px var(--font); font-variant-numeric: tabular-nums; }
    .dv { padding-right: 5px; }
    .dd { border-left: 2px solid var(--ink); border-top: 2px solid var(--ink); border-top-left-radius: 9px; padding: 2px 8px 0; }
    .skill { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 6px 12px; align-items: center; }
    .sk { display: grid; }
    .sk b { font-size: 12px; letter-spacing: .04em; color: var(--title); }
    .sk small { font-size: 12px; color: var(--muted); }
    .its { display: flex; flex-wrap: wrap; gap: 6px; }
    .its.down { display: grid; }
    .it { display: inline-flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 10px; border: 1px solid var(--line); border-radius: 9px; font: 700 15.5px/1.3 var(--font); }
    .pt { font: 700 12px/1.5 var(--font); padding: 0 6px; border-radius: 6px; background: #eef1ee; color: var(--muted); }
    .pt.ok { background: var(--good-bg); color: var(--good); }
    .pt.part { background: var(--warn-bg); color: var(--warn); }
    .two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .two section + section { border-top: 0; border-left: 1px dashed var(--line); }
    /* Not in AHA's original: highlighted, as with a green marker. */
    .new { background: #d9eee2; border-radius: 6px; }
    .story p.new, li.new, .sum-item.new, .para .new { margin: 0 -7px; padding-inline: 7px; }
    .tile.new, .it.new { border-color: #9fc9b2; border-radius: 10px; }
    @container (max-width: 420px) {
      section { padding: 12px 14px; }
      .skill, .two { grid-template-columns: minmax(0, 1fr); }
      .two section + section { border-left: 0; border-top: 1px dashed var(--line); }
    }
  `,
})
export class ToolCard {
  readonly tool = input.required<ToolName>();
  readonly lang = input('fil');
  readonly heads = input.required<Heads>();
  readonly content = input.required<ToolText>();
  /** AHA's original, to point out what is different from it. */
  readonly original = input<ToolText | null>(null);
  /** What the teacher marked (a test already given). */
  readonly marks = input<CardMarks | NumMarks | AlpMarks | null>(null);

  readonly lit = computed(() => (this.tool() === 'literacy' ? (this.marks() as CardMarks | null) : null));
  readonly num = computed(() => (this.tool() === 'numeracy' ? (this.marks() as NumMarks | null) : null));
  readonly skills = computed(() => (this.heads()['skills'] as { slide: string; name: string }[] | undefined) ?? []);
  readonly fresh = computed<Record<string, boolean[]>>(() => {
    const was = this.original();
    return Object.fromEntries(PARTS[this.tool()].map((p) => [p.key, was ? newIn(this.of(p.key), was[p.key] ?? []) : []]));
  });

  of(part: string): Item[] {
    return this.content()[part] ?? [];
  }
  pairs(part: string): [number, number][] {
    return this.of(part) as [number, number][];
  }
  private marked(part: string): (number | boolean | string | null)[] {
    return ((this.marks() as unknown as Record<string, (number | boolean | string | null)[]> | null)?.[part] ?? []) as (number | boolean | string | null)[];
  }
  /** A word, letter or number the child read (its place on the card is marked). */
  read(part: string, i: number): boolean {
    return this.marked(part).includes(i);
  }
  count(part: string): number {
    return this.marked(part).length;
  }
  /** A question or sum answered right; null when no marks are shown. */
  right(part: string, i: number): boolean | null {
    return this.marks() ? this.marked(part)[i] === true : null;
  }
  /** An Alpabasa item's mark; "–" for one not given. */
  alpMark(part: string, i: number): string {
    if (!this.marks()) return '';
    const m = this.marked(part)[i];
    return m === null || m === undefined ? '–' : String(m);
  }
}

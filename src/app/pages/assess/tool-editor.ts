import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { AhaLang } from '../../core/aha-cards';
import { ApiError, api } from '../../core/api';
import { AllTools, Draft, Part, PARTS, TOOL_NAME, ToolInfo, ToolKey, ToolName, ToolText, changesIn, editedAt, readDraft, sameText, toDraft, toolPath } from '../../core/assessment-tools';
import { Confirm } from '../../core/confirm';
import { uid } from '../../core/models';
import { ProcessError, Processing, describeError } from '../../core/processing';
import { ToolCard } from '../../shared/tool-card';

const LANG_NAME: Record<AhaLang, string> = { fil: 'Filipino', ceb: 'Cebuano', en: 'English' };
const LANGS: Record<ToolName, AhaLang[]> = { literacy: ['fil', 'ceb', 'en'], numeracy: ['fil', 'en'], alpabasa: ['fil'] };

/**
 * "Edit the assessment tools" (Plan 14, steps 9 and 10; AHA's answer of 16 December 2026): a teacher changes the text of
 * a TaRL Literacy card, the numbers of a TaRL Numeracy card or the items of the Alpabasa test. The boxes are on the left;
 * on the right the card shows as it will look while it is edited. Each save is a version for the teacher's center, with
 * their name and the date; any version, and AHA's original, can be seen and used again. One size whatever is open, with
 * the two sides scrolling inside it; on a phone the card has a tab of its own.
 */
@Component({
  selector: 'pl-tool-editor',
  imports: [ToolCard],
  host: { style: 'display: contents' },
  template: `
    <dialog #dlg class="te" [class.closing]="closing()" aria-labelledby="te-title" (cancel)="$event.preventDefault(); close()" (close)="gone()">
      <div class="panel">
        <header class="head">
          <div>
            <h2 id="te-title" tabindex="-1">Edit the assessment tools</h2>
            <p>For every teacher of {{ all()?.center || 'your center' }}. Tests already given keep the card they were given on.</p>
          </div>
          <button type="button" class="x" (click)="close()" aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <div class="bar">
          <div class="seg" role="group" aria-label="Assessment">
            @for (t of toolNames; track t) { <button type="button" [class.on]="key().tool === t" [attr.aria-pressed]="key().tool === t" (click)="pick({ tool: t })">{{ toolName[t] }}</button> }
          </div>
          @if (langs().length > 1) {
            <div class="seg" role="group" aria-label="Language">
              @for (l of langs(); track l) { <button type="button" [class.on]="key().lang === l" [attr.aria-pressed]="key().lang === l" (click)="pick({ lang: l })">{{ langName[l] }}</button> }
            </div>
            <div class="seg" role="group" aria-label="Card">
              <span class="seg-l" aria-hidden="true">Card</span>
              @for (n of [1, 2, 3]; track n) {
                <button type="button" [class.on]="key().card === n" [attr.aria-pressed]="key().card === n" [attr.aria-label]="'Card ' + n + (isEdited(n) ? ' (edited)' : '')" (click)="pick({ card: n })">
                  <span class="w">Card&nbsp;</span>{{ n }}@if (isEdited(n)) { <span class="dot"></span> }
                </button>
              }
            </div>
          }
        </div>

        <nav class="tabs" aria-label="Edit or look at the versions">
          @if (info()?.canEdit !== false) { <button type="button" [class.on]="view() === 'edit'" [attr.aria-pressed]="view() === 'edit'" (click)="go('edit')">Edit</button> }
          <button type="button" class="card-tab" [class.on]="view() === 'card'" [attr.aria-pressed]="view() === 'card'" (click)="go('card')">See the card</button>
          <button type="button" [class.on]="view() === 'versions'" [attr.aria-pressed]="view() === 'versions'" (click)="go('versions')">Versions @if (edits()) { <span class="n">{{ edits() }}</span> }</button>
        </nav>

        <div class="body" [attr.data-view]="view()">
          @if (problem()) {
            <div class="state" role="alert"><p>{{ problem() }}</p><button type="button" class="btn btn-ghost" (click)="load()">Try again</button></div>
          } @else if (info(); as i) {
            <div class="left">
              @if (view() === 'versions' || looking()) {
                <ol class="vs">
                  @for (v of i.versions; track v.id) {
                    @if (v.content) {
                      <li>
                        <button type="button" class="v" [class.on]="seen() === v.id" [attr.aria-pressed]="seen() === v.id" (click)="see(v.id)">
                          <span class="v-t"><strong>Version {{ v.no }}</strong>@if (i.inUse === v.id) { <span class="pill pill-teal">In use</span> }</span>
                          <span class="v-by">{{ v.by }} · {{ when(v.at) }}</span>
                          <span class="v-what">{{ changed(v.content) }}</span>
                        </button>
                      </li>
                    } @else {
                      <li class="back">{{ v.by }} brought back AHA’s original · {{ when(v.at) }}</li>
                    }
                  }
                  <li>
                    <button type="button" class="v" [class.on]="seen() === ''" [attr.aria-pressed]="seen() === ''" (click)="see('')">
                      <span class="v-t"><strong>AHA’s original</strong>@if (!i.inUse) { <span class="pill pill-teal">In use</span> }</span>
                      <span class="v-by">As AHA made it. It is always kept.</span>
                    </button>
                  </li>
                </ol>
              } @else {
                <p class="lead">
                  @if (key().tool === 'alpabasa') {
                    Change what you need. Every item stays, and so does the scoring: AHA’s file has a column for each. AHA’s slides and Excel file are not changed.
                  } @else {
                    Change what you need. A box left empty is taken off the card.
                  }
                </p>
                @for (p of parts(); track p.key) {
                  <fieldset class="part" [class.wrong]="!!read().problems[p.key]" (focusin)="follow(p.key)">
                    <legend>{{ heading(p) }}</legend>
                    @switch (p.kind) {
                      @case ('text') {
                        <textarea class="textarea grow" [rows]="p.key === 'story' ? 6 : 4" [value]="draft()[p.key].join('\\n')" (input)="setText(p.key, $any($event.target).value)" [attr.aria-label]="heading(p)" [attr.lang]="key().lang"></textarea>
                        <span class="hint">{{ p.key === 'story' ? 'Each paragraph on its own line.' : 'Each line as it stands on the card.' }}</span>
                      }
                      @case ('lines') {
                        @for (x of draft()[p.key]; track $index; let n = $index) {
                          <label class="line"><span>{{ n + 1 }}.</span><textarea class="textarea grow" rows="2" [value]="x" (input)="set(p.key, n, $any($event.target).value)" [attr.aria-label]="p.one + ' ' + (n + 1)" [attr.lang]="key().lang"></textarea></label>
                        }
                      }
                      @case ('pairs') {
                        <div class="pairs">
                          @for (n of pairs(p.key); track n) {
                            <div class="pair">
                              <input class="input" inputmode="numeric" autocomplete="off" [maxLength]="p.long" [value]="draft()[p.key][n * 2]" (input)="set(p.key, n * 2, $any($event.target).value)" [attr.aria-label]="p.one + ' ' + (n + 1) + (p.key === 'division' ? ', the number divided' : ', the top number')" />
                              <span aria-hidden="true">{{ p.key === 'division' ? '÷' : '−' }}</span>
                              <input class="input" inputmode="numeric" autocomplete="off" [maxLength]="p.long" [value]="draft()[p.key][n * 2 + 1]" (input)="set(p.key, n * 2 + 1, $any($event.target).value)" [attr.aria-label]="p.one + ' ' + (n + 1) + (p.key === 'division' ? ', divided by' : ', the bottom number')" />
                            </div>
                          }
                        </div>
                      }
                      @default {
                        @if (p.key === 'pa') {
                          @for (s of skills(); track $index; let n = $index) {
                            <div class="skill">
                              <span><b>{{ s.slide }}</b><small>{{ s.name }}</small></span>
                              @for (k of [n * 2, n * 2 + 1]; track k) { <input class="input" autocomplete="off" [maxLength]="p.long" [value]="draft()['pa'][k]" (input)="set('pa', k, $any($event.target).value)" [attr.aria-label]="s.name + ', item ' + (k - n * 2 + 1)" /> }
                            </div>
                          }
                        } @else {
                          <div [class]="'boxes ' + p.key">
                            @for (x of draft()[p.key]; track $index; let n = $index) {
                              <input class="input" autocomplete="off" [attr.inputmode]="p.from === undefined ? null : 'numeric'" [maxLength]="p.long" [value]="x" (input)="set(p.key, n, $any($event.target).value)" [attr.aria-label]="p.one + ' ' + (n + 1)" [attr.lang]="key().lang" />
                            }
                          </div>
                        }
                      }
                    }
                    @if (read().problems[p.key]; as bad) { <p class="bad" role="alert">{{ bad }}</p> }
                    @if (canAdd(p)) { <button type="button" class="add" (click)="add(p, $event)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Add a {{ p.one }}</button> }
                  </fieldset>
                }
              }
            </div>
            <div class="right">
              <div class="see">
                <div>
                  <strong>{{ shown().title }}</strong>
                  <small>{{ shown().sub }}</small>
                </div>
                @if (shown().use && i.canEdit) { <button type="button" class="btn btn-primary btn-sm" (click)="use($event)">{{ seen() ? 'Use this version' : 'Bring back AHA’s original' }}</button> }
              </div>
              <pl-tool-card [tool]="key().tool" [lang]="key().lang" [heads]="i.heads" [content]="shown().text" [original]="i.original" />
            </div>
          } @else {
            <div class="state" role="status"><p>Opening the card…</p></div>
          }
        </div>

        <footer class="foot">
          <p aria-live="polite">{{ status() }}</p>
          <button type="button" class="btn btn-ghost" (click)="close()">{{ dirty() ? 'Cancel' : 'Close' }}</button>
          @if (info()?.canEdit) { <button type="button" class="btn btn-primary" [disabled]="!canSave()" (click)="save($event)">{{ key().tool === 'alpabasa' ? 'Save the items' : 'Save the card' }}</button> }
        </footer>
      </div>
    </dialog>
  `,
  styles: `
    .te { border: 0; padding: 0; background: transparent; width: 100%; height: 100%; max-width: none; max-height: none; overflow: hidden; color: var(--ink); }
    .te[open] { display: grid; place-items: center; }
    .te::backdrop { background: rgba(20, 27, 24, .45); animation: te-fade .2s ease both; }
    .te.closing::backdrop { animation: te-fade .16s ease reverse both; }
    /* One size, whatever is open: the two sides scroll inside it. */
    .panel {
      width: min(1180px, calc(100vw - 40px)); height: min(800px, calc(var(--screen-h, 100vh) - 40px)); display: grid; grid-template-rows: auto auto auto minmax(0, 1fr) auto;
      background: var(--surface); border-radius: 18px; overflow: hidden; box-shadow: 0 30px 70px -24px rgba(14, 40, 34, .55); animation: te-in .24s cubic-bezier(.16, 1, .3, 1) both;
    }
    .closing .panel { animation: te-out .16s ease-in both; }
    @keyframes te-in { from { opacity: 0; transform: translateY(12px) scale(.985); } }
    @keyframes te-out { to { opacity: 0; transform: translateY(8px) scale(.99); } }
    @keyframes te-fade { from { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .panel, .closing .panel, .te::backdrop { animation: none; } }

    .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 20px 22px 12px 26px; }
    h2 { font: 700 23px/1.2 var(--serif); color: var(--title); outline: none; }
    .head p { margin-top: 3px; font-size: 14px; color: var(--muted); }
    .x { flex: none; width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--line); background: var(--surface); color: var(--muted); display: grid; place-items: center; cursor: pointer; }
    .x svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; }
    .x:hover { color: var(--ink); border-color: var(--line-strong); }

    .bar { display: flex; flex-wrap: wrap; gap: 8px 14px; padding: 0 26px 12px; }
    .seg { display: inline-flex; border: 1px solid var(--line); border-radius: 999px; padding: 3px; background: var(--surface); gap: 2px; }
    .seg button { display: inline-flex; align-items: center; border: 0; background: none; border-radius: 999px; padding: 6px 13px; font: 600 13.5px var(--font); color: var(--muted); cursor: pointer; transition: background .15s, color .15s; white-space: nowrap; }
    .seg button:hover:not(.on) { color: var(--title); background: var(--accent-tint); }
    .seg button.on { background: var(--accent); color: #fff; }
    .seg-l { display: none; align-self: center; padding: 0 4px 0 10px; font-size: 13.5px; color: var(--muted); }
    .dot { width: 7px; height: 7px; margin-left: 6px; border-radius: 50%; background: var(--accent); }
    .on .dot { background: #bfe6cf; }

    .tabs { display: flex; gap: 4px; padding: 0 22px; border-bottom: 1px solid var(--line); }
    .tabs button { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 12px; border: 0; border-bottom: 2px solid transparent; background: none; font: 700 14px var(--font); color: var(--muted); cursor: pointer; }
    .tabs button:hover { color: var(--title); }
    .tabs button.on { color: var(--title); border-bottom-color: var(--accent); }
    .n { font-weight: 400; color: var(--muted); font-variant-numeric: tabular-nums; }
    .card-tab { display: none !important; }
    .x:focus-visible, .seg button:focus-visible, .tabs button:focus-visible, .v:focus-visible, .add:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

    .body { display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr); min-height: 0; }
    .left, .right { min-height: 0; min-width: 0; overflow: auto; overscroll-behavior: contain; padding: 18px 26px 26px; }
    .right { background: var(--ground); border-left: 1px solid var(--line); padding: 18px 22px 26px; }
    .state { grid-column: 1 / -1; display: grid; justify-items: center; align-content: center; gap: 14px; color: var(--muted); }
    .lead { margin-bottom: 14px; font-size: 14px; color: var(--muted); max-width: 64ch; }

    .part { border: 0; margin: 0; padding: 0 0 20px; min-width: 0; display: grid; gap: 8px; }
    legend { padding: 0; margin-bottom: 8px; font: 700 15px var(--font); color: var(--title); }
    .grow { field-sizing: content; min-height: 0; max-height: 320px; resize: vertical; font-size: 15.5px; line-height: 1.55; }
    .line { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 8px; align-items: start; }
    .line > span { padding-top: 11px; font-weight: 700; color: var(--title); }
    .boxes { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); }
    .boxes .input { text-align: center; font-weight: 700; font-size: 16.5px; padding-inline: 6px; }
    .boxes.letters, .boxes.small, .boxes.capital, .boxes.oneDigit, .boxes.twoDigit { grid-template-columns: repeat(auto-fill, minmax(58px, 1fr)); }
    .pairs { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px 18px; }
    .pair { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 8px; font-weight: 700; }
    .pair .input { text-align: center; font-weight: 700; font-size: 16.5px; }
    .skill { display: grid; grid-template-columns: minmax(0, 1.2fr) repeat(2, minmax(0, 1fr)); gap: 8px; align-items: center; }
    .skill span { display: grid; }
    .skill b { font-size: 12.5px; letter-spacing: .03em; color: var(--title); }
    .skill small { font-size: 12.5px; color: var(--muted); line-height: 1.3; }
    .wrong .input, .wrong .textarea { border-color: var(--red); }
    .bad { color: var(--red); font-size: 13.5px; }
    .add { justify-self: start; display: inline-flex; align-items: center; gap: 5px; border: 0; background: none; padding: 4px 6px 4px 2px; border-radius: 8px; font: 700 13.5px var(--font); color: var(--accent); cursor: pointer; }
    .add svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; }
    .add:hover { text-decoration: underline; text-underline-offset: 3px; }

    .vs { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .v { width: 100%; display: grid; gap: 2px; text-align: left; padding: 12px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); font: 400 14px/1.45 var(--font); color: var(--ink); cursor: pointer; transition: border-color .15s; }
    .v:hover { border-color: var(--accent); }
    .v.on { border-color: var(--title); box-shadow: 0 0 0 1px var(--title) inset; }
    .v-t { display: flex; align-items: center; gap: 10px; }
    .v-t strong { font-size: 15.5px; color: var(--title); }
    .v-by { color: var(--muted); font-size: 13.5px; }
    .v-what { font-size: 13.5px; color: var(--ink-2); }
    .back { padding: 4px 14px; font-size: 13.5px; color: var(--muted); }

    .see { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; min-height: 40px; margin-bottom: 12px; }
    .see div { display: grid; }
    .see strong { font-size: 15.5px; color: var(--title); }
    .see small { font-size: 13px; color: var(--muted); }

    .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 12px 26px 14px; border-top: 1px solid var(--line); background: var(--surface); }
    .foot p { flex: 1 1 260px; font-size: 14px; color: var(--ink-2); }

    /* A phone or a narrow window: the whole screen, one side at a time (the card has its own tab). */
    @media (max-width: 859px) {
      .panel { width: 100vw; height: var(--screen-h, 100vh); border-radius: 0; }
      .head { padding: 14px 14px 10px 16px; }
      .head p { font-size: 13.5px; }
      h2 { font-size: 20px; }
      .bar { padding: 0 16px 10px; }
      .tabs { padding: 0 10px; }
      .card-tab { display: inline-flex !important; }
      .body { grid-template-columns: minmax(0, 1fr); }
      .left, .right { padding: 16px 16px 22px; }
      .right { border-left: 0; display: none; }
      .body[data-view='card'] .left { display: none; }
      .body[data-view='card'] .right { display: block; }
      .foot { padding: 10px 16px calc(12px + env(safe-area-inset-bottom)); }
      .foot p { flex-basis: 100%; }
      .foot .btn { flex: 1; }
    }
    @media (max-width: 479px) {
      .bar { gap: 8px; }
      .seg { flex: 1 1 auto; }
      .seg:first-child { flex-basis: 100%; }
      .seg button { flex: 1; justify-content: center; padding-inline: 7px; }
      .seg-l { display: block; }
      .w { display: none; }
      .skill { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .skill span { grid-column: 1 / -1; }
    }
    @media (pointer: coarse) { .x { width: 44px; height: 44px; } .seg button, .tabs button, .add { min-height: 44px; } }
  `,
})
export class ToolEditor {
  private readonly confirm = inject(Confirm);
  private readonly processing = inject(Processing);

  /** The card to open first. */
  readonly start = input.required<ToolKey>();
  /** Opened to edit one card in the middle of an assessment: closes once it is saved. */
  readonly once = input(false);
  /** A card was saved, or AHA's original brought back. */
  readonly saved = output<ToolKey>();
  readonly closed = output<void>();

  readonly toolNames: ToolName[] = ['literacy', 'numeracy', 'alpabasa'];
  readonly toolName = TOOL_NAME;
  readonly langName = LANG_NAME;
  readonly when = editedAt;

  readonly all = signal<AllTools | null>(null);
  readonly key = signal<ToolKey>({ tool: 'literacy', lang: 'fil', card: 1 });
  readonly info = signal<ToolInfo | null>(null);
  readonly problem = signal('');
  readonly draft = signal<Draft>({});
  readonly view = signal<'edit' | 'card' | 'versions'>('edit');
  /** The version looked at under Versions: its id, or '' for AHA's original. */
  readonly seen = signal('');
  /** On a phone, "See the card" opened from Versions shows the version picked there. */
  readonly looking = signal(false);
  readonly note = signal('');
  readonly closing = signal(false);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private done = false;
  private asked = 0;

  readonly langs = computed(() => LANGS[this.key().tool]);
  readonly parts = computed(() => PARTS[this.key().tool]);
  readonly skills = computed(() => (this.info()?.heads['skills'] as { slide: string; name: string }[] | undefined) ?? []);
  /** The card as it stands in the boxes, and what is wrong in them. */
  readonly read = computed(() => readDraft(this.key().tool, this.draft()));
  /** The card in use now: the newest edit, or AHA's original. */
  readonly inUse = computed<ToolText | null>(() => {
    const i = this.info();
    return i ? (i.versions.find((v) => v.id === i.inUse)?.content ?? i.original) : null;
  });
  readonly dirty = computed(() => {
    const now = this.inUse();
    return !!now && Object.keys(this.draft()).length > 0 && !sameText(this.read().text, now);
  });
  readonly canSave = computed(() => this.dirty() && !Object.keys(this.read().problems).length);
  /** How many times the card was edited (without the times AHA's original came back). */
  readonly edits = computed(() => this.info()?.versions.filter((v) => v.content).length ?? 0);
  /** The card on the right: as it is being edited, or the version looked at. */
  readonly shown = computed<{ title: string; sub: string; text: ToolText; use: boolean }>(() => {
    const i = this.info()!;
    if (this.view() === 'versions' || this.looking()) {
      const v = i.versions.find((x) => x.id === this.seen());
      return v?.content
        ? { title: `Version ${v.no}`, sub: `${v.by} · ${editedAt(v.at)}`, text: v.content, use: i.inUse !== v.id }
        : { title: 'AHA’s original', sub: 'As AHA made it.', text: i.original, use: !!i.inUse };
    }
    const changed = changesIn(i.tool, this.read().text, i.original).length > 0;
    return { title: i.name, sub: changed ? 'As it will look. Highlighted: different from AHA’s original.' : 'As it will look.', text: this.read().text, use: false };
  });
  /** The line beside the buttons: what is different from AHA's original, or what was just saved. */
  readonly status = computed(() => {
    const i = this.info();
    if (!i) return '';
    if (Object.keys(this.read().problems).length) return 'Fix what is marked in red, then save.';
    if (this.note() && !this.dirty()) return this.note();
    return this.changed(this.read().text);
  });

  constructor() {
    afterNextRender(() => {
      const el = this.dlg().nativeElement;
      el.showModal();
      el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
      this.key.set(this.start());
      void this.load();
    });
    inject(DestroyRef).onDestroy(() => {
      const el = this.dlg().nativeElement;
      if (el.open) el.close();
    });
  }

  /** "Different from AHA's original: the story, 2 words." */
  changed(text: ToolText): string {
    const i = this.info()!;
    const what = changesIn(i.tool, text, i.original);
    return what.length ? `Different from AHA’s original: ${what.join(', ')}.` : 'The same as AHA’s original.';
  }

  isEdited(card: number): boolean {
    const k = this.key();
    return !!this.all()?.tools.find((t) => t.tool === k.tool && t.lang === k.lang && t.card === card)?.edited;
  }

  /** The heading AHA printed over the part (the Cebuano cards have none over the questions). */
  heading(p: Part): string {
    return String(this.info()?.heads[p.key] || '') || p.many.charAt(0).toUpperCase() + p.many.slice(1);
  }

  // ---------------------------------------------------------------- opening a card

  async load(): Promise<void> {
    const k = this.key();
    const n = ++this.asked;
    this.problem.set('');
    this.info.set(null);
    try {
      const [info, all] = await Promise.all([api.get<ToolInfo>(toolPath(k)), api.get<AllTools>('/assessment-tools')]);
      if (n !== this.asked) return;
      this.all.set(all);
      this.open(info);
      if (!info.canEdit) this.go('versions');
    } catch (err) {
      if (n === this.asked) this.problem.set(describeError(err));
    }
  }

  private open(info: ToolInfo): void {
    this.info.set(info);
    this.draft.set(toDraft(info.tool, this.inUse()!));
    this.seen.set(info.inUse ?? '');
  }

  /** Another tool, language or card (asks first when the one open has changes that are not saved). */
  async pick(o: Partial<ToolKey>): Promise<void> {
    const now = this.key();
    const next = { ...now, ...o };
    if (!LANGS[next.tool].includes(next.lang)) next.lang = LANGS[next.tool][0];
    if (next.tool === 'alpabasa') next.card = 1;
    if (toolPath(next) === toolPath(now) || !(await this.mayLeave())) return;
    this.key.set(next);
    this.note.set('');
    this.looking.set(false);
    if (this.view() === 'card') this.go('edit');
    await this.load();
  }

  // ---------------------------------------------------------------- the boxes

  set(part: string, i: number, value: string): void {
    this.draft.update((d) => ({ ...d, [part]: d[part].map((x, n) => (n === i ? value : x)) }));
  }
  setText(part: string, value: string): void {
    this.draft.update((d) => ({ ...d, [part]: value.split('\n') }));
  }
  pairs(part: string): number[] {
    return Array.from({ length: Math.ceil(this.draft()[part].length / 2) }, (_, n) => n);
  }
  canAdd(p: Part): boolean {
    return !p.fixed && p.kind !== 'text' && this.draft()[p.key].length < p.max * (p.kind === 'pairs' ? 2 : 1);
  }
  add(p: Part, event: Event): void {
    this.draft.update((d) => ({ ...d, [p.key]: [...d[p.key], ...(p.kind === 'pairs' ? ['', ''] : [''])] }));
    // The new box, ready to type in.
    const part = (event.currentTarget as HTMLElement).closest('fieldset');
    setTimeout(() => {
      const boxes = part?.querySelectorAll<HTMLElement>('input, textarea');
      boxes?.[boxes.length - (p.kind === 'pairs' ? 2 : 1)]?.focus();
    });
  }

  /** The card moves to the part being edited, so a change is seen as it is typed. */
  follow(part: string): void {
    const pane = this.dlg().nativeElement.querySelector<HTMLElement>('.right');
    const at = pane?.querySelector<HTMLElement>(`[data-part='${part}']`);
    if (!pane?.clientHeight || !at) return;
    const top = at.getBoundingClientRect().top - pane.getBoundingClientRect().top;
    if (top >= 0 && top + at.offsetHeight <= pane.clientHeight) return;
    pane.scrollBy({ top: top - 18, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  // ---------------------------------------------------------------- versions

  go(view: 'edit' | 'card' | 'versions'): void {
    // On a phone, the card seen from Versions is the version picked there; from Edit, the card being edited.
    this.looking.set(view === 'card' && this.view() === 'versions');
    if (view === 'versions' && this.view() === 'edit') this.seen.set(this.info()?.inUse ?? '');
    this.view.set(view);
  }

  see(id: string): void {
    this.seen.set(id);
    // On a phone the card takes the list's place.
    if (getComputedStyle(this.dlg().nativeElement.querySelector('.right')!).display === 'none') this.go('card');
  }

  async use(event: Event): Promise<void> {
    const i = this.info();
    if (!i || !(await this.mayLeave())) return;
    const v = i.versions.find((x) => x.id === this.seen());
    await this.put(v?.content ?? null, event, v ? `Version ${v.no} is in use again` : 'AHA’s original is back');
  }

  // ---------------------------------------------------------------- saving

  async save(event: Event): Promise<void> {
    if (this.canSave()) await this.put(this.read().text, event, `${this.info()!.name} saved`);
  }

  private async put(content: ToolText | null, event: Event, title: string): Promise<void> {
    const k = this.key();
    const id = uid('tlv');
    let now: ToolInfo | undefined;
    const r = await this.processing.run({
      title: content ? `Saving ${this.info()!.name}` : 'Bringing back AHA’s original',
      detail: `For every teacher of ${this.all()?.center || 'your center'}`,
      from: event,
      run: async () => {
        try {
          now = await api.put<ToolInfo>(toolPath(k), { id, content, base: this.info()!.inUse });
        } catch (err) {
          if (!(err instanceof ApiError) || (err.detail as { code?: string } | undefined)?.code !== 'changed') throw err;
          // Somebody saved this card in the meantime: their version is under Versions, and the changes here are kept.
          this.info.set(await api.get<ToolInfo>(toolPath(k)));
          throw new ProcessError(`${err.message} Look at it under Versions. Your changes are still here: save again to put them in use.`);
        }
      },
      // The pop-up stays open from the register and says it itself: no message behind it.
      done: { title, detail: 'The next test uses it, on the web and on the phone after its next update.', quiet: !this.once() },
    });
    if (!r.ok || !now) return;
    this.open(now);
    this.saved.emit(k);
    if (this.once()) return this.shut();
    this.note.set(`${title}. The next test uses it, on the web and on the phone after its next update.`);
    this.all.set(await api.get<AllTools>('/assessment-tools').catch(() => this.all()));
  }

  // ---------------------------------------------------------------- closing

  /** Changes that are not saved: asks before they are lost. */
  mayLeave(): Promise<boolean> {
    if (!this.dirty()) return Promise.resolve(true);
    return this.confirm.ask({
      title: 'Leave without saving?',
      detail: `Your changes to ${this.info()?.name ?? 'this card'} are not saved yet. They will be lost.`,
      action: 'Leave without saving',
      icon: 'alert',
    });
  }

  async close(): Promise<void> {
    if (await this.mayLeave()) this.shut();
  }

  private shut(): void {
    if (this.done) return;
    this.closing.set(true);
    setTimeout(() => this.dlg().nativeElement.close(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 150);
  }

  /** The pop-up is closed (also by the browser itself, on a second Esc). */
  gone(): void {
    if (this.done) return;
    this.done = true;
    this.closed.emit();
  }
}

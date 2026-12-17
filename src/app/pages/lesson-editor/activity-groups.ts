import { Component, computed, input, output } from '@angular/core';
import { Guide } from '../../core/subject-ribbon';

/** One group of activities on the Activities tab. */
export interface ActivityGroup {
  key: Guide;
  name: string;
  short: string;
  tip: string;
}

/**
 * The buttons on the left of the Activities tab: which activities the ribbon shows. The activities of AHA's lesson
 * format and the other practice each have their own colour; AHA's two TaRL guides stand together on one panel. The
 * group on show is filled in, with an amber edge, and the TaRL panel points at its activities. The switch brings back
 * the tools this subject's ribbon leaves out.
 */
@Component({
  selector: 'pl-activity-groups',
  host: { role: 'group', 'aria-label': 'Which activities' },
  template: `
    <div class="side" [class.two]="!extra()">
      @for (g of loose(); track g.key) {
        <button type="button" class="b" [class]="g.key" [class.on]="on() === g.key" [attr.aria-pressed]="on() === g.key" [attr.aria-label]="g.name" (click)="pick.emit(g.key)" [title]="g.tip">
          <i class="tile" aria-hidden="true"><svg viewBox="0 0 24 24"><path [attr.d]="g.key === 'format' ? 'M5 7h14M5 12h14M5 17h8' : 'M12 3.8l2.5 5.1 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z'" /></svg></i>
          <b>{{ g.name }}</b><b class="short">{{ g.short }}</b>
        </button>
      }
      @if (extra(); as x) {
        <button
          type="button"
          class="sw"
          role="switch"
          [attr.aria-checked]="shown()"
          [attr.aria-label]="x + ' tools'"
          (click)="flip.emit()"
          [title]="shown() ? 'Hide the ' + x + ' tools again' : 'This subject’s ribbon leaves the ' + x + ' tools out. Show them too.'"
        >
          <i class="track" aria-hidden="true"></i><b>{{ x }} tools</b><b class="short">{{ x }}</b>
        </button>
      }
    </div>
    <div class="tarl" role="group" aria-label="AHA’s TaRL Activity Guides" [class.on]="tarlOn()" [class.one]="tarl().length < 2">
      <span class="cap" aria-hidden="true">TaRL</span>
      @for (g of tarl(); track g.key) {
        <button type="button" class="b" [class]="g.key" [class.on]="on() === g.key" [attr.aria-pressed]="on() === g.key" [attr.aria-label]="g.name" (click)="pick.emit(g.key)" [title]="g.tip">
          <i class="tile" aria-hidden="true">{{ g.key === 'literacy' ? 'Aa' : '12' }}</i><b>{{ g.short }}</b>
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      --b: 31px; --amber: #e8a13a; --violet: #6b52c4; --rust: #c2502f;
      flex: none; display: flex; align-items: stretch; gap: 8px; padding: 5px 13px 5px 12px; border-top: 1px solid var(--line); position: relative; z-index: 1;
    }
    .side { display: grid; align-content: space-between; }
    .side.two { align-content: center; gap: 7px; }
    .b, .sw { display: flex; align-items: center; gap: 7px; cursor: pointer; white-space: nowrap; text-align: left; }
    .b {
      position: relative; height: var(--b); padding: 0 14px 0 5px; border: 1px solid transparent; border-radius: 9px; transition: background-color .16s, border-color .16s, color .16s, box-shadow .16s;
    }
    b { font: 700 13px/1 var(--font); }
    .short { display: none; }
    .tile {
      flex: none; width: 21px; height: 21px; border-radius: 6px; display: grid; place-items: center; font: 700 11px/1 var(--font); transition: background-color .16s, color .16s;
    }
    .tile svg { width: 16px; height: 16px; }
    .tile path { fill: none; stroke: currentColor; stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }

    /* The lesson format (violet) and the other practice (rust): pale at rest, filled in when on show. */
    .format { background: #f1edfc; border-color: #ddd5f6; color: #4a3593; }
    .format .tile { background: var(--violet); color: #fff; }
    .format:hover { border-color: var(--violet); }
    .format.on { background: var(--violet); border-color: var(--violet); color: #fff; }
    .format.on .tile { background: #fff; color: var(--violet); }
    .other { background: #fdeee9; border-color: #f5d3c7; color: #96391f; }
    .other .tile { background: var(--rust); color: #fff; }
    .other:hover { border-color: var(--rust); }
    .other.on { background: var(--rust); border-color: var(--rust); color: #fff; }
    .other.on .tile { background: #fff; color: var(--rust); }
    .b.on { box-shadow: 0 3px 0 var(--amber); }

    /* AHA's two TaRL guides: one panel against the tools, pale until one of them is on show. */
    .tarl {
      display: grid; align-content: space-between; min-width: 148px; box-sizing: border-box; padding: 5px 7px 6px; border-radius: 13px 0 0 13px;
      background: var(--accent-tint); box-shadow: inset 0 0 0 1px var(--accent-tint-2); color: var(--title); transition: background-color .16s, color .16s;
    }
    .tarl.one { align-self: start; gap: 5px; padding-bottom: 8px; }
    .cap { padding-left: 4px; font: 700 12px/13px var(--font); }
    .tarl .b { background: #fff; border-color: var(--accent-tint-2); color: #0f4f46; }
    .tarl .b:hover { border-color: var(--accent); }
    .literacy .tile { background: var(--accent); color: #fff; }
    .numeracy .tile { background: var(--amber); color: #3a2600; }
    .tarl.on { background: var(--accent); box-shadow: none; color: #fff; }
    .tarl.on .b { border-color: transparent; background: #1f776a; color: #fff; }
    .tarl.on .b:hover { background: #2a8577; }
    .tarl.on .literacy:not(.on) .tile { background: #fff; color: var(--accent); }
    .tarl.on .b.on { background: #fff; color: #0f4f46; }
    .tarl .b.on::after {
      content: ""; position: absolute; top: 50%; left: calc(100% + 7px); margin-top: -11px; border: solid transparent; border-width: 11px 0 11px 11px; border-left-color: var(--accent); animation: point .2s ease-out;
    }
    @keyframes point { from { opacity: 0; transform: translateX(-7px); } }

    /* The tools this subject leaves out: off, and one tap brings them back. */
    .sw { height: 22px; padding: 0 6px 0 4px; border: 0; border-radius: 8px; background: none; color: var(--ink-2); }
    .sw b { font-size: 12px; }
    .track { flex: none; position: relative; width: 30px; height: 17px; border-radius: 9px; background: #75857e; transition: background-color .18s; }
    .track::after { content: ""; position: absolute; top: 2px; left: 2px; width: 13px; height: 13px; border-radius: 50%; background: #fff; transition: transform .18s ease-out; }
    .sw:hover { color: var(--title); }
    .sw[aria-checked='true'] { color: var(--accent); }
    .sw[aria-checked='true'] .track { background: var(--accent); }
    .sw[aria-checked='true'] .track::after { transform: translateX(13px); }

    button:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
    .tarl.on button:focus-visible { outline-color: var(--amber); }
    @media (prefers-reduced-motion: reduce) { .b, .tile, .tarl, .track, .track::after { transition: none; } .tarl .b.on::after { animation: none; } }

    /* Tablets (the editor's own width): short names leave more room for the activities. */
    @container (max-width: 820px) {
      .side b { display: none; }
      .side .short { display: block; }
      .tarl { min-width: 0; }
    }
    /* Touch screens: the ribbon is taller, and so are these. */
    @media (pointer: coarse) { :host { --b: 35px; } .sw { height: 30px; } }
    /* Phones, upright or held sideways: small tiles in one row, each name under its icon. */
    @mixin compact {
      :host { gap: 3px; padding: 3px 10px 3px 4px; }
      .side, .side.two { display: flex; align-items: stretch; gap: 3px; }
      .b, .sw { flex-direction: column; justify-content: center; gap: 3px; width: 46px; height: auto; padding: 0 1px; border-radius: 7px; text-align: center; }
      .b b, .sw b { font-size: 9.5px; }
      .side b { display: none; }
      .side .short { display: block; }
      .b.on { box-shadow: 0 2px 0 var(--amber); }
      .tile { width: 18px; height: 18px; border-radius: 5px; font-size: 9.5px; }
      .tile svg { width: 13px; height: 13px; }
      .track { width: 26px; height: 15px; }
      .track::after { width: 11px; height: 11px; }
      .sw[aria-checked='true'] .track::after { transform: translateX(11px); }
      .tarl, .tarl.one { align-self: stretch; display: flex; align-items: stretch; gap: 3px; min-width: 0; padding: 4px 4px 5px 3px; border-radius: 9px 0 0 9px; }
      .cap { writing-mode: vertical-rl; transform: rotate(180deg); padding: 0; text-align: center; font-size: 9px; line-height: 11px; }
      .tarl .b { width: 50px; }
      .tarl .b.on::after { left: calc(100% + 4px); margin-top: -7px; border-width: 7px 0 7px 7px; }
      .tarl .b:not(:last-child).on::after { display: none; }
    }
    @container (max-width: 599px) { @include compact; }
    @media (pointer: coarse) and (max-height: 520px) { @include compact; }
  `,
})
export class ActivityGroups {
  readonly groups = input.required<ActivityGroup[]>();
  /** The group on show. */
  readonly on = input.required<Guide>();
  /** What this subject's ribbon leaves out ("Math", "Reading"), or empty; and whether it was brought back. */
  readonly extra = input<string>('');
  readonly shown = input(false);
  readonly pick = output<Guide>();
  readonly flip = output<void>();

  readonly loose = computed(() => this.groups().filter((g) => g.key === 'format' || g.key === 'other'));
  readonly tarl = computed(() => (['literacy', 'numeracy'] as Guide[]).flatMap((k) => this.groups().filter((g) => g.key === k)));
  readonly tarlOn = computed(() => this.tarl().some((g) => g.key === this.on()));
}

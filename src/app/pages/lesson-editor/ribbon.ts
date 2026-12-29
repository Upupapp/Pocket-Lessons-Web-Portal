import { Component, ElementRef, afterNextRender, afterRenderEffect, computed, inject, input, linkedSignal, model, output, signal, untracked, viewChild } from '@angular/core';
import { FORMAT_KINDS } from '../../core/child-tasks';
import { ActivityKind, BlockType, DisplayStyle, SetKind } from '../../core/models';
import { AHA_GUIDES, KindInfo, OTHER_KINDS } from '../../core/number-activities';
import { DISPLAY_STYLES } from '../../core/play-order';
import { Guide, subjectTools } from '../../core/subject-ribbon';
import { SubjectKey, subjectIcon } from '../../core/subjects';
import { minutesLabel } from '../../core/tarl-activities';
import { VOICES, VoiceKey, isVoice } from '../../core/voices';
import { DragScroll } from '../../shared/drag-scroll';
import { ACTION_ICONS } from '../../shared/lesson-actions';
import { ScrollEdges } from '../../shared/scroll-edges';
import { WaveBand } from '../../shared/wave-band';
import { ActivityGroups } from './activity-groups';
import { CardPlace, RibbonCard, RibbonTool } from './ribbon-card';

export type RibbonTab = 'lesson' | 'insert' | 'activities' | 'voice' | 'review';

/** What a ribbon button asks the editor to do. */
export type RibbonAction =
  | { kind: 'part' }
  | { kind: 'rename-part' }
  | { kind: 'remove-part' }
  | { kind: 'timer' }
  | { kind: 'reading' }
  | { kind: 'song' }
  | { kind: 'block'; type: BlockType }
  | { kind: 'affirm' }
  /** An activity on its own page; `question`: a question of that type inside the part. */
  | { kind: 'activity'; set: SetKind; question?: ActivityKind }
  | { kind: 'question' }
  | { kind: 'record' }
  | { kind: 'record-all' }
  | { kind: 'timing' }
  | { kind: 'voice'; voice: VoiceKey }
  | { kind: 'speak' }
  | { kind: 'speak-all' }
  /** The page in view, or its whole part, published without sound (or waiting for a recording again). */
  | { kind: 'no-sound'; of: 'page' | 'part'; on: boolean }
  | { kind: 'details' }
  | { kind: 'style'; style: DisplayStyle }
  | { kind: 'text-size'; step: -1 | 1 }
  | { kind: 'shuffle'; on: boolean }
  | { kind: 'shuffle-questions'; on: boolean }
  | { kind: 'classes' }
  | { kind: 'missing' }
  | { kind: 'shortcuts' }
  | { kind: 'play' }
  | { kind: 'publish' }
  | { kind: 'copy' }
  | { kind: 'unpublish' }
  | { kind: 'archive' }
  | { kind: 'delete' };

/** What the ribbon needs to know to show its buttons as they are now. */
export interface RibbonState {
  /** The page in view belongs to a named part (rename / remove it). */
  inPart: boolean;
  canRemovePart: boolean;
  /** The timer on the part in view ("2:00"), or empty. */
  timer: string;
  /** The page in view is a reading page (record it, time its words). */
  reading: boolean;
  hasRecording: boolean;
  /** Pages that need the teacher's voice (reading pages and Sing-Along Pages). */
  voicePages: number;
  /** Reading pages the display style is for (not Sing-Along Pages, which show verse by verse). */
  stylePages: number;
  style: DisplayStyle;
  /** The page in view takes a text size (a reading page or a Sing-Along Page). */
  sizePage: boolean;
  /** Its text size in percent (100: the reading level's size) and in phone points. */
  textScale: number;
  textPt: number;
  shuffle: boolean;
  shuffleQuestions: boolean;
  activityPages: number;
  classes: number;
  missing: number;
  /** Of those, the ones needed before publishing. */
  missingRequired: number;
  bytes: string;
  publishLabel: string;
  publishDisabled: boolean;
  /** The family phones have it: it can be unpublished. */
  onPhones: boolean;
  checkpoint: boolean;
  /** The lesson's subject: the ribbon shows the tools it needs (core/subject-ribbon.ts). */
  subject: SubjectKey | undefined;
  /** The computer voice can be used (the administrator allows it and a speech service is set up). */
  computerVoice: boolean;
  voice: VoiceKey;
  /** Reading pages with words that have no recording yet. */
  unvoiced: number;
  /** The page in view should have the teacher's voice and has no recording; `on`: it is published without sound. */
  silentPage: { on: boolean } | null;
  /** The same for the part in view: how many such pages it has, and whether all of them are without sound. */
  silentPart: { on: boolean; pages: number } | null;
  /** The lesson has named parts (without them, "the part" is all its pages). */
  hasParts: boolean;
}

/** Line icons, 24 × 24, drawn with a 1.8 stroke (no fills). */
const I = {
  part: 'M12 3.5l8.5 4.3L12 12 3.5 7.8zM3.5 12.2 12 16.5l8.5-4.3M3.5 16.2 12 20.5l8.5-4.3',
  rename: 'M4 20h4L18.5 9.5a2.12 2.12 0 0 0-3-3L5 17zM14 8l3 3',
  hourglass: 'M6.5 3.5h11M6.5 20.5h11M8 3.5v3.3a4 4 0 0 0 1.6 3.2L12 12l2.4 2a4 4 0 0 1 1.6 3.2v3.3M16 3.5v3.3a4 4 0 0 1-1.6 3.2L12 12l-2.4 2A4 4 0 0 0 8 17.2v3.3',
  remove: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5',
  reading: 'M3 6.5C5.5 5 8.5 5 12 7c3.5-2 6.5-2 9-.5V19c-2.5-1.5-5.5-1.5-9 .5-3.5-2-6.5-2-9-.5zM12 7v12.5',
  song: 'M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM9 18.5V6l11-2.5V16M20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM9 10l11-2.5',
  text: 'M5 6h14M5 10h14M5 14h14M5 18h9',
  terms: 'M3.5 8h11a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM7 5h12.5a1 1 0 0 1 1 1v9.5M6 12.5h6M6 15.5h4',
  bullets: 'M9.5 7h10M9.5 12h10M9.5 17h10M4.5 7h.01M4.5 12h.01M4.5 17h.01',
  steps: 'M3 19.5h5v-5h5v-5h5v-5h3',
  numbers: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  examples: 'M3 8h6v8H3zM15 8h6v8h-6zM10.5 12h3M12.5 10.5 14 12l-1.5 1.5',
  route: 'M9 3.5h6a1 1 0 0 1 1 1V6H8V4.5a1 1 0 0 1 1-1zM8 5H6.5A1.5 1.5 0 0 0 5 6.5v13A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 17.5 5H16M8.5 11.5l1.6 1.6 3.4-3.4M8.5 16.5l1.6 1.6 3.4-3.4',
  question: 'M4 4.5h16v11.5H9.5L5 20v-4H4zM9.8 8.6a2.2 2.2 0 1 1 2.9 2.1c-.4.2-.7.6-.7 1.1v.4M12 14.4h.01',
  affirm: 'M4 4.5h16v11.5h-5.5L19 20.5l-8.5-4.5H4zM12 6.9l1.2 2.4 2.6.4-1.9 1.8.45 2.6L12 12.85l-2.35 1.25.45-2.6-1.9-1.8 2.6-.4z',
  record: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7',
  recordAll: 'M9 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM3.5 10a5.5 5.5 0 0 0 11 0M9 15.5V19M16 7h5M16 11h5M16 15h5',
  timing: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2.5M9.5 2.5h5',
  voice: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  silent: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5',
  silentPart: 'M3 9.5h2.8L9.5 6v12l-3.7-3.5H3zM12.5 9.8l4.4 4.4M16.9 9.8l-4.4 4.4M20.5 6v12',
  details: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM9 19.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  pad: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 8h8M8 12h8M8 16h8',
  storybook: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 6h8v6H8zM8 15h8M8 18h5',
  focus: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM7.5 9h9v6h-9z',
  textDown: 'M3.5 19 8.5 5.5 13.5 19M5.35 14h6.3M18.5 6.5v10M15.5 13.5l3 3 3-3',
  textUp: 'M3.5 19 8.5 5.5 13.5 19M5.35 14h6.3M18.5 16.5v-10M15.5 9.5l3-3 3 3',
  shuffle: 'M3 7h4c4 0 6 10 10 10h4M18 14l3 3-3 3M3 17h4c1.5 0 2.6-1.3 3.6-3M13.4 10C14.4 8.3 15.5 7 17 7h4M18 4l3 3-3 3',
  mix: 'M5 6h3M5 12h3M5 18h3M12 6l7 12M12 18l7-12',
  classes: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2.7-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5.5M18 14c2 .6 3 2.3 3 5',
  missing: 'M5 6h10M5 11h10M5 16h6M18.5 13v3.5M18.5 19.5h.01',
  play: 'M7 4.5l12 7.5-12 7.5z',
  publish: 'M12 16V4M7 9l5-5 5 5M5 14v5.5h14V14',
};

/** The tools under one name on the ribbon: a learning level, or a kind of page or activity. */
export interface ToolRow {
  name: string;
  tools: RibbonTool[];
}

const ADD = 'Add this Activity';
/** A question of one type inside the part. */
const question = (type: ActivityKind, name: string, icon: string, hint: string): RibbonTool => ({ id: 'question-' + type, name, short: name, hint, meta: '', add: ADD, icon, action: { kind: 'activity', set: 'quiz', question: type } });
const activity = (k: KindInfo): RibbonTool => ({
  id: k.key, name: k.label, short: k.short ?? k.label, fil: k.fil, hint: k.hint, meta: k.minutes ? `${k.levels} · ${minutesLabel(k.minutes)} in AHA’s guide` : k.levels, add: ADD, icon: k.icon, action: { kind: 'activity', set: k.key },
});
const formatKinds = (...keys: string[]): RibbonTool[] => FORMAT_KINDS.filter((k) => keys.includes(k.key)).map((k) => ({ ...activity(k), meta: '' }));

/** The activities of AHA's lesson format, in any part of any lesson (core/child-tasks.ts). */
const FORMAT: ToolRow[] = [
  {
    name: 'Questions in this part',
    tools: [
      question('choice', 'Multiple Choice', 'memo', 'One right choice, in words, pictures or sounds.'),
      question('multi', 'Multiple Select', 'sparkles', 'More than one right choice: the child ticks them all.'),
      question('truefalse', 'True or False', 'bulb', 'A sentence that is true or false.'),
      question('match', 'Matching', 'puzzle', 'Each word with its picture or its meaning.'),
      question('blank', 'Fill in the Blanks', 'crayon', 'A sentence with blanks, and the words for them.'),
      question('order', 'Put in Order', 'books', 'Build the sentence, or the order of the story: the child puts the words or events in order.'),
    ],
  },
  { name: 'Check-ins', tools: formatKinds('checkin', 'rating') },
  { name: 'Say and write', tools: formatKinds('typed', 'speak', 'role') },
];

/** AHA's activities by guide and learning level, and the ones that are not in AHA's guides. */
const GUIDE_NAMES: Record<Guide, { name: string; short: string; tip: string }> = {
  format: { name: 'Lesson Format', short: 'Format', tip: 'The activities of AHA’s lesson format, for any subject' },
  numeracy: { name: 'TaRL Numeracy', short: 'Numeracy', tip: 'From AHA’s TaRL Numeracy Activity Guide' },
  literacy: { name: 'TaRL Literacy', short: 'Literacy', tip: 'From AHA’s TaRL Literacy Activity Guide' },
  other: { name: 'Other Practice', short: 'Other', tip: 'More practice from Pocket Lessons' },
};

const PAGE = { meta: 'On its own page, after this one', add: 'Add this Page' };
const READ_TOOLS: RibbonTool[] = [
  { id: 'reading', name: 'Reading Page', short: 'Reading Page', hint: 'Words to read, a picture and your voice.', ...PAGE, path: I.reading, action: { kind: 'reading' } },
  { id: 'song', name: 'Sing-Along', short: 'Sing-Along', hint: 'A nursery rhyme or song the child sings along with your voice, verse by verse. The Chorus is written once.', ...PAGE, path: I.song, action: { kind: 'song' } },
];
const AFFIRM_TOOLS: RibbonTool[] = [
  { id: 'affirm', name: 'Affirmation', short: 'Affirmation', hint: 'Your words of encouragement in a speech bubble from the guide (Kaya mo ’yan! Mahusay!).', ...PAGE, path: I.affirm, action: { kind: 'affirm' } },
];
const PRACTICE_TOOL: RibbonTool = { id: 'practice', name: 'Quick Practice', short: 'Quick Practice', hint: 'Type pad, word tiles or choices, checked against your answer key.', meta: '', add: ADD, icon: 'memo', action: { kind: 'activity', set: 'practice' } };

/** The content a page can hold, in the order teachers reach for them. */
const BLOCK_TOOLS: { type: BlockType; label: string; hint: string; icon: string }[] = [
  { type: 'text', label: 'Text', hint: 'Words on pad-paper lines', icon: I.text },
  { type: 'terms', label: 'Word Cards', hint: 'A word on each card; the child turns it over for the meaning', icon: I.terms },
  { type: 'bullets', label: 'Key Points', hint: 'Short points; the child taps each one once read', icon: I.bullets },
  { type: 'steps', label: 'Step-by-Step', hint: 'One step at a time on a path the child moves along', icon: I.steps },
  { type: 'numbers', label: 'Number Cards', hint: 'A number and its name (40 · forty); the child taps to light one', icon: I.numbers },
  { type: 'examples', label: 'Worked Examples', hint: 'A number and its word form; the child taps to see each answer', icon: I.examples },
  { type: 'route', label: 'To-Do List', hint: 'The parts of the lesson; the child ticks each one', icon: I.route },
];
const blockTool = (b: (typeof BLOCK_TOOLS)[number]): RibbonTool => ({
  id: 'block-' + b.type, name: b.label, short: b.label, hint: b.hint + '.', meta: 'On this page, or on a new page after it', add: 'Add this Content', path: b.icon, action: { kind: 'block', type: b.type },
});

/**
 * What a new part can start with (the New part pop-up): every page, content and activity the ribbon adds as a page, in
 * the ribbon's groups; the activities of the lesson's subject first. Not a part or a timer, nor the questions at the
 * end of the lesson. With [all], also what the subject's ribbon leaves out.
 */
export function pageStarts(subject: SubjectKey | undefined, all = false): ToolRow[] {
  const t = subjectTools(subject, all);
  const guides = [t.first, ...t.guides.filter((g) => g !== t.first)];
  const acts = guides.flatMap((g): ToolRow[] => {
    const name = GUIDE_NAMES[g].name;
    if (g === 'format') return FORMAT.map((r) => ({ name: `${name} · ${r.name}`, tools: r.tools }));
    if (g === 'other') return [...(t.numbers ? [{ name: `${name} · Numbers`, tools: OTHER_KINDS.map(activity) }] : []), { name, tools: [PRACTICE_TOOL] }];
    const guide = AHA_GUIDES.find((x) => x.name === name);
    return (guide?.levels ?? []).map((l) => ({ name: `${name} · ${l.level}`, tools: l.kinds.map(activity) }));
  });
  return [
    { name: 'Read or sing', tools: READ_TOOLS },
    { name: 'Content', tools: BLOCK_TOOLS.filter((b) => !t.hiddenBlocks.includes(b.type)).map(blockTool) },
    { name: 'Encourage', tools: AFFIRM_TOOLS },
    ...acts,
  ];
}

@Component({
  selector: 'pl-ribbon',
  host: { '(document:pointerdown)': 'away($event)', '(window:resize)': 'place()' },
  imports: [ActivityGroups, DragScroll, RibbonCard, ScrollEdges, WaveBand],
  template: `
    @let s = state();
    <div class="tabrow">
      <!-- On a narrow screen the tabs scroll sideways; a fade and an arrow show where more of them are. -->
      <div class="strip" [class.more-l]="tabStrip.left()" [class.more-r]="tabStrip.right()">
        @if (tabStrip.left()) {
          <button type="button" class="edge" tabindex="-1" aria-label="Show the tabs on the left" (click)="tabStrip.by(-1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" /></svg></button>
        }
        <div class="tabs" role="tablist" aria-label="Lesson tools" plScrollEdges #tabStrip="scrollEdges">
          @for (t of tabs; track t.key) {
            <!-- A tab opens the ribbon again when it is hidden; a double-click hides or shows it, as in Office. -->
            <button
              type="button"
              role="tab"
              [id]="'rt-' + t.key"
              [attr.aria-selected]="tab() === t.key"
              [attr.aria-controls]="collapsed() ? null : 'rp-' + t.key"
              [attr.aria-label]="t.short ? t.label : null"
              [class.on]="tab() === t.key && !collapsed()"
              (click)="pick(t.key, $event)"
              (dblclick)="flip()"
            >@if (t.short) {<span class="t-long">{{ t.label }}</span><span class="t-short">{{ t.short }}</span>} @else { {{ t.label }} }</button>
          }
        </div>
        @if (tabStrip.right()) {
          <button type="button" class="edge" tabindex="-1" aria-label="Show more tabs" (click)="tabStrip.by(1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg></button>
        }
      </div>
      <!-- What's missing: right beside Review & Publish, with how many parts are still missing. -->
      <button
        type="button"
        class="missing"
        [class.need]="s.missingRequired > 0"
        [class.clear]="!s.missing"
        (click)="act.emit({ kind: 'missing' })"
        [attr.aria-label]="s.missing ? 'What’s missing, ' + s.missing + (s.missing === 1 ? ' item' : ' items') : 'Nothing is missing'"
      >
        @if (s.missing) {
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.missing" /></svg>
          <span>What’s missing</span>
          <b class="count">{{ s.missing > 99 ? '99+' : s.missing }}</b>
        } @else {
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          <span>All done</span>
        }
      </button>
      <span class="grow"></span>
      <button type="button" class="hide kbd" (click)="act.emit({ kind: 'shortcuts' })" title="Keyboard shortcuts (Ctrl+/)">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5h17v10h-17zM7 11h.01M10.5 11h.01M14 11h.01M17.5 11h.01M8 14.5h8" /></svg>
        <span>Shortcuts</span>
      </button>
      <button type="button" class="hide" (click)="collapsed.set(!collapsed())" [attr.aria-expanded]="!collapsed()" [title]="(collapsed() ? 'Show the ribbon' : 'Hide the ribbon') + ' (Ctrl+F1)'">
        <svg class="chev" [class.down]="collapsed()" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
        <span>{{ collapsed() ? 'Show ribbon' : 'Hide ribbon' }}</span>
      </button>
    </div>
    @if (!collapsed()) {
    <!-- Hide and show: the panel folds away and back smoothly; its tool groups drop in one after another. -->
    <div class="panel-wrap" [animate.enter]="motion() ? 'rb-open' : ''" animate.leave="rb-close" [class.more-l]="toolStrip.left()" [class.more-r]="toolStrip.right()" [class.picking]="picked()">
    <!-- The portal's green wave essence under the tools: a pale mint wash and waves along the bottom, strongest on the right. -->
    <pl-wave-band variant="ribbon" />
    @if (tab() === 'activities') {
      <!-- The activities of AHA's lesson format, then AHA's activities as its two TaRL Activity Guides sort them: the
           teacher picks the guide, then sees its learning levels. All in one row would be too many to look through. -->
      <pl-activity-groups [groups]="sections()" [on]="section()" [extra]="tools().hidden" [shown]="showAll()" (pick)="show($event)" (flip)="flipAll()" />
    }
    @if (toolStrip.left()) {
      <button type="button" class="edge" tabindex="-1" aria-label="Show the tools on the left" (click)="toolStrip.by(-1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" /></svg></button>
    }
    <div class="panel" role="tabpanel" [id]="'rp-' + tab()" [attr.aria-labelledby]="'rt-' + tab()" plScrollEdges plDragScroll #toolStrip="scrollEdges" (scroll)="place()" (click)="blank($event)">
      @if (tab() === 'insert' || tab() === 'activities') {
        <!-- A click chooses something to add; the card below the ribbon says what it is, and its button adds it. Left and
             right go to the one beside it. Activities: one of AHA's guides by learning level (chosen on the left), AHA's
             lesson format, or the other practice. -->
        @for (key of [tab() + section()]; track key) {
          <div class="sec" role="toolbar" [attr.aria-label]="rowName()" (keydown)="keys($event)">
            @for (g of rows(); track g.name) {
              <div class="grp" [class.rb-level]="tab() === 'activities'" role="group" [attr.aria-label]="g.name">
                <div class="btns">
                  @for (k of g.tools; track k.id) {
                    @let sel = k.id === pickedId();
                    <button
                      type="button"
                      class="rb big"
                      [class.pic]="k.icon"
                      [class.sel]="sel"
                      [disabled]="!!k.disabled"
                      [attr.data-tool]="k.id"
                      [attr.aria-pressed]="sel"
                      [attr.aria-describedby]="sel ? 'rb-card-what' : null"
                      [attr.tabindex]="k.id === tabStop() ? 0 : -1"
                      [title]="sel ? '' : k.name + ': ' + k.hint"
                      (click)="choose(k.id)"
                    >
                      @if (k.icon) { <img [src]="icon(k.icon)" alt="" width="26" height="26" /> } @else { <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="k.path" /></svg> }<span>{{ k.short }}</span>
                    </button>
                    @if (k.id === 'part') {
                      <div class="stack">
                        <button type="button" class="rb small" (click)="act.emit({ kind: 'rename-part' })"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.rename" /></svg><span>{{ s.inPart ? 'Rename part' : 'Name this part' }}</span></button>
                        <button type="button" class="rb small" (click)="act.emit({ kind: 'remove-part' })" [disabled]="!s.canRemovePart"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.remove" /></svg><span>Remove part</span></button>
                      </div>
                    }
                  }
                </div>
                <span class="cap">{{ g.name }}</span>
              </div>
            }
            @if (tab() === 'insert' && tools().hidden === 'Math') {
              <div class="grp">
                <div class="btns"><button type="button" class="rb small" [attr.aria-pressed]="showAll()" (click)="flipAll()" title="Number Cards, Worked Examples and the number activities"><span>{{ showAll() ? 'Hide Math tools' : '+ Math tools' }}</span></button></div>
                <span class="cap">This subject</span>
              </div>
            }
          </div>
        }
      }
      @switch (tab()) {
        @case ('voice') {
          <div class="grp">
            <div class="btns">
              <button type="button" class="rb big" (click)="act.emit({ kind: 'record' })" [disabled]="!s.reading"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.record" /></svg><span>{{ s.hasRecording ? 'Record Again' : 'Record this Page' }}</span></button>
              <button type="button" class="rb big" (click)="act.emit({ kind: 'record-all' })" [disabled]="s.voicePages < 1"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.recordAll" /></svg><span>Record All Reading Pages</span></button>
            </div>
            <span class="cap">Your voice · reading pages and songs</span>
          </div>
          <div class="grp">
            <div class="btns">
              <button type="button" class="rb big" (click)="act.emit({ kind: 'timing' })" [disabled]="!s.reading"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.timing" /></svg><span>Word Timing</span></button>
            </div>
            <span class="cap">Highlight</span>
          </div>
          <div class="grp">
            <!-- A part that should have a voice and will not be recorded: published as it is, with a note for the child. -->
            <div class="btns" role="group" aria-label="Publish without sound" aria-describedby="ns-cap">
              <button type="button" class="rb big" [class.on]="s.silentPage?.on" [attr.aria-pressed]="!!s.silentPage?.on" aria-label="This Page: publish without sound" (click)="act.emit({ kind: 'no-sound', of: 'page', on: !s.silentPage?.on })" [disabled]="!s.silentPage" [title]="s.silentPage ? 'The child sees a short note there and reads the words. Press again to take it back.' : 'For a page that should have your voice and has no recording'"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.silent" /></svg><span>This Page</span></button>
              <button type="button" class="rb big" [class.on]="s.silentPart?.on" [attr.aria-pressed]="!!s.silentPart?.on" [attr.aria-label]="(s.hasParts ? 'This Part' : 'All Pages') + ': publish without sound'" (click)="act.emit({ kind: 'no-sound', of: 'part', on: !s.silentPart?.on })" [disabled]="!s.silentPart" [title]="s.silentPart ? 'Every page ' + (s.hasParts ? 'of this part ' : '') + 'that has no recording. Press again to take it back.' : 'Every page ' + (s.hasParts ? 'of this part ' : '') + 'that should have your voice has a recording'"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.silentPart" /></svg><span>{{ s.hasParts ? 'This Part' : 'All Pages' }}</span>@if (s.silentPart; as sp) { <em class="n">{{ sp.pages }}</em> }</button>
            </div>
            <span class="cap" id="ns-cap">Publish without sound</span>
          </div>
          @if (s.computerVoice) {
          <div class="grp">
            <div class="btns">
              <label class="voice-pick">
                <span>Computer voice</span>
                <select class="select" (change)="pickVoice($any($event.target).value)" aria-label="Which computer voice">
                  @for (v of voices; track v.key) { <option [value]="v.key" [selected]="v.key === s.voice">{{ v.label }}</option> }
                </select>
              </label>
              <button type="button" class="rb big" (click)="act.emit({ kind: 'speak' })" [disabled]="!s.reading" title="The computer voice reads this page, until you record your own"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.voice" /></svg><span>Read this Page</span></button>
              <button type="button" class="rb big" (click)="act.emit({ kind: 'speak-all' })" [disabled]="s.unvoiced < 1" title="Every reading page without a recording"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.recordAll" /></svg><span>Unrecorded Pages</span>@if (s.unvoiced) { <em class="n">{{ s.unvoiced }}</em> }</button>
            </div>
            <span class="cap">Computer voice · labelled, until you record yours</span>
          </div>
          } @else {
          <div class="grp">
            <div class="btns">
              <button type="button" class="rb big soon" disabled aria-describedby="cv-soon-r"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.voice" /></svg><span>Computer Voice</span><em>Coming soon</em></button>
            </div>
            <span class="cap" id="cv-soon-r">Not turned on yet</span>
          </div>
          }
        }
        @case ('lesson') {
          <div class="grp">
            <div class="btns">
              <button type="button" class="rb big" (click)="act.emit({ kind: 'details' })"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.details" /></svg><span>Lesson Details</span></button>
            </div>
            <span class="cap">Title, goal, subject, level, language</span>
          </div>
          <div class="grp">
            <!-- The style is for reading pages only: with none in the lesson the buttons rest, and the caption says why. -->
            <div class="btns" role="group" aria-label="Display style" aria-describedby="ds-cap">
              @for (d of styles; track d.key) {
                <button type="button" class="rb big" [class.on]="s.style === d.key" [attr.aria-pressed]="s.style === d.key" (click)="act.emit({ kind: 'style', style: d.key })" [disabled]="s.stylePages < 1" [title]="s.stylePages ? d.hint : 'Display styles are for reading pages, and this lesson has none yet. Add one with Insert → Reading Page.'">
                  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="styleIcon[d.key]" /></svg><span>{{ d.label }}</span>
                </button>
              }
            </div>
            <span class="cap" id="ds-cap">{{ s.stylePages ? 'Display style · ' + (s.stylePages === 1 ? '1 reading page' : s.stylePages + ' reading pages') : 'Display style · no reading pages yet' }}</span>
          </div>
          <div class="grp">
            <!-- The words of the page in view (a reading page, a song or the Text), smaller on the child's phone (never
                 bigger than the reading level's size). -->
            <div class="btns" role="group" aria-label="Text size of this page" aria-describedby="ts-cap">
              <button type="button" class="rb big" (click)="act.emit({ kind: 'text-size', step: -1 })" [disabled]="!s.sizePage || s.textScale <= 60" [title]="s.sizePage ? 'Smaller words on this page, on the child’s phone (Ctrl+[)' : 'For reading pages, Sing-Along Pages, pages with Text and Affirmations: open one first'"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.textDown" /></svg><span>Smaller Text</span></button>
              <div class="meter-box" [class.rest]="!s.sizePage" role="status">
                <span class="mb-n">{{ s.sizePage ? s.textScale + '%' : '–' }}</span>
                <span class="mb-l">{{ s.sizePage ? s.textPt + ' pt' : 'no page' }}</span>
              </div>
              <button type="button" class="rb big" (click)="act.emit({ kind: 'text-size', step: 1 })" [disabled]="!s.sizePage || s.textScale >= 100" [title]="s.sizePage ? 'Bigger words on this page, up to the reading level’s size (Ctrl+])' : 'For reading pages, Sing-Along Pages, pages with Text and Affirmations: open one first'"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.textUp" /></svg><span>Bigger Text</span></button>
            </div>
            <span class="cap" id="ts-cap">{{ s.sizePage ? 'Text size · this page' : 'Text size · reading pages, songs, Text, Affirmations' }}</span>
          </div>
          <div class="grp">
            <div class="btns">
              <button type="button" class="rb big" [class.on]="s.shuffle" [attr.aria-pressed]="s.shuffle" (click)="act.emit({ kind: 'shuffle', on: !s.shuffle })" [disabled]="s.activityPages < 2" [title]="s.activityPages < 2 ? 'Add 2 or more activities first' : (s.shuffle ? 'On: ' : '') + 'A new order every time the lesson is played. Your own order is kept: press again to play in your order.'"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.shuffle" /></svg><span>Shuffle Activities</span></button>
              <button type="button" class="rb big" [class.on]="s.shuffleQuestions" [attr.aria-pressed]="s.shuffleQuestions" (click)="act.emit({ kind: 'shuffle-questions', on: !s.shuffleQuestions })" [disabled]="!s.shuffle" title="Mix the questions inside each activity too (their numbers stay)"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.mix" /></svg><span>Also the Questions</span></button>
            </div>
            <span class="cap">{{ s.shuffle ? 'Activity order · your order is kept' : 'Activity order' }}</span>
          </div>
          <div class="grp">
            <div class="btns">
              <button type="button" class="rb big" (click)="act.emit({ kind: 'classes' })"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.classes" /></svg><span>Send to Classes</span>@if (s.classes) { <em class="n">{{ s.classes }}</em> }</button>
            </div>
            <span class="cap">Who gets it</span>
          </div>
        }
        @case ('review') {
          <div class="grp">
            <div class="btns">
              <div class="meter-box">
                <span class="mb-n">{{ s.bytes }}</span>
                <span class="mb-l">of 2 MB pack</span>
              </div>
            </div>
            <span class="cap">Pack size</span>
          </div>
          <div class="grp">
            <div class="btns">
              <button type="button" class="rb big" (click)="act.emit({ kind: 'play' })"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.play" /></svg><span>Play from Start</span></button>
              <button type="button" class="rb big primary" (click)="act.emit({ kind: 'publish' })" [disabled]="s.publishDisabled"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.publish" /></svg><span>{{ s.publishLabel }}</span></button>
            </div>
            <span class="cap">Try it, then send it</span>
          </div>
          <div class="grp">
            <div class="btns">
              <div class="stack">
                <button type="button" class="rb small" (click)="act.emit({ kind: 'copy' })" title="A new draft with its own pictures and recordings"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="more.copy" /></svg><span>Make a Copy</span></button>
                <button type="button" class="rb small" (click)="act.emit({ kind: 'unpublish' })" [disabled]="!s.onPhones" [title]="s.onPhones ? 'Off the family phones, and back to a draft' : 'No family phone has it now'"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="more.unpublish" /></svg><span>Unpublish</span></button>
              </div>
              <div class="stack">
                <button type="button" class="rb small" (click)="act.emit({ kind: 'archive' })" title="Put away for as long as you want"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="more.archive" /></svg><span>Archive</span></button>
                <button type="button" class="rb small danger" (click)="act.emit({ kind: 'delete' })" title="Kept in the Trash for 30 days"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="ic.remove" /></svg><span>Move to Trash</span></button>
              </div>
            </div>
            <span class="cap">Lesson</span>
          </div>
        }
      }
    </div>
    @if (toolStrip.right()) {
      <button type="button" class="edge" tabindex="-1" aria-label="Show more tools" (click)="toolStrip.by(1)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg></button>
    }
    @if (picked(); as k) {
      <pl-ribbon-card [tool]="k" [place]="cardPlace()" (add)="addPicked()" (keydown)="keys($event)" />
    }
    </div>
    }
  `,
  styles: `
    :host { display: block; background: var(--surface); border-bottom: 1px solid var(--line); }
    .tabrow { display: flex; align-items: center; gap: 6px; padding: 0 12px 0 0; }
    .strip { display: flex; min-width: 0; }
    .tabs { display: flex; gap: 2px; padding: 0 0 0 12px; overflow-x: auto; scrollbar-width: none; min-width: 0; }
    .tabs::-webkit-scrollbar, .panel::-webkit-scrollbar { display: none; }
    .t-short { display: none; }
    .grow { flex: 1; }
    /* Where a strip has more than fits (only then; never on a wide screen): its edge fades, and an arrow beside it
       moves it along. The arrows take their own room, so they never cover a tab or a tool. */
    .panel-wrap { display: flex; --rb-h: 104px; position: relative; isolation: isolate; }
    .panel-wrap .panel { flex: 1; min-width: 0; }
    /* The card of the chosen tool floats over the page below. */
    .panel-wrap.picking { z-index: 6; }
    .edge {
      flex: none; width: 34px; border: 0; padding: 0; cursor: pointer; display: grid; place-items: center; color: var(--ink-2); background: none;
    }
    .panel-wrap .edge { background: transparent; border-top: 1px solid var(--line); }
    .edge svg {
      width: 26px; height: 26px; padding: 4px; border-radius: 50%; background: var(--surface); box-shadow: 0 0 0 1px var(--line-strong), 0 2px 6px -2px rgba(20, 27, 24, .25);
    }
    .edge path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .edge:hover svg { color: var(--accent); }
    .more-r > .tabs, .more-r > .panel { -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(90deg, #000 calc(100% - 28px), transparent); }
    .more-l > .tabs, .more-l > .panel { -webkit-mask-image: linear-gradient(270deg, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(270deg, #000 calc(100% - 28px), transparent); }
    .more-l.more-r > .tabs, .more-l.more-r > .panel {
      -webkit-mask-image: linear-gradient(90deg, transparent, #000 28px, #000 calc(100% - 28px), transparent);
      mask-image: linear-gradient(90deg, transparent, #000 28px, #000 calc(100% - 28px), transparent);
    }
    /* What's missing, beside the tabs: red while something needed is missing, amber for the rest, green when done. */
    .missing {
      flex: none; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 6px 0 10px; border-radius: 999px; cursor: pointer;
      border: 1px solid #e0b04d; background: #fbf3dc; color: #6b4b00; font: 700 13px var(--font); white-space: nowrap;
    }
    .missing.need { border-color: #e9b4ab; background: #fbebe8; color: #8f3326; }
    .missing.clear { border-color: var(--accent-tint-2); background: var(--accent-tint); color: var(--title); padding-right: 12px; }
    .missing svg path, .hide svg path { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .missing .count { min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; display: grid; place-items: center; background: #a35f00; color: #fff; font-size: 11.5px; }
    .missing.need .count { background: #b4473a; }
    .missing:hover { filter: brightness(.97); }
    .missing:focus-visible, .hide:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    .hide {
      flex: none; display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 10px; border-radius: 8px; border: 1px solid transparent;
      background: none; color: var(--ink-2); font: 600 12.5px var(--font); cursor: pointer; white-space: nowrap;
    }
    .hide:hover { border-color: var(--line); background: var(--surface-2); }
    /* Tablets and phones (the editor's own width): What's missing shows its count, Shortcuts and Hide their icons. */
    @container (max-width: 820px) { .hide span, .missing span { display: none; } .missing { padding: 0 6px; } }
    .tabs button {
      border: 0; background: none; padding: 9px 14px 8px; font: 700 13.5px var(--font); color: var(--ink-2); cursor: pointer;
      border-bottom: 3px solid transparent; white-space: nowrap; transition: color .15s, border-color .25s ease;
    }
    .tabs button:hover { color: var(--title); }
    .tabs button.on { color: var(--title); border-bottom-color: var(--accent); }
    .tabs button:focus-visible { outline: 3px solid var(--accent); outline-offset: -3px; border-radius: 6px; }
    /* The same height on every tab, so the page below never jumps when the tab changes. */
    .panel { display: flex; align-items: stretch; gap: 0; padding: 6px 8px 4px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; background: transparent; border-top: 1px solid var(--line); height: var(--rb-h); box-sizing: border-box; }
    /* More tools than fit: the mouse can pull the row along (the arrows do the same). */
    .more-l > .panel, .more-r > .panel { cursor: grab; user-select: none; }
    .panel-wrap > .panel.dragging, .panel.dragging .rb:not(:disabled) { cursor: grabbing; }
    .panel.dragging .rb:not(.on, .primary, .sel) { background: none; border-color: transparent; transform: none; }
    .grp { display: grid; grid-template-rows: 1fr auto; padding: 0 8px; border-right: 1px solid var(--line); flex: none; }
    .grp:last-child { border-right: 0; }
    .btns { display: flex; align-items: stretch; gap: 2px; }
    .cap { text-align: center; font-size: 11px; color: var(--bg-wave-muted); padding: 3px 4px 1px; white-space: nowrap; }
    /* The Activities tab: one of AHA's guides (or the other practice) at a time, by learning level. */
    .sec { display: flex; align-items: stretch; flex: none; animation: sec-in .22s ease-out; }
    @keyframes sec-in { from { opacity: 0; transform: translateX(10px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .sec { animation: none; } }
    .voice-pick { display: grid; align-content: center; gap: 4px; padding: 0 8px 0 4px; font: 600 12px var(--font); color: var(--ink-2); }
    .voice-pick .select { min-height: 34px; padding: 2px 8px; font-size: 13px; width: auto; }
    .rb-level .cap { font-weight: 700; color: var(--title); }
    .rb-level .rb.big { padding-bottom: 0; }
    .rb {
      display: grid; justify-items: center; align-content: start; gap: 4px; border: 1px solid transparent; border-radius: 8px;
      background: none; color: var(--ink); cursor: pointer; font: 600 12px/1.2 var(--font); text-align: center; position: relative;
    }
    .rb.big { width: 84px; padding: 6px 4px 4px; }
    .rb.big span { max-width: 78px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .rb svg path { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .rb svg { color: var(--accent); }
    .rb.pic img { object-fit: contain; }
    .rb:hover:not(:disabled) { background: var(--white); border-color: var(--line); }
    .rb:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
    .rb.on { background: var(--accent-tint); border-color: var(--accent-tint-2); color: var(--title); }
    .rb.sel, .rb.sel:hover:not(:disabled) { background: var(--white); border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); color: var(--title); }
    .rb:disabled { opacity: .42; cursor: not-allowed; }
    /* Wide enough for its name on one line, so "Coming soon" and the caption below stay inside the ribbon. */
    .rb.big.soon { width: 112px; }
    .rb.big.soon span { max-width: 106px; }
    .rb.soon:disabled { opacity: 1; color: var(--muted); }
    .rb.soon svg { color: var(--muted); }
    .rb em { font-style: normal; }
    .rb.soon em { font-size: 10px; font-weight: 700; letter-spacing: .03em; text-transform: uppercase; white-space: nowrap; color: var(--warn, #8a5a00); background: var(--warn-bg, #fbf3dc); padding: 1px 5px; border-radius: 999px; }
    .rb .n { position: absolute; top: 2px; right: 6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: var(--accent); color: #fff; font-size: 11px; font-weight: 700; display: grid; place-items: center; }
    .rb .n.warn { background: #d6453b; }
    .rb.primary { background: var(--accent); color: #fff; }
    .rb.primary svg { color: #fff; }
    .rb.primary:hover:not(:disabled) { background: var(--accent-strong, #0f544b); border-color: transparent; }
    .stack { display: grid; align-content: center; gap: 2px; }
    .rb.small { display: flex; align-items: center; gap: 6px; padding: 5px 8px; font-size: 12.5px; justify-items: start; }
    .rb.small.danger { color: var(--red, #b3261e); }
    .rb.small.danger svg { color: currentColor; }
    .meter-box { display: grid; align-content: center; justify-items: center; padding: 0 10px; min-width: 84px; }
    .meter-box.rest { opacity: .42; }
    .mb-n { font: 700 17px var(--font); color: var(--title); }
    .mb-l { font-size: 11.5px; color: var(--muted); }
    @media (prefers-reduced-motion: no-preference) { .rb { transition: background .12s, border-color .12s, transform .12s; } }
    .rb:active:not(:disabled) { transform: scale(.96); }
    /* Hide and show the ribbon: the panel folds (the page below glides with it) and the arrow turns over. */
    .chev { transition: transform .32s cubic-bezier(.2, .8, .2, 1); }
    .chev.down { transform: rotate(180deg); }
    .rb-open { animation: rb-open .42s cubic-bezier(.2, .9, .25, 1); overflow: hidden; }
    .rb-open .grp { animation: rb-grp-in .22s cubic-bezier(.2, .8, .2, 1) both; }
    .rb-open .grp:nth-child(2) { animation-delay: .03s; }
    .rb-open .grp:nth-child(3) { animation-delay: .06s; }
    .rb-open .grp:nth-child(4) { animation-delay: .09s; }
    .rb-open .grp:nth-child(n + 5) { animation-delay: .12s; }
    .rb-close { animation: rb-close .24s cubic-bezier(.4, 0, .6, 1) forwards; overflow: hidden; }
    .rb-close .grp { animation: rb-grp-out .14s ease-in forwards; }
    @keyframes rb-open { from { height: 0; } to { height: var(--rb-h); } }
    @keyframes rb-close { from { height: var(--rb-h); } to { height: 0; } }
    @keyframes rb-grp-in { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: none; } }
    @keyframes rb-grp-out { to { opacity: 0; transform: translateY(-6px); } }
    @media (prefers-reduced-motion: reduce) {
      .rb-open, .rb-close, .rb-open .grp, .rb-close .grp { animation: none; }
      .chev { transition: none; }
      .rb:active:not(:disabled) { transform: none; }
    }
    /* Touch screens: 44 px to tap (the ribbon is a little taller, so two small buttons fit above a caption).
       No keyboard on a phone or tablet, so no Shortcuts button there. */
    @media (pointer: coarse) {
      .tabs button { min-height: 44px; }
      .edge { width: 44px; }
      .panel-wrap { --rb-h: 118px; }
      .rb.small { min-height: 44px; }
      .missing, .hide { position: relative; }
      .missing::after, .hide::after { content: ""; position: absolute; inset: -7px -3px; }
    }
    @media (hover: none) and (pointer: coarse) { .kbd { display: none; } }
    /* Phones, upright or held sideways: the smallest ribbon that still reads, about 86 px tall instead of 144 px
       (the teacher's call, 28 Nov 2026: two fingers zoom in any time). The tools are small tiles with their names on
       two short lines, the tabs and buttons slimmer, and no captions under the groups. */
    @mixin compact {
      .tabrow { gap: 4px; padding-right: 6px; }
      .tabs { padding-left: 4px; gap: 0; }
      .tabs button { min-height: 0; padding: 7px 6px 5px; font-size: 12px; border-bottom-width: 2px; }
      .missing, .hide { height: 24px; }
      .missing { gap: 3px; padding: 0 4px; font-size: 11px; }
      .missing.clear { padding-right: 6px; }
      .hide { padding: 0 5px; }
      .missing svg, .hide svg { width: 14px; height: 14px; }
      .missing .count { min-width: 16px; height: 16px; padding: 0 4px; font-size: 10px; }
      .missing::after, .hide::after { inset: -3px -2px; }
      .edge { width: 24px; }
      .edge svg { width: 18px; height: 18px; padding: 2px; }
      .panel-wrap { --rb-h: 56px; }
      .panel { padding: 3px 4px; }
      .grp { padding: 0 3px; }
      .btns { gap: 1px; }
      .cap { display: none; }
      /* The learning levels stay readable: their names stand in front of their activities. */
      .rb-level { display: flex; align-items: center; }
      .rb-level .cap { display: block; order: -1; width: 62px; white-space: normal; padding: 0 2px; font-size: 9.5px; line-height: 1.15; }
      .rb { gap: 2px; border-radius: 6px; font-size: 10px; line-height: 1.15; }
      .rb.big { width: auto; min-width: 48px; max-width: 88px; padding: 3px 3px 2px; }
      .rb.big span { max-width: 84px; }
      .rb.big > svg { width: 18px; height: 18px; }
      .rb.pic img { width: 20px; height: 20px; }
      .rb.small { min-height: 24px; padding: 0 5px; gap: 4px; font-size: 10.5px; }
      .rb.small svg { width: 13px; height: 13px; }
      .stack { gap: 1px; }
      .rb .n { top: 0; right: 1px; min-width: 14px; height: 14px; padding: 0 3px; font-size: 9.5px; }
      .rb.big.soon { width: auto; min-width: 56px; }
      .rb.big.soon span { max-width: 84px; }
      .rb.soon em { position: absolute; top: 0; left: 50%; transform: translateX(-50%); padding: 0 3px; font-size: 7px; letter-spacing: 0; white-space: nowrap; }
      .meter-box { min-width: 54px; padding: 0 4px; }
      .mb-n { font-size: 13px; }
      .mb-l { font-size: 9.5px; }
    }
    /* Phones: the last tab reads "Publish". */
    @container (max-width: 599px) {
      .t-long { display: none; }
      .t-short { display: inline; }
      @include compact;
    }
    /* A phone held sideways is wide but short: the same small ribbon. */
    @media (pointer: coarse) and (max-height: 520px) {
      @include compact;
    }
  `,
})
export class Ribbon {
  readonly tab = model<RibbonTab>('insert');
  /** The ribbon's buttons are hidden (only the tabs show), for more room to work. */
  readonly collapsed = model(false);
  /** Motion starts after the first showing (the ribbon does not fold open every time the editor opens). */
  readonly motion = signal(false);
  readonly state = input.required<RibbonState>();
  readonly act = output<RibbonAction>();

  /** Whether the ribbon was hidden when the latest click on a tab began (a double-click's first click opens it). */
  private hiddenAtPress = false;

  /** A tab shows its buttons, opening the ribbon if it was hidden. */
  pick(t: RibbonTab, e?: MouseEvent): void {
    if (!e || e.detail <= 1) this.hiddenAtPress = this.collapsed();
    this.tab.set(t);
    if (this.collapsed()) this.collapsed.set(false);
  }

  /** A double-click on a tab hides a showing ribbon, and keeps a hidden one open, as in Office. */
  flip(): void {
    this.collapsed.set(!this.hiddenAtPress);
  }

  readonly tabs: { key: RibbonTab; label: string; short?: string }[] = [
    { key: 'lesson', label: 'Lesson' },
    { key: 'insert', label: 'Insert' },
    { key: 'activities', label: 'Activities' },
    { key: 'voice', label: 'Voice' },
    { key: 'review', label: 'Review & Publish', short: 'Publish' },
  ];

  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly tabStrip = viewChild('tabStrip', { read: ScrollEdges });
  private readonly toolStrip = viewChild('toolStrip', { read: ScrollEdges });

  constructor() {
    afterNextRender(() => this.motion.set(true));
    // On a narrow screen the chosen tab scrolls into view, and another tab's tools start from their beginning.
    afterRenderEffect(() => {
      const t = this.tab();
      const open = !this.collapsed();
      untracked(() => {
        this.tabStrip()?.show(this.host.querySelector('#rt-' + t));
        if (open) this.toolStrip()?.reset();
      });
    });
    // An arrow that shows or goes moves the row: the card stays under its button.
    afterRenderEffect(() => {
      const s = this.toolStrip();
      s?.left();
      s?.right();
      untracked(() => this.place());
    });
  }
  readonly icon = subjectIcon;
  readonly ic = I;
  readonly more = ACTION_ICONS;
  readonly styles = DISPLAY_STYLES;
  readonly styleIcon: Record<DisplayStyle, string> = { pad: I.pad, storybook: I.storybook, focus: I.focus };
  /** AHA's activities by guide and learning level, and the ones that are not in AHA's guides. */
  private static readonly GUIDE_NAMES = GUIDE_NAMES;
  /** The tools this lesson's subject leaves out, brought back by the teacher. */
  readonly showAll = signal(false);
  readonly tools = computed(() => subjectTools(this.state().subject, this.showAll()));
  readonly sections = computed(() => this.tools().guides.map((key) => ({ key, ...Ribbon.GUIDE_NAMES[key] })));
  /** The guide on show: the one that fits the lesson's subject, until the teacher picks another. */
  private readonly chosen = signal<Guide | null>(null);
  readonly section = computed<Guide>(() => {
    const c = this.chosen();
    return c && this.tools().guides.includes(c) ? c : this.tools().first;
  });
  /** AHA's guide on show, by learning level; none for the other practice. */
  readonly guide = computed(() => AHA_GUIDES.find((g) => g.name === Ribbon.GUIDE_NAMES[this.section()].name));

  show(g: Guide): void {
    this.chosen.set(g);
    this.toolStrip()?.reset();
  }

  flipAll(): void {
    this.showAll.update((v) => !v);
  }

  /** What the Insert tab adds. Renaming and removing a part are not in it: they work at once. */
  private readonly insertRows = computed<ToolRow[]>(() => {
    const { inPart, timer } = this.state();
    return [
      {
        name: 'Parts',
        tools: [
          { id: 'part', name: 'New Part', short: 'New Part', hint: 'A part of the lesson with its own name and its own pages.', meta: '', add: 'Add this Part', path: I.part, action: { kind: 'part' } },
          {
            id: 'timer', name: 'Part Timer', short: timer ? 'Timer ' + timer : 'Part Timer', hint: 'A countdown on this part: time to answer its activities, or a break. It never marks a child wrong.', meta: '', add: timer ? 'Change this Timer' : 'Add this Timer',
            path: I.hourglass, disabled: !inPart, action: { kind: 'timer' },
          },
        ],
      },
      { name: 'Read or sing', tools: READ_TOOLS },
      { name: 'Content · added to this page, or on a new page after it', tools: this.blocks().map(blockTool) },
      { name: 'Encourage · its own page', tools: AFFIRM_TOOLS },
    ];
  });
  /** What the Insert or the Activities tab has to add; the activities by learning level or by kind. */
  readonly rows = computed<ToolRow[]>(() => {
    if (this.tab() === 'insert') return this.insertRows();
    const g = this.guide();
    if (g) return g.levels.map((l) => ({ name: l.level, tools: l.kinds.map(activity) }));
    if (this.section() === 'format') return FORMAT;
    const any: ToolRow = {
      name: 'Any subject',
      tools: [
        PRACTICE_TOOL,
        {
          id: 'question', name: this.questionName(), short: this.questionName(), hint: 'A question at the end of the lesson: choices, true or false, matching, put in order and more.', meta: '', add: ADD, path: I.question, action: { kind: 'question' },
        },
      ],
    };
    return this.tools().numbers ? [{ name: 'Numbers', tools: OTHER_KINDS.map(activity) }, any] : [any];
  });
  private readonly questionName = computed(() => (this.state().checkpoint ? 'Checkpoint Question' : 'Tap Question'));
  private readonly all = computed(() => this.rows().flatMap((r) => r.tools).filter((k) => !k.disabled));
  readonly rowName = computed(() => {
    if (this.tab() === 'insert') return 'Add to the lesson';
    const g = this.guide();
    return g ? g.name + ', from AHA’s Activity Guide' : this.section() === 'format' ? 'The activities of AHA’s lesson format' : 'Other practice';
  });

  // ---------- Choose something on the ribbon, then add it ----------
  /** What is chosen; none again with another tab or other activities on show. */
  readonly pickedId = linkedSignal<string, string | null>({ source: () => `${this.tab()} ${this.collapsed()} ${this.section()} ${this.showAll()}`, computation: () => null });
  readonly picked = computed(() => this.all().find((k) => k.id === this.pickedId()));
  /** The Tab key stops once in the row: at the chosen tool, or the first; left and right go on from there. */
  readonly tabStop = computed(() => this.picked()?.id ?? this.all()[0]?.id);
  readonly cardPlace = signal<CardPlace>({ left: 8, width: 300, tip: null });

  choose(id: string): void {
    this.pickedId.set(id);
    const b = this.toolButton(id);
    b?.focus({ preventScroll: true });
    this.toolStrip()?.clear(b);
    this.place();
  }

  addPicked(): void {
    const k = this.picked();
    if (!k) return;
    this.close();
    this.act.emit(k.action);
  }

  /** Closes the card; the keyboard stays at the button. */
  private close(): void {
    this.toolButton(this.pickedId())?.focus({ preventScroll: true });
    this.pickedId.set(null);
  }

  keys(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const here = (e.target as Element).closest<HTMLElement>('[data-tool]')?.dataset['tool'];
    const id = here ?? this.pickedId();
    const i = this.all().findIndex((k) => k.id === id);
    if (i < 0) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const next = this.all()[i + (e.key === 'ArrowLeft' ? -1 : 1)];
      this.choose((next ?? this.all()[i]).id);
    } else if (e.key === 'Escape' && this.picked()) this.close();
    // Enter on the chosen tool adds it; a key held down does not choose and add in one go.
    else if (e.key === 'Enter' && here && (here === this.pickedId() || e.repeat)) {
      if (!e.repeat) this.addPicked();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  /** A press outside the tools closes the card, and so does a click between them (a drag of the row does not). */
  away(e: Event): void {
    if (this.pickedId() && !(e.target as Element).closest?.('.panel-wrap')) this.pickedId.set(null);
  }
  blank(e: Event): void {
    if (this.pickedId() && !(e.target as Element).closest('[data-tool]')) this.pickedId.set(null);
  }

  /** The card stands under its button, inside the screen, also while the row moves. */
  place(): void {
    const b = this.toolButton(this.pickedId());
    const wrap = b?.closest('.panel-wrap')?.getBoundingClientRect();
    const row = b?.closest('.panel')?.getBoundingClientRect();
    if (!b || !wrap || !row) return;
    const r = b.getBoundingClientRect();
    const mid = r.left + r.width / 2;
    const width = Math.min(304, wrap.width - 16);
    const left = Math.max(8, Math.min(mid - wrap.left - width / 2, wrap.width - width - 8));
    const inView = mid > row.left && mid < row.right;
    this.cardPlace.set({ left, width, tip: inView ? Math.max(18, Math.min(mid - wrap.left - left, width - 18)) : null });
  }

  private toolButton(id: string | null): HTMLElement | null {
    return id ? this.host.querySelector<HTMLElement>(`[data-tool="${id}"]`) : null;
  }

  readonly voices = VOICES;
  pickVoice(v: string): void {
    if (isVoice(v)) this.act.emit({ kind: 'voice', voice: v });
  }

  /** The content a page can hold, in the order teachers reach for them. */
  readonly blocks = computed(() => BLOCK_TOOLS.filter((b) => !this.tools().hiddenBlocks.includes(b.type)));
}

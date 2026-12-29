import { Component, computed, inject, input, output, signal } from '@angular/core';
import { ANSWER_TYPES, blocksText } from '../../core/math-import';
import { answerTypeLabel } from '../../core/lesson-parts';
import { BLOCK_INFO, BLOCK_TYPES, MAX_BLOCKS, MAX_SET_ITEMS, emptyBlock, headingTarget, moveIntoHeading } from '../../core/math-builder';
import { Activity, AffirmBlock, Block, BlockType, SetBlock, SetItem, SetKind } from '../../core/models';
import { emptyQuestion, isFormat, isTask, questionsOf, teacherChecks, withQuestions } from '../../core/child-tasks';
import { choiceFilled } from '../../core/choices';
import { blockFiles } from '../../core/lesson-files';
import { todoParts } from '../../core/todo';
import { AFFIRM_POSE_INFO, AFFIRM_STARTERS, affirmPose } from '../../core/affirm';
import { KINDS, OBJECTS, buildItem, finishSet, kindInfo, nextItem, unevenShare } from '../../core/number-activities';
import { BUILD_GAP, buildEnds, eachOf, isSum, isTarl, minutesLabel, othersOf, placed, shownAnswer, splitSyllables, tarlProblem } from '../../core/tarl-activities';
import { PATTERNS, isFloorGame, isTimes } from '../../core/tarl-boards';
import { isOwn } from '../../core/own-words';
import { Confirm } from '../../core/confirm';
import { MediaTrash } from '../../core/media-trash';
import { subjectIcon } from '../../core/subjects';
import { PAPER_KINDS, isStarterInstruction, paperInstruction } from '../../core/paper';
import { PaperKind } from '../../core/models';
import { Recording, VoiceRecorder } from '../../shared/voice-recorder';
import { QuestionCards } from './question-cards';
import { TaskFields } from './task-fields';

type Loose = Record<string, unknown> & { items?: Record<string, unknown>[] };

/** Whether the teacher has written anything in a block (removing an empty one needs no question). */
export function blockHasContent(b: Block): boolean {
  const started = (it: SetItem) => (it.q ? !!it.q.prompt.trim() || it.q.choices.some((_, i) => choiceFilled(it.q!, i)) : !!(it.prompt.trim() || it.answer.trim()));
  if (b.type === 'set') return !!(b.instruction.trim() || b.items.some(started));
  return !!blocksText([b]).trim();
}

/** What one item of each kind of block is called, for the "… removed. Undo" message. */
const ITEM_NAME: Record<BlockType, string> = {
  text: 'Text',
  route: 'To-do item',
  terms: 'Word card',
  bullets: 'Key point',
  steps: 'Step',
  numbers: 'Number card',
  examples: 'Example',
  set: 'Question',
  affirm: 'Affirmation',
};

/**
 * Editing a page built from blocks (AHA Math lessons): each block in its own box, labelled with how the phone
 * shows it. Lists get one field per item; a numbered activity gets a table with the answer key.
 */
@Component({
  selector: 'pl-block-editor',
  imports: [VoiceRecorder, QuestionCards, TaskFields],
  template: `
    @for (b of blocks(); track $index; let k = $index, first = $first, last = $last) {
      <div class="block" [class.land]="k === landing()">
        @let info = blockInfo[b.type];
        <div class="bh">
          <i>{{ info.icon }}</i>{{ info.label }}<span class="hint">{{ b.type === 'set' ? setHint(b) : info.hint }}</span>
          @if (blocks().length > 1) {
            <span class="tools">
              <button type="button" class="tool" (click)="moveBlock(k, -1)" [disabled]="first" [attr.aria-label]="'Move ' + info.label + ' up'">
                <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
              </button>
              <button type="button" class="tool" (click)="moveBlock(k, 1)" [disabled]="last" [attr.aria-label]="'Move ' + info.label + ' down'">
                <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
              </button>
              <button type="button" class="tool del" (click)="removeBlock(k)" [attr.aria-label]="'Remove ' + info.label">✕</button>
            </span>
          }
        </div>
        <!-- What the child does with it on the phone (the preview beside the editor works the same way). -->
        @if (info.phone) {
          <p class="on-phone">
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg>
            <span><b>On the phone:</b> {{ info.phone }}</span>
          </p>
        }
        @switch (b.type) {
          @case ('text') {
            <label class="fl">
              <span class="fl-l">Words the child reads</span>
              <textarea class="textarea" rows="2" [value]="b.text" (input)="set(k, 'text', val($event))" placeholder="e.g. Ang numero ay may pangalan. Basahin natin ang mga numero."></textarea>
            </label>
            <!-- A short line right above a list is usually its title: one click makes it the list's heading. -->
            @if (headingFor(k); as list) {
              <div class="as-head" role="note">
                <span>This looks like a title. As the {{ list }} heading it stays on one line, above its cards.</span>
                <button type="button" class="btn btn-ghost btn-sm" (click)="useAsHeading(k)">Use as the heading of the {{ list }} below</button>
              </div>
            }
          }
          @case ('route') {
            <label class="fl">
              <span class="fl-l">Heading <small>(optional)</small></span>
              <input class="input ttl" [value]="b.title ?? ''" (input)="set(k, 'title', val($event) || undefined)" placeholder="e.g. Mga Gagawin Ngayon" />
            </label>
            @let linked = partNames().length ? partsOf(b) : null;
            @if (linked) {
              <div class="row todo heads" aria-hidden="true"><span class="fl-l">To-do items, in the order of the lesson</span><span class="fl-l">Ready to tick after</span></div>
            } @else { <span class="fl-l">To-do items, in the order of the lesson</span> }
            @for (r of b.items; track $index; let i = $index) {
              <div class="row" [class.one]="!linked" [class.todo]="linked">
                <input class="input" [value]="r" (input)="setItem(k, i, null, val($event))" [attr.aria-label]="'To-do item ' + (i + 1)" [placeholder]="i === 0 ? 'e.g. Magic Word' : 'e.g. Bata Break'" />
                @if (linked) {
                  <!-- The part whose end makes this line ready to tick: the one it names, or the one chosen here. -->
                  <select class="select" (change)="setPart(k, i, val($event))" [attr.aria-label]="'Part after which to-do item ' + (i + 1) + ' is ready to tick'">
                    <option value="" [selected]="!linked[i]">No part</option>
                    @for (p of partNames(); track p.key) { <option [value]="p.key" [selected]="p.key === linked[i]">{{ p.title }}</option> }
                  </select>
                }
                <button type="button" class="icon" (click)="remove(k, i)" [attr.aria-label]="'Remove to-do item ' + (i + 1)">✕</button>
              </div>
            }
            <button type="button" class="add" (click)="add(k, '')">+ Add a to-do item</button>
          }
          @case ('terms') {
            <label class="fl">
              <span class="fl-l">Heading <small>(optional)</small></span>
              <input class="input ttl" [value]="b.title ?? ''" (input)="set(k, 'title', val($event) || undefined)" placeholder="e.g. Mga Bagong Salita" />
            </label>
            <div class="row two heads" aria-hidden="true"><span class="fl-l">Word</span><span class="fl-l">Meaning</span></div>
            @for (t of b.items; track $index; let i = $index) {
              <div class="row two">
                <input class="input b" [value]="t.term" (input)="setItem(k, i, 'term', val($event))" [attr.aria-label]="'Word ' + (i + 1)" placeholder="e.g. Number Form" />
                <span class="means">
                  <input class="input" [value]="t.meaning" (input)="setItem(k, i, 'meaning', val($event))" [attr.aria-label]="'Meaning of word ' + (i + 1)" placeholder="e.g. The symbol of a number, such as 25" />
                  <input class="input slim" [value]="t.example ?? ''" (input)="setItem(k, i, 'example', val($event) || undefined)" [attr.aria-label]="'Example sentence for word ' + (i + 1)" placeholder="Example sentence (optional)" />
                </span>
                <button type="button" class="icon snd" [class.on]="!!t.audioId" (click)="soundOpen.set(soundOpen() === i ? null : i)" [attr.aria-expanded]="soundOpen() === i" [title]="t.audioId ? 'Your voice for this word' : 'Record this word: the child taps its card to hear it'" [attr.aria-label]="(t.audioId ? 'Your voice for word ' : 'Record word ') + (i + 1)">
                  <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></svg>
                </button>
                <button type="button" class="icon" (click)="remove(k, i)" [attr.aria-label]="'Remove word ' + (i + 1)">✕</button>
              </div>
              @if (soundOpen() === i) {
                <div class="word-voice">
                  <pl-voice-recorder [audioId]="t.audioId" [label]="'Record “' + (t.term.trim() || 'this word') + '”'" hint="The word, then its meaning if you like." (recorded)="onItemRecorded(k, i, $event)" (removed)="onItemRecordingRemoved(k, i)" />
                </div>
              }
            }
            <button type="button" class="add" (click)="add(k, { term: '', meaning: '' })">+ Add a word</button>
          }
          @case ('bullets') {
            <label class="fl">
              <span class="fl-l">Heading <small>(optional)</small></span>
              <input class="input ttl" [value]="b.title ?? ''" (input)="set(k, 'title', val($event) || undefined)" placeholder="e.g. Tandaan" />
            </label>
            <span class="fl-l">Key points</span>
            @for (t of b.items; track $index; let i = $index) {
              <div class="row one">
                <b class="mark">•</b>
                <input class="input" [value]="t" (input)="setItem(k, i, null, val($event))" [attr.aria-label]="'Key point ' + (i + 1)" placeholder="e.g. Ang sampuan ay sampung isahan." />
                <button type="button" class="icon" (click)="remove(k, i)" [attr.aria-label]="'Remove key point ' + (i + 1)">✕</button>
              </div>
            }
            <button type="button" class="add" (click)="add(k, '')">+ Add a key point</button>
          }
          @case ('steps') {
            <label class="fl">
              <span class="fl-l">Heading <small>(optional)</small></span>
              <input class="input ttl" [value]="b.title ?? ''" (input)="set(k, 'title', val($event) || undefined)" placeholder="e.g. Paano isulat ang numero" />
            </label>
            @for (s of b.items; track $index; let i = $index) {
              <div class="step">
                <b class="num">{{ i + 1 }}</b>
                <div class="fields">
                  <label class="fl">
                    <span class="fl-l">Step {{ i + 1 }}</span>
                    <input class="input" [value]="s.text" (input)="setItem(k, i, 'text', val($event))" placeholder="e.g. Count the tens first." />
                  </label>
                  <label class="fl">
                    <span class="fl-l">Filipino line <small>(optional)</small></span>
                    <input class="input" [value]="s.note ?? ''" (input)="setItem(k, i, 'note', val($event) || undefined)" placeholder="e.g. Bilangin muna ang sampuan." />
                  </label>
                  <label class="fl">
                    <span class="fl-l">Numbers to show <small>(optional, separated by commas)</small></span>
                    <input class="input" [value]="(s.chips ?? []).join(', ')" (input)="setChips(k, i, val($event))" placeholder="e.g. 10, 20, 30" />
                  </label>
                </div>
                <button type="button" class="icon" (click)="remove(k, i)" [attr.aria-label]="'Remove step ' + (i + 1)">✕</button>
              </div>
            }
            <button type="button" class="add" (click)="add(k, { text: '' })">+ Add a step</button>
          }
          @case ('numbers') {
            <label class="fl">
              <span class="fl-l">Heading <small>(optional)</small></span>
              <input class="input ttl" [value]="b.title ?? ''" (input)="set(k, 'title', val($event) || undefined)" placeholder="e.g. Mga numero mula 10 hanggang 50" />
            </label>
            <div class="pairs">
              @for (p of b.items; track $index; let i = $index) {
                <span class="pair">
                  <label class="fl"><span class="fl-l">Number</span><input class="input n" [value]="p.n" (input)="setItem(k, i, 'n', val($event))" placeholder="40" /></label>
                  <label class="fl"><span class="fl-l">Its name</span><input class="input" [value]="p.word" (input)="setItem(k, i, 'word', val($event))" placeholder="e.g. forty" /></label>
                  <button type="button" class="icon" (click)="remove(k, i)" [attr.aria-label]="'Remove number ' + (i + 1)">✕</button>
                </span>
              }
            </div>
            <button type="button" class="add" (click)="add(k, { n: '', word: '' })">+ Add a number</button>
          }
          @case ('examples') {
            <label class="fl">
              <span class="fl-l">Heading <small>(optional)</small></span>
              <input class="input ttl" [value]="b.title ?? ''" (input)="set(k, 'title', val($event) || undefined)" placeholder="e.g. Halimbawa" />
            </label>
            <div class="pairs">
              @for (p of b.items; track $index; let i = $index) {
                <span class="pair">
                  <label class="fl"><span class="fl-l">Number</span><input class="input n" [value]="p.n" (input)="setItem(k, i, 'n', val($event))" placeholder="25" /></label>
                  <label class="fl"><span class="fl-l">Word form</span><input class="input" [value]="p.word" (input)="setItem(k, i, 'word', val($event))" placeholder="e.g. twenty-five" /></label>
                  <button type="button" class="icon" (click)="remove(k, i)" [attr.aria-label]="'Remove example ' + (i + 1)">✕</button>
                </span>
              }
            </div>
            <button type="button" class="add" (click)="add(k, { n: '', word: '' })">+ Add an example</button>
          }
          @case ('affirm') {
            @let a = b;
            @if (!a.title?.trim() && !a.text.trim() && !a.closing?.trim()) {
              <!-- Still empty: one click starts from AHA's own words, to change as the teacher likes. -->
              <div class="af-start" role="group" [attr.aria-labelledby]="'af-start-' + k">
                <span class="fl-l" [id]="'af-start-' + k">Start from</span>
                @for (st of starters; track st.label) {
                  <button type="button" class="chip" (click)="startFrom(k, st.words)">{{ st.label }}</button>
                }
              </div>
            }
            <label class="fl">
              <span class="fl-l">Heading <small>(big letters at the top of the bubble)</small></span>
              <input class="input ttl af-title" maxlength="120" [value]="a.title ?? ''" (input)="set(k, 'title', val($event) || undefined)" placeholder="e.g. Kaya mo 'yan!" />
            </label>
            <label class="fl">
              <span class="fl-l">Message</span>
              <textarea class="textarea" rows="3" maxlength="600" [value]="a.text" (input)="set(k, 'text', val($event))" placeholder="e.g. Bawat pagsubok mo ay hakbang pasulong. Naniniwala ako sa iyo."></textarea>
            </label>
            <label class="fl">
              <span class="fl-l">Closing line <small>(optional, beside the guide, with a star)</small></span>
              <input class="input" maxlength="120" [value]="a.closing ?? ''" (input)="set(k, 'closing', val($event) || undefined)" placeholder="e.g. Ipagpatuloy mo lang." />
            </label>
            <div class="fl">
              <span class="fl-l" [id]="'af-pose-' + k">The guide</span>
              <div class="poses" role="group" [attr.aria-labelledby]="'af-pose-' + k">
                @for (p of poses; track p.key) {
                  <button type="button" class="pose" [class.on]="poseOf(a) === p.key" [attr.aria-pressed]="poseOf(a) === p.key" (click)="set(k, 'pose', p.key === 'point' ? undefined : p.key)">
                    <img [src]="'guide/' + p.key + '.webp'" alt="" height="46" />
                    <span>{{ p.label }}</span>
                  </button>
                }
              </div>
            </div>
            <div class="af-foot">
              <p>The child sees it in the middle of the screen, in the colours and 3D pictures of the lesson’s subject.</p>
              <button type="button" class="btn btn-primary btn-sm af-preview" (click)="previewAffirm.emit()">
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9" /><path d="M12 7.4l1.25 2.5 2.75.4-2 1.95.47 2.75L12 13.7l-2.47 1.3.47-2.75-2-1.95 2.75-.4z" fill="currentColor" /></svg>
                Preview this Affirmation
              </button>
            </div>
          }
          @case ('set') {
            @let s = b;
            @let kd = s.kind ?? 'practice';
            <div class="set-head">
              <label class="fl grow">
                <span class="fl-l">Activity name <small>(the child sees it)</small></span>
                <input class="input b" [value]="s.title" (input)="set(k, 'title', val($event))" placeholder="e.g. Isulat ang Numero" />
              </label>
              @if (kd === 'practice') {
                <label class="fl">
                  <span class="fl-l">Child answers with</span>
                  <select class="select" (change)="setAnswer(k, val($event))">
                    @for (a of answerTypes; track a.key) { <option [value]="a.key" [selected]="a.key === s.answer">{{ a.label }}</option> }
                  </select>
                </label>
              } @else {
                <!-- A number activity: how the child answers comes with the kind. -->
                <span class="kind-chip"><img [src]="icon(kinfo(kd).icon)" alt="" width="20" height="20" />{{ kinfo(kd).label }}<small>{{ kinfo(kd).levels }}@if (kinfo(kd).minutes; as m) { · {{ mins(m) }} in AHA’s guide }</small></span>
              }
            </div>
            <!-- Where the child answers: on the phone (checked against the key) or on paper (notebook or activity sheet). -->
            @if (!isFormat(kd) || kd === 'typed') {
            <div class="where">
              <span class="fl-l" [id]="'where-' + k">Where the child answers</span>
              <div class="seg" role="group" [attr.aria-labelledby]="'where-' + k">
                <button type="button" [class.on]="placeOf(s) === 'phone'" [attr.aria-pressed]="placeOf(s) === 'phone'" (click)="setWhere(k, null)">
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.9" /><path d="M10.5 18.5h3" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" /></svg>
                  On the phone
                </button>
                <button type="button" [class.on]="placeOf(s) === 'paper'" [attr.aria-pressed]="placeOf(s) === 'paper'" (click)="setWhere(k, s.paper === 'sheet' ? 'sheet' : 'notebook')">
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h9l3 3v14H6z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" /><path d="M9 10h6M9 13.5h6M9 17h4" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" /></svg>
                  On paper
                </button>
                @if (floorGame(kd)) {
                  <button type="button" [class.on]="placeOf(s) === 'floor'" [attr.aria-pressed]="placeOf(s) === 'floor'" (click)="setWhere(k, 'floor')">
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 9.3h16M4 14.700h16M9.300 4v16M14.700 4v16" fill="none" stroke="currentColor" stroke-width="1.800" /></svg>
                    On the floor
                  </button>
                }
              </div>
              @if (placeOf(s) === 'floor') {
                <p class="where-hint">A real game at home: the phone shows the family AHA’s steps and calls each {{ kd === 'jump' ? 'number' : 'letter' }}. The child taps <b>TAPOS NA!</b> after the game.</p>
              } @else if ((own(kd) || isTask(kd)) && placeOf(s) === 'phone') {
                <p class="where-hint">The child answers in their own words on the phone. Nothing is marked wrong: you read it in Results and record your check.</p>
              } @else if (s.where === 'paper') {
                <label class="fl paper-kind">
                  <span class="fl-l">Written in</span>
                  <select class="select" (change)="setWhere(k, paperOf(val($event)))">
                    @for (pk of paperKinds; track pk.key) { <option [value]="pk.key" [selected]="(s.paper ?? 'notebook') === pk.key">{{ pk.label }}</option> }
                  </select>
                </label>
                <p class="where-hint">The phone shows the questions and your instruction; the child writes the answers and taps <b>TAPOS NA!</b> Nothing is marked on the phone: the answer key is optional, and you can record how many were right after checking (the child's results).</p>
              } @else {
                <p class="where-hint">The child answers on the phone and it is checked against your answer key.</p>
              }
            </div>
            }
            @if (noticeAt() === k) {
              <!-- A new way of answering changes what the child does: offer a look at it straight away. -->
              <div class="notice" role="status">
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M10.5 18.5h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
                @if (s.where === 'paper') {
                  <p>Now done <b>{{ s.paper === 'phone' ? 'on the phone' : s.paper === 'floor' ? 'on the floor' : 'on paper' }}</b>@if (placeOf(s) === 'paper') { ({{ s.paper === 'sheet' ? 'activity sheet' : 'notebook' }}) }. See what the child sees on the phone.</p>
                } @else {
                  <p>Answer type changed to <b>{{ label(s.answer) }}</b>. See how the child will answer it on the phone.</p>
                }
                <button type="button" class="btn btn-primary btn-sm" (click)="noticeAt.set(null); previewSet.emit()">Preview this Activity</button>
                <button type="button" class="dismiss" (click)="noticeAt.set(null)" aria-label="Dismiss">
                  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
                </button>
              </div>
            }
            <label class="fl">
              <span class="fl-l">Instruction <small>(shown at the top of the activity)</small></span>
              <input class="input instr" [value]="s.instruction" (input)="set(k, 'instruction', val($event))" placeholder="e.g. Isulat ang word form ng mga numero." />
            </label>
            @if (!isFormat(kd)) {
              <label class="fl">
                <span class="fl-l">Encouragement <small>(optional, shown before the first question)</small></span>
                <input class="input" [value]="s.cheer ?? ''" (input)="set(k, 'cheer', val($event) || undefined)" placeholder="e.g. Kaya mo ’yan! Sagutin natin isa-isa." />
              </label>
            }
            @if (kd === 'quiz') {
              <!-- Questions inside this part, written as the questions at the end of the lesson are. -->
              <pl-question-cards [questions]="questionsOf(s)" [language]="language()" [landed]="newest() ?? landed()" [keepOne]="true" (changed)="setQuestions(k, $event)" (removed)="removed.emit($event)" />
              @if (s.items.length < maxItems) { <button type="button" class="add" (click)="addQuestion(k)">+ Add a question</button> }
            } @else if (isTask(kd)) {
              <pl-task-fields [set]="s" [english]="english()" (changed)="set(k, 'items', $event)" (removed)="removed.emit($event)" />
            } @else if (kd !== 'practice') {
              <!-- The questions of a number activity: the teacher types the numbers; the words and 3 choices are made from them. -->
              <div class="kitems">
                @for (it of s.items; track $index; let i = $index) {
                  @let trouble = placeOf(s) === 'paper' && !own(kd) ? '' : problemOf(kd, it);
                  <div class="kitem" [class.warn]="(kd === 'share' && uneven(it)) || !!trouble">
                    <span class="kn">{{ it.n }}.</span>
                    <div class="kfields">
                      @switch (kd) {
                        @case ('count') {
                          <label>Object to count
                            <select class="select sm" (change)="setKindItem(k, i, { icon: val($event) })">
                              @for (o of objects; track o.key) { <option [value]="o.key" [selected]="o.key === it.icon">{{ o.fil }} · {{ o.en }}</option> }
                            </select>
                          </label>
                          <label>How many (1 to 20) <input class="input sm n" type="number" min="1" max="20" [value]="it.count" (change)="setKindItem(k, i, { count: num($event) })" placeholder="7" /></label>
                        }
                        @case ('hear') {
                          <label>Number the child hears (0 to 1000) <input class="input sm n" type="number" min="0" max="1000" [value]="it.answer" (change)="setKindItem(k, i, { answer: val($event) })" placeholder="34" /></label>
                          <label class="grow">Words the child sees (Filipino, then English)
                            <textarea class="textarea sm" rows="2" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="tatlumpu't apat&#10;thirty-four"></textarea>
                          </label>
                        }
                        @case ('bundles') {
                          <label>Number shown as sticks (1 to 99) <input class="input sm n" type="number" min="1" max="99" [value]="it.answer" (change)="setKindItem(k, i, { answer: val($event) })" placeholder="34" /></label>
                          <span class="shown">{{ tensOf(it) }} bundles of ten and {{ onesOf(it) }} loose sticks</span>
                        }
                        @case ('between') {
                          <label>Missing number <input class="input sm n" type="number" min="0" max="999" [value]="it.answer" (change)="setKindItem(k, i, { answer: val($event) })" placeholder="6" /></label>
                          <label>Where the number is missing
                            <select class="select sm" (change)="setKindItem(k, i, { ask: askOf(val($event)) })">
                              <option value="between" [selected]="(it.ask ?? 'between') === 'between'">Between (pagitan)</option>
                              <option value="before" [selected]="it.ask === 'before'">Before (bago)</option>
                              <option value="after" [selected]="it.ask === 'after'">After (pagkatapos)</option>
                            </select>
                          </label>
                          <span class="shown">Question shown: “{{ it.prompt }}”</span>
                        }
                        @case ('takeaway') {
                          <label>Object in the story
                            <select class="select sm" (change)="setKindItem(k, i, { icon: val($event) })">
                              @for (o of objects; track o.key) { <option [value]="o.key" [selected]="o.key === it.icon">{{ o.fil }} · {{ o.en }}</option> }
                            </select>
                          </label>
                          <label>How many at the start <input class="input sm n" type="number" min="1" max="20" [value]="it.total" (change)="setKindItem(k, i, { total: num($event) })" placeholder="9" /></label>
                          <label>How many leave <input class="input sm n" type="number" min="0" max="20" [value]="it.take" (change)="setKindItem(k, i, { take: num($event) })" placeholder="3" /></label>
                          <label class="grow">Story the child reads <input class="input sm" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. May 9 na ibon. Lumipad ang 3." /></label>
                          <span class="ans-chip">Answer: {{ it.answer }}</span>
                        }
                        @case ('share') {
                          <label>Object to share
                            <select class="select sm" (change)="setKindItem(k, i, { icon: val($event) })">
                              @for (o of objects; track o.key) { <option [value]="o.key" [selected]="o.key === it.icon">{{ o.fil }} · {{ o.en }}</option> }
                            </select>
                          </label>
                          <label>How many things <input class="input sm n" type="number" min="2" max="30" [value]="it.total" (change)="setKindItem(k, i, { total: num($event) })" placeholder="12" /></label>
                          <label>How many plates (2 to 6) <input class="input sm n" type="number" min="2" max="6" [value]="it.groups" (change)="setKindItem(k, i, { groups: num($event) })" placeholder="3" /></label>
                          <label class="grow">Story the child reads <input class="input sm" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. Hatiin ang 12 kendi sa 3 plato." /></label>
                          <span class="ans-chip">Each gets: {{ it.answer }}</span>
                        }
                        @case ('story') {
                          <label class="grow">Word problem the child reads
                            <textarea class="textarea sm" rows="3" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. May 5 mangga si Ana. Binigyan siya ni Lola ng 4 pa. Ilan lahat ang mangga ni Ana?"></textarea>
                          </label>
                          <label>Correct answer <input class="input sm n" inputmode="numeric" [value]="it.answer" (input)="setKindItem(k, i, { answer: val($event) }, false)" placeholder="9" /></label>
                        }
                        <!-- AHA's TaRL activities: the teacher writes the number or the word; the cards and the choices come from it. -->
                        @case ('toss') {
                          <label>First number <input class="input sm n" type="number" min="0" max="99" [value]="it.total" (change)="typed(k, i, 'total', $event)" placeholder="6" /></label>
                          <label>Add, take away or times
                            <select class="select sm" (change)="setOp(k, i, val($event))">
                              <option value="add" [selected]="(it.op ?? 'add') === 'add'">Add (dagdag)</option>
                              <option value="take" [selected]="it.op === 'take'">Take away (bawas)</option>
                              <option value="times" [selected]="it.op === 'times'">Times (pagpaparami)</option>
                            </select>
                          </label>
                          <label>Second number <input class="input sm n" type="number" min="0" max="10" [value]="it.take" (change)="typed(k, i, 'take', $event)" placeholder="5" /></label>
                          <span class="ans-chip">Answer: {{ it.answer }}</span>
                        }
                        @case ('table') {
                          <label>What the child does
                            <select class="select sm" (change)="setAsk(k, i, val($event))">
                              <option value="read" [selected]="it.ask === 'read'">Reads the whole table</option>
                              <option value="fill" [selected]="it.ask === 'fill'">Fills in a blank</option>
                            </select>
                          </label>
                          <label>Table of (1 to 10) <input class="input sm n" type="number" min="1" max="10" [value]="it.total" (change)="typed(k, i, 'total', $event)" placeholder="2" /></label>
                          @if (it.ask !== 'read') {
                          <label>Times (1 to 10) <input class="input sm n" type="number" min="1" max="10" [value]="it.take" (change)="typed(k, i, 'take', $event)" placeholder="4" /></label>
                          <span class="ans-chip">Answer: {{ it.answer }}</span>
                          } @else { <span class="shown">{{ shownAs(kd, it.answer) }}</span> }
                        }
                        @case ('divchart') {
                          <label>Number to divide (1 to 100) <input class="input sm n" type="number" min="1" max="100" [value]="it.total" (change)="typed(k, i, 'total', $event)" placeholder="20" /></label>
                          <label>Divide by (1 to 10) <input class="input sm n" type="number" min="1" max="10" [value]="it.groups" (change)="typed(k, i, 'by', $event)" placeholder="4" /></label>
                          <span class="ans-chip">Answer: {{ it.answer }}</span>
                        }
                        @case ('divmoney') {
                          <label>Pesos to share (10 to 99) <input class="input sm n" type="number" min="10" max="99" [value]="it.total" (change)="typed(k, i, 'total', $event)" placeholder="35" /></label>
                          <label>Children (2 to 9) <input class="input sm n" type="number" min="2" max="9" [value]="it.groups" (change)="typed(k, i, 'by', $event)" placeholder="4" /></label>
                          <span class="ans-chip">Each gets: {{ it.answer }}</span>
                          <label class="grow">Story the child reads (optional) <input class="input sm" maxlength="300" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. May ₱35. Hatiin ito sa 4 na bata." /></label>
                        }
                        @case ('jump') {
                          <label>The game
                            <select class="select sm" (change)="setAsk(k, i, val($event))">
                              <option value="jump" [selected]="it.ask === 'jump'">Jump: one number</option>
                              <option value="twister" [selected]="it.ask === 'twister'">Twister: four numbers</option>
                            </select>
                          </label>
                          <label class="">{{ it.ask === 'twister' ? 'Four numbers, 1 to 9' : 'Number, 1 to 9' }} <input class="input sm" maxlength="20" [value]="shownAs(kd, it.answer)" (change)="typed(k, i, 'answer', $event)" placeholder="7" /></label>
                          <span class="shown">The phone calls: {{ oneLine(it.prompt) }}</span>
                        }
                        @case ('letterjump') {
                          <label>The game
                            <select class="select sm" (change)="setAsk(k, i, val($event))">
                              <option value="jump" [selected]="it.ask === 'jump'">Jump: one letter</option>
                              <option value="twister" [selected]="it.ask === 'twister'">Twister: four letters</option>
                            </select>
                          </label>
                          <label class="">{{ it.ask === 'twister' ? 'Four letters or syllables' : 'Letter or syllable' }} <input class="input sm" maxlength="40" [value]="shownAs(kd, it.answer)" (change)="typed(k, i, 'answer', $event)" placeholder="M" /></label>
                          <span class="shown">In the box: {{ (it.cards ?? []).join(' ') }}</span>
                        }
                        @case ('wheel') {
                          <label>What the child does
                            <select class="select sm" (change)="setAsk(k, i, val($event))">
                              <option value="count" [selected]="it.ask === 'count'">Counts the stones</option>
                              <option value="make" [selected]="it.ask === 'make'">Makes the number</option>
                            </select>
                          </label>
                          <label>Number (1 to 900) <input class="input sm n" type="number" min="1" max="900" [value]="it.answer" (change)="typed(k, i, 'answer', $event)" placeholder="203" /></label>
                          <span class="shown">{{ placesOf(it) }}</span>
                        }
                        @case ('expchart') {
                          <label>How it is read
                            <select class="select sm" (change)="setAsk(k, i, val($event))">
                              @for (p of patterns; track p.key) { <option [value]="p.key" [selected]="it.ask === p.key">{{ p.en }} {{ p.arrow }}</option> }
                            </select>
                          </label>
                          <label>The chart has
                            <select class="select sm" (change)="typed(k, i, 'by', $event)">
                              <option value="2" [selected]="it.groups === 2">Tens and ones</option>
                              <option value="3" [selected]="it.groups === 3">Hundreds, tens and ones</option>
                              <option value="4" [selected]="it.groups === 4">Thousands to ones</option>
                            </select>
                          </label>
                          <label>First row (1 to 9) <input class="input sm n" type="number" min="1" max="9" [value]="it.total" (change)="typed(k, i, 'total', $event)" placeholder="1" /></label>
                          <label>Last row (1 to 9) <input class="input sm n" type="number" min="1" max="9" [value]="it.take" (change)="typed(k, i, 'take', $event)" placeholder="4" /></label>
                          <span class="shown">The child reads: {{ shownAs(kd, it.answer) }}</span>
                        }
                        @case ('diary') {
                          <label>What the child does
                            <select class="select sm" (change)="setAsk(k, i, val($event))">
                              <option value="find" [selected]="it.ask === 'find'">Finds a number</option>
                              <option value="own" [selected]="it.ask === 'own'">Tells a favorite number</option>
                            </select>
                          </label>
                          <label>{{ it.ask === 'own' ? 'Your favorite number' : 'Number to find' }} (1 to 99) <input class="input sm n" type="number" min="1" max="99" [value]="it.answer" (change)="typed(k, i, 'answer', $event)" placeholder="24" /></label>
                          <span class="shown">{{ it.prompt }}</span>
                        }
                        @case ('basket') {
                          @let ot = others(it);
                          <label>Letter on the card <input class="input sm n" maxlength="4" [value]="it.cards?.[0] ?? ''" (change)="setCards(k, i, val($event))" placeholder="P" /></label>
                          <label class="">Word that starts with it <input class="input sm" maxlength="60" [value]="it.answer" (input)="setChoice(k, i, 'answer', val($event))" placeholder="e.g. pusa" /></label>
                          <label class="">Other word 1 <input class="input sm" maxlength="60" [value]="ot[0]" (input)="setChoice(k, i, 0, val($event))" placeholder="e.g. mata" /></label>
                          <label class="">Other word 2 <input class="input sm" maxlength="60" [value]="ot[1]" (input)="setChoice(k, i, 1, val($event))" placeholder="e.g. bola" /></label>
                        }
                        @case ('tictac') {
                          <label class="">Two letters or two syllables <input class="input sm" maxlength="20" [value]="(it.cards ?? []).join(', ')" (change)="setCards(k, i, val($event))" placeholder="e.g. A, M" /></label>
                          <span class="shown">After the game, the child writes a word with each one.</span>
                        }
                        @case ('lettermap') {
                          <label>Letter in the middle <input class="input sm n" maxlength="4" [value]="it.cards?.[0] ?? ''" (change)="setCards(k, i, val($event))" placeholder="B" /></label>
                          <label>How many words (1 to 8) <input class="input sm n" type="number" min="1" max="8" [value]="it.count" (change)="typed(k, i, 'count', $event)" placeholder="3" /></label>
                        }
                        @case ('talk') {
                          <label class="grow wide">Your short story (optional)
                            <textarea class="textarea sm" rows="3" maxlength="1500" [value]="it.text ?? ''" (input)="setKindItem(k, i, { text: val($event) }, false)" placeholder="e.g. Noong Sabado, nagluto kami ni Lola ng ginataan. Ang saya namin!"></textarea>
                          </label>
                          <label class="grow wide">Question for the child <input class="input sm" maxlength="300" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. Ano ang masayang ginawa ninyo ng pamilya mo?" /></label>
                          <label class="grow">Words to begin with (optional) <input class="input sm" maxlength="120" [value]="it.hint ?? ''" (input)="setKindItem(k, i, { hint: val($event) }, false)" placeholder="e.g. Masaya ako dahil …" /></label>
                        }
                        @case ('picture') {
                          <label class="grow wide">Question about the picture <input class="input sm" maxlength="300" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. Ano ang nakikita mo sa larawan?" /></label>
                          <label>Words to write (1 to 8) <input class="input sm n" type="number" min="1" max="8" [value]="it.count" (change)="typed(k, i, 'count', $event)" placeholder="3" /></label>
                          <label>Sentences (0 to 3) <input class="input sm n" type="number" min="0" max="3" [value]="it.groups ?? 0" (change)="typed(k, i, 'sentences', $event)" placeholder="1" /></label>
                          <span class="shown">The picture goes on this page, below.</span>
                        }
                        @case ('wordmap') {
                          <label class="grow">Words the child chooses from, with commas between <input class="input sm" maxlength="140" [value]="(it.cards ?? []).join(', ')" (change)="setCards(k, i, val($event))" placeholder="e.g. ulan, araw, bulaklak" /></label>
                          <label>Words to add (1 to 8) <input class="input sm n" type="number" min="1" max="8" [value]="it.count" (change)="typed(k, i, 'count', $event)" placeholder="4" /></label>
                          <label>Sentences (0 to 3) <input class="input sm n" type="number" min="0" max="3" [value]="it.groups ?? 0" (change)="typed(k, i, 'sentences', $event)" placeholder="1" /></label>
                        }
                        @case ('whatsnext') {
                          <label class="grow wide">First sentence of the story <input class="input sm" maxlength="300" [value]="it.text ?? ''" (input)="setKindItem(k, i, { text: val($event) }, false)" placeholder="e.g. Isang umaga, naglakad si Lita papunta sa ilog." /></label>
                          <label>Sentences to add (1 to 8) <input class="input sm n" type="number" min="1" max="8" [value]="it.count" (change)="typed(k, i, 'count', $event)" placeholder="4" /></label>
                          <span class="shown">The child and someone at home take turns.</span>
                        }
                        @case ('paragraph') {
                          <label class="grow wide">Text the child reads
                            <textarea class="textarea sm" rows="4" maxlength="1500" [value]="it.text ?? ''" (input)="setKindItem(k, i, { text: val($event) }, false)" placeholder="e.g. Buhay ang mga halaman. Kailangan nila ang araw at tubig para lumaki."></textarea>
                          </label>
                          <label class="">Its main idea, in one word (others after commas) <input class="input sm" maxlength="200" [value]="wordsOf(it)" (input)="setWords(k, i, val($event))" placeholder="e.g. halaman" /></label>
                          <label>Words to add (1 to 8) <input class="input sm n" type="number" min="1" max="8" [value]="it.count" (change)="typed(k, i, 'count', $event)" placeholder="5" /></label>
                          <label>Sentences (1 to 5) <input class="input sm n" type="number" min="1" max="5" [value]="it.groups" (change)="typed(k, i, 'sentences', $event)" placeholder="3" /></label>
                        }
                        @case ('chart') {
                          <label>Number to find (1 to 100) <input class="input sm n" type="number" min="1" max="100" [value]="it.answer" (change)="typed(k, i, 'answer', $event)" placeholder="34" /></label>
                          <span class="shown">The child reads: {{ oneLine(it.prompt) }}</span>
                        }
                        @case ('clap') {
                          <label>Number (1 to 99) <input class="input sm n" type="number" min="1" max="99" [value]="it.answer" (change)="typed(k, i, 'answer', $event)" placeholder="34" /></label>
                          <span class="shown">The child hears: {{ it.prompt }}</span>
                        }
                        @case ('expand') {
                          <label>Number to make (11 to 9999) <input class="input sm n" type="number" min="11" max="9999" [value]="it.prompt" (change)="typed(k, i, 'prompt', $event)" placeholder="328" /></label>
                          <span class="ans-chip">Answer: {{ shownAs(kd, it.answer) }}</span>
                          <span class="shown">Cards: {{ (it.cards ?? []).join(', ') }}</span>
                        }
                        @case ('money') {
                          <label>Amount in pesos (1 to 999) <input class="input sm n" type="number" min="1" max="999" [value]="it.answer" (change)="typed(k, i, 'answer', $event)" placeholder="427" /></label>
                          <span class="shown">{{ placesOf(it) }}</span>
                        }
                        @case ('mindmap') {
                          <label>The pairs
                            <select class="select sm" (change)="setPairs(k, i, val($event))">
                              <option value="add" [selected]="it.op !== 'times'">Add up (6 + 4)</option>
                              <option value="times" [selected]="it.op === 'times'">Multiply (6 × 2)</option>
                            </select>
                          </label>
                          <label>Number in the middle <input class="input sm n" type="number" min="1" [max]="it.op === 'times' ? 100 : 20" [value]="it.total" (change)="typed(k, i, 'total', $event)" placeholder="12" /></label>
                          <label>Number shown <input class="input sm n" type="number" min="0" [max]="it.total ?? 20" [value]="it.take" (change)="typed(k, i, 'take', $event)" placeholder="9" /></label>
                          <span class="ans-chip">Missing number: {{ it.answer }}</span>
                        }
                        @case ('nine') {
                          <label>What happens to the 9 sticks
                            <select class="select sm" (change)="setOp(k, i, val($event))">
                              <option value="take" [selected]="it.op === 'take'">Take away (bawas)</option>
                              <option value="add" [selected]="it.op !== 'take'">Add (dagdag)</option>
                            </select>
                          </label>
                          <label>How many (1 to 9) <input class="input sm n" type="number" min="1" max="9" [value]="it.take" (change)="typed(k, i, 'take', $event)" placeholder="4" /></label>
                          <span class="ans-chip">Answer: {{ it.answer }}</span>
                          <label class="grow">Story the child reads <input class="input sm" maxlength="300" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. May 9 na patpat. Alisin ang 4. Ilan ang natira?" /></label>
                        }
                        @case ('times') {
                          <label>Groups (1 to 10) <input class="input sm n" type="number" min="1" max="10" [value]="it.groups" (change)="typed(k, i, 'groups', $event)" placeholder="6" /></label>
                          <label>Sticks in each (1 to 10) <input class="input sm n" type="number" min="1" max="10" [value]="each(it)" (change)="typed(k, i, 'each', $event)" placeholder="2" /></label>
                          <span class="ans-chip">{{ it.groups }} × {{ each(it) }} = {{ it.answer }}</span>
                        }
                        @case ('syllables') {
                          <label>Word the child reads <input class="input sm" maxlength="40" [value]="it.prompt" (input)="setWord(k, i, val($event))" placeholder="e.g. mesa" /></label>
                          <label>Its syllables, with a dash between <input class="input sm" maxlength="60" [value]="shownAs(kd, it.answer)" (change)="typed(k, i, 'syllables', $event)" placeholder="e.g. me-sa" /></label>
                        }
                        @case ('flip') {
                          <label>Letter to find <input class="input sm n" maxlength="2" [value]="it.answer" (change)="typed(k, i, 'answer', $event)" placeholder="B" /></label>
                          <span class="shown">The nine cards: {{ (it.cards ?? []).join(' ') }}</span>
                        }
                        @case ('rhyme') {
                          @let ot = others(it);
                          <label>Word the child sees <input class="input sm" maxlength="60" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. bata" /></label>
                          <label>Word that rhymes <input class="input sm" maxlength="60" [value]="it.answer" (input)="setChoice(k, i, 'answer', val($event))" placeholder="e.g. mata" /></label>
                          <label>Other word 1 <input class="input sm" maxlength="60" [value]="ot[0]" (input)="setChoice(k, i, 0, val($event))" placeholder="e.g. bola" /></label>
                          <label>Other word 2 <input class="input sm" maxlength="60" [value]="ot[1]" (input)="setChoice(k, i, 1, val($event))" placeholder="e.g. lapis" /></label>
                        }
                        @case ('build') {
                          <label>First letter <input class="input sm n" maxlength="12" [value]="ends(it).first" (input)="setEnds(k, i, 'first', val($event))" placeholder="b" /></label>
                          <label>Last letter <input class="input sm n" maxlength="12" [value]="ends(it).last" (input)="setEnds(k, i, 'last', val($event))" placeholder="a" /></label>
                          <label class="grow">Words that are right, with commas between (up to 11) <input class="input sm" maxlength="300" [value]="wordsOf(it)" (input)="setWords(k, i, val($event))" placeholder="e.g. bata, bola, baka" /></label>
                        }
                        @case ('correct') {
                          @let ot = others(it);
                          <label class="grow">Sentence with one wrong word <input class="input sm" maxlength="300" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. Ang isda ay lumilipad." /></label>
                          <label>Wrong word <input class="input sm" maxlength="60" [value]="it.wrong ?? ''" (input)="setKindItem(k, i, { wrong: val($event) }, false)" placeholder="e.g. lumilipad" /></label>
                          <label>Right word <input class="input sm" maxlength="60" [value]="it.answer" (input)="setChoice(k, i, 'answer', val($event))" placeholder="e.g. lumalangoy" /></label>
                          <label>Other word 1 <input class="input sm" maxlength="60" [value]="ot[0]" (input)="setChoice(k, i, 0, val($event))" placeholder="e.g. tumatahol" /></label>
                          <label>Other word 2 <input class="input sm" maxlength="60" [value]="ot[1]" (input)="setChoice(k, i, 1, val($event))" placeholder="e.g. nagbabasa" /></label>
                        }
                      }
                      @if (times(kd)) {
                        <label>First number <input class="input sm n" type="number" min="1" [max]="kd === 'zeros' ? 9999 : kd === 'ladder' ? 10 : 99" [value]="it.total" (change)="typed(k, i, 'total', $event)" placeholder="25" /></label>
                        <label>Times <input class="input sm n" type="number" min="1" [max]="kd === 'zeros' ? 999 : kd === 'ladder' ? 10 : 9" [value]="it.take" (change)="typed(k, i, 'take', $event)" placeholder="4" /></label>
                        <span class="ans-chip">Answer: {{ it.answer }}</span>
                        @if (kd === 'frame' || kd === 'box') {
                          <label class="grow">Story the child reads (optional) <input class="input sm" maxlength="300" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. May 4 na kahon. 25 lapis ang bawat isa. Ilan lahat?" /></label>
                        }
                      }
                      @if (twoNumbers(kd)) {
                        <label>First number <input class="input sm n" type="number" min="0" [max]="kd === 'addmoney' ? 999 : kd === 'oral' && it.op !== 'take' ? 9 : 99" [value]="it.total" (change)="typed(k, i, 'total', $event)" placeholder="27" /></label>
                        <label>Add or take away
                          <select class="select sm" (change)="setOp(k, i, val($event))">
                            <option value="add" [selected]="it.op !== 'take'">Add (dagdag)</option>
                            <option value="take" [selected]="it.op === 'take'">Take away (bawas)</option>
                          </select>
                        </label>
                        <label>Second number <input class="input sm n" type="number" min="0" [max]="kd === 'addmoney' ? 999 : kd === 'oral' ? 9 : 99" [value]="it.take" (change)="typed(k, i, 'take', $event)" placeholder="15" /></label>
                        <span class="ans-chip">Answer: {{ it.answer }}</span>
                        @if (kd !== 'oral') {
                          <label class="grow">Story the child reads <input class="input sm" maxlength="300" [value]="it.prompt" (input)="setKindItem(k, i, { prompt: val($event) }, false)" placeholder="e.g. May 27 na patpat. Dagdagan ng 15. Ilan lahat?" /></label>
                        }
                      }
                      @if (trouble) { <span class="warn-text">{{ trouble }}.</span> }
                      @if (it.choices?.length && !tarl(kd)) { <span class="choices-chip">Choices: {{ it.choices!.join(' · ') }}</span> }
                      @if (kd === 'share' && uneven(it)) { <span class="warn-text">{{ it.total }} does not share evenly onto {{ it.groups }} plates.</span> }
                      @if (recordLabel(kd, it); as rl) {
                        <pl-voice-recorder class="krec" [audioId]="it.audioId" [label]="rl" hint="" (recorded)="onItemRecorded(k, i, $event)" (removed)="onItemRecordingRemoved(k, i)" />
                      }
                    </div>
                    <button type="button" class="icon" (click)="removeItem(k, i)" [disabled]="s.items.length < 2" [attr.aria-label]="'Remove question ' + it.n">✕</button>
                  </div>
                }
              </div>
              @if (s.items.length < maxItems) { <button type="button" class="add" (click)="addKindItem(k)">+ Add a question</button> }
            } @else {
            <table class="keys">
              <thead><tr><th>No.</th><th>Question shown to the child</th><th>{{ s.where === 'paper' ? 'Answer key' : 'Correct answer' }}@if (s.where === 'paper') { <small>(optional, for checking)</small> }</th><th>Also accept <small>(optional, separate with ;)</small></th><th></th></tr></thead>
              <tbody>
                @for (it of s.items; track $index; let i = $index) {
                  <tr [class.empty]="!it.answer.trim() && s.where !== 'paper'">
                    <td class="n">{{ it.n }}.</td>
                    <td><input class="input b" [value]="it.prompt" (input)="setItem(k, i, 'prompt', val($event))" [attr.aria-label]="'Question ' + it.n" placeholder="e.g. 538" /></td>
                    <td><input class="input" [value]="it.answer" (input)="setItem(k, i, 'answer', val($event))" [attr.aria-label]="'Correct answer to question ' + it.n" placeholder="e.g. five hundred thirty-eight" /></td>
                    <td><input class="input" [value]="(it.accept ?? []).join('; ')" (input)="setAccept(k, i, val($event))" [attr.aria-label]="'Other answers for question ' + it.n" placeholder="e.g. five hundred and thirty-eight" /></td>
                    <td><button type="button" class="icon" (click)="remove(k, i)" [attr.aria-label]="'Remove item ' + it.n">✕</button></td>
                  </tr>
                }
              </tbody>
            </table>
            @if (s.items.length < maxItems) { <button type="button" class="add" (click)="addItem(k)">+ Add a question</button> }
            }
          }
        }
      </div>
    }
    @if (adding()) {
      <!-- What can go on this page: one activity per page, so a page with one offers the rest. -->
      <div class="add-menu" role="group" aria-label="Add to this page">
        <p class="am-title">Add to this page</p>
        <div class="am-grid">
          @for (t of addable(); track t) {
            <button type="button" class="am-item" (click)="addBlock(t)">
              <i aria-hidden="true">{{ blockInfo[t].icon }}</i>
              <span><b>{{ blockInfo[t].label }}</b><small>{{ blockInfo[t].hint }}</small></span>
            </button>
          }
        </div>
        <button type="button" class="am-cancel" (click)="adding.set(false)">Cancel</button>
      </div>
    } @else if (addMenu() && blocks().length < maxBlocks) {
      <button type="button" class="add add-block" (click)="adding.set(true)">+ Add to this page</button>
    }
  `,
  styles: `
    :host { display: grid; gap: 10px; }
    .block { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; background: var(--surface-2); display: grid; gap: 7px; }
    .bh { display: flex; align-items: center; gap: 8px; font: 700 11.5px var(--font); letter-spacing: .07em; text-transform: uppercase; color: var(--icon); }
    .bh i { font-style: normal; text-transform: none; letter-spacing: 0; color: var(--accent); font-size: 13px; min-width: 18px; }
    .bh .hint { margin-left: auto; text-transform: none; letter-spacing: 0; font-weight: 400; color: var(--muted); font-size: 12px; }
    .on-phone { display: flex; gap: 7px; align-items: flex-start; margin: -2px 0 2px; font-size: 12.5px; line-height: 1.4; color: var(--ink-2); }
    .on-phone svg { flex: none; margin-top: 2px; fill: none; stroke: var(--accent); stroke-width: 2; stroke-linecap: round; }
    .on-phone b { color: var(--title); font-weight: 700; }
    .input { min-height: 36px; padding: 6px 10px; font-size: 14px; }
    .input.b { font-weight: 700; }
    .ttl { font-weight: 700; }
    .textarea { min-height: 64px; }
    .row { display: grid; gap: 8px; align-items: center; }
    .row.one { grid-template-columns: auto 1fr 32px; }
    .row.one:not(:has(.mark)) { grid-template-columns: 1fr 32px; }
    .row.two { grid-template-columns: 200px 1fr 30px 30px; }
    .row.two:not(.heads) { align-items: start; }
    .row.two > .icon { margin-top: 4px; }
    .means { display: grid; gap: 4px; min-width: 0; }
    .means .slim { min-height: 32px; padding-block: 4px; font-size: 13.5px; }
    .row.todo { grid-template-columns: minmax(0, 1fr) minmax(130px, 210px) 30px; }
    .row.todo .select { min-height: 36px; padding: 4px 8px; font-size: 13.5px; }
    .row.todo.heads { margin-bottom: -4px; }
    .word-voice { padding: 2px 10px; border-radius: 10px; background: #fff; border: 1px solid var(--line); }
    .mark { color: var(--accent); width: 14px; text-align: center; }
    .step { display: grid; grid-template-columns: 26px 1fr 32px; gap: 8px; align-items: start; }
    .step .num { width: 24px; height: 24px; margin-top: 6px; border-radius: 50%; background: var(--accent); color: #fff; font-size: 12.5px; display: grid; place-items: center; }
    .fields { display: grid; gap: 6px; }
    .pairs { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 6px; }
    .pair { display: grid; grid-template-columns: 70px 1fr 30px; gap: 6px; align-items: center; }
    .input.n { font-weight: 700; text-align: center; }
    .icon { width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--line); background: #fff; color: var(--muted); cursor: pointer; }
    .icon:hover { color: var(--bad); border-color: var(--bad); }
    .icon.snd { display: grid; place-items: center; padding: 0; }
    .icon.snd path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .icon.snd:hover, .icon.snd.on { color: var(--accent); border-color: var(--accent); }
    .icon.snd.on { background: var(--accent-tint); }
    .add { justify-self: start; border: 0; background: none; padding: 2px 0; font: 700 13px var(--font); color: var(--accent); cursor: pointer; }
    .set-head { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .where { display: flex; gap: 6px 12px; align-items: center; flex-wrap: wrap; padding: 8px 10px; border-radius: 10px; background: #fff; border: 1px solid var(--line); }
    .where .seg { display: inline-flex; padding: 3px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line); }
    .where .seg button { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 12px; border: 0; border-radius: 8px; background: transparent; font: 700 13px var(--font); color: var(--ink-2); cursor: pointer; }
    .where .seg button.on { background: var(--accent); color: #fff; }
    .where .paper-kind { display: flex; align-items: center; gap: 8px; }
    .where .paper-kind .select { min-height: 34px; padding: 4px 10px; width: auto; }
    .where-hint { flex-basis: 100%; margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--muted); }
    .where-hint b { color: var(--ink-2); }
    /* ---- Affirmation ---- */
    .af-start { display: flex; align-items: center; gap: 6px 8px; flex-wrap: wrap; padding: 8px 10px; border-radius: 10px; background: var(--accent-tint); border: 1px solid var(--accent-tint-2); }
    .af-start .fl-l { margin-right: 2px; }
    .chip { min-height: 30px; padding: 3px 12px; border-radius: 999px; border: 1px solid var(--accent); background: #fff; color: var(--title); font: 700 13px var(--font); cursor: pointer; }
    .chip:hover, .chip:focus-visible { background: var(--accent); color: #fff; }
    .poses { display: flex; flex-wrap: wrap; gap: 6px; }
    .pose {
      display: grid; justify-items: center; align-content: start; gap: 3px; width: 86px; padding: 6px 4px 5px; border-radius: 10px; border: 1px solid var(--line);
      background: #fff; cursor: pointer; font: 600 12px/1.2 var(--font); color: var(--ink-2);
    }
    .pose img { height: 46px; width: auto; object-fit: contain; }
    .pose:hover { border-color: var(--accent); }
    .pose.on { border-color: var(--accent); background: var(--accent-tint); color: var(--title); box-shadow: inset 0 0 0 1px var(--accent); }
    .af-foot { display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }
    .af-foot p { flex: 1 1 220px; margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--muted); }
    .af-preview { display: inline-flex; align-items: center; gap: 6px; }
    @media (pointer: coarse) { .chip { min-height: 44px; } }
    @media (pointer: coarse) { .where .seg button { min-height: 44px; } }
    .set-head .input { flex: 1 1 220px; }
    .ans { display: flex; gap: 8px; align-items: center; font-size: 13px; font-weight: 700; }
    .ans .select { min-height: 36px; padding: 4px 10px; width: auto; }
    .keys { width: 100%; border-collapse: collapse; font-size: 14px; }
    .keys th { text-align: left; font-size: 12px; color: var(--muted); padding: 4px 6px; }
    .keys td { padding: 3px 6px; }
    .keys td.n { width: 36px; font-weight: 700; color: var(--title); }
    .keys tr.empty .input:not(.b) { border-color: #e0b04d; background: var(--warn-bg); }
    .notice {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 8px 8px 12px; border-radius: 10px;
      background: var(--accent-tint); border: 1px solid var(--accent-tint-2); color: var(--title); animation: notice-in .2s ease-out;
    }
    .notice svg { flex: none; color: var(--accent); }
    .notice p { flex: 1 1 220px; margin: 0; font-size: 13.5px; line-height: 1.4; color: var(--ink-2); }
    .notice b { color: var(--title); }
    .dismiss { width: 30px; height: 30px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); cursor: pointer; display: grid; place-items: center; }
    .dismiss:hover { background: rgba(20, 27, 24, .06); color: var(--ink); }
    @keyframes notice-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .notice { animation: none; } }
    /* A block chosen from the ribbon lands in its place: it rises in, then a soft ring fades around it. */
    .block.land { animation: blk-land .44s cubic-bezier(.2, .8, .2, 1) both, blk-ring 1.3s ease-out .3s; }
    @keyframes blk-land { from { opacity: 0; transform: translateY(14px) scale(.985); } to { opacity: 1; transform: none; } }
    @keyframes blk-ring {
      0% { box-shadow: 0 0 0 0 rgba(20, 107, 96, 0); }
      20% { box-shadow: 0 0 0 4px rgba(20, 107, 96, .24); }
      100% { box-shadow: 0 0 0 12px rgba(20, 107, 96, 0); }
    }
    @media (prefers-reduced-motion: reduce) { .block.land { animation: none; } }
    /* Phones: a block's name keeps its line (its hint goes under it), and nothing to read under 12 px. */
    @media (max-width: 599px) {
      .row.two:not(.heads) { grid-template-columns: minmax(0, 1fr) 30px 30px; }
      .row.two:not(.heads) > .means { grid-row: 2; grid-column: 1 / -1; }
      .row.two.heads, .row.todo.heads > :last-child { display: none; }
      .row.todo { grid-template-columns: minmax(0, 1fr) 30px; }
      .row.todo .select { grid-row: 2; grid-column: 1 / -1; }
      .bh { flex-wrap: wrap; font-size: 12px; }
      .bh .hint { order: 3; flex-basis: 100%; margin-left: 0; }
    }
    /* Touch screens: fields and buttons 44 px to tap (small buttons keep their look, with a wider touch area). */
    @media (pointer: coarse) {
      .input, .ans .select { min-height: 44px; }
      .icon, .add, .tool, .dismiss { position: relative; }
      .icon::after, .dismiss::after { content: ""; position: absolute; inset: -7px; }
      .tool::after { content: ""; position: absolute; inset: -9px -4px; }
      .add::after { content: ""; position: absolute; inset: -12px -6px; }
    }
    .tools { display: inline-flex; gap: 4px; margin-left: 10px; }
    .tool {
      width: 26px; height: 26px; border-radius: 7px; border: 1px solid var(--line); background: #fff; color: var(--muted); font-size: 12px;
      cursor: pointer; letter-spacing: 0; display: inline-grid; place-items: center; padding: 0;
    }
    .tool svg path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .tool:hover:not(:disabled) { color: var(--title); border-color: var(--line-2, #c9d3cf); }
    .tool.del:hover { color: var(--bad); border-color: var(--bad); }
    .tool:disabled { opacity: .4; cursor: default; }
    .add-block { padding: 4px 0; }
    .add-menu { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px 8px; background: #fff; display: grid; gap: 8px; }
    .am-title { margin: 0; font: 700 13px var(--font); color: var(--title); }
    .am-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 6px; }
    .am-item {
      display: flex; gap: 10px; align-items: flex-start; text-align: left; padding: 8px 10px; border-radius: 10px;
      border: 1px solid var(--line); background: var(--surface-2); cursor: pointer; font: inherit; color: var(--ink);
    }
    .am-item:hover, .am-item:focus-visible { border-color: var(--accent); background: var(--accent-tint); }
    .am-item i { font-style: normal; color: var(--accent); font-weight: 700; min-width: 20px; }
    .am-item span { display: grid; gap: 1px; }
    .am-item b { font-size: 13.5px; color: var(--title); }
    .am-item small { font-size: 12px; color: var(--muted); line-height: 1.35; }
    .am-cancel {
      justify-self: start; padding: 2px 0; border: 0; background: none; cursor: pointer; font: 700 13px var(--font);
      color: var(--accent); text-decoration: underline; text-underline-offset: 3px;
    }
    /* ---- Number activities ---- */
    /* Examples in empty fields are light, so they never look like typed answers. */
    .input::placeholder, .textarea::placeholder { font-weight: 400; color: #9aa59f; opacity: 1; }
    /* Every field has a formal label above it. */
    .fl { display: grid; gap: 4px; min-width: 0; }
    .fl.grow { flex: 1 1 240px; }
    .fl-l { font-size: 12.5px; font-weight: 700; color: var(--ink-2); }
    .fl-l small, .keys th small { font-weight: 400; color: var(--muted); }
    .row.two.heads { margin-bottom: -4px; }
    .set-head { align-items: flex-end; }
    .pair { align-items: end; }
    .kind-chip {
      display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px 4px 6px; border-radius: 999px; background: #fff;
      border: 1px solid var(--line); font-size: 13px; font-weight: 700; color: var(--title);
    }
    .kind-chip small { margin-left: 4px; font-weight: 400; color: var(--muted); }
    .kitems { display: grid; gap: 8px; }
    .kitem { display: grid; grid-template-columns: 30px minmax(0, 1fr) 32px; gap: 8px; align-items: start; padding: 8px 8px 8px 10px; border-radius: 10px; background: #fff; border: 1px solid var(--line); }
    .kitem.warn { border-color: #e0b04d; background: var(--warn-bg); }
    .kn { font-weight: 700; color: var(--title); padding-top: 8px; }
    .kfields { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-end; }
    .kfields label { display: grid; gap: 3px; font-size: 12px; font-weight: 700; color: var(--muted); }
    .kfields label.grow { flex: 1 1 240px; }
    .kfields label.wide { flex-basis: 100%; }
    .input.sm, .select.sm { min-height: 34px; padding: 4px 8px; font-size: 14px; }
    .input.sm.n { width: 84px; text-align: center; font-weight: 700; }
    .textarea.sm { min-height: 0; padding: 6px 8px; font-size: 14px; }
    .shown { font-size: 13px; color: var(--ink-2); padding-bottom: 8px; }
    .ans-chip, .choices-chip { padding: 4px 10px; border-radius: 999px; background: var(--accent-tint); color: var(--title); font-size: 12.5px; font-weight: 700; margin-bottom: 5px; }
    .choices-chip { background: var(--surface-2); border: 1px solid var(--line); font-weight: 400; color: var(--ink-2); }
    .warn-text { flex-basis: 100%; font-size: 12.5px; color: var(--warn, #8a5a00); }
    /* "This looks like a title": the one-click way to make it the list's heading. */
    .as-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; margin-top: 8px; padding: 8px 10px 8px 12px;
      border-radius: 10px; background: var(--accent-tint, #edf5f0); border: 1px solid var(--accent-tint-2, #d6e7dd); font-size: 13px; color: var(--title, #0e3f36);
    }
    .krec { flex-basis: 100%; }
  `,
})
export class BlockEditor {
  readonly blocks = input.required<Block[]>();
  /** "+ Add to this page" under the blocks (off when the editor's ribbon adds them). */
  readonly addMenu = input(true);
  /** The place of a block just chosen from the ribbon: it animates into place. */
  readonly landing = input<number | null>(null);
  readonly changed = output<Block[]>();
  /** Something was removed (after `changed`): the editor shows the message with Undo. */
  readonly removed = output<string>();
  /** "Preview this Activity" from the notice after the way of answering changed. */
  readonly previewSet = output<void>();
  /** "Preview this Affirmation": the Affirmation page on its own, as the child sees it. */
  readonly previewAffirm = output<void>();
  readonly poses = AFFIRM_POSE_INFO;
  readonly starters = AFFIRM_STARTERS;
  readonly poseOf = affirmPose;

  /** "Start from": an empty Affirmation takes these words and pose (Undo puts it back). */
  startFrom(k: number, words: Omit<AffirmBlock, 'type'>): void {
    this.update(k, (b) => {
      for (const f of ['title', 'text', 'closing', 'pose'] as const) {
        const v = words[f];
        if (v && !(f === 'pose' && v === 'point')) b[f] = v;
        else if (f === 'text') b[f] = '';
        else delete b[f];
      }
    });
  }
  /** The lesson's language: a paper activity's instruction starts in it (English, or Filipino otherwise). */
  readonly language = input<string>('');
  /** The lesson's named parts: a To-Do line is ready to tick when its part ends. */
  readonly partNames = input<{ key: string; title: string }[]>([]);
  /** A question just added from the ribbon: it rises into place. */
  readonly landed = input<string | null>(null);
  readonly paperKinds = PAPER_KINDS;
  private readonly confirm = inject(Confirm);
  private readonly trash = inject(MediaTrash);
  readonly answerTypes = ANSWER_TYPES;
  readonly label = answerTypeLabel;
  readonly blockInfo = BLOCK_INFO;
  readonly maxBlocks = MAX_BLOCKS;
  readonly maxItems = MAX_SET_ITEMS;
  /** The activity whose way of answering was just changed (it shows the notice). */
  readonly noticeAt = signal<number | null>(null);
  /** "+ Add to this page" is open. */
  readonly adding = signal(false);
  /** What can be added: one activity per page (a second one goes on a page of its own). */
  readonly addable = computed(() => BLOCK_TYPES.filter((t) => t !== 'set' || !this.blocks().some((b) => b.type === 'set')));

  addBlock(type: BlockType): void {
    this.adding.set(false);
    this.changed.emit([...this.blocks(), emptyBlock(type)]);
  }

  /** A Text block that looks like the title of the list below it: that list's name ("Number Cards"), or null. */
  headingFor(k: number): string | null {
    const next = headingTarget(this.blocks(), k);
    return next ? BLOCK_INFO[next.type].label : null;
  }

  /** One click: the title becomes the list's heading (Undo puts it back). */
  useAsHeading(k: number): void {
    const b = this.blocks()[k];
    const next = headingTarget(this.blocks(), k);
    if (!next || b?.type !== 'text') return;
    this.noticeAt.set(null);
    this.changed.emit(moveIntoHeading(this.blocks(), k));
    this.removed.emit(`“${b.text.trim()}” is now the heading of the ${BLOCK_INFO[next.type].label}.`);
  }

  // ---------- The activities of AHA's lesson format (core/child-tasks.ts) ----------
  readonly isFormat = isFormat;
  readonly isTask = isTask;
  readonly questionsOf = questionsOf;
  /** A question just added here. */
  readonly newest = signal<string | null>(null);

  /** What kind of activity this is, in a few words, at the top of its box. */
  setHint(s: SetBlock): string {
    if (s.where !== 'paper') return BLOCK_INFO.set.hint;
    if (s.paper === 'floor') return 'A game on the floor; the phone calls';
    if (s.paper !== 'phone') return 'Numbered questions, written in a notebook or on paper';
    if (s.kind === 'speak' || s.kind === 'role') return 'Said out loud; the child checks their own speaking';
    return teacherChecks(s.kind) ? 'In the child’s own words; you read and check them' : 'Nothing is right or wrong; the answers show on the child’s page';
  }

  setQuestions(k: number, questions: Activity[]): void {
    const s = this.blocks()[k];
    if (s?.type === 'set') this.changed.emit(this.blocks().map((b, i) => (i === k ? withQuestions(s, questions) : b)));
  }

  addQuestion(k: number): void {
    const s = this.blocks()[k];
    if (s?.type !== 'set') return;
    const q = emptyQuestion();
    this.setQuestions(k, [...questionsOf(s), q]);
    this.newest.set(q.id);
    setTimeout(() => document.querySelector<HTMLElement>(`#act-${q.id} .ask`)?.focus(), 60);
    setTimeout(() => {
      if (this.newest() === q.id) this.newest.set(null);
    }, 1700);
  }

  // ---------- The To-Do List and the lesson's parts ----------
  partsOf(list: { items: string[]; parts?: string[] }): string[] {
    return todoParts(list, this.partNames().map((p) => p.key));
  }

  /** The part that makes line `i` ready to tick. The other lines keep theirs; when all are the ones they name, nothing is kept. */
  setPart(k: number, i: number, part: string): void {
    this.update(k, (b) => {
      const list = b as unknown as { items: string[]; parts?: string[] };
      const parts = this.partsOf(list).map((p, j) => (j === i ? part : p));
      const named = this.partsOf({ items: list.items });
      if (parts.every((p, j) => p === named[j])) delete list.parts;
      else list.parts = parts;
    });
  }

  /** The word card whose recorder is open. */
  readonly soundOpen = signal<number | null>(null);

  // ---------- Number activities ----------
  readonly objects = OBJECTS;
  readonly kinfo = kindInfo;
  readonly icon = subjectIcon;
  readonly uneven = unevenShare;

  num(e: Event): number {
    return Number((e.target as HTMLInputElement).value);
  }

  askOf(v: string): SetItem['ask'] {
    return v === 'before' || v === 'after' ? v : 'between';
  }

  tensOf(it: SetItem): number {
    return Math.floor((Number(it.answer) || 0) / 10);
  }

  onesOf(it: SetItem): number {
    return (Number(it.answer) || 0) % 10;
  }

  /** A question changed: its words, answer and choices are made again from its numbers (not when only the words were typed). */
  setKindItem(k: number, i: number, patch: Partial<SetItem>, rebuild = true): void {
    this.update(k, (b) => {
      const s = b as unknown as SetBlock;
      const merged = { ...s.items[i], ...patch };
      s.items[i] = rebuild ? buildItem((s.kind ?? 'practice') as SetKind, merged, this.english()) : merged;
      if (rebuild) s.items = finishSet(s).items;
    });
  }

  addKindItem(k: number): void {
    this.update(k, (b) => {
      const s = b as unknown as SetBlock;
      s.items.push(nextItem(s, this.english()));
      s.items = finishSet(s).items;
    });
  }

  // ---------- AHA's TaRL activities (core/tarl-activities.ts) ----------
  readonly english = computed(() => /^english$/i.test(this.language().trim()));
  readonly tarl = isTarl;
  readonly problemOf = tarlProblem;

  /** The kinds with two numbers the teacher writes (Fine with Nine always starts with nine). */
  twoNumbers(kind: SetKind): boolean {
    return isSum(kind) && kind !== 'nine';
  }

  setOp(k: number, i: number, v: string): void {
    this.setKindItem(k, i, { op: v === 'take' || v === 'times' ? v : 'add' });
  }

  /** Mind Map: pairs that add up, or (for the tables) pairs that multiply. */
  setPairs(k: number, i: number, v: string): void {
    this.setKindItem(k, i, v === 'times' ? { op: 'times', total: 12, take: 6 } : { op: undefined, total: 10, take: 6 });
  }

  // ---------- The rest of AHA's activities (core/tarl-boards.ts, core/own-words.ts) ----------
  readonly times = isTimes;
  readonly own = isOwn;
  readonly floorGame = isFloorGame;
  readonly patterns = PATTERNS;

  /** Where the child does it: on the phone (also in their own words), on paper, or on the floor with the family. */
  placeOf(s: SetBlock): 'phone' | 'paper' | 'floor' {
    return s.where !== 'paper' || s.paper === 'phone' ? 'phone' : s.paper === 'floor' ? 'floor' : 'paper';
  }

  setAsk(k: number, i: number, v: string): void {
    this.setKindItem(k, i, { ask: v as SetItem['ask'] });
  }

  /** The letter on a card, the two letters of Tic Tac Toe, or the words of a mind map. */
  setCards(k: number, i: number, text: string): void {
    const words = this.blocks()[k];
    const byComma = words?.type === 'set' && words.kind === 'wordmap';
    this.setKindItem(k, i, { cards: text.split(byComma ? ',' : /[\s,]+/).map((w) => w.trim()).filter(Boolean) });
  }

  readonly shownAs = shownAnswer;
  readonly each = eachOf;
  readonly others = othersOf;
  readonly mins = minutesLabel;

  oneLine(s: string): string {
    return s.split('\n').join(' · ');
  }

  /** The teacher's voice a question can have, by what the child needs to hear ('' for the kinds that need none). */
  recordLabel(kind: SetKind, it: SetItem): string {
    switch (kind) {
      case 'table':
        return it.ask === 'read' ? 'Read the table aloud (optional); the numbers light up along your voice' : '';
      case 'expchart':
        return 'Read the numbers aloud in this pattern (optional); they light up along your voice';
      case 'jump':
        return it.ask === 'twister' ? '' : 'Call the number (optional)';
      case 'letterjump':
        return it.ask === 'twister' ? '' : 'Call the letter by its name or sound (optional)';
      case 'tictac':
        return 'Say the two sounds (optional)';
      case 'talk':
        return 'Tell your story and ask the question (optional)';
      case 'whatsnext':
        return 'Read the first sentence aloud (optional)';
      case 'paragraph':
        return 'Read the text aloud (optional)';
      case 'hear':
        return 'Record the number for the child to hear';
      case 'story':
      case 'nine':
      case 'addsticks':
      case 'addmoney':
      case 'frame':
      case 'box':
      case 'divmoney':
        return 'Read the story aloud (optional)';
      case 'syllables':
      case 'rhyme':
        return 'Say the word (optional)';
      case 'flip':
      case 'basket':
        return 'Say the letter and its sound (optional)';
      case 'correct':
        return 'Read the sentence aloud (optional)';
      default:
        return '';
    }
  }

  /** "4 hundreds, 2 tens and 7 ones". */
  placesOf(it: SetItem): string {
    const n = Number(it.answer) || 0;
    const part = (v: number, one: string) => (v ? `${v} ${v === 1 ? one : one + 's'}` : '');
    const parts = [part(Math.floor(n / 100), 'hundred'), part(Math.floor(n / 10) % 10, 'ten'), part(n % 10, 'one')].filter(Boolean);
    return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  }

  /** A field of a TaRL question was left: the question is made again from it, and the field shows what was kept. */
  typed(k: number, i: number, field: 'answer' | 'prompt' | 'total' | 'take' | 'groups' | 'each' | 'syllables' | 'by' | 'count' | 'sentences', e: Event): void {
    const box = e.target as HTMLInputElement;
    const set = this.blocks()[k];
    if (set?.type !== 'set') return;
    const it = set.items[i];
    const n = Number(box.value);
    const ten = Math.min(10, Math.max(1, Math.round(n) || 1));
    const patch: Partial<SetItem> =
      field === 'answer' || field === 'syllables'
        ? { answer: box.value }
        : field === 'prompt'
          ? { prompt: box.value }
          : field === 'groups'
            ? { groups: ten, total: ten * eachOf(it) }
            : field === 'each'
              ? { total: ten * (it.groups ?? 1) }
              : field === 'by' || field === 'sentences'
                ? { groups: Math.max(0, Math.min(10, Math.round(n) || 0)) }
                : { [field]: n };
    const made = buildItem((set.kind ?? 'practice') as SetKind, { ...it, ...patch }, this.english());
    const many = field === 'answer' && (set.kind === 'jump' || set.kind === 'letterjump');
    box.value = String(
      field === 'each' ? eachOf(made) : field === 'syllables' ? shownAnswer('syllables', made.answer) : many ? shownAnswer(set.kind, made.answer) : field === 'by' || field === 'sentences' ? (made.groups ?? 0) : (made[field] ?? ''),
    );
    this.setKindItem(k, i, patch);
  }

  /** Syllable Chart Reading: a new word is split into its syllables again. */
  setWord(k: number, i: number, word: string): void {
    this.setKindItem(k, i, { prompt: word, answer: splitSyllables(word).join(' ') });
  }

  /** Rhyming Words, Correct the Incorrect: the right word or one of the two others; the right one keeps its place. */
  setChoice(k: number, i: number, which: 'answer' | 0 | 1, text: string): void {
    this.update(k, (b) => {
      const it = (b as unknown as SetBlock).items[i];
      const rest = othersOf(it);
      if (which === 'answer') it.answer = text;
      else rest[which] = text;
      it.choices = placed(it.n, it.answer, rest);
    });
  }

  ends(it: SetItem): { first: string; last: string } {
    return buildEnds(it.prompt);
  }

  setEnds(k: number, i: number, side: 'first' | 'last', text: string): void {
    const set = this.blocks()[k];
    if (set?.type !== 'set') return;
    const now = { ...buildEnds(set.items[i].prompt), [side]: text.replace(/[\s_]/g, '') };
    this.setKindItem(k, i, { prompt: `${now.first}${BUILD_GAP}${now.last}` }, false);
  }

  wordsOf(it: SetItem): string {
    return [it.answer, ...(it.accept ?? [])].filter(Boolean).join(', ');
  }

  /** Word Building: every word typed here is right; the first is the one shown when the child misses it. */
  setWords(k: number, i: number, text: string): void {
    const [answer = '', ...accept] = text.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 11);
    this.update(k, (b) => {
      const it = (b as unknown as SetBlock).items[i];
      it.answer = answer;
      if (accept.length) it.accept = accept;
      else delete it.accept;
    });
  }

  /** Removes a question, with its recording (kept until the editor closes, so Undo can bring it back). */
  removeItem(k: number, i: number): void {
    const set = this.blocks()[k];
    void this.trash.drop(set.type === 'set' ? set.items[i]?.audioId : undefined);
    this.update(k, (b) => {
      const s = b as unknown as SetBlock;
      s.items.splice(i, 1);
      s.items = finishSet(s).items;
    });
    this.removed.emit(`${ITEM_NAME.set} removed.`);
  }

  /** A question's recording, or a word card's. */
  onItemRecorded(k: number, i: number, rec: Recording): void {
    this.update(k, (b) => Object.assign(b.items![i], { audioId: rec.audioId, audioBytes: rec.audioBytes, audioSeconds: rec.audioSeconds }));
  }

  onItemRecordingRemoved(k: number, i: number): void {
    this.update(k, (b) => {
      for (const f of ['audioId', 'audioBytes', 'audioSeconds']) delete b.items![i][f];
    });
    this.removed.emit('Recording deleted.');
  }

  moveBlock(k: number, delta: -1 | 1): void {
    const next = [...this.blocks()];
    const to = k + delta;
    if (to < 0 || to >= next.length) return;
    [next[k], next[to]] = [next[to], next[k]];
    this.noticeAt.set(null);
    this.changed.emit(next);
  }

  /**
   * A page keeps at least one block (the page itself is removed with its own button). A block with something
   * written in it asks first; an empty one goes at once. Either way, Undo can bring it back.
   */
  async removeBlock(k: number): Promise<void> {
    const b = this.blocks()[k];
    if (!b || this.blocks().length < 2) return;
    const label = BLOCK_INFO[b.type].label;
    if (blockHasContent(b)) {
      const ok = await this.confirm.ask({
        title: `Remove the ${label} from this page?`,
        detail: 'What you wrote in it is removed with it. Right after, Undo (Ctrl+Z) can bring it back.',
        action: `Remove ${label}`,
      });
      if (!ok) return;
    }
    const at = this.blocks().indexOf(b);
    if (at < 0) return;
    this.noticeAt.set(null);
    this.changed.emit(this.blocks().filter((_, i) => i !== at));
    for (const f of blockFiles(b)) void this.trash.drop(f.id);
    this.removed.emit(`${label} removed from the page.`);
  }

  paperOf(v: string): PaperKind {
    return v === 'sheet' ? 'sheet' : 'notebook';
  }

  /**
   * On the phone (null) or on paper (in a notebook or on an activity sheet). An instruction the portal filled in by itself
   * follows the change; one the teacher wrote stays. Then the notice offers a look at it on the phone.
   */
  setWhere(k: number, paper: PaperKind | null): void {
    const current = this.blocks()[k];
    if (current?.type !== 'set') return;
    // The talking and writing activities are always checked by the teacher: "on the phone" is one more place to write.
    if (paper === null && (isOwn(current.kind) || isTask(current.kind))) paper = 'phone';
    if ((paper === null && current.where !== 'paper') || (current.where === 'paper' && (current.paper ?? 'notebook') === paper)) return;
    const starters = KINDS.flatMap((x) => [x.instruction, x.en?.instruction ?? '']).filter(Boolean);
    this.update(k, (b) => {
      const s = b as unknown as SetBlock;
      const ownWords = !isStarterInstruction(s.instruction, starters);
      if (paper === null) {
        delete s.where;
        delete s.paper;
        if (!ownWords) s.instruction = (this.english() && kindInfo(s.kind).en?.instruction) || kindInfo(s.kind).instruction;
      } else {
        s.where = 'paper';
        s.paper = paper;
        if (!ownWords) s.instruction = paper === 'phone' ? (this.english() && kindInfo(s.kind).en?.instruction) || kindInfo(s.kind).instruction : paperInstruction(paper, this.language());
      }
    });
    this.noticeAt.set(k);
  }

  setAnswer(k: number, value: string): void {
    this.set(k, 'answer', value);
    this.noticeAt.set(k);
  }

  val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  private update(k: number, change: (b: Loose) => void): void {
    const next = this.blocks().map((b, i) => {
      if (i !== k) return b;
      const copy = structuredClone(b) as unknown as Loose;
      change(copy);
      return copy as unknown as Block;
    });
    this.changed.emit(next);
  }

  set(k: number, field: string, value: unknown): void {
    this.update(k, (b) => {
      if (value === undefined) delete b[field];
      else b[field] = value;
    });
  }

  /** field null: the item itself is a string (bullets, route). */
  setItem(k: number, i: number, field: string | null, value: unknown): void {
    this.update(k, (b) => {
      const items = b.items as unknown[];
      if (field === null) items[i] = value;
      else if (value === undefined) delete (items[i] as Record<string, unknown>)[field];
      else (items[i] as Record<string, unknown>)[field] = value;
    });
  }

  setChips(k: number, i: number, text: string): void {
    const chips = text.split(',').map((c) => c.trim()).filter(Boolean);
    this.setItem(k, i, 'chips', chips.length ? chips : undefined);
  }

  setAccept(k: number, i: number, text: string): void {
    const accept = text.split(';').map((c) => c.trim()).filter(Boolean);
    this.setItem(k, i, 'accept', accept.length ? accept : undefined);
  }

  add(k: number, item: unknown): void {
    this.update(k, (b) => {
      (b.items as unknown[]).push(item);
      (b as { parts?: string[] }).parts?.push('');
    });
  }

  /** A new numbered item continues the numbering. */
  addItem(k: number): void {
    this.update(k, (b) => {
      const items = b.items as { n: number }[];
      items.push({ n: (items[items.length - 1]?.n ?? 0) + 1, prompt: '', answer: '' } as { n: number });
    });
  }

  /** One item (a to-do line, word card, step, question …): no question first, Undo right after. */
  remove(k: number, i: number): void {
    const block = this.blocks()[k];
    if (!block) return;
    const audio = block.type === 'terms' ? block.items[i]?.audioId : undefined;
    this.soundOpen.set(null);
    this.update(k, (b) => {
      b.items!.splice(i, 1);
      (b as { parts?: string[] }).parts?.splice(i, 1);
    });
    void this.trash.drop(audio);
    this.removed.emit(`${ITEM_NAME[block.type]} removed.`);
  }
}

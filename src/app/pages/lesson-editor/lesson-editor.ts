import { Component, DestroyRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiError, apiMode } from '../../core/api';
import { DataService, lessonMediaIds, trashDaysLeft } from '../../core/data.service';
import { Confirm } from '../../core/confirm';
import { EditHistory } from '../../core/edit-history';
import { MediaTrash } from '../../core/media-trash';
import { clipMediaIds, copyFiles, pastedPage, readClip, writeClip } from '../../core/page-clipboard';
import {
  Activity,
  ActivityKind,
  AnswerType,
  Block,
  BlockType,
  DisplayStyle,
  LEVELS,
  LEVEL_HINT,
  Lesson,
  LessonPage,
  Level,
  MAX_CHOICES,
  MAX_PAIRS,
  MIN_CHOICES,
  MIN_PAIRS,
  MatchPair,
  NUMERACY_HINT,
  NUMERACY_LEVELS,
  NumeracyLevel,
  PACK_LIMIT_BYTES,
  PASS_MARK,
  PartTimer,
  SetKind,
  Song,
  TRASH_DAYS,
  TimeUp,
  TimerKind,
  formatBytes,
  levelName,
  noClass,
  onPhones,
  plural,
  trueFalseWords,
  uid,
  ChoiceMedia,
} from '../../core/models';
import {
  RoutineTime,
  TIMER_CHOICES,
  TIMER_MAX,
  TIMER_MIN,
  asTimer,
  clock,
  kindOf,
  partTimer,
  suggestedTime,
  tidyTimers,
  timedIndexes,
  timerLabel,
  timerSummary,
  voiceSeconds,
} from '../../core/part-timers';
import { AdminService } from '../../core/admin.service';
import { ENGLISH_SECTIONS, SECTIONS, routineSection, usesEnglishNames } from '../../core/math-import';
import { MAX_BLOCKS, emptyBlock, newPage, pageMediaIds } from '../../core/math-builder';
import { TemplateKey, isRoutineTemplate, movePartPages, partNote, renamePart, templateLesson } from '../../core/lesson-templates';
import { Ribbon, RibbonAction, RibbonState, RibbonTab } from './ribbon';
import { guideSeconds, kindInfo, newKindSet } from '../../core/number-activities';
import { dayToOffer, lessonMinutes } from '../../core/day-length';
import { isActivityPage, styleLabel } from '../../core/play-order';
import { Processing, sourceElement } from '../../core/processing';
import { media } from '../../core/storage';
import { MediaImage } from '../../shared/media-image';
import { shrinkPicture, turnPicture } from '../../shared/picture';
import { BOARD_KINDS, NO_PARTS, boardKind, isBoard, startBoard } from '../../core/boards';
import { choiceFilled, choiceMediaIds, choiceMediaOf, withChoiceMedia, withoutChoice } from '../../core/choices';
import { PICTURE_SHAPES, PICTURE_SIZES, withLook } from '../../core/picture-look';
import { VoiceKey, keepVoice, savedVoice, voiceLabel } from '../../core/voices';
import { Recording, VoiceRecorder } from '../../shared/voice-recorder';
import { LessonPreview, PreviewScope } from './lesson-preview';
import { BlockEditor, blockHasContent } from './block-editor';
import { blocksText } from '../../core/math-import';
import { LessonPart, PAGE_KIND_LABEL, affirmOf, asReadingPage, hasParts, isTextPage, lessonParts, needsVoice, pageDetail, pageKind, partName, setOf, takesDisplayStyle } from '../../core/lesson-parts';
import { SUBJECTS, SubjectKey, isSubject, subjectIcon, subjectOf } from '../../core/subjects';
import { CHECK_LABELS, CheckKey, IF_SKIPPED, Issue, failingChecks, hasStory, lessonIssues, suggestQuestions, suggestSubject, suggestTitle } from '../../core/lesson-checks';
import { FormDialog } from '../../shared/form-dialog';
import { ClassPicker } from '../../shared/class-picker';
import { ClassRequestDialog } from '../../shared/class-request';
import { LessonActions } from '../../shared/lesson-actions';
import { SendDialog } from '../../shared/send-dialog';
import { MissingPanel, PublishState, UnitRow } from './missing-panel';
import { RecordAll } from './record-all';
import { DayField } from '../../shared/day-field';
import { LanguageField } from '../../shared/language-field';
import { WordTiming } from './word-timing';
import { SongEditor } from './song-editor';
import { QuestionFields } from './question-fields';
import { songText } from '../../core/song';
import { todayPh } from '../../core/time';
import { pageTextSize, stepTextScale, storedTextScale, takesTextSize, textChoices, textScaleOf } from '../../core/text-size';
import { NewLesson } from './new-lesson';
import { WaveBg } from '../../shared/wave-bg';
import { WaveBand } from '../../shared/wave-band';
import { TopMore, TopMoreAction } from './top-more';

/** A new page's first field to type in (not the picture's file picker). */
const FIRST_FIELD = '.page-main textarea, .page-main input:not([type=file])';
/** Remembers on this computer whether the teacher hid the ribbon. */
const RIBBON_KEY = 'pl-ribbon-hidden';

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false; // storage blocked (private window): the ribbon shows
  }
}

/** Fields Undo leaves alone: who the lesson is, where it is published and for whom, and its world (set outside the editing). */
const NOT_UNDONE = ['id', 'status', 'version', 'createdAt', 'updatedAt', 'publishedAt', 'unpublishedAt', 'classIds', 'day', 'unitId', 'unitIndex', 'kind', 'subject', 'skippedChecks'] as const;

/** A box the teacher types words into (its own Ctrl+Z, Ctrl+C and Ctrl+V stay the browser's). */
function isTextBox(el: EventTarget | Element | null): el is HTMLElement {
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image'].includes(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
}

/** Whether a page has anything on it worth asking about before it is deleted. */
function pageHasContent(p: LessonPage): boolean {
  return !!(p.text.trim() || p.audioId || p.pictureId || p.blocks?.some(blockHasContent));
}

/** "words, picture and recording" */
function andList(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The first words of a question, for a confirmation. */
function snip(text: string): string {
  const t = text.trim().replace(/\s+/g, ' ');
  return t.length > 40 ? t.slice(0, 40).trimEnd() + '…' : t;
}

@Component({
  selector: 'pl-lesson-editor',
  imports: [FormsModule, RouterLink, VoiceRecorder, MediaImage, LessonPreview, MissingPanel, RecordAll, FormDialog, ClassPicker, ClassRequestDialog, SendDialog, BlockEditor, DayField, LanguageField, WordTiming, SongEditor, QuestionFields, Ribbon, NewLesson, TopMore, WaveBg, WaveBand],
  templateUrl: './lesson-editor.html',
  styleUrls: [
    './lesson-editor.scss',
    './lesson-editor-outline.scss',
    './lesson-editor-motion.scss',
    './lesson-editor-timer.scss',
    './lesson-editor-waves.scss',
    './lesson-editor-text-size.scss',
  ],
  host: { '[class.ribbon-hidden]': 'ribbonHidden()', '(document:keydown)': 'onKeydown($event)' },
})
export class LessonEditor {
  private readonly data = inject(DataService);
  private readonly admin = inject(AdminService);
  private readonly router = inject(Router);
  private readonly processing = inject(Processing);
  private readonly confirm = inject(Confirm);
  private readonly trash = inject(MediaTrash);
  /** Undo and redo for everything done to the lesson while it is open (Ctrl+Z, Ctrl+Y, the top bar's arrows). */
  readonly history = new EditHistory<Lesson>(100, 1200);
  /** The text box an input event is coming from right now (its typing joins one Undo step). */
  private typingIn: HTMLElement | null = null;
  /** A change made of several saves (making pictures lighter): one Undo step. */
  private batch = 0;
  private batchRecorded = false;
  /** The keyboard shortcuts list is open. */
  readonly shortcutsOpen = signal(false);
  /** The list behind Shortcuts and Ctrl+/ (what onKeydown does). */
  readonly shortcutList: { keys: string[][]; does: string }[] = [
    { keys: [['Ctrl', 'Z']], does: 'Undo the last change' },
    { keys: [['Ctrl', 'Y'], ['Ctrl', 'Shift', 'Z']], does: 'Redo' },
    { keys: [['Ctrl', 'C']], does: 'Copy the page' },
    { keys: [['Ctrl', 'X']], does: 'Cut the page' },
    { keys: [['Ctrl', 'V']], does: 'Paste the copied page after this one (in this lesson or another)' },
    { keys: [['Ctrl', 'D']], does: 'Duplicate the page' },
    { keys: [['Ctrl', 'M']], does: 'New reading page after this one' },
    { keys: [['Ctrl', '['], ['Ctrl', ']']], does: 'Smaller or bigger words on this reading page, song or Text, on the child’s phone' },
    { keys: [['Delete']], does: 'Delete the page (asks first when something is on it)' },
    { keys: [['Alt', '↑'], ['Alt', '↓']], does: 'Previous or next page' },
    { keys: [['Ctrl', 'Shift', '↑'], ['Ctrl', 'Shift', '↓']], does: 'Move the page up or down in its part' },
    { keys: [['Ctrl', 'S']], does: 'Save now (the editor also saves by itself)' },
    { keys: [['Ctrl', 'F1']], does: 'Hide or show the ribbon' },
    { keys: [['Ctrl', '/']], does: 'This list' },
  ];

  readonly id = input.required<string>();
  /** From "Whole unit" in another lesson's panel: the part to jump to once this lesson opens. */
  readonly jump = input('');
  readonly jumpFocus = input('', { alias: 'focus' });
  /** "?type=math" on a new lesson: a Math lesson from AHA's routine straight away (anything else asks for the subject). */
  readonly startType = input('', { alias: 'type' });
  readonly levels = LEVELS;
  /** AHA's Filipino level names on Filipino lessons, the English ones on the rest. */
  readonly lvName = levelName;
  readonly levelHint = LEVEL_HINT;
  readonly numeracyLevels = NUMERACY_LEVELS;
  readonly numeracyHint = NUMERACY_HINT;
  readonly partName = partName;
  readonly boardKinds = BOARD_KINDS;
  readonly boardKind = boardKind;
  readonly isBoard = isBoard;
  readonly icon = subjectIcon;

  // ---------- A new lesson: the subject first, then a template ----------
  /** The new-lesson screens (pl-new-lesson: the subject, then a template) are showing. */
  readonly choosing = signal(false);

  /** A new lesson from a template, in the chosen subject: saved at once and opened on its first page. */
  startFrom(key: TemplateKey, extra: Partial<Lesson> = {}): void {
    const base = this.lesson() ?? this.data.newLesson();
    const t = templateLesson(key);
    const subject = extra.subject;
    // The language most lessons in that subject use; the teacher can change it in Lesson Details.
    const language = subject === 'english' ? 'English' : subject === 'math' ? 'Tag-lish' : base.language;
    this.lesson.set({ ...base, language, ...extra, subject, pages: t.pages, partNotes: t.partNotes, ...(isRoutineTemplate(key) ? { minutes: 10 } : {}) });
    this.choosing.set(false);
    this.selectedId.set(t.pages[0]?.id ?? null);
    this.patch({});
    // A new lesson starts with nothing to undo.
    this.history.reset();
  }

  /** Lessons in the Math world show AHA's numeracy level next to the reading level (which sets the size of the words). */
  /** The lesson has a story but no source yet (needed before publishing). */
  readonly needsSource = computed(() => {
    const l = this.lesson();
    return !!l && hasStory(l) && !l.storySource?.trim();
  });
  readonly isMath = computed(() => this.lesson()?.subject === 'math' || !!this.lesson()?.numeracyLevel);

  // ---------- The page in the middle, and the phone beside it ----------
  /** The page being edited (by id), or "questions" for the questions at the end of the lesson. */
  readonly selectedId = signal<string | null>(null);
  readonly onQuestions = computed(() => this.selectedId() === 'questions');
  /** The page in the middle: the one chosen, or the first. */
  readonly current = computed<LessonPage | null>(() => {
    const l = this.lesson();
    if (!l || this.onQuestions()) return null;
    return l.pages.find((p) => p.id === this.selectedId()) ?? l.pages[0] ?? null;
  });
  readonly curIndex = computed(() => {
    const c = this.current();
    return c ? this.lesson()!.pages.indexOf(c) : -1;
  });
  readonly curPart = computed(() => {
    const i = this.curIndex();
    return this.parts().find((p) => i >= p.from && i <= p.to) ?? null;
  });
  /** Each named part's number (Part 1, Part 2, …), counted as the child's phone counts them ("Bahagi 1 ng 3"):
   * pages without a part name have no part card, so they take no number. */
  readonly partNos = computed(() => {
    const nos = new Map<LessonPart, number>();
    for (const p of this.parts()) if (p.section) nos.set(p, nos.size + 1);
    return nos;
  });
  readonly partCount = computed(() => this.partNos().size);
  /** The number of the part being edited, from 0 (-1 for pages without a part name). */
  readonly curPartNo = computed(() => {
    const pt = this.curPart();
    return (pt ? this.partNos().get(pt) ?? 0 : 0) - 1;
  });
  /** What the phone beside the editor shows: the page in the middle, or the questions. */
  readonly liveScope = computed<PreviewScope>(
    () => {
      if (this.onQuestions()) return { kind: 'questions' };
      const p = this.current();
      const i = Math.max(0, this.curIndex());
      return p && isActivityPage(p) ? { kind: 'activity', index: i } : { kind: 'page', index: i };
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );
  readonly hasQuestions = computed(() => (this.lesson()?.activities.length ?? 0) > 0 || this.isCheckpoint());
  /** Narrow screens: the pages list and the phone open over the editor. */
  readonly showOutline = signal(false);
  readonly showPhone = signal(false);
  readonly ribbonTab = signal<RibbonTab>('insert');
  /** The ribbon's buttons hidden for more room (Hide ribbon, Ctrl+F1, or a double-click on a tab); remembered on this computer. */
  readonly ribbonHidden = signal(readFlag(RIBBON_KEY));
  /** Something just chosen from the ribbon (a page, a part's first page, a question): it animates into place. */
  readonly landed = signal<string | null>(null);
  /** A block just added to the page in the middle (that page, and the block's place on it). */
  readonly landBlock = signal<{ page: string; index: number } | null>(null);
  private readonly pageRec = viewChild<VoiceRecorder>('pageRec');
  /** The phone beside the editor (its Start over). */
  readonly livePhone = viewChild<LessonPreview>('livePhone');

  /**
   * The editor's keyboard shortcuts (the list: Ctrl+/). Inside a text box, keys keep their usual meaning (Ctrl+Z
   * undoes typing there, Ctrl+C copies words); elsewhere they act on the lesson. Nothing happens while a pop-up is open.
   */
  onKeydown(e: KeyboardEvent): void {
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.key === 'F1' && mod && !e.shiftKey) {
      e.preventDefault();
      this.ribbonHidden.update((h) => !h);
      return;
    }
    const l = this.lesson();
    if (!l || this.choosing() || this.notFound() || e.defaultPrevented || e.isComposing) return;
    // Ctrl+S everywhere in the editor: save now, instead of the browser's "Save page as" window.
    if (mod && !e.shiftKey && key === 's') {
      e.preventDefault();
      this.saveNow();
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (mod && (key === '/' || key === '?')) {
      e.preventDefault();
      this.shortcutsOpen.set(true);
      return;
    }
    const page = this.onQuestions() ? null : this.current();
    const i = this.curIndex();
    // New page and Duplicate mean nothing inside a text box, so they work there too (right after typing).
    if (mod && !e.shiftKey && key === 'm') return this.run(e, () => this.insertPage(newPage('reading', undefined)));
    if (mod && !e.shiftKey && key === 'd') return this.run(e, () => page && void this.duplicatePage(i));
    // Smaller and bigger words (as in Word); they mean nothing inside a text box either.
    if (mod && !e.shiftKey && (key === '[' || key === ']')) return this.run(e, () => this.stepTextSize(key === '[' ? -1 : 1));
    const target = document.activeElement;
    if (isTextBox(target) || target instanceof HTMLSelectElement) return;
    if (mod && !e.shiftKey && key === 'z') return this.run(e, () => this.undoLast());
    if (mod && (key === 'y' || (e.shiftKey && key === 'z'))) return this.run(e, () => this.redoLast());
    // Copy and cut a page, unless words on the screen are selected (then the browser copies them).
    const selected = !!window.getSelection()?.toString().trim();
    if (mod && !e.shiftKey && key === 'c' && page && !selected) return this.run(e, () => this.copyPage(i));
    if (mod && !e.shiftKey && key === 'x' && page && !selected) return this.run(e, () => this.cutPage(i));
    if (mod && !e.shiftKey && key === 'v' && readClip()) return this.run(e, () => void this.pastePage());
    if (!mod && !e.altKey && !e.shiftKey && key === 'Delete' && page && l.pages.length > 1) return this.run(e, () => void this.removePage(i));
    if (e.altKey && !e.ctrlKey && !e.metaKey && (key === 'ArrowUp' || key === 'ArrowDown')) return this.run(e, () => this.stepPage(key === 'ArrowUp' ? -1 : 1));
    if (mod && e.shiftKey && (key === 'ArrowUp' || key === 'ArrowDown') && page) {
      const pt = this.curPart();
      const up = key === 'ArrowUp';
      // A page moves within its part (as the arrows beside it do).
      if (pt && (up ? i > pt.from : i < pt.to)) this.run(e, () => this.movePage(i, up ? -1 : 1));
      else e.preventDefault();
    }
  }

  private run(e: KeyboardEvent, act: () => void): void {
    e.preventDefault();
    act();
  }

  select(id: string | null): void {
    this.selectedId.set(id);
    this.showOutline.set(false);
    // A newly chosen page starts at the top of the middle column.
    setTimeout(() => document.querySelector('.center')?.scrollTo({ top: 0 }), 0);
  }

  /** The page before or after (the phone's TULOY at the end of a page lands here too). */
  stepPage(delta: -1 | 1): void {
    const l = this.lesson();
    if (!l) return;
    if (this.onQuestions()) {
      if (delta < 0 && l.pages.length) this.select(l.pages[l.pages.length - 1].id);
      return;
    }
    const i = this.curIndex() + delta;
    if (i >= 0 && i < l.pages.length) this.select(l.pages[i].id);
    else if (i >= l.pages.length && this.hasQuestions()) this.select('questions');
  }

  /** A short line for each page in the list: its first words, or what it holds. */
  pageLine(p: LessonPage): string {
    const t = (p.blocks?.length ? blocksText(p.blocks) : p.text).trim().replace(/\s+/g, ' ');
    return t ? (t.length > 46 ? t.slice(0, 46).trimEnd() + '…' : t) : pageDetail(p);
  }

  /** Pages with something still missing get a dot in the list. */
  readonly needsWork = computed(() => new Set(this.issues().map((i) => i.target)));

  // ---------- The ribbon ----------
  readonly ribbonState = computed<RibbonState>(() => {
    const l = this.lesson();
    const p = this.current();
    const timer = partTimer(l?.partTimers, this.curPart()?.section);
    return {
      inPart: !!this.curPart()?.section,
      canRemovePart: !!this.curPart() && this.parts().length > 1,
      timer: timer ? clock(timer.seconds) : '',
      reading: !!p && needsVoice(p),
      hasRecording: !!p?.audioId,
      voicePages: this.voicePages(),
      stylePages: this.stylePages(),
      style: l?.displayStyle ?? 'pad',
      sizePage: !!this.sizePage(),
      textScale: textScaleOf(this.sizePage()),
      textPt: pageTextSize(l?.level, this.sizePage()),
      shuffle: !!l?.shuffleActivities,
      shuffleQuestions: !!l?.shuffleQuestions,
      activityPages: this.activityPages(),
      classes: l?.classIds?.length ?? 0,
      missing: this.issues().length,
      missingRequired: this.requiredMissing(),
      bytes: formatBytes(this.bytes()),
      publishLabel: this.publishLabel(),
      publishDisabled: this.publishState() === 'published',
      onPhones: !!l && onPhones(l),
      checkpoint: this.isCheckpoint(),
      subject: l?.subject,
      computerVoice: this.settings().computerVoice,
      voice: this.voiceKey(),
      unvoiced: this.unvoicedPages().length,
    };
  });
  readonly publishLabel = computed(() => {
    const l = this.lesson();
    switch (this.publishState()) {
      case 'published':
        return 'Published';
      case 'anyway':
        return 'Publish Anyway';
      default:
        return l?.publishedAt ? `Publish v${(l.version ?? 1) + 1}` : 'Publish';
    }
  });

  onRibbon(a: RibbonAction, event?: Event): void {
    switch (a.kind) {
      case 'part':
        return this.openNewPart();
      case 'rename-part':
        return this.openRenamePart();
      case 'remove-part': {
        const pt = this.curPart();
        if (pt) void this.removePart(pt);
        return;
      }
      case 'timer':
        return this.openTimer();
      case 'reading':
        return this.insertPage(newPage('reading', undefined));
      case 'song':
        return this.insertPage(newPage('song', undefined));
      case 'block':
        return this.insertBlock(a.type);
      case 'affirm':
        // An Affirmation always gets a page of its own, right after the page in the middle.
        return this.insertPage(newPage('affirm', undefined));
      case 'activity':
        return this.insertPage(this.activityPage(a.set));
      case 'question':
        this.addActivity();
        this.select('questions');
        setTimeout(() => {
          const all = document.querySelectorAll<HTMLElement>('.center .activity');
          all[all.length - 1]?.querySelector<HTMLElement>('input')?.focus();
        }, 60);
        return;
      case 'record': {
        const rec = this.pageRec();
        if (!rec) return;
        document.querySelector('.center .rec-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        void rec.start();
        return;
      }
      case 'record-all':
        void this.fix({ id: 'rec', check: 'voice', required: false, where: '', what: '', target: '', fix: 'record-all' });
        return;
      case 'timing':
        if (this.ribbonState().reading && this.current()?.text.trim()) this.timingFor.set(this.curIndex());
        else this.say('Type the words of this reading page first, then set the word timing.');
        return;
      case 'voice':
        this.chosenVoice.set(a.voice);
        keepVoice(a.voice);
        return;
      case 'speak':
        void this.speakCurrent(event);
        return;
      case 'speak-all':
        void this.speakPages(this.unvoicedPages(), event);
        return;
      case 'details':
        this.detailsOpen.set(true);
        return;
      case 'style':
        return this.useStyle(a.style);
      case 'text-size':
        return this.stepTextSize(a.step);
      case 'shuffle':
        return this.setShuffle(a.on);
      case 'shuffle-questions':
        return this.setShuffleQuestions(a.on);
      case 'classes':
        return this.openClasses();
      case 'missing':
        return this.openPanel();
      case 'shortcuts':
        this.shortcutsOpen.set(true);
        return;
      case 'play':
        return this.openPreview({ kind: 'lesson' });
      case 'publish':
        return this.publishNow(event);
      case 'copy':
        return void this.makeCopy(event);
      case 'unpublish':
        return void this.unpublish(event);
      case 'archive':
        return void this.archive(event);
      case 'delete':
        void this.deleteLesson(event);
        return;
    }
  }

  /** Publish from the ribbon or the top bar: straight away, after "Publish anyway", or show what is needed. */
  publishNow(event?: Event): void {
    switch (this.publishState()) {
      case 'ready':
      case 'anyway':
        return this.askPublish();
      case 'blocked':
        return this.openPanel();
    }
  }

  /** A new page right after the one in the middle, in the same part; it opens in the middle. */
  private insertPage(page: LessonPage): void {
    const l = this.lesson()!;
    const section = this.onQuestions() ? l.pages[l.pages.length - 1]?.section : this.current()?.section;
    if (section) page.section = section;
    else delete page.section;
    const at = this.onQuestions() || this.curIndex() < 0 ? l.pages.length : this.curIndex() + 1;
    const pages = [...l.pages];
    pages.splice(at, 0, page);
    this.patch({ pages });
    this.land(page.id);
    this.select(page.id);
    setTimeout(() => document.getElementById(`pg-${page.id}`)?.querySelector<HTMLElement>(FIRST_FIELD)?.focus(), 80);
  }

  /** Marks what was just chosen from the ribbon, so it animates into place (lesson-editor-motion.scss). */
  private land(id: string): void {
    this.landed.set(id);
    setTimeout(() => {
      if (this.landed() === id) this.landed.set(null);
    }, 1700);
  }

  /**
   * Content goes onto the page in the middle when that page holds content; otherwise onto a new page after it. An
   * activity page and an Affirmation page keep to themselves.
   */
  private insertBlock(type: BlockType): void {
    const p = this.current();
    const blocks = p?.blocks ?? [];
    const canHold = !!p && blocks.length > 0 && !blocks.some((b) => b.type === 'set' || b.type === 'affirm') && blocks.length < MAX_BLOCKS;
    if (canHold) {
      const landing = { page: p!.id, index: blocks.length };
      this.landBlock.set(landing);
      setTimeout(() => {
        if (this.landBlock() === landing) this.landBlock.set(null);
      }, 1700);
      this.patchBlocks(this.curIndex(), [...blocks, emptyBlock(type)]);
      setTimeout(() => {
        const all = document.querySelectorAll<HTMLElement>('.center pl-block-editor .block');
        const last = all[all.length - 1];
        last?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        last?.querySelector<HTMLElement>('textarea, input')?.focus({ preventScroll: true });
      }, 60);
      return;
    }
    const fresh: Block[] = [emptyBlock(type)];
    this.insertPage({ id: uid('pg'), text: blocksText(fresh), blocks: fresh });
  }

  private activityPage(kind: SetKind): LessonPage {
    const blocks: Block[] = [newKindSet(kind, /^english$/i.test(this.lesson()?.language.trim() ?? ''))];
    return { id: uid('pg'), text: blocksText(blocks), blocks };
  }

  // ---------- Parts: the teacher names them ----------
  /** AHA's routine, offered as ready names (with AHA's line for the child). */
  /**
   * AHA's part names in two sets: the English names for English and Math (Q31) and the Filipino ones. The lesson's own
   * set comes first (English when its parts already use the English names, or a new English or Math lesson).
   */
  readonly quickParts = computed(() => {
    const l = this.lesson();
    const sections = (l?.pages ?? []).map((p) => p.section);
    const english = usesEnglishNames(sections) || (!sections.some((s) => routineSection(s)) && (l?.subject === 'english' || l?.subject === 'math'));
    const en = {
      label: 'English names (English and Math)',
      parts: SECTIONS.map((s) => ({ key: ENGLISH_SECTIONS[s], title: ENGLISH_SECTIONS[s], note: partName(s).description })),
    };
    const fil = { label: 'Filipino names', parts: SECTIONS.map((s) => ({ key: s as string, title: partName(s).title, note: partName(s).fil })) };
    return english ? [en, fil] : [fil, en];
  });
  readonly partDialog = signal<null | { mode: 'new' | 'rename'; from: string | null; range: [number, number] | null }>(null);
  readonly partForm = signal({ name: '', note: '', first: 'content' as 'reading' | 'content' });
  readonly partError = computed(() => {
    const d = this.partDialog();
    const name = this.partForm().name.trim();
    if (!d) return '';
    if (!name) return 'Give the part a name.';
    const taken = (this.lesson()?.pages ?? []).some((p) => p.section?.trim() === name);
    if (taken && (d.mode === 'new' || name !== d.from)) return 'A part with this name is already in the lesson. Choose another name.';
    return '';
  });
  readonly partTouched = signal(false);

  openNewPart(): void {
    this.partForm.set({ name: '', note: '', first: 'content' });
    this.partTouched.set(false);
    this.partDialog.set({ mode: 'new', from: null, range: null });
  }

  openRenamePart(pt: LessonPart | null = this.curPart()): void {
    if (!pt) return;
    this.partForm.set({ name: pt.section ?? '', note: partNote(pt.section, this.lesson()?.partNotes), first: 'content' });
    this.partTouched.set(false);
    this.partDialog.set({ mode: 'rename', from: pt.section, range: [pt.from, pt.to] });
  }

  pickQuickPart(q: { key: string; note: string }): void {
    this.partForm.update((f) => ({ ...f, name: q.key, note: q.note }));
  }

  setPartForm(field: 'name' | 'note' | 'first', value: string): void {
    this.partForm.update((f) => ({ ...f, [field]: value }));
  }

  /** Saves the part (new or renamed). True when it was saved, so the pop-up can close. */
  savePart(): boolean {
    this.partTouched.set(true);
    const d = this.partDialog();
    const f = this.partForm();
    const name = f.name.trim();
    if (!d || this.partError()) return false;
    const l = this.lesson()!;
    if (d.mode === 'rename' && d.range) {
      const r = renamePart(l.pages, l.partNotes, d.from, d.range, name, f.note);
      // The part's timer goes with its new name.
      this.patch({ pages: r.pages, partNotes: r.partNotes, partTimers: tidyTimers(l.partTimers, r.pages, { from: d.from, to: name }) });
      return true;
    }
    const page = f.first === 'reading' ? newPage('reading', name) : newPage('text', name);
    const pt = this.curPart();
    const at = this.onQuestions() || !pt ? l.pages.length : pt.to + 1;
    const pages = [...l.pages];
    pages.splice(at, 0, page);
    const notes = { ...(l.partNotes ?? {}) };
    if (f.note.trim()) notes[name] = f.note.trim();
    this.patch({ pages, partNotes: Object.keys(notes).length ? notes : undefined });
    this.land(page.id);
    this.select(page.id);
    return true;
  }

  /** Removes a whole part: its pages, pictures and recordings. Asks first; Undo can bring it back. */
  async removePart(pt: LessonPart): Promise<void> {
    const l = this.lesson()!;
    if (pt.pages >= l.pages.length) return;
    const ids = new Set(l.pages.slice(pt.from, pt.to + 1).map((p) => p.id));
    const ok = await this.confirm.ask({
      title: `Remove the part “${pt.title}”?`,
      detail: `Its ${plural(pt.pages, 'page')}, with their pictures and recordings, are removed from the lesson. Right after, Undo (Ctrl+Z) can bring them back.`,
      action: 'Remove part',
    });
    if (!ok) return;
    const cur = this.lesson()!;
    const at = cur.pages.findIndex((p) => ids.has(p.id));
    const gone = cur.pages.filter((p) => ids.has(p.id));
    if (!gone.length || gone.length >= cur.pages.length) return;
    const pages = cur.pages.filter((p) => !ids.has(p.id));
    // Its timer goes with it.
    this.patch({ pages, partTimers: tidyTimers(cur.partTimers, pages) });
    for (const id of gone.flatMap(pageMediaIds)) void this.trash.drop(id);
    this.select(pages[Math.min(at, pages.length - 1)]?.id ?? null);
    this.say(`Part “${pt.title}” removed.`, true);
  }

  // ---------- Part timers (core/part-timers.ts) ----------
  readonly timerChoices = TIMER_CHOICES;
  readonly clock = clock;
  readonly timerSummary = timerSummary;
  readonly timerLabel = timerLabel;
  /** The timer pop-up: the part it is for (by name), and its title. */
  readonly timerDialog = signal<null | { section: string; title: string; had: boolean; suggested: (RoutineTime & { guide?: boolean }) | null }>(null);
  readonly timerForm = signal<{ seconds: number; custom: boolean; min: number; sec: number; kind: TimerKind; timeUp: TimeUp }>({
    seconds: 120,
    custom: false,
    min: 2,
    sec: 0,
    kind: 'answer',
    timeUp: 'finish',
  });

  /** The timer on a part, if it has one. */
  timerOf(pt: LessonPart | null): PartTimer | null {
    return partTimer(this.lesson()?.partTimers, pt?.section);
  }

  // AHA's suggested times for the routine's parts (Plan 07, step 3; Q34), kept by the administrator on the server.
  readonly routineTimes = signal<RoutineTime[]>([]);

  /**
   * AHA's suggested time for a part of the routine (by its Filipino or English name); for any other named part, the
   * time AHA's activity guides give its activities (Plan 12). Null when AHA gives neither.
   */
  suggestedOf(pt: LessonPart | null): (RoutineTime & { guide?: boolean }) | null {
    const routine = suggestedTime(this.routineTimes(), pt?.section);
    if (routine || !pt?.section) return routine;
    const seconds = Math.min(TIMER_MAX, guideSeconds(this.lesson()?.pages.slice(pt.from, pt.to + 1) ?? []));
    return seconds ? { part: pt.section as RoutineTime['part'], en: pt.title, seconds, kind: 'answer', timeUp: 'finish', guide: true } : null;
  }

  /** The lesson's parts whose timer is not AHA's suggested time yet (none, or another time). */
  readonly toSuggest = computed(() =>
    this.parts().filter((pt) => {
      const s = this.suggestedOf(pt);
      if (!pt.section || !s) return false;
      const t = this.timerOf(pt);
      const want = asTimer(s);
      return !t || t.seconds !== want.seconds || kindOf(t) !== kindOf(want) || (want.kind === 'answer' && (t.timeUp ?? 'finish') !== want.timeUp);
    }),
  );

  /** One click: the part's timer becomes AHA's suggested time (Undo takes it back; the teacher can still change it). */
  useSuggested(pt: LessonPart): void {
    const s = this.suggestedOf(pt);
    const l = this.lesson();
    if (!s || !l || !pt.section) return;
    this.patch({ partTimers: { ...(l.partTimers ?? {}), [pt.section]: asTimer(s) } });
    this.say(`AHA’s suggested time on “${pt.title}”: ${timerLabel(s.seconds)}.`, true);
  }

  /** "Use AHA's suggested times": every part of the routine that has one gets it, in one step. */
  useAllSuggested(): void {
    const l = this.lesson();
    const parts = this.toSuggest();
    if (!l || !parts.length) return;
    const timers = { ...(l.partTimers ?? {}) };
    for (const pt of parts) timers[pt.section!] = asTimer(this.suggestedOf(pt)!);
    this.patch({ partTimers: timers });
    this.say(`AHA’s suggested times on ${plural(parts.length, 'part')}.`, true);
  }

  /** In the timer pop-up: the form takes AHA's suggested time (saved with the pop-up's button). */
  useSuggestedInForm(s: RoutineTime): void {
    const custom = !(TIMER_CHOICES as readonly number[]).includes(s.seconds);
    this.timerForm.set({ seconds: s.seconds, custom, min: Math.floor(s.seconds / 60), sec: s.seconds % 60, kind: s.kind, timeUp: s.timeUp });
  }

  /** The time the pop-up is set to, in seconds. */
  readonly timerSeconds = computed(() => {
    const f = this.timerForm();
    return f.custom ? Math.round(f.min) * 60 + Math.round(f.sec) : f.seconds;
  });
  readonly timerError = computed(() => {
    const s = this.timerSeconds();
    if (!Number.isFinite(s) || s < TIMER_MIN) return `At least ${TIMER_MIN} seconds.`;
    if (s > TIMER_MAX) return 'At most 60 minutes.';
    return '';
  });
  /** The voice on the pages the timer would count on, and whether the time is shorter than it. */
  readonly timerVoice = computed(() => {
    const d = this.timerDialog();
    const l = this.lesson();
    if (!d || !l) return { voice: 0, short: false, pages: 0, activities: false };
    const kind = this.timerForm().kind;
    const idx = timedIndexes(l.pages, d.section, kind);
    const voice = voiceSeconds(idx.map((i) => l.pages[i]));
    const activities = kind === 'answer' && idx.some((i) => isActivityPage(l.pages[i]));
    return { voice, short: voice > 0 && this.timerSeconds() < voice, pages: idx.length, activities };
  });

  /** Opens the timer pop-up for a named part (the part being edited when none is given). */
  openTimer(pt: LessonPart | null = this.curPart()): void {
    if (!pt?.section) {
      this.say('Name this part first: a timer belongs to a named part.');
      return;
    }
    const t = this.timerOf(pt);
    const seconds = t?.seconds ?? 120;
    const custom = !(TIMER_CHOICES as readonly number[]).includes(seconds);
    this.timerForm.set({ seconds, custom, min: Math.floor(seconds / 60), sec: seconds % 60, kind: t ? kindOf(t) : 'answer', timeUp: t?.timeUp ?? 'finish' });
    this.timerDialog.set({ section: pt.section, title: pt.title, had: !!t, suggested: this.suggestedOf(pt) });
  }

  setTimerChoice(seconds: number | 'custom'): void {
    this.timerForm.update((f) => (seconds === 'custom' ? { ...f, custom: true, min: Math.floor(f.seconds / 60), sec: f.seconds % 60 } : { ...f, custom: false, seconds }));
  }

  setTimerForm(changes: Partial<{ min: number; sec: number; kind: TimerKind; timeUp: TimeUp }>): void {
    this.timerForm.update((f) => ({ ...f, ...changes }));
  }

  /** Saves the part's timer. True when it was saved, so the pop-up can close. */
  savePartTimer(): boolean {
    const d = this.timerDialog();
    const l = this.lesson();
    if (!d || !l || this.timerError()) return false;
    const f = this.timerForm();
    const timer: PartTimer = { seconds: this.timerSeconds(), kind: f.kind, ...(f.kind === 'answer' ? { timeUp: f.timeUp } : {}) };
    this.patch({ partTimers: { ...(l.partTimers ?? {}), [d.section]: timer } });
    this.say(`Timer on “${d.title}”: ${timerLabel(timer.seconds)}.`, true);
    return true;
  }

  /** Takes the timer off the part (Undo brings it back). */
  removePartTimer(): void {
    const d = this.timerDialog();
    const l = this.lesson();
    if (!d || !l?.partTimers?.[d.section]) return;
    const rest = { ...l.partTimers };
    delete rest[d.section];
    this.patch({ partTimers: Object.keys(rest).length ? rest : undefined });
    this.say(`Timer removed from “${d.title}”.`, true);
  }

  /** A whole part moves up or down among the parts. */
  movePart(pt: LessonPart, delta: -1 | 1): void {
    const i = this.parts().indexOf(pt);
    this.patch({ pages: movePartPages(this.lesson()!.pages, this.parts(), i, delta) });
  }

  /** A page moves to the end of another part. */
  movePageToPart(index: number, target: string): void {
    const l = this.lesson()!;
    const page = l.pages[index];
    if (!page || (page.section ?? '') === target) return;
    const rest = l.pages.filter((_, k) => k !== index);
    const into = lessonParts(rest).filter((p) => (p.section ?? '') === target);
    const moved: LessonPage = { ...page, section: target || undefined };
    if (!target) delete moved.section;
    rest.splice(into.length ? into[into.length - 1].to + 1 : rest.length, 0, moved);
    this.patch({ pages: rest });
    this.select(page.id);
  }

  /** The parts a page can move to (by name; "" for pages not in a named part). */
  readonly partChoices = computed(() => {
    const seen = new Set<string>();
    return this.parts()
      .filter((p) => {
        const k = p.section ?? '';
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .map((p) => ({ key: p.section ?? '', title: p.section ? p.title : 'No part name' }));
  });

  // ---------- Activity order (mock-up B8) ----------
  /** Activity pages: the teacher orders them with the arrows, or lets them shuffle on every play. */
  readonly activityPages = computed(() => (this.lesson()?.pages ?? []).filter((p) => isActivityPage(p)).length);

  setShuffle(on: boolean): void {
    this.patch({ shuffleActivities: on || undefined, shuffleQuestions: on ? this.lesson()!.shuffleQuestions : undefined });
  }

  setShuffleQuestions(on: boolean): void {
    this.patch({ shuffleQuestions: on || undefined });
  }

  // ---------- Display style (Lesson tab; the phone beside the editor shows it at once) ----------
  readonly styleLabel = styleLabel;

  useStyle(style: DisplayStyle): void {
    this.patch({ displayStyle: style === 'pad' ? undefined : style });
    // The phone beside the editor shows the page in view: when that is not a reading page nothing changes there, so
    // the editor says where the style shows instead of seeming to do nothing.
    const n = this.stylePages();
    const p = this.current();
    if (!n || (p && takesDisplayStyle(p) && !this.onQuestions())) return;
    const here = this.onQuestions() ? 'The tap questions keep their own look.' : p ? `This page (${this.kindName(p)}) keeps its own look.` : 'Other pages keep their own look.';
    this.say(`${styleLabel(style)} is on for ${n === 1 ? 'the reading page' : `the ${n} reading pages`} in this lesson. ${here}`, true);
  }

  // ---------- Text size (a reading page's, a song's or the Text's words, smaller on the child's phone) ----------
  /** The page in view, when it takes a text size (a reading page, a Sing-Along Page or a page with Text). */
  readonly sizePage = computed(() => {
    const p = this.onQuestions() ? null : this.current();
    return takesTextSize(p) ? p : null;
  });
  /** The choices for the page in view, for its lesson's level: "Normal · 30 pt", "90% · 27 pt", … */
  readonly textChoices = computed(() => textChoices(this.lesson()?.level, this.sizePage()));
  readonly scaleOf = textScaleOf;
  /** The size a page shows in the parts list: its own on the pages that take one, else Normal (not shown). */
  shownScale(page: LessonPage): number {
    return takesTextSize(page) ? textScaleOf(page) : 100;
  }

  /** A small edit: no question first, Undo right after. The phone beside the editor shows it at once. */
  setTextScale(index: number, scale: number): void {
    const l = this.lesson();
    const page = l?.pages[index];
    if (!l || !takesTextSize(page)) return;
    const next = storedTextScale(scale);
    if ((next ?? 100) === textScaleOf(page)) return;
    this.patchPage(index, { textScale: next });
    const pt = pageTextSize(l.level, { ...page, textScale: next });
    // An Affirmation's heading, message and closing line change together (its size is told by its heading). On another
    // page built from blocks only the Text changes; its lists and cards keep their size.
    if (affirmOf(page)) {
      this.say(next ? `This Affirmation's words are now ${next}% on the child's phone (heading ${pt} pt).` : `This Affirmation's words are back to their normal size (heading ${pt} pt).`, true);
      return;
    }
    const what = page.blocks?.length ? 'The Text on this page is' : "This page's words are";
    this.say(next ? `${what} now ${next}% (${pt} pt) on the child's phone.` : `${what} back to the reading level's size (${pt} pt).`, true);
  }

  /** One step smaller or bigger: the ribbon's Smaller Text and Bigger Text, Ctrl+[ and Ctrl+]. */
  stepTextSize(step: -1 | 1): void {
    const p = this.sizePage();
    if (!p) {
      this.say('Text size is for reading pages, Sing-Along Pages, pages with Text and Affirmations. Open one first.');
      return;
    }
    const now = textScaleOf(p);
    const scale = stepTextScale(now, step);
    if (scale === now) {
      const biggest = affirmOf(p) ? 'This Affirmation is already at its normal size, the biggest it can be.' : "This page is already at the reading level's size, the biggest it can be.";
      this.say(step < 0 ? 'This page is already at the smallest text size (60%).' : biggest);
      return;
    }
    this.setTextScale(this.curIndex(), scale);
  }

  /** A Text Page made a reading page: the same words, now with a picture, the teacher's voice and the display style. */
  makeReadingPage(index: number): void {
    const page = this.lesson()?.pages[index];
    if (!page || !isTextPage(page)) return;
    this.patch({ pages: this.lesson()!.pages.map((p, i) => (i === index ? asReadingPage(p) : p)) });
    this.land(page.id);
    this.say(`Page ${index + 1} is now a Reading Page. Record your voice for it, and add a picture if you like.`, true);
  }

  readonly isTextPage = isTextPage;

  // ---------- Pop-ups ----------
  readonly detailsOpen = signal(false);
  readonly classesOpen = signal(false);
  readonly sendOpen = signal(false);
  /** "Ask your administrator": the pop-up for the program, reading level and schedule (class-request.ts). */
  readonly askOpen = signal(false);

  /** In a lesson with parts, a numeracy level is set from its own field. */
  setNumeracyLevel(level: string): void {
    this.patch({ numeracyLevel: (NUMERACY_LEVELS as readonly string[]).includes(level) ? (level as NumeracyLevel) : undefined });
  }
  readonly limit = PACK_LIMIT_BYTES;
  readonly fmt = formatBytes;
  readonly minChoices = MIN_CHOICES;
  readonly maxChoices = MAX_CHOICES;
  readonly minPairs = MIN_PAIRS;
  readonly maxPairs = MAX_PAIRS;
  readonly letters = 'ABCD';
  readonly subjects = SUBJECTS;

  readonly lesson = signal<Lesson | null>(null);
  readonly notFound = signal(false);
  readonly saved = signal<'saved' | 'saving' | 'idle'>('idle');
  readonly savedText = computed(() => {
    const s = this.saved();
    if (s === 'saving' || (s === 'saved' && this.data.syncing())) return 'Saving…';
    return s === 'saved' ? (apiMode ? 'Saved' : 'Saved in this browser') : '';
  });
  readonly previewOpen = signal(false);
  /** What the preview shows: the whole lesson, or one part, page or activity. */
  readonly previewScope = signal<PreviewScope>({ kind: 'lesson' });
  readonly pictureError = signal('');

  // ---------- Parts of the lesson (lessons made from an AHA worksheet) ----------
  /** The lesson's pages carry parts of AHA's routine: the editor groups them under formal part headers. */
  readonly grouped = computed(() => hasParts(this.lesson()?.pages ?? []));
  readonly parts = computed(() => lessonParts(this.lesson()?.pages ?? []));
  readonly plural = plural;
  readonly pageDetail = pageDetail;
  readonly affirmOf = affirmOf;

  /** How the editor names a page: what the child sees on it. */
  kindLabel(p: LessonPage): string {
    return PAGE_KIND_LABEL[pageKind(p)];
  }

  /** A page's name in the list and its heading: "Reading Page", "Word Cards", "Count and Tap", "Quick Practice". */
  kindName(p: LessonPage): string {
    const s = setOf(p);
    return s ? kindInfo(s.kind).label : PAGE_KIND_LABEL[pageKind(p)];
  }

  readonly partNote = partNote;

  isActivity(p: LessonPage): boolean {
    return pageKind(p) === 'activity';
  }

  /**
   * "Preview this Activity" (the notice after the way of answering or the place changed): the activity on its own,
   * in the preview pop-up, on every screen size (before, only phones showed anything).
   */
  previewActivity(index: number): void {
    this.showPhone.set(false);
    this.openPreview({ kind: 'activity', index });
  }

  /** "Preview this Affirmation": that page on its own, as the child sees it, in the preview pop-up. */
  previewAffirmation(index: number): void {
    this.showPhone.set(false);
    this.openPreview({ kind: 'page', index });
  }

  openPreview(scope: PreviewScope): void {
    this.previewScope.set(scope);
    this.previewOpen.set(true);
  }

  /** "Use this one" in an activity preview: the activity on that page keeps the way of answering just tried. */
  useAnswer(e: { pageIndex: number; answer: AnswerType }): void {
    const page = this.lesson()?.pages[e.pageIndex];
    if (!page?.blocks) return;
    this.patchBlocks(e.pageIndex, page.blocks.map((b) => (b.type === 'set' ? { ...b, answer: e.answer } : b)));
  }

  readonly bytes = computed(() => (this.lesson() ? this.data.packBytes(this.lesson()!) : 0));
  readonly checks = computed(() => (this.lesson() ? this.data.packChecks(this.lesson()!) : []));
  readonly ready = computed(() => this.checks().every((c) => c.ok));
  readonly percent = computed(() => Math.min(100, (this.bytes() / PACK_LIMIT_BYTES) * 100));
  /** Reading pages need the teacher's voice; lists, cards and activities don't. */
  readonly voicePages = computed(() => this.lesson()?.pages.filter(needsVoice).length ?? 0);
  /** Reading pages the display style is for (a Sing-Along Page shows verse by verse instead). */
  readonly stylePages = computed(() => this.lesson()?.pages.filter(takesDisplayStyle).length ?? 0);
  readonly recordedPages = computed(() => this.lesson()?.pages.filter((p) => needsVoice(p) && p.audioId).length ?? 0);
  readonly voiceSeconds = computed(() => {
    const l = this.lesson();
    if (!l) return 0;
    return l.pages.reduce((s, p) => s + (p.audioSeconds ?? 0), 0) + l.activities.reduce((s, a) => s + (a.audioSeconds ?? 0), 0);
  });

  // ---------- Unit context ----------
  readonly unit = computed(() => {
    const id = this.lesson()?.unitId;
    return id ? this.data.unit(id) : undefined;
  });
  readonly path = computed(() => {
    const l = this.lesson();
    const u = this.unit();
    if (!l || !u) return [];
    return this.data.unitLessons(u.id).map((x) => (x.id === l.id ? l : x));
  });
  readonly position = computed(() => this.path().findIndex((x) => x.id === this.lesson()?.id));
  readonly prevLesson = computed(() => this.path()[this.position() - 1]);
  readonly nextLesson = computed(() => this.path()[this.position() + 1]);
  readonly isCheckpoint = computed(() => this.lesson()?.kind === 'checkpoint');
  /** A Math lesson: its numbered activities are inside the pages. */
  readonly hasSets = computed(() => !!this.lesson()?.pages.some((p) => p.blocks?.some((b) => b.type === 'set')));
  readonly theme = computed(() => subjectOf(this.lesson()?.subject));
  readonly passNeeded = computed(() => Math.ceil((this.lesson()?.activities.length ?? 0) * PASS_MARK));
  readonly recordedQuestions = computed(() => this.lesson()?.activities.filter((a) => a.audioId).length ?? 0);
  readonly newWord = signal('');

  // ---------- What's missing ----------
  private readonly panel = viewChild(MissingPanel);
  readonly settings = this.data.settings;
  readonly issues = computed(() => (this.lesson() ? lessonIssues(this.lesson()!, this.bytes(), this.sendable().length > 0, this.data.dayMinutes(this.lesson()!)) : []));
  readonly requiredMissing = computed(() => this.issues().filter((i) => i.required).length);
  readonly publishState = computed<PublishState>(() => {
    const l = this.lesson();
    if (!l || l.status === 'published') return 'published';
    if (this.ready()) return 'ready';
    return this.requiredMissing() ? 'blocked' : 'anyway';
  });
  readonly titleSuggestion = computed(() => (this.lesson() ? suggestTitle(this.lesson()!, this.unit()?.title) : ''));
  readonly subjectSuggestion = computed(() => (this.lesson() ? suggestSubject(this.lesson()!, this.unit()?.title ?? '') : 'general'));
  readonly subjectSuggestionName = computed(() => subjectOf(this.subjectSuggestion()).childEn);
  readonly unitRows = computed<UnitRow[]>(() => {
    const cur = this.lesson();
    if (!cur || !this.unit()) return [];
    return this.path().map((x, i) => ({
      id: x.id,
      title: x.title,
      label: x.kind === 'checkpoint' ? 'Checkpoint' : `Part ${i + 1}`,
      published: x.status === 'published',
      current: x.id === cur.id,
      issues: lessonIssues(x, this.data.packBytes(x), this.sendable().length > 0, this.data.dayMinutes(x)),
    }));
  });
  /** A short message at the bottom of the editor (inside the What's missing list while it is open). */
  readonly undoText = signal('');
  /** The Undo step the message reports (0: a plain message). Its Undo shows only while that is still the latest change. */
  private readonly messageStep = signal(0);
  readonly canUndo = computed(() => this.messageStep() > 0 && this.messageStep() === this.history.version());
  private messageTimer?: ReturnType<typeof setTimeout>;
  readonly panelOpen = signal(false);
  readonly recordAllOpen = signal(false);
  readonly recordAllStart = signal(0);
  /** The publish pop-up: who gets the lesson, the day it is for, and anything left for later. */
  readonly publishOpen = signal(false);
  /** The day in that pop-up (kept on the lesson when it is published). */
  readonly publishDay = signal(todayPh());
  /** What publishing now leaves out, with what the child gets (with the day chosen in the pop-up). */
  readonly skipList = computed(() => {
    const l = this.lesson();
    if (!l) return [];
    const day = this.publishDay();
    return failingChecks({ ...l, day }, this.bytes(), this.data.dayMinutes(l, day)).map((key) => ({
      key,
      label: CHECK_LABELS[key],
      count: this.issues().filter((i) => i.check === key).length,
      effect: IF_SKIPPED[key],
    }));
  });
  private saveTimer?: ReturnType<typeof setTimeout>;
  private persisted = false;

  constructor() {
    // The ribbon stays hidden or shown the next time the editor opens.
    effect(() => {
      const hidden = this.ribbonHidden();
      try {
        localStorage.setItem(RIBBON_KEY, hidden ? '1' : '0');
      } catch {
        /* storage blocked (private window): it is just not remembered */
      }
    });
    // Removed pictures and recordings are kept while the editor is open, so Undo can bring them back.
    const release = this.trash.hold(() => this.lesson()?.id);
    // Typing in one text box joins one Undo step: note which box an input event comes from.
    const onInput = (e: Event): void => {
      const t = e.target;
      if (!isTextBox(t)) return;
      this.typingIn = t;
      setTimeout(() => {
        if (this.typingIn === t) this.typingIn = null;
      });
    };
    document.addEventListener('input', onInput, true);
    effect(() => {
      const id = this.id();
      // untracked: reload only when the route id changes, not on every save
      untracked(() => this.leaveLesson());
      if (id === 'new') {
        this.lesson.set(this.data.newLesson());
        this.persisted = false;
        this.notFound.set(false);
        this.selectedId.set(null);
        // First the subject, then the template ("?type=math" says both: Math, from AHA's routine).
        const type = this.startType();
        if (type === 'math') untracked(() => this.startFrom('aha-en', { subject: 'math', language: 'Tag-lish' }));
        else this.choosing.set(true);
      } else {
        this.choosing.set(false);
        this.selectedId.set(null);
        untracked(() => this.openSaved(id));
      }
    });
    // AHA's suggested part times (Plan 07, step 3). Without them the editor works as before.
    this.admin
      .routineTimes()
      .then((t) => this.routineTimes.set(t))
      .catch(() => undefined);
    inject(DestroyRef).onDestroy(() => {
      this.leaveLesson();
      release();
      document.removeEventListener('input', onInput, true);
    });
    // Opened from "Whole unit" in another lesson: jump to the part once the page is drawn.
    effect(() => {
      const target = this.jump();
      if (!target || !this.lesson()) return;
      const focus = this.jumpFocus() || undefined;
      untracked(() => {
        setTimeout(() => {
          this.jumpTo({ target, focus });
          void this.router.navigate([], { queryParams: {}, replaceUrl: true });
        }, 350);
      });
    });
  }

  // ---------- What's missing: show me ----------

  /**
   * "Show me": brings the part into view first (a page opens in the middle, a field in a pop-up opens its
   * pop-up), then it glows for a moment with the cursor in it.
   */
  jumpTo(where: { target: string; focus?: string }): void {
    const t = where.target;
    if (t.startsWith('pg-')) this.select(t.slice(3));
    else if (t.startsWith('act-') || t === 'sec-acts') this.select('questions');
    else if (t === 'f-subject' || t === 'f-source') this.detailsOpen.set(true);
    else if (t === 'sec-classes' || t === 'sec-day') this.openClasses();
    else if (t === 'sec-pack') return this.ribbonTab.set('review');
    setTimeout(() => this.glow(where), 90);
  }

  /** Scrolls the part to the middle of the screen, makes it glow for a moment and puts the cursor in it. */
  glow(where: { target: string; focus?: string }): void {
    const el = document.getElementById(where.target);
    if (!el) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A whole page opens at its top (with its heading); anything else is brought to the middle of the screen.
    const page = where.target.startsWith('pg-');
    if (!page) el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    el.classList.remove('jump-glow');
    void el.offsetWidth; // restart the glow when the same part is shown twice
    el.classList.add('jump-glow');
    setTimeout(() => el.classList.remove('jump-glow'), 2200);
    const f = where.focus && !el.matches(where.focus) ? el.querySelector<HTMLElement>(where.focus) : el;
    // On a page, the field scrolls into view only if it is out of sight.
    setTimeout(() => f?.focus({ preventScroll: !page }), page ? 0 : still ? 0 : 450);
  }

  openPanel(): void {
    this.panel()?.toggle(true);
  }

  openOtherLesson(e: { lessonId: string; issue: Issue }): void {
    void this.router.navigate(['/edit', e.lessonId], { queryParams: { jump: e.issue.target, focus: e.issue.focus ?? null } });
  }

  // ---------- What's missing: fix it ----------

  async fix(i: Issue, event?: Event): Promise<void> {
    switch (i.fix) {
      case 'title':
        this.patch({ title: this.titleSuggestion() });
        return;
      case 'subject':
        this.setSubject(this.subjectSuggestion());
        return;
      case 'remove-page':
        await this.removePage(i.index ?? 0);
        return;
      case 'remove-question':
        await this.removeActivity(i.index ?? 0);
        return;
      case 'accept-question':
        this.patchActivity(i.index ?? 0, { auto: false });
        return;
      case 'record-all': {
        const first = this.lesson()!.pages.findIndex((p) => needsVoice(p) && (!p.audioId || p.voice === 'computer'));
        this.recordAllStart.set(first < 0 ? 0 : first);
        this.recordAllOpen.set(true);
        return;
      }
      case 'suggest':
        this.suggest();
        return;
      case 'ask-admin':
        // A pop-up for the program, reading level and schedule they need (class-request.ts).
        this.askOpen.set(true);
        return;
      case 'lighter':
        await this.makeLighter(event);
        return;
      case 'timer': {
        // A part timer shorter than the voice in it: the timer pop-up for that part.
        const at = i.index ?? 0;
        const pt = this.parts().find((p) => at >= p.from && at <= p.to);
        if (!pt) return;
        // The part's page comes into view behind the pop-up, as "Show me" would.
        const page = this.lesson()!.pages[at];
        if (page) this.select(page.id);
        this.openTimer(pt);
        return;
      }
    }
  }

  // ---------- Messages, Undo and Redo ----------

  /**
   * A short message at the bottom of the editor. `undoable`: it reports the change just made, so it offers Undo
   * (until something else is changed). It goes away by itself after a few seconds.
   */
  private say(text: string, undoable = false): void {
    clearTimeout(this.messageTimer);
    this.undoText.set(text);
    this.messageStep.set(undoable ? this.history.version() : 0);
    this.messageTimer = setTimeout(() => this.clearMessage(), undoable ? 10_000 : 7000);
  }

  clearMessage(): void {
    clearTimeout(this.messageTimer);
    this.undoText.set('');
    this.messageStep.set(0);
  }

  /** The message's Undo button. */
  undo(): void {
    if (this.canUndo()) this.undoLast();
    this.clearMessage();
  }

  dismissMessage(): void {
    this.clearMessage();
  }

  undoLast(): void {
    this.travel(-1);
  }

  redoLast(): void {
    this.travel(1);
  }

  /** Phones: a choice from the top bar's "More" sheet. */
  onMore(a: TopMoreAction): void {
    if (a === 'pages') this.showOutline.set(true);
    else if (a === 'phone') this.showPhone.set(true);
    else if (a === 'play') this.openPreview({ kind: 'lesson' });
    else if (a === 'undo') this.undoLast();
    else this.redoLast();
  }

  /** Goes one step back or forward. The lesson's place (published version, world) is never undone. */
  private travel(dir: -1 | 1): void {
    const cur = this.lesson();
    if (!cur) return;
    const snap = dir < 0 ? this.history.undo(structuredClone(cur)) : this.history.redo(structuredClone(cur));
    if (!snap) return;
    const next = { ...snap } as unknown as Record<string, unknown>;
    const now = cur as unknown as Record<string, unknown>;
    for (const k of NOT_UNDONE) {
      if (k in now) next[k] = now[k];
      else delete next[k];
    }
    // Like any edit, an undone one starts a new draft (families keep the published version until you publish again).
    const restored = { ...(next as unknown as Lesson), status: 'draft' as const };
    this.lesson.set(restored);
    this.scheduleSave();
    this.clearMessage();
    this.showChange(cur, restored);
  }

  /** After Undo or Redo the editor opens where the change happened, so the teacher sees what came back. */
  private showChange(prev: Lesson, next: Lesson): void {
    const before = new Map(prev.pages.map((p) => [p.id, p]));
    const back = next.pages.find((p) => !before.has(p.id));
    if (back) return this.select(back.id);
    const changed = next.pages.find((p) => JSON.stringify(before.get(p.id)) !== JSON.stringify(p));
    if (changed) {
      if (changed.id !== this.current()?.id || this.onQuestions()) this.select(changed.id);
      return;
    }
    if (JSON.stringify(prev.activities) !== JSON.stringify(next.activities)) {
      if (!this.onQuestions()) this.select('questions');
      return;
    }
    // A page taken out again: the one that took its place opens.
    const sel = this.selectedId();
    if (sel && sel !== 'questions' && !next.pages.some((p) => p.id === sel)) {
      const at = Math.max(0, prev.pages.findIndex((p) => p.id === sel));
      this.select(next.pages[Math.min(at, next.pages.length - 1)]?.id ?? null);
    }
  }

  /** The state before a change, for Undo (typing in one box joins one step). */
  private remember(before: Lesson): void {
    if (this.batch && this.batchRecorded) return;
    this.history.record(() => structuredClone(before), this.typingIn);
    if (this.batch) this.batchRecorded = true;
  }

  /** Several saves that make one change (one Undo step). */
  private async inOneStep(work: () => Promise<void>): Promise<void> {
    this.batch++;
    if (this.batch === 1) this.batchRecorded = false;
    try {
      await work();
    } finally {
      this.batch--;
    }
  }

  /** Leaving a lesson (another one opens, or the editor closes): save it, let go of removed files, start Undo afresh. */
  private leaveLesson(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.flush();
    }
    // Removed pictures and recordings that no lesson uses now are deleted (the copied page's are kept for pasting).
    const l = this.lesson();
    const inLessons = this.data.mediaInUse();
    const known = new Set(this.data.everyLesson().map((x) => x.id));
    if (l) {
      for (const id of lessonMediaIds(l)) inLessons.add(id);
      known.add(l.id);
    }
    void this.trash.purge(inLessons, new Set(clipMediaIds()), known);
    this.history.reset();
    this.clearMessage();
  }

  /** Ctrl+S: saved now (the editor also saves by itself as you type). */
  saveNow(): void {
    clearTimeout(this.saveTimer);
    this.flush();
    this.say(apiMode ? 'Saved.' : 'Saved in this browser.');
  }

  // ---------- Copy, cut, paste and duplicate a page ----------

  /** Ctrl+C: the page is kept in this browser, ready to paste into this lesson or another one. */
  copyPage(index: number): void {
    const p = this.lesson()?.pages[index];
    if (!p) return;
    if (!writeClip(structuredClone(p), this.lesson()!.title)) return this.say('This browser could not keep the copied page.');
    this.say(`Page ${index + 1} copied. Paste it with Ctrl+V after any page, here or in another lesson.`);
  }

  /** Ctrl+X: copied, then taken out (Undo puts it back). */
  cutPage(index: number): void {
    const l = this.lesson();
    const p = l?.pages[index];
    if (!l || !p || l.pages.length < 2) return;
    if (!writeClip(structuredClone(p), l.title)) return this.say('This browser could not keep the copied page.');
    const pages = l.pages.filter((_, i) => i !== index);
    this.patch({ pages });
    this.select(pages[Math.min(index, pages.length - 1)]?.id ?? null);
    this.say(`Page ${index + 1} cut. Paste it with Ctrl+V after any page.`, true);
  }

  /** Ctrl+V: the copied page goes right after the page in the middle, in its part, with its own copies of the files. */
  async pastePage(): Promise<void> {
    const clip = readClip();
    if (!clip || !this.lesson()) return;
    const copy = await this.withOwnFiles(clip.page);
    if (!copy) return;
    this.insertPage(copy.page);
    this.say(copy.missing ? 'Page pasted. Some of its pictures or recordings could not be found, so they were left out.' : 'Page pasted.', true);
  }

  /** Ctrl+D: a copy of the page right after it. */
  async duplicatePage(index: number): Promise<void> {
    const p = this.lesson()?.pages[index];
    if (!p) return;
    const copy = await this.withOwnFiles(p);
    if (!copy) return;
    this.insertPage(copy.page);
    this.say(`Page ${index + 1} duplicated.`, true);
  }

  /** A copy of a page whose picture and recordings are copies too, so deleting one page never breaks the other. */
  private async withOwnFiles(source: LessonPage): Promise<{ page: LessonPage; missing: boolean } | null> {
    const ids = pageMediaIds(source);
    let renamed: Record<string, string> = {};
    if (ids.length) {
      const r = await this.processing.run({
        title: 'Copying the page',
        detail: 'With its own copy of the picture and recordings',
        quick: true,
        run: async () => {
          renamed = await copyFiles(ids);
        },
      });
      if (!r.ok) return null;
    }
    return { page: pastedPage(source, renamed), missing: Object.keys(renamed).length < ids.length };
  }

  /** Draft checkpoint questions from the unit's story (or this lesson's pages); the teacher checks each one. */
  suggest(): void {
    const l = this.lesson()!;
    const source = this.unit() ? this.path().filter((x) => x.kind !== 'checkpoint') : [l];
    const texts = source.flatMap((x) => x.pages.map((p) => p.text));
    const made = suggestQuestions(texts);
    if (!made.length) {
      this.say('There is not enough story text to suggest questions. Add them with + Add question.');
      return;
    }
    this.patch({ activities: [...l.activities, ...made] });
    this.say(`${made.length} questions suggested. Check each one, then tap “Looks right”.`, true);
    setTimeout(() => this.jumpTo({ target: `act-${made[0].id}` }), 120);
  }

  /** Shrinks large pictures again (recordings are already small: about 16 kbps). */
  private async makeLighter(event?: Event): Promise<void> {
    const before = this.bytes();
    // One Undo step for all the pictures; the bigger ones are kept until the editor closes.
    await this.inOneStep(async () => {
      await this.processing.run({
        title: 'Making the lesson lighter',
        detail: 'Shrinking the pictures',
        from: event,
        run: async () => {
          /** A large picture made smaller, or null when there is nothing to gain. */
          const smaller = async (x: { pictureId?: string; pictureBytes?: number }) => {
            if (!x.pictureId || (x.pictureBytes ?? 0) < 60_000) return null;
            const blob = await media.get(x.pictureId);
            if (!blob) return null;
            const small = await shrinkPicture(new File([blob], 'picture', { type: blob.type || 'image/jpeg' }), 560, 0.6);
            if (small.size >= blob.size * 0.9) return null;
            const id = uid('img');
            await media.put(id, small);
            return { pictureId: id, pictureBytes: small.size };
          };
          const { pages, activities } = this.lesson()!;
          for (const [i, p] of pages.entries()) {
            const to = await smaller(p);
            if (!to) continue;
            this.patchPage(i, to);
            void this.trash.drop(p.pictureId);
          }
          // The pictures of "Tap the picture" questions: their places are in percent, so they still fit.
          for (const [i, a] of activities.entries()) {
            const to = await smaller(a);
            if (!to) continue;
            this.patchActivity(i, to);
            void this.trash.drop(a.pictureId);
          }
        },
        done: () => ({ title: `${formatBytes(before)} → ${formatBytes(this.bytes())}`, detail: 'Pictures shrunk. Recordings are already compressed when you record.' }),
      });
    });
  }

  /** The labelled computer voice for one page (only where the administrator allows it). */
  async computerVoice(e: { issue: Issue }, event?: Event): Promise<void> {
    await this.speakPages([e.issue.index ?? 0], event);
  }

  async computerVoiceAll(event?: Event): Promise<void> {
    await this.speakPages(this.unvoicedPages(), event);
  }

  /** Reading pages with words and no recording yet, by their place in the lesson. */
  readonly unvoicedPages = computed(() => (this.lesson()?.pages ?? []).map((p, i) => (needsVoice(p) && !p.audioId && p.text.trim() ? i : -1)).filter((i) => i >= 0));

  /** The computer voice picked on the Voice tab; until then the one used last, in the lesson's language. */
  private readonly chosenVoice = signal<VoiceKey | null>(null);
  readonly voiceKey = computed<VoiceKey>(() => this.chosenVoice() ?? savedVoice(this.lesson()?.language));
  readonly voiceLabel = voiceLabel;

  /** "Read this Page": asks first when the page has the teacher's own recording, which the computer voice replaces. */
  private async speakCurrent(event?: Event): Promise<void> {
    const p = this.current();
    if (!p) return;
    if (p.audioId && p.voice !== 'computer') {
      const ok = await this.confirm.ask({
        title: 'Replace your recording with the computer voice?',
        detail: 'This page already has your own voice. Right after, Undo (Ctrl+Z) can bring it back.',
        action: 'Use the computer voice',
      });
      if (!ok) return;
    }
    await this.speakPages([this.curIndex()], event);
  }

  private async speakPages(indexes: number[], event?: Event): Promise<void> {
    const pages = this.lesson()!.pages;
    const todo = indexes.filter((i) => pages[i]?.text.trim());
    if (!todo.length) {
      this.say('A page needs words before the computer voice can read it.');
      return;
    }
    await this.inOneStep(async () => {
      await this.processing.run({
        title: 'Making the computer voice',
        detail: `${plural(todo.length, 'page')} · labelled “Computer voice” until you record your own`,
        from: event,
        run: async () => {
          for (const i of todo) {
            const before = this.lesson()!.pages[i];
            const rec = await this.data.computerVoice(before.text, this.voiceKey());
            this.patchPage(i, { ...rec, timings: undefined });
            void this.trash.drop(before.audioId);
          }
        },
        done: { title: 'Computer voice added', detail: 'Record your own voice any time: it replaces the computer voice.' },
      });
    });
  }

  // ---------- Editing ----------

  /**
   * The subject world. In a unit it changes every lesson of the unit, so a story stays in one world.
   * It only changes where the lesson is shown, so a published lesson stays published.
   */
  setSubject(key: string): void {
    const current = this.lesson();
    if (!current || !isSubject(key)) return;
    this.lesson.set({ ...current, subject: key as SubjectKey });
    const inUnit = !!current.unitId && !!this.unit();
    if (inUnit) this.data.setUnitSubject(current.unitId!, key as SubjectKey);
    this.flush();
    const world = subjectOf(key);
    // A quick save: the loader only shows if the server takes a moment.
    void this.processing.run({
      title: `Moving to the ${world.childEn} world`,
      detail: inUnit ? `All ${plural(this.path().length, 'lesson')} in this unit` : current.title || 'This lesson',
      quick: true,
      run: () => this.data.flush(),
      done: { title: `Now in the ${world.childEn} world`, detail: world.world },
    });
  }

  patch(changes: Partial<Lesson>): void {
    const current = this.lesson();
    if (!current) return;
    this.remember(current);
    // Editing a published lesson starts a new draft version; families keep the published one until you publish again.
    this.lesson.set({ ...current, ...changes, status: 'draft' });
    this.scheduleSave();
  }

  /** A page built from blocks: its plain text follows the blocks (for the checks and the computer voice). */
  /** A Sing-Along Page's song changed: its text becomes the song as it is sung (the timing goes if the words changed). */
  patchSong(index: number, song: Song): void {
    this.patchPage(index, { song, text: songText(song) });
  }

  patchBlocks(index: number, blocks: Block[]): void {
    this.patchPage(index, { blocks, text: blocksText(blocks) });
  }

  patchPage(index: number, changes: Partial<LessonPage>): void {
    const pages = this.lesson()!.pages.map((p, i) => {
      if (i !== index) return p;
      const next = { ...p, ...changes };
      // The word timing belongs to the words: when the number of words changes, it has to be made again.
      if (next.timings && changes.text !== undefined && changes.text.split(/\s+/).filter(Boolean).length !== next.timings.length) delete next.timings;
      return next;
    });
    this.patch({ pages });
  }

  movePage(index: number, delta: -1 | 1): void {
    const pages = [...this.lesson()!.pages];
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    [pages[index], pages[target]] = [pages[target], pages[index]];
    this.patch({ pages });
  }

  /** A page with something on it asks first; an empty one goes at once. Either way, Undo can bring it back. */
  async removePage(index: number): Promise<void> {
    const page = this.lesson()?.pages[index];
    if (!page) return;
    if (pageHasContent(page)) {
      const has = [page.blocks?.length ? 'content' : page.text.trim() ? 'words' : '', page.pictureId ? 'picture' : '', page.audioId ? 'recording' : ''].filter(Boolean);
      const ok = await this.confirm.ask({
        title: `Delete page ${index + 1}?`,
        detail: `The ${this.kindName(page)} is removed${has.length ? ' with its ' + andList(has) : ''}. Right after, Undo (Ctrl+Z) can bring it back.`,
        action: 'Delete page',
      });
      if (!ok) return;
    }
    const cur = this.lesson()!;
    const at = cur.pages.findIndex((p) => p.id === page.id);
    if (at < 0) return;
    const pages = cur.pages.filter((p) => p.id !== page.id);
    this.patch({ pages });
    for (const id of pageMediaIds(page)) void this.trash.drop(id);
    // The page that took its place (or the one before it) opens in the middle.
    this.select(pages[Math.min(at, pages.length - 1)]?.id ?? null);
    this.say(`Page ${at + 1} deleted.`, true);
  }

  onRecorded(index: number, rec: Recording): void {
    // The teacher's own voice replaces a computer voice; a new recording needs its word timing made again.
    this.patchPage(index, { ...rec, voice: undefined, narrator: undefined, timings: undefined });
  }

  /** The recorder asked first and keeps the file for Undo. */
  onRecordingRemoved(index: number): void {
    this.patchPage(index, { audioId: undefined, audioBytes: undefined, audioSeconds: undefined, voice: undefined, narrator: undefined, timings: undefined });
    this.say('Recording deleted.', true);
  }

  /** A block editor removed something (it asked first when it had content). */
  onBlockRemoved(message: string): void {
    this.say(message, true);
  }

  // ---------- Word timing (batch G) ----------
  /** The page whose word timing pop-up is open. */
  readonly timingFor = signal<number | null>(null);

  /** The word timing, with the new recording when one was made with it (it replaces the old one). */
  onTimingSaved(index: number, e: { timings: number[]; recording?: Recording }): void {
    this.patchPage(index, e.recording ? { ...e.recording, voice: undefined, narrator: undefined, timings: e.timings } : { timings: e.timings });
  }

  /** Picture Reading: the page needs the picture the child looks at. */
  readsPicture(p: LessonPage): boolean {
    return !!p.blocks?.some((b) => b.type === 'set' && b.kind === 'picture');
  }

  async onPicture(index: number, event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    (event.target as HTMLInputElement).value = '';
    if (!file) return;
    this.pictureError.set('');
    // A quick save: the loader only shows if shrinking or storing the picture takes a moment.
    const r = await this.processing.run({
      title: 'Adding the picture',
      detail: `Page ${index + 1} · ${file.name}`,
      from: (event.target as HTMLElement).closest('label'),
      quick: true,
      errors: 'inline',
      run: async () => {
        const blob = await shrinkPicture(file);
        const id = uid('img');
        await media.put(id, blob);
        const old = this.lesson()!.pages[index].pictureId;
        this.patchPage(index, { pictureId: id, pictureBytes: blob.size });
        // The picture it replaces is kept until the editor closes, so Undo can bring it back.
        void this.trash.drop(old);
      },
      errorText: (err) =>
        err instanceof ApiError ? `The picture was not saved. ${err.message}` : 'That file could not be used as a picture. Try a JPG or PNG.',
    });
    if (!r.ok) this.pictureError.set(r.error);
  }

  /** A small edit: no question first, Undo right after. */
  removePicture(index: number): void {
    const id = this.lesson()!.pages[index].pictureId;
    this.patchPage(index, { pictureId: undefined, pictureBytes: undefined, pictureLook: undefined });
    void this.trash.drop(id);
    this.say('Picture removed.', true);
  }

  // ---------- The photo's size and shape on the child's phone ----------
  readonly pictureSizes = PICTURE_SIZES;
  readonly pictureShapes = PICTURE_SHAPES;

  setLook(index: number, change: { size?: string; shape?: string }): void {
    this.patchPage(index, { pictureLook: withLook(this.lesson()!.pages[index].pictureLook, change) });
  }

  /** "Turn": the photo a quarter to the right, for one taken sideways. */
  async turnPagePicture(index: number, event: Event): Promise<void> {
    this.pictureError.set('');
    const old = this.lesson()!.pages[index].pictureId;
    if (!old) return;
    const r = await this.processing.run({
      title: 'Turning the picture',
      detail: `Page ${index + 1}`,
      from: event.currentTarget as HTMLElement,
      quick: true,
      errors: 'inline',
      run: async () => {
        const blob = await media.get(old);
        if (!blob) throw new Error('The picture is not here');
        const turned = await turnPicture(blob);
        const id = uid('img');
        await media.put(id, turned);
        const at = this.lesson()!.pages.findIndex((p) => p.pictureId === old);
        if (at < 0) return;
        this.patchPage(at, { pictureId: id, pictureBytes: turned.size });
        void this.trash.drop(old);
      },
      errorText: (err) => (err instanceof ApiError ? `The picture was not turned. ${err.message}` : 'The picture could not be turned. Try again.'),
    });
    if (!r.ok) this.pictureError.set(r.error);
  }

  // ---------- Pictures and sounds on the choices of a question ----------
  readonly choiceMediaOf = choiceMediaOf;
  /** The choice whose sound is about to be recorded ("question id:choice"). */
  readonly soundOpen = signal('');
  /** A choice's picture could not be used: which question, and why. */
  readonly choiceError = signal<{ id: string; text: string } | null>(null);

  private setChoiceMedia(id: string, choice: number, change: ChoiceMedia): void {
    const index = this.lesson()!.activities.findIndex((a) => a.id === id);
    if (index < 0) return;
    const a = this.lesson()!.activities[index];
    const before = choiceMediaOf(a, choice);
    this.patchActivity(index, { choiceMedia: withChoiceMedia(a, choice, change), auto: false });
    // What it replaces is kept until the editor closes, so Undo can bring it back.
    if ('pictureId' in change) void this.trash.drop(before.pictureId);
    if ('audioId' in change && change.audioId === undefined) void this.trash.drop(before.audioId);
  }

  async onChoicePicture(id: string, choice: number, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.choiceError.set(null);
    const r = await this.processing.run({
      title: 'Adding the picture',
      detail: `Choice ${this.letters[choice]} · ${file.name}`,
      from: input.closest('label'),
      quick: true,
      errors: 'inline',
      run: async () => {
        // Small on the phone (half a screen at most), so small in the lesson too.
        const blob = await shrinkPicture(file, 320);
        const pic = uid('img');
        await media.put(pic, blob);
        this.setChoiceMedia(id, choice, { pictureId: pic, pictureBytes: blob.size });
      },
      errorText: (err) => (err instanceof ApiError ? `The picture was not saved. ${err.message}` : 'That file could not be used as a picture. Try a JPG or PNG.'),
    });
    if (!r.ok) this.choiceError.set({ id, text: r.error });
  }

  /** The picture of a "Tap the picture" question. Its places are marked again: they belong to the old picture. */
  async onQuestionPicture(id: string, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.choiceError.set(null);
    const r = await this.processing.run({
      title: 'Adding the picture',
      detail: file.name,
      from: input.closest('label'),
      quick: true,
      errors: 'inline',
      run: async () => {
        const blob = await shrinkPicture(file);
        const size = await createImageBitmap(blob);
        const ratio = Math.min(10, Math.max(0.1, size.width / size.height));
        size.close();
        const pic = uid('img');
        await media.put(pic, blob);
        this.setQuestionPicture(id, { pictureId: pic, pictureBytes: blob.size, pictureRatio: Math.round(ratio * 1000) / 1000, spots: [] });
      },
      errorText: (err) => (err instanceof ApiError ? `The picture was not saved. ${err.message}` : 'That file could not be used as a picture. Try a JPG or PNG.'),
    });
    if (!r.ok) this.choiceError.set({ id, text: r.error });
  }

  removeQuestionPicture(id: string): void {
    this.setQuestionPicture(id, { pictureId: undefined, pictureBytes: undefined, pictureRatio: undefined, spots: [] });
    this.say('Picture removed.', true);
  }

  private setQuestionPicture(id: string, change: Partial<Activity>): void {
    const index = this.lesson()!.activities.findIndex((x) => x.id === id);
    if (index < 0) return;
    const before = this.lesson()!.activities[index].pictureId;
    this.patchActivity(index, change);
    void this.trash.drop(before);
  }

  removeChoicePicture(id: string, choice: number): void {
    this.setChoiceMedia(id, choice, { pictureId: undefined, pictureBytes: undefined });
    this.say(`Picture of choice ${this.letters[choice]} removed.`, true);
  }

  onChoiceRecorded(id: string, choice: number, rec: Recording): void {
    this.setChoiceMedia(id, choice, rec);
    this.soundOpen.set('');
  }

  onChoiceRecordingRemoved(id: string, choice: number): void {
    this.setChoiceMedia(id, choice, { audioId: undefined, audioBytes: undefined, audioSeconds: undefined });
    this.say('Recording deleted.', true);
  }

  addActivity(): void {
    const activity: Activity = { id: uid('act'), prompt: '', choices: ['', '', ''], answer: 0 };
    this.patch({ activities: [...this.lesson()!.activities, activity] });
    this.land(activity.id);
  }

  addChoice(index: number): void {
    const a = this.lesson()!.activities[index];
    if (a.choices.length >= MAX_CHOICES) return;
    this.patchActivity(index, { choices: [...a.choices, ''], ...(a.choiceMedia ? { choiceMedia: [...a.choiceMedia, {}] } : {}) });
  }

  removeChoice(index: number, choice: number): void {
    const a = this.lesson()!.activities[index];
    if (a.choices.length <= MIN_CHOICES) return;
    const answer = choice === a.answer ? 0 : choice < a.answer ? a.answer - 1 : a.answer;
    const gone = choiceMediaOf(a, choice);
    this.patchActivity(index, { choices: a.choices.filter((_, i) => i !== choice), answer, choiceMedia: withoutChoice(a, choice) });
    this.soundOpen.set('');
    for (const id of [gone.pictureId, gone.audioId]) void this.trash.drop(id);
    this.say(`Choice ${this.letters[choice]} removed.`, true);
  }

  onQuestionRecorded(index: number, rec: Recording): void {
    this.patchActivity(index, rec);
  }

  onQuestionRecordingRemoved(index: number): void {
    this.patchActivity(index, { audioId: undefined, audioBytes: undefined, audioSeconds: undefined });
    this.say('Recording deleted.', true);
  }

  moveActivity(index: number, delta: -1 | 1): void {
    const list = [...this.lesson()!.activities];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.patch({ activities: list });
  }

  addReviewWord(): void {
    const word = this.newWord().trim().toLowerCase();
    const words = this.lesson()!.reviewWords ?? [];
    this.newWord.set('');
    if (!word || words.includes(word) || words.length >= 8) return;
    this.patch({ reviewWords: [...words, word] });
  }

  removeReviewWord(word: string): void {
    this.patch({ reviewWords: (this.lesson()!.reviewWords ?? []).filter((w) => w !== word) });
    this.say(`“${word}” removed from the review words.`, true);
  }

  patchActivity(index: number, changes: Partial<Activity>): void {
    this.patch({ activities: this.lesson()!.activities.map((a, i) => (i === index ? { ...a, ...changes } : a)) });
  }

  /**
   * Changes how the child answers. Choices keep their words; true or false gets the two words in the lesson's
   * language; matching starts from the choices as right-hand items; an answer board keeps the words it can use
   * (core/boards.ts). Undo brings back what was there.
   */
  setActivityKind(index: number, kind: ActivityKind): void {
    const a = this.lesson()!.activities[index];
    if ((a.kind ?? 'choice') === kind) return;
    // Only choices can be pictures or sounds, and only "Tap the picture" has one of its own (Undo brings them back).
    const files = [...choiceMediaIds([a]), a.pictureId];
    const board = boardKind(kind);
    // These have no words of the teacher's own to take along.
    const bare = ['truefalse', 'hotspot', 'slider'].includes(a.kind ?? '');
    if (board) {
      this.patchActivity(index, startBoard(board.key, a));
    } else if (kind === 'truefalse') {
      this.patchActivity(index, { ...NO_PARTS, kind, choices: trueFalseWords(this.lesson()!.language), answer: 0, pairs: undefined, choiceMedia: undefined });
    } else if (kind === 'match') {
      const pairs: MatchPair[] = a.pairs?.length
        ? a.pairs
        : Array.from({ length: Math.max(MIN_PAIRS, Math.min(MAX_PAIRS, bare ? 3 : a.choices.length)) }, (_, j) => ({
            left: '',
            right: bare ? '' : (a.choices[j] ?? ''),
          }));
      this.patchActivity(index, { ...NO_PARTS, kind, pairs, choices: pairs.map((p) => p.right), answer: 0, choiceMedia: undefined });
    } else {
      const choices = bare ? [] : (a.kind === 'match' ? (a.pairs ?? []).map((p) => p.right) : a.choices).slice(0, MAX_CHOICES);
      this.patchActivity(index, { ...NO_PARTS, kind: undefined, pairs: undefined, choices: choices.length >= MIN_CHOICES ? choices : ['', '', ''], answer: 0 });
    }
    for (const id of files) void this.trash.drop(id);
    this.say(`Question ${index + 1} is now ${board ? `“${board.label}”` : kind === 'truefalse' ? 'true or false' : kind === 'match' ? 'matching' : 'choices'}.`, true);
  }

  setPair(index: number, pair: number, side: 'left' | 'right', value: string): void {
    const a = this.lesson()!.activities[index];
    const pairs = (a.pairs ?? []).map((p, j) => (j === pair ? { ...p, [side]: value } : p));
    this.patchActivity(index, { pairs, choices: pairs.map((p) => p.right) });
  }

  addPair(index: number): void {
    const a = this.lesson()!.activities[index];
    if ((a.pairs ?? []).length >= MAX_PAIRS) return;
    const pairs = [...(a.pairs ?? []), { left: '', right: '' }];
    this.patchActivity(index, { pairs, choices: pairs.map((p) => p.right) });
  }

  removePair(index: number, pair: number): void {
    const a = this.lesson()!.activities[index];
    if ((a.pairs ?? []).length <= MIN_PAIRS) return;
    const pairs = (a.pairs ?? []).filter((_, j) => j !== pair);
    this.patchActivity(index, { pairs, choices: pairs.map((p) => p.right) });
    this.say(`Pair ${pair + 1} removed.`, true);
  }

  setChoice(index: number, choice: number, value: string): void {
    const a = this.lesson()!.activities[index];
    this.patchActivity(index, { choices: a.choices.map((c, i) => (i === choice ? value : c)) });
  }

  /** A question with something in it asks first; an empty one goes at once. Either way, Undo can bring it back. */
  async removeActivity(index: number): Promise<void> {
    const a = this.lesson()?.activities[index];
    if (!a) return;
    if (a.prompt.trim() || a.audioId || a.choices.some((_, i) => choiceFilled(a, i))) {
      const ok = await this.confirm.ask({
        title: `Remove question ${index + 1}?`,
        detail: `The question${a.prompt.trim() ? ' “' + snip(a.prompt) + '”' : ''} is removed with its choices${a.audioId ? ' and recording' : ''}. Right after, Undo (Ctrl+Z) can bring it back.`,
        action: 'Remove question',
      });
      if (!ok) return;
    }
    const cur = this.lesson()!;
    const at = cur.activities.findIndex((x) => x.id === a.id);
    if (at < 0) return;
    this.patch({ activities: cur.activities.filter((x) => x.id !== a.id) });
    for (const id of [a.audioId, a.pictureId, ...choiceMediaIds([a])]) void this.trash.drop(id);
    this.say(`Question ${at + 1} removed.`, true);
  }

  /** Published, but its class was removed. */
  readonly noClass = noClass;
  /** "Published · v2", "Unpublished", "Draft of v3" (the phones keep version 2 meanwhile) or "Draft". */
  readonly stateText = computed(() => {
    const l = this.lesson();
    if (l?.status === 'published') return `Published · v${l.version}`;
    return l?.unpublishedAt ? 'Unpublished' : l?.publishedAt ? `Draft of v${l.version + 1}` : 'Draft';
  });

  /** The classes this teacher can send to (their own; administrators can choose any). */
  readonly sendable = computed(() => this.data.classes().filter((c) => c.canSend));
  readonly classNames = computed(() => {
    const ids = this.lesson()?.classIds ?? [];
    return this.data
      .classes()
      .filter((c) => ids.includes(c.id))
      .map((c) => c.name)
      .join(', ');
  });

  /** Who gets the lesson, and its day: a draft's place, kept at once. It is not part of the editing, so Undo leaves it. */
  place(to: Partial<Pick<Lesson, 'classIds' | 'day'>>): void {
    this.lesson.set({ ...this.lesson()!, ...to, status: 'draft' });
    this.scheduleSave();
  }

  /** It was sent to other classes or unpublished, as it is: the editor takes over where it goes now. */
  takePlace(): void {
    const s = this.data.lesson(this.lesson()!.id);
    if (s) this.lesson.update((l) => l && { ...l, status: s.status, unpublishedAt: s.unpublishedAt, classIds: s.classIds, day: s.day, skippedChecks: s.skippedChecks });
  }

  /** The lengths a teacher can choose: 5 to 45 minutes (AHA's day on the phone is 20 to 45). */
  readonly lengths = computed(() => [...new Set([5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 35, 40, 45, this.lesson()?.minutes ?? 10])].sort((a, b) => a - b));
  /** The part timers add up to more than the length the teacher chose: that is what counts for the day. */
  readonly timersLonger = computed(() => {
    const l = this.lesson();
    const n = l ? lessonMinutes(l) : 0;
    return l && n > l.minutes ? n : 0;
  });

  /** The reading level is a label on the lesson; who gets it is decided by class. */
  setLevel(level: Level): void {
    this.patch({ level, assignedLevels: [level] });
  }

  // ---------- Save and publish ----------

  /**
   * The classes and the day, in one pop-up; a lesson sent for the first time starts on today. A published lesson is sent
   * to other classes as it is, without becoming a draft of the next version.
   */
  openClasses(): void {
    const l = this.lesson();
    if (!l) return;
    if (l.status === 'published') return this.sendOpen.set(true);
    this.publishDay.set(dayToOffer(l));
    this.classesOpen.set(true);
  }

  /** A day chosen in "Send to classes" is kept on the lesson at once. */
  setDay(day: string): void {
    this.publishDay.set(day);
    this.place({ day });
  }

  /** Publish asks first: which classes get the lesson, the day it is for, and what is left for later. */
  askPublish(): void {
    const l = this.lesson();
    if (!l || this.requiredMissing() || this.publishState() === 'published') return;
    this.publishDay.set(dayToOffer(l));
    this.publishOpen.set(true);
  }

  readonly publishTitle = computed(() => {
    const l = this.lesson();
    if (this.skipList().length) return 'Publish anyway?';
    return l?.publishedAt ? `Publish version ${(l.version ?? 1) + 1}?` : 'Publish this lesson?';
  });
  readonly publishLead = computed(() => {
    const l = this.lesson();
    const n = (l?.classIds ?? []).length;
    return (
      `“${l?.title || 'Untitled lesson'}” goes to the family phones of the children in ${n === 1 ? 'this class' : 'these classes'} at their next check-in.` +
      (l && onPhones(l) ? ' It takes the place of the version they have now.' : '') +
      (this.skipList().some((s) => s.key !== 'day') ? ' When you finish the rest, publish again and they get the new version.' : '')
    );
  });
  readonly publishAction = computed(() => {
    const n = (this.lesson()?.classIds ?? []).length;
    return this.skipList().length ? 'Publish anyway' : `Publish to ${n} ${n === 1 ? 'class' : 'classes'}`;
  });

  /**
   * Publishing behind the loader: checked, packed, saved, then sent to the chosen classes, for the day in the pop-up.
   * What is left for later ("Publish anyway") goes with it; never a required part (the server refuses those too).
   */
  async publish(event?: Event): Promise<void> {
    if (!this.publishOpen() || this.requiredMissing()) return;
    const skipped: CheckKey[] = this.skipList().map((s) => s.key);
    this.publishOpen.set(false);
    if (this.lesson()!.day !== this.publishDay()) this.place({ day: this.publishDay() });
    this.flush();
    const l = this.lesson()!;
    let published: Lesson | undefined;
    await this.processing.run({
      title: skipped.length ? 'Publishing the lesson anyway' : 'Publishing the lesson',
      detail: l.title,
      from: event,
      steps: [
        {
          label: 'Checking the lesson',
          detail: skipped.length ? `${plural(skipped.length, 'check')} left for later` : `All ${plural(this.checks().length, 'check')} passed`,
        },
        { label: 'Packing pages, pictures and your voice', detail: `${formatBytes(this.bytes())} of ${formatBytes(PACK_LIMIT_BYTES)} · ${plural(l.pages.length, 'page')}` },
        {
          label: apiMode ? 'Saving to the Pocket Lessons server' : 'Saving in this browser',
          run: () => {
            if (!published) {
              published = this.data.publish(this.lesson()!, skipped);
              this.lesson.set(structuredClone(published));
            }
            return this.data.flush();
          },
        },
        { label: 'Sending to classes', detail: this.classNames() },
      ],
      done: () => ({
        title: `Published version ${published?.version ?? 1}${skipped.length ? ' · some parts left for later' : ''}`,
        detail: `Children in ${this.classNames() || 'the chosen classes'} get it on their family phones at the next check-in.`,
      }),
    });
  }

  /** Publishes every part of the unit that has nothing needed missing, in order, leaving the rest for later. */
  async publishUnit(event?: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: 'Publish the whole unit?',
      detail: `Every part of “${this.unit()?.title ?? 'this unit'}” that has nothing needed missing goes to the family phones at their next check-in, in order. Parts still missing something needed stay as drafts.`,
      action: 'Publish the unit',
      tone: 'go',
    });
    if (!ok) return;
    this.flush();
    const cur = this.lesson()!;
    const parts = this.path().map((x) => (x.id === cur.id ? cur : x));
    const done: string[] = [];
    const notDone: string[] = [];
    let ran = false;
    await this.processing.run({
      title: 'Publishing the whole unit',
      detail: this.unit()?.title ?? '',
      from: event,
      steps: [
        {
          label: 'Checking and publishing each part',
          run: () => {
            if (ran) return;
            ran = true;
            parts.forEach((x, i) => {
              const label = x.kind === 'checkpoint' ? 'Checkpoint' : `Part ${i + 1}`;
              if (x.status === 'published') return void done.push(label);
              const bytes = this.data.packBytes(x);
              const needed = lessonIssues(x, bytes, this.sendable().length > 0).filter((p) => p.required);
              if (needed.length) return void notDone.push(`${label} (${needed[0].what.toLowerCase()})`);
              const published = this.data.publish(x, failingChecks(x, bytes, this.data.dayMinutes(x)));
              if (x.id === cur.id) this.lesson.set(structuredClone(published));
              done.push(label);
            });
          },
        },
        { label: apiMode ? 'Saving to the Pocket Lessons server' : 'Saving in this browser', run: () => this.data.flush() },
      ],
      done: () => ({
        title: `${done.length} of ${parts.length} parts published`,
        detail: notDone.length ? `Not yet: ${notDone.join(', ')}.` : 'Every part of the unit is published.',
      }),
    });
  }

  async deleteLesson(event?: Event): Promise<void> {
    const l = this.lesson();
    if (!l) return;
    const name = l.title || 'Untitled lesson';
    const live = onPhones(l);
    const ok = await this.confirm.ask({
      title: 'Move this lesson to the Trash?',
      detail:
        `“${name}”${live ? ' leaves the family phones at their next check-in.' : ''} You can restore it from the Trash on the Lessons page ` +
        `for ${TRASH_DAYS} days; after that it is deleted for good.`,
      action: 'Move to Trash',
    });
    if (!ok) return;
    this.saveFirst();
    this.data.trashLesson(l.id);
    // The Lessons page says where it went, with Undo.
    void this.router.navigate(['/app/lessons'], { state: { trashed: { kind: 'lesson', id: l.id, title: name } } });
  }

  /** Saved first, so the Trash, the Archive or a copy has the lesson exactly as it is now. */
  private saveFirst(): void {
    if (!this.saveTimer && this.persisted) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    this.data.saveLesson(this.lesson()!);
    this.saved.set('saved');
    this.persisted = true;
  }

  // ---------- Unpublish, Archive and Make a copy (shared/lesson-actions.ts) ----------
  private readonly actions = inject(LessonActions);

  async unpublish(event?: Event): Promise<void> {
    const from = sourceElement(event) ?? undefined;
    this.saveFirst();
    if (await this.actions.unpublish({ kind: 'lesson', id: this.lesson()!.id }, from)) this.takePlace();
  }

  async archive(event?: Event): Promise<void> {
    const from = sourceElement(event) ?? undefined;
    this.saveFirst();
    if (await this.actions.archive({ kind: 'lesson', id: this.lesson()!.id }, from)) void this.router.navigate(['/app/lessons']);
  }

  /** The copy opens here, ready to change. */
  async makeCopy(event?: Event): Promise<void> {
    this.saveFirst();
    const copy = await this.actions.copy({ kind: 'lesson', id: this.lesson()!.id }, event);
    if (copy) void this.router.navigate(['/edit', copy.id]);
  }

  /** The lesson asked for is in the Archive: the editor offers to bring it back. */
  readonly inArchive = computed(() => (this.notFound() ? this.data.archivedLessons().find((l) => l.id === this.id()) : undefined));

  /** A part of an archived story unit comes back with its unit. */
  async bringBackHere(event: Event): Promise<void> {
    const l = this.inArchive();
    if (!l) return;
    const unit = this.data.archivedUnits().find((u) => u.id === l.unitId);
    const done = unit
      ? await this.actions.bringBack({ kind: 'unit', id: unit.id }, unit.title, event)
      : await this.actions.bringBack({ kind: 'lesson', id: l.id }, l.title || 'Untitled lesson', event);
    if (done) this.openSaved(l.id);
  }

  /** The lesson asked for is in the Trash: the editor offers to bring it back. */
  readonly inTrash = computed(() => (this.notFound() ? this.data.trashedLesson(this.id()) : undefined));
  readonly trashDaysLeft = computed(() => {
    const t = this.inTrash();
    return t?.trashedAt ? trashDaysLeft(t.trashedAt) : 0;
  });

  /** Restore from the editor: the lesson (or its whole unit) comes back, and opens here. */
  restoreHere(): void {
    const t = this.inTrash();
    if (!t) return;
    if (t.unitId && this.data.trashedUnits().some((u) => u.id === t.unitId)) this.data.restoreUnit(t.unitId);
    else this.data.restoreLesson(t.id);
    this.openSaved(t.id);
  }

  private openSaved(id: string): void {
    const found = this.data.lesson(id);
    this.lesson.set(found ? structuredClone(found) : null);
    this.persisted = !!found;
    this.notFound.set(!found);
  }

  private scheduleSave(): void {
    this.saved.set('saving');
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 500);
  }

  private flush(): void {
    this.saveTimer = undefined;
    const l = this.lesson();
    if (!l) return;
    this.data.saveLesson(l);
    this.saved.set('saved');
    if (!this.persisted) {
      this.persisted = true;
      void this.router.navigate(['/edit', l.id], { replaceUrl: true });
    }
  }
}

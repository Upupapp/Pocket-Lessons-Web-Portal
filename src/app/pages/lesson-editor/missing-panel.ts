import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { CHECK_LABELS, CheckKey, Issue } from '../../core/lesson-checks';

/** One lesson of a story unit, for the "Whole unit" tab. */
export interface UnitRow {
  id: string;
  title: string;
  label: string;
  published: boolean;
  current: boolean;
  issues: Issue[];
}

/** Where the lesson stands: everything done, can be published anyway, or something needed is still missing. */
export type PublishState = 'ready' | 'anyway' | 'blocked' | 'published';

/**
 * The lesson editor's "What's missing" list, opened from the button beside the ribbon's tabs.
 * It shows in the middle of the page over a dimmed background (a modal dialog in the browser's top layer) and lists
 * each missing part: "Show me" closes the list and goes to the exact part, "Fix it" fixes what can be fixed in one
 * tap, and a part with no recording can be published without sound. The list ends with Publish, or Publish anyway when
 * only parts that can be finished later remain; the publish window asks for the story source and the classes itself.
 * Esc, the ✕ or a click on the dimmed page closes it.
 */
@Component({
  selector: 'pl-missing-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dlg class="mp" aria-labelledby="mp-title" (close)="closed()" (pointerdown)="pressed($event)" (click)="backdrop($event)">
      <section class="panel">
        <header class="head">
          <span class="head-icon" [class.need]="requiredCount() > 0" [class.clear]="!issues().length" aria-hidden="true">
            @if (issues().length) {
              <svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 6h10M5 11h10M5 16h6M18.5 13v3.5M18.5 19.5h.01" /></svg>
            } @else {
              <svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            }
          </span>
          <div class="head-text">
            <h2 id="mp-title">{{ issues().length ? 'What’s missing' : 'Nothing is missing' }}</h2>
            <p class="sub">
              @if (issues().length) {
                {{ requiredCount() ? requiredCount() + ' needed before publishing · ' : '' }}{{ laterCount() }} can be finished later
              } @else {
                This lesson is complete.
              }
            </p>
          </div>
          <button type="button" class="x" (click)="toggle(false)" aria-label="Close the list">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        @if (unit().length) {
          <div class="tabs" role="tablist">
            <button type="button" role="tab" [attr.aria-selected]="tab() === 'lesson'" [class.on]="tab() === 'lesson'" (click)="tab.set('lesson')">This lesson</button>
            <button type="button" role="tab" [attr.aria-selected]="tab() === 'unit'" [class.on]="tab() === 'unit'" (click)="tab.set('unit')">Whole unit</button>
          </div>
        }

        <div class="body">
          @if (undoText()) {
            <div class="undo" role="status">
              <span>{{ undoText() }}</span>
              @if (canUndo()) { <button type="button" class="link" (click)="undo.emit()">Undo</button> }
            </div>
          }

          @if (tab() === 'lesson') {
            @for (g of groups(); track g.required) {
              <h3 class="group" [class.need]="g.required">{{ g.required ? 'Needed before publishing' : 'Can be finished later' }}</h3>
              @for (c of g.checks; track c.key) {
                <div class="check">
                  <div class="check-head">
                    <strong>{{ c.label }}</strong>
                    <span class="count" [class.need]="g.required">{{ c.items.length }}</span>
                  </div>
                  @if (c.key === 'voice') {
                    <div class="group-actions">
                      @if (reading(c.items); as r) {
                        <button type="button" class="btn btn-primary btn-sm" (click)="doFix(r.first)">Record all reading pages ({{ r.count }})</button>
                      }
                      <button type="button" class="btn btn-ghost btn-sm" (click)="noSound.emit(idsOf(c.items))">{{ c.items.length > 1 ? 'Publish all ' + c.items.length + ' without sound' : 'Publish it without sound' }}</button>
                      @if (computerVoice()) {
                        <button type="button" class="btn btn-ghost btn-sm" (click)="fixAll.emit('computer-voice')">Computer voice for now</button>
                      } @else {
                      <!-- Not turned on for this center: shown so teachers know of it, but it cannot be used. -->
                      <button type="button" class="btn btn-ghost btn-sm soon" disabled aria-describedby="mp-cv-soon">
                        Computer voice <span class="soon-tag">Coming soon</span>
                      </button>
                      }
                    </div>
                    <p class="soon-note">Without a recording the lesson can still be published: the child sees a short note there and reads the words.</p>
                    @if (!computerVoice()) {
                    <p class="soon-note" id="mp-cv-soon">
                      Coming soon: a computer voice that reads your pages aloud, word by word, so you can test the lesson before you record. For now, record your own voice.
                    </p>
                    }
                  }
                  <ul>
                    @for (i of c.items; track i.id) {
                      <li>
                        <span class="where"><strong>{{ i.where }}</strong><em>{{ i.what }}</em></span>
                        <span class="acts">
                          <button type="button" class="btn btn-ghost btn-xs" (click)="go(i)">Show me</button>
                          @if (i.silent && c.items.length > 1) {
                            <button type="button" class="btn btn-soft btn-xs" [attr.aria-label]="'Publish ' + i.where + ' without sound'" (click)="noSound.emit([i.silent])">Without sound</button>
                          }
                          @if (fixLabel(i); as f) {
                            <button type="button" class="btn btn-soft btn-xs" [disabled]="f.disabled" (click)="doFix(i)">{{ f.text }}</button>
                          }
                        </span>
                      </li>
                    }
                  </ul>
                </div>
              }
            } @empty {
              <p class="done"><span aria-hidden="true">✓</span> Every check has passed.</p>
            }
          } @else {
            @for (r of unit(); track r.id) {
              <div class="check unit-row" [class.here]="r.current">
                <div class="check-head">
                  <strong>{{ r.label }}</strong>
                  @if (r.issues.length) {
                    <span class="count" [class.need]="hasRequired(r.issues)">{{ r.issues.length }}</span>
                  } @else {
                    <span class="ok">{{ r.published ? 'Published' : 'Ready' }}</span>
                  }
                </div>
                @if (r.issues.length) {
                  <ul>
                    @for (i of r.issues.slice(0, 4); track i.id) {
                      <li>
                        <span class="where"><strong>{{ i.where }}</strong><em>{{ i.what }}</em></span>
                        <span class="acts"><button type="button" class="btn btn-ghost btn-xs" (click)="goUnit(r, i)">Show me</button></span>
                      </li>
                    }
                    @if (r.issues.length > 4) { <li class="more">and {{ r.issues.length - 4 }} more</li> }
                  </ul>
                }
              </div>
            }
          }
        </div>

        <footer class="foot">
          @if (tab() === 'unit') {
            <p class="hint">The next window shows which parts can go out now, and asks for a story source or a class that is missing.</p>
            <button type="button" class="btn btn-primary" (click)="toggle(false); publishUnit.emit()">Publish whole unit</button>
          } @else {
            @switch (state()) {
              @case ('ready') {
                <p class="hint">Ready to send to your classes.</p>
                <button type="button" class="btn btn-primary" (click)="toggle(false); publish.emit()">Publish lesson</button>
              }
              @case ('anyway') {
                <p class="hint">You can finish the rest later and publish again.</p>
                <button type="button" class="btn btn-primary" (click)="toggle(false); publishAnyway.emit()">Publish anyway ({{ issues().length }} missing)</button>
              }
              @case ('blocked') {
                <p class="blocked">{{ requiredCount() }} needed {{ requiredCount() === 1 ? 'part' : 'parts' }} before it can go out.</p>
                <button type="button" class="btn btn-primary" (click)="toggle(false); publish.emit()">Fill in and publish</button>
              }
              @default { <p class="hint">Published. Edit anything to start the next version.</p> }
            }
          }
        </footer>
      </section>
    </dialog>
  `,
  styles: `
    /* In the middle of the page, over a dimmed background. The dialog is only a frame; the panel is what shows. */
    .mp {
      padding: 0; border: 0; background: transparent; overflow: visible; color: var(--ink, #141b18);
      width: min(640px, calc(100% - 32px)); max-width: none; max-height: none;
    }
    .mp::backdrop { background: rgba(20, 27, 24, .45); -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px); }
    .mp[open]::backdrop { animation: dim .18s ease-out both; }
    .panel {
      width: 100%; max-height: min(82vh, 760px); display: flex; flex-direction: column; background: #fff;
      border: 1px solid var(--line, #e3e7e2); border-radius: 18px; box-shadow: 0 30px 80px -24px rgba(20, 27, 24, .55);
      overflow: hidden; animation: rise .2s ease-out both;
    }
    @keyframes rise { from { opacity: 0; transform: translateY(12px) scale(.98); } to { opacity: 1; transform: none; } }
    @keyframes dim { from { opacity: 0; } to { opacity: 1; } }
    .head { display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px 14px; border-bottom: 1px solid var(--line, #e3e7e2); }
    .head-icon { width: 40px; height: 40px; flex: none; border-radius: 12px; display: grid; place-items: center; background: #fbf3dc; color: #8a5a00; }
    .head-icon.need { background: #fbebe8; color: #a3352b; }
    .head-icon.clear { background: var(--accent-tint, #edf5f0); color: var(--accent, #146b60); }
    .head-icon svg path, .x svg path { fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
    .head-text { flex: 1; min-width: 0; }
    .head h2 { font-family: var(--serif); font-size: 22px; line-height: 1.2; margin: 0; color: var(--title, #0e3f36); }
    .sub { margin: 3px 0 0; font-size: 13.5px; color: var(--muted, #5d6964); }
    .x {
      border: 1px solid transparent; background: var(--surface-2, #f9faf8); color: var(--ink-2, #3b4a44); width: 36px; height: 36px; border-radius: 50%;
      cursor: pointer; flex: none; display: grid; place-items: center; padding: 0;
    }
    .x:hover { border-color: var(--line, #e3e7e2); color: var(--title, #0e3f36); }
    .x:focus-visible { outline: 3px solid var(--accent, #146b60); outline-offset: 2px; }
    .tabs { display: flex; gap: 6px; padding: 12px 20px 0; }
    .tabs button { border: 1px solid var(--line, #e3e7e2); background: #fff; border-radius: 999px; padding: 6px 14px; font: 700 13px var(--font); cursor: pointer; color: var(--muted, #5d6964); }
    .tabs button.on { background: var(--accent-tint, #edf5f0); border-color: var(--accent-tint-2, #d6e7dd); color: var(--title, #0e3f36); }
    .body { overflow: auto; padding: 6px 20px 14px; overscroll-behavior: contain; }
    .group { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; margin: 16px 0 8px; color: #8a5a00; }
    .group.need { color: #a3352b; }
    .check { border: 1px solid var(--line, #e3e7e2); border-radius: 12px; padding: 10px 14px; margin-bottom: 10px; }
    .check-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 14.5px; }
    .count { min-width: 24px; height: 22px; padding: 0 7px; border-radius: 999px; background: #fbf3dc; color: #7a5200; font-size: 12px; font-weight: 700; display: grid; place-items: center; }
    .count.need { background: #fbebe8; color: #a3352b; }
    .ok { font-size: 12px; font-weight: 700; color: var(--good, #1e6b45); }
    .group-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 2px; }
    .soon:disabled { cursor: not-allowed; opacity: 1; color: var(--muted, #5d6964); background: var(--surface-2, #f9faf8); border-color: var(--line, #e3e7e2); }
    .soon-tag {
      margin-left: 6px; padding: 2px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase;
      background: var(--warn-bg, #fbf3dc); color: var(--warn, #7a5200);
    }
    .soon-note { margin: 4px 0 2px; font-size: 12.5px; line-height: 1.4; color: var(--muted, #5d6964); }
    ul { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 2px; }
    li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 7px 0; border-top: 1px dashed var(--line, #e3e7e2); }
    li:first-child { border-top: 0; }
    li.more { font-size: 12.5px; color: var(--muted, #5d6964); }
    .where { display: grid; min-width: 0; font-size: 13.5px; }
    .where strong { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .where em { font-style: normal; color: var(--muted, #5d6964); font-size: 12.5px; }
    .acts { display: flex; gap: 6px; flex: none; }
    .btn-xs { padding: 4px 10px; font-size: 12px; min-height: 30px; border-radius: 8px; }
    .btn-soft { background: var(--accent-tint, #edf5f0); color: var(--title, #0e3f36); border: 1px solid var(--accent-tint-2, #d6e7dd); font-weight: 700; cursor: pointer; }
    .btn-soft:disabled { opacity: .6; cursor: default; }
    .unit-row.here { border-color: var(--accent, #146b60); }
    .undo { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 10px 0 4px; padding: 9px 14px; border-radius: 10px; background: #141b18; color: #fff; font-size: 13px; }
    .undo .link { background: none; border: 0; color: #f6cc59; font-weight: 700; cursor: pointer; font-size: 13px; }
    .done { margin: 18px 0; color: var(--good, #1e6b45); font-weight: 700; }
    /* The way out at the bottom: a short note on the left, the publish button on the right. */
    .foot { display: flex; align-items: center; gap: 10px 16px; flex-wrap: wrap; padding: 14px 20px 18px; border-top: 1px solid var(--line, #e3e7e2); }
    .foot .hint { flex: 1 1 220px; margin: 0; font-size: 13px; color: var(--muted, #5d6964); }
    .foot .btn { flex: none; margin-left: auto; }
    .blocked { flex: 1 1 220px; margin: 0; font-weight: 700; color: #a3352b; }
    /* Phones: a sheet rising from the bottom of the screen, the whole width; the list scrolls inside it and the
       publish button stays at the bottom. */
    @media (max-width: 599px) {
      .mp { width: 100%; margin: auto 0 0; }
      .panel { max-height: calc(var(--screen-h, 100vh) - 24px); border-radius: 18px 18px 0 0; border-bottom: 0; }
      .head, .foot { padding-left: 16px; padding-right: 16px; }
      .foot { padding-bottom: calc(16px + env(safe-area-inset-bottom)); }
      .body { padding-left: 16px; padding-right: 16px; }
      li { flex-wrap: wrap; }
      .foot .btn { flex: 1 1 100%; }
      .soon-tag { font-size: 12px; }
    }
    /* Touch screens: 44 px to tap. */
    @media (pointer: coarse) {
      .btn-xs, .tabs button { min-height: 44px; }
      .x { width: 44px; height: 44px; }
      .undo .link { min-height: 44px; }
    }
    @media (prefers-reduced-motion: reduce) { .panel, .mp[open]::backdrop { animation: none; } }
  `,
})
export class MissingPanel {
  readonly issues = input.required<Issue[]>();
  readonly unit = input<UnitRow[]>([]);
  readonly state = input.required<PublishState>();
  readonly computerVoice = input(false);
  readonly classRequestedAt = input<string | undefined>(undefined);
  readonly titleSuggestion = input('');
  readonly subjectSuggestion = input('');
  /** A short message from the editor ("Page 3 removed."), with Undo when something can be put back. */
  readonly undoText = input('');
  readonly canUndo = input(false);

  readonly show = output<Issue>();
  readonly fix = output<Issue>();
  readonly fixOne = output<{ issue: Issue; kind: 'computer-voice' }>();
  readonly fixAll = output<'computer-voice'>();
  /** Pages and questions with no recording, published without sound on purpose (their ids). */
  readonly noSound = output<string[]>();
  readonly openLesson = output<{ lessonId: string; issue: Issue }>();
  readonly publish = output<void>();
  readonly publishAnyway = output<void>();
  readonly publishUnit = output<void>();
  readonly undo = output<void>();
  /** The list opened or closed. */
  readonly openChange = output<boolean>();

  readonly open = signal(false);
  readonly tab = signal<'lesson' | 'unit'>('lesson');
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  /** A press that started on the dimmed page (not a text selection dragged out of the list). */
  private downOnBackdrop = false;

  readonly requiredCount = computed(() => this.issues().filter((i) => i.required).length);
  readonly laterCount = computed(() => this.issues().length - this.requiredCount());
  readonly groups = computed(() => {
    const out: { required: boolean; checks: { key: CheckKey; label: string; items: Issue[] }[] }[] = [];
    for (const required of [true, false]) {
      const items = this.issues().filter((i) => i.required === required);
      if (!items.length) continue;
      const keys = [...new Set(items.map((i) => i.check))];
      out.push({ required, checks: keys.map((key) => ({ key, label: CHECK_LABELS[key], items: items.filter((i) => i.check === key) })) });
    }
    return out;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      const el = this.dlg().nativeElement;
      if (el.open) el.close();
    });
  }

  /** Opens or closes the list in the middle of the page. */
  toggle(force?: boolean): void {
    const next = force ?? !this.open();
    if (next === this.open()) return;
    const el = this.dlg().nativeElement;
    this.open.set(next);
    if (next && !el.open) el.showModal();
    if (!next && el.open) el.close();
    this.openChange.emit(next);
  }

  /** Esc closes the dialog by itself; the list follows. */
  closed(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.openChange.emit(false);
  }

  pressed(e: PointerEvent): void {
    this.downOnBackdrop = e.target === this.dlg().nativeElement;
  }

  /** A click on the dimmed page around the list closes it. */
  backdrop(e: MouseEvent): void {
    if (this.downOnBackdrop && e.target === this.dlg().nativeElement) this.toggle(false);
    this.downOnBackdrop = false;
  }

  /** The reading pages and songs among the parts with no recording: "Record all" goes through these. */
  reading(items: Issue[]): { first: Issue; count: number } | null {
    const mine = items.filter((i) => i.fix === 'record-all');
    return mine.length ? { first: mine[0], count: mine.length } : null;
  }

  idsOf(items: Issue[]): string[] {
    return items.flatMap((i) => (i.silent ? [i.silent] : []));
  }

  hasRequired(list: Issue[]): boolean {
    return list.some((i) => i.required);
  }

  /** "Show me": the list closes first, so the part it goes to is in plain sight. */
  go(i: Issue): void {
    this.toggle(false);
    this.show.emit(i);
  }

  goUnit(r: UnitRow, i: Issue): void {
    if (r.current) return this.go(i);
    this.toggle(false);
    this.openLesson.emit({ lessonId: r.id, issue: i });
  }

  /** Fixes that open something else (recording, suggested questions to check) close the list first; quick fixes keep it open. */
  doFix(i: Issue): void {
    if (i.fix === 'record-all' || i.fix === 'suggest' || i.fix === 'timer') this.toggle(false);
    this.fix.emit(i);
  }

  fixLabel(i: Issue): { text: string; disabled?: boolean } | null {
    switch (i.fix) {
      case 'title':
        return { text: this.titleSuggestion() ? `Use “${this.titleSuggestion()}”` : 'Add a title' };
      case 'subject':
        return { text: `Use ${this.subjectSuggestion() || 'a suggested subject'}` };
      case 'remove-page':
        return { text: 'Remove page' };
      case 'remove-question':
        return { text: 'Remove' };
      case 'accept-question':
        return { text: 'Looks right' };
      case 'suggest':
        return { text: 'Suggest questions' };
      case 'lighter':
        return { text: 'Make it lighter' };
      case 'timer':
        return { text: 'Change the timer' };
      case 'ask-admin': {
        const at = this.classRequestedAt();
        return at ? { text: `Asked ${new Date(at).toLocaleDateString('en-PH', { day: 'numeric', month: 'short' })} · Change` } : { text: 'Ask your administrator' };
      }
      default:
        return null; // voice: "Record all reading pages" and "without sound" sit on the group
    }
  }
}

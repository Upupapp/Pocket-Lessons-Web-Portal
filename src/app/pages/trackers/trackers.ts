import { Component, computed, ElementRef, HostListener, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { api, ApiError, apiMode, OFFLINE_MESSAGE } from '../../core/api';
import { AuthService } from '../../core/auth.service';
import { WaveBand } from '../../shared/wave-band';
import { NewTracker } from './new-tracker';

interface TrackerSummary {
  id: string;
  program: string;
  title: string;
  ownerName: string;
  updatedAt: string;
}
interface TrackerFull extends TrackerSummary {
  data: unknown;
}
type SaveState = 'saved' | 'saving' | 'error';

/**
 * Attendance & assessment trackers on their own page, like the lesson editor: no side menu, a top bar back to the
 * dashboard with the tracker's name, its save state and its buttons, and the whole rest of the screen for the sheet.
 * The sheet is /tracker/index.html in a frame: this page loads the tracker from the server, hands it over, runs the
 * top bar's buttons in it, and saves every change the teacher makes (a moment after the last one).
 */
@Component({
  selector: 'pl-trackers',
  imports: [DatePipe, RouterLink, WaveBand, NewTracker],
  template: `
    <header class="topbar">
      <pl-wave-band variant="bar" />
      <a routerLink="/app" class="tb-back" title="Back to the dashboard">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg><span class="tb-back-text">Dashboard</span>
      </a>
      <span class="tb-rule" aria-hidden="true"></span>
      <span class="tb-undo">
        <button type="button" class="tb-icon" (click)="act('undo')" [disabled]="state() !== 'ready' || !canUndo()" [title]="undoLabel() ? 'Undo: ' + undoLabel() + ' (Ctrl+Z)' : 'Undo (Ctrl+Z)'" aria-label="Undo">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
        </button>
        <button type="button" class="tb-icon" (click)="act('redo')" [disabled]="state() !== 'ready' || !canRedo()" [title]="redoLabel() ? 'Redo: ' + redoLabel() + ' (Ctrl+Y)' : 'Redo (Ctrl+Y)'" aria-label="Redo">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>
        </button>
      </span>
      <div class="tb-name">
        <span class="tb-kick">{{ kicker() }}</span>
        <h1 class="tb-title">{{ current()?.program || 'Attendance & assessment trackers' }}</h1>
      </div>
      @if (list().length > 1) {
        <label class="tb-pick">
          <span class="sr-only">Tracker</span>
          <select [value]="current()?.id ?? ''" (change)="go($any($event.target).value)">
            @for (t of list(); track t.id) {
              <option [value]="t.id">{{ t.title }}</option>
            }
          </select>
        </label>
      }
      <button type="button" class="btn btn-ghost tb-new" (click)="creating.set(true)" title="Start a tracker for another class or program">+ New tracker</button>
      @if (current()) {
        <span class="tb-state" aria-live="polite">
          @switch (save()) {
            @case ('saving') { <span class="pill pill-grey">Saving…</span> }
            @case ('error') { <span class="pill pill-bad" [title]="saveError()">Not saved · will retry</span> }
            @default { <span class="pill pill-teal">✓ Saved</span> }
          }
          <span class="small muted saved">{{ savedAt() | date: 'd MMM, h:mm a' }}@if (owner()) { · kept by {{ owner() }} }</span>
        </span>
      }
      @if (state() !== 'none' && state() !== 'preview') {
      <div class="tb-end">
        <button type="button" class="btn btn-ghost" (click)="act('cancel')" [disabled]="state() !== 'ready'" title="Cancel a class (C)">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v3M16 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM9.5 12.5l5 5M14.5 12.5l-5 5" /></svg>
          <span class="lbl">Cancel a class</span>
        </button>
        <button type="button" class="btn btn-ghost" (click)="act('export')" [disabled]="state() !== 'ready'">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM4 9h16M9 9v11M14 9v11" /></svg>
          <span class="lbl">Export (AHA layout)</span>
        </button>
        <button type="button" class="btn btn-primary" (click)="act('mark')" [disabled]="state() !== 'ready' || markDisabled()" title="Mark today (M) · all shortcuts: ?">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v3M16 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8.5 14l2.2 2.2 4.8-4.8" /></svg>
          {{ markLabel() }}
        </button>
      </div>
      }
    </header>

    <main class="work">
      @switch (state()) {
        @case ('loading') {
          <p class="msg" role="status">Opening your tracker…</p>
        }
        @case ('none') {
          <div class="empty">
            <span class="empty-ic" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg></span>
            <h2>No tracker yet</h2>
            <p>Start one for your class: pick the program, set the class days, and list your achievers.</p>
            <div class="row"><button type="button" class="btn btn-primary" (click)="creating.set(true)">+ Start a tracker</button><a class="btn btn-ghost" routerLink="/app">Back to the dashboard</a></div>
          </div>
        }
        @case ('preview') {
          <div class="empty">
            <span class="empty-ic" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg></span>
            <h2>Trackers are kept on the server</h2>
            <p>This preview saves in the browser only, so trackers are not shown here.</p>
            <a class="btn btn-ghost" routerLink="/app">Back to the dashboard</a>
          </div>
        }
        @case ('error') {
          <div class="empty" role="alert">
            <span class="empty-ic" aria-hidden="true"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg></span>
            <h2>The tracker did not open</h2>
            <p>{{ error() }}</p>
            <div class="row"><button type="button" class="btn btn-primary" (click)="load()">Try again</button><a class="btn btn-ghost" routerLink="/app">Back to the dashboard</a></div>
          </div>
        }
      }
      <iframe #frame [class.shown]="state() === 'ready'" src="/tracker/index.html?embed=1" title="Attendance and assessment tracker"></iframe>
    </main>
    @if (creating()) {
      <pl-new-tracker (cancelled)="creating.set(false)" (created)="afterCreate($event)" />
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: var(--screen-h, 100vh); min-height: 520px; background: var(--ground); }

    .topbar {
      flex: none; display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 8px 16px; flex-wrap: wrap;
      background: var(--surface); border-bottom: 1px solid var(--line); position: relative; z-index: 6;
    }
    .tb-back {
      display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px 6px 8px; border-radius: 10px; border: 1px solid var(--line);
      color: var(--title); font-weight: 700; font-size: 14px; text-decoration: none; white-space: nowrap; position: relative;
    }
    .tb-back svg path { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
    .tb-back:hover { border-color: var(--accent); background: var(--accent-tint); }
    .tb-rule { width: 1px; height: 30px; background: var(--line); }
    .tb-undo { display: inline-flex; gap: 2px; position: relative; }
    .tb-icon {
      width: 34px; height: 34px; border-radius: 8px; border: 1px solid transparent; background: none; color: var(--ink-2); cursor: pointer;
      display: grid; place-items: center; padding: 0;
    }
    .tb-icon svg path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .tb-icon:hover:not(:disabled) { border-color: var(--line); background: var(--surface-2); color: var(--title); }
    .tb-icon:disabled { opacity: .35; cursor: default; }
    .tb-name { display: grid; min-width: 0; position: relative; }
    .tb-kick { font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tb-title { margin: 0; font: 700 21px/1.2 var(--serif); color: var(--title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tb-pick select { border: 1px solid var(--line-strong); border-radius: 9px; padding: 6px 10px; font: inherit; font-weight: 700; background: var(--surface); }
    .tb-new { position: relative; }
    .tb-state { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; position: relative; }
    .pill-bad { background: var(--bad-bg); color: var(--bad); }
    .tb-end { margin-left: auto; display: flex; align-items: center; gap: 8px; position: relative; }
    .tb-end .btn { display: inline-flex; align-items: center; gap: 7px; }
    .tb-end svg path { fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

    .work { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 14px 16px 16px; }
    iframe { flex: 1; min-height: 0; width: 100%; border: 0; display: none; background: transparent; }
    iframe.shown { display: block; }
    .msg { margin: auto; color: var(--muted); padding: 24px 4px; }
    /* No tracker (or it did not open): one card in the very centre of the page. */
    .empty {
      margin: auto; width: min(520px, 100%); box-sizing: border-box; padding: 36px 32px 32px; display: grid; gap: 12px; justify-items: center;
      text-align: center; background: #fff; border: 1px solid var(--line); border-radius: 18px; box-shadow: 0 12px 32px rgba(20, 40, 34, .07);
    }
    .empty-ic { width: 60px; height: 60px; border-radius: 50%; display: grid; place-items: center; background: var(--accent-tint, #edf5f0); color: var(--accent, #146b60); }
    .empty h2 { margin: 2px 0 0; font-family: var(--serif); color: var(--title); }
    .empty p { margin: 0; max-width: 40ch; color: var(--muted); line-height: 1.5; }
    .empty .row { justify-content: center; margin-top: 8px; }
    @media (max-width: 599px) { .empty { padding: 28px 18px 22px; } .empty .row .btn { flex: 1 1 100%; } }
    .row { display: flex; gap: 10px; flex-wrap: wrap; }

    @media (max-width: 1100px) {
      .tb-rule, .saved { display: none; }
      .tb-end { order: 5; flex-basis: 100%; margin-left: 0; flex-wrap: wrap; }
    }
    @media (max-width: 640px) {
      .topbar { gap: 8px; padding: 6px 8px; }
      .tb-back { width: 44px; height: 44px; padding: 0; justify-content: center; gap: 0; }
      .tb-back-text, .tb-kick { display: none; }
      .tb-title { font-size: 18px; }
      .tb-end .btn-ghost .lbl { display: none; }
      .tb-end .btn-primary { flex: 1; justify-content: center; }
      .work { padding: 8px 6px 6px; }
    }
  `,
})
export class Trackers implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');
  readonly list = signal<TrackerSummary[]>([]);
  readonly current = signal<TrackerFull | null>(null);
  readonly state = signal<'loading' | 'ready' | 'none' | 'error' | 'preview'>('loading');
  readonly error = signal('');
  readonly save = signal<SaveState>('saved');
  readonly saveError = signal('');
  readonly savedAt = signal('');
  readonly markLabel = signal('Mark today');
  readonly markDisabled = signal(true);
  readonly creating = signal(false);
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  readonly undoLabel = signal('');
  readonly redoLabel = signal('');
  readonly kicker = computed(() => {
    const t = this.current();
    const rest = t ? t.title.split(' · ').slice(1).join(' · ') : '';
    return `Attendance & Assessment Tracker${rest ? ` · ${rest}` : ''}`;
  });
  /** Shown only when the tracker is someone else's (an administrator opening a teacher's tracker). */
  readonly owner = computed(() => {
    const t = this.current();
    return t && t.ownerName !== this.auth.user()?.name ? t.ownerName : '';
  });
  private frameReady = false;
  private pending: unknown = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private saving = false;
  private sub?: Subscription;

  private readonly onMessage = (e: MessageEvent) => {
    const win = this.frame()?.nativeElement.contentWindow;
    if (e.origin !== location.origin || e.source !== win || !e.data) return;
    if (e.data.type === 'ready') {
      this.frameReady = true;
      this.handOver();
    } else if (e.data.type === 'meta') {
      this.markLabel.set(String(e.data.markLabel || 'Mark today'));
      this.markDisabled.set(!!e.data.markDisabled);
      this.canUndo.set(!!e.data.canUndo);
      this.canRedo.set(!!e.data.canRedo);
      this.undoLabel.set(String(e.data.undoLabel || ''));
      this.redoLabel.set(String(e.data.redoLabel || ''));
    } else if (e.data.type === 'change') {
      this.pending = e.data.doc;
      this.save.set('saving');
      clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.flush(), 700);
    }
  };

  ngOnInit(): void {
    window.addEventListener('message', this.onMessage);
    this.sub = this.route.paramMap.subscribe((p) => void this.load(p.get('id')));
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.onMessage);
    this.sub?.unsubscribe();
    clearTimeout(this.timer);
    void this.flush();
  }

  async load(wanted: string | null = this.route.snapshot.paramMap.get('id')): Promise<void> {
    if (!apiMode) {
      this.state.set('preview');
      return;
    }
    try {
      if (!this.list().length) {
        this.state.set('loading');
        this.list.set(await api.get<TrackerSummary[]>('/trackers'));
      }
      const rows = this.list();
      if (!rows.length) {
        this.state.set('none');
        return;
      }
      await this.open(rows.some((t) => t.id === wanted) ? wanted! : rows[0].id);
    } catch (err) {
      this.fail(err);
    }
  }

  /** A new tracker was created: list it, then open it. */
  async afterCreate(id: string): Promise<void> {
    this.creating.set(false);
    this.list.set(await api.get<TrackerSummary[]>('/trackers'));
    await this.router.navigate(['/trackers', id]);
  }

  go(id: string): void {
    void this.router.navigate(['/trackers', id]);
  }

  /**
   * The sheet's keyboard shortcuts (P / E / A, the arrows, T, L, M, F, C, ?, Ctrl+Z …) work wherever the focus is: a key
   * pressed on this page's top bar is passed into the sheet, and the focus moves into it for the next keys. Never while
   * typing in a box or with the "+ New tracker" form open; Tab keeps moving between the page's buttons.
   */
  @HostListener('document:keydown', ['$event'])
  passKey(e: KeyboardEvent): void {
    if (this.state() !== 'ready' || this.creating()) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest('input, textarea, select, dialog, [contenteditable="true"]')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (e.altKey || (mod && !['z', 'y'].includes(e.key.toLowerCase()))) return;
    // Enter and Space on a focused button or link keep their own meaning.
    if ((e.key === 'Enter' || e.key === ' ') && t?.closest('button, a')) return;
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Delete', 'Backspace', 'F2', 'Escape'];
    if (e.key.length !== 1 && !keys.includes(e.key)) return;
    e.preventDefault();
    const frame = this.frame()?.nativeElement;
    frame?.contentWindow?.postMessage({ type: 'key', key: e.key, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey }, location.origin);
    frame?.focus();
  }

  act(name: 'mark' | 'cancel' | 'export' | 'undo' | 'redo'): void {
    this.frame()?.nativeElement.contentWindow?.postMessage({ type: 'action', name }, location.origin);
    this.frame()?.nativeElement.focus();
  }

  private async open(id: string): Promise<void> {
    if (this.current()?.id === id && this.state() === 'ready') return;
    await this.flush();
    this.state.set('loading');
    const t = await api.get<TrackerFull>(`/trackers/${id}`);
    this.current.set(t);
    this.savedAt.set(t.updatedAt);
    this.save.set('saved');
    if (this.frameReady) {
      // Another tracker: reload the sheet so it starts clean; it says "ready" again, and gets the tracker then.
      this.frameReady = false;
      this.frame()?.nativeElement.contentWindow?.location.reload();
    } else this.handOver();
  }

  private handOver(): void {
    const t = this.current(), win = this.frame()?.nativeElement.contentWindow;
    if (!t || !this.frameReady || !win) return;
    win.postMessage({ type: 'load', doc: t.data, me: { name: this.auth.user()?.name ?? '' } }, location.origin);
    this.state.set('ready');
  }

  private async flush(): Promise<void> {
    const t = this.current();
    if (!t || this.pending === null || this.saving) return;
    const data = this.pending;
    this.pending = null;
    this.saving = true;
    try {
      const res = await api.put<{ updatedAt: string }>(`/trackers/${t.id}`, { data });
      this.savedAt.set(res.updatedAt);
      this.current.set({ ...t, data, updatedAt: res.updatedAt });
      if (this.pending === null) this.save.set('saved');
    } catch (err) {
      this.pending ??= data; // kept for the next try
      this.save.set('error');
      this.saveError.set(err instanceof ApiError ? err.message : OFFLINE_MESSAGE);
    } finally {
      this.saving = false;
      if (this.pending !== null) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => void this.flush(), 1500);
      }
    }
  }

  private fail(err: unknown): void {
    this.error.set(err instanceof ApiError ? err.message : OFFLINE_MESSAGE);
    this.state.set('error');
  }
}

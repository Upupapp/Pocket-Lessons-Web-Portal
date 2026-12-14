import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { api } from '../../core/api';
import { Confirm } from '../../core/confirm';
import { plural } from '../../core/models';
import { describeError, Processing } from '../../core/processing';
import { TrashedTracker } from '../../core/tracker-types';

/**
 * The Trash on the Trackers page (14 Dec): trackers moved there, each with Restore and Delete forever, and Empty Trash
 * at the bottom, as the Lessons page's Trash. A tracker stays here until it is restored or deleted for good. In the
 * middle of the page over a dimmed background; Esc, ✕ or a click outside close it.
 */
@Component({
  selector: 'pl-tracker-trash',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dlg class="tp" aria-labelledby="tt-title" (cancel)="$event.preventDefault(); close()" (pointerdown)="pressed($event)" (click)="backdrop($event)">
      <section class="panel">
        <header class="head">
          <span class="head-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24"><path [attr.d]="bin" /></svg>
          </span>
          <div class="head-text">
            <h2 id="tt-title">Trash</h2>
            <p class="sub">Trackers here stay until they are restored or deleted for good. Restore brings one back exactly as it was.</p>
          </div>
          <button type="button" class="x" (click)="close()" aria-label="Close the Trash">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <div class="body" [attr.aria-busy]="items() === null">
          <p class="said" role="status">{{ said() }}</p>
          @if (problem()) { <p class="bad" role="alert">{{ problem() }}</p> }
          @if (items(); as list) {
            @for (t of list; track t.id) {
              <article class="row">
                <div class="what">
                  <strong>{{ t.title }}</strong>
                  <span class="kind">{{ kindLine(t) }}</span>
                  <span class="when">Moved {{ ago(t.trashedAt) }}</span>
                </div>
                <div class="acts">
                  <button type="button" class="btn btn-ghost btn-sm" (click)="restore(t, $event)">
                    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
                    Restore
                  </button>
                  <button type="button" class="btn btn-sm forever" (click)="deleteForever(t, $event)">Delete forever</button>
                </div>
              </article>
            } @empty {
              <div class="empty">
                <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="bin" /></svg>
                <strong>The Trash is empty</strong>
                <span>Trackers you move to the Trash wait here, in case you need them back.</span>
              </div>
            }
          } @else if (!problem()) {
            <p class="loading">Opening the Trash…</p>
          }
        </div>

        <footer class="foot">
          <span class="count">{{ items()?.length ? plural(items()!.length, 'tracker') + ' in the Trash' : '' }}</span>
          <button type="button" class="btn empty-all" (click)="emptyAll($event)" [disabled]="!items()?.length">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="bin" /></svg>
            Empty Trash
          </button>
        </footer>
      </section>
    </dialog>
  `,
  styles: `
    .tp { padding: 0; border: 0; background: transparent; overflow: visible; color: var(--ink); width: min(680px, calc(100% - 32px)); max-width: none; max-height: none; }
    .tp::backdrop { background: rgba(20, 27, 24, .45); -webkit-backdrop-filter: blur(2px); backdrop-filter: blur(2px); }
    .tp[open]::backdrop { animation: dim .18s ease-out both; }
    .panel {
      width: 100%; max-height: min(82vh, 760px); display: flex; flex-direction: column; background: #fff; border: 1px solid var(--line);
      border-radius: 18px; box-shadow: 0 30px 80px -24px rgba(20, 27, 24, .55); overflow: hidden; animation: rise .2s ease-out both;
    }
    @keyframes rise { from { opacity: 0; transform: translateY(12px) scale(.98); } to { opacity: 1; transform: none; } }
    @keyframes dim { from { opacity: 0; } to { opacity: 1; } }
    svg path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .head { display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px 14px; border-bottom: 1px solid var(--line); }
    .head-icon { width: 40px; height: 40px; flex: none; border-radius: 12px; display: grid; place-items: center; background: var(--surface-2); color: var(--ink-2); border: 1px solid var(--line); }
    .head-text { flex: 1; min-width: 0; }
    h2 { font-family: var(--serif); font-size: 22px; line-height: 1.2; margin: 0; color: var(--title); }
    .sub { margin: 3px 0 0; font-size: 13.5px; color: var(--muted); }
    .x { border: 1px solid transparent; background: var(--surface-2); color: var(--ink-2); width: 36px; height: 36px; border-radius: 50%; cursor: pointer; flex: none; display: grid; place-items: center; padding: 0; }
    .x:hover { border-color: var(--line); color: var(--title); }
    .x:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
    .body { overflow: auto; padding: 4px 20px 14px; overscroll-behavior: contain; }
    .said { margin: 8px 0 0; font-size: 13.5px; font-weight: 700; color: var(--good); }
    .said:empty { display: none; }
    .bad { margin: 10px 0 0; font-size: 13.5px; font-weight: 700; color: var(--bad); }
    .loading { margin: 18px 0 8px; font-size: 14px; color: var(--muted); }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 14px 0; border-top: 1px solid var(--line); }
    .said + .row, .body > .row:first-of-type { border-top: 0; }
    .what { display: grid; gap: 2px; min-width: 0; }
    .what strong { font: 700 17px/1.25 var(--serif); color: var(--title); overflow-wrap: anywhere; }
    .kind { font-size: 13.5px; color: var(--ink-2); }
    .when { font-size: 12.5px; color: var(--muted); }
    .acts { display: flex; gap: 6px; flex: none; }
    .acts .btn svg { margin-right: 2px; }
    .forever { background: var(--white); color: var(--bad); border-color: #ecc8c1; }
    .forever:hover:not(:disabled) { background: var(--bad-bg); }
    .empty { display: grid; justify-items: center; gap: 6px; text-align: center; padding: 34px 12px 26px; color: var(--muted); }
    .empty svg { color: var(--line-strong); }
    .empty strong { font: 700 18px var(--serif); color: var(--title); }
    .empty span { font-size: 14px; max-width: 40ch; }
    .foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 20px 18px; border-top: 1px solid var(--line); }
    .count { font-size: 13px; color: var(--muted); }
    .empty-all { background: var(--bad); border-color: var(--bad); color: #fff; gap: 6px; }
    .empty-all:hover:not(:disabled) { background: #8a2c23; border-color: #8a2c23; }
    .empty-all:disabled { opacity: .45; cursor: default; }
    .empty-all:focus-visible { outline: 3px solid var(--bad); outline-offset: 2px; }
    /* Phones: a sheet rising from the bottom of the screen, the whole width; the list scrolls inside it. */
    @media (max-width: 599px) {
      .tp { width: 100%; margin: auto 0 0; }
      .panel { max-height: calc(var(--screen-h, 100vh) - 24px); border-radius: 18px 18px 0 0; border-bottom: 0; }
      .head, .foot, .body { padding-left: 16px; padding-right: 16px; }
      .foot { padding-bottom: calc(16px + env(safe-area-inset-bottom)); }
      .row { flex-direction: column; align-items: stretch; }
      .acts .btn { flex: 1 1 0; }
    }
    @media (pointer: coarse) { .x { width: 44px; height: 44px; } }
    @media (prefers-reduced-motion: reduce) { .panel, .tp[open]::backdrop { animation: none; } }
  `,
})
export class TrackerTrash {
  /** Who keeps each tracker is named for the Center Lead, M&E Officers and administrators (and the center, for several). */
  readonly wide = input(false);
  readonly closed = output<void>();
  /** Something was restored or deleted for good: the Trackers page loads its list again. */
  readonly changed = output<void>();

  private readonly confirm = inject(Confirm);
  private readonly processing = inject(Processing);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  private downOnBackdrop = false;

  readonly items = signal<TrashedTracker[] | null>(null);
  readonly said = signal('');
  readonly problem = signal('');
  readonly plural = plural;
  readonly bin = 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5';

  constructor() {
    afterNextRender(() => this.dlg().nativeElement.showModal());
    inject(DestroyRef).onDestroy(() => {
      const el = this.dlg().nativeElement;
      if (el.open) el.close();
    });
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.items.set(await api.get<TrashedTracker[]>('/trackers/trash'));
      this.problem.set('');
    } catch (e) {
      this.problem.set(describeError(e));
    }
  }

  close(): void {
    const el = this.dlg().nativeElement;
    if (el.open) el.close();
    this.closed.emit();
  }

  pressed(e: PointerEvent): void {
    this.downOnBackdrop = e.target === this.dlg().nativeElement;
  }

  /** A click on the dimmed page around the panel closes it. */
  backdrop(e: MouseEvent): void {
    if (this.downOnBackdrop && e.target === this.dlg().nativeElement) this.close();
    this.downOnBackdrop = false;
  }

  /** "TaRL Pagbasa · 3 sections · 42 achievers", with who keeps it for the Center Lead and the others. */
  kindLine(t: TrashedTracker): string {
    return [t.program, this.wide() ? `kept by ${t.ownerName}` : '', this.wide() ? t.center : '', plural(t.classes ?? 0, 'section'), plural(t.achievers ?? 0, 'achiever')]
      .filter(Boolean)
      .join(' · ');
  }

  /** "today", "yesterday", "3 days ago". */
  ago(at: string): string {
    const days = Math.floor((Date.now() - new Date(at).getTime()) / 86_400_000);
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  }

  async restore(t: TrashedTracker, event: Event): Promise<void> {
    const r = await this.processing.run({
      title: 'Restoring',
      detail: t.title,
      from: event,
      quick: true,
      errorText: describeError,
      run: () => api.put(`/trackers/${encodeURIComponent(t.id)}/trash`, { trashed: false }),
      done: { title: 'Restored', detail: t.title },
    });
    if (!r.ok) return;
    this.items.set((this.items() ?? []).filter((x) => x.id !== t.id));
    this.said.set(`“${t.title}” is back on the Trackers page, exactly as it was.`);
    this.changed.emit();
  }

  async deleteForever(t: TrashedTracker, event: Event): Promise<void> {
    const ok = await this.confirm.ask({
      title: `Delete “${t.title}” forever?`,
      detail: 'The tracker is deleted with its class sheets, marks, levels and change history. The children stay in Students, with their own assessments.',
      warning: 'This cannot be undone.',
      action: 'Delete forever',
    });
    if (!ok) return;
    const r = await this.processing.run({
      title: 'Deleting for good',
      detail: t.title,
      from: event,
      quick: true,
      errorText: describeError,
      run: () => api.delete(`/trackers/${encodeURIComponent(t.id)}`),
      done: { title: 'Deleted for good', detail: t.title },
    });
    if (!r.ok) return;
    this.items.set((this.items() ?? []).filter((x) => x.id !== t.id));
    this.said.set(`“${t.title}” was deleted for good.`);
    this.changed.emit();
  }

  async emptyAll(event: Event): Promise<void> {
    const list = this.items() ?? [];
    if (!list.length) return;
    const ok = await this.confirm.ask({
      title: 'Empty the Trash?',
      detail: `${plural(list.length, 'tracker')} ${list.length === 1 ? 'is' : 'are'} deleted for good, with their class sheets, marks, levels and change history. The children stay in Students.`,
      warning: 'This cannot be undone.',
      action: 'Empty Trash',
    });
    if (!ok) return;
    const r = await this.processing.run({
      title: 'Emptying the Trash',
      detail: plural(list.length, 'tracker'),
      from: event,
      errorText: describeError,
      run: () => api.delete('/trackers/trash'),
      done: { title: 'The Trash is empty', detail: `${plural(list.length, 'tracker')} deleted for good` },
    });
    if (!r.ok) return;
    this.said.set('');
    this.changed.emit();
    await this.load();
  }
}

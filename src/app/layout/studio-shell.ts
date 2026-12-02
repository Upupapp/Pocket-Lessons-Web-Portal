import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { DataService } from '../core/data.service';

/**
 * Pages of their own, with no side menu: the lesson editor (the whole width for making the lesson and seeing it on the
 * child's phone) and the attendance & assessment trackers (the whole width for the sheet). Each page's top bar leads
 * back to the dashboard. Waits for the center's records like the main app.
 */
@Component({
  selector: 'pl-studio-shell',
  imports: [RouterOutlet, RouterLink],
  // The teacher area's workspace theme (white panels, green accents), as on every other teacher page.
  host: { class: 'ws' },
  template: `
    @if (data.syncError()) {
      <div class="sync" role="alert">
        <span>{{ data.syncError() }}</span>
        <button type="button" class="btn btn-ghost btn-sm" (click)="reload()">Reload</button>
        <button type="button" class="btn btn-ghost btn-sm" (click)="data.syncError.set('')">Dismiss</button>
      </div>
    }
    @if (data.ready()) {
      <router-outlet />
    } @else if (data.loadError()) {
      <div class="state" role="alert">
        <p>{{ data.loadError() }}</p>
        <div class="row">
          <button type="button" class="btn btn-primary" (click)="data.load()">Try again</button>
          <a class="btn btn-ghost" routerLink="/app">Back to the dashboard</a>
        </div>
      </div>
    } @else {
      <p class="state muted" role="status">Loading your center's records…</p>
    }
  `,
  styles: `
    :host { display: block; min-height: var(--screen-h, 100vh); background: var(--ground); }
    .sync {
      position: relative; z-index: 30; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0; padding: 10px 16px;
      background: var(--bad-bg); color: var(--bad); border-bottom: 1px solid #efcdc6; font-size: 14px;
    }
    .sync span { flex: 1 1 260px; }
    .state { display: grid; gap: 14px; justify-items: start; padding: 48px clamp(16px, 4vw, 40px); }
    .row { display: flex; gap: 10px; flex-wrap: wrap; }
  `,
})
export class StudioShell {
  readonly data = inject(DataService);

  reload(): void {
    location.reload();
  }
}

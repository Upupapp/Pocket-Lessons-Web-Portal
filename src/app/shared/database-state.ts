import { Component, input } from '@angular/core';
import { DATABASE_LABEL, DatabaseInfo, describeDatabase } from '../core/admin-models';

/** The state of a center's Centralized Database (Plan 14, step 14): "Loaded", "Not loaded yet" or "Not built yet", with the date and the number of learners. */
@Component({
  selector: 'pl-database-state',
  template: `
    <span class="pill" [class.pill-teal]="of().state === 'loaded'" [class.pill-sun]="of().state === 'waiting'" [class.pill-grey]="of().state === 'unbuilt' || of().state === 'none'">{{ label[of().state] }}</span>
    <span class="text">{{ text() }}</span>
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
    .text { font-size: 13px; color: var(--muted); }
  `,
})
export class DatabaseStateTag {
  readonly of = input.required<DatabaseInfo>();
  readonly label = DATABASE_LABEL;
  readonly text = () => describeDatabase(this.of());
}

import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The line icons of the people pages. */
export const ICONS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  moved: 'M4 12h13M12 6l6 6-6 6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  up1: 'M12 19V5M6 11l6-6 6 6',
  down1: 'M12 5v14M6 13l6 6 6-6',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  board: 'M4 5h16v11H4zM8 20h8M12 16v4M8 9h8M8 12h5',
  pause: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9v6M14.5 9v6',
  back: 'M4 5v5h5M4.6 10A8 8 0 1 1 4 14',
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
  key: 'M8 19a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM11 12l8-8M16 7l3 3',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.01',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  down: 'M6 9l6 6 6-6',
  up: 'M6 15l6-6 6 6',
  size: 'M9 5v14M15 5v14M6 9l-3 3 3 3M18 9l3 3-3 3',
  phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  report: 'M6 3h9l4 4v14H6zM14 3v5h5M9 17v-3M12 17v-6M15 17v-2',
  form: 'M6 3h9l4 4v14H6zM14 3v5h5M9 14.5l2 2 4-4',
  family: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20a6 6 0 0 1 12 0M12 20a6 6 0 0 1 10 0',
  person: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M19 8v6M16 11h6',
  filter: 'M4 6h16M7 12h10M10 18h4',
  import: 'M12 3v12M7 10l5 5 5-5M4 17v3h16v-3',
  years: 'M4 4h16v16H4zM4 9h16M9 4v5M8 13h3M8 16h6',
  eraser: 'M9 19h11M5.5 15.5l8-9 5.5 5-7 7.5H9z',
} as const;
export type IconName = keyof typeof ICONS;

@Component({
  selector: 'pl-ic',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  template: `<svg class="i" [attr.width]="s()" [attr.height]="s()" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons[n()]" /></svg>`,
  styles: `.i { flex: none; display: block; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }`,
})
export class Ic {
  readonly n = input.required<IconName>();
  readonly s = input(20);
  readonly icons = ICONS;
}

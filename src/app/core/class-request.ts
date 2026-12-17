/**
 * "Ask your administrator": a teacher says which class they need, the first one or one more, so the administrator can
 * give it at once. The class's name is the teacher's own; the program comes from the administrator's list; the reading
 * level may be "not sure yet" (null); the schedule is the class's days and time in one line (class-schedule.ts).
 */
export interface ClassRequest {
  name: string | null;
  program: string | null;
  level: string | null;
  schedule: string | null;
}

/**
 * One line for the request: "Group D · TaRL Pagbasa · Word · Mon to Fri · 1:00–2:30 PM". The level shows as "Level not
 * sure yet" when a program was given without one. Empty for a request made before the details existed.
 */
export function requestSummary(r: ClassRequest | null | undefined): string {
  if (!r) return '';
  const level = r.level || (r.program ? 'Level not sure yet' : '');
  return [r.name, r.program, level, r.schedule].filter((x) => !!x?.trim()).join(' · ');
}

/** How well a class fits a request: 2 = same program, and the same level or name; 1 = same program; 0 = neither. */
export function requestFit(c: { name: string; program: string; level: string }, r: ClassRequest | null | undefined): number {
  if (!r?.program || c.program !== r.program) return 0;
  const plain = (s: string | null) => (s ?? '').trim().toLowerCase();
  return (r.level && c.level === r.level) || (plain(r.name) && plain(c.name) === plain(r.name)) ? 2 : 1;
}

/** What a form still needs, in one line: "Enter the class name, choose a program and choose the days." */
export function askFor(asks: string[]): string {
  const text = asks.length > 1 ? `${asks.slice(0, -1).join(', ')} and ${asks.at(-1)}` : (asks[0] ?? '');
  return text && `${text[0].toUpperCase()}${text.slice(1)}.`;
}

/**
 * "Ask your administrator": a teacher with no class says what they need, so the administrator can give it at once.
 * The program comes from the administrator's list; the reading level may be "not sure yet" (null); the schedule is
 * free text like the class form's.
 */
export interface ClassRequest {
  program: string | null;
  level: string | null;
  schedule: string | null;
}

/**
 * One line for the request: "TaRL Pagbasa · Word · Mon to Fri · 1:00 PM". The level shows as "Level not sure yet" when
 * a program was given without one. Empty for a request made before the details existed.
 */
export function requestSummary(r: ClassRequest | null | undefined): string {
  if (!r) return '';
  const level = r.level || (r.program ? 'Level not sure yet' : '');
  return [r.program, level, r.schedule].filter((x) => !!x?.trim()).join(' · ');
}

/** How well a class fits a request: 2 = same program and level, 1 = same program, 0 = neither. */
export function requestFit(c: { program: string; level: string }, r: ClassRequest | null | undefined): number {
  if (!r?.program || c.program !== r.program) return 0;
  return r.level && c.level === r.level ? 2 : 1;
}

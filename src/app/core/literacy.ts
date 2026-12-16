/**
 * AHA's two literacy programs and their levels (Plan 14, steps 6 and 7; AHA's point 6 of 16 December 2026). Pagbasa (the
 * Filipino and Cebuano cards) and Reading (the English cards) have the same six levels, so a level always says its
 * program ("Pagbasa – Titik", "Reading – Letter"), and each child keeps a level in each. After the last Pagbasa level
 * the next step up is Reading – Beginner, as in Better World Smokey Mountain's tracker. The server keeps the same rules
 * (src/teaching/levels.ts there).
 *
 * Below: recorded moves (step 8; AHA's point 7), up a level or to another program.
 */
import { Assessment, LEVELS, LEVEL_FIL, Learner, Level } from './models';

export const LITERACY = ['Pagbasa', 'Reading'] as const;
export type Literacy = (typeof LITERACY)[number];
export interface ProgramLevel {
  program: Literacy;
  level: Level;
}
/** The two levels a child keeps; none: not assessed in that program yet. */
export type Levels = Pick<Learner, 'pagbasaLevel' | 'readingLevel'>;

/** The program of a card's (or a passage's) language: English is Reading, Filipino and Cebuano are Pagbasa. */
export const programOfLanguage = (language: string | null | undefined): Literacy => (language === 'en' ? 'Reading' : 'Pagbasa');

/** A check's program. One made before AHA's cards says no language: the one program the child has a level in, else Pagbasa. */
export const programOfCheck = (a: Pick<Assessment, 'language'>, l?: Levels): Literacy =>
  a.language ? programOfLanguage(a.language) : l?.readingLevel && !l.pagbasaLevel ? 'Reading' : 'Pagbasa';

/** AHA's name of a level in its program: the Filipino one in Pagbasa ("Titik"), the English one in Reading ("Letter"). */
export const levelWord = (program: string | null | undefined, level: string): string => (program === 'Pagbasa' ? (LEVEL_FIL[level as Level] ?? level) : level);
/** "Pagbasa – Titik": a level with its program, as every page writes it. */
export const levelText = (program: string | null | undefined, level: string): string => (program ? `${program} – ${levelWord(program, level)}` : level);

export const levelIn = (l: Levels | undefined, program: Literacy): Level | null => (program === 'Pagbasa' ? l?.pagbasaLevel : l?.readingLevel) ?? null;
/** The levels the child has, Pagbasa first. */
export const levelsOf = (l: Levels | undefined): ProgramLevel[] => LITERACY.flatMap((program) => (levelIn(l, program) ? [{ program, level: levelIn(l, program)! }] : []));
/** "Pagbasa – Titik · Reading – Beginner", or "Not assessed yet". */
export const levelsText = (l: Levels | undefined): string => levelsOf(l).map((p) => levelText(p.program, p.level)).join(' · ') || 'Not assessed yet';
/** The program more of these children have a level in (Pagbasa when even): what a card shows first. */
export const mainProgram = (all: Levels[]): Literacy => (all.filter((l) => l.readingLevel).length > all.filter((l) => l.pagbasaLevel).length ? 'Reading' : 'Pagbasa');
/** The child's record with this level in the program. */
export const withLevel = <T extends Levels>(l: T, program: Literacy, level: Level | null): T => ({ ...l, [program === 'Pagbasa' ? 'pagbasaLevel' : 'readingLevel']: level });

/**
 * What a TaRL Pagbasa or TaRL Reading tracker's round cell says. A Pagbasa tracker can hold a Reading level,
 * "Reading - Letter", at Midline and Endline for a child who moved on; null: not one of AHA's reading levels.
 */
export function cellLevel(trackerType: string, value: string): ProgramLevel | null {
  const on = trackerType === 'tarl-pagbasa' && value.startsWith('Reading - ');
  const level = LEVELS.find((lv) => lv === (on ? value.slice('Reading - '.length) : value));
  return level ? { program: on || trackerType === 'tarl-reading' ? 'Reading' : 'Pagbasa', level } : null;
}
/** The same the other way: what goes into the cell. */
export const levelCell = (trackerType: string, p: ProgramLevel): string => (trackerType === 'tarl-pagbasa' && p.program === 'Reading' ? `Reading - ${p.level}` : p.level);

/** Every step on the way up, Pagbasa – Beginner to Reading – Short Story w/ Comprehension. */
export const LADDER: readonly ProgramLevel[] = LITERACY.flatMap((program) => LEVELS.map((level) => ({ program, level })));
export const stepOf = (p: { program: string | null; level: string | null }): number => LADDER.findIndex((x) => x.program === p.program && x.level === p.level);
/** The next step up; null at the top. */
export const nextUp = (p: ProgramLevel): ProgramLevel | null => LADDER[stepOf(p) + 1] ?? null;

// ------------------------------------------------------------------ recorded moves

/** A move as the server keeps it (GET /data, GET /trackers/:id). */
export interface Move {
  id: string;
  /** Null: a tracker row that is not a child in Students yet (its name and place are below). */
  learnerId: string | null;
  trackerId?: string | null;
  sheet?: string | null;
  sur?: string;
  first?: string;
  /** The day, "2026-12-16". */
  date: string;
  kind: 'level' | 'program';
  fromProgram: string;
  fromLevel: string | null;
  fromClassId: string | null;
  fromClass: string;
  toProgram: string;
  toLevel: string | null;
  toClassId: string | null;
  toClass: string;
  note: string;
  by: string;
  /** The person who recorded it, the Center Lead and administrators can take it back. */
  canRemove: boolean;
}

/** A tracker row: its tracker, class sheet, place and name (the name finds it when the list changed places). */
export interface RowPlace {
  trackerId: string;
  sheet: string;
  row: number;
  sur: string;
  first: string;
}
/** Whose move it is: a child, or a tracker row. */
export type Mover = { learnerId: string } | { target: RowPlace };

/** A class a child can leave (with the day they joined) or join. */
export interface MoveClass {
  id: string;
  name: string;
  program: string;
  from?: string;
  schedule?: string;
}
/** What "Record a move" offers (POST /moves/options). */
export interface MoveOptions {
  learnerId: string | null;
  name: string;
  /** The programs whose levels can be recorded here: none on a tracker without reading levels. */
  programs: Literacy[];
  levels: Record<Literacy, Level | null>;
  places: MoveClass[];
  classes: MoveClass[];
  /** A row that is not a child in Students yet: its program, and the ones it can move to. */
  program: string | null;
  toPrograms: string[];
  moves: Move[];
}
/** What is sent (POST /moves). */
export type MoveInput = Mover & {
  id: string;
  kind: 'level' | 'program';
  date: string;
  from?: ProgramLevel;
  to?: ProgramLevel;
  fromClassId?: string;
  toClassId?: string;
  toProgram?: string;
  note: string;
};
/** What comes back: the move, the child with their levels, and how the tracker row is greyed (a move to another program). */
export interface MoveSaved {
  move: Move;
  learner: Learner | null;
  row: { left: string; out: 'moved'; why: string } | null;
}
export interface MoveRemoved {
  id: string;
  /** The place in the first class is open again. */
  back: boolean;
  learner: Learner | null;
  /** The classes the child is in now. */
  classIds: string[];
}

const place = (program: string, cls: string) => [program, cls].filter(Boolean).join(' · ');
export const moveFrom = (m: Move): string => (m.kind === 'level' ? levelText(m.fromProgram, m.fromLevel ?? '') : place(m.fromProgram, m.fromClass));
export const moveTo = (m: Move): string => (m.kind === 'level' ? levelText(m.toProgram, m.toLevel ?? '') : place(m.toProgram, m.toClass));
/** up, down, or over to another program. */
export function moveWay(m: Move): 'up' | 'down' | 'over' {
  if (m.kind !== 'level') return 'over';
  return stepOf({ program: m.toProgram, level: m.toLevel }) > stepOf({ program: m.fromProgram, level: m.fromLevel }) ? 'up' : 'down';
}

/** A check's day in the Philippines, "2026-12-16" (a move has a day, not a time). */
const dayPh = (iso: string) => new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 10);

/**
 * The level a child's last check or recorded move in the program gave; null when there is none. A check and a move of
 * the same day: the move, which is written after the child was checked.
 */
export function lastLevel(l: Learner, program: Literacy, checks: Assessment[], moves: Move[]): Level | null {
  const check = checks.filter((a) => a.learnerId === l.id && programOfCheck(a, l) === program).sort((a, b) => b.date.localeCompare(a.date))[0];
  const move = moves.filter((m) => m.learnerId === l.id && m.kind === 'level' && m.toProgram === program).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!check || !move) return check?.level ?? (move?.toLevel as Level | undefined) ?? null;
  return dayPh(check.date) > move.date ? check.level : (move.toLevel as Level);
}

/**
 * The name check (Plan 14, step 13; AHA's point 16 of 16 December 2026): names a teacher types, pastes or uploads, against
 * the children of their center in Pocket Lessons. Each child found says whether they come from AHA's Centralized Database.
 * It helps, and never stops anyone: without the server, or when it cannot be reached, the names stay as they are typed.
 */
import { DatabaseInfo, fmtDate } from './admin-models';
import { api, apiMode } from './api';

export interface TypedName {
  sur: string;
  first: string;
  mi: string;
}
/** A child in Students whose name is the same or similar. */
export interface NameMatch extends TypedName {
  id: string;
  /** "Halimbawa, Rosa M." */
  name: string;
  grade: number;
  classes: { name: string; program: string }[];
  /** In AHA's Centralized Database, with what its list says of the membership ("A.Y. 2025–2026 · Active"). */
  database: boolean;
  status: string;
  left: boolean;
}
export interface NameResult {
  /** found: one child has this name; several: more than one has; similar: some names are close; new: not found. */
  state: 'found' | 'several' | 'similar' | 'new';
  matches: NameMatch[];
}
export interface NameCheck {
  center: DatabaseInfo & { name: string };
  names: NameResult[];
}

/** Asks the server about up to 100 names; null when it cannot say (no server, no signal). */
export async function checkNames(names: TypedName[], trackerId?: string): Promise<NameCheck | null> {
  if (!apiMode || !names.length) return null;
  const body = names.slice(0, 100).map((n) => ({ sur: n.sur.trim().slice(0, 80), first: n.first.trim().slice(0, 120), mi: n.mi.trim().slice(0, 10) }));
  try {
    return await api.post<NameCheck>('/names/check', { names: body, ...(trackerId ? { trackerId } : {}) });
  } catch {
    return null;
  }
}

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .toLowerCase();
/** One text for a name, whatever its capitals, accents, dots and hyphens. */
export const nameId = (n: TypedName) => [n.sur, n.first, n.mi].map(plain).join('|');

/** The number of the earlier row with the same name, from 1; 0 when there is none. With another M.I. it is another child. */
export function repeatOf(names: TypedName[], i: number): number {
  const [sur, first, mi] = nameId(names[i]).split('|');
  const same = (n: TypedName) => {
    const [s, f, m] = nameId(n).split('|');
    return s === sur && f === first && (!m || !mi || m === mi);
  };
  return names.slice(0, i).findIndex(same) + 1;
}

/** Where a child is from: "In the Centralized Database", or only in Students. */
export const sourceOf = (m: NameMatch) => (m.database ? 'In the Centralized Database' : 'In Students');
/** What helps to recognise them: "Grade 4 · Sampaguita · A.Y. 2025–2026 · Active". */
export function aboutMatch(m: NameMatch): string {
  const classes = m.classes.map((c) => c.name).join(', ');
  return [m.grade ? `Grade ${m.grade}` : '', classes, m.status || (m.left ? 'Left the program' : '')].filter(Boolean).join(' · ');
}

/** What the names are checked against, in one line. */
export function checkedAgainst(c: NameCheck['center']): string {
  const list = `the Centralized Database of ${c.name}`;
  if (c.state === 'loaded') return `Checked against ${list} (${fmtDate(c.at)}, ${c.learners.toLocaleString('en-US')} learners) and the children in Students.`;
  const why = c.state === 'unbuilt' ? `The Centralized Database of ${c.name} is not built yet` : c.state === 'waiting' ? `The Centralized Database of ${c.name} is not loaded yet` : `AHA keeps no Centralized Database for ${c.name}`;
  return `${why}: names are checked against the children in Students.`;
}

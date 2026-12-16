/**
 * Reads AHA's Centralized Database from its Excel export (Plan 14, step 12): the sheet the learners are on, the row with
 * the headings, which column is which, and each learner's row. AHA's lists share one layout ("Achiever's Profile":
 * Affiliation, Enrolled AHA Programs, Guardian's Full Name…), with small differences from center to center. Pure
 * functions, tested with those heading rows. Only the details AHA allows are read (Plan 01).
 */
import type { ImportRow } from './admin-models';
import type { ReadSheet } from './xlsx-read';

export type ImportField =
  | 'center'
  | 'surname'
  | 'firstName'
  | 'middleInitial'
  | 'fullName'
  | 'status'
  | 'program'
  | 'section'
  | 'teacher'
  | 'grade'
  | 'school'
  | 'parentName'
  | 'phone'
  | 'address';

/** Headings that are about the guardian or a fetcher, never about the child. */
const ADULT = /\b(guardians?|parents?|fetchers?|mothers?|fathers?|emergency)\b/;

interface FieldInfo {
  key: ImportField;
  label: string;
  /** The headings to look for, the best first: AHA's own, then the usual ones. */
  words: string[];
  /** Never this column, even when a word is in its heading. */
  not?: RegExp;
}
export const IMPORT_FIELDS: FieldInfo[] = [
  { key: 'center', label: 'Learning center', words: ['affiliation', 'learning center', 'center', 'centre', 'lc', 'site', 'community'], not: /\bschedule\b/ },
  { key: 'surname', label: 'Surname', words: ['surname', 'last name', 'lastname', 'family name', 'apelyido'], not: ADULT },
  { key: 'firstName', label: 'First name', words: ['first name', 'firstname', 'given name', 'pangalan'], not: ADULT },
  { key: 'middleInitial', label: 'M.I.', words: ['m i', 'mi', 'middle initial', 'middle name'], not: ADULT },
  {
    key: 'fullName',
    label: 'Full name (one column)',
    words: ['achievers full name', 'full name', 'name', 'achievers name', 'name of achiever', 'name of learner', 'learner name', 'student name', 'learner', 'student', 'achiever'],
    not: ADULT,
  },
  { key: 'status', label: 'Membership status', words: ['membership status', 'status'], not: /\bvaccin/ },
  { key: 'program', label: 'Program', words: ['enrolled aha programs', 'aha programs', 'programs', 'program', 'programme', 'program name'] },
  { key: 'section', label: 'Section or class', words: ['section', 'class', 'group', 'class name', 'section name'], not: /\bage\b/ },
  { key: 'teacher', label: 'Teacher', words: ['teacher s assigned', 'teachers assigned', 'assigned teacher', 'teacher', 'facilitator', 'tutor', 'teacher name'] },
  { key: 'grade', label: 'Grade', words: ['grade level', 'grade', 'year level', 'baitang', 'gr'] },
  { key: 'school', label: 'School', words: ['school', 'school name', 'name of school', 'school attended', 'paaralan'], not: /\b(divisions?|office|region|year)\b/ },
  {
    key: 'parentName',
    label: "Parent's or guardian's name",
    words: ['guardians full name', 'guardian full name', 'parent guardian', 'parent or guardian', 'name of parent', 'parent name', 'parents name', 'guardians name', 'guardian name', 'guardian', 'parent'],
    not: /\b(surname|last name|first name|m i|middle|contact|number|phone|mobile|address)\b/,
  },
  {
    key: 'phone',
    label: "Parent's phone number",
    words: ['guardian contact number', 'guardians contact number', 'guardian contact no', 'parents contact number', 'contact number', 'contact no', 'mobile number', 'phone number', 'cellphone number', 'phone', 'mobile', 'cellphone', 'contact'],
    not: /\b(fetchers?|emergency|person|name|kid|child)\b/,
  },
  { key: 'address', label: 'Home address', words: ['full address', 'home address', 'address', 'tirahan'], not: /\be ?mail\b/ },
];

/** "Teacher/s Assigned \n(DO NOT HIDE)" → "teacher s assigned do not hide"; "Achiever's" → "achievers"; "M.I." → "m i". */
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Cells that say there is nothing: "N/A", "-", "none", and Excel's error words. */
const said = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return /^(n\s?\/\s?a|n\.\s?a\.?|none|wala|[-–—.]+|#[a-z0-9/]+[!?]?)$/i.test(t) ? '' : t;
};

const known = (row: string[]) => {
  const heads = new Set(row.map(norm));
  return IMPORT_FIELDS.filter((f) => f.words.some((w) => heads.has(w))).length;
};

/** The row with the headings: the first of the top 15 with three or more known ones (AHA's Tondo list starts on row 2); -1 for none. */
export const headingRow = (rows: string[][]) => rows.slice(0, 15).findIndex((r) => known(r) >= 3);

/** The learners' sheet: AHA's "Achiever's Profile", else a sheet named for learners, else the longest; only sheets with headings. */
export function learnersSheet(sheets: ReadSheet[]): number {
  const fit = sheets.map((s, i) => ({ i, name: norm(s.name), rows: s.rows.length })).filter((s) => headingRow(sheets[s.i].rows) >= 0);
  const longest = (list: typeof fit) => list.reduce<(typeof fit)[number] | null>((b, s) => (!b || s.rows > b.rows ? s : b), null);
  const pick = fit.find((s) => s.name === 'achievers profile') ?? longest(fit.filter((s) => /achiever|student|learner|bata/.test(s.name))) ?? longest(fit);
  return pick?.i ?? sheets.reduce((b, s, i) => (s.rows.length > sheets[b].rows.length ? i : b), 0);
}

/** Which column is which, guessed from the headings; -1 for a column the file does not have. */
export function guessColumns(headings: string[]): Record<ImportField, number> {
  const heads = headings.map(norm);
  const used = new Set<number>();
  const map = {} as Record<ImportField, number>;
  for (const f of IMPORT_FIELDS) {
    const free = (h: string, i: number) => !!h && !used.has(i) && !f.not?.test(h);
    let at = -1;
    for (const w of f.words) if (at < 0) at = heads.findIndex((h, i) => free(h, i) && h === w);
    // The word inside a longer heading: "UPDATE Teacher/s Assigned (DO NOT HIDE)".
    for (const w of f.words) if (at < 0 && w.length > 4) at = heads.findIndex((h, i) => free(h, i) && ` ${h} `.includes(` ${w} `));
    map[f.key] = at;
    if (at >= 0) used.add(at);
  }
  // In AHA's Smokey Mountain list the Surname column has no heading: the empty one just before First Name.
  const first = map.firstName;
  if (map.surname < 0 && first > 0 && !heads[first - 1]) map.surname = first - 1;
  return map;
}

/** Grade 1 to 12; 0 for a level Pocket Lessons has no grade for (Daycare, Kinder, ALS, "1st yr"); null when the cell is empty. */
export function gradeOf(text: string): number | null {
  const t = said(text);
  if (!t) return null;
  const n = Number(/\d+/.exec(t)?.[0] ?? 0);
  return /\b(yr|year)\b|kinder|day ?care|nursery|\bals\b/i.test(t) || n > 12 ? 0 : n;
}

/** "9170000001" → "09170000001": a spreadsheet drops the first 0 of a number. */
const phoneOf = (text: string) => said(text).replace(/(^|\D)(9\d{9})(?!\d)/g, '$10$2');

/** "M." → "M"; a whole middle name → its first letter. */
const initialOf = (text: string) => {
  const t = said(text);
  return (t.length > 2 && !t.endsWith('.') ? t[0] : t).replace(/\.$/, '');
};

/** "Dizon, Rosa M." or "Rosa M. Dizon" → its parts (a surname column, if there is one, wins). */
export function splitName(full: string, surname = ''): { surname: string; firstName: string; middleInitial: string } {
  let sur = surname;
  let rest = full.trim();
  if (rest.includes(',')) {
    const [a, ...b] = rest.split(',');
    sur = sur || a.trim();
    rest = b.join(' ').trim();
  }
  const parts = rest.split(/\s+/).filter(Boolean);
  const initial = () => (parts.length > 1 && /^[A-Za-zÑñ]\.?$/.test(parts[parts.length - 1]) ? parts.pop()!.replace('.', '') : '');
  let mi = initial();
  if (!mi && !sur && parts.length > 1) {
    sur = parts.pop()!;
    mi = initial();
  }
  return { surname: sur, firstName: parts.join(' '), middleInitial: mi };
}

/** The learners of a sheet, read with the chosen columns. Rows with no name are left out. */
export function readLearners(rows: string[][], headings: number, map: Record<ImportField, number>): ImportRow[] {
  const out: ImportRow[] = [];
  rows.forEach((r, i) => {
    if (i <= headings) return;
    const at = (f: ImportField) => (map[f] >= 0 ? (r[map[f]] ?? '') : '');
    const text = (f: ImportField) => said(at(f));
    let name = { surname: text('surname'), firstName: text('firstName'), middleInitial: initialOf(at('middleInitial')) };
    if (!name.firstName && text('fullName')) name = splitName(text('fullName'), name.surname);
    if (!name.firstName && !name.surname) return;
    out.push({
      sheetRow: i + 1,
      ...name,
      center: text('center'),
      program: text('program'),
      section: text('section'),
      teacher: text('teacher'),
      grade: gradeOf(at('grade')),
      school: text('school'),
      parentName: text('parentName'),
      phone: phoneOf(at('phone')),
      address: text('address'),
      status: text('status'),
    });
  });
  return out;
}

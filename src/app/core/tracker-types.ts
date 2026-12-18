/**
 * AHA's programs that keep a tracker, set out like AHA's Drive folders (Plan 13): ACADS, SP, SSS and General. The
 * type decides the tracker's columns and the AHA file it exports to. The server says which types can be started now
 * and which of AHA's files it has (GET /trackers/meta); this list is what the pages show until it answers.
 */
export type Folder = 'ACADS' | 'SP' | 'SSS' | 'General';

export interface FolderInfo {
  key: Folder;
  /** What AHA keeps in it. */
  holds: string;
}

export const FOLDERS: FolderInfo[] = [
  { key: 'ACADS', holds: 'TaRL Literacy, TaRL Numeracy and Alpabasa' },
  { key: 'SP', holds: 'Arts, Dance, Basic Computer and Digital Lipad' },
  { key: 'SSS', holds: 'ABKS and Suporta Eskwela Club' },
  { key: 'General', holds: 'Super Parents’ volunteering' },
];

export interface TrackerTypeInfo {
  key: string;
  program: string;
  folder: Folder;
  /** AHA's group inside the folder: TaRL Literacy holds TaRL Pagbasa and TaRL Reading. */
  group?: string;
  /** One line about the program, for choosing it. */
  note: string;
  /** It can be started now; the others are being prepared. */
  ready: boolean;
  /** The session columns AHA's file has for a class (Digital Lipad's batch: 12), when it has fewer than a school year's. */
  sessions?: number;
  /** ABKS and Suporta Eskwela Club: Super Parents are the rows, from the family records (Plan 13, Phase 3). */
  parents?: boolean;
  /** AHA's file it exports to, and whether the server has it. */
  file: string;
  fileOnServer: boolean;
  /** The rounds its sheet has (Baseline, Midline, Endline), whose months the administrator sets (Plan 13, step 16). */
  rounds?: ('bl' | 'ml' | 'el')[];
}

/**
 * The months of the rounds (Plan 13, step 16). AHA's answer to Q13: they depend on the implementation cycle, but are
 * usually Baseline in June, Midline in September or October, and Endline in November or December. The administrator
 * changes them for each program and school year (Programs and school years); the trackers show them under the round
 * headings, on screen only. The server checks the same list.
 */
export const ROUND_NAMES = { bl: 'Baseline', ml: 'Midline', el: 'Endline' } as const;
export const ROUND_MONTHS = { bl: 'June', ml: 'September–October', el: 'November–December' } as const;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** One month, or two in a row ("September–October"), in AHA's year from June. */
export const MONTH_CHOICES: string[] = Array.from({ length: 12 }, (_, i) => (5 + i) % 12).flatMap((m) => [MONTHS[m], `${MONTHS[m]}–${MONTHS[(m + 1) % 12]}`]);

export const TRACKER_TYPES: TrackerTypeInfo[] = [
  { key: 'tarl-pagbasa', program: 'TaRL Pagbasa', folder: 'ACADS', group: 'TaRL Literacy', note: 'Filipino reading · Beginner to Maikling Kwento na may Pang-unawa', ready: true, file: '', fileOnServer: false, rounds: ['bl', 'ml', 'el'] },
  { key: 'tarl-reading', program: 'TaRL Reading', folder: 'ACADS', group: 'TaRL Literacy', note: 'English reading · the same six levels, in English', ready: true, file: '', fileOnServer: false, rounds: ['bl', 'ml', 'el'] },
  { key: 'tarl-numeracy', program: 'TaRL Numeracy', folder: 'ACADS', note: 'Numeracy · Beginner to Word Problem', ready: true, file: '', fileOnServer: false, rounds: ['bl', 'ml', 'el'] },
  { key: 'alpabasa', program: 'Alpabasa', folder: 'ACADS', note: 'Reading readiness · Developing, Exploring, Reading-Ready Learner', ready: true, file: '', fileOnServer: false, rounds: ['bl', 'el'] },
  { key: 'arts', program: 'Arts', folder: 'SP', sessions: 85, note: 'Attendance and scores · SEL, Performance, Teacher’s Observation', ready: true, file: '', fileOnServer: false },
  { key: 'dance', program: 'Dance', folder: 'SP', sessions: 85, note: 'Attendance and scores · SEL, Performance, Teacher’s Observation', ready: true, file: '', fileOnServer: false },
  { key: 'basic-computer', program: 'Basic Computer', folder: 'SP', sessions: 60, note: 'Attendance and five areas scored 1 to 4, Baseline and Endline', ready: true, file: '', fileOnServer: false, rounds: ['bl', 'el'] },
  { key: 'digital-lipad', program: 'Digital Lipad', folder: 'SP', sessions: 12, note: 'Attendance in batches of 12 sessions', ready: true, file: '', fileOnServer: false },
  { key: 'abks', program: 'ABKS', folder: 'SSS', sessions: 10, parents: true, note: 'Abante Babae Kapehan · Super Parents by Kababaihan Group', ready: true, file: '', fileOnServer: false },
  { key: 'suporta-eskwela', program: 'Suporta Eskwela Club', folder: 'SSS', sessions: 10, parents: true, note: 'Super Parents with their assigned AHA teacher', ready: true, file: '', fileOnServer: false },
];

/** A tracker in the Trackers list (GET /trackers). */
export interface TrackerRow {
  id: string;
  type?: string;
  program: string;
  title: string;
  ownerName: string;
  centerId: string;
  center: string;
  /** Its class sheets are linked to classes (Plan 02), and its school year ("2026-2027"). */
  linked?: boolean;
  schoolYear?: string | null;
  /** Its class sheets, and its achievers (named rows, not Dropped). */
  classes?: number;
  achievers?: number;
  updatedAt: string;
  /** The teacher who keeps it, the Center Lead or an administrator may move it to the Trash (14 Dec). */
  canTrash?: boolean;
}

/** A tracker in the Trash (GET /trackers/trash): restored, or deleted for good, from there. */
export interface TrashedTracker {
  id: string;
  type?: string;
  program: string;
  title: string;
  ownerName: string;
  centerId: string;
  center: string;
  schoolYear?: string | null;
  classes?: number;
  achievers?: number;
  trashedAt: string;
}

/**
 * A tracker open on the Trackers page (GET /trackers/:id/preview?today=): each class sheet's last class days up to
 * today and its first achievers, counted as the tracker page counts them.
 */
export interface TrackerPreview {
  id: string;
  today: string;
  /** The class sheet it opens on: the one being marked today, else the one marked last. */
  open: string | null;
  sections: PreviewSection[];
}
export interface PreviewSection {
  key: string;
  name: string;
  /** Achievers in the class today. */
  achievers: number;
  /** The last class days up to today (YYYY-MM-DD), and each one's state: marked, today, cancelled (CDT) or not marked. */
  dates: string[];
  states: ('held' | 'today' | 'off' | 'blank')[];
  /** Today's marking, on a class day. */
  today: { marked: number; of: number } | null;
  /** The last class day with marks. */
  last: string | null;
  /** This month so far: present, over the achievers' class days that have marks. */
  month: { p: number; n: number };
  /** The first achievers: one letter per day shown (P, E, A, "." not marked, "-" not in the class), and the month. */
  rows: { no: number; name: string; marks: string; p: number; n: number }[];
}

/** What the server says about the types (GET /trackers/meta). */
export interface TrackerMeta {
  schoolYear: string | null;
  types: { key: string; program: string; folder: Folder; ready: boolean; file: string; fileOnServer: boolean }[];
  volunteering: { file: string; fileOnServer: boolean };
}

/** The types with the server's word on which can be started and which AHA files it has. */
export function typesWith(meta: TrackerMeta | null): TrackerTypeInfo[] {
  return TRACKER_TYPES.map((t) => {
    const m = meta?.types.find((x) => x.key === t.key);
    return m ? { ...t, ready: m.ready, file: m.file, fileOnServer: m.fileOnServer } : t;
  });
}

/** A tracker's type; trackers made before types follow their program's name (TaRL Pagbasa, Reading or Numeracy). */
export function typeKeyOf(t: { type?: string | null; program: string }): string {
  if (t.type && TRACKER_TYPES.some((x) => x.key === t.type)) return t.type;
  if (/numeracy/i.test(t.program)) return 'tarl-numeracy';
  if (/reading/i.test(t.program)) return 'tarl-reading';
  return 'tarl-pagbasa';
}

export const typeInfo = (key: string): TrackerTypeInfo => TRACKER_TYPES.find((t) => t.key === key) ?? TRACKER_TYPES[0];

/** "2026-2027" as AHA writes it: "2026–2027". */
export const ayLabel = (y: string | null | undefined) => (y ? y.replace('-', '–') : '');

/** Where a name is on the trackers: a class sheet of one tracker (18 Dec, the Learners page). */
export interface RosterPlace {
  trackerId: string;
  title: string;
  sheet: string;
  sheetName: string;
  owner: string;
}

/** GET /trackers/roster: the class sheets each child is on, and the names that match no child in Students yet. */
export interface TrackerRoster {
  on: Record<string, RosterPlace[]>;
  waiting: { centerId: string; center: string; name: string; places: RosterPlace[] }[];
}

import { ClassRequest } from './class-request';
import type { PhoneRequestSummary } from './phone-codes';
import type { Level } from './models';
import type { Change, Off, OldClass } from './people';

/** What the administrator screens show. The API (`/api/v1/admin/*`) and the browser-only preview return the same shapes. */

export type StaffRoleKey = 'TEACHER' | 'FACILITATOR' | 'PROGRAM_STAFF' | 'ME_OFFICER';
export const STAFF_ROLES: { key: StaffRoleKey; label: string }[] = [
  { key: 'TEACHER', label: 'Teacher' },
  { key: 'FACILITATOR', label: 'Facilitator' },
  { key: 'PROGRAM_STAFF', label: 'Center Lead' },
  { key: 'ME_OFFICER', label: 'M&E Officer' },
];
/** What each role opens (AHA's answer to Q4), shown beside the role list. */
export const ROLE_HELP: Record<StaffRoleKey, string> = {
  TEACHER: 'Their own classes, lessons and trackers.',
  FACILITATOR: 'Their own classes, lessons and trackers.',
  PROGRAM_STAFF: "Every class, lesson and tracker of their center, and approves teachers' monthly hours.",
  ME_OFFICER: 'Opens and edits the trackers of the centers they follow.',
};

/** Avatars a child can pick on the phone (the same set as the mobile app). Children never have photos. */
export const AVATARS = ['butterfly', 'owl', 'fish', 'bird', 'carabao', 'rooster', 'teddy-bear', 'hibiscus', 'robot', 'rocket', 'kite', 'sun-face'] as const;

export interface AdminCenter {
  id: string;
  name: string;
  invitationCode: string;
  invitationActive: boolean;
  /** A labelled computer voice may stand in for pages a teacher has not recorded yet. */
  computerVoice?: boolean;
  /** A speech service is set up on the server, so the switch can be used. */
  computerVoiceReady?: boolean;
  staff: number;
  classes: number;
  families: number;
  children: number;
}

export interface AdminStaff {
  id: string;
  name: string;
  email: string;
  role: string;
  roleKey: StaffRoleKey;
  centerId: string;
  center: string;
  active: boolean;
  /** The classes this teacher teaches (names, and ids for "Give a class"). */
  classes: string[];
  classIds: string[];
  /** The children of those classes, each counted once. */
  children?: number;
  /** An M&E Officer's centers (their own center first). */
  followCenterIds?: string[];
  followCenters?: string[];
  /** Invited by the administrator and has not used the setup link yet. */
  setupPending: boolean;
  createdAt: string;
  /** What they asked for ("Ask your administrator"), until they are put on another class. */
  request?: (ClassRequest & { at: string }) | null;
  change?: Change | null;
  inactive?: (Off & { classes: OldClass[]; records: KeptRecords & { sessions: number }; canDelete: boolean }) | null;
}

/** What someone inactive, or an inactive class, keeps in Pocket Lessons. */
export interface KeptRecords {
  trackers: number;
  minutes: number;
  lessons: number;
}

export interface SetupLinkInfo {
  token: string;
  url: string;
  expiresAt: string;
}

export interface AdminClass {
  id: string;
  centerId: string;
  center: string;
  name: string;
  program: string;
  level: string;
  schedule: string;
  /** Its teachers (any number, all equal), first assigned first. */
  teacherIds: string[];
  teachers: string[];
  /** The school year's id, for example "2026-2027". */
  schoolYear?: string | null;
  /** Children enrolled (a child can be in several classes). */
  children: number;
  /** When each of its teachers joined, in the same order. */
  teachersSince?: string[];
  /** The day its last teacher left (YYYY-MM-DD); null: it has one, or never had one. */
  noTeacherSince?: string | null;
  createdAt?: string;
  change?: Change | null;
  /** Its teachers and children are remembered, to give them back. */
  inactive?: (Off & { teachers: { id: string; name: string }[]; kids: string[]; records: KeptRecords & { any: boolean }; canDelete: boolean }) | null;
}

/** A program on the administrator's list (Plan 02). Each class belongs to one. */
export interface Program {
  id: string;
  name: string;
  active?: boolean;
  sortOrder?: number;
  classes?: number;
}

/**
 * The class form's program choices: the administrator's list, with the class's own older program name first when
 * it is not on the list (classes made before the list, e.g. "TaRL English"). The class saves with it unchanged
 * (the server allows that); picking a listed program replaces it, and the older name stays to pick back.
 */
export function programChoices(listed: string[], older: string): string[] {
  return older && !listed.includes(older) ? [older, ...listed] : listed;
}

/** AHA's school year: June to March, re-enrollment in January, summer in April and May. */
export interface SchoolYear {
  id: string;
  label: string;
  startsOn: string;
  endsOn: string;
  reenrollOn: string | null;
  summerFrom: string | null;
  summerTo: string | null;
  current: boolean;
  /**
   * Each program's round months in this year, by tracker type (Plan 13, step 16): the administrator's, else AHA's usual
   * months (Q13). Only the programs whose trackers have rounds.
   */
  rounds?: Record<string, Partial<Record<Round, string>>>;
}
export type SchoolYearInput = Omit<SchoolYear, 'id' | 'rounds'>;
export type Round = 'bl' | 'ml' | 'el';

/** Dropped, Withdrawn and Inactive each keep the reason and the date, so AHA's monthly report can count them (Q24). */
export type EnrollStatus = 'active' | 'finished' | 'dropped' | 'withdrawn' | 'inactive' | 'moved';
export const ENROLL_LABEL: Record<EnrollStatus, string> = {
  active: 'Active',
  finished: 'Finished',
  dropped: 'Dropped',
  withdrawn: 'Withdrawn',
  inactive: 'Inactive',
  moved: 'Moved',
};
export const OUT_STATUSES: EnrollStatus[] = ['dropped', 'withdrawn', 'inactive'];

/** A child's place in one class. */
export interface Enrollment {
  id: string;
  classId: string;
  className: string;
  program: string;
  schoolYear: string | null;
  status: EnrollStatus;
  startedOn: string;
  endedOn: string | null;
  reason: string;
}

/** "Dizon, Rosa M." as AHA writes names; just the first name when there is no surname. */
export function formalName(c: { name: string; surname?: string | null; middleInitial?: string | null }): string {
  const mi = (c.middleInitial ?? '').replace(/\.$/, '');
  return c.surname ? `${c.surname}, ${c.name}${mi ? ` ${mi}.` : ''}` : c.name;
}

/** One student row read from AHA's Centralized Database export. */
export interface ImportRow {
  sheetRow: number;
  center: string;
  program: string;
  section: string;
  teacher: string;
  surname: string;
  firstName: string;
  middleInitial: string;
  grade: number | null;
  school: string;
  parentName: string;
  phone: string;
  address: string;
  /** AHA's Membership Status, as the cell has it ("A.Y. 2025 - 2026 - Active"). */
  status: string;
  skip?: boolean;
  /** The child in Students who this row is, chosen because the names are similar. */
  sameAs?: string;
}
/** What the server says each row would become. */
export interface ImportPreviewRow {
  sheetRow: number;
  name: string;
  centerId: string | null;
  center: string;
  program: string;
  section: string;
  classId: string | null;
  teacher: string;
  parentName: string;
  /** The latest membership status ("A.Y. 2025–2026 · Active"). */
  status: string;
  /** The child is in Students already: no second one is made. */
  duplicateOf: { id: string; name: string } | null;
  /** Children in Students with a similar name: the administrator chooses. */
  similar: { id: string; name: string; grade: number }[];
  sameAsRow: number | null;
  familyId: string | null;
  problems: string[];
  notes: string[];
}
export interface ImportResult {
  children: number;
  /** Children who were in Students already, now marked as in the Centralized Database. */
  matched: number;
  families: number;
  classes: number;
  enrollments: number;
  skipped: number;
}

/** The state of a center's Centralized Database (Plan 14, step 14). */
export interface DatabaseInfo {
  /** waiting: not loaded yet; unbuilt: AHA's file cannot be opened yet; none: AHA keeps no list for this center. */
  state: 'loaded' | 'waiting' | 'unbuilt' | 'none';
  at: string | null;
  learners: number;
}
/** One of AHA's masterlists, or (others) a center AHA keeps none for. */
export interface DatabaseList extends DatabaseInfo {
  key: string;
  name: string;
  code: string;
  centerId: string | null;
}
export interface DatabaseState {
  lists: DatabaseList[];
  others: DatabaseList[];
}
export const DATABASE_LABEL: Record<DatabaseInfo['state'], string> = { loaded: 'Loaded', waiting: 'Not loaded yet', unbuilt: 'Not built yet', none: 'No list' };
/** "16 Dec 2026 · 364 learners", or why there is nothing to check against yet. */
export function describeDatabase(d: DatabaseInfo): string {
  if (d.state === 'loaded') return `${fmtDate(d.at)} · ${d.learners.toLocaleString('en-US')} ${d.learners === 1 ? 'learner' : 'learners'}`;
  if (d.state === 'unbuilt') return "AHA's file for this center cannot be opened yet.";
  return d.state === 'waiting' ? 'Its Excel export has not been brought in yet.' : 'AHA keeps no Centralized Database for this center.';
}

export interface FamilyChild {
  id: string;
  name: string;
  surname?: string;
  middleInitial?: string;
  /** Every class the child is in now. */
  classIds?: string[];
  grade: number;
  avatar: string | null;
  classId: string | null;
  addedBy: string;
  left: boolean;
  /** The school the child attends, and AHA's paper assent form. */
  school?: string;
  assentSigned?: boolean;
  assentSignedOn?: string | null;
}

/** The parent's answers on the phone's consent screen. */
export interface PhoneConsent {
  at: string;
  progress: boolean;
  voice: boolean;
  visits: boolean;
}

export interface AdminFamily {
  id: string;
  centerId: string;
  center: string;
  parentName: string;
  phone: string;
  address?: string;
  /** The date on AHA's paper consent form (YYYY-MM-DD), once signed. */
  consentSignedOn?: string | null;
  phoneConsent?: PhoneConsent | null;
  activated: boolean;
  activatedAt: string | null;
  codeWaiting: boolean;
  codeExpiresAt: string | null;
  /** The family has no phone (Hub Mode at the center), as the administrator said when making codes. */
  noPhone?: boolean;
  pinSet: boolean;
  pinResetAt: string | null;
  children: FamilyChild[];
  createdAt?: string;
  change?: Change | null;
  /** The children made inactive with the family, each with the classes they were in. */
  inactive?: (Off & { children: { id: string; classes: OldClass[] }[]; canDelete: boolean }) | null;
}

export interface ActivationCodeInfo {
  code: string;
  expiresAt: string;
}

export interface AdminStudent {
  id: string;
  name: string;
  surname?: string;
  middleInitial?: string;
  /** The classes the child is in or was in (a child can be in several programs). */
  enrollments?: Enrollment[];
  grade: number;
  level: string;
  /** The level in each of AHA's literacy programs (core/literacy.ts); none: not assessed in it yet. */
  pagbasaLevel?: Level | null;
  readingLevel?: Level | null;
  avatar: string | null;
  centerId: string;
  center: string;
  classId: string | null;
  className: string | null;
  familyId: string | null;
  parentName: string | null;
  school?: string;
  assentSigned?: boolean;
  /** The date of the parent's paper consent form, if signed. */
  parentConsent?: string | null;
  addedBy: string;
  reviewed: boolean;
  left: boolean;
  createdAt: string;
  change?: Change | null;
  inactive?: (Off & { classes: OldClass[]; canDelete: boolean }) | null;
}

export interface AuditEntry {
  id: string;
  at: string;
  user: string;
  center: string;
  action: string;
  entity: string;
  entityId: string;
}

/** A teacher who asked for a class ("Ask your administrator"): their first, or one more. */
export interface WaitingTeacher {
  id: string;
  name: string;
  centerId: string;
  center: string;
  requestedAt: string;
  /** The class's name, program, reading level, days and time they asked for. */
  request?: ClassRequest;
  /** The classes they have already. */
  classes: number;
  /** Their lessons that cannot go out because they have no class. */
  lessonsWaiting: number;
}

export interface AdminOverview {
  counts: { centers: number; staff: number; families: number; children: number; classes: number };
  recent: AuditEntry[];
  waitingForClass?: WaitingTeacher[];
  /** Teachers' requests from a tracker for the phone app's codes, still open (18 Dec). */
  phoneRequests?: PhoneRequestSummary[];
}

export interface StaffInput {
  name: string;
  email: string;
  centerId: string;
  role: StaffRoleKey;
  followCenterIds?: string[];
}

export interface ClassInput {
  centerId: string;
  name: string;
  program: string;
  level: string;
  schedule: string;
  teacherIds: string[];
  schoolYear?: string | null;
}

export interface FamilyInput {
  centerId: string;
  parentName: string;
  phone: string;
  address?: string;
  consentSignedOn?: string | null;
  children: {
    name: string;
    surname?: string;
    middleInitial?: string;
    grade: number;
    classId: string | null;
    avatar: string | null;
    school?: string;
    assentSigned?: boolean;
    /** A child already in Students who joins this family (no second record). */
    useId?: string;
    /** A different child with the same name as one already in Students. */
    notSame?: boolean;
  }[];
}

/** Making someone or a class inactive: the reason, the day it starts (YYYY-MM-DD), and a note. */
export interface OffInput {
  reason: string;
  day: string;
  note: string;
}
/** Active again, at the old center or a new one. */
export interface StaffOn {
  centerId: string;
  classIds: string[];
  day: string;
}
export interface FamilyOn {
  centerId: string;
  /** The children who are active again, each with the classes chosen for them. */
  children: { id: string; classIds: string[] }[];
  day: string;
}
export interface ClassOn {
  centerId: string;
  teacherIds: string[];
  childIds: string[];
  day: string;
}
/** What the server answers (409) when the email of a new account belongs to someone inactive. */
export interface InactiveAccount {
  id: string;
  name: string;
  centerId: string;
  center: string;
  since: string | null;
}

/** The parent's details and AHA's paper forms. */
export interface FamilyPatch {
  parentName?: string;
  phone?: string;
  address?: string;
  consentSignedOn?: string | null;
  children?: { id: string; school?: string; assentSigned?: boolean; surname?: string; middleInitial?: string }[];
}

/** Plain-language wording for audit entries, for example "invite" + "user" → "Invited a teacher". */
export function describeAudit(e: Pick<AuditEntry, 'action' | 'entity'>): string {
  const thing: Record<string, string> = {
    user: 'a staff member',
    center: 'a center',
    class: 'a class',
    family: 'a family',
    learner: 'a child',
    lesson: 'a lesson',
    unit: 'a story unit',
    assessment: 'an assessment',
    media: 'a recording or picture',
    'teacher-classes': "a teacher's classes",
    program: 'a program',
    'school-year': 'a school year',
    enrollment: "a child's class",
    tracker: 'a tracker',
    'alpabasa-test': 'an Alpabasa test',
    'numeracy-check': 'a numeracy check',
    'assessment-tool': 'an assessment tool',
    report: 'a report',
    result: 'a result',
    session: 'a session',
    'sent-work': "a parent's photo or recording",
    'routine-times': 'the suggested part times',
  };
  const what = thing[e.entity] ?? e.entity;
  switch (e.action) {
    case 'invite':
      return 'Invited a teacher with a setup link';
    case 'new-setup-link':
      return 'Made a new setup link';
    case 'deactivate':
      return `Made ${what} inactive`;
    case 'reactivate':
      return `Made ${what} active again`;
    case 'erase':
      return `Erased the details of ${what} at the parent's request`;
    case 'new-invitation-code':
      return "Made a new teacher invitation code";
    case 'invitation-on':
      return 'Turned the invitation code on';
    case 'invitation-off':
      return 'Turned the invitation code off';
    case 'new-activation-code':
      return 'Made a new activation code';
    case 'reset-pin':
      return "Reset a parent's PIN";
    case 'activate':
      return "A family's phone was linked with its code";
    case 'review':
      return 'Marked a child added by a parent as seen';
    case 'left':
      return 'Marked a child as left';
    case 'consent':
      return "Recorded a family's paper consent form";
    case 'enrol':
      return 'Enrolled a child in a class';
    case 'dropped':
      return 'Marked a child as dropped from a class';
    case 'withdrawn':
      return 'Marked a child as withdrawn from a class';
    case 'inactive':
      return 'Marked a child as inactive in a class';
    case 'import':
      return `Imported ${what} from the Centralized Database`;
    case 'database-load':
      return "Loaded a center's Centralized Database";
    case 'set-current':
      return 'Made a school year the current one';
    case 'round-months':
      return "Changed the round months of a school year's programs";
    case 'tracker-link':
      return "Linked a tracker's rows to children";
    case 'move-level':
      return 'Recorded a move up a level';
    case 'move-program':
      return 'Recorded a move to another program';
    case 'move-remove':
      return 'Took back a recorded move';
    case 'tool-edit':
      return 'Edited an assessment tool';
    case 'tool-original':
      return "Brought back AHA's original of an assessment tool";
    case 'create':
      return `Added ${what}`;
    case 'update':
      return `Changed ${what}`;
    case 'delete':
      return ['user', 'class', 'family', 'learner'].includes(e.entity) ? `Deleted ${what} for good` : `Removed ${what}`;
    case 'class-request':
      return 'Asked for a class';
    case 'class-request-back':
      return 'Took back a request for a class';
    case 'phone-request':
      return 'Asked for phone codes for a tracker’s children';
    case 'phone-request-back':
      return 'Took back a request for phone codes';
    case 'phone-request-done':
      return 'Finished a request for phone codes';
    case 'publish':
    case 'publish-anyway':
      return `Published ${what}`;
    case 'send':
      return `Changed which classes get ${what}`;
    case 'trash':
      return `Moved ${what} to the Trash`;
    case 'restore':
      return `Restored ${what} from the Trash`;
    case 'unpublish':
      return `Unpublished ${what}`;
    case 'archive':
      return `Archived ${what}`;
    case 'unarchive':
      return `Brought ${what} back from the Archive`;
    case 'copy':
      return `Made a copy of ${what}`;
    // Live QA run of 23 Dec 2026 (P-13): every other action the server writes, in plain words too.
    case 'tracker-create':
      return 'Made a tracker';
    case 'tracker-export':
      return "Exported a tracker as AHA's file";
    case 'tracker-trash':
      return 'Moved a tracker to the Trash';
    case 'tracker-restore':
      return 'Brought a tracker back from the Trash';
    case 'tracker-delete':
      return 'Deleted a tracker for good';
    case 'tracker-finisher-enrol':
      return 'Enrolled an Alpabasa finisher in a class';
    case 'alpabasa-export':
      return "Exported a center's Alpabasa tests";
    case 'volunteers-export':
      return "Exported a center's Super Parents tracker";
    case 'attendance-phone':
      return 'Took attendance on the phone';
    case 'paper-check':
      return 'Checked a paper activity';
    case 'report-export':
      return 'Downloaded a report';
    case 'report-partners':
      return "Changed a center's community partners";
    case 'report-targets':
      return "Set a center's report targets";
    case 'session-add':
      return 'Added a session to a time log';
    case 'session-change':
      return 'Changed a session in a time log';
    case 'session-remove':
      return 'Removed a session from a time log';
    case 'session-phone':
      return 'Sent sessions and Super Parents check-ins from the phone';
    case 'time-submit':
      return 'Submitted a month for approval';
    case 'time-approve':
      return "Approved a teacher's month";
    case 'time-reopen':
      return "Reopened a teacher's month";
    case 'visit-add':
      return 'Recorded a Super Parent visit from the phone';
    case 'visit-fix':
      return 'Corrected a Super Parent visit from the phone';
    case 'super-parent-edit':
      return "Changed a Super Parent's details";
    case 'hub-pack':
      return "Got a teacher's phone ready for Hub Mode";
    case 'hub-results':
      return 'Sent results collected in Hub Mode';
    case 'hub-work':
      return 'Sent a photo or recording collected in Hub Mode';
    case 'move-center':
      return `Moved ${what} to another center`;
    case 'computer-voice':
      return 'Made a recording with the computer voice';
    case 'computer-voice-on':
      return 'Turned the computer voice on for a center';
    case 'computer-voice-off':
      return 'Turned the computer voice off for a center';
    case 'trash-expired':
      return `Deleted ${what} for good after 30 days in the Trash`;
    default:
      return `${e.action} ${what}`;
  }
}

/** The child's avatar shown as an emoji in the portal (the phone shows the 3D picture). */
export const AVATAR_EMOJI: Record<string, string> = {
  butterfly: '🦋',
  owl: '🦉',
  fish: '🐟',
  bird: '🐦',
  carabao: '🐃',
  rooster: '🐓',
  'teddy-bear': '🧸',
  hibiscus: '🌺',
  robot: '🤖',
  rocket: '🚀',
  kite: '🪁',
  'sun-face': '🌞',
};
export const avatarEmoji = (a: string | null | undefined) => (a && AVATAR_EMOJI[a]) || '🙂';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "21 Nov 2026" */
export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
/** "21 Nov 2026, 3:05 PM" */
export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours() % 12 || 12;
  return `${fmtDate(iso)}, ${h}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
}
/** "just now", "5 min ago", "3 hours ago", "2 days ago" */
export function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} hour${s < 7200 ? '' : 's'} ago`;
  const d = Math.floor(s / 86_400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** What the administrator can change about a teacher or staff member. Another center: inactive first, then active there. */
export interface StaffPatch {
  name?: string;
  email?: string;
  role?: StaffRoleKey;
  active?: boolean;
  centerId?: string;
  followCenterIds?: string[];
}

/** What the administrator can change about a child. */
export interface StudentPatch {
  name?: string;
  surname?: string;
  middleInitial?: string;
  grade?: number;
  avatar?: string | null;
  classId?: string | null;
  /** Another learning center: the child moves there with the whole family. */
  centerId?: string;
  left?: boolean;
  school?: string;
  assentSigned?: boolean;
  /** The level in AHA's two literacy programs; null: not assessed yet. */
  pagbasaLevel?: Level | null;
  readingLevel?: Level | null;
}

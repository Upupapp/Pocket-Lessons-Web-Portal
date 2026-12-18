/**
 * Phone codes asked for from a tracker (18 Dec 2026): a teacher asks the administrator to set up the phone app for the
 * children on a tracker who do not have it yet; the administrator makes one 6-digit code per family in one go and
 * prints them as slips. A code is for a family (the parent's phone), never for a child.
 */

/** linked: on a linked phone; nophone: the family has no phone (Hub Mode at the center); coded: given a code since the
 * request; waiting: a code is made, not used yet; code: no code that works; parent: in Students without a family; new: not
 * in Students yet. */
export type PhoneState = 'linked' | 'nophone' | 'coded' | 'waiting' | 'code' | 'parent' | 'new';

export const PHONE_STATE: Record<PhoneState, string> = {
  linked: 'Phone linked',
  nophone: 'No phone · Hub Mode',
  coded: 'Code made',
  waiting: 'Code made · not used yet',
  code: 'In Students · no code yet',
  parent: 'In Students · no parent yet',
  new: 'Not in Students yet',
};

/** GET /trackers/:id/phones: the tracker's children and the phone app. */
export interface TrackerPhones {
  total: number;
  linked: number;
  askable: { sheet: string; sheetName: string; sur: string; first: string; mi: string; state: PhoneState; inStudents: boolean }[];
  requests: { id: string; requestedAt: string; by: string; note: string; children: number; done: number; canTakeBack: boolean }[];
}

/** On the administrator's overview: an open request. */
export interface PhoneRequestSummary {
  id: string;
  centerId: string;
  center: string;
  teacher: string;
  trackerId: string | null;
  trackerTitle: string;
  requestedAt: string;
  note: string;
  children: number;
  waiting: number;
  notInStudents: number;
}

export interface PhoneRequestItem {
  index: number;
  name: string;
  sheetName: string;
  state: PhoneState;
  learnerId: string | null;
  grade: number;
  family: { id: string; parentName: string; phone: string; codeUntil: string | null } | null;
  similar: { id: string; name: string; grade: number; parentName: string | null }[];
}

/** A family of the center, for a parent's name typed in the review that is one of them. */
export interface CenterFamily {
  id: string;
  parentName: string;
  children: string[];
  linked: boolean;
  noPhone: boolean;
  codeUntil: string | null;
}

export interface PhoneRequestDetail extends Omit<PhoneRequestSummary, 'children' | 'waiting' | 'notInStudents'> {
  done: boolean;
  items: PhoneRequestItem[];
  families: CenterFamily[];
}

/** A name as the server compares parents' names: no accents, dots or commas, one space, small letters. */
export function nameKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** What the administrator sends for a chosen child. */
export interface PhoneCodeItem {
  index: number;
  sameAs?: string;
  parentName?: string;
  /** The parent's name is a family in Students: the one chosen. */
  familyId?: string;
  /** Another parent with the same name as a family in Students. */
  newFamily?: boolean;
  phone?: string;
  noPhone?: boolean;
}

/** One printed slip: a family's code for the parent's phone. */
export interface CodeSlip {
  familyId: string;
  center: string;
  parentName: string;
  children: string[];
  code: string;
  expiresAt: string;
}

export interface PhoneCodesResult {
  slips: CodeSlip[];
  /** Families whose phone is linked already: the children appear on it, no code is needed. */
  onPhone: string[];
  /** Families without a phone: the children are added, no code is made. */
  noPhone: string[];
  problems: { name: string; why: string }[];
  added: number;
  done: boolean;
}

/** "482 917" */
export const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

const day = (iso: string) => new Date(iso).toLocaleDateString('en-PH', { day: 'numeric', month: 'long', year: 'numeric' });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The slips as a page of their own, to print or save as a PDF: one slip per family, with a cut line between them. */
export function slipsPage(slips: CodeSlip[]): string {
  const one = (s: CodeSlip) => `
  <section class="slip">
    <p class="top"><b>Pocket Lessons</b> · ${esc(s.center)}</p>
    <p class="for">Activation code for the phone of <b>${esc(s.parentName)}</b></p>
    <p class="kids">${s.children.length === 1 ? 'Child' : 'Children'}: ${esc(s.children.join(' · '))}</p>
    <p class="code">${esc(spaced(s.code))}</p>
    <p class="until">Valid until ${esc(day(s.expiresAt))} · works one time</p>
    <ol>
      <li>Open <b>Pocket Lessons</b> on the phone and choose <b>Parent and child</b>.</li>
      <li>Type this code. Then choose your own 3-digit PIN.</li>
    </ol>
    <p class="fil">Buksan ang Pocket Lessons, piliin ang <b>Magulang at anak</b>, at ilagay ang code na ito. Isang beses lang ito gagana.</p>
  </section>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Activation codes · Pocket Lessons</title><style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 16px; font: 13px/1.45 "Segoe UI", system-ui, sans-serif; color: #141b18; }
  .note { margin: 0 0 10px; font-size: 12px; color: #5d6964; }
  .slips { display: grid; grid-template-columns: 1fr 1fr; gap: 0; }
  .slip { border: 1px dashed #9aa5a0; padding: 12px 14px; break-inside: avoid; }
  .slip p { margin: 0 0 4px; }
  .top { font-size: 12px; color: #0e3f36; }
  .for { font-size: 14px; }
  .kids { color: #2c3833; }
  .code { font: 700 30px/1.1 "Consolas", "Courier New", monospace; letter-spacing: 3px; color: #0e3f36; margin: 8px 0 4px !important; }
  .until { font-size: 12px; color: #5d6964; }
  ol { margin: 6px 0 4px; padding-left: 18px; }
  .fil { font-size: 12px; color: #2c3833; font-style: italic; }
  @media print { body { padding: 0; } .note { display: none; } }
  </style></head><body>
  <p class="note">Cut along the dashed lines and give each parent their slip. Codes cannot be shown again after this page is closed.</p>
  <div class="slips">${slips.map(one).join('')}</div>
  <script>window.addEventListener('load', () => setTimeout(() => window.print(), 300));</script>
  </body></html>`;
}

/** Opens the slips in a new tab and asks to print them (also "Save as PDF"). False when the browser blocked the tab. */
export function printSlips(slips: CodeSlip[]): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(slipsPage(slips));
  w.document.close();
  w.focus();
  return true;
}

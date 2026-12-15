/**
 * Reads a list of students (or parents) for a new tracker from a file the teacher uploads: Excel (.xlsx, .csv), Word
 * (.docx) or a text file (.txt). Everything is read in the browser; nothing is sent until the tracker is created.
 *
 * - A table (an Excel sheet, or a table in the Word file) is read row by row. When a row has AHA's headings (Surname,
 *   First Name, M.I.; or a single Name column) the columns are taken from it; without headings, the name cells of each
 *   row are Surname, First Name and M.I. in that order (a leading "No." column is skipped).
 * - Lines of text (a .txt file, or a Word file without a table) are one name per line, as typed in the box.
 * The names come back as lines for the names box, "Surname, First Name, M.I.", so the teacher can check and change them.
 */

import { readWorkbook } from './xlsx-read';
import { byTag, entryText, parseXml, zipEntries } from './zip-read';

export interface RosterFile {
  /** One name per line, ready for the names box. */
  lines: string[];
  /** Where the names came from ("Sheet “Grade 3”, 24 names"), for the teacher. */
  from: string;
}

/** The file types the picker offers. */
export const ROSTER_ACCEPT =
  '.xlsx,.csv,.docx,.txt,text/plain,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const isNumber = (s: string) => /^\d+\.?$/.test(s.trim());

type Col = 'sur' | 'first' | 'mi' | 'name';
/** A heading cell's meaning ("Surname", "Last Name", "Apelyido" …), or null. */
function headingOf(cell: string): Col | null {
  const c = cell.toLowerCase().replace(/[^a-zñ. ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!c) return null;
  if (/^(surname|last name|family name|apelyido)\b/.test(c)) return 'sur';
  if (/^(first name|given name|pangalan|first)\b/.test(c)) return 'first';
  if (/^(m\.? ?i\.?|middle initial|middle name|gitnang)/.test(c)) return 'mi';
  if (/^(name|full name|names|pangalan ng|student|learner|achiever|parent)s?\b/.test(c)) return 'name';
  return null;
}

/** The names in a table: by AHA's headings when a row has them, else Surname, First Name, M.I. in order. */
export function rowsToLines(rows: string[][]): string[] {
  const cells = rows.map((r) => r.map(clean));
  const headAt = cells.slice(0, 15).findIndex((r) => {
    const h = r.map(headingOf);
    return h.includes('sur') || h.includes('first') || h.includes('name');
  });
  const out: string[] = [];
  if (headAt >= 0) {
    const h = cells[headAt].map(headingOf);
    const at = (k: Col) => h.indexOf(k);
    for (const r of cells.slice(headAt + 1)) {
      const sur = at('sur') >= 0 ? (r[at('sur')] ?? '') : '';
      const first = at('first') >= 0 ? (r[at('first')] ?? '') : '';
      // A middle name becomes its initial, as in AHA's M.I. column.
      const m = at('mi') >= 0 ? (r[at('mi')] ?? '') : '';
      const mi = m.replace(/\./g, '').length > 1 ? `${m[0].toUpperCase()}.` : m;
      const name = at('name') >= 0 ? (r[at('name')] ?? '') : '';
      if (sur || first) out.push([sur, first, mi].filter((x, i) => x || i < 2).join(', '));
      else if (name && !isNumber(name)) out.push(name);
    }
    return out.filter((l) => l.replace(/[, ]/g, ''));
  }
  for (const r of cells) {
    const parts = r.filter((c) => c && !isNumber(c));
    if (!parts.length) continue;
    out.push(parts.length === 1 ? parts[0] : parts.slice(0, 3).join(', '));
  }
  return out;
}

/** The text lines of a file, one name per line (numbering such as "1." or "1)" taken off). */
export function textToLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*\d+\s*[.)-]\s*/, '').trim())
    .filter((l) => l && !isNumber(l));
}

/** A Word file: its first table with names, row by row; without one, its paragraphs as lines. */
async function readDocx(file: File): Promise<RosterFile> {
  const buf = await file.arrayBuffer();
  const entries = zipEntries(buf, 'a Word (.docx) file');
  const main = entries.find((e) => e.name === 'word/document.xml');
  if (!main) throw new Error('This is not a Word (.docx) file.');
  const doc = parseXml(await entryText(buf, main));
  const textOf = (el: Element) =>
    byTag(el, 'p')
      .map((p) => byTag(p, 't').map((t) => t.textContent ?? '').join(''))
      .join(' ');
  for (const tbl of byTag(doc, 'tbl')) {
    const rows = byTag(tbl, 'tr').map((tr) => Array.from(tr.children).filter((c) => c.localName === 'tc').map(textOf));
    const lines = rowsToLines(rows);
    if (lines.length) return { lines, from: `the table in ${file.name}` };
  }
  const body = byTag(doc, 'body')[0];
  const paras = body ? Array.from(body.children).filter((c) => c.localName === 'p').map((p) => byTag(p, 't').map((t) => t.textContent ?? '').join('')) : [];
  return { lines: textToLines(paras.join('\n')), from: file.name };
}

/** Reads the names in an uploaded file. Throws a message for the teacher when the file can't be read. */
export async function readRoster(file: File): Promise<RosterFile> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xls') || name.endsWith('.doc')) {
    throw new Error(`${file.name} is an older ${name.endsWith('.xls') ? 'Excel (.xls)' : 'Word (.doc)'} file. Open it and save it as ${name.endsWith('.xls') ? '.xlsx' : '.docx'}, then upload that.`);
  }
  if (name.endsWith('.xlsx') || name.endsWith('.csv')) {
    const sheets = await readWorkbook(file);
    for (const s of sheets) {
      const lines = rowsToLines(s.rows);
      if (lines.length) return { lines, from: sheets.length > 1 ? `sheet “${s.name}” of ${file.name}` : file.name };
    }
    return { lines: [], from: file.name };
  }
  if (name.endsWith('.docx')) return readDocx(file);
  if (name.endsWith('.txt') || file.type === 'text/plain') {
    const text = await file.text();
    // Tab-separated lines (copied from Excel) are a table.
    const lines = text.includes('\t') ? rowsToLines(text.split(/\r?\n/).map((l) => l.split('\t'))) : textToLines(text);
    return { lines, from: file.name };
  }
  throw new Error('Choose an Excel (.xlsx or .csv), Word (.docx) or text (.txt) file.');
}

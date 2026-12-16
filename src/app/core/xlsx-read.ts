/**
 * Reads an Excel workbook (.xlsx) or a .csv file in the browser, as plain text cells, for the learner import
 * (AHA's Centralized Database export). No library: an .xlsx file is a zip of XML files; entries are inflated with
 * the browser's DecompressionStream. The file never leaves the computer; only the rows the administrator confirms
 * go to the server.
 */

import { byTag, entryText, parseXml, zipEntries } from './zip-read';

export interface ReadSheet {
  name: string;
  /** Rows from row 1, each a list of cell texts (empty string for a blank cell). */
  rows: string[][];
}

const xml = parseXml;

/** "C12" → 2 (0-based column). */
function colIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * A number cell as it was typed: Google Sheets writes 1 as "1.0" and a phone number as "9.170000001E9" in its Excel
 * exports.
 */
export function numberText(raw: string): string {
  if (!/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(raw)) return raw;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? String(n) : raw;
}

async function readXlsx(buf: ArrayBuffer): Promise<ReadSheet[]> {
  const entries = zipEntries(buf, 'an Excel (.xlsx) file');
  const get = async (name: string) => {
    const e = entries.find((x) => x.name === name);
    return e ? entryText(buf, e) : null;
  };
  const shared: string[] = [];
  const ss = await get('xl/sharedStrings.xml');
  if (ss) for (const si of byTag(xml(ss), 'si')) shared.push(byTag(si, 't').map((t) => t.textContent ?? '').join(''));

  const wb = xml((await get('xl/workbook.xml')) ?? '<workbook/>');
  const rels = xml((await get('xl/_rels/workbook.xml.rels')) ?? '<Relationships/>');
  const target = new Map(byTag(rels, 'Relationship').map((r) => [r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '']));
  const sheets: ReadSheet[] = [];
  for (const s of byTag(wb, 'sheet')) {
    const rid = s.getAttribute('r:id') ?? s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? '';
    let path = target.get(rid) ?? '';
    if (!path) continue;
    path = path.startsWith('/') ? path.slice(1) : `xl/${path.replace(/^\.\//, '')}`;
    const text = await get(path);
    if (!text) continue;
    const rows: string[][] = [];
    for (const row of byTag(xml(text), 'row')) {
      const r = Number(row.getAttribute('r') ?? rows.length + 1) - 1;
      const cells: string[] = [];
      for (const c of byTag(row, 'c')) {
        const i = colIndex(c.getAttribute('r') ?? '');
        const t = c.getAttribute('t');
        let val = '';
        if (t === 'inlineStr') val = byTag(c, 't').map((x) => x.textContent ?? '').join('');
        else {
          const raw = byTag(c, 'v')[0]?.textContent ?? '';
          val = t === 's' ? (shared[Number(raw)] ?? '') : !t || t === 'n' ? numberText(raw) : raw;
        }
        if (i >= 0) cells[i] = val.trim();
      }
      rows[r] = Array.from(cells, (x) => x ?? '');
    }
    sheets.push({ name: s.getAttribute('name') ?? `Sheet ${sheets.length + 1}`, rows: Array.from(rows, (x) => x ?? []) });
  }
  return sheets;
}

/** A simple CSV reader: commas, quotes ("" for a quote), line breaks inside quotes. */
function readCsv(text: string): ReadSheet[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell.trim());
    rows.push(row);
  }
  return [{ name: 'Sheet 1', rows }];
}

export async function readWorkbook(file: File): Promise<ReadSheet[]> {
  if (/\.csv$/i.test(file.name)) return readCsv(await file.text());
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choose an Excel (.xlsx) or .csv file. Older .xls files: save them again as .xlsx first.');
  return readXlsx(await file.arrayBuffer());
}

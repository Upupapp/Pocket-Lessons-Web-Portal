/**
 * Reads the text of a PDF in the browser with pdf.js (no server needed).
 * Lines are rebuilt from the text positions; a wider gap between lines becomes a blank line (a new paragraph).
 * Small print (footers) and lines repeated on every page are left out.
 * The reader also notes layouts it can't follow (two columns, tables) and how many lines it left out, for the review page.
 */

import { isAhaFormat } from './aha-format';

/** A PDF locked with a password (pdf.js names its error PasswordException). */
export class PdfLockedError extends Error {
  constructor() {
    super('This PDF is locked with a password. Open it, save a copy without the password (or print it to a new PDF), and upload that copy.');
  }
}

async function openPdf(file: Blob) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  try {
    return await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  } catch (err) {
    if ((err as { name?: string })?.name === 'PasswordException') throw new PdfLockedError();
    throw err;
  }
}

export interface PdfText {
  text: string;
  /** Layout warnings for the review page. */
  notes: string[];
}

interface Line {
  page: number;
  y: number;
  height: number;
  text: string;
  /** Where the line ends, and how wide its first word is: they tell a line that only broke at the edge. */
  end: number;
  first: number;
}

/** A line that begins something of its own: a tick box, a point, a number, a choice, a name with its words, a little picture. */
const STARTS_NEW = /^(?:[☐□❑•⚙]|\d{1,2}[.)]\s|[A-F][.)]\s|\p{Lu}[^.:!?]{0,30}:\s|\p{Extended_Pictographic}.*\p{L})/u;
/** Cells of a table end a little before the page's longest line. */
const EDGE_SLACK = 40;

/**
 * The lines of a page with the ones that only broke at the edge put together again: close under the line before, whose
 * end had no room for the next word. (AHA's lesson format is read line by line, so every line must be a whole one.)
 */
export function wholeLines(lines: Line[]): string {
  const edge = Math.max(...lines.map((l) => l.end));
  let out = '';
  lines.forEach((l, i) => {
    const prev = lines[i - 1];
    const broke =
      prev && !STARTS_NEW.test(l.text) && prev.end + l.first + EDGE_SLACK > edge && (prev.page === l.page ? prev.y - l.y < l.height * 1.55 : /^\p{Ll}/u.test(l.text));
    out += !prev ? l.text : `${!broke ? '\n' : /\p{L}[-–]$/u.test(prev.text) ? '' : ' '}${l.text}`;
  });
  return out;
}

const TERMINAL = /[.!?]["”’)]?$/;
/** Icons and bullets with no letter in the PDF come out as invisible control characters (U+0000); they are dropped. */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Every piece of text on every page, with its position (for the Math lesson table, see math-import.ts). */
export async function pdfToItems(file: Blob): Promise<import('./math-import').TextItem[][]> {
  const doc = await openPdf(file);
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    pages.push(
      content.items
        .filter((it) => 'str' in it)
        .map((it) => {
          const t = it as { str: string; transform: number[]; width: number; height: number };
          return { str: t.str, x: t.transform[4], y: t.transform[5], w: t.width, h: t.height };
        }),
    );
  }
  await doc.destroy();
  return pages;
}

export async function pdfToText(file: Blob): Promise<string> {
  return (await readPdf(file)).text;
}

/** Text pieces further apart than this (in PDF points) are in different columns or table cells. */
const COLUMN_GAP = 24;

export async function readPdf(file: Blob): Promise<PdfText> {
  const doc = await openPdf(file);

  const lines: Line[] = [];
  let twoColumnPages = 0;
  let tablePages = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const width = page.getViewport({ scale: 1 }).width;
    const content = await page.getTextContent();
    const rows: { y: number; height: number; parts: { x: number; end: number; str: string }[] }[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      // A picture the file's font has only as a mark of its own has no letter either.
      const str = item.str.replace(CONTROL_CHARS, '').replace(/\p{Co}/gu, '');
      if (!str.trim()) continue;
      const [, , , , x, y] = item.transform as number[];
      const row = rows.find((r) => Math.abs(r.y - y) < 2.5);
      const part = { x, end: x + item.width, str };
      if (row) {
        row.parts.push(part);
        row.height = Math.max(row.height, item.height);
      } else rows.push({ y, height: item.height, parts: [part] });
    }
    rows.sort((a, b) => b.y - a.y);
    // Layout: a row made of pieces far apart is two columns side by side, or the cells of a table.
    let twoCols = 0;
    let cells = 0;
    for (const r of rows) {
      const parts = [...r.parts].sort((a, b) => a.x - b.x);
      const starts = [parts[0].x];
      parts.forEach((p, i) => {
        if (i && p.x - parts[i - 1].end > COLUMN_GAP) starts.push(p.x);
      });
      if (starts.length >= 3) cells++;
      else if (starts.length === 2 && starts[1] > width * 0.35 && starts[1] < width * 0.65) twoCols++;
    }
    if (rows.length >= 6 && twoCols >= Math.max(6, rows.length * 0.4)) twoColumnPages++;
    if (cells >= Math.max(4, rows.length * 0.25)) tablePages++;
    for (const r of rows) {
      r.parts.sort((a, b) => a.x - b.x);
      const text = r.parts.reduce((acc, p, i) => {
        if (i === 0) return p.str;
        const gap = p.x - r.parts[i - 1].end;
        return acc + (gap > 1 && !acc.endsWith(' ') && !p.str.startsWith(' ') ? ' ' : '') + p.str;
      }, '');
      const { x, end, str } = r.parts[0];
      const word = str.trimStart().split(/\s/)[0].length;
      lines.push({ page: n, y: r.y, height: r.height, text: text.replace(/\s+/g, ' ').trim(), end: r.parts[r.parts.length - 1].end, first: ((end - x) * word) / Math.max(1, str.length) });
    }
  }
  await doc.destroy();
  if (!lines.length) return { text: '', notes: [] };
  // AHA's lesson format: each lesson of the file can begin at the same place on its page, so nothing repeated is left out.
  const whole = wholeLines(lines);
  if (isAhaFormat(whole)) return { text: whole, notes: [] };

  // Body text size: the most common line height.
  const counts = new Map<number, number>();
  for (const l of lines) counts.set(Math.round(l.height), (counts.get(Math.round(l.height)) ?? 0) + 1);
  const body = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];

  // The same line at the same height on two or more pages is a header or footer.
  // (Matching the position too keeps repeated answer choices, like "A) Sapin-sapin" in two questions.)
  const spot = (l: Line) => `${Math.round(l.y / 4)}|${l.text}`;
  const pagesFor = new Map<string, Set<number>>();
  for (const l of lines) (pagesFor.get(spot(l)) ?? pagesFor.set(spot(l), new Set()).get(spot(l))!).add(l.page);
  const kept = lines.filter((l) => Math.round(l.height) >= body * 0.8 && (pagesFor.get(spot(l))?.size ?? 0) < 2);

  // Normal line spacing: the most common gap between neighbouring lines on a page.
  const gaps = new Map<number, number>();
  kept.forEach((l, i) => {
    const prev = kept[i - 1];
    if (prev && prev.page === l.page) {
      const g = Math.round(prev.y - l.y);
      if (g > 0) gaps.set(g, (gaps.get(g) ?? 0) + 1);
    }
  });
  const step = [...gaps.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? body * 1.4;

  let out = '';
  kept.forEach((l, i) => {
    const prev = kept[i - 1];
    if (!prev) out = l.text;
    else if (prev.page !== l.page) out += (TERMINAL.test(prev.text) ? '\n\n' : '\n') + l.text;
    else out += (prev.y - l.y > step * 1.5 ? '\n\n' : '\n') + l.text;
  });

  const notes: string[] = [];
  const pages = (n: number) => (n === 1 ? '1 page' : `${n} pages`);
  if (twoColumnPages) notes.push(`${pages(twoColumnPages)} of the file ${twoColumnPages === 1 ? 'has' : 'have'} two columns side by side: the lines were read across both columns. Check the story reads in the right order, or put it in one column and upload it again.`);
  if (tablePages) notes.push(`${pages(tablePages)} of the file ${tablePages === 1 ? 'has' : 'have'} a table: its cells were read row by row. Check that the questions and choices came out right.`);
  // Page numbers are always left out and need no word; other left-out lines might be part of the lesson.
  const left = lines.filter((l) => !kept.includes(l) && !/^(page\s*|pahina\s*)?\d{1,3}(\s*(of|\/)\s*\d{1,3})?$/i.test(l.text));
  if (left.length) {
    const sample = [...new Set(left.map((l) => l.text))].slice(0, 2).map((t) => `“${t.length > 40 ? t.slice(0, 40) + '…' : t}”`).join(', ');
    notes.push(`${left.length === 1 ? '1 line was' : `${left.length} lines were`} left out as headers, footers or small print (for example ${sample}). Check that no story lines are missing.`);
  }
  return { text: out, notes };
}

/**
 * Reads the text and pictures of a Word file (.docx, which Google Docs downloads) or a slide deck (.pptx, from
 * Google Slides) in the browser, for the lesson import. The text comes out as lines with a blank line between
 * paragraphs, like the PDF reader's, so the same lesson reader (lesson-import.ts) finds the story, questions and key.
 * A picture becomes its own line, `[[picture:N]]`, where it stands in the file (N indexes `pictures`).
 * Nothing leaves the computer.
 */

import { ZipEntry, byTag, entryBlob, entryText, parseXml, zipEntries } from './zip-read';

export interface OfficeText {
  text: string;
  pictures: Blob[];
  /** Things the teacher should check on the review page (tables, left-out pictures). */
  notes: string[];
}

export const PICTURE_LINE = /^\[\[picture:(\d+)\]\]$/;

const PICTURE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
/** Smaller pictures are bullets, lines and icons, not lesson pictures. */
const MIN_PICTURE_BYTES = 4000;

/** Relationship id → target path, from a .rels file (paths made absolute from the zip root). */
async function relsOf(buf: ArrayBuffer, entries: ZipEntry[], relsPath: string, baseDir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const e = entries.find((x) => x.name === relsPath);
  if (!e) return out;
  for (const r of byTag(parseXml(await entryText(buf, e)), 'Relationship')) {
    const id = r.getAttribute('Id');
    const target = r.getAttribute('Target');
    if (id && target && r.getAttribute('TargetMode') !== 'External') out.set(id, resolvePath(baseDir, target));
  }
  return out;
}

function resolvePath(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = baseDir.split('/').filter(Boolean);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

/** Collects pictures once each; returns the marker line for one, or '' for icons and pictures the browser can't show. */
class Pictures {
  readonly list: Blob[] = [];
  private readonly seen = new Map<string, number>();
  skipped = 0;
  constructor(
    private readonly buf: ArrayBuffer,
    private readonly entries: ZipEntry[],
  ) {}

  async marker(path: string | undefined): Promise<string> {
    if (!path) return '';
    if (this.seen.has(path)) return `[[picture:${this.seen.get(path)}]]`;
    const e = this.entries.find((x) => x.name === path);
    const type = PICTURE_TYPES[(path.split('.').pop() ?? '').toLowerCase()];
    if (!e || !type) {
      this.skipped++;
      return '';
    }
    if (e.size < MIN_PICTURE_BYTES && e.method === 0) return '';
    const blob = await entryBlob(this.buf, e, type);
    if (blob.size < MIN_PICTURE_BYTES) return '';
    this.seen.set(path, this.list.length);
    this.list.push(blob);
    return `[[picture:${this.list.length - 1}]]`;
  }
}

/** The relationship id of every picture inside an element (DrawingML blips and old VML image data). */
function pictureIds(el: Element): string[] {
  const ids: string[] = [];
  for (const b of byTag(el, 'blip')) {
    const id = b.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') ?? b.getAttribute('r:embed');
    if (id) ids.push(id);
  }
  for (const v of byTag(el, 'imagedata')) {
    const id = v.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? v.getAttribute('r:id');
    if (id) ids.push(id);
  }
  return ids;
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const wAttr = (el: Element | undefined | null, name: string) => el?.getAttributeNS(W, name) ?? el?.getAttribute(`w:${name}`) ?? null;
const child = (el: Element, tag: string) => Array.from(el.children).find((c) => c.localName === tag);

/** "1." / "A." / "a." / "i." for a list number; '' for bullets. */
function listLabel(format: string, n: number): string {
  switch (format) {
    case 'decimal':
    case 'arabicPeriod':
    case 'arabicParenR':
      return `${n}.`;
    case 'upperLetter':
    case 'alphaUcPeriod':
    case 'alphaUcParenR':
      return `${String.fromCharCode(64 + ((n - 1) % 26) + 1)}.`;
    case 'lowerLetter':
    case 'alphaLcPeriod':
    case 'alphaLcParenR':
      return `${String.fromCharCode(96 + ((n - 1) % 26) + 1)}.`;
    case 'upperRoman':
    case 'lowerRoman':
    case 'romanUcPeriod':
    case 'romanLcPeriod': {
      const r = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'][n - 1] ?? String(n);
      return `${/upper|Uc/.test(format) ? r.toUpperCase() : r}.`;
    }
    default:
      return '';
  }
}

/** A Word file: paragraphs and tables of the main text, in order, with Word's automatic list numbers written in. */
export async function docxToText(file: Blob): Promise<OfficeText> {
  const buf = await file.arrayBuffer();
  const entries = zipEntries(buf, 'a Word (.docx) file');
  const main = entries.find((e) => e.name === 'word/document.xml');
  if (!main) throw new Error('This is not a Word (.docx) file.');
  const doc = parseXml(await entryText(buf, main));
  const rels = await relsOf(buf, entries, 'word/_rels/document.xml.rels', 'word');
  const pictures = new Pictures(buf, entries);

  // Automatic numbering: numId → level → { format, start }.
  const formats = new Map<string, Map<string, { fmt: string; start: number }>>();
  const numbering = entries.find((e) => e.name === 'word/numbering.xml');
  if (numbering) {
    const nd = parseXml(await entryText(buf, numbering));
    const abstract = new Map<string, Map<string, { fmt: string; start: number }>>();
    for (const a of byTag(nd, 'abstractNum')) {
      const levels = new Map<string, { fmt: string; start: number }>();
      for (const lvl of byTag(a, 'lvl')) {
        levels.set(wAttr(lvl, 'ilvl') ?? '0', { fmt: wAttr(byTag(lvl, 'numFmt')[0], 'val') ?? 'decimal', start: +(wAttr(byTag(lvl, 'start')[0], 'val') ?? 1) });
      }
      abstract.set(wAttr(a, 'abstractNumId') ?? '', levels);
    }
    for (const n of byTag(nd, 'num')) {
      const levels = abstract.get(wAttr(byTag(n, 'abstractNumId')[0], 'val') ?? '');
      if (levels) formats.set(wAttr(n, 'numId') ?? '', levels);
    }
  }
  const counters = new Map<string, number>();

  const paragraphText = async (p: Element): Promise<string[]> => {
    let text = '';
    const pics: string[] = [];
    const walk = async (el: Element) => {
      for (const c of Array.from(el.children)) {
        switch (c.localName) {
          case 't':
            text += c.textContent ?? '';
            break;
          case 'tab':
            text += ' ';
            break;
          case 'br':
          case 'cr':
            text += '\n';
            break;
          case 'drawing':
          case 'pict':
          case 'object':
            for (const id of pictureIds(c)) {
              const m = await pictures.marker(rels.get(id));
              if (m) pics.push(m);
            }
            break;
          case 'pPr':
          case 'rPr':
          case 'instrText':
          case 'delText':
          case 'footnoteReference':
            break;
          default:
            await walk(c);
        }
      }
    };
    await walk(p);
    const numPr = byTag(p, 'numPr')[0];
    if (numPr && text.trim()) {
      const numId = wAttr(byTag(numPr, 'numId')[0], 'val') ?? '';
      const ilvl = wAttr(byTag(numPr, 'ilvl')[0], 'val') ?? '0';
      const level = formats.get(numId)?.get(ilvl);
      if (level && numId !== '0') {
        const key = `${numId}|${ilvl}`;
        const n = (counters.get(key) ?? level.start - 1) + 1;
        counters.set(key, n);
        // A new item at a level starts its sub-levels again.
        for (const k of [...counters.keys()]) if (k.startsWith(`${numId}|`) && +k.split('|')[1] > +ilvl) counters.delete(k);
        const label = listLabel(level.fmt, n);
        if (label) text = `${label} ${text.trimStart()}`;
      }
    }
    return [...(text.trim() ? [text] : []), ...pics];
  };

  const blocks: string[] = [];
  let tables = 0;
  const body = byTag(doc, 'body')[0];
  const read = async (el: Element) => {
    for (const c of Array.from(el.children)) {
      if (c.localName === 'p') blocks.push(...(await paragraphText(c)));
      else if (c.localName === 'tbl') {
        tables++;
        // Cells are read row by row, left to right.
        for (const row of byTag(c, 'tr')) for (const cell of Array.from(row.children).filter((x) => x.localName === 'tc')) await read(cell);
      } else if (c.localName === 'sdt') {
        const content = child(c, 'sdtContent');
        if (content) await read(content);
      }
    }
  };
  if (body) await read(body);

  const notes: string[] = [];
  if (tables) {
    notes.push(
      `The file has ${tables === 1 ? 'a table' : `${tables} tables`}: the cells were read row by row, left to right. Check that the story and the questions are in the right order.`,
    );
  }
  if (pictures.skipped) notes.push(`${pictures.skipped === 1 ? '1 picture' : `${pictures.skipped} pictures`} could not be brought in (a drawing or a picture type the phone can't show). Add ${pictures.skipped === 1 ? 'it' : 'them'} on the pages in the editor.`);
  return { text: blocks.join('\n\n'), pictures: pictures.list, notes };
}

/**
 * A slide deck: every slide in the deck's order, its pictures, then its text boxes top to bottom. Speaker notes are
 * left out. The lesson reader puts a picture on the story paragraph after it, so a slide's picture comes before
 * its words: it stays on its own slide's page wherever it sits on the slide.
 */
export async function pptxToText(file: Blob): Promise<OfficeText> {
  const buf = await file.arrayBuffer();
  const entries = zipEntries(buf, 'a slide deck (.pptx)');
  const pres = entries.find((e) => e.name === 'ppt/presentation.xml');
  if (!pres) throw new Error('This is not a slide deck (.pptx).');
  const presRels = await relsOf(buf, entries, 'ppt/_rels/presentation.xml.rels', 'ppt');
  const order = byTag(parseXml(await entryText(buf, pres)), 'sldId')
    .map((s) => presRels.get(s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? s.getAttribute('r:id') ?? ''))
    .filter((x): x is string => !!x);
  const pictures = new Pictures(buf, entries);
  const blocks: string[] = [];
  let tables = 0;

  for (const path of order) {
    const e = entries.find((x) => x.name === path);
    if (!e) continue;
    const slide = parseXml(await entryText(buf, e));
    const dir = path.slice(0, path.lastIndexOf('/'));
    const rels = await relsOf(buf, entries, `${dir}/_rels/${path.slice(path.lastIndexOf('/') + 1)}.rels`, dir);
    tables += byTag(slide, 'tbl').length;

    for (const pic of byTag(slide, 'pic')) {
      for (const id of pictureIds(pic)) {
        const m = await pictures.marker(rels.get(id));
        if (m) blocks.push(m);
      }
    }
    // Text boxes in reading order: top to bottom, then left to right (slides keep boxes in drawing order).
    const shapes = byTag(slide, 'sp').map((sp) => {
      const off = byTag(sp, 'off')[0];
      return { sp, y: +(off?.getAttribute('y') ?? 0), x: +(off?.getAttribute('x') ?? 0) };
    });
    shapes.sort((a, b) => (Math.abs(a.y - b.y) > 200_000 ? a.y - b.y : a.x - b.x));
    for (const { sp } of shapes) {
      let n = 0;
      for (const p of byTag(sp, 'p')) {
        let text = '';
        for (const c of Array.from(p.children)) {
          if (c.localName === 'r' || c.localName === 'fld') text += byTag(c, 't').map((t) => t.textContent ?? '').join('');
          else if (c.localName === 'br') text += '\n';
        }
        if (!text.trim()) continue;
        const auto = byTag(p, 'buAutoNum')[0];
        if (auto) {
          n = n ? n + 1 : +(auto.getAttribute('startAt') ?? 1);
          const label = listLabel(auto.getAttribute('type') ?? 'arabicPeriod', n);
          if (label) text = `${label} ${text.trimStart()}`;
        }
        blocks.push(text);
      }
    }
  }

  const notes: string[] = [];
  if (tables) notes.push(`The slides have ${tables === 1 ? 'a table' : `${tables} tables`}: the cells were read row by row. Check the order of the story and the questions.`);
  if (pictures.skipped) notes.push(`${pictures.skipped === 1 ? '1 picture' : `${pictures.skipped} pictures`} could not be brought in. Add ${pictures.skipped === 1 ? 'it' : 'them'} on the pages in the editor.`);
  return { text: blocks.join('\n\n'), pictures: pictures.list, notes };
}

/**
 * Words that came out scrambled: Canva and other design tools sometimes export decorative fonts with letters the
 * PDF can't name, so the text reads as nonsense ("ÇÏÐ¼ ÂÁ"). Returns the share of such words (0 to 1).
 */
export function garbledShare(text: string): number {
  const words = text.split(/\s+/).filter((w) => w.length >= 3 && !PICTURE_LINE.test(w));
  if (words.length < 8) return 0;
  const odd = words.filter((w) => {
    if (/[-�]/.test(w)) return true;
    const letters = w.replace(/[^\p{L}]/gu, '');
    // Mostly symbols, or a long "word" with no vowel at all.
    if (letters.length < w.replace(/[.,!?;:"'“”‘’()\-–—…]/g, '').length * 0.6) return true;
    if (letters.length >= 4 && /^\p{Script=Latin}+$/u.test(letters) && !/[aeiouyàáâäèéêëìíîïòóôöùúûü]/i.test(letters)) return true;
    // Letters from far corners of Latin (Ç, Ð, Þ, ¼) mixed in an ordinary word.
    return (letters.match(/[À-ɏ]/g)?.length ?? 0) > Math.max(1, letters.length / 3);
  });
  return odd.length / words.length;
}

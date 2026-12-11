/**
 * Reads the files inside a zip in the browser, with no library: Office files (.xlsx, .docx, .pptx) are zips of XML
 * files and pictures. Entries are inflated with the browser's DecompressionStream. Nothing leaves the computer.
 */

export interface ZipEntry {
  name: string;
  method: number;
  size: number;
  offset: number;
}

/** The entries listed in the zip's central directory. `what` names the file in the error ("an Excel (.xlsx) file"). */
export function zipEntries(buf: ArrayBuffer, what = 'an Office file'): ZipEntry[] {
  const v = new DataView(buf);
  // The end-of-central-directory record is in the last 64 KB.
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65_557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error(`This is not ${what}.`);
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out: ZipEntry[] = [];
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const offset = v.getUint32(p + 42, true);
    out.push({ name: dec.decode(new Uint8Array(buf, p + 46, nameLen)), method, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** An entry's bytes, inflated. */
export async function entryBlob(buf: ArrayBuffer, e: ZipEntry, type = ''): Promise<Blob> {
  const v = new DataView(buf);
  const start = e.offset + 30 + v.getUint16(e.offset + 26, true) + v.getUint16(e.offset + 28, true);
  const data = new Uint8Array(buf, start, e.size);
  if (e.method === 0) return new Blob([data], { type });
  if (e.method !== 8) throw new Error('This file uses a packing the browser cannot open. Save it again and try once more.');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const out = await new Response(stream).blob();
  return type ? new Blob([out], { type }) : out;
}

export async function entryText(buf: ArrayBuffer, e: ZipEntry): Promise<string> {
  return (await entryBlob(buf, e)).text();
}

export const parseXml = (text: string) => new DOMParser().parseFromString(text, 'application/xml');
export const byTag = (d: Document | Element, tag: string) => Array.from(d.getElementsByTagNameNS('*', tag));

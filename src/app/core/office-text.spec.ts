import { describe, expect, it } from 'vitest';
import { parseLessonText } from './lesson-import';
import { pptxToText } from './office-text';

/** A zip with stored (not packed) entries: enough for the reader, which looks at the central directory. */
function zip(files: Record<string, string | Uint8Array>): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const n = enc.encode(name);
    const data = typeof content === 'string' ? enc.encode(content) : content;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, n.length, true);
    parts.push(new Uint8Array(local.buffer), n, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true);
    cen.setUint16(28, n.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), n);
    offset += 30 + n.length + data.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(files).length, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[]);
}

const NS = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const textBox = (y: number, text: string) => `<p:sp><p:spPr><a:xfrm><a:off x="700000" y="${y}"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp>`;
const picture = (y: number) => `<p:pic><p:blipFill><a:blip r:embed="rIdPic"/></p:blipFill><p:spPr><a:xfrm><a:off x="700000" y="${y}"/></a:xfrm></p:spPr></p:pic>`;
/** A picture file big enough not to count as an icon; each one different. */
const png = (seed: number) => Uint8Array.from({ length: 5000 }, (_, i) => (i * 31 + seed) % 251);

describe('slide decks (.pptx)', () => {
  it('puts each slide’s picture on that slide’s page, wherever the picture sits on the slide', async () => {
    // Made-up deck: a title slide, then two story slides with a picture each (one above its words, one below).
    const slides = [
      `<p:sld ${NS}><p:cSld><p:spTree>${textBox(2200000, 'Ang Mangga')}</p:spTree></p:cSld></p:sld>`,
      `<p:sld ${NS}><p:cSld><p:spTree>${picture(500000)}${textBox(3500000, 'May puno ng mangga si Lolo.')}</p:spTree></p:cSld></p:sld>`,
      `<p:sld ${NS}><p:cSld><p:spTree>${textBox(500000, 'Pumitas kami ng hinog na mangga.')}${picture(2500000)}</p:spTree></p:cSld></p:sld>`,
    ];
    const files: Record<string, string | Uint8Array> = {
      'ppt/presentation.xml': `<p:presentation ${NS}><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rIdS${i + 1}"/>`).join('')}</p:sldIdLst></p:presentation>`,
      'ppt/_rels/presentation.xml.rels': `<Relationships xmlns="${REL}">${slides.map((_, i) => `<Relationship Id="rIdS${i + 1}" Target="slides/slide${i + 1}.xml"/>`).join('')}</Relationships>`,
    };
    slides.forEach((s, i) => {
      files[`ppt/slides/slide${i + 1}.xml`] = s;
      if (i) {
        files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = `<Relationships xmlns="${REL}"><Relationship Id="rIdPic" Target="../media/image${i}.png"/></Relationships>`;
        files[`ppt/media/image${i}.png`] = png(i);
      }
    });

    const office = await pptxToText(zip(files));
    expect(office.pictures).toHaveLength(2);
    const parsed = parseLessonText(office.text);
    expect(parsed.title).toBe('Ang Mangga');
    expect(parsed.paragraphs).toEqual(['May puno ng mangga si Lolo.', 'Pumitas kami ng hinog na mangga.']);
    // Picture 0 is slide 2's, picture 1 is slide 3's.
    expect(parsed.pictureOf).toEqual([0, 1]);
  });
});

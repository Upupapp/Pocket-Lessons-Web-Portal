import { describe, expect, it } from 'vitest';
import { opusHead, webmOpus } from './webm-opus';

/** The elements of a piece of the file, in order: id and content. */
function read(b: Uint8Array): { id: number; body: Uint8Array }[] {
  const out: { id: number; body: Uint8Array }[] = [];
  let at = 0;
  while (at < b.length) {
    const n = Math.clz32(b[at]) - 23;
    const id = b.slice(at, at + n).reduce((s, x) => s * 256 + x, 0);
    at += n;
    const size = new DataView(b.buffer, b.byteOffset + at).getUint32(4);
    at += 8;
    out.push({ id, body: b.slice(at, at + size) });
    at += size;
  }
  return out;
}

describe('the sound file made from a chosen one', () => {
  it('holds every packet with its time, in clusters of five seconds', async () => {
    const packets = Array.from({ length: 400 }, (_, i) => ({ ms: i * 20, data: Uint8Array.from([i % 256, 7]) }));
    const blob = webmOpus(packets, 8000);
    expect(blob.type).toContain('audio/webm');
    const [top, segment] = read(new Uint8Array(await blob.arrayBuffer()));
    expect(top.id).toBe(0x1a45dfa3);
    const parts = read(segment.body);
    expect(parts.map((p) => p.id.toString(16))).toEqual(['1549a966', '1654ae6b', '1f43b675', '1f43b675']);
    const second = read(parts[3].body);
    expect(second[0].body[0] * 256 + second[0].body[1]).toBe(5000);
    const all = parts.slice(2).flatMap((c) => read(c.body).filter((x) => x.id === 0xa3));
    expect(all).toHaveLength(400);
    expect([...all[251].body]).toEqual([0x81, 0, 20, 0x80, 251, 7]); // 5,020 ms: 20 ms into the second cluster
  });

  it('writes a heading for one channel when the encoder gives none', () => {
    const h = opusHead();
    expect(String.fromCharCode(...h.slice(0, 8))).toBe('OpusHead');
    expect(h[9]).toBe(1);
  });
});

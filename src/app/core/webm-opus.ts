/**
 * Writes a small WebM file around Opus sound packets, the same kind of file the recorder makes, so a chosen sound file
 * plays everywhere a recording does (the portal, the preview and the phones). Only what is needed for one mono track.
 */
export interface OpusPacket {
  /** Start, in milliseconds. */
  ms: number;
  data: Uint8Array;
}

const join = (parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const text = (s: string) => new TextEncoder().encode(s);
/** A whole number in as few bytes as it needs, biggest first. */
const uint = (n: number): Uint8Array => {
  const b: number[] = [];
  do {
    b.unshift(n % 256);
    n = Math.floor(n / 256);
  } while (n);
  return Uint8Array.from(b);
};
const float = (n: number): Uint8Array => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, n);
  return b;
};
/** An element: its id, its length (always 8 bytes), its content. */
const el = (id: number, ...content: Uint8Array[]): Uint8Array => {
  const size = content.reduce((s, c) => s + c.length, 0);
  const len = new Uint8Array(8);
  new DataView(len.buffer).setUint32(4, size);
  len[0] = 0x01;
  return join([uint(id), len, ...content]);
};

/** The sound track's own heading (one channel, 48 kHz), when the encoder does not give one. */
export function opusHead(preSkip = 312): Uint8Array {
  const b = new Uint8Array(19);
  b.set(text('OpusHead'));
  const v = new DataView(b.buffer);
  b[8] = 1;
  b[9] = 1;
  v.setUint16(10, preSkip, true);
  v.setUint32(12, 48000, true);
  return b;
}

export function webmOpus(packets: OpusPacket[], durationMs: number, head: Uint8Array = opusHead()): Blob {
  const preSkip = new DataView(head.buffer, head.byteOffset).getUint16(10, true);
  const top = el(0x1a45dfa3, el(0x4286, uint(1)), el(0x42f7, uint(1)), el(0x42f2, uint(4)), el(0x42f3, uint(8)), el(0x4282, text('webm')), el(0x4287, uint(4)), el(0x4285, uint(2)));
  const info = el(0x1549a966, el(0x2ad7b1, uint(1_000_000)), el(0x4489, float(durationMs)), el(0x4d80, text('Pocket Lessons')), el(0x5741, text('Pocket Lessons')));
  const track = el(
    0xae,
    el(0xd7, uint(1)),
    el(0x73c5, uint(1)),
    el(0x83, uint(2)),
    el(0x86, text('A_OPUS')),
    el(0x56aa, uint(Math.round((preSkip * 1e9) / 48000))),
    el(0x56bb, uint(80_000_000)),
    el(0xe1, el(0xb5, float(48000)), el(0x9f, uint(1))),
    el(0x63a2, head),
  );
  // A cluster every 5 seconds: the packets in it count from its start.
  const clusters: Uint8Array[] = [];
  let start = 0;
  let blocks: Uint8Array[] = [];
  const close = () => blocks.length && clusters.push(el(0x1f43b675, el(0xe7, uint(start)), ...blocks));
  for (const p of packets) {
    const ms = Math.round(p.ms);
    if (!blocks.length || ms - start >= 5000) {
      close();
      start = ms;
      blocks = [];
    }
    const rel = ms - start;
    blocks.push(el(0xa3, Uint8Array.from([0x81, rel >> 8, rel & 0xff, 0x80]), p.data));
  }
  close();
  return new Blob([join([top, el(0x18538067, info, el(0x1654ae6b, track), ...clusters)])], { type: 'audio/webm;codecs=opus' });
}

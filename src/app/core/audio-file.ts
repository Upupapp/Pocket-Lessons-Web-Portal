import { OpusPacket, webmOpus } from './webm-opus';

/** A recording's longest time (the recorder's own limit is the same). */
export const MAX_SOUND_SECONDS = 90;
/** A file this big is refused before it is read. */
const MAX_FILE_BYTES = 60 * 1024 * 1024;
/** Without an encoder in the browser the file itself is kept, when it is light enough for a lesson. */
const MAX_PLAIN_BYTES = 400 * 1024;

/** What went wrong, in words for the teacher. */
export class SoundFileError extends Error {}

/**
 * A sound file the teacher chose (another person's voice reading, for example): read, checked and made as light as a
 * recording (one channel, about 24 kbps), so a lesson still fits old phones.
 */
export async function lightSound(file: File): Promise<{ blob: Blob; seconds: number }> {
  if (file.size > MAX_FILE_BYTES) throw new SoundFileError('That file is too big. Choose a sound of at most 90 seconds.');
  let sound: AudioBuffer;
  const reader = new OfflineAudioContext(1, 1, 48000);
  try {
    sound = await reader.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new SoundFileError('That file could not be read as a sound. Try an MP3, M4A or WAV file.');
  }
  if (sound.duration > MAX_SOUND_SECONDS + 0.5)
    throw new SoundFileError(`That sound is ${Math.round(sound.duration)} seconds long. A recording can be at most ${MAX_SOUND_SECONDS} seconds.`);
  if (sound.duration < 0.1) throw new SoundFileError('That file has no sound in it.');
  const seconds = Math.max(1, Math.round(sound.duration));
  const mono = await oneChannel(sound);
  const packed = await encode(mono);
  if (packed) return { blob: packed, seconds };
  if (file.size <= MAX_PLAIN_BYTES && /^audio\//.test(file.type)) return { blob: file, seconds };
  throw new SoundFileError('This browser cannot make that file light enough for phones. Use a recent Chrome or Edge, or record it here.');
}

/** Both sides of a stereo file in one channel, at the encoder's rate. */
async function oneChannel(sound: AudioBuffer): Promise<Float32Array<ArrayBuffer>> {
  const ctx = new OfflineAudioContext(1, Math.ceil(sound.duration * 48000), 48000);
  const from = ctx.createBufferSource();
  from.buffer = sound;
  from.connect(ctx.destination);
  from.start();
  return (await ctx.startRendering()).getChannelData(0);
}

async function encode(samples: Float32Array<ArrayBuffer>): Promise<Blob | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null;
  const config: AudioEncoderConfig = { codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 24000 };
  try {
    if (!(await AudioEncoder.isConfigSupported(config)).supported) return null;
    const packets: OpusPacket[] = [];
    let head: Uint8Array | undefined;
    let failed = false;
    const encoder = new AudioEncoder({
      output: (chunk, meta) => {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        packets.push({ ms: chunk.timestamp / 1000, data });
        const d = meta?.decoderConfig?.description;
        if (d && !head) head = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0)) as Uint8Array;
      },
      error: () => (failed = true),
    });
    encoder.configure(config);
    const step = 48000;
    for (let at = 0; at < samples.length; at += step) {
      const part = samples.slice(at, at + step);
      const data = new AudioData({ format: 'f32', sampleRate: 48000, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round((at * 1e6) / 48000), data: part });
      encoder.encode(data);
      data.close();
    }
    await encoder.flush();
    encoder.close();
    return failed || !packets.length ? null : webmOpus(packets, (samples.length / 48000) * 1000, head);
  } catch {
    return null;
  }
}

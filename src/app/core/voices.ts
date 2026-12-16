/**
 * The computer voices a teacher can choose from (AHA, 16 Dec 2026: "Can teachers change or select different voice
 * options for the audio narration on the Lesson Page?"). The same four keys as the server (teaching/voices.ts). They work
 * only where the administrator allows the computer voice and a speech service is set up.
 */
export type VoiceKey = 'fil-woman' | 'fil-man' | 'en-woman' | 'en-man';

export const VOICES: { key: VoiceKey; label: string }[] = [
  { key: 'fil-woman', label: 'Filipino · woman' },
  { key: 'fil-man', label: 'Filipino · man' },
  { key: 'en-woman', label: 'English · woman' },
  { key: 'en-man', label: 'English · man' },
];

export const isVoice = (v: unknown): v is VoiceKey => VOICES.some((x) => x.key === v);

export const voiceLabel = (key: string | undefined): string => VOICES.find((v) => v.key === key)?.label ?? '';

const KEY = 'pl-computer-voice';

/** The voice used last in this browser, or the one that speaks the lesson's language. */
export function savedVoice(language: string | undefined): VoiceKey {
  const fits: VoiceKey = /^english$/i.test(language ?? '') ? 'en-woman' : 'fil-woman';
  try {
    const v = localStorage.getItem(KEY);
    // A man's or a woman's voice is remembered; the language follows the lesson.
    return isVoice(v) ? (`${fits.split('-')[0]}-${v.split('-')[1]}` as VoiceKey) : fits;
  } catch {
    return fits;
  }
}

export function keepVoice(key: VoiceKey): void {
  try {
    localStorage.setItem(KEY, key);
  } catch {
    /* the choice is only a convenience */
  }
}

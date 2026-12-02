/**
 * "Read along with the highlight": when each word lights up at a steady pace (words per minute). Longer words get a
 * little more time, and there is a pause after a sentence or a comma, so the teacher can read naturally along it.
 * Returns the start of each word in milliseconds from the first word.
 */
export function paceTimings(words: string[], wpm: number): number[] {
  const base = 60000 / Math.max(20, wpm);
  const avg = words.reduce((s, w) => s + w.length, 0) / Math.max(1, words.length);
  const out: number[] = [];
  let t = 0;
  for (const w of words) {
    out.push(Math.round(t));
    let d = base * (0.65 + 0.35 * (w.length / Math.max(1, avg)));
    if (/[.!?…]["”']?$/.test(w)) d *= 1.5;
    else if (/[,;:]$/.test(w)) d *= 1.2;
    t += d;
  }
  return out;
}

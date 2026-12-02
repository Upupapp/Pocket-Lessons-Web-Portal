import { partName, setOf } from './lesson-parts';
import { LessonPage, PartTime, PartTimer, TimerKind } from './models';

/**
 * A timer on one part of a lesson (1 Dec 2026). The teacher sets it on the part: how long, and what kind.
 * - "answer" (time to answer): it counts while the child is on the part's activity pages (on all its pages when the
 *   part has no activity), so reading and the teacher's voice before them are not timed. At Time's Up the child may
 *   finish ("finish", the default) or the lesson goes on to the next part ("move-on").
 * - "break": a countdown the child waits through (a dance, a stretch) on all the part's pages; TULOY out of the part
 *   waits for it.
 * It never marks a child wrong. The phone (part_timer.dart) and the server (pack-checks.ts) follow the same rules.
 */

/** Limits of a timer, as the server checks them. */
export const TIMER_MIN = 10;
export const TIMER_MAX = 3600;
/** The quick choices in the timer pop-up, in seconds. */
export const TIMER_CHOICES = [60, 120, 180, 300, 600] as const;

/** On the clock: "2:00", "0:45", "10:00". Seconds round up, so "0:01" shows until the very end. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds - 1e-9));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** For the teacher: "2 min", "45 s", "1 min 30 s". */
export function timerLabel(seconds: number): string {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (!m) return `${r} s`;
  return r ? `${m} min ${r} s` : `${m} min`;
}

/** For the child, in Filipino: "2 minuto", "45 segundo", "1 minuto at 30 segundo". */
export function timerFil(seconds: number): string {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (!m) return `${r} segundo`;
  return r ? `${m} minuto at ${r} segundo` : `${m} minuto`;
}

export function kindOf(t: PartTimer): TimerKind {
  return t.kind ?? 'answer';
}

/** The timer on a part (by its name), if it has one. */
export function partTimer(timers: Record<string, PartTimer> | undefined, section: string | null | undefined): PartTimer | null {
  const s = section?.trim();
  return s && timers?.[s] ? timers[s] : null;
}

/** A page with a numbered activity that has questions. */
export function isActivityPage(p: LessonPage): boolean {
  return (setOf(p)?.items.length ?? 0) > 0;
}

/**
 * The pages a part's timer counts on, as their places in [pages]: time to answer counts on the part's activity pages
 * (all its pages when it has none); a break on all its pages.
 */
export function timedIndexes(pages: LessonPage[], section: string, kind: TimerKind | undefined): number[] {
  const mine = pages.flatMap((p, i) => ((p.section ?? '').trim() === section ? [i] : []));
  if (kind === 'break') return mine;
  const activities = mine.filter((i) => isActivityPage(pages[i]));
  return activities.length ? activities : mine;
}

/** The teacher's recorded voice on these pages, in seconds: page recordings and the questions' own recordings. */
export function voiceSeconds(pages: LessonPage[]): number {
  let total = 0;
  for (const p of pages) {
    if (p.audioId) total += p.audioSeconds ?? 0;
    for (const b of p.blocks ?? []) {
      if (b.type !== 'set') continue;
      for (const it of b.items) if (it.audioId) total += it.audioSeconds ?? 0;
    }
  }
  return total;
}

/** Timers shorter than the teacher's voice on their timed pages: the time could run out while the voice still plays. */
export function shortTimers(pages: LessonPage[], timers: Record<string, PartTimer> | undefined): { part: string; timer: number; voice: number; first: number }[] {
  const out: { part: string; timer: number; voice: number; first: number }[] = [];
  for (const [part, t] of Object.entries(timers ?? {})) {
    const idx = timedIndexes(pages, part, t.kind);
    if (!idx.length) continue;
    const voice = voiceSeconds(idx.map((i) => pages[i]));
    if (t.seconds < voice) out.push({ part, timer: t.seconds, voice, first: idx[0] });
  }
  return out;
}

/**
 * The timers after the parts changed: a renamed part takes its timer along (unless its new name already has one), and
 * a timer goes when no page uses its part's name any more. Undefined when none is left.
 */
export function tidyTimers(
  timers: Record<string, PartTimer> | undefined,
  pages: LessonPage[],
  rename?: { from: string | null; to: string },
): Record<string, PartTimer> | undefined {
  if (!timers) return undefined;
  const out = { ...timers };
  const from = rename?.from?.trim();
  const to = rename?.to.trim();
  if (from && to && from !== to && out[from] && !out[to]) out[to] = out[from];
  const used = new Set(pages.map((p) => p.section?.trim()).filter((s): s is string => !!s));
  for (const k of Object.keys(out)) if (!used.has(k)) delete out[k];
  return Object.keys(out).length ? out : undefined;
}

/**
 * How a timed part went, for the teacher (from the phone's result): "Bata Break: 1:38 of 2:00, in time",
 * "#OOTD: 2:35 with a 2:00 timer, finished after the time", "#OOTD: time ran out at 2:00, 3 questions left",
 * "Galaw: break of 1:00".
 */
export function partTimeLine(p: PartTime): string {
  const name = partName(p.part).title;
  if (p.kind === 'break') return `${name}: break of ${clock(p.limit)}`;
  if (p.left) return `${name}: time ran out at ${clock(p.limit)}, ${p.left} question${p.left === 1 ? '' : 's'} left`;
  if (p.inTime) return `${name}: ${clock(p.seconds)} of ${clock(p.limit)}, in time`;
  return `${name}: ${clock(p.seconds)} with a ${clock(p.limit)} timer, finished after the time`;
}

/** "2:00 · Time to answer" or "1:00 · Break" (the editor's outline and page heading). */
export function timerSummary(t: PartTimer): string {
  return `${clock(t.seconds)} · ${kindOf(t) === 'break' ? 'Break' : 'Time to answer'}`;
}

import { clock, minutesBetween, span } from './time';

/** The days of the week as the day buttons show them, Monday first. `n` is JavaScript's number for the day. */
export const WEEK = [
  { n: 1, s: 'Mon', name: 'Monday' },
  { n: 2, s: 'Tue', name: 'Tuesday' },
  { n: 3, s: 'Wed', name: 'Wednesday' },
  { n: 4, s: 'Thu', name: 'Thursday' },
  { n: 5, s: 'Fri', name: 'Friday' },
  { n: 6, s: 'Sat', name: 'Saturday' },
  { n: 0, s: 'Sun', name: 'Sunday' },
] as const;

/**
 * When a class meets, as the forms ask for it: its days and its time (AHA, 17 December 2026). It is kept with the class
 * as one line, "Mon to Fri · 1:00–2:30 PM", which the phone and the time log read.
 */
export interface ClassTimes {
  days: number[];
  /** "HH:MM", 24 hours. Empty: not chosen yet. */
  start: string;
  end: string;
  /** A line written before there were boxes for it, when some of it fits none of them: it stays until a box is changed. */
  older?: string;
}

/** "Mon to Fri", "Mon, Wed, Fri", "Mon to Wed, Sat": three or more days in a row are written as a range. */
export function daysText(days: readonly number[]): string {
  const on = WEEK.map((d) => days.includes(d.n));
  const out: string[] = [];
  for (let i = 0; i < WEEK.length; i++) {
    if (!on[i]) continue;
    let last = i;
    while (on[last + 1]) last++;
    out.push(last - i > 1 ? `${WEEK[i].s} to ${WEEK[last].s}` : WEEK[i].s);
    if (last - i > 1) i = last;
  }
  return out.join(', ');
}

/** The line kept with the class: "Mon to Fri · 1:00–2:30 PM". What is not chosen is left out. */
export function scheduleLine(t: ClassTimes): string {
  if (t.older) return t.older;
  const time = t.start && (t.end ? span(t.start, t.end) : clock(t.start));
  return [daysText(t.days), time].filter(Boolean).join(' · ');
}

/** What is wrong with a time that was filled in. */
export function timesProblem(t: ClassTimes): string {
  if (t.end && !t.start) return 'Enter the time the class starts.';
  return t.start && t.end && minutesBetween(t.start, t.end) <= 0 ? 'The class ends after it starts.' : '';
}

const DAY = /\b(?:sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)s?\b/gi;
const TIME = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b\.?|\b(\d{1,2}):(\d{2})\b/gi;
const UNTIL = /^\s*(?:to|until|till|-|–|—)\s*$/i;
/** Words and marks that only join days and times. */
const JOINS = /\b(?:to|until|till|and|at|from|every)\b|[\s·•.,;:&/()|–—-]+/gi;

/**
 * The days and time in a class's line, for the boxes: "Mon to Fri · 3:00 PM", "Tuesdays and Thursdays, 1:00-2:30 pm".
 * A line with more in it than that (a room, two different times) also comes back as `older`, so saving loses none of it.
 */
export function readSchedule(line: string | null | undefined): ClassTimes {
  const text = (line ?? '').trim();
  const between = (a: RegExpMatchArray, b: RegExpMatchArray) => text.slice(a.index! + a[0].length, b.index);

  const at = (m: RegExpMatchArray) => WEEK.findIndex((d) => d.s.toLowerCase() === m[0].slice(0, 3).toLowerCase());
  const found = new Set<number>();
  const days = [...text.matchAll(DAY)];
  days.forEach((m, i) => {
    let d = i && UNTIL.test(between(days[i - 1], m)) ? at(days[i - 1]) : at(m);
    while (d !== at(m)) {
      found.add(WEEK[d].n);
      d = (d + 1) % WEEK.length;
    }
    found.add(WEEK[d].n);
  });

  const times = [...text.matchAll(TIME)];
  const rest = text.replace(TIME, ' ').replace(DAY, ' ').replace(JOINS, '');
  const [a, b] = times;
  // A number left over ("9-10:30"), a third time, or two times that are not "from – to": not one start and one end.
  const clear = !!a && !/\d/.test(rest) && times.length < 3 && (!b || UNTIL.test(between(a, b)));
  const [start, end] = clear ? startAndEnd(a, b) : ['', ''];
  const all = !rest && (!a || (!!start && (!b || !!end)));
  return { days: WEEK.map((d) => d.n).filter((n) => found.has(n)), start, end, ...(all ? {} : { older: text }) };
}

/** Both times as "HH:MM". AM or PM may be written once for both; with neither, 1:00 to 6:59 is the afternoon. */
function startAndEnd(a: RegExpMatchArray, b?: RegExpMatchArray): [string, string] {
  const half = (m?: RegExpMatchArray) => m?.[3]?.toLowerCase();
  const hm = (m: RegExpMatchArray, ap?: string) => {
    const h = Number(m[1] ?? m[4]);
    const min = m[2] ?? m[5] ?? '00';
    if (h > 23 || Number(min) > 59) return '';
    const hour = ap ? (h % 12) + (ap === 'p' ? 12 : 0) : h >= 1 && h <= 6 ? h + 12 : h;
    return `${String(hour).padStart(2, '0')}:${min}`;
  };
  const end = b ? hm(b, half(b) ?? half(a)) : '';
  let start = hm(a, half(a) ?? half(b));
  // "11:00–12:30 PM" starts in the morning.
  if (!half(a) && half(b) === 'p' && start >= end) start = hm(a, 'a');
  return [start, start && end > start ? end : ''];
}

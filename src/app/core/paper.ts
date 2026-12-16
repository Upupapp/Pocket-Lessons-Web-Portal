import { LessonResult, PaperKind, PaperWork, SetBlock, SetItem } from './models';
import { writesOnPhone } from './own-words';

/**
 * Activities done on paper (3 Dec 2026). The teacher chooses, for each activity, where the child answers: on the phone
 * (checked against the answer key, as before) or on paper, in a notebook or on an activity sheet / piece of paper.
 * On paper, the phone shows the questions and the teacher's instruction, the child writes the answers and taps
 * TAPOS NA!; nothing is marked right or wrong on the phone. The teacher may record how many were right after
 * checking the paper. Keep in step with the server (src/teaching/lessons.ts, src/device.ts) and the phone
 * (lib/data/lesson_blocks.dart, lib/screens/child_paper.dart).
 */

export const PAPER_KINDS: { key: PaperKind; label: string; hint: string; fil: string }[] = [
  { key: 'notebook', label: 'Notebook', hint: 'The child writes in their own notebook.', fil: 'kuwaderno' },
  { key: 'sheet', label: 'Activity sheet / paper', hint: 'The child writes on an activity sheet or a piece of paper.', fil: 'papel' },
];

/** Checked by the teacher, not by the phone: on paper, on the floor, or in the child's own words on the phone. */
export function isPaper(s: SetBlock | null | undefined): boolean {
  return s?.where === 'paper';
}

/** Notebook unless the teacher chose another place. */
export function paperKind(s: SetBlock): PaperKind {
  return s.paper === 'sheet' || s.paper === 'floor' || writesOnPhone(s) ? s.paper! : 'notebook';
}

/** The instruction a paper activity starts with, in the lesson's language (English, or Filipino for any other). */
export function paperInstruction(kind: PaperKind, language: string | undefined): string {
  const english = /^english$/i.test((language ?? '').trim());
  if (kind === 'floor') return english ? 'Play it on the floor with your family.' : 'Laruin ito sa sahig kasama ang pamilya mo.';
  if (kind === 'sheet') {
    return english ? 'Write your answers on your activity sheet or a piece of paper.' : 'Isulat ang iyong mga sagot sa activity sheet o sa isang papel.';
  }
  return english ? 'Write your answers in your notebook.' : 'Isulat ang iyong mga sagot sa iyong kuwaderno.';
}

/** Every instruction the portal fills in by itself: changing where the child answers may replace one of these. */
export function isStarterInstruction(text: string, starters: string[]): boolean {
  const t = text.trim();
  if (!t) return true;
  const paper = (['notebook', 'sheet', 'floor'] as const).flatMap((k) => [paperInstruction(k, 'English'), paperInstruction(k, 'Filipino')]);
  return [...paper, ...starters].some((s) => s.trim() === t);
}

/**
 * The 2 to 3 answers to pick from for one question of a "Choices" activity: its own choices, or the answer and two
 * other answers of the activity in a fixed mixed order (as on the phone).
 */
export function choiceOptions(items: SetItem[], i: number): string[] {
  if (items[i]?.choices?.length) return items[i].choices!;
  const others = items.filter((_, k) => k !== i).map((it) => it.answer);
  const list = [items[i]?.answer, others[i % Math.max(1, others.length)], others[(i + 1) % Math.max(1, others.length)]].filter(
    (x, k, a): x is string => !!x && a.indexOf(x) === k,
  );
  return list.map((x, k) => ({ x, k: (k * 7 + i * 3) % 5 })).sort((a, b) => a.k - b.k).map((o) => o.x);
}

/** What a child's finished lesson says about one paper activity: "Done on paper · checked 4 of 5". */
export function paperLine(p: PaperWork): string {
  const where = p.own ? 'Written on the phone' : 'Done on paper';
  const mins = Math.max(1, Math.round(p.seconds / 60));
  const checked = p.checked === undefined ? 'not checked yet' : `checked: ${p.checked} of ${p.items} right`;
  return `${p.title || 'Activity'} · ${where} in ${mins} min · ${checked}`;
}

/** A result with the teacher's check of one paper activity (null clears it), as the server keeps it. */
export function withPaperCheck(r: LessonResult, page: string, checked: number | null): LessonResult {
  return {
    ...r,
    paper: (r.paper ?? []).map((p) => {
      if (p.page !== page) return p;
      const { checked: _old, ...rest } = p;
      void _old;
      return checked === null ? rest : { ...rest, checked: Math.max(0, Math.min(p.items, checked)) };
    }),
  };
}

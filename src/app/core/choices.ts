import { Activity, ChoiceMedia } from './models';

/**
 * The choices of a tap question with a picture or a sound (AHA, 16 Dec 2026: "Add an option to input pictures and sound
 * as response options"). `choiceMedia` holds one entry for each choice, in order, and is left out when every choice is
 * words only. Keep in step with the server (teaching/pack-checks.ts) and the phone (data/server.dart).
 */

const FIELDS = ['pictureId', 'pictureBytes', 'audioId', 'audioBytes', 'audioSeconds'] as const;

/** What choice [i] shows or says besides its words. */
export function choiceMediaOf(a: Pick<Activity, 'choiceMedia'>, i: number): ChoiceMedia {
  return a.choiceMedia?.[i] ?? {};
}

/** A choice needs words, a picture or a sound. */
export function choiceFilled(a: Pick<Activity, 'choices' | 'choiceMedia'>, i: number): boolean {
  const m = choiceMediaOf(a, i);
  return !!(a.choices[i]?.trim() || m.pictureId || m.audioId);
}

/** The list for [count] choices without the fields that are not set; undefined when every choice is words only. */
export function tidyChoiceMedia(list: ChoiceMedia[], count: number): ChoiceMedia[] | undefined {
  const out = Array.from({ length: count }, (_, i) => {
    const m: ChoiceMedia = {};
    for (const k of FIELDS) if (list[i]?.[k] !== undefined) Object.assign(m, { [k]: list[i][k] });
    return m;
  });
  return out.some((m) => m.pictureId || m.audioId) ? out : undefined;
}

/** The list after choice [i] got or lost a picture or a sound. */
export function withChoiceMedia(a: Pick<Activity, 'choices' | 'choiceMedia'>, i: number, change: ChoiceMedia): ChoiceMedia[] | undefined {
  const list = a.choices.map((_, j) => (j === i ? { ...choiceMediaOf(a, j), ...change } : choiceMediaOf(a, j)));
  return tidyChoiceMedia(list, a.choices.length);
}

/** The list after choice [i] was removed. */
export function withoutChoice(a: Pick<Activity, 'choices' | 'choiceMedia'>, i: number): ChoiceMedia[] | undefined {
  return a.choiceMedia && tidyChoiceMedia(a.choiceMedia.filter((_, j) => j !== i), a.choices.length - 1);
}

/** Every picture and sound on the choices of these questions. */
export function choiceMediaIds(activities: Pick<Activity, 'choiceMedia'>[]): string[] {
  return activities.flatMap((a) => (a.choiceMedia ?? []).flatMap((m) => [m.pictureId, m.audioId])).filter((x): x is string => !!x);
}

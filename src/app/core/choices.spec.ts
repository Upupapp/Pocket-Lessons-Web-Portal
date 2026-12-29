import { describe, expect, it } from 'vitest';
import { choiceFilled, tidyChoiceMedia, withChoiceMedia, withoutChoice } from './choices';

const a = { choices: ['aso', '', 'ibon'], choiceMedia: [{}, { pictureId: 'img_1', pictureBytes: 900 }, { audioId: 'aud_1', audioBytes: 500, audioSeconds: 1 }] };

describe('pictures and sounds as choices', () => {
  it('a choice is filled by words, a picture or a sound', () => {
    expect([0, 1, 2].map((i) => choiceFilled(a, i))).toEqual([true, true, true]);
    expect(choiceFilled({ choices: ['', 'pusa'] }, 0)).toBe(false);
    // A sound still to be recorded is a choice too; once it is recorded, the recording says so.
    expect(choiceFilled({ choices: ['', 'pusa'], choiceMedia: [{ sound: true }, {}] }, 0)).toBe(true);
    expect(tidyChoiceMedia([{ sound: true }, { sound: true, audioId: 'aud_2' }], 2)).toEqual([{ sound: true }, { audioId: 'aud_2' }]);
  });

  it('adds and takes away a picture on its own choice only', () => {
    const on = withChoiceMedia({ choices: ['', 'pusa'] }, 0, { pictureId: 'img_2', pictureBytes: 10 });
    expect(on).toEqual([{ pictureId: 'img_2', pictureBytes: 10 }, {}]);
    // With the last file gone, the question is words only again (the field is left out).
    expect(withChoiceMedia({ choices: ['', 'pusa'], choiceMedia: on }, 0, { pictureId: undefined, pictureBytes: undefined })).toBeUndefined();
  });

  it('stays in step when a choice is removed', () => {
    expect(withoutChoice(a, 0)).toEqual([a.choiceMedia[1], a.choiceMedia[2]]);
    expect(withoutChoice({ choices: ['1', '2'] }, 0)).toBeUndefined();
    expect(tidyChoiceMedia([a.choiceMedia[1]], 3)).toEqual([a.choiceMedia[1], {}, {}]);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { media } from './storage';
import { MediaTrash } from './media-trash';

let spy: { mock: { calls: unknown[][] }; mockRestore(): void };
const deleted = () => spy.mock.calls.map((c) => c[0]);

describe('MediaTrash', () => {
  beforeEach(() => {
    localStorage.removeItem('pl-media-trash');
    spy = vi.spyOn(media, 'delete').mockResolvedValue(undefined);
  });

  afterEach(() => spy.mockRestore());

  it('deletes at once when no editor is open', async () => {
    const t = new MediaTrash();
    await t.drop('aud_1');
    expect(deleted()).toEqual(['aud_1']);
  });

  it('keeps files while the editor is open, then deletes only the unused ones of known lessons', async () => {
    const t = new MediaTrash();
    const release = t.hold(() => 'lsn_a');
    await t.drop('img_gone');
    await t.drop('aud_back'); // brought back by Undo
    await t.drop('aud_copied'); // on the copied page, waiting to be pasted
    expect(deleted()).toEqual([]);
    await t.purge(new Set(['aud_back']), new Set(['aud_copied']), new Set(['lsn_a']));
    release();
    expect(deleted()).toEqual(['img_gone']);
    // The copied page's file is checked again next time; once it is not waiting any more it goes.
    await t.purge(new Set(), new Set(), new Set(['lsn_a']));
    expect(deleted()).toEqual(['img_gone', 'aud_copied']);
  });

  it("leaves another account's files alone (a lesson this teacher does not have)", async () => {
    const t = new MediaTrash();
    const release = t.hold(() => 'lsn_other');
    await t.drop('img_x');
    release();
    await t.purge(new Set(), new Set(), new Set(['lsn_mine']));
    expect(deleted()).toEqual([]);
    // Kept in this browser for that teacher's next visit.
    const again = new MediaTrash();
    await again.purge(new Set(), new Set(), new Set(['lsn_other']));
    expect(deleted()).toEqual(['img_x']);
  });
});

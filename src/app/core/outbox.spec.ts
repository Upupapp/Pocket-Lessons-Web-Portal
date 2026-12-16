import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { Outbox } from './outbox';

const take = new Blob(['x'.repeat(600)], { type: 'audio/webm' });

describe('Outbox: new recordings on their way to the server', () => {
  it('says "sending" at once, and a record that names the recording waits for it', async () => {
    let end!: () => void;
    const box = new Outbox(() => new Promise<void>((r) => (end = r)), []);
    box.send('aud_1', take);
    expect(box.state()).toEqual({ aud_1: 'sending' });
    let saved = false;
    const save = box.arrived({ pages: [{ audioId: 'aud_1' }] }).then(() => (saved = true));
    await box.arrived({ pages: [{ audioId: 'aud_10' }] }); // another lesson does not wait
    await Promise.resolve();
    expect(saved).toBe(false);
    end();
    await save;
    expect(saved).toBe(true);
    expect(box.state()).toEqual({});
  });

  it('tries again by itself after a short break in the internet', async () => {
    let calls = 0;
    const box = new Outbox(async () => {
      if (++calls < 3) throw new ApiError(0, 'offline');
    }, [1, 1]);
    box.send('aud_1', take);
    await box.arrived(['aud_1']);
    expect(calls).toBe(3);
    expect(box.state()).toEqual({});
  });

  it('keeps a recording the server did not get, and sends it again with the next save', async () => {
    let on = false;
    let calls = 0;
    const box = new Outbox(async () => {
      calls++;
      if (!on) throw new ApiError(413, 'Too big');
    }, [1, 1]);
    box.send('aud_1', take);
    const first = box.arrived(['aud_1']);
    await expect(first).rejects.toThrow('Too big');
    expect(calls).toBe(1); // refused: no use in trying by itself
    expect(box.state()).toEqual({ aud_1: 'failed' });
    on = true;
    await box.arrived(['aud_1']);
    expect(box.state()).toEqual({});
  });

  it('a deleted recording is forgotten after its upload ended', async () => {
    const box = new Outbox(async () => Promise.reject(new ApiError(0, 'offline')), []);
    box.send('aud_1', take);
    await box.drop('aud_1');
    expect(box.state()).toEqual({});
    await box.arrived(['aud_1']);
  });
});

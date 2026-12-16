import { signal } from '@angular/core';
import { ApiError } from './api';

/** A recording on its way to the server: kept here and playable already. 'failed' = not accepted yet. */
export type Sending = 'sending' | 'failed';

/**
 * New recordings on their way to the server. They play from this browser meanwhile; a record that names one is sent
 * only after arrived(), so a lesson never points at a recording the server does not have.
 */
export class Outbox {
  readonly state = signal<Readonly<Record<string, Sending>>>({});
  private readonly waiting = new Map<string, { blob: Blob; done: Promise<unknown> }>();

  /** `retryMs`: the waits between the tries of one recording, so a short break in the internet goes by unnoticed. */
  constructor(
    private readonly upload: (id: string, blob: Blob) => Promise<unknown>,
    private readonly retryMs: number[] = [1500, 5000],
  ) {}

  send(id: string, blob: Blob): void {
    this.mark(id, 'sending');
    // Gives an error back instead of rejecting, so nothing goes unhandled when nobody waits for it.
    const done = this.tries(id, blob).then(
      () => {
        this.forget(id);
        return undefined;
      },
      (err: unknown) => {
        if (this.waiting.has(id)) this.mark(id, 'failed');
        return err;
      },
    );
    this.waiting.set(id, { blob, done });
  }

  /** Sends one that did not go through once more. */
  again(id: string): void {
    const w = this.waiting.get(id);
    if (w && this.state()[id] === 'failed') this.send(id, w.blob);
  }

  /** Resolves when every recording named in this record is on the server; throws the reason when one was not accepted. */
  async arrived(record: unknown): Promise<void> {
    if (!this.waiting.size) return;
    const text = JSON.stringify(record) ?? '';
    for (const id of [...this.waiting.keys()].filter((x) => text.includes(`"${x}"`))) {
      this.again(id);
      const err = await this.waiting.get(id)?.done;
      if (err) throw err;
    }
  }

  /** Before a recording is deleted: its upload ends first, so it cannot arrive after the delete. */
  async drop(id: string): Promise<void> {
    await this.waiting.get(id)?.done;
    this.forget(id);
  }

  private async tries(id: string, blob: Blob): Promise<void> {
    for (let at = 0; ; at++) {
      try {
        await this.upload(id, blob);
        return;
      } catch (err) {
        // Only a lost connection or a busy server is worth another try.
        const again = !(err instanceof ApiError) || err.status === 0 || err.status >= 500;
        if (!again || at >= this.retryMs.length) throw err;
        await new Promise((r) => setTimeout(r, this.retryMs[at]));
      }
    }
  }

  private mark(id: string, to: Sending): void {
    this.state.update((all) => ({ ...all, [id]: to }));
  }

  private forget(id: string): void {
    this.waiting.delete(id);
    this.state.update(({ [id]: _gone, ...rest }) => rest);
  }
}

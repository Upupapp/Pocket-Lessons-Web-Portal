import { Injectable } from '@angular/core';
import { api } from './api';

/** How many opened photos and recordings stay in memory, so going back and forth does not download them again. */
const KEEP = 40;

/**
 * The photos of written work and reading recordings parents sent. Only the center's signed-in staff can open them, so
 * they come with the sign-in (not as plain links), and nothing is kept in this browser after the page is closed.
 */
@Injectable({ providedIn: 'root' })
export class SentWorkFiles {
  private readonly urls = new Map<string, Promise<string>>();

  /** An address for an <img> or <audio> of this page. */
  url(id: string): Promise<string> {
    const known = this.urls.get(id);
    if (known) return known;
    const next = api.download(`/sent-work/${encodeURIComponent(id)}/file`).then((blob) => URL.createObjectURL(blob));
    this.urls.set(id, next);
    next.catch(() => this.urls.delete(id));
    if (this.urls.size > KEEP) {
      const oldest = this.urls.keys().next().value!;
      this.drop(oldest);
    }
    return next;
  }

  drop(id: string): void {
    const u = this.urls.get(id);
    this.urls.delete(id);
    void u?.then((x) => URL.revokeObjectURL(x)).catch(() => undefined);
  }
}

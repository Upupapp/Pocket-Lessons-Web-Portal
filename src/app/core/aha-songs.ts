import { Injectable, signal } from '@angular/core';
import { api, apiMode } from './api';
import { Song } from './models';

/** One of AHA's class songs, as the server keeps it (the words are not in the portal's own code). */
export interface AhaSong {
  key: string;
  title: string;
  language: 'Filipino' | 'English';
  /** When AHA sings it in class ("Before reading"). */
  when: string;
  /** The tune it is sung to. */
  tune: string;
  lines: string[];
}

/** AHA's three class songs (Plan 12), read once from the server when a Sing-Along Page is open. */
@Injectable({ providedIn: 'root' })
export class AhaSongs {
  readonly list = signal<AhaSong[]>([]);
  private asked = false;

  load(): void {
    if (this.asked || !apiMode) return;
    this.asked = true;
    api
      .get<{ songs: AhaSong[] }>('/songs')
      .then((r) => this.list.set(r.songs))
      // Not reached: asked again the next time a Sing-Along Page opens.
      .catch(() => (this.asked = false));
  }
}

/** A song page started from AHA's song: its name and its words in one verse, as AHA wrote them. */
export function songFrom(s: AhaSong): Song {
  return { title: s.title, verses: [{ lines: [...s.lines] }], aha: s.key };
}

/**
 * Whether the words are still AHA's song: the teacher may change some, but once no line of it is left it is another
 * song (and needs its source, like any other).
 */
export function stillAha(song: Song, songs: readonly AhaSong[]): boolean {
  if (!song.aha) return false;
  const own = songs.find((s) => s.key === song.aha);
  const lines = new Set(song.verses.flatMap((v) => v.lines).map((l) => l.trim()).filter(Boolean));
  if (!lines.size) return false;
  return !own || own.lines.some((l) => lines.has(l.trim()));
}

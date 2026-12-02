import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { Song } from '../../core/models';
import { SongEditor } from './song-editor';

// A made-up song (not a real one).
const song: Song = {
  verses: [{ lines: ['Isa dalawa'] }, { lines: ['Kanta tayo'], koro: true }, { lines: ['Tatlo apat'] }],
};

describe('writing a song on a Sing-Along Page', () => {
  let out: Song[];
  beforeEach(() => {
    out = [];
    TestBed.configureTestingModule({ imports: [SongEditor] });
  });

  function mount(s: Song): ComponentFixture<SongEditor> {
    const f = TestBed.createComponent(SongEditor);
    f.componentRef.setInput('song', s);
    f.componentInstance.changed.subscribe((x) => out.push(x));
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<SongEditor>) => f.nativeElement as HTMLElement;

  it('numbers the verses without the Chorus, shows the order they are sung in, and reminds about songs one may use', () => {
    const f = mount(song);
    expect([...el(f).querySelectorAll('.vn')].map((x) => x.textContent?.trim())).toEqual(['Verse 1', 'Chorus', 'Verse 2']);
    expect([...el(f).querySelectorAll('.order .chip')].map((x) => x.textContent?.trim())).toEqual(['1', 'Chorus', '2', 'Chorus']);
    expect(el(f).querySelector('.rights')?.textContent).toContain('Don’t upload recordings');
  });

  it('a song has one Chorus: marking another verse unmarks the first', () => {
    const f = mount(song);
    const boxes = [...el(f).querySelectorAll<HTMLInputElement>('.kt input')];
    boxes[2].checked = true;
    boxes[2].dispatchEvent(new Event('change'));
    expect(out.at(-1)!.verses.map((v) => !!v.koro)).toEqual([false, false, true]);
  });

  it('keeps the lines as typed (one per line), and adds and removes verses', () => {
    const f = mount(song);
    const area = el(f).querySelectorAll<HTMLTextAreaElement>('textarea')[0];
    area.value = 'Isa dalawa\nTatlo apat\n';
    area.dispatchEvent(new Event('input'));
    expect(out.at(-1)!.verses[0].lines).toEqual(['Isa dalawa', 'Tatlo apat', '']);
    (el(f).querySelector('.add') as HTMLButtonElement).click();
    expect(out.at(-1)!.verses).toHaveLength(4);
    const one = mount({ verses: [{ lines: [] }] });
    expect((el(one).querySelector('.tool.del') as HTMLButtonElement).disabled, 'the last verse stays').toBe(true);
  });
});

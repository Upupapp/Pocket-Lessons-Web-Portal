import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { OwnEntry } from '../core/models';
import { OwnWords } from './own-words-list';

const shown = (own: OwnEntry[]) => {
  const f = TestBed.createComponent(OwnWords);
  f.componentRef.setInput('own', own);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
};

describe('what a child wrote, for the teacher', () => {
  it('an answer stands under its question; words and sentences of their own stay as they were', () => {
    const el = shown([
      { t: 'bola', k: 'word' },
      { t: 'Ang bola ay pula.', k: 'sentence' },
      { t: '😀 Masaya', k: 'pick', q: 'Kumusta ka ngayong araw?' },
      { t: 'Natutunan ko na mahalaga ang tumulong.', k: 'sentence', q: 'Ano ang natutunan mo?' },
    ]);
    expect([...el.querySelectorAll('.w span')].map((x) => x.textContent)).toEqual(['bola']);
    expect([...el.querySelectorAll('.s')].map((x) => x.textContent)).toEqual(['Ang bola ay pula.']);
    expect([...el.querySelectorAll('dl > div')].map((x) => [x.querySelector('dt')!.textContent, x.querySelector('dd')!.textContent])).toEqual([
      ['Kumusta ka ngayong araw?', '😀 Masaya'],
      ['Ano ang natutunan mo?', 'Natutunan ko na mahalaga ang tumulong.'],
    ]);
  });
});

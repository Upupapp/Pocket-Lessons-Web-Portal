import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DataService } from '../core/data.service';
import { ClassInfo } from '../core/models';
import { ClassPicker } from './class-picker';

const cls = (id: string, extra: Partial<ClassInfo> = {}) => ({ id, name: `Group ${id}`, program: 'Sample Program', level: 'Word', schedule: '', children: 3, mine: true, canSend: true, ...extra }) as ClassInfo;
const request = { name: 'Group D', program: 'Sample Program', level: 'Word', schedule: 'Mon to Fri · 1:00–2:30 PM' };

describe('Asking for a class under the list of classes', () => {
  function show(classes: ClassInfo[], asked: boolean) {
    const data = TestBed.inject(DataService);
    data.classes.set(classes);
    data.settings.set({ computerVoice: false, ...(asked ? { classRequestedAt: '2026-12-17T02:00:00.000Z', classRequest: request } : {}) });
    const f = TestBed.createComponent(ClassPicker);
    f.componentRef.setInput('picked', ['X']);
    let asks = 0;
    f.componentInstance.ask.subscribe(() => asks++);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const words = (x: Element) => x.textContent!.replace(/\s+/g, ' ').trim();
    el.querySelector<HTMLButtonElement>('.ask button')!.click();
    return { ask: [...el.querySelector('.ask')!.children].map(words).join(' | '), all: words(el), asks };
  }

  it('a teacher with no class asks for one; a teacher with classes asks for another', () => {
    const none = show([], false);
    expect(none.all).toContain('You have no classes yet. Ask your administrator for one: say its name, program, days and time.');
    expect([none.ask, none.asks]).toEqual(['Ask your administrator', 1]);
    const some = show([cls('A'), cls('X', { mine: false, canSend: false, teacherName: 'Sample Teacher' })], false);
    expect(some.ask).toBe('Need another class? | Ask your administrator');
    expect(some.all).toContain('Also sent to Group X (Sample Teacher’s class).');
  });

  it('once asked, it says what they asked for, to change it', () => {
    expect(show([], true).ask).toBe('Asked your administrator on 17 Dec: Group D · Sample Program · Word · Mon to Fri · 1:00–2:30 PM. | Change your request');
    expect(show([cls('A')], true).ask).toMatch(/^You asked for another class on 17 Dec: Group D · /);
  });
});

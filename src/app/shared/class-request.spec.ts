import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AdminService } from '../core/admin.service';
import { ClassRequest } from '../core/class-request';
import { DataService, TeacherSettings } from '../core/data.service';
import { Processing, ProcessOptions } from '../core/processing';
import { ClassRequestDialog } from './class-request';

// Made-up programs and a stand-in for the server: the test never reaches one.
const admin = { programs: async () => [{ id: 'prg_test', name: 'Sample Program', active: true, sortOrder: 1 }] } as unknown as AdminService;
const processing = {
  run: async (o: ProcessOptions) => {
    await o.run?.();
    return { ok: true };
  },
} as unknown as Processing;

beforeAll(() => {
  const d = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
  d['showModal'] ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  d['close'] ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
  // jsdom has no matchMedia: the pop-up closes at once, as with reduced motion.
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

afterAll(() => vi.unstubAllGlobals());

describe('a teacher asking for a class', () => {
  async function open(settings: TeacherSettings) {
    const sent: (ClassRequest | 'taken back')[] = [];
    const data = {
      settings: signal(settings),
      requestClass: async (r: ClassRequest) => void sent.push(r),
      takeBackRequest: async () => void sent.push('taken back'),
    } as unknown as DataService;
    TestBed.configureTestingModule({
      imports: [ClassRequestDialog],
      providers: [
        { provide: AdminService, useValue: admin },
        { provide: DataService, useValue: data },
        { provide: Processing, useValue: processing },
      ],
    });
    const f = TestBed.createComponent(ClassRequestDialog);
    for (let i = 0; i < 50 && !f.componentInstance.programs().length; i++) await new Promise((r) => setTimeout(r));
    await settle(f);
    return { f, sent };
  }
  async function settle(f: ComponentFixture<ClassRequestDialog>): Promise<void> {
    f.detectChanges();
    await f.whenStable();
  }
  const el = (f: ComponentFixture<ClassRequestDialog>) => f.nativeElement as HTMLElement;
  const box = <T extends HTMLElement>(f: ComponentFixture<ClassRequestDialog>, name: string) => el(f).querySelector<T>(`[name=${name}]`)!;
  async function send(f: ComponentFixture<ClassRequestDialog>): Promise<void> {
    el(f).querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle(f);
    await new Promise((r) => setTimeout(r));
  }

  async function fill(f: ComponentFixture<ClassRequestDialog>, name: string, value: string): Promise<void> {
    const b = box<HTMLInputElement | HTMLSelectElement>(f, name);
    b.value = value;
    b.dispatchEvent(new Event(b instanceof HTMLSelectElement ? 'change' : 'input'));
    await settle(f);
  }
  const day = (f: ComponentFixture<ClassRequestDialog>, name: string) => el(f).querySelector<HTMLButtonElement>(`.days [aria-label=${name}]`)!;
  async function press(f: ComponentFixture<ClassRequestDialog>, ...names: string[]): Promise<void> {
    for (const n of names) day(f, n).click();
    await settle(f);
  }
  const message = (f: ComponentFixture<ClassRequestDialog>) => el(f).querySelector('.dlg-error')?.textContent?.trim() ?? null;

  it('needs the class name, a program, the days and the time; the reading level may be "Not sure yet"', async () => {
    const { f, sent } = await open({ computerVoice: false });
    expect(el(f).textContent).toContain('Ask for a class');
    await send(f);
    expect(message(f)).toBe('Enter the class name, choose a program, choose the days and enter the time it starts and ends.');
    expect(document.activeElement).toBe(box(f, 'n'));
    expect(['n', 'p', 'start', 'end'].every((n) => box(f, n).classList.contains('miss'))).toBe(true);
    expect(el(f).querySelector('.days')!.classList).toContain('miss');

    // The message gets shorter as each box is filled, and the cursor goes to the first one still needed.
    await fill(f, 'n', 'Group D');
    await fill(f, 'p', 'Sample Program');
    expect(message(f)).toBe('Choose the days and enter the time it starts and ends.');
    await send(f);
    expect(document.activeElement).toBe(day(f, 'Monday'));
    await press(f, 'Monday', 'Wednesday', 'Friday', 'Thursday', 'Thursday');
    await fill(f, 'start', '13:00');
    expect(message(f)).toBe('Enter the time it ends.');
    await fill(f, 'end', '12:30');
    expect(message(f)).toBeNull();
    await send(f);
    expect(message(f)).toBe('The class ends after it starts.');
    expect(document.activeElement).toBe(box(f, 'end'));
    expect(sent).toEqual([]);

    await fill(f, 'end', '14:30');
    await send(f);
    expect(sent).toEqual([{ name: 'Group D', program: 'Sample Program', level: null, schedule: 'Mon, Wed, Fri · 1:00–2:30 PM' }]);
    expect(message(f)).toBeNull();
  });

  const asked = { computerVoice: false, classRequestedAt: '2026-12-13T00:00:00.000Z' };
  it('asked before: opens with what they asked for, to change it or take it back', async () => {
    const { f, sent } = await open({ ...asked, classRequest: { name: 'Group D', program: 'Sample Program', level: 'Word', schedule: 'Mon to Fri · 1:00–2:30 PM' } });
    expect(el(f).textContent).toContain('Change your request');
    expect(['n', 'p', 'l', 'start', 'end'].map((n) => box<HTMLInputElement>(f, n).value)).toEqual(['Group D', 'Sample Program', 'Word', '13:00', '14:30']);
    expect([...el(f).querySelectorAll('.days .on')].map((b) => b.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    await press(f, 'Friday');
    await send(f);
    expect(sent).toEqual([{ name: 'Group D', program: 'Sample Program', level: 'Word', schedule: 'Mon to Thu · 1:00–2:30 PM' }]);

    el(f).querySelector<HTMLButtonElement>('.dlg-actions .start')!.click();
    await new Promise((r) => setTimeout(r));
    expect(sent[1]).toBe('taken back');
  });

  it('asked before the name and the end time were asked for: it needs them now', async () => {
    const { f, sent } = await open({ ...asked, classRequest: { name: null, program: 'Sample Program', level: null, schedule: 'Mon to Fri · 1:00 PM' } });
    await send(f);
    expect(message(f)).toBe('Enter the class name and enter the time it ends.');
    await fill(f, 'n', 'Group D');
    await fill(f, 'end', '14:00');
    await send(f);
    expect(sent).toEqual([{ name: 'Group D', program: 'Sample Program', level: null, schedule: 'Mon to Fri · 1:00–2:00 PM' }]);
  });
});

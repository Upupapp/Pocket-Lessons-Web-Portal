import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AdminService } from '../../core/admin.service';
import { ClassRequest } from '../../core/class-request';
import { DataService, TeacherSettings } from '../../core/data.service';
import { Processing, ProcessOptions } from '../../core/processing';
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
    const sent: ClassRequest[] = [];
    const data = { settings: signal(settings), requestClass: async (r: ClassRequest) => void sent.push(r) } as unknown as DataService;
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

  it('needs a program; the reading level may be "Not sure yet" and the schedule may be empty', async () => {
    const { f, sent } = await open({ computerVoice: false });
    expect(el(f).textContent).toContain('Ask for a class');
    await send(f);
    expect(el(f).querySelector('.dlg-error')?.textContent?.trim()).toBe('Choose a program.');
    expect(box(f, 'p').classList).toContain('miss');
    expect(document.activeElement).toBe(box(f, 'p'));
    expect(sent).toEqual([]);

    const program = box<HTMLSelectElement>(f, 'p');
    program.value = 'Sample Program';
    program.dispatchEvent(new Event('change'));
    await settle(f);
    expect(el(f).querySelector('.dlg-error')).toBeNull();
    await send(f);
    expect(sent).toEqual([{ program: 'Sample Program', level: null, schedule: null }]);
  });

  it('asked before: opens with what they asked for, to change it', async () => {
    const { f, sent } = await open({
      computerVoice: false,
      classRequestedAt: '2026-12-13T00:00:00.000Z',
      classRequest: { program: 'Sample Program', level: 'Word', schedule: 'Mon to Fri · 1:00 PM' },
    });
    expect(el(f).textContent).toContain('Change your request');
    expect(box<HTMLSelectElement>(f, 'p').value).toBe('Sample Program');
    expect(box<HTMLSelectElement>(f, 'l').value).toBe('Word');
    expect(box<HTMLInputElement>(f, 's').value).toBe('Mon to Fri · 1:00 PM');
    await send(f);
    expect(sent).toEqual([{ program: 'Sample Program', level: 'Word', schedule: 'Mon to Fri · 1:00 PM' }]);
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeAll, describe, expect, it } from 'vitest';
import { AdminClass, AdminStaff, ClassInput } from '../../core/admin-models';
import { AdminService } from '../../core/admin.service';
import { Processing, ProcessOptions } from '../../core/processing';
import { AdminClassesPage } from './classes';

// Made-up data, served here: the test never reaches a server.
const cls = (id: string, program: string, level: string) =>
  ({ id, name: `Class ${id}`, centerId: 'ctr_test', center: 'Sample Center', program, level, schedule: '', children: 0, teachers: [], teacherIds: [], schoolYear: null }) as unknown as AdminClass;
const saved: ClassInput[] = [];
const admin = {
  saveClass: async (_id: string, c: ClassInput) => void saved.push(c),
  centers: async () => [{ id: 'ctr_test', name: 'Sample Center' }],
  classes: async () => [cls('A', 'Other Program', 'Word'), cls('B', 'Sample Program', 'Short Story'), cls('C', 'Sample Program', 'Word')],
  staff: async () => [],
  students: async () => [],
  programs: async () => [
    { id: 'prg_test', name: 'Sample Program', active: true, sortOrder: 1 },
    { id: 'prg_other', name: 'Other Program', active: true, sortOrder: 2 },
  ],
  schoolYears: async () => [],
} as unknown as AdminService;
const processing = {
  run: async (o: ProcessOptions) => {
    await o.run?.();
    return { ok: true };
  },
} as unknown as Processing;
const teacher = {
  id: 'usr_test',
  name: 'Sample Teacher',
  centerId: 'ctr_test',
  center: 'Sample Center',
  active: true,
  classes: [],
  classIds: [],
  request: { name: 'Group D', program: 'Sample Program', level: 'Word', schedule: 'Mon to Fri · 1:00–2:30 PM', at: '2026-12-13T00:00:00.000Z' },
} as unknown as AdminStaff;

// The test page has no modal dialogs: the pop-up opens as a plain one.
beforeAll(() => {
  const d = HTMLDialogElement.prototype as unknown as Record<string, unknown>;
  d['showModal'] ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  d['close'] ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

describe('the New class form', () => {
  async function open(): Promise<ComponentFixture<AdminClassesPage>> {
    TestBed.configureTestingModule({ imports: [AdminClassesPage], providers: [provideRouter([]), { provide: AdminService, useValue: admin }] });
    const f = TestBed.createComponent(AdminClassesPage);
    // The page's centers, programs and teachers load first (the pop-up opens on the first center).
    for (let i = 0; i < 50 && !f.componentInstance.loaded(); i++) await new Promise((r) => setTimeout(r));
    f.componentInstance.startNew();
    f.detectChanges();
    await f.whenStable();
    return f;
  }
  const el = (f: ComponentFixture<AdminClassesPage>) => f.nativeElement as HTMLElement;
  const box = <T extends HTMLElement>(f: ComponentFixture<AdminClassesPage>, name: string) => el(f).querySelector<T>(`[name=${name}]`)!;
  const message = (f: ComponentFixture<AdminClassesPage>) => el(f).querySelector('.dlg-error')?.textContent?.trim() ?? null;
  async function settle(f: ComponentFixture<AdminClassesPage>): Promise<void> {
    f.detectChanges();
    await f.whenStable();
  }
  async function type(f: ComponentFixture<AdminClassesPage>, text: string): Promise<void> {
    const input = box<HTMLInputElement>(f, 'n');
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await settle(f);
  }
  async function addClass(f: ComponentFixture<AdminClassesPage>): Promise<void> {
    el(f).querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await settle(f);
  }

  it('names only what is missing, marks that box in red and moves the cursor to it', async () => {
    const f = await open();
    await type(f, 'Group D');
    expect(message(f)).toBeNull();
    await addClass(f);

    const program = box<HTMLSelectElement>(f, 'p');
    expect(message(f)).toBe('Choose a program.');
    expect(program.classList).toContain('miss');
    expect(program.getAttribute('aria-invalid')).toBe('true');
    expect(program.getAttribute('aria-describedby')).toBe('cls-missing');
    expect(document.activeElement).toBe(program);
    expect(box(f, 'c').classList).not.toContain('miss');
    expect(box(f, 'n').classList).not.toContain('miss');

    // Choosing a program clears the red box and the message.
    program.value = program.options[1].value;
    program.dispatchEvent(new Event('change'));
    await settle(f);
    expect(program.classList).not.toContain('miss');
    expect(program.hasAttribute('aria-invalid')).toBe(false);
    expect(message(f)).toBeNull();
  });

  it('lists every missing box in the order of the form, and the message shrinks as each is filled', async () => {
    const f = await open();
    await addClass(f);
    expect(message(f)).toBe('Enter the class name and choose a program.');
    expect(document.activeElement).toBe(box(f, 'n'));
    expect(box(f, 'n').classList).toContain('miss');

    await type(f, 'Group D');
    expect(message(f)).toBe('Choose a program.');
    expect(box(f, 'n').classList).not.toContain('miss');
  });

  it('a new pop-up starts clean, and the typing boxes do not offer old entries', async () => {
    const f = await open();
    await addClass(f);
    expect(message(f)).not.toBeNull();
    f.componentInstance.startNew();
    await settle(f);
    expect(message(f)).toBeNull();
    expect(el(f).querySelectorAll('.miss').length).toBe(0);
    expect(box(f, 'n').getAttribute('autocomplete')).toBe('off');
  });
});

describe('giving a teacher the class they asked for', () => {
  async function page(): Promise<ComponentFixture<AdminClassesPage>> {
    saved.length = 0;
    TestBed.configureTestingModule({
      imports: [AdminClassesPage],
      providers: [provideRouter([]), { provide: AdminService, useValue: admin }, { provide: Processing, useValue: processing }],
    });
    const f = TestBed.createComponent(AdminClassesPage);
    for (let i = 0; i < 50 && !f.componentInstance.loaded(); i++) await new Promise((r) => setTimeout(r));
    return f;
  }

  it('lists the classes that fit the request first, and a new class starts with what they asked for', async () => {
    const f = await page();
    const p = f.componentInstance;
    expect(p.classesFor(teacher).map((c) => c.name)).toEqual(['Class C', 'Class B', 'Class A']);

    p.giving.set(teacher);
    f.detectChanges();
    const make = (f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.new-with')!;
    expect(make.textContent).toBe('+ New class “Group D” with Sample Teacher');
    make.click();
    expect(p.form).toMatchObject({ centerId: 'ctr_test', name: 'Group D', program: 'Sample Program', level: 'Word', times: { days: [1, 2, 3, 4, 5], start: '13:00', end: '14:30' }, teacherIds: ['usr_test'] });
    await p.save();
    expect(saved).toEqual([{ centerId: 'ctr_test', name: 'Group D', program: 'Sample Program', level: 'Word', schedule: 'Mon to Fri · 1:00–2:30 PM', schoolYear: null, teacherIds: ['usr_test'] }]);

    // A program no longer on the list, or a level left on "Not sure yet": the administrator chooses (no level is filled in
    // silently; live QA run of 23 Dec 2026, P-06).
    p.newClassFor({ ...teacher, request: { name: 'Rosal', program: 'Sample Program', level: null, schedule: 'Mon to Fri · 1:00–2:30 PM', at: '' } } as AdminStaff);
    expect(p.form).toMatchObject({ name: 'Rosal', program: 'Sample Program', level: '' });
    saved.length = 0;
    await p.save();
    expect(saved).toEqual([]);
    expect(p.missingText(p.missing())).toBe('Choose the reading level.');
    p.form.level = 'Beginner';
    await p.save();
    expect(saved.map((c) => (c as { level: string }).level)).toEqual(['Beginner']);
    p.newClassFor({ ...teacher, request: { name: null, program: 'Old Program', level: null, schedule: null, at: '' } } as AdminStaff);
    expect(p.form).toMatchObject({ name: '', program: '', level: '', times: { days: [], start: '', end: '' } });
    // A new class made without a request still starts on Word.
    p.startNew({ centerId: 'ctr_test' });
    expect(p.form.level).toBe('Word');
  });

  it('a schedule written before in other words stays until the days or the time are changed', async () => {
    const f = await page();
    const p = f.componentInstance;
    const older = { ...cls('C', 'Sample Program', 'Word'), schedule: 'Mon to Fri, after lunch' };
    const note = () => (f.nativeElement as HTMLElement).querySelector('pl-schedule-field .hint')?.textContent?.trim();
    const settle = async () => {
      f.detectChanges();
      await f.whenStable();
    };
    p.edit(older);
    await settle();
    expect(note()).toBe('Written before as “Mon to Fri, after lunch”. It stays until you change the days or the time.');
    await p.save();
    expect(saved[0].schedule).toBe('Mon to Fri, after lunch');

    p.edit(older);
    await settle();
    const start = (f.nativeElement as HTMLElement).querySelector<HTMLInputElement>('[name=start]')!;
    start.value = '13:00';
    start.dispatchEvent(new Event('input'));
    await settle();
    expect(note()).toBe('Written before as “Mon to Fri, after lunch”. The days and time above replace it.');
    await p.save();
    expect(saved[1].schedule).toBe('Mon to Fri · 1:00 PM');
    // Nothing has to be filled in here, but an end needs a start, and comes after it.
    p.edit({ ...older, schedule: '' });
    p.form.times = { days: [], start: '', end: '14:00' };
    await p.save();
    expect([saved.length, p.formError()]).toEqual([2, 'Enter the time the class starts.']);
  });
});

import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminClass, AdminFamily, AdminStaff, AdminStudent } from '../../core/admin-models';
import { AdminService, adminError } from '../../core/admin.service';
import { ApiError } from '../../core/api';
import { Processing, ProcessOptions } from '../../core/processing';
import { todayPh } from '../../core/time';
import type { PeopleData } from '../../shared/people/people-data';
import { AdminClassesPage } from './classes';
import { AdminStaffPage } from './staff';
import { AdminStudentsPage } from './students';

// Made-up centers and people, served here: the test never reaches a server.
const LONG_AGO = '2026-01-05T02:00:00.000Z';
const today = todayPh();
const CENTERS = [
  { id: 'ctr_a', name: 'Center A' },
  { id: 'ctr_b', name: 'Center B' },
];
const at = (centerId: string) => ({ centerId, center: CENTERS.find((c) => c.id === centerId)!.name });
const cls = (id: string, centerId: string, teacherIds: string[] = []) => ({ id, name: `Class ${id}`, ...at(centerId), program: 'Sample Program', level: 'Word', children: 5, teachers: teacherIds, teacherIds }) as unknown as AdminClass;
const person = (name: string, centerId: string, more: Partial<AdminStaff> = {}) =>
  ({
    id: `usr_${name.toLowerCase()}`, name: `${name} Sample`, email: `${name.toLowerCase()}@aha.example`, ...at(centerId), role: 'Teacher', roleKey: 'TEACHER', active: true, setupPending: false, classes: [], classIds: [],
    children: 0, followCenterIds: [], createdAt: LONG_AGO, ...more,
  }) as unknown as AdminStaff;
const off = (reason: string, more: object = {}) => ({ reason, since: '2026-02-02', note: '', classes: [], records: { trackers: 1, minutes: 60, lessons: 0, sessions: 1 }, canDelete: false, ...more });
const child = (name: string, centerId: string, more: Partial<AdminStudent> = {}) =>
  ({ id: `lrn_${name.toLowerCase()}`, name, surname: 'Sample', grade: 3, ...at(centerId), familyId: 'fam_1', parentName: 'Rosa Sample', enrollments: [], createdAt: LONG_AGO, left: false, ...more }) as unknown as AdminStudent;

const sent: [string, ...unknown[]][] = [];
const call = (name: string) => async (...args: unknown[]) => void sent.push([name, ...args]);
let answer: () => Promise<unknown>;
const admin = {
  centers: async () => CENTERS,
  classes: async () => [cls('1', 'ctr_a', ['usr_althea']), cls('2', 'ctr_b'), cls('3', 'ctr_a')],
  programs: async () => [],
  schoolYears: async () => [],
  staff: async () => [
    person('Benjie', 'ctr_a', { createdAt: new Date().toISOString(), setupPending: true }),
    person('Althea', 'ctr_a', { classes: ['Class 1'], classIds: ['1'], children: 5 }),
    person('Carmi', 'ctr_b', { change: { kind: 'moved', day: today, from: 'Center A' } }),
    person('Dina', 'ctr_a', { active: false, inactive: off('left', { classes: [{ id: '1', name: 'Class 1', program: 'Sample Program' }] }) as unknown as AdminStaff['inactive'] }),
  ],
  students: async () => [child('Ella', 'ctr_a', { left: true, inactive: off('moving') as unknown as AdminStudent['inactive'] }), child('Marco', 'ctr_a')],
  families: async () => [{ id: 'fam_1', parentName: 'Rosa Sample', ...at('ctr_a'), children: [{ id: 'lrn_ella' }, { id: 'lrn_marco' }], createdAt: LONG_AGO }] as unknown as AdminFamily[],
  staffOff: call('staffOff'),
  staffOn: call('staffOn'),
  studentOff: call('studentOff'),
  studentOn: call('studentOn'),
  classOff: call('classOff'),
  createStaff: () => answer(),
} as unknown as AdminService;
const processing = {
  run: async (o: ProcessOptions) => {
    try {
      await o.run?.();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: adminError(e) };
    }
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
  // jsdom has no matchMedia: a large screen, with reduced motion.
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  sent.length = 0;
  localStorage.clear();
});

async function show<T extends PeopleData>(page: Type<T>) {
  TestBed.configureTestingModule({ imports: [page], providers: [provideRouter([]), { provide: AdminService, useValue: admin }, { provide: Processing, useValue: processing }] });
  const f: ComponentFixture<T> = TestBed.createComponent(page);
  const el = f.nativeElement as HTMLElement;
  const settle = async () => {
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
  };
  for (let i = 0; i < 50 && !f.componentInstance.loaded(); i++) await new Promise((r) => setTimeout(r));
  await settle();
  const find = <E extends HTMLElement = HTMLElement>(css: string, words = '') => {
    const hit = Array.from(el.querySelectorAll<E>(css)).find((x) => x.textContent!.includes(words));
    if (!hit) throw new Error(`Not on the page: ${css} ${words}`);
    return hit;
  };
  return {
    page: f.componentInstance,
    el,
    find,
    all: (css: string) => Array.from(el.querySelectorAll(css), (x) => x.textContent!.replace(/\s+/g, ' ').trim()),
    click: async (css: string, words = '') => {
      find(css, words).click();
      await settle();
    },
    type: async (css: string, value: string, event = 'input') => {
      const box = find<HTMLInputElement>(css);
      box.value = value;
      box.dispatchEvent(new Event(event, { bubbles: true }));
      await settle();
    },
    submit: async (css: string) => {
      find(css).dispatchEvent(new Event('submit', { cancelable: true }));
      // The change is sent, and the lists are read again.
      for (let i = 0; i < 50 && f.componentInstance.busy(); i++) await new Promise((r) => setTimeout(r));
      await settle();
    },
    settle,
  };
}
/** The full names on the list that is open. */
const NAMES = '.reg tbody tr td:nth-child(2)';

describe('Teachers and staff', () => {
  it('has a card for each center, with who is new, moved or waiting, and one for everyone inactive', async () => {
    const p = await show(AdminStaffPage);
    expect(p.all('.center h2')).toEqual(['Center A', 'Center B', 'Inactive']);
    expect(p.all('.center .n')).toEqual(['2 people', '1 person', '1 person, from all centers']);
    expect(p.all('.center .pill')).toEqual(['New 1', 'Waiting for setup 1', 'Moved here 1']);
    // The buttons are behind the burger buttons.
    expect(p.el.textContent).not.toContain('Add a teacher');
    // The search goes through every center.
    await p.type('pl-people-tools input', 'carmi');
    expect(p.all('.center h2')).toEqual(['Center B']);
    expect(p.all('.center .n')).toEqual(['1 of 1 person']);
  });

  it("opens one center's people, and shows only the new ones when asked", async () => {
    const p = await show(AdminStaffPage);
    await p.click('.center:first-child .btn');
    expect(p.find('.pop h2').textContent).toBe('Teachers and staff of Center A');
    expect(p.all(NAMES)).toEqual(['Althea Sample', 'Benjie Sample']);
    await p.click('.pop .show button', 'New');
    expect(p.all(NAMES)).toEqual(['Benjie Sample']);
  });

  it('makes someone inactive with a reason, and warns about a class left without a teacher', async () => {
    const p = await show(AdminStaffPage);
    await p.click('.center:first-child .btn');
    await p.click('.reg tbody tr:first-child .bg-btn');
    await p.click('.over .acts .row', 'Make inactive');
    expect(p.find('.pw .after').textContent).toContain('Class 1 · Sample Program will have no teacher.');
    await p.submit('.pw');
    expect([p.find('.pw .dlg-error').textContent, sent.length]).toEqual(['Choose the reason.', 0]);
    await p.type('.pw [value=moving]', 'moving', 'change');
    await p.type('.pw [name=note]', ' To Center B ');
    await p.submit('.pw');
    expect(sent).toEqual([['staffOff', 'usr_althea', { reason: 'moving', day: today, note: 'To Center B' }]]);
    expect(p.el.querySelector('.pw')).toBeNull();
  });

  it('gives the old classes back at the old center', async () => {
    const p = await show(AdminStaffPage);
    p.page.openBack(p.page.inactive()[0]);
    await p.settle();
    expect(p.all('.pw .opt.on .tick')).toEqual(['Class 1 · Sample Program5 children · with usr_althea']);
    await p.submit('.pw');
    expect(sent).toEqual([['staffOn', 'usr_dina', { centerId: 'ctr_a', classIds: ['1'], day: today }]]);
  });

  it('offers the inactive account when its email is used for a new one', async () => {
    answer = () => Promise.reject(new ApiError(409, 'That email is taken.', { inactive: { id: 'usr_dina', name: 'Dina Sample', ...at('ctr_a'), since: '2026-02-02' } }));
    const p = await show(AdminStaffPage);
    p.page.openAdd('ctr_b');
    Object.assign(p.page.form, { name: 'Dina Sample', email: 'dina@aha.example' });
    await p.page.add();
    await p.settle();
    expect(p.find('.known').textContent).toContain('inactive since 2 Feb 2026, from Center A');
    await p.click('.known .btn');
    // At the center chosen for the new account.
    await p.submit('.pw');
    expect(sent).toEqual([['staffOn', 'usr_dina', { centerId: 'ctr_b', classIds: [], day: today }]]);
  });
});

describe('Students', () => {
  it("asks for the reason in a few words when AHA's report counts the child", async () => {
    const p = await show(AdminStudentsPage);
    p.page.turnOff(p.page.students()[1]);
    await p.settle();
    await p.type('.pw [value=dropped]', 'dropped', 'change');
    await p.submit('.pw');
    expect(sent).toEqual([]);
    expect(document.activeElement).toBe(p.find('.pw [name=note]'));
    await p.type('.pw [name=note]', 'Moved to the province');
    await p.submit('.pw');
    expect(sent).toEqual([['studentOff', 'lrn_marco', { reason: 'dropped', day: today, note: 'Moved to the province' }]]);
  });

  it('moves a child to a new center together with the active brothers and sisters', async () => {
    const p = await show(AdminStudentsPage);
    p.page.openChild(p.page.students()[0]);
    await p.settle();
    await p.submit('.pw');
    expect([p.find('.pw .dlg-error').textContent, sent.length]).toEqual(['Choose the new center.', 0]);
    await p.type('.pw [name=to]', 'ctr_b', 'change');
    expect(p.all('.pw .opt.on .kid b')).toEqual(['Ella Sample', 'Marco Sample', 'Rosa Sample']);
    await p.type('.pw .opt.on .kid [name=class]', '2', 'change');
    await p.submit('.pw');
    expect(sent).toEqual([
      ['studentOn', 'lrn_ella', { centerId: 'ctr_b', day: today, children: [{ id: 'lrn_ella', classIds: ['2'] }, { id: 'lrn_marco', classIds: [] }] }],
    ]);
  });
});

describe('Classes', () => {
  it('asks which class the children go on in when two classes are joined', async () => {
    const p = await show(AdminClassesPage);
    p.page.turnOff(p.page.active()[0]);
    await p.settle();
    await p.type('.pw [value=joined]', 'joined', 'change');
    await p.submit('.pw');
    expect([p.find('.pw .dlg-error').textContent, sent.length]).toEqual(['Choose the class its children go on in.', 0]);
    await p.type('.pw [name=join]', '3', 'change');
    await p.submit('.pw');
    expect(sent).toEqual([['classOff', '1', { reason: 'joined', day: today, note: '', joinClassId: '3' }]]);
  });
});

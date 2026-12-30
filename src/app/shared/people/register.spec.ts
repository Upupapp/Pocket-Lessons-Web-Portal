import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { col, text } from './people-model';
import { Register } from './register';

interface Row {
  id: string;
  name: string;
  kids: number | null;
}
const rows: Row[] = [
  { id: 'b', name: 'Benjie', kids: 2 },
  { id: 'a', name: 'Althea', kids: null },
  { id: 'c', name: 'Carmi', kids: 10 },
];
const columns = [col<Row>('name', 'Full name', 'Person', 200, (r) => text(r.name), { pin: true, sort: (r) => r.name }), col<Row>('kids', 'Children', 'Teaching', 100, (r) => text(r.kids), { num: true, sort: (r) => r.kids })];

describe('the register', () => {
  beforeEach(() => localStorage.clear());

  function open(list: Row[] = rows): ComponentFixture<Register<Row>> {
    TestBed.resetTestingModule().configureTestingModule({ imports: [Register], providers: [provideRouter([])] });
    const f = TestBed.createComponent<Register<Row>>(Register);
    const set = { label: 'Sample list', columns, rows: list, rowId: (r: Row) => r.id, rowName: (r: Row) => r.name, sortFirst: { key: 'name' }, keep: 'test' };
    for (const [k, v] of Object.entries(set)) f.componentRef.setInput(k, v);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<Register<Row>>) => f.nativeElement as HTMLElement;
  const names = (f: ComponentFixture<Register<Row>>) => Array.from(el(f).querySelectorAll('tbody tr'), (tr) => tr.children[1].textContent!.trim());
  const heading = (f: ComponentFixture<Register<Row>>, i: number) => el(f).querySelectorAll<HTMLButtonElement>('.cols th button')[i];
  function press(f: ComponentFixture<Register<Row>>, i: number): string[] {
    heading(f, i).click();
    f.detectChanges();
    return names(f);
  }

  it('numbers the rows in their order; a heading sorts, and sorts the other way when pressed again', () => {
    const f = open();
    expect(names(f)).toEqual(['Althea', 'Benjie', 'Carmi']);
    expect(Array.from(el(f).querySelectorAll('tbody .no'), (x) => x.textContent!.trim())).toEqual(['1', '2', '3']);
    expect(press(f, 0)).toEqual(['Carmi', 'Benjie', 'Althea']);
    // Numbers by their size, and an empty box comes last both ways.
    expect(press(f, 1)).toEqual(['Benjie', 'Carmi', 'Althea']);
    expect(press(f, 1)).toEqual(['Carmi', 'Benjie', 'Althea']);
    expect(heading(f, 1).closest('th')!.getAttribute('aria-sort')).toBe('descending');
  });

  it('keeps the widths and heights chosen in this browser, until the original sizes are asked for', () => {
    const f = open();
    expect([f.componentInstance.widths(), f.componentInstance.changed()]).toEqual([[200, 100], false]);
    heading(f, 0).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true }));
    f.componentInstance.setRow('b', 90);
    f.detectChanges();
    expect([f.componentInstance.widths(), f.componentInstance.changed()]).toEqual([[210, 100], true]);
    f.destroy();

    const again = open();
    again.detectChanges();
    expect(again.componentInstance.widths()).toEqual([210, 100]);
    expect(Array.from(el(again).querySelectorAll<HTMLElement>('tbody tr'), (tr) => tr.style.height)).toEqual(['', '90px', '']);
    again.componentInstance.reset();
    again.detectChanges();
    expect([again.componentInstance.widths(), again.componentInstance.changed()]).toEqual([[200, 100], false]);
    again.destroy();
    expect(open().componentInstance.widths()).toEqual([200, 100]);
  });

  it('draws a long list in steps', () => {
    const f = open(Array.from({ length: 150 }, (_, i) => ({ id: `r${i}`, name: `Child ${i}`, kids: i })));
    expect([names(f).length, f.componentInstance.hidden()]).toEqual([60, 90]);
  });
});

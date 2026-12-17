import { describe, expect, it } from 'vitest';
import { daysText, readSchedule, scheduleLine, timesProblem } from './class-schedule';

const week = [1, 2, 3, 4, 5];

describe('When a class meets: days and time in boxes, one line with the class', () => {
  it('writes the line as people say it', () => {
    expect(scheduleLine({ days: [5, 3, 1, 2, 4], start: '13:00', end: '14:30' })).toBe('Mon to Fri · 1:00–2:30 PM');
    expect(scheduleLine({ days: [1, 3, 5], start: '11:00', end: '12:30' })).toBe('Mon, Wed, Fri · 11:00 AM–12:30 PM');
    expect([daysText([6, 0]), daysText([0, 1, 2, 3, 6]), daysText([0, 1, 2, 3, 4, 5, 6]), daysText([])]).toEqual(['Sat, Sun', 'Mon to Wed, Sat, Sun', 'Mon to Sun', '']);
    // What was not chosen is left out (an administrator may not know it yet).
    expect(scheduleLine({ days: week, start: '15:00', end: '' })).toBe('Mon to Fri · 3:00 PM');
    expect(scheduleLine({ days: [6], start: '', end: '' })).toBe('Sat');
    expect(scheduleLine({ days: [], start: '', end: '' })).toBe('');
  });

  it('reads its own line back', () => {
    for (const times of [
      { days: week, start: '13:00', end: '14:30' },
      { days: [1, 3, 5], start: '11:00', end: '12:30' },
      { days: [1, 2, 3, 6, 0], start: '07:30', end: '08:30' },
      { days: week, start: '15:00', end: '' },
      { days: [2], start: '', end: '' },
      { days: [], start: '', end: '' },
    ])
      expect(readSchedule(scheduleLine(times))).toEqual(times);
  });

  it('reads lines that were typed before, in other words', () => {
    const is = (line: string, days: number[], start: string, end: string) => expect([line, readSchedule(line)]).toEqual([line, { days, start, end }]);
    is('Mon to Fri · 3:00 PM', week, '15:00', '');
    is('Sat · 9:00–10:30 AM', [6], '09:00', '10:30');
    is('monday - friday, 8am to 9am', week, '08:00', '09:00');
    is('Tuesdays and Thursdays at 1:00-2:30 pm', [2, 4], '13:00', '14:30');
    is('MON/WED/FRI 10:00 a.m.', [1, 3, 5], '10:00', '');
    is('Sat to Mon · 9:00 AM', [1, 6, 0], '09:00', '');
    // Without AM or PM: 1:00 to 6:59 is an afternoon class, as in the time log.
    is('Mon 2:00-3:00', [1], '14:00', '15:00');
    is('Mon 11:00–12:30 PM', [1], '11:00', '12:30');
  });

  it('keeps a line that says more than the boxes can, until one of them is changed', () => {
    const is = (line: string, days: number[], start: string, end: string) => expect([line, readSchedule(line)]).toEqual([line, { days, start, end, older: line }]);
    is('Mon to Fri · 1:00–2:00 PM (Room 2)', week, '', '');
    is('Mon to Fri, after lunch', week, '', '');
    is('Mon 9:00 AM, Tue 1:00 PM', [1, 2], '', '');
    is('Sat 9-10:30 AM', [6], '', '');
    is('Once a month', [], '', '');
    expect(scheduleLine(readSchedule('Mon to Fri, after lunch'))).toBe('Mon to Fri, after lunch');
  });

  it('says what is wrong with a time', () => {
    const day = { days: [1] };
    expect(timesProblem({ ...day, start: '13:00', end: '14:00' })).toBe('');
    expect(timesProblem({ ...day, start: '13:00', end: '' })).toBe('');
    expect(timesProblem({ ...day, start: '14:00', end: '14:00' })).toBe('The class ends after it starts.');
    expect(timesProblem({ ...day, start: '', end: '14:00' })).toBe('Enter the time the class starts.');
  });
});

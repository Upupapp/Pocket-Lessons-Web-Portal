import { figure, outOf, periodLabel, periodStarts } from './reports';

describe('report periods and figures', () => {
  it('names a period by its first and last month', () => {
    expect(periodLabel('2026-12', 1)).toBe('December 2026');
    expect(periodLabel('2026-10', 3)).toBe('October to December 2026');
    expect(periodLabel('2026-07', 12)).toBe('July 2026 to June 2027');
  });

  it('starts quarters and half-years with the calendar, and a year in any month', () => {
    const months = ['2026-12', '2026-11', '2026-10', '2026-09', '2026-08', '2026-07', '2026-06'];
    expect(periodStarts(months, 1)).toEqual(months);
    expect(periodStarts(months, 3)).toEqual(['2026-10', '2026-07']);
    expect(periodStarts(months, 6)).toEqual(['2026-07']);
    expect(periodStarts(months, 12)).toEqual(months);
  });

  it('writes figures with their unit, and a dash when there is nothing to count', () => {
    expect(figure(1250)).toBe('1,250');
    expect(figure(12.5, 'hours')).toBe('12.5');
    expect(figure(87.5, 'pct')).toBe('87.5%');
    expect(figure(null, 'pct')).toBe('—');
    expect(figure(0)).toBe('0');
    expect(outOf({ learners: 3, of: 12 })).toBe('3 of 12');
  });
});

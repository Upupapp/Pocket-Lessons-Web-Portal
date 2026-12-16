import { NameMatch, aboutMatch, checkedAgainst, nameId, repeatOf, sourceOf } from './name-check';

const n = (sur: string, first: string, mi = '') => ({ sur, first, mi });
const kid = (more: Partial<NameMatch> = {}): NameMatch => ({ id: 'l1', sur: 'Halimbawa', first: 'Rosa', mi: 'M', name: 'Halimbawa, Rosa M.', grade: 4, classes: [], database: true, status: 'A.Y. 2025–2026 · Active', left: false, ...more });

describe('the name check', () => {
  it('knows the same name, whatever its capitals, accents and dots', () => {
    expect(nameId(n('PEÑA', 'Ana-Liza', 'm.'))).toBe(nameId(n('Pena', 'ana liza', 'M')));
    expect(nameId(n('Halimbawa', 'Rosa'))).not.toBe(nameId(n('Halimbawa', 'Rosa', 'M')));
  });

  it('finds a name that is on the list already; with another M.I. it is another child', () => {
    const list = [n('Halimbawa', 'Rosa', 'M.'), n('Iba', 'Pedro'), n('halimbawa', 'ROSA'), n('Halimbawa', 'Rosa', 'Z.'), n('Iba', 'Pedro', 'A.')];
    expect(list.map((_, i) => repeatOf(list, i))).toEqual([0, 0, 1, 3, 2]);
    expect(repeatOf([n('Halimbawa', 'Rosa', 'M.'), n('Halimbawa', 'Rosa', 'Z.')], 1)).toBe(0);
  });

  it('says what helps to recognise a child', () => {
    expect(aboutMatch(kid({ classes: [{ name: 'Sampaguita', program: 'TaRL Pagbasa' }] }))).toBe('Grade 4 · Sampaguita · A.Y. 2025–2026 · Active');
    expect(aboutMatch(kid({ grade: 0, status: '', left: true }))).toBe('Left the program');
    expect([sourceOf(kid()), sourceOf(kid({ database: false }))]).toEqual(['In the Centralized Database', 'In Students']);
  });

  it('says what the names are checked against', () => {
    const c = (state: 'loaded' | 'waiting' | 'unbuilt' | 'none') => ({ name: 'Test Center', state, at: '2026-12-16T06:00:00.000Z', learners: 1875 });
    expect(checkedAgainst(c('loaded'))).toBe('Checked against the Centralized Database of Test Center (16 Dec 2026, 1,875 learners) and the children in Students.');
    expect(checkedAgainst(c('unbuilt'))).toBe('The Centralized Database of Test Center is not built yet: names are checked against the children in Students.');
    expect(checkedAgainst(c('waiting'))).toMatch(/not loaded yet/);
    expect(checkedAgainst(c('none'))).toMatch(/^AHA keeps no Centralized Database for Test Center/);
  });
});

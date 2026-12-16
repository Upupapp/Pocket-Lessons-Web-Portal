import { IMPORT_FIELDS, ImportField, gradeOf, guessColumns, headingRow, learnersSheet, readLearners, splitName } from './database-import';
import { numberText } from './xlsx-read';

/** The heading rows of AHA's three lists (16 December 2026). Headings only; every child below is made up. */
const GUARDIAN = ['Guardian Surname', 'Guardian First Name', 'Guardian M.I.', "Guardian's Full Name", 'Guardian Contact Number', 'Brgy.', 'Full Address'];
const FETCHER = ["Fetcher's Remark", 'Fetcher 01', 'Contact No.', 'Fetcher 02', 'Contact No.', 'Reason for Withdrawal', 'Reason for Withdrawal\n(Thematic)'];
const HEALTH = ['Sex', 'Birthdate', 'Age', 'Height\n(m)', 'Weight\n(kg)', 'BMI', 'Z-Score', 'Interpretation', 'COVID-19\nVaccine', 'Reason for No Vaccination', 'Booster', 'Reason for No Vaccination', 'Medical Conditions', 'Food Restriction'];
const MAIN = [
  '#', 'Surname', 'First Name', 'M.I.', "Achiever's Full Name", 'Affiliation', 'Membership Tier', 'Membership Status', 'Enrollment Date', 'Enrolled AHA Programs', 'Teacher/s Assigned',
  'Schedule in Center', 'Grade Level', 'School', "School Division's Office", 'Region', 'Contact No.', ...HEALTH, ...GUARDIAN, ...FETCHER,
];
const SMOKEY = [
  '#', ' ', 'First Name', 'M.I.', "Achiever's Full Name", 'Affiliation', 'Membership Tier', 'Membership Status', 'Enrollment Date', 'Enrolled AHA Programs', 'UPDATE\nTeacher/s Assigned \n(DO NOT HIDE)',
  'Schedule in Center', 'Grade Level ', 'School ', "School Division's Office", 'Region', 'Contact ❗ To add.\n(of the kid)', ...HEALTH, ...GUARDIAN, ...FETCHER,
];
const TONDO = [' ', ...MAIN.slice(1, 3), 'M.I', ...MAIN.slice(4)];

describe('AHA’s Centralized Database: which column is which', () => {
  const headings = (heads: string[]) => {
    const map = guessColumns(heads);
    return Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, map[f.key] < 0 ? '' : heads[map[f.key]].replace(/\s+/g, ' ').trim()])) as Record<ImportField, string>;
  };

  it('reads the main file', () => {
    expect(headings(MAIN)).toEqual({
      center: 'Affiliation',
      surname: 'Surname',
      firstName: 'First Name',
      middleInitial: 'M.I.',
      fullName: "Achiever's Full Name",
      status: 'Membership Status',
      program: 'Enrolled AHA Programs',
      section: '',
      teacher: 'Teacher/s Assigned',
      grade: 'Grade Level',
      school: 'School',
      parentName: "Guardian's Full Name",
      phone: 'Guardian Contact Number',
      address: 'Full Address',
    });
  });

  it('reads the Smokey Mountain list, whose Surname column has no heading', () => {
    const map = guessColumns(SMOKEY);
    expect(map.surname).toBe(1);
    expect(map.firstName).toBe(2);
    expect(headings(SMOKEY).teacher).toBe('UPDATE Teacher/s Assigned (DO NOT HIDE)');
    expect(headings(SMOKEY).phone).toBe('Guardian Contact Number');
    expect(headings(SMOKEY).parentName).toBe("Guardian's Full Name");
    expect(headings(SMOKEY).school).toBe('School');
  });

  it('reads the Tondo list, whose headings are in row 2', () => {
    expect(headingRow([[], TONDO, ['1', 'Halimbawa', 'Rosa']])).toBe(1);
    expect(guessColumns(TONDO)).toEqual(guessColumns(MAIN));
  });

  it('still reads a simple list with its own headings', () => {
    const simple = ['Center', 'Program', 'Section', 'Teacher', 'Name of Learner', 'Grade', 'Parent/Guardian', 'Contact Number'];
    expect(headings(simple)).toEqual({
      center: 'Center', program: 'Program', section: 'Section', teacher: 'Teacher', fullName: 'Name of Learner', grade: 'Grade', parentName: 'Parent/Guardian', phone: 'Contact Number',
      surname: '', firstName: '', middleInitial: '', status: '', school: '', address: '',
    });
    expect(guessColumns(['Surname', 'Name', 'Schedule in Center', 'Guardian Surname']).center).toBe(-1);
  });

  it('opens on "Achiever’s Profile", not on another sheet with achievers in its name', () => {
    const sheet = (name: string, heads: string[], n: number) => ({ name, rows: [heads, ...Array.from({ length: n }, () => ['1'])] });
    expect(learnersSheet([sheet('Guide', ['Read me'], 2), sheet('Achievers per Program', ['Program', 'Total'], 50), sheet("Achiever's Profile", MAIN, 20), sheet('Old Achievers', MAIN, 90)])).toBe(2);
    expect(learnersSheet([sheet('Notes', ['Text'], 500), sheet('Students', ['Surname', 'First Name', 'Grade'], 10)])).toBe(1);
    expect(learnersSheet([sheet('A', ['x'], 5), sheet('B', ['y'], 9)])).toBe(1);
  });
});

describe('AHA’s Centralized Database: the rows', () => {
  it('reads a learner, with the guardian and the membership status in the right places', () => {
    const cells: Record<string, string> = {
      '#': '1', Surname: 'Halimbawa', 'First Name': 'Rosa', 'M.I.': 'N/A', "Achiever's Full Name": 'Halimbawa, Rosa', Affiliation: 'BWT', 'Membership Status': 'A.Y. 2025 - 2026 - Active', 'Enrolled AHA Programs': 'TaRL Pagbasa, Arts',
      'Teacher/s Assigned': '-', 'Schedule in Center': 'Morning', 'Grade Level': 'Grade 4', School: 'Test School', 'Guardian Surname': 'Halimbawa', 'Guardian First Name': 'Ines', "Guardian's Full Name": 'Halimbawa, Ines', 'Guardian Contact Number': '9170000001',
      'Full Address': 'Block 1',
    };
    const row = TONDO.map((h, i) => cells[MAIN[i]] ?? '');
    row[MAIN.indexOf('Contact No.')] = '9189999999';
    const rows = [[], TONDO, row, TONDO.map(() => ''), ['3', '', '']];
    expect(readLearners(rows, 1, guessColumns(TONDO))).toEqual([
      {
        sheetRow: 3, surname: 'Halimbawa', firstName: 'Rosa', middleInitial: '', center: 'BWT', program: 'TaRL Pagbasa, Arts', section: '', teacher: '', grade: 4, school: 'Test School', parentName: 'Halimbawa, Ines', phone: '09170000001', address: 'Block 1',
        status: 'A.Y. 2025 - 2026 - Active',
      },
    ]);
  });

  it('reads AHA’s grade levels', () => {
    expect(['Grade 1', 'Grade 12', 'G4', '6', 'Daycare', 'Kinder', '1st yr', '4th yr', 'ALS', 'N/A', ''].map(gradeOf)).toEqual([1, 12, 4, 6, 0, 0, 0, 0, 0, null, null]);
  });

  it('takes a full name apart', () => {
    expect(splitName('Halimbawa, Rosa Mae M.')).toEqual({ surname: 'Halimbawa', firstName: 'Rosa Mae', middleInitial: 'M' });
    expect(splitName('Rosa M. Halimbawa')).toEqual({ surname: 'Halimbawa', firstName: 'Rosa', middleInitial: 'M' });
    expect(splitName('Rosa Mae', 'Halimbawa')).toEqual({ surname: 'Halimbawa', firstName: 'Rosa Mae', middleInitial: '' });
  });

  it('reads the numbers of an Excel file as they were typed', () => {
    expect(['1.0', '9.170000001E9', '4', '0.53', '-', 'Grade 4', '2026-12-16'].map(numberText)).toEqual(['1', '9170000001', '4', '0.53', '-', 'Grade 4', '2026-12-16']);
  });
});

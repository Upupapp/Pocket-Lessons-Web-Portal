// Pocket Lessons · AHA attendance & assessment tracker, sheet style.
// Three data sets: a tracker from the Pocket Lessons server (inside the portal, ?embed), REAL learner records from
// AHA's Sunrise TaRL Pagbasa tracker (data-real.js) and the made-up example (data.js, ?data=example).
// Everything a teacher records can be changed at any time: marks and reasons, achievers (names, joining, leaving),
// the class (name, teacher, class days), levels, anecdotes and the CDT list. Three safeguards come with that:
// nothing real is lost (a child who leaves is Dropped, not deleted; marked days are never removed), every change can be
// undone (removals ask first), and every change is written in the tracker's change history (who, when, what).
(() => {
  'use strict';
  // Inside the Pocket Lessons portal (?embed): the portal sends the tracker it loaded from the server, and every
  // change goes back to the portal, which saves it. Nothing is kept in this browser.
  const EMBED = new URLSearchParams(location.search).has('embed');
  if (EMBED) {
    document.documentElement.classList.add('embed');
    let started = false;
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'load' || started) return;
      started = true;
      start(e.data.doc, e.data.me, e.data.open, e.data.rounds, e.data.moves);
    });
    parent.postMessage({ type: 'ready' }, location.origin);
  } else start(null, null, null, null, null);

  // OPEN (from the portal's Trackers page or the dashboard): the class sheet to open first ("sum" is the Summary, "home"
  // the For Home Visitation list), and whether to start marking today straight away ("Continue marking").
  // MONTHS_IN: the months under the round headings (Plan 13, step 16). MOVES_IN: the moves recorded for its achievers
  // (Plan 14, step 8), by class sheet, newest first.
  function start(DOC, MEINFO, OPEN, MONTHS_IN, MOVES_IN) {
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  // AHA's level lists ("📊 Data Validation"): reading (TaRL Reading and Pagbasa) and numeracy.
  const READ_LEVELS = ['Beginner', 'Letter', 'Word', 'Paragraph', 'Short Story', 'Short Story w/ Comprehension'];
  const NUM_LEVELS = ['Beginner', '1-Digit Recognition', '2-Digit Recognition', 'Subtraction', 'Division', 'Word Problem'];
  let LEVELS = READ_LEVELS;
  // AHA's Filipino names for the reading levels (Q12), shown on Pagbasa trackers. The saved values stay
  // AHA's English names, as in AHA's own sheet, so the export and the other trackers read the same.
  const FIL_LEVELS = { Beginner: 'Beginner', Letter: 'Titik', Word: 'Salita', Paragraph: 'Maikling Talata', 'Short Story': 'Maikling Kwento', 'Short Story w/ Comprehension': 'Maikling Kwento na may Pang-unawa' };
  const ROUND = { bl: 'Baseline', ml: 'Midline', el: 'Endline' };
  // The months under the round headings (Plan 13, step 16): the administrator's for the program and school year, sent
  // with the tracker, else AHA's usual months (Q13). On screen only: the export keeps AHA's own headings.
  const MONTHS_OF = { bl: 'June', ml: 'September–October', el: 'November–December' };
  for (const [f, v] of Object.entries(MONTHS_IN && typeof MONTHS_IN === 'object' ? MONTHS_IN : {})) if (f in MONTHS_OF && typeof v === 'string' && v) MONTHS_OF[f] = v;
  // How an achiever left the class (Plan 13, step 17; AHA's Q24), each with the day and the reason. A row with a day
  // and no status is Dropped, as before.
  const OUT = { dropped: 'Dropped', withdrawn: 'Withdrawn', inactive: 'Inactive' };
  // Moved to another program (Plan 14, step 8): comes with a recorded move, never picked as a status.
  const OUT_ALL = { ...OUT, moved: 'Moved' };
  // AHA's reasons for Excused and Absent (their answer to Q6). Marks made earlier keep the reason they have.
  const REASONS = ['Sick', 'Relocated', 'Schedule Conflict', 'Weather', 'Employment', 'Unavailability of Parents', 'Transportation'];
  // AHA's own CDT dropdown lists (Sunrise "Copy of CDT").
  const CDT_SCHED = ['Morning', 'Afternoon', 'Whole Day'];
  const CDT_REASONS = ['Natl. Holiday', 'Local Holiday', 'Community Event', 'Natural Disaster', 'Fire'];
  const CDT_STATUS = ['Done', 'For Scheduling'];
  const MAX_ROWS = 50; // AHA's Section sheet has 50 achiever rows
  const EXAMPLE_META = {
    A: { days: [3, 4, 5], label: 'Wed–Fri', time: '3:00–4:00 PM' }, B: { days: [1, 3], label: 'Mon & Wed', time: '9:00–10:00 AM' },
    C: { days: [2, 4], label: 'Tue & Thu', time: '1:00–2:00 PM' }, D: { days: [3, 4, 5], label: 'Wed–Fri', time: '4:00–5:00 PM' },
    E: { days: [3, 5], label: 'Wed & Fri', time: '2:00–3:00 PM' }, F: { days: [2, 4], label: 'Tue & Thu', time: '10:00–11:00 AM' },
  };
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ymd = (iso) => iso.split('-').map(Number);
  const long = (iso) => { const [y, m, d] = ymd(iso); return `${MON[m - 1]} ${d}, ${y}`; };
  const short = (iso) => { const [, m, d] = ymd(iso); return `${MON[m - 1].slice(0, 3)} ${d}`; };
  const weekday = (iso) => new Date(`${iso}T00:00`).getDay();
  const dayName = (iso) => DAY[weekday(iso)];
  const localIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDays = (iso, n) => { const d = new Date(`${iso}T00:00`); d.setDate(d.getDate() + n); return localIso(d); };
  const isIso = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
  const dayLabel = (days) => days.slice().sort((a, b) => a - b).map((i) => DAY[i]).join(', ');
  const rateCls = (v) => (v >= 75 ? 'c-good' : v >= 50 ? 'c-warn' : v > 0 ? 'c-bad' : 'c-faint'); // AHA's colour rule for rates
  const normMi = (v) => (/^[A-Za-zÑñ]\.?$/.test(v) ? `${v.replace('.', '').toUpperCase()}.` : v);
  // The portal's icons, stroked on a 24 grid.
  const I = {
    check: '<path d="M19.5 6.5 9.5 16.5 4.5 11.5"/>',
    clip: '<rect x="5" y="4.5" width="14" height="16.5" rx="2.5"/><path d="M9 3h6v3H9z"/><path d="m9 13.5 2 2 4-4.5"/>',
    calx: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="m10 13 4 4m0-4-4 4"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    mark: '<rect x="4.5" y="4" width="15" height="17" rx="2.5"/><path d="M9 3h6v2.5H9z"/><path d="m8.8 13.2 2.2 2.2 4.4-4.6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    keys: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9"/>',
    chart: '<path d="M5 20v-8"/><path d="M12 20V5"/><path d="M19 20v-5"/>',
    hist: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.5v4h4"/><path d="M12 8v4.2l3 1.8"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    up: '<path d="M12 19V5.5"/><path d="m6.5 11 5.5-5.5 5.5 5.5"/>',
    dn: '<path d="M12 5v13.5"/><path d="m6.5 13 5.5 5.5 5.5-5.5"/>',
    right: '<path d="M5 12h13.5"/><path d="m13 6.5 5.5 5.5-5.5 5.5"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><path d="M12 7.8v.1"/>',
    down: '<path d="m6.5 9.5 5.5 5.5 5.5-5.5"/>',
    warn: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5"/><path d="M12 17.2v.1"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    home: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9.5h11V10"/><path d="M10 19.5v-5h4v5"/>',
    az: '<path d="M4 11 7 4.5 10 11"/><path d="M5 9h4"/><path d="M4.5 14h5L4.5 20h5"/><path d="M16.5 5v14"/><path d="m13 15.5 3.5 3.5 3.5-3.5"/>',
    grip: '<path d="M9 6.5h.01M15 6.5h.01M9 12h.01M15 12h.01M9 17.5h.01M15 17.5h.01"/>',
  };
  const ord = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
  const ic = (n, cls = '') => `<svg class="i${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
  // Six levels, light to dark green: the portal's level ramp (checked for colour-blind readers, 7 Dec mock-ups).
  const LVHEX = ['#b5dccb', '#86bfa9', '#5da58c', '#3b8a70', '#216f57', '#0f5241'];
  function classDays(from, to, days) {
    const out = [];
    for (let d = from, n = 0; d <= to && n < 800; d = addDays(d, 1), n++) if (days.includes(weekday(d))) out.push(d);
    return out;
  }

  // ------------------------------------------------------------------ data set
  const wantExample = new URLSearchParams(location.search).get('data') === 'example';
  const DS = DOC ? 'server' : wantExample || !window.MOCK_REAL ? 'example' : 'real';
  const RAW = DS === 'server' ? DOC : DS === 'real' ? window.MOCK_REAL : {
    center: 'AHA Sunrise', program: 'TaRL Pagbasa', unused: ['Section G', 'Section H', 'Section I', 'Section J'],
    sections: Object.fromEntries(Object.entries(window.MOCK.sections).map(([k, s]) => [k, { ...s, name: `Section ${k}` }])),
    cdt: window.MOCK.cdt.map((c) => ({ center: 'Sunrise', ...c })),
  };
  const TODAY = DS === 'example' ? '2026-12-02' : localIso(new Date());
  if (/numeracy/i.test(RAW.program || '')) LEVELS = NUM_LEVELS;
  // Each program keeps what AHA's own file for it keeps (Plan 13): the TaRL programs and Alpabasa their levels, Arts and
  // Dance their scores, Basic Computer its areas at Baseline and Endline, Digital Lipad attendance and anecdotes.
  const PROG = RAW.program || '';
  const KIND = /^(abks|suporta eskwela)/i.test(PROG) ? 'meal' : /alpabasa/i.test(PROG) ? 'alpabasa' : /^(arts|dance)\b/i.test(PROG) ? 'arts' : /basic computer/i.test(PROG) ? 'computer' : /digital lipad/i.test(PROG) ? 'lipad' : 'tarl';
  const HAS_LEVELS = KIND === 'tarl' || KIND === 'alpabasa';
  // ABKS and Suporta Eskwela Club (Plan 13, Phase 3): Super Parents are the rows, with their Kababaihan Group (ABKS) or
  // assigned AHA teacher (Suporta Eskwela), the assessments AHA adds as columns, and the anecdote.
  const MEAL = KIND === 'meal';
  const GROUP_LABEL = /^abks/i.test(PROG) ? 'Kababaihan Group' : 'Assigned AHA Teacher';
  const WHO = MEAL ? 'Super Parent' : 'achiever', WHOS = `${WHO}s`;
  // AHA's reasons for a Super Parent's absence in a month (BWSM's "Sept Absentees" sheet).
  const ABS_REASONS = ['Volunteering', 'Death', 'Employment', 'Health', 'Relocation', 'Busy', 'Pregnancy'];
  // Alpabasa's levels (AHA's "📊 Data Validation"): No Assessment and three levels, nothing else. A child who leaves is
  // marked in their row instead (Dropped, Withdrawn or Inactive, on screen only). TaRL's lists also have Dropped.
  const READY = 'Reading-Ready Learner';
  if (KIND === 'alpabasa') LEVELS = ['Developing Learner', 'Exploring Learner', READY];
  const ROUNDS = KIND === 'alpabasa' ? ['bl', 'el'] : ['bl', 'ml', 'el'];
  const OUT_LEVELS = KIND === 'tarl' ? ['Dropped'] : [];
  // "Withdrawn" as a learning level (Plan 14, step 2; AHA's point 9): what a withdrawn child has at Midline and Endline
  // when no level was given before they left. It is worked out from their status and never kept as a level, so AHA's file
  // says No Assessment for them: its lists have no "Withdrawn".
  const WD = 'Withdrawn';
  // AHA's two literacy programs have the same six levels, so a level says its program (Plan 14, step 6; AHA's point 6):
  // "Pagbasa – Titik", "Reading – Letter". A Pagbasa tracker can also have a Reading level at Midline and Endline, for a
  // child who moved on to Reading. It is kept as BWSM writes it in AHA's sheet, "Reading - Letter"; AHA's own list on that
  // sheet has no such choice, so the export says No Assessment there and tells the teacher.
  const LIT = KIND !== 'tarl' ? '' : /pagbasa/i.test(PROG) ? 'Pagbasa' : /reading/i.test(PROG) ? 'Reading' : '';
  const onReading = (l) => `Reading - ${l}`;
  /** What a level cell says: its program (TaRL Pagbasa and Reading only) and AHA's level. Null when it has no level. */
  function levelOf(v) {
    const on = LIT === 'Pagbasa' ? /^Reading\s*[-–]\s*(.+)$/.exec(v || '') : null, l = on ? on[1].trim() : v;
    return LEVELS.includes(l) ? { p: on ? 'Reading' : LIT, l } : null;
  }
  /** Its step on the way up: after the last Pagbasa level comes Reading – Beginner, as in BWSM's tracker. -1: no level. */
  const rung = (v) => { const x = levelOf(v); return x ? LEVELS.indexOf(x.l) + (LIT === 'Pagbasa' && x.p === 'Reading' ? LEVELS.length : 0) : -1; };
  const lvText = (p, l) => (p ? `${p} – ${p === 'Pagbasa' ? FIL_LEVELS[l] || l : l}` : l);
  const lvName = (v) => { const x = levelOf(v); return x ? lvText(x.p, x.l) : v; };
  /** The same with the program in grey, so the level itself stands out. */
  const lvHtml = (v) => { const x = levelOf(v); return x && x.p ? `<span class="lp">${x.p} – </span>${esc(lvText(x.p, x.l).slice(x.p.length + 3))}` : esc(lvName(v)); };
  // The level-progress columns: TaRL's three, Alpabasa's one (BL – EL).
  const PAIRS = KIND === 'alpabasa' ? [['bl', 'el', 'BL – EL', 'Baseline to Endline']]
    : [['bl', 'ml', 'BL – ML', 'Baseline to Midline'], ['ml', 'el', 'ML – EL', 'Midline to Endline'], ['bl', 'el', 'BL – EL', 'the whole year']];
  // The scores (row.sc, by position), as AHA's file sets them out.
  const ARTS = [{ label: 'SEL Competence', n: 10, at: 0, w: 0.4 }, { label: 'Performance', n: 8, at: 10, w: 0.4 }, { label: "Teacher's Observation", n: 5, at: 18, w: 0.2 }];
  const AREAS = [['Initial Device Interaction', ''], ['Physical Disposition & Body Language', ''], ['Hardware & OS Operations', 'D1'], ['Keyboarding & Document Preparations', 'D2'], ['Canva & Digital Design', 'D3']];
  const NSC = KIND === 'arts' ? 23 : KIND === 'computer' ? 10 : 0;
  const scLabel = (j) => {
    if (KIND === 'arts') { const g = ARTS.find((x) => j >= x.at && j < x.at + x.n); return `${g.label} Q${j - g.at + 1}`; }
    return `${j < 5 ? 'Baseline' : 'Endline'} · ${AREAS[j % 5][0]}`;
  };
  const scOf = (r, j) => (r.sc && r.sc[j] != null ? r.sc[j] : null);
  // The second view's name, in the words of AHA's A.Y. 2026-2027 headings ("Baseline Learning Level" …, "ASSESSMENTS", "Anecdote").
  const PART2 = HAS_LEVELS ? ['Learning Levels &amp; Anecdote', 'Learning Levels', 'learning levels and anecdote'] : MEAL ? ['Group, Assessments &amp; Anecdote', 'Assessments', 'group, assessments and anecdote'] : NSC ? ['Scores &amp; Anecdote', 'Scores', 'scores and anecdote'] : ['Anecdote', 'Anecdote', 'anecdote'];
  const KEY = `plTrackerDemo.v3.${DS}`;
  const firstTeacher = Object.values(RAW.sections)[0]?.teacher || 'Teacher';
  const ME = (MEINFO && MEINFO.name) || firstTeacher;

  // ------------------------------------------------------------------ state
  const fullDates = (s) => s.dates.concat(s.futureDates || []);
  const fullMarks = (s, r) => r.marks + (r.fut ?? '.'.repeat((s.futureDates || []).length));
  function metaFor(k, s) {
    if (s.days && s.days.length) return { days: s.days.slice().sort((a, b) => a - b), label: dayLabel(s.days), time: DS === 'example' ? EXAMPLE_META[k]?.time || '' : '' };
    if (DS === 'example' && EXAMPLE_META[k]) return EXAMPLE_META[k];
    const n = [0, 0, 0, 0, 0, 0, 0];
    fullDates(s).forEach((d) => { n[weekday(d)]++; });
    let days = n.map((c, i) => [c, i]).filter(([c]) => c >= 3).map(([, i]) => i);
    if (!days.length) days = n.map((c, i) => [c, i]).filter(([c]) => c > 0).map(([, i]) => i); // a short class: the days it meets
    return { days, label: dayLabel(days), time: '' };
  }
  // Days still to come (AHA types them in ahead of time) stay hidden until their day.
  function splitDates(s) {
    const all = s.dates, cut = all.findIndex((d) => d > TODAY);
    s.futureDates = cut >= 0 ? all.slice(cut) : [];
    for (const r of s.rows) { r.fut = cut >= 0 ? r.marks.slice(cut) : ''; if (cut >= 0) r.marks = r.marks.slice(0, cut); }
    if (cut >= 0) s.dates = all.slice(0, cut);
    s.today = s.dates.indexOf(TODAY);
  }
  // The order of a class's list (Plan 14, step 4; AHA's points 11 and 12): A–Z by itself (surname, first name, M.I.), or
  // the class's own order once a teacher moved someone (s.order is "own"). The server sorts by the same rule.
  const AZ = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
  function byName(a, b) {
    const ka = (a.sur || '').trim() || (a.first || '').trim(), kb = (b.sur || '').trim() || (b.first || '').trim();
    if (!ka || !kb) return ka ? -1 : kb ? 1 : 0;
    return AZ.compare(ka, kb) || AZ.compare((a.first || '').trim(), (b.first || '').trim()) || AZ.compare((a.mi || '').trim(), (b.mi || '').trim());
  }
  const orderRows = (s) => { if (s.order !== 'own') s.rows.sort(byName); };
  // A row by its number, checked by its name; by the name alone when the list changed places since.
  const nameKey = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const sameName = (r, sur, first) => nameKey(r.sur) === nameKey(sur) && nameKey(r.first) === nameKey(first);
  function rowAt(s, i, sur, first) {
    const at = s?.rows[i];
    if (first == null || (at && sameName(at, sur, first))) return at;
    const found = (s?.rows || []).filter((r) => sameName(r, sur, first));
    return found.length === 1 ? found[0] : undefined;
  }
  // A class's columns on a new list of dates: every mark and every note stays with its own date.
  function setDates(s, list) {
    const old = fullDates(s), next = [...new Set(list)].filter(isIso).sort();
    for (const r of s.rows) {
      const all = fullMarks(s, r), by = {};
      old.forEach((d, i) => { by[d] = { m: all[i] || '.', n: r.notes[i] }; });
      r.marks = next.map((d) => by[d]?.m || '.').join('');
      const notes = {};
      next.forEach((d, i) => { if (by[d]?.n) notes[i] = by[d].n; });
      r.notes = notes;
      r.fut = '';
    }
    s.dates = next;
    s.futureDates = [];
    splitDates(s);
  }
  function fresh() {
    const secs = JSON.parse(JSON.stringify(RAW.sections));
    for (const [k, s] of Object.entries(secs)) {
      s.key = k;
      for (const r of s.rows) r.notes = r.notes || {};
      orderRows(s);
      s.futureDates = [];
      s.meta = metaFor(k, s);
      splitDates(s);
      if (s.today < 0 && s.meta.days.includes(weekday(TODAY))) setDates(s, fullDates(s).concat([TODAY]));
    }
    return {
      v: 3, secs, cdt: JSON.parse(JSON.stringify(RAW.cdt || [])), history: JSON.parse(JSON.stringify(RAW.history || [])), tab: Object.keys(secs)[0], view: 'list', day: TODAY,
      acols: [...(RAW.acols || [])], abs: JSON.parse(JSON.stringify(RAW.absent || [])),
    };
  }
  let S = null;
  if (DS !== 'server') { try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; } }
  if (!S || S.v !== 3 || S.day !== TODAY) S = fresh(); // a new day starts from the file again
  S.history = S.history || [];
  S.acols = S.acols || [...(RAW.acols || [])];
  S.abs = S.abs || [];
  S.part = S.part === 'lev' ? 'lev' : 'att'; // a class sheet's two views: Attendance, or Levels & anecdotes
  // The tracker as the server keeps it: every class's dates (with those still to come), the CDT list, the history.
  function toDoc() {
    const sections = {};
    for (const [k, s] of Object.entries(S.secs)) {
      sections[k] = {
        name: s.name, teacher: s.teacher, dates: fullDates(s), ...(s.days ? { days: s.days } : {}),
        // Linked to a class in Pocket Lessons (Plan 02): each row is a child enrolled in it.
        ...(s.classId ? { classId: s.classId } : {}),
        ...(s.order === 'own' ? { order: 'own' } : {}),
        rows: s.rows.map((r) => ({
          sur: r.sur, first: r.first, mi: r.mi, marks: fullMarks(s, r), notes: r.notes, bl: r.bl, ml: r.ml, el: r.el, anec: r.anec,
          ...(r.sc && r.sc.some((v) => v != null) ? { sc: r.sc } : {}), ...(r.rec ? { rec: r.rec } : {}),
          ...(r.joined ? { joined: r.joined } : {}), ...(r.left ? { left: r.left, ...(OUT_ALL[r.out] ? { out: r.out } : {}), ...(r.why ? { why: r.why } : {}) } : {}),
          // Back in the class after a move: said on purpose, so a page left open since before the move cannot undo it.
          ...(r.back && !r.left ? { back: true } : {}),
          ...(r.lid ? { lid: r.lid } : {}),
          // Added with "+ Add achiever" on a linked class sheet: the server makes them a child of the class (Plan 02), or
          // brings back the child the name check found. "other": another child with the name of one in Students.
          ...(r.add && s.classId ? { add: true, ...(r.other ? { other: true } : {}) } : {}),
          ...(r.fam ? { fam: r.fam } : {}), ...(r.grp ? { grp: r.grp } : {}), ...(r.as && Object.keys(r.as).length ? { as: r.as } : {}),
        })),
      };
    }
    return {
      center: RAW.center || '', program: RAW.program || '', source: RAW.source || '', asOf: RAW.asOf || '', unused: RAW.unused || [], sections, cdt: S.cdt, history: S.history,
      ...(MEAL ? { acols: S.acols, absent: S.abs } : {}),
    };
  }
  let lastDoc = DS === 'server' ? JSON.stringify(toDoc()) : '';
  const save = () => {
    if (DS === 'server') { // only real changes go to the server (not the tab you are on)
      const doc = toDoc(), text = JSON.stringify(doc);
      if (text !== lastDoc) { lastDoc = text; parent.postMessage({ type: 'change', doc }, location.origin); }
      return;
    }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window: works without saving */ }
  };
  // The For Home Visitation list (Plan 13, step 19): each linked child's address and parent's contact, asked for when the
  // list opens. Kept only while the page is open, never saved in the tracker.
  const CONTACTS = {}, ASKED = new Set();
  let CONTACT_ERR = '';
  if (DS === 'server') {
    // After a save: the children the server matched or made for the rows of linked class sheets, in the order that was
    // sent. The list may have changed places since, so each row is found by its name (Plan 14, step 4).
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'lids') return;
      for (const [k, list] of Object.entries(e.data.lids || {})) {
        const s = S.secs[k], names = (e.data.names || {})[k];
        if (!s || !Array.isArray(list)) continue;
        if (!Array.isArray(names) && list.length !== s.rows.length) continue;
        list.forEach((lid, i) => {
          if (!lid || s.rows.some((r) => r.lid === lid)) return;
          const r = Array.isArray(names) ? rowAt(s, i, names[i]?.[0], names[i]?.[1] ?? '') : s.rows[i];
          if (r && !r.lid) { r.lid = lid; delete r.add; }
        });
        for (const r of s.rows) { if (r.lid) { delete r.add; delete r.other; } delete r.back; }
      }
      lastDoc = JSON.stringify(toDoc());
    });
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'enrolled') return;
      const s = S.secs[e.data.section], r = rowAt(s, e.data.row, e.data.sur, e.data.first);
      if (!r) return;
      log(`${fullName(r)}: joined ${e.data.className} (${e.data.program})`, s.name, { kind: 'fin' });
      save(); render();
      toast(`${r.first} is enrolled in ${e.data.className}. Their Alpabasa row stays here.`);
    });
    // Super Parents picked from the family records in the portal's pop-up (ABKS, Suporta Eskwela Club).
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'addParents' || !MEAL) return;
      const s = S.secs[e.data.section];
      const have = new Set((s?.rows || []).map((r) => r.fam).filter(Boolean));
      const list = (Array.isArray(e.data.parents) ? e.data.parents : []).filter((p) => p && p.fam && !have.has(p.fam)).slice(0, Math.max(0, MAX_ROWS - (s?.rows.length || 0)));
      if (!s || !list.length) return;
      change(`Added ${list.length} ${list.length === 1 ? WHO : WHOS}`, s.name, () => {
        for (const p of list) {
          s.rows.push({ sur: String(p.sur || ''), first: String(p.first || ''), mi: String(p.mi || ''), fam: String(p.fam), ...(p.grp ? { grp: String(p.grp) } : {}),
            marks: '.'.repeat(s.dates.length), fut: '.'.repeat((s.futureDates || []).length), notes: {}, bl: '', ml: '', el: '', anec: '' });
        }
      }, { log: () => list.forEach((p) => log(`Added ${fullName(p)} as No. ${s.rows.findIndex((r) => r.fam === String(p.fam)) + 1}, from the family records`, s.name)) });
      toast(`${list.length} ${list.length === 1 ? WHO : WHOS} added from the family records.`, true);
    });
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'status') return;
      const el = $('#saveState');
      el.textContent = e.data.text; el.className = `sync ${e.data.state || ''}`; el.hidden = false;
    });
    // The addresses and parents' contacts asked for (an error is shown with "Try again", so nothing is asked twice).
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'contacts') return;
      const asked = Array.isArray(e.data.lids) ? e.data.lids.map(String) : [];
      if (e.data.error) CONTACT_ERR = String(e.data.error);
      else {
        CONTACT_ERR = '';
        const got = e.data.contacts && typeof e.data.contacts === 'object' ? e.data.contacts : {};
        asked.forEach((l) => { CONTACTS[l] = got[l] && typeof got[l] === 'object' ? got[l] : null; });
      }
      if (S.tab === 'home') render();
    });
  }

  // ------------------------------------------------------------------ moves (Plan 14, step 8; AHA's point 7)
  // Up a level, or to another program, with the date, from and to, and a note. They are kept on the server with the child,
  // not in the tracker's document, so the portal's own "Record a move" form saves them and tells this page.
  const CAN_MOVE = DS === 'server' && !MEAL;
  const MOVES = {};
  for (const [k, list] of Object.entries(MOVES_IN && typeof MOVES_IN === 'object' ? MOVES_IN : {})) if (Array.isArray(list)) MOVES[k] = list.slice();
  /** A row's moves, newest first: its child's, or the ones kept by its name while it is no child in Students yet. */
  const movesOf = (s, r) => (MOVES[s.key] || []).filter((m) => (m.learnerId ? m.learnerId === r.lid : sameName(r, m.sur, m.first)));
  const placeText = (program, cls) => [program, cls].filter(Boolean).join(' · ');
  const moveFrom = (m) => (m.kind === 'level' ? lvText(m.fromProgram, m.fromLevel) : placeText(m.fromProgram, m.fromClass));
  const moveTo = (m) => (m.kind === 'level' ? lvText(m.toProgram, m.toLevel) : placeText(m.toProgram, m.toClass));
  /** up, down or over (to another program). */
  const moveWay = (m) => {
    const step = (p, l) => (p === 'Reading' ? READ_LEVELS.length : 0) + READ_LEVELS.indexOf(l);
    return m.kind !== 'level' ? 'over' : step(m.toProgram, m.toLevel) > step(m.fromProgram, m.fromLevel) ? 'up' : 'down';
  };
  const moveIcon = (m) => `<span class="mvk ${moveWay(m)}">${ic({ up: 'up', down: 'dn', over: 'right' }[moveWay(m)])}</span>`;
  /** Asks the portal for its "Record a move" form for this row. */
  function askMove(i) {
    const s = sec(), r = s.rows[i];
    hideFloating();
    parent.postMessage({ type: 'move', section: S.tab, row: i, sur: r.sur, first: r.first, name: fullName(r), cls: s.name }, location.origin);
  }
  if (CAN_MOVE) {
    // Saved: the row keeps its move, and is greyed from that day when it went to another program. That is already kept on
    // the server, so Undo does not go back past it.
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'moved' || !e.data.move) return;
      const s = S.secs[e.data.section], r = rowAt(s, e.data.row, e.data.sur, e.data.first), m = e.data.move, out = e.data.out;
      if (!r) return;
      MOVES[s.key] = [m, ...(MOVES[s.key] || [])].sort((a, b) => b.date.localeCompare(a.date));
      if (out) {
        r.left = out.left; r.out = 'moved'; r.why = out.why;
        delete r.back;
        UNDO.length = 0; REDO.length = 0;
      }
      log(`${fullName(r)} moved from ${moveFrom(m)} to ${moveTo(m)} on ${long(m.date)}`, s.name, { kind: 'moved' });
      save(); render();
      toast(`${r.first}: moved to ${moveTo(m)}.`);
    });
    // Taken back (recorded by mistake): the row is in the class again when its place there is open again.
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'moveRemoved') return;
      const s = S.secs[e.data.section], r = rowAt(s, e.data.row, e.data.sur, e.data.first);
      const m = (MOVES[e.data.section] || []).find((x) => x.id === e.data.id);
      for (const k of Object.keys(MOVES)) MOVES[k] = MOVES[k].filter((x) => x.id !== e.data.id);
      if (r && e.data.back && r.out === 'moved') { delete r.left; delete r.out; delete r.why; UNDO.length = 0; REDO.length = 0; }
      if (r && m) log(`${fullName(r)}: the move to ${moveTo(m)} on ${long(m.date)} was taken back`, s.name, { kind: 'moved' });
      save(); render();
      toast('The move was taken back.');
    });
    window.addEventListener('message', (e) => {
      if (e.origin === location.origin && e.data && e.data.type === 'moveError') toast(String(e.data.text || 'That did not work. Try again.'));
    });
  }

  // ------------------------------------------------------------------ undo, redo and the change history
  const UNDO = [], REDO = [];
  const snapshot = () => JSON.stringify({ secs: S.secs, cdt: S.cdt, acols: S.acols, abs: S.abs });
  function restore(text) {
    const o = JSON.parse(text);
    S.secs = o.secs; S.cdt = o.cdt; S.acols = o.acols || []; S.abs = o.abs || [];
    if (!S.secs[S.tab] && !['sum', 'cdt', 'fin', 'abs', 'home', 'hist'].includes(S.tab)) S.tab = Object.keys(S.secs)[0];
  }
  function log(what, cls = '', extra = {}) {
    S.history.unshift({ at: new Date().toISOString(), by: ME, cls, what, ...extra });
    if (S.history.length > 2000) S.history.length = 2000;
  }
  /** Every change goes through here: it can be undone, it is written in the history, and it is saved. */
  function change(label, cls, fn, opts = {}) {
    const before = snapshot(), at = SEL && isSection() ? sec().rows[SEL.r] : null;
    if (fn() === false) return false;
    for (const s of Object.values(S.secs)) orderRows(s);
    if (at && isSection()) { const i = sec().rows.indexOf(at); if (i >= 0) SEL.r = i; else SEL = null; }
    UNDO.push({ snap: before, what: label, cls });
    if (UNDO.length > 80) UNDO.shift();
    REDO.length = 0;
    if (typeof opts.log === 'function') opts.log();
    else if (opts.log !== false) log(opts.log || label, cls);
    save();
    render();
    return true;
  }
  function undo() {
    const u = UNDO.pop();
    if (!u) { toast('Nothing to undo.'); return; }
    REDO.push({ snap: snapshot(), what: u.what, cls: u.cls });
    restore(u.snap);
    log(`Undid: ${u.what}`, u.cls);
    SEL = null; save(); render();
    toast(`Undone: ${u.what}`);
  }
  function redo() {
    const u = REDO.pop();
    if (!u) { toast('Nothing to redo.'); return; }
    UNDO.push({ snap: snapshot(), what: u.what, cls: u.cls });
    restore(u.snap);
    log(`Redid: ${u.what}`, u.cls);
    SEL = null; save(); render();
    toast(`Redone: ${u.what}`);
  }
  // First marks of a class day go into one line per day ("Marked Wed, Dec 2 (session 46): 18 P · 1 E · 1 A");
  // a changed or cleared mark gets a line of its own.
  function logMark(s, r, k, old, m, reason) {
    const d = s.dates[k];
    if (old === '.' && m !== '.') {
      const h = S.history[0];
      const same = h && h.kind === 'mark' && h.by === ME && h.cls === s.name && h.date === d && Date.now() - Date.parse(h.at) < 3600e3;
      const e = same ? h : { at: '', by: ME, cls: s.name, what: '', kind: 'mark', date: d, counts: { P: 0, E: 0, A: 0 } };
      e.counts = e.counts || { P: 0, E: 0, A: 0 };
      e.counts[m] = (e.counts[m] || 0) + 1;
      e.at = new Date().toISOString();
      e.what = `Marked ${dayName(d)}, ${short(d)} (session ${k + 1}): ${['P', 'E', 'A'].filter((x) => e.counts[x]).map((x) => `${e.counts[x]} ${x}`).join(' · ')}`;
      if (!same) { S.history.unshift(e); if (S.history.length > 2000) S.history.length = 2000; }
      return;
    }
    log(m === '.' ? `${fullName(r)}: mark ${old} on ${short(d)} cleared` : `${fullName(r)}: ${short(d)} changed ${old} → ${m}${reason ? ` (${reason})` : ''}`, s.name);
  }

  // ------------------------------------------------------------------ achievers, class days, counting
  const sec = () => S.secs[S.tab];
  const isSection = () => !!S.secs[S.tab];
  const fullName = (r) => `${r.sur}, ${r.first}${r.mi ? ` ${r.mi}` : ''}`;
  // An achiever is in the class from the day they joined (or the first class) until the day they left.
  // A TaRL Midline of Dropped (AHA's level) also means the achiever left.
  const leftOf = (r) => r.left || (KIND === 'tarl' && r.ml === 'Dropped' ? TODAY : '');
  const inClass = (r, iso) => (!r.joined || iso >= r.joined) && (!leftOf(r) || iso < leftOf(r));
  const dropped = (r) => !!leftOf(r) && leftOf(r) <= TODAY;
  /** How the achiever left: dropped, withdrawn, inactive or moved ('' while in the class). */
  const outOf = (r) => (!leftOf(r) ? '' : r.left && OUT_ALL[r.out] ? r.out : 'dropped');
  const outLabel = (r) => OUT_ALL[outOf(r)] || '';
  /** A round's level as it shows: the one given, or Withdrawn for a child withdrawn before one was given. */
  const lvOf = (r, f) => (HAS_LEVELS && f !== 'bl' && (!r[f] || r[f] === 'No Assessment') && dropped(r) && outOf(r) === 'withdrawn' ? WD : r[f]);
  /** "2 dropped · 1 withdrawn": the rows out of the class by today. */
  function outText(rows) {
    const n = { dropped: 0, withdrawn: 0, inactive: 0, moved: 0 };
    rows.forEach((r) => { if (dropped(r)) n[outOf(r)]++; });
    return Object.keys(n).filter((k) => n[k]).map((k) => `${n[k]} ${OUT_ALL[k].toLowerCase()}`).join(' · ');
  }
  const setMark = (s, i, k, m) => { const r = s.rows[i]; r.marks = r.marks.slice(0, k) + m + r.marks.slice(k + 1); };
  // CDT "Section" can name more than one class ("Sampaguita A and B").
  function namesIn(text) {
    const parts = String(text).split(/\s+and\s+|\s*,\s*|\s*&\s*/).map((p) => p.trim()).filter(Boolean);
    const base = parts[0] && parts[0].includes(' ') ? parts[0].slice(0, parts[0].lastIndexOf(' ') + 1) : '';
    return parts.map((p) => (p.includes(' ') ? p : base + p));
  }
  function joinNames(names) {
    if (names.length < 2) return names[0] || '';
    const base = names[0].includes(' ') ? names[0].slice(0, names[0].lastIndexOf(' ') + 1) : '';
    return `${names[0]} and ${names.slice(1).map((n) => (base && n.startsWith(base) && !n.slice(base.length).includes(' ') ? n.slice(base.length) : n)).join(' and ')}`;
  }
  const cancelledOn = (s, k) => S.cdt.find((c) => c.date === s.dates[k] && namesIn(c.section).includes(s.name));
  const hasMarks = (s, k) => s.rows.some((r) => r.marks[k] !== '.');
  const colState = (s, k) => (k === s.today ? 'today' : hasMarks(s, k) ? 'held' : cancelledOn(s, k) ? 'cancelled' : 'blank');
  const counted = (s, r, k) => (colState(s, k) === 'held' || (k === s.today && r.marks[k] !== '.')) && inClass(r, s.dates[k]);
  const den = (s, r) => s.dates.reduce((a, _, k) => a + (counted(s, r, k) ? 1 : 0), 0);
  const heldCount = (s) => s.dates.reduce((a, _, k) => a + (colState(s, k) === 'held' ? 1 : 0), 0);
  const pres = (r) => [...r.marks].filter((m) => m === 'P').length;
  const colCount = (s, k, m) => s.rows.filter((r) => r.marks[k] === m).length;
  const enrolledNow = (s) => s.rows.filter((r) => inClass(r, TODAY)).length;
  const toMark = (s) => (s.today < 0 ? 0 : enrolledNow(s));
  const marked = (s) => (s.today < 0 ? 0 : s.rows.filter((r) => inClass(r, TODAY) && r.marks[s.today] !== '.').length);
  const blankPast = (s) => s.dates.map((_, k) => k).filter((k) => colState(s, k) === 'blank');
  const noRecords = (s, r) => ![...fullMarks(s, r)].some((m) => m !== '.') && !r.anec && !Object.keys(r.notes || {}).length
    && ['bl', 'ml', 'el'].every((f) => !r[f] || r[f] === 'No Assessment' || OUT_LEVELS.includes(r[f]))
    && !(r.sc || []).some((v) => v != null) && !r.rec && !Object.values(r.as || {}).some(Boolean) && !movesOf(s, r).length;
  // Absences in a row, counting only class days that have marks. AHA's rule (Q17) counts Excused and Absent alike.
  function streak(s, r) {
    let n = 0;
    for (let k = s.dates.length - 1; k >= 0; k--) {
      const st = colState(s, k), m = r.marks[k];
      if (st === 'cancelled' || st === 'blank' || (st === 'today' && m === '.') || !inClass(r, s.dates[k])) continue;
      if (m === 'A' || m === 'E') n++; else break;
    }
    return n;
  }
  // AHA's answer to Q17 (Plan 13, step 18): 3 absences in a row, Excused or Absent, or an attendance rate below 50% means
  // a check-in or a possible home visit. Only achievers in the class today; the parents' groups keep their absentees.
  function flagOf(s, r) {
    if (MEAL || !inClass(r, TODAY)) return null;
    const sk = streak(s, r), dn = den(s, r), rate = dn ? (pres(r) / dn) * 100 : null, low = rate != null && rate < 50;
    return sk >= 3 || low ? { sk, rate, low } : null;
  }
  const flagWhy = (f) => [f.sk >= 3 ? `${f.sk} absences in a row` : '', f.low ? `attendance ${pct2(f.rate)}` : ''].filter(Boolean).join(' · ');
  // AHA's progress formulas: the levels moved between two rounds, and the result.
  function prog(r, a, b) {
    if (lvOf(r, a) === WD || lvOf(r, b) === WD) return ['N/A', 'Not Applicable'];
    if (KIND === 'alpabasa') { // AHA's Alpabasa table: no Endline yet is Not Applicable; no Baseline counts as Retained
      if (r[b] === 'No Assessment' && (r[a] === 'No Assessment' || LEVELS.includes(r[a]))) return ['N/A', 'Not Applicable'];
      if (r[a] === 'No Assessment' && LEVELS.includes(r[b])) return ['0', '→ Retained'];
    } else if (r[a] === 'Dropped' || r[b] === 'Dropped') return ['N/A', 'Not Applicable'];
    const ia = rung(r[a]), ib = rung(r[b]);
    if (ia < 0 || ib < 0) return null;
    const d = ib - ia;
    return [String(d), d > 0 ? '↑ Increased' : d === 0 ? '→ Retained' : '↓ Decreased'];
  }
  const compact = () => window.innerWidth < 860;
  const schedText = (s) => [s.meta.label, s.meta.time].filter(Boolean).join(' · ');

  // ------------------------------------------------------------------ the class sheet (AHA's columns, the portal's look)
  // Two views of the same rows, as in AHA's sheet: Attendance (a column per class day, the whole-year totals pinned on
  // the right) and Levels & anecdotes (the totals again, then Baseline, Midline, Endline, progress and the anecdote).
  const DW = 38, CXW = 24, RW = [88, 84]; // a class day, a day with no class, the two whole-year columns
  const nameCols = () => (compact() ? [30, 132] : [50, 124, 132, 40]);
  const nameLefts = () => { const w = nameCols(); return w.map((_, i) => w.slice(0, i).reduce((a, b) => a + b, 0)); };
  const frozenW = () => nameCols().reduce((a, b) => a + b, 0);
  const teacherText = (t) => (!t ? '' : /^(tr\.?|teacher)\s/i.test(t) ? t : `Teacher ${t}`);
  const pct2 = (v) => `${v.toFixed(2)}%`;
  /** A frozen (sticky) cell on the left: No. and the name columns. */
  function fzCell(i, cls, inner, tag = 'td', attrs = '', span = 1) {
    const L = nameLefts(), last = L.length - 1;
    return `<${tag} class="fz${i === 0 ? ' f0' : ''}${i + span - 1 === last ? ' freeze' : ''}${cls ? ` ${cls}` : ''}" style="left:${L[i]}px"${span > 1 ? ` colspan="${span}"` : ''}${attrs}>${inner}</${tag}>`;
  }
  function nameHead() {
    return compact() ? fzCell(0, '', 'No.', 'th') + fzCell(1, 'l', 'Name', 'th')
      : fzCell(0, '', 'No.', 'th') + fzCell(1, 'l', 'Surname', 'th') + fzCell(2, 'l', 'First Name', 'th') + fzCell(3, '', 'M.I.', 'th');
  }
  function nameRow(s, r, i, withFlags) {
    const lo = leftOf(r), gone = dropped(r), st = outLabel(r), tip = esc(r.why ? `${st}: ${r.why}` : st);
    const fl = withFlags ? flagOf(s, r) : null, sk = withFlags && MEAL ? streak(s, r) : 0;
    const flag = gone ? `<span class="pill pill-grey" title="${tip}">${st}</span>` : !withFlags ? ''
      : lo ? `<span class="pill pill-grey" title="${tip}">${outOf(r) === 'dropped' ? 'Leaves' : `${st} from`} ${short(lo)}</span>`
        : r.joined && r.joined > TODAY ? `<span class="pill pill-grey">From ${short(r.joined)}</span>`
          : fl ? `<span class="pill pill-red" title="For Home Visitation: ${esc(flagWhy(fl))}">${fl.sk >= 3 ? `${fl.sk} in a row` : 'Below 50%'}</span>`
            : sk >= 3 ? `<span class="pill pill-red">${sk} in a row</span>` : '';
    const selF = (f) => (SEL && SEL.r === i && SEL.f === f ? ' sel' : '');
    const edf = (f) => ` data-r="${i}" data-f="${f}" title="Click to correct"`;
    const grip = compact() ? '' : `<span class="grip" data-grip="${i}" title="Drag to move ${esc(r.first || 'this row')} in the list (or Alt+↑ and Alt+↓)">${ic('grip')}</span>`;
    const no = fzCell(0, 'no', `${grip}${i + 1}`, 'td', ` data-row="${i}" title="${MEAL ? 'Super Parent' : 'Achiever'} details: name, joining, leaving"`);
    if (compact()) return no + fzCell(1, 'nm', `${esc(r.sur)}, ${esc(r.first)}${flag}`, 'td', ` data-row="${i}"`);
    return no + fzCell(1, `nm ed${selF('sur')}`, esc(r.sur), 'td', edf('sur')) + fzCell(2, `nm ed${selF('first')}`, esc(r.first) + flag, 'td', edf('first'))
      + fzCell(3, `mi ed${selF('mi')}`, esc(r.mi), 'td', edf('mi'));
  }

  function renderAtt(s) {
    const n = s.dates.length, NW = nameCols(), st = s.dates.map((_, k) => colState(s, k));
    const ms = (k) => k > 0 && ymd(s.dates[k])[1] !== ymd(s.dates[k - 1])[1];
    const cc = (k) => `${st[k] === 'cancelled' ? 'cx' : ''}${ms(k) ? ' mstart' : ''}${st[k] === 'today' ? ' today' : ''}${st[k] === 'blank' ? ' nr' : ''}`;
    const widths = s.dates.map((_, k) => (st[k] === 'cancelled' ? CXW : DW));

    let band = fzCell(0, 'grp', NAME_BAND, 'th', '', NW.length);
    for (let k = 0; k < n;) {
      let e = k;
      const m = ymd(s.dates[k])[1];
      while (e < n && ymd(s.dates[e])[1] === m) e++;
      const w = widths.slice(k, e).reduce((a, b) => a + b, 0);
      band += `<th colspan="${e - k}" class="month${k ? ' mstart' : ''}">${w >= 70 ? MON[m - 1] : w >= 30 ? MON[m - 1].slice(0, 3) : ''}</th>`;
      k = e;
    }
    band += `<th class="fill"></th><th colspan="2" class="pin pinl p0 grp" style="right:0">Whole year</th>`;

    let cols = nameHead();
    for (let k = 0; k < n; k++) {
      const t = st[k], iso = s.dates[k], cx = t === 'cancelled' ? cancelledOn(s, k) : null;
      const tip = t === 'today' ? `Today · ${long(iso)}` : cx ? `No class · ${cx.reason || 'cancelled'} (CDT)` : t === 'blank' ? `${long(iso)} · not marked yet` : long(iso);
      cols += `<th class="d ${cc(k)}" data-k="${k}" title="Session ${k + 1} · ${esc(tip)} · click for this day's options">`
        + (cx ? ic('calx') : `<span class="sn">${t === 'today' ? 'Today' : `#${k + 1}`}</span><span class="wd">${dayName(iso)}</span><span class="dn">${ymd(iso)[2]}</span>`) + '</th>';
    }
    cols += `<th class="fill"></th><th class="l2 pin pinl" style="right:${RW[1]}px">No. of days<br>present</th><th class="l2 pin p0" id="pcHead" style="right:0">Equivalent<br>percentage</th>`;

    const body = s.rows.map((r, i) => {
      let tr = nameRow(s, r, i, true);
      for (let k = 0; k < n; k++) {
        const m = r.marks[k], t = st[k], sel = SEL && SEL.r === i && SEL.k === k ? ' sel' : '';
        if (t === 'cancelled') { tr += `<td class="mk lock ${cc(k)}" data-r="${i}" data-k="${k}"></td>`; continue; }
        if (!inClass(r, s.dates[k])) { tr += `<td class="mk out lock ${cc(k)}" data-r="${i}" data-k="${k}"><b>${m === '.' ? '–' : m}</b></td>`; continue; }
        const cls = `mk${m !== '.' ? ` ${m}` : ''}${r.notes[k] ? ' nt' : ''}${m === '.' && t === 'held' ? ' gr' : ''} ${cc(k)}${sel}`;
        tr += `<td class="${cls}" data-r="${i}" data-k="${k}"><b>${m === '.' ? '' : m}</b></td>`;
      }
      const dn = den(s, r), v = dn ? (pres(r) / dn) * 100 : 0;
      tr += `<td class="fill"></td><td class="calc pin pinl" style="right:${RW[1]}px">${pres(r)}<span class="of"> / ${dn}</span></td>`
        + `<td class="calc pin p0" style="right:0">${dn ? `<span class="${dropped(r) ? 'c-faint' : rateCls(v)}">${pct2(v)}</span>` : '<span class="c-faint">—</span>'}</td>`;
      return `<tr${dropped(r) ? ' class="gone"' : ''}>${tr}</tr>`;
    }).join('');
    const addRow = s.rows.length < MAX_ROWS
      ? `<tr class="addrow">${fzCell(0, 'addc', addButtons(), 'td', '', NW.length)}<td colspan="${n + 3}"></td></tr>` : '';

    const total = (m) => s.rows.reduce((a, r) => a + [...r.marks].filter((x) => x === m).length, 0);
    const sumDen = s.rows.reduce((a, r) => a + den(s, r), 0), secRate = sumDen ? (total('P') / sumDen) * 100 : 0;
    const foot = [['P', 'Present'], ['E', 'Excused'], ['A', 'Absent'], ['R', 'Rate · present ÷ enrolled']].map(([m, lab]) => {
      let tr = fzCell(0, 'lab', lab, 'td', '', NW.length);
      for (let k = 0; k < n; k++) {
        const t = st[k], shown = t === 'held' || (t === 'today' && marked(s) > 0);
        if (t === 'cancelled') { tr += `<td class="${cc(k)}"></td>`; continue; }
        if (m !== 'R') { tr += `<td class="${cc(k)}">${shown ? colCount(s, k, m) : ''}</td>`; continue; }
        const p = colCount(s, k, 'P'), enrolled = s.rows.filter((r) => inClass(r, s.dates[k])).length;
        const done = t === 'held' || (t === 'today' && marked(s) === toMark(s) && toMark(s) > 0);
        tr += `<td class="${cc(k)}">${done && enrolled ? `<span class="${rateCls((p / enrolled) * 100)}">${Math.round((p / enrolled) * 100)}%</span>`
          : t === 'today' ? `<span class="c-faint" title="Marked so far">${marked(s)}/${toMark(s)}</span>` : ''}</td>`;
      }
      tr += `<td class="fill"></td><td class="pin pinl" style="right:${RW[1]}px">${m === 'R' ? '' : total(m)}</td>`
        + `<td class="pin p0" style="right:0">${m === 'R' ? `<span class="${rateCls(secRate)}" title="This class's rate">${pct2(secRate)}</span>` : ''}</td>`;
      return `<tr>${tr}</tr>`;
    }).join('');

    const all = NW.concat(widths, [0], RW);
    return `<table class="grid att" style="width:${all.reduce((a, b) => a + b, 0)}px"><colgroup>${all.map((w, j) => (j === NW.length + n ? '<col>' : `<col style="width:${w}px">`)).join('')}</colgroup>
      <thead><tr class="mband">${band}</tr><tr class="cols">${cols}</tr></thead><tbody>${body}${addRow}</tbody><tfoot>${foot}</tfoot></table>`;
  }

  // AHA's heading over the names: "Super Parents / Guardians" in the MEAL Plan trackers.
  const NAME_BAND = MEAL ? 'Super Parents / Guardians' : "Achiever's Name";
  // Adding a row: the parents' groups add Super Parents from the family records (in the portal), or type a name.
  function addButtons(cls = '') {
    if (!MEAL || DS !== 'server') return `<button class="${cls}" data-act="add">${ic('plus')}Add ${WHO}</button>`;
    return `<button class="${cls}" data-act="fam" title="From the center's family records">${ic('plus')}Add from family records</button><button class="${cls}" data-act="add" title="Someone who is not in the family records">Type a name</button>`;
  }
  // Alpabasa's three levels take every other step of the ramp, so they stay as far apart.
  const lvHex = (k) => (KIND === 'alpabasa' ? LVHEX[[1, 3, 5][k]] : LVHEX[k]);
  function lvCell(v) {
    const x = levelOf(v);
    if (x) return `<span class="lv"><i style="background:${lvHex(LEVELS.indexOf(x.l))}"></i><span>${lvHtml(v)}</span></span>`;
    if (OUT_LEVELS.includes(v) || v === WD) return `<span class="lv drop"><i></i><span>${esc(v)}</span></span>`;
    if (!v || v === 'No Assessment') return `<span class="lv none">—${ic('down', 'car')}</span>`;
    return `<span class="lv"><span>${esc(v)}</span></span>`;
  }
  // AHA's two progress columns (the levels moved, and the word) in one cell; the export keeps both.
  function pgCell(p) {
    if (!p) return '<span class="pg na">—</span>';
    if (p[1] === 'Not Applicable') return '<span class="pg na">Not Applicable</span>';
    const d = +p[0];
    return d > 0 ? `<span class="pg up">${ic('up')}+${d} Increased</span>` : d === 0 ? `<span class="pg kept">${ic('right')}0 Retained</span>`
      : `<span class="pg down">${ic('dn')}−${-d} Decreased</span>`;
  }
  /** The Moves cell: the last move (to where, or from where into this class) and its day; a click lists them all. */
  function moveCell(s, r, i) {
    const list = movesOf(s, r), m = list[0];
    if (!m) return `<td class="mvc mstart">${dropped(r) ? '<span class="c-faint">—</span>' : `<button class="mvb empty" data-mvs="${i}" title="Up a level, or to another program">${ic('plus')}Record a move</button>`}</td>`;
    const here = m.kind === 'program' && m.toClassId && m.toClassId === s.classId;
    return `<td class="mvc mstart"><button class="mvb" data-mvs="${i}" title="${esc(`${moveFrom(m)} → ${moveTo(m)}`)}">${moveIcon(m)}<span class="mvt">${esc(here ? `From ${moveFrom(m)}` : moveTo(m))}</span>`
      + `<span class="mvd">${short(m.date)}${list.length > 1 ? ` · ${list.length}` : ''}</span></button></td>`;
  }
  function renderLev(s) {
    if (!HAS_LEVELS) return renderScores(s);
    const NW = nameCols();
    const LVW = LIT === 'Pagbasa' ? 236 : LIT ? 216 : 178, PGW = 184, MVW = 262, ANW = 290;
    const band = fzCell(0, 'grp', "Achiever's Name", 'th', '', NW.length) + '<th colspan="2" class="grp mstart">Attendance</th>'
      + `<th colspan="${ROUNDS.length}" class="grp mstart">Learning level</th><th colspan="${PAIRS.length}" class="grp mstart">Learning progress</th>${CAN_MOVE ? '<th class="mstart"></th>' : ''}<th class="mstart"></th><th class="fill"></th>`;
    const cols = nameHead() + '<th class="l2 mstart">No. of days<br>present</th><th class="l2">Equivalent<br>percentage</th>'
      + ROUNDS.map((f, j) => `<th class="lh${j === 0 ? ' mstart' : ''}"${j === 0 ? ' id="blHead"' : ''}>${ROUND[f]}<small>${esc(MONTHS_OF[f])}</small></th>`).join('')
      + PAIRS.map(([, , t, sub], j) => `<th class="lh${j === 0 ? ' mstart' : ''}">${t}<small>${sub}</small></th>`).join('')
      + (CAN_MOVE ? `<th class="lh mstart">Moves<small>${LIT ? 'up a level, or to another program' : 'to another program'}</small></th>` : '')
      + '<th class="lh mstart">Anecdote</th><th class="fill"></th>';
    const body = s.rows.map((r, i) => {
      const gone = dropped(r), selF = (f) => (SEL && SEL.r === i && SEL.f === f ? ' sel' : '');
      const dn = den(s, r), v = dn ? (pres(r) / dn) * 100 : 0;
      let tr = nameRow(s, r, i, false);
      tr += `<td class="calc mstart">${pres(r)}<span class="of"> / ${dn}</span></td><td class="calc">${dn ? `<span class="${gone ? 'c-faint' : rateCls(v)}">${pct2(v)}</span>` : '<span class="c-faint">—</span>'}</td>`;
      tr += ROUNDS.map((f, j) => `<td class="lvc ed${j === 0 ? ' mstart' : ''}${selF(f)}" data-r="${i}" data-f="${f}" title="${ROUND[f]}: click, or type 1 to ${LEVELS.length}">${lvCell(lvOf(r, f))}</td>`).join('');
      tr += PAIRS.map(([a, b], j) => `<td class="pgc${j === 0 ? ' mstart' : ''}">${pgCell(prog(r, a, b))}</td>`).join('');
      if (CAN_MOVE) tr += moveCell(s, r, i);
      tr += `<td class="an ed mstart${selF('anec')}${r.anec ? '' : ' empty'}" data-r="${i}" data-f="anec" title="${esc(r.anec || 'Click to add an anecdote')}">${r.anec ? esc(r.anec) : 'Add an anecdote'}</td><td class="fill"></td>`;
      return `<tr${gone ? ' class="gone"' : ''}>${tr}</tr>`;
    }).join('');
    const totalP = s.rows.reduce((a, r) => a + pres(r), 0), sumDen = s.rows.reduce((a, r) => a + den(s, r), 0), secRate = sumDen ? (totalP / sumDen) * 100 : 0;
    // An achiever who moved away has no level to wait for in the rounds after.
    const awaited = (r, f) => rung(r[f]) >= 0 || !(OUT_LEVELS.includes(r[f]) || lvOf(r, f) === WD || (dropped(r) && outOf(r) === 'moved'));
    const rec = (f) => `${s.rows.filter((r) => rung(r[f]) >= 0).length} of ${s.rows.filter((r) => awaited(r, f)).length} recorded`;
    const moved = (a, b) => {
      const x = [0, 0, 0];
      for (const r of s.rows) { const p = prog(r, a, b); if (p && p[1] !== 'Not Applicable') x[+p[0] > 0 ? 0 : +p[0] === 0 ? 1 : 2]++; }
      return x[0] + x[1] + x[2] ? `${x[0]} up · ${x[1]} kept${x[2] ? ` · ${x[2]} down` : ''}` : '<span class="c-faint">—</span>';
    };
    const foot = `<tr>${fzCell(0, 'lab', 'This class', 'td', '', NW.length)}<td class="mstart">${totalP}</td><td><span class="${rateCls(secRate)}">${pct2(secRate)}</span></td>`
      + ROUNDS.map((f, j) => `<td class="lvt${j === 0 ? ' mstart' : ''}">${rec(f)}</td>`).join('')
      + PAIRS.map(([a, b], j) => `<td class="lvt${j === 0 ? ' mstart' : ''}">${moved(a, b)}</td>`).join('') + `${CAN_MOVE ? '<td class="mstart"></td>' : ''}<td class="mstart"></td><td class="fill"></td></tr>`;
    const widths = NW.concat(RW, ROUNDS.map(() => LVW), PAIRS.map(() => PGW), CAN_MOVE ? [MVW] : [], [ANW]);
    return `<table class="grid lev" style="width:${widths.reduce((a, b) => a + b, 0)}px"><colgroup>${widths.map((w) => `<col style="width:${w}px">`).join('')}<col></colgroup>
      <thead><tr class="mband">${band}</tr><tr class="cols">${cols}</tr></thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>`;
  }

  // ------------------------------------------------------------------ scores (Arts & Dance, Basic Computer) and anecdotes
  // AHA's own sums: Arts & Dance's groups (total ÷ questions × weight), Basic Computer's Grand Total of D1–D3 ÷ 12.
  const sum = (a) => a.reduce((x, v) => x + (v || 0), 0);
  const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, ''));
  function artsCalc(r) {
    const g = ARTS.map((x) => { const v = Array.from({ length: x.n }, (_, q) => scOf(r, x.at + q)); return { any: v.some((y) => y != null), tot: sum(v), pct: (sum(v) / x.n) * x.w * 100 }; });
    return { g, any: g.some((x) => x.any), tot: sum(g.map((x) => x.tot)), pct: sum(g.map((x) => x.pct)) };
  }
  function compCalc(r) {
    const round = (o) => { const v = AREAS.map((_, j) => scOf(r, o + j)); return { v, any: v.some((y) => y != null), gt: sum(v.slice(2)), pct: (sum(v.slice(2)) / 12) * 100 }; };
    const b = round(0), e = round(5);
    const vr = AREAS.map((_, j) => (b.v[j] != null && e.v[j] != null ? e.v[j] - b.v[j] : null));
    const both = b.any && e.any, vt = both ? sum(AREAS.map((_, j) => (e.v[j] || 0) - (b.v[j] || 0)).slice(2)) : null;
    return { b, e, vr, vt, vp: vt == null ? null : (vt / 12) * 100 };
  }
  const SCW = KIND === 'arts' ? 46 : 104, TW = 76, PW = 76, ANW2 = 280, RECW = 240, GRW = 190, ACW = 128, ADDW = 156;
  // An assessment of a Super Parent, by the column (its name, as in AHA's file).
  const asOf = (r, j) => (r.as && S.acols[j] != null ? r.as[S.acols[j]] || '' : '');
  const calcTd = (v, cls = '') => `<td class="calc${cls}">${v == null ? '<span class="c-faint">—</span>' : v}</td>`;
  const signed = (v) => (v > 0 ? `+${fmt(v)}` : v < 0 ? `−${fmt(-v)}` : '0');
  function renderScores(s) {
    const NW = nameCols();
    const selF = (i, f) => (SEL && SEL.r === i && SEL.f === f ? ' sel' : '');
    const scTd = (r, i, j, first) => {
      const v = scOf(r, j), f = `sc:${j}`;
      return `<td class="scc ed${first ? ' mstart' : ''}${selF(i, f)}${v == null ? ' empty' : ''}" data-r="${i}" data-f="${f}" title="${esc(scLabel(j))}: click, or type ${KIND === 'computer' ? '1 to 4' : 'the score'}">${v == null ? '' : fmt(v)}</td>`;
    };
    const anecTd = (r, i) => `<td class="an ed mstart${selF(i, 'anec')}${r.anec ? '' : ' empty'}" data-r="${i}" data-f="anec" title="${esc(r.anec || 'Click to add an anecdote')}">${r.anec ? esc(r.anec) : 'Add an anecdote'}</td>`;
    let band = fzCell(0, 'grp', NAME_BAND, 'th', '', NW.length) + '<th colspan="2" class="grp mstart">Attendance</th>';
    let cols = nameHead() + '<th class="l2 mstart">No. of days<br>present</th><th class="l2">Equivalent<br>percentage</th>';
    const widths = NW.concat(RW);
    if (MEAL) { // AHA's order: the group, the ASSESSMENTS columns (AHA's own first, then the ones added here), the anecdote
      band += `<th class="mstart"></th><th colspan="${S.acols.length + 1}" class="grp mstart">Assessments</th><th class="mstart"></th>`;
      cols += `<th class="lh mstart">${esc(GROUP_LABEL)}</th>`
        + S.acols.map((c, j) => `<th class="lh ach${j === 0 ? ' mstart' : ''}" data-acol="${j}" title="${esc(c)}: click to rename or remove">${esc(c)}</th>`).join('')
        + `<th class="lh addcol${S.acols.length ? '' : ' mstart'}"><button class="btn sm" data-act="acol" title="A column for an assessment AHA adds (its name as in AHA's file)">${ic('plus')}Add a column</button></th>`
        + '<th class="lh mstart">Anecdote</th>';
      widths.push(GRW, ...S.acols.map(() => ACW), ADDW, ANW2);
    } else if (KIND === 'arts') { // AHA's order: the anecdote, then the three groups, the totals and the Baseline Recommendation
      band += '<th class="mstart"></th>';
      cols += '<th class="lh mstart">Anecdote</th>';
      widths.push(ANW2);
      for (const g of ARTS) {
        band += `<th colspan="${g.n + 2}" class="grp mstart">${esc(g.label)} (${g.w * 100}%)</th>`;
        cols += Array.from({ length: g.n }, (_, q) => `<th class="l2${q === 0 ? ' mstart' : ''}">Q${q + 1}</th>`).join('') + '<th class="l2">Total<br>score</th><th class="l2">%</th>';
        widths.push(...Array(g.n).fill(SCW), TW, PW);
      }
      band += '<th colspan="2" class="grp mstart">Overall</th><th class="mstart"></th>';
      cols += '<th class="l2 mstart">Total<br>score</th><th class="l2">%</th><th class="lh mstart">Baseline recommendation</th>';
      widths.push(TW, PW, RECW);
    } else if (KIND === 'computer') {
      const areaHead = (j, first) => `<th class="lh${first ? ' mstart' : ''}">${esc(AREAS[j][0])}${AREAS[j][1] ? `<small>${AREAS[j][1]}</small>` : ''}</th>`;
      for (const [t, tip, f] of [['Baseline', 'scored 1 to 4', 'bl'], ['Endline', 'scored 1 to 4', 'el'], ['Variance', 'Endline − Baseline', '']]) {
        band += `<th colspan="7" class="grp mstart" title="${tip}">${t}${f ? `<span class="mo"> · ${esc(MONTHS_OF[f])}</span>` : ''}</th>`;
        cols += AREAS.map((_, j) => areaHead(j, j === 0)).join('') + '<th class="l2">Grand<br>total</th><th class="l2">%</th>';
        widths.push(...Array(5).fill(SCW), TW, PW);
      }
      band += '<th class="mstart"></th>';
      cols += '<th class="lh mstart">Anecdote</th>';
      widths.push(ANW2);
    } else {
      band += '<th class="mstart"></th>';
      cols += '<th class="lh mstart">Anecdote</th>';
      widths.push(ANW2 + 120);
    }
    band += '<th class="fill"></th>';
    cols += '<th class="fill"></th>';
    const body = s.rows.map((r, i) => {
      const gone = dropped(r), dn = den(s, r), v = dn ? (pres(r) / dn) * 100 : 0;
      let tr = nameRow(s, r, i, false);
      tr += `<td class="calc mstart">${pres(r)}<span class="of"> / ${dn}</span></td><td class="calc">${dn ? `<span class="${gone ? 'c-faint' : rateCls(v)}">${pct2(v)}</span>` : '<span class="c-faint">—</span>'}</td>`;
      if (MEAL) {
        tr += `<td class="an ed mstart${selF(i, 'grp')}${r.grp ? '' : ' empty'}" data-r="${i}" data-f="grp" title="${esc(r.grp || `Click to add the ${GROUP_LABEL}`)}">${r.grp ? esc(r.grp) : `Add the ${GROUP_LABEL.split(' ').slice(-1)[0].toLowerCase()}`}</td>`;
        S.acols.forEach((c, j) => {
          const v = asOf(r, j), f = `as:${j}`;
          tr += `<td class="scc ed${j === 0 ? ' mstart' : ''}${selF(i, f)}${v ? '' : ' empty'}" data-r="${i}" data-f="${f}" title="${esc(c)}: click to type">${esc(v)}</td>`;
        });
        tr += `<td${S.acols.length ? '' : ' class="mstart"'}></td>` + anecTd(r, i);
      } else if (KIND === 'arts') {
        const c = artsCalc(r);
        tr += anecTd(r, i);
        ARTS.forEach((g, gi) => {
          for (let q = 0; q < g.n; q++) tr += scTd(r, i, g.at + q, q === 0);
          tr += calcTd(c.g[gi].any ? fmt(c.g[gi].tot) : null) + calcTd(c.g[gi].any ? pct2(c.g[gi].pct) : null);
        });
        tr += calcTd(c.any ? `<b>${fmt(c.tot)}</b>` : null, ' mstart') + calcTd(c.any ? `<b>${pct2(c.pct)}</b>` : null);
        tr += `<td class="an ed mstart${selF(i, 'rec')}${r.rec ? '' : ' empty'}" data-r="${i}" data-f="rec" title="${esc(r.rec || 'Click to add the Baseline Recommendation')}">${r.rec ? esc(r.rec) : 'Add a recommendation'}</td>`;
      } else if (KIND === 'computer') {
        const c = compCalc(r);
        for (const [o, x] of [[0, c.b], [5, c.e]]) {
          for (let j = 0; j < 5; j++) tr += scTd(r, i, o + j, j === 0);
          tr += calcTd(x.any ? fmt(x.gt) : null) + calcTd(x.any ? pct2(x.pct) : null);
        }
        c.vr.forEach((d, j) => { tr += `<td class="calc${j === 0 ? ' mstart' : ''}">${d == null ? '<span class="c-faint">—</span>' : `<span class="${d > 0 ? 'c-good' : d < 0 ? 'c-bad' : ''}">${signed(d)}</span>`}</td>`; });
        tr += calcTd(c.vt == null ? null : signed(c.vt)) + calcTd(c.vp == null ? null : pct2(c.vp));
        tr += anecTd(r, i);
      } else tr += anecTd(r, i);
      return `<tr${gone ? ' class="gone"' : ''}>${tr}<td class="fill"></td></tr>`;
    }).join('');
    const totalP = s.rows.reduce((a, r) => a + pres(r), 0), sumDen = s.rows.reduce((a, r) => a + den(s, r), 0), secRate = sumDen ? (totalP / sumDen) * 100 : 0;
    const scored = (from, n) => s.rows.filter((r) => Array.from({ length: n }, (_, q) => scOf(r, from + q)).some((v) => v != null)).length;
    const live = s.rows.filter((r) => !dropped(r)).length;
    let foot = `<tr>${fzCell(0, 'lab', 'This class', 'td', '', NW.length)}<td class="mstart">${totalP}</td><td><span class="${rateCls(secRate)}">${pct2(secRate)}</span></td>`;
    if (MEAL) {
      const given = (j) => s.rows.filter((r) => !dropped(r) && asOf(r, j)).length;
      foot += `<td class="lvt mstart">${s.rows.filter((r) => !dropped(r) && r.grp).length} of ${live} set</td>${S.acols.map((_, j) => `<td class="lvt${j === 0 ? ' mstart' : ''}">${given(j)} of ${live}</td>`).join('')}<td${S.acols.length ? '' : ' class="mstart"'}></td><td class="mstart"></td>`;
    } else if (KIND === 'arts') foot += `<td class="mstart"></td>${ARTS.map((g) => `<td class="lvt mstart" colspan="${g.n + 2}">${scored(g.at, g.n)} of ${live} scored</td>`).join('')}<td class="mstart" colspan="2"></td><td class="mstart"></td>`;
    else if (KIND === 'computer') foot += `<td class="lvt mstart" colspan="7">${scored(0, 5)} of ${live} scored</td><td class="lvt mstart" colspan="7">${scored(5, 5)} of ${live} scored</td><td class="mstart" colspan="7"></td><td class="mstart"></td>`;
    else foot += '<td class="mstart"></td>';
    foot += '<td class="fill"></td></tr>';
    return `<table class="grid lev sco" style="width:${widths.reduce((a, b) => a + b, 0)}px"><colgroup>${widths.map((w) => `<col style="width:${w}px">`).join('')}<col></colgroup>
      <thead><tr class="mband">${band}</tr><tr class="cols">${cols}</tr></thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>`;
  }
  // A score typed in, or picked: Basic Computer's 1 to 4, Arts & Dance's numbers. Empty clears it.
  function setScore(i, j, v) {
    const s = sec(), r = s.rows[i], old = scOf(r, j);
    if (old === v) return;
    change(`${fullName(r)}: ${scLabel(j)} ${old == null ? '—' : fmt(old)} → ${v == null ? '—' : fmt(v)}`, s.name, () => {
      const a = Array.from({ length: NSC }, (_, q) => scOf(r, q));
      a[j] = v;
      r.sc = a;
    });
  }
  function scoreMenu(cell, i, j) {
    hideFloating();
    const r = sec().rows[i], cur = scOf(r, j);
    const m = document.createElement('div');
    m.className = 'menu';
    m.setAttribute('role', 'menu');
    m.innerHTML = `<div class="mh"><b>${esc(scLabel(j))}</b><span>${esc(fullName(r))} · type 1 to 4</span></div>`
      + [1, 2, 3, 4].map((n) => `<button class="mi${cur === n ? ' on' : ''}" data-sc="${n}" role="menuitem"><span class="tx">${n}</span><kbd>${n}</kbd></button>`).join('')
      + (cur != null ? `<div class="sep"></div><button class="mi mute" data-sc="" role="menuitem">${ic('x')}<span class="tx">Clear the score</span><kbd>Del</kbd></button>` : '');
    document.body.appendChild(m); floating.push(m);
    place(m, cell, 'right');
    m.addEventListener('click', (e) => { const b = e.target.closest('[data-sc]'); if (b) { hideFloating(); setScore(i, j, b.dataset.sc === '' ? null : +b.dataset.sc); } });
  }
  function editScore(cell, i, j) {
    hideFloating();
    const r = sec().rows[i], cur = scOf(r, j);
    cell.innerHTML = `<input value="${cur == null ? '' : cur}" inputmode="decimal" maxlength="6" aria-label="${esc(scLabel(j))}">`;
    const inp = cell.querySelector('input');
    inp.focus(); inp.select();
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      const t = inp.value.trim();
      if (!keep) { render(); return; }
      if (!t) { if (cur != null) setScore(i, j, null); else render(); return; }
      const v = Number(t);
      if (!Number.isFinite(v) || v < 0 || v > 100) { render(); toast('Type a number from 0 to 100.'); return; }
      if (v === cur) { render(); return; }
      setScore(i, j, v);
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
    inp.addEventListener('blur', () => finish(true));
  }

  // ------------------------------------------------------------------ phone list (today's class)
  function renderList() {
    const s = sec();
    const sw = '<div class="pseg"><button class="on" data-act="list" aria-pressed="true">Today\'s list</button><button data-act="sheet" aria-pressed="false">Sheet</button></div>';
    const add = s.rows.length < MAX_ROWS ? `<div class="padd">${addButtons('btn sm')}</div>` : '';
    const none = (title, text) => `<div class="plist">${sw}<div class="pcard pempty"><b>${title}</b>${text}<br><button class="btn" data-act="sheet">Open the sheet</button></div></div>`;
    if (s.today < 0) return none('No class today', `${esc(s.name)} meets ${esc(s.meta.label || 'on its class days')}.`);
    if (cancelledOn(s, s.today)) return none('No class today', `Today's class for ${esc(s.name)} is cancelled (in the CDT).`);
    const k = s.today, left = toMark(s) - marked(s), outs = outText(s.rows);
    const P = colCount(s, k, 'P'), E = colCount(s, k, 'E'), A = colCount(s, k, 'A');
    const rows = s.rows.map((r, i) => {
      const m = r.marks[k], out = !inClass(r, TODAY), note = r.notes[k], sk = streak(s, r), fl = flagOf(s, r);
      const sub = dropped(r) ? `${outLabel(r)}${r.why ? ` (${r.why})` : ''} · not on today's list` : out ? `In the class from ${short(r.joined)}` : note ? note.split('\n')[0]
        : sk >= 3 ? `${sk} absences in a row` : fl ? 'Attendance below 50%' : '';
      const word = { P: 'Present', E: 'Excused', A: 'Absent' };
      return `<div class="prow${out ? ' left' : ''}"><span class="no" data-row="${i}">${i + 1}</span><div class="who" data-row="${i}"><b>${esc(fullName(r))}</b>${sub ? `<span class="${m === 'A' || (!out && !note) ? 'bad' : ''}">${esc(sub)}</span>` : ''}</div>
        <div class="pea">${['P', 'E', 'A'].map((x) => `<button class="${x}${m === x ? ' on' : ''}${m === x && note ? ' nt' : ''}" data-pea="${x}" data-r="${i}" ${out ? 'disabled' : ''} aria-pressed="${m === x}" aria-label="${word[x]}: ${esc(fullName(r))}">${x}</button>`).join('')}</div></div>`;
    }).join('');
    const seg = (n, color) => (n ? `<i style="flex:${n};background:${color}"></i>` : '');
    return `<div class="plist">${sw}
      <div class="pcard sess"><h3>Session ${k + 1} · ${dayName(TODAY)}, ${short(TODAY)}</h3><div class="m">${[schedText(s), `${toMark(s)} achiever${toMark(s) === 1 ? '' : 's'}`, outs].filter(Boolean).map(esc).join(' · ')}</div>
        <div class="pbar" aria-hidden="true">${seg(P, 'var(--good)')}${seg(E, '#d9a93a')}${seg(A, 'var(--bad)')}${seg(left, 'transparent')}</div>
        <div class="counts"><span class="pill pill-good">${P} present</span><span class="pill pill-sun">${E} excused</span><span class="pill pill-red">${A} absent</span><span class="pill pill-grey">${left} not yet</span></div></div>
      <div class="pcard lbox">${rows}</div>${add}</div>
      <div class="pfoot"><div class="t"><b>${left ? `${left} not marked yet` : 'Everyone is marked'}</b>${left ? 'Tap P, E or A for each child' : `Session ${k + 1} is fully marked.`}</div><button class="btn primary" data-act="fill" ${left ? '' : 'disabled'}>Fill the rest with P</button></div>`;
  }

  // ------------------------------------------------------------------ summary sheet (all classes)
  // The attendance of one month, or of all of them (Plan 14, step 1; AHA's point 8).
  const sumMonths = () => [...new Set(Object.values(S.secs).flatMap((s) => s.dates.map(monthOf)))].sort();
  // The comparison shown in Progress status, and the class of its "for each learning level" table (step 3; point 10).
  const sumPair = () => PAIRS[S.sumPair] || PAIRS[0];
  /** [increased, retained, decreased, not applicable] for these rows, between two rounds. */
  function moves(rows, a, b) {
    const c = [0, 0, 0, 0];
    for (const r of rows) { const p = prog(r, a, b); c[!p || p[1] === 'Not Applicable' ? 3 : p[1].startsWith('↑') ? 0 : p[1].startsWith('→') ? 1 : 2]++; }
    return c;
  }
  const moveBar = ([u, k, d]) => (u + k + d ? `<span class="mbar" aria-hidden="true">${[[u, 'u'], [k, 'k'], [d, 'd']].filter(([n]) => n).map(([n, c]) => `<i class="${c}" style="flex:${n}"></i>`).join('')}</span>` : '<span class="c-faint">—</span>');
  function renderSummary() {
    const keys = Object.keys(S.secs), months = sumMonths(), mon = months.includes(S.sumMonth) ? S.sumMonth : '';
    let tP = 0, tE = 0, tA = 0, tDen = 0, tN = 0, tHi = 0;
    const att = keys.map((k) => {
      // The class days counted: every one, or the chosen month's; with the achievers in the class on them.
      const s = S.secs[k], ks = s.dates.map((_, j) => j).filter((j) => !mon || monthOf(s.dates[j]) === mon);
      const of = (r, m) => ks.reduce((a, j) => a + (r.marks[j] === m ? 1 : 0), 0), dn = (r) => ks.reduce((a, j) => a + (counted(s, r, j) ? 1 : 0), 0);
      const all = (m) => s.rows.reduce((a, r) => a + of(r, m), 0), P = all('P'), E = all('E'), A = all('A');
      const D = s.rows.reduce((a, r) => a + dn(r), 0), rate = D ? (P / D) * 100 : 0;
      const who = s.rows.filter((r) => (mon ? ks.some((j) => inClass(r, s.dates[j])) : inClass(r, TODAY)));
      const n = who.length, hi = who.filter((r) => dn(r) && (of(r, 'P') / dn(r)) * 100 >= 75).length;
      tP += P; tE += E; tA += A; tDen += D; tN += n; tHi += hi;
      const held = ks.filter((j) => colState(s, j) === 'held' || (j === s.today && marked(s))).length, blank = ks.filter((j) => colState(s, j) === 'blank').length;
      return `<tr><td class="l"><b>${esc(s.name)}</b></td><td class="l">${esc(s.teacher)}</td><td class="l">${esc(schedText(s))}</td><td>${n}</td><td>${held}${blank ? ` <span class="pill pill-sun" title="Class days with a date but no marks yet">+${blank} not marked</span>` : ''}</td>
        <td class="P">${P}</td><td class="E">${E}</td><td class="A">${A}</td><td class="l">${D ? rateBar(rate) : '<span class="c-faint">No sessions marked</span>'}</td><td>${hi} of ${n}</td></tr>`;
    }).join('');
    const tRate = tDen ? (tP / tDen) * 100 : 0;
    // The figures on top are the whole year's, whatever month the table shows.
    const all = keys.flatMap((k) => S.secs[k].rows.map((r) => ({ s: S.secs[k], r })));
    const now = all.filter(({ r }) => inClass(r, TODAY)), yP = all.reduce((a, { r }) => a + pres(r), 0), yD = all.reduce((a, { s, r }) => a + den(s, r), 0);
    const yHi = now.filter(({ s, r }) => den(s, r) && (pres(r) / den(s, r)) * 100 >= 75).length;
    const F3 = ROUNDS, NR = ROUNDS.length;
    // The levels of the table: the tracker's own, then Reading's on a Pagbasa tracker once someone has one (step 6).
    const toRead = LIT === 'Pagbasa' ? LEVELS.map(onReading) : [], some = (l, fs) => all.some(({ r }) => fs.some((f) => r[f] === l));
    const LCOLS = [...LEVELS, ...(toRead.some((l) => some(l, F3)) ? toRead : [])];
    const lvTot = Object.fromEntries(F3.map((f) => [f, Array(LCOLS.length + 2 + OUT_LEVELS.length).fill(0)]));
    const lv = keys.map((k) => F3.map((f, j) => {
      const s = S.secs[k], row = [...LCOLS, 'No Assessment', ...OUT_LEVELS, WD].map((l) => s.rows.filter((r) => (lvOf(r, f) || 'No Assessment') === l).length);
      row.forEach((v, i) => { lvTot[f][i] += v; });
      return `<tr>${j === 0 ? `<td class="l" rowspan="${NR}"><b>${esc(s.name)}</b></td>` : ''}<td class="l">${ROUND[f]}</td>${row.map((v) => `<td>${v || '<span class="c-faint">0</span>'}</td>`).join('')}<td><b>${row.reduce((a, b) => a + b, 0)}</b></td></tr>`;
    }).join('')).join('');
    const [pa, pb] = sumPair(), pairName = `${ROUND[pa]} to ${ROUND[pb]}`, pr = keys.map((k) => moves(S.secs[k].rows, pa, pb));
    const prTot = [0, 1, 2, 3].map((i) => pr.reduce((a, c) => a + c[i], 0));
    // Each learning level on its own: the achievers who had it in the first round, and where they went from there.
    const cls = keys.includes(S.sumCls) ? S.sumCls : '', clsRows = (cls ? [cls] : keys).flatMap((k) => S.secs[k].rows);
    const byLevel = [...LEVELS, ...(toRead.some((l) => some(l, [pa])) ? toRead : [])].map((l) => { const rs = clsRows.filter((r) => r[pa] === l); return { l, n: rs.length, c: moves(rs, pa, pb) }; });
    const first = moves(all.map(({ r }) => r), PAIRS[0][0], PAIRS[0][1]);
    const outs = outText(keys.flatMap((k) => S.secs[k].rows));
    const made = S.cdt.filter((c) => c.status === 'Done').length;
    const unused = RAW.unused || [];
    const unusedText = unused.length ? ` · ${unused.length > 1 ? `${unused[0]} to ${unused[unused.length - 1]} are` : `${unused[0]} is`} not used` : '';
    const lvTag = (l) => `<span class="lvh"><i style="background:${lvHex(rung(l) % LEVELS.length)}"></i><span>${lvHtml(l)}</span></span>`;
    const lvHead = (l, n) => `<th${n === LEVELS.length ? ' class="gl"' : ''}>${lvTag(l)}</th>`;
    // The third figure: what the program records (levels moved, scores, or the achievers at 75%).
    const allRows = keys.flatMap((k) => S.secs[k].rows.filter((r) => !dropped(r)));
    let third;
    if (HAS_LEVELS) third = `<div class="v">${first[0]} <small>of ${first[0] + first[1] + first[2]}</small></div><div class="k">moved up a level, ${ROUND[PAIRS[0][0]]} → ${ROUND[PAIRS[0][1]]}</div>`;
    else if (KIND === 'arts') {
      const sc = allRows.map(artsCalc).filter((c) => c.any);
      third = `<div class="v">${sc.length ? pct2(sum(sc.map((c) => c.pct)) / sc.length) : '—'}</div><div class="k">average score · ${sc.length} of ${allRows.length} scored</div>`;
    } else if (KIND === 'computer') {
      const cc = allRows.map(compCalc).filter((c) => c.vt != null);
      third = `<div class="v">${cc.filter((c) => c.vt > 0).length} <small>of ${cc.length}</small></div><div class="k">moved up, Baseline → Endline (D1–D3)</div>`;
    } else third = `<div class="v">${yHi} <small>of ${now.length}</small></div><div class="k">${WHOS} at 75% attendance or more</div>`;
    const PRHEAD = `<th><span class="pg up">${ic('up')}Increased</span></th><th><span class="pg kept">${ic('right')}Retained</span></th><th><span class="pg down">${ic('dn')}Decreased</span></th><th title="No level yet in one of the two rounds, or the achiever left">Not Applicable</th>`;
    const levels = !HAS_LEVELS ? '' : `
      <section class="card tcard"><div class="tc-h"><h3>Learning levels</h3><p>${F3.map((f) => `${ROUND[f]} (${esc(MONTHS_OF[f])})`).join(', ')}, in each class.</p></div>
        <div class="tscroll"><table class="st"><thead><tr><th class="l">Class</th><th class="l">Assessment</th>${LCOLS.map(lvHead).join('')}<th>No Assessment</th>${[...OUT_LEVELS, WD].map((o) => `<th>${o}</th>`).join('')}<th>Total</th></tr></thead><tbody>${lv}
        ${F3.map((f, j) => `<tr class="tot">${j === 0 ? `<td class="l" rowspan="${NR}">TOTAL</td>` : ''}<td class="l">${ROUND[f]}</td>${lvTot[f].map((v) => `<td>${v}</td>`).join('')}<td>${lvTot[f].reduce((a, b) => a + b, 0)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card tcard"><div class="tc-h row"><div><h3>Progress status</h3><p>How many achievers moved up, stayed or moved down a level from ${pairName}.</p></div>
        ${PAIRS.length > 1 ? `<span class="seg" role="group" aria-label="Rounds to compare">${PAIRS.map(([a, b], j) => `<button data-pair="${j}" class="${a === pa && b === pb ? 'on' : ''}" aria-pressed="${a === pa && b === pb}">${ROUND[a]} → ${ROUND[b]}</button>`).join('')}</span>` : ''}</div>
        <div class="tc-s"><h4>For each learning level</h4>${keys.length > 1 ? `<label class="select"><select id="sumCls" aria-label="Class"><option value="">All classes</option>${keys.map((k) => `<option value="${esc(k)}" ${k === cls ? 'selected' : ''}>${esc(S.secs[k].name)}</option>`).join('')}</select>${ic('down')}</label>` : ''}</div>
        <div class="tscroll"><table class="st"><thead><tr><th class="l">Level at ${ROUND[pa]}</th><th>Achievers</th>${PRHEAD}<th class="l bar"></th></tr></thead><tbody>
        ${byLevel.map(({ l, n, c }) => `<tr${n ? '' : ' class="zero"'}><td class="l">${lvTag(l)}</td><td>${n}</td>${c.map((v) => `<td>${v}</td>`).join('')}<td class="l bar">${moveBar(c)}</td></tr>`).join('')}
        <tr class="tot"><td class="l">TOTAL</td>${[byLevel.reduce((a, x) => a + x.n, 0), ...[0, 1, 2, 3].map((i) => byLevel.reduce((a, x) => a + x.c[i], 0))].map((v) => `<td>${v}</td>`).join('')}<td class="l bar">${moveBar([0, 1, 2].map((i) => byLevel.reduce((a, x) => a + x.c[i], 0)))}</td></tr></tbody></table></div>
        <div class="tc-s"><h4>For each class</h4></div>
        <div class="tscroll"><table class="st"><thead><tr><th class="l">Class</th>${PRHEAD}</tr></thead><tbody>
        ${keys.map((k, i) => `<tr><td class="l"><b>${esc(S.secs[k].name)}</b></td>${pr[i].map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}
        <tr class="tot"><td class="l">TOTAL</td>${prTot.map((v) => `<td>${v}</td>`).join('')}</tr></tbody></table></div></section>`;
    return `<div class="page">
      <div class="sumhead"><h2>Attendance &amp; Assessment Summary</h2><p>All ${keys.length} class${keys.length === 1 ? '' : 'es'} of ${esc(RAW.program)} at ${esc(RAW.center)} · worked out from the class sheets${esc(unusedText)}</p></div>
      <div class="card glance">
        <div><div class="v">${now.length}</div><div class="k">${WHOS} in ${keys.length} ${MEAL ? 'sheet' : 'class'}${keys.length === 1 ? '' : MEAL ? 's' : 'es'}${outs ? ` · ${outs}` : ''}</div></div>
        <div><div class="v">${yD ? pct2((yP / yD) * 100) : '—'}</div><div class="k">attendance · present ÷ enrolled</div></div>
        <div>${third}</div>
        <div><div class="v">${S.cdt.length}</div><div class="k">class${S.cdt.length === 1 ? '' : 'es'} cancelled (CDT)${S.cdt.length ? ` · ${made} made up` : ''}</div></div>
      </div>
      <section class="card tcard"><div class="tc-h row"><div><h3>Attendance${mon ? ` · ${monthLabel(mon)}` : ''}</h3><p>Rates are present ÷ enrolled ${WHOS}, over the ${MEAL ? 'sessions' : 'class days'} that have marks (AHA's answer: ÷ enrolled, not ÷ 50).</p></div>
        <label class="select" title="Show one month">${ic('cal')}<select id="sumMonth" aria-label="Month"><option value="">All months</option>${months.map((m) => `<option value="${m}" ${m === mon ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>${ic('down')}</label></div>
        <div class="tscroll"><table class="st"><thead><tr><th class="l">Class</th><th class="l">Teacher</th><th class="l">Schedule</th><th>${MEAL ? 'Super Parents' : 'Achievers'}</th><th>Sessions marked</th><th>P</th><th>E</th><th>A</th><th class="l">Attendance rate</th><th>${MEAL ? 'Super Parents' : 'Achievers'} at 75% or more</th></tr></thead><tbody>${att}
        <tr class="tot"><td class="l" colspan="3">${esc(RAW.center)} · ${esc(RAW.program)}</td><td>${tN}</td><td></td><td class="P">${tP}</td><td class="E">${tE}</td><td class="A">${tA}</td><td class="l">${tDen ? rateBar(tRate) : '<span class="c-faint">—</span>'}</td><td>${tHi} of ${tN}</td></tr></tbody></table></div></section>${levels}${movesCard(keys)}</div>`;
  }
  /** Every recorded move of the tracker's achievers, newest first (Plan 14, step 8). On screen only, as the moves are ours. */
  function movesCard(keys) {
    if (!CAN_MOVE) return '';
    const seen = new Set();
    const list = keys.flatMap((k) => S.secs[k].rows.flatMap((r) => movesOf(S.secs[k], r).map((m) => ({ m, r, s: S.secs[k] }))))
      .filter(({ m }) => !seen.has(m.id) && seen.add(m.id)).sort((a, b) => b.m.date.localeCompare(a.m.date));
    if (!list.length && !LIT) return '';
    const n = (way) => list.filter(({ m }) => moveWay(m) === way).length, up = n('up'), over = n('over');
    const words = [up ? `${up} up a level` : '', over ? `${over} to or from another program` : ''].filter(Boolean).join(' · ');
    return `<section class="card tcard"><div class="tc-h"><h3>Moves</h3><p>${list.length ? `${words || `${list.length} recorded`}. Kept in Pocket Lessons only: AHA's file has no place for them.`
      : 'No move recorded yet. To record one, up a level or to another program, click “Record a move” beside an achiever in Learning Levels &amp; Anecdote.'}</p></div>
      ${list.length ? `<div class="tscroll"><table class="st mvs"><thead><tr><th class="l">Date</th><th class="l">Achiever</th><th class="l">Class</th><th class="l">From</th><th class="l">To</th><th class="l">Note</th><th class="l">Recorded by</th></tr></thead><tbody>
        ${list.map(({ m, r, s }) => `<tr><td class="l">${short(m.date)}, ${ymd(m.date)[0]}</td><td class="l"><b>${esc(fullName(r))}</b></td><td class="l">${esc(s.name)}</td><td class="l">${esc(moveFrom(m))}</td>
          <td class="l"><span class="mvto">${moveIcon(m)}${esc(moveTo(m))}</span></td><td class="l note">${m.note ? esc(m.note) : '<span class="c-faint">—</span>'}</td><td class="l">${esc(m.by)}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
  }

  // ------------------------------------------------------------------ Alpabasa finishers (Plan 13, step 8)
  // A child who reaches Reading-Ready is an Alpabasa finisher (AHA's answer to Q16), listed as BWSM's "Alpabasa Finishers"
  // sheet lists them. They can join a TaRL or Achievers English or Math class; their Alpabasa row stays. On screen only:
  // AHA's Alpabasa file has no Finishers tab.
  const finishers = () => Object.keys(S.secs).flatMap((k) => S.secs[k].rows.map((r, i) => ({ k, i, r })).filter(({ r }) => r.el === READY || r.bl === READY));
  const joinedOf = (s, r) => S.history.find((h) => h.kind === 'fin' && h.cls === s.name && h.what.startsWith(`${fullName(r)}: `));
  function renderFinishers() {
    const list = finishers();
    const rows = list.map(({ k, i, r }, n) => {
      const s = S.secs[k], j = joinedOf(s, r), when = r.el === READY ? 'Endline' : 'Baseline';
      const act = DS !== 'server' ? '' : `<button class="btn sm${j ? '' : ' primary'}" data-fin="${esc(k)}|${i}">${ic('plus')}${j ? 'Enrol in another class' : 'Enrol in a class'}</button>`;
      return `<tr><td>${n + 1}</td><td><b>${esc(r.sur)}</b></td><td>${esc(r.first)}${r.mi ? ` ${esc(r.mi)}` : ''}</td><td>${esc(s.name)}<span class="sub">${esc(teacherText(s.teacher) || '—')}</span></td>
        <td><span class="lv"><i style="background:${lvHex(2)}"></i><span>Reading-Ready</span></span><span class="sub">at ${when}</span></td>
        <td>${j ? `<span class="pill pill-good">${ic('check')}${esc(j.what.slice(fullName(r).length + 2))}</span>` : '<span class="c-faint">Not yet</span>'}</td><td class="act">${act}</td></tr>`;
    }).join('');
    return `<div class="page"><section class="card cdt">
      <div class="cdt-head"><div><h2>Alpabasa finishers</h2><p>Achievers who reached Reading-Ready · ${esc(RAW.center)} · ${esc(RAW.program)}. They can join a TaRL or Achievers English or Math class; their Alpabasa row and history stay here.</p></div></div>
      <div class="cdt-sum"><span class="pill pill-good">${list.length} finisher${list.length === 1 ? '' : 's'}</span></div>
      ${list.length ? `<div class="tscroll" style="margin:0"><table class="ctable"><thead><tr><th>No.</th><th>Surname</th><th>First Name</th><th>Class · Teacher</th><th>Level</th><th>Joined</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div class="tempty">No finisher yet. An achiever whose Baseline or Endline is Reading-Ready Learner is listed here.</div>'}
      <div class="cdt-note">${ic('info')}This list is kept in Pocket Lessons only: AHA's Alpabasa file has no Finishers tab, so the export does not include it.</div></section></div>`;
  }
  // ------------------------------------------------------------------ monthly absentees (Plan 13, step 13)
  // As BWSM's "Sept Absentees" sheet: each Super Parent absent in the month, the reason (AHA's list) and notes. On screen
  // only: AHA's ABKS and Suporta Eskwela files have no absentee tab, so the export does not include it.
  const monthOf = (iso) => iso.slice(0, 7);
  const monthLabel = (m) => `${MON[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
  function absMonths() {
    const ms = new Set([monthOf(TODAY)]);
    for (const k of Object.keys(S.secs)) for (const d of fullDates(S.secs[k])) if (d <= TODAY) ms.add(monthOf(d));
    for (const a of S.abs) ms.add(a.month);
    return [...ms].sort().reverse();
  }
  // The Super Parents marked A in a month's sessions, with those days.
  function absentIn(m) {
    const out = [];
    for (const k of Object.keys(S.secs)) {
      const s = S.secs[k];
      s.rows.forEach((r) => {
        const days = s.dates.filter((d, j) => monthOf(d) === m && r.marks[j] === 'A');
        if (days.length) out.push({ r, days });
      });
    }
    return out;
  }
  function renderAbsentees() {
    const months = absMonths(), m = months.includes(S.absMonth) ? S.absMonth : months[0];
    S.absMonth = m;
    const list = S.abs.map((a, i) => ({ a, i })).filter(({ a }) => a.month === m);
    const listed = new Set(list.map(({ a }) => a.name));
    const absent = absentIn(m).filter(({ r }) => !listed.has(fullName(r)));
    const others = Object.values(S.secs).flatMap((s) => s.rows).filter((r) => !listed.has(fullName(r)) && !absent.some((x) => x.r === r));
    const reasonSel = (a, i) => `<select class="field sm" data-abs-reason="${i}" aria-label="Reason"><option value="">Pick a reason</option>`
      + ABS_REASONS.map((x) => `<option ${x === a.reason ? 'selected' : ''}>${x}</option>`).join('') + (a.reason && !ABS_REASONS.includes(a.reason) ? `<option selected>${esc(a.reason)}</option>` : '') + '</select>';
    const rows = list.map(({ a, i }, n) => `<tr><td>${n + 1}</td><td><b>${esc(a.name)}</b></td><td>${reasonSel(a, i)}</td>
      <td><input class="field sm" data-abs-notes="${i}" value="${esc(a.notes)}" maxlength="300" placeholder="Notes" aria-label="Notes"></td>
      <td class="act"><button class="btn sm ghost" data-abs-del="${i}" title="Take ${esc(a.name)} off this month's list">${ic('x')}Remove</button></td></tr>`).join('');
    const addOpts = (absent.length ? `<optgroup label="Absent in ${monthLabel(m)}">${absent.map(({ r, days }) => `<option value="${esc(fullName(r))}">${esc(fullName(r))} · A on ${days.map(short).join(', ')}</option>`).join('')}</optgroup>` : '')
      + (others.length ? `<optgroup label="Everyone else in the sheet">${others.map((r) => `<option value="${esc(fullName(r))}">${esc(fullName(r))}</option>`).join('')}</optgroup>` : '');
    return `<div class="page"><section class="card cdt">
      <div class="cdt-head"><div><h2>Monthly absentees</h2><p>Super Parents absent in the month, with the reason and notes, as BWSM's absentee sheet keeps them · ${esc(RAW.center)} · ${esc(RAW.program)}</p></div>
        <div class="right"><label class="select" title="The month">${ic('cal')}<select id="absMonth" aria-label="Month">${months.map((x) => `<option value="${x}" ${x === m ? 'selected' : ''}>${monthLabel(x)}</option>`).join('')}</select>${ic('down')}</label></div></div>
      <div class="cdt-sum"><span class="pill pill-grey">${list.length} listed</span>${absent.length ? `<span class="pill pill-sun">${absent.length} more marked A this month</span>` : ''}</div>
      ${list.length ? `<div class="tscroll" style="margin:0"><table class="ctable abst"><thead><tr><th>No.</th><th>Super Parent's full name</th><th>Reason</th><th>Notes</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : `<div class="tempty">No one is listed for ${monthLabel(m)} yet.</div>`}
      ${addOpts ? `<div class="absadd"><label class="select">${ic('plus')}<select id="absAdd" aria-label="Add a Super Parent to the list"><option value="">Add a Super Parent…</option>${addOpts}</select>${ic('down')}</label></div>` : ''}
      <div class="cdt-note">${ic('info')}This list is kept in Pocket Lessons only: AHA's ${esc(RAW.program)} file has no absentee tab, so the export does not include it.</div></section></div>`;
  }
  function absChange(i, field, v) {
    const a = S.abs[i];
    if (!a || (a[field] || '') === v) return;
    change(`${a.name}, ${monthLabel(a.month)}: ${field === 'reason' ? `reason ${a.reason || '—'} → ${v || '—'}` : `notes ${a.notes ? 'changed' : 'added'}`}`, 'Absentees', () => { a[field] = v; });
  }

  // ------------------------------------------------------------------ For Home Visitation (Plan 13, step 19)
  // As BWSM's "For Home Visitation" sheet: No. of Absences, Surname, First Name, Address and Parent's Contact, for each
  // achiever with 3 absences in a row (Excused or Absent) or attendance below 50% (AHA's answers to Q17 and Q18). The
  // address and the parent's mobile number come from the family records each time the list opens, only for the people
  // who may open this tracker; they are never saved in it. On screen only: it is BWSM's own sheet, not in AHA's file.
  function homeList() {
    return Object.keys(S.secs).flatMap((k) => S.secs[k].rows.map((r) => ({ k, r, f: flagOf(S.secs[k], r) })).filter((x) => x.f));
  }
  // Every E and A on the class days that count for the achiever.
  const absences = (s, r) => s.dates.reduce((a, _, k) => a + (counted(s, r, k) && (r.marks[k] === 'A' || r.marks[k] === 'E') ? 1 : 0), 0);
  function askContacts(list) {
    if (DS !== 'server' || CONTACT_ERR) return;
    const lids = [...new Set(list.map((x) => x.r.lid).filter((l) => l && !(l in CONTACTS) && !ASKED.has(l)))];
    if (!lids.length) return;
    lids.forEach((l) => ASKED.add(l));
    parent.postMessage({ type: 'contacts', lids }, location.origin);
  }
  function renderHome() {
    const list = homeList();
    askContacts(list);
    const faint = (t) => `<span class="c-faint">${t}</span>`;
    // The address and the parent's contact: from the family records of the child the row is (once its class is linked).
    const cells = (r, s) => {
      if (DS !== 'server') return [faint('From the family records'), faint('—')];
      if (!r.lid && s.classId) return [faint('Not in Students yet: choose who they are in Link to classes'), faint('—')];
      if (!r.lid) return [faint('Link this class to its class in Pocket Lessons (Link to classes) to see it'), faint('—')];
      if (!(r.lid in CONTACTS)) return [faint(CONTACT_ERR ? 'Not loaded' : 'Loading…'), faint(CONTACT_ERR ? 'Not loaded' : 'Loading…')];
      const c = CONTACTS[r.lid];
      if (!c) return [faint('No family record'), faint('—')];
      const tel = c.phone ? `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>` : faint('No phone');
      return [c.address ? esc(c.address) : faint('No address yet'), `${tel}${c.parent ? `<span class="sub">${esc(c.parent)}</span>` : ''}`];
    };
    const groups = Object.keys(S.secs).map((k) => ({ s: S.secs[k], rows: list.filter((x) => x.k === k) })).filter((g) => g.rows.length);
    const rows = groups.map(({ s, rows: rs }) => `<tr class="gh"><td colspan="5"><b>${esc(s.name)}</b>${s.teacher ? ` · ${esc(teacherText(s.teacher))}` : ''}</td></tr>`
      + rs.map(({ r, f }) => {
        const [addr, contact] = cells(r, s);
        return `<tr><td><b>${absences(s, r)}</b><span class="sub">${esc(flagWhy(f))}</span></td><td><b>${esc(r.sur)}</b></td><td>${esc(r.first)}${r.mi ? ` ${esc(r.mi)}` : ''}</td>
          <td class="wrap">${addr}</td><td>${contact}</td></tr>`;
      }).join('')).join('');
    const nRow = list.filter((x) => x.f.sk >= 3).length, nLow = list.filter((x) => x.f.low).length;
    return `<div class="page"><section class="card cdt">
      <div class="cdt-head"><div><h2>For Home Visitation</h2><p>Achievers with 3 absences in a row (Excused or Absent) or attendance below 50%, for a check-in or a possible home visit · ${esc(RAW.center)} · ${esc(RAW.program)}</p></div></div>
      <div class="cdt-sum"><span class="pill pill-grey">${list.length} listed</span>${nRow ? `<span class="pill pill-red">${nRow} with 3 or more absences in a row</span>` : ''}${nLow ? `<span class="pill pill-sun">${nLow} below 50%</span>` : ''}</div>
      ${CONTACT_ERR ? `<div class="cdt-note err">${ic('warn')}<span>The addresses could not be loaded: ${esc(CONTACT_ERR)}</span><button class="btn sm" data-act="contacts">Try again</button></div>` : ''}
      ${list.length ? `<div class="tscroll" style="margin:0"><table class="ctable home"><thead><tr><th>No. of Absences</th><th>Surname</th><th>First Name</th><th>Address</th><th>Parent's Contact</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div class="tempty">No one is listed now. An achiever is listed after 3 absences in a row (Excused or Absent), or when their attendance is below 50%.</div>'}
      <div class="cdt-note">${ic('info')}This list is kept in Pocket Lessons only, as BWSM's own sheet: AHA's ${esc(RAW.program)} file has no such tab, so the export does not include it. The addresses and numbers come from the family records, only for the people who may open this tracker.</div></section></div>`;
  }

  // A rate with a short bar, in AHA's colours: green from 75%, yellow from 50%, red below.
  function rateBar(v) {
    const cls = v >= 75 ? 'g' : v >= 50 ? 'y' : 'r';
    return `<span class="rate"><span class="${rateCls(v)}">${pct2(v)}</span><span class="rbar" aria-hidden="true"><i class="${cls}" style="width:${Math.max(0, Math.min(100, v)).toFixed(1)}%"></i></span></span>`;
  }

  // ------------------------------------------------------------------ CDT (Class Disruption Tracker)
  // AHA's CDT columns: Center (the tracker's, in the heading), Date, Teacher, Section, Schedule, Reason, Make-up Class, Status.
  function renderCdt() {
    const when = (iso) => (isIso(iso) ? `${dayName(iso)}, ${long(iso)}` : esc(iso || ''));
    // AHA's two statuses; anything else already in the list (like "None") is shown as it is, in grey.
    const status = (v) => (v === 'Done' ? `<span class="pill pill-good">${ic('check')}Done</span>` : v === 'For Scheduling' ? `<span class="pill pill-sun">${esc(v)}</span>`
      : v ? `<span class="pill pill-grey">${esc(v)}</span>` : '<span class="c-faint">—</span>');
    const rows = S.cdt.map((c, i) => [c, i]).sort((a, b) => a[0].date.localeCompare(b[0].date)).map(([c, i]) => `<tr class="cdtrow" data-cdt="${i}" title="Click to edit or delete">
      <td><b>${when(c.date)}</b></td><td>${esc(c.section)}<span class="sub">${esc(c.teacher || '—')}</span></td><td>${esc(c.sched)}</td><td>${esc(c.reason)}</td>
      <td>${c.makeup ? when(c.makeup) : '<span class="c-faint">Not set yet</span>'}</td><td>${status(c.status)}</td><td class="act"><button class="btn sm" data-cdt="${i}">${ic('pen')}Edit</button></td></tr>`).join('');
    const made = S.cdt.filter((c) => c.status === 'Done').length, later = S.cdt.filter((c) => c.status === 'For Scheduling').length;
    return `<div class="page"><section class="card cdt">
      <div class="cdt-head"><div><h2>Class disruptions (CDT)</h2><p>Classes that did not happen, and their make-up classes · ${esc(RAW.center)} · ${esc(RAW.program)}</p></div>
        <div class="right"><button class="btn sm primary" data-act="cancel">${ic('calx')}Cancel a class</button></div></div>
      <div class="cdt-sum"><span class="pill pill-grey">${S.cdt.length} cancelled</span>${made ? `<span class="pill pill-good">${made} made up</span>` : ''}${later ? `<span class="pill pill-sun">${later} for scheduling</span>` : ''}</div>
      ${S.cdt.length ? `<div class="tscroll" style="margin:0"><table class="ctable"><thead><tr><th>Date</th><th>Section · Teacher</th><th>Schedule</th><th>Reason</th><th>Make-up Class</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div class="tempty">No class has been cancelled yet.</div>'}
      <div class="cdt-note">${ic('info')}A cancelled class never counts in anyone's attendance. It shows as a hatched "No class" column in the class's sheet. Click an entry to edit or delete it.</div></section></div>`;
  }

  // ------------------------------------------------------------------ change history
  const whenText = (at) => { const d = new Date(at); return isNaN(d) ? '' : `${MON[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`; };
  function renderHistory() {
    const list = S.history.slice(0, 400);
    const rows = list.map((h) => `<tr><td class="when">${esc(whenText(h.at))}</td><td>${esc(h.by)}</td><td>${esc(h.cls || '—')}</td><td class="wrap">${esc(h.what)}</td></tr>`).join('');
    return `<div class="page"><section class="card cdt">
      <div class="cdt-head"><div><h2>Change history</h2><p>Every change made in Pocket Lessons: who made it, when, and what changed. Newest first.${S.history.length > 400 ? ' Showing the latest 400.' : ''}</p></div></div>
      ${list.length ? `<div class="tscroll" style="margin:0"><table class="ctable"><thead><tr><th>When</th><th>Who</th><th>Class</th><th>What changed</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div class="tempty">No changes yet. Marks, names, achievers, class details, levels, anecdotes and the CDT list are listed here as soon as they change.</div>'}</section></div>`;
  }

  // ------------------------------------------------------------------ page
  let SEL = null;
  function tellParent() {
    if (DS !== 'server') return;
    parent.postMessage({
      type: 'meta', markLabel: $('#markLbl').textContent, markDisabled: $('#markBtn').disabled,
      canUndo: UNDO.length > 0, canRedo: REDO.length > 0, undoLabel: UNDO.at(-1)?.what || '', redoLabel: REDO.at(-1)?.what || '',
      achievers: Object.values(S.secs).reduce((a, s) => a + enrolledNow(s), 0), classes: Object.keys(S.secs).length,
    }, location.origin);
  }
  // AHA's workbook tabs, in AHA's order, on top: the summary, the CDT, the classes, then the change history.
  const tabBtn = (k, long, short, n, icon) => `<button class="tab${S.tab === k ? ' on' : ''}" data-tab="${esc(k)}" role="tab" aria-selected="${S.tab === k}">${icon ? ic(icon) : ''}`
    + `<span class="long">${esc(long)}</span><span class="short">${esc(short)}</span>${n != null ? `<span class="n">${n}</span>` : ''}</button>`;
  function renderTabs() {
    const secs = Object.keys(S.secs).map((k) => tabBtn(k, S.secs[k].name, S.secs[k].name, enrolledNow(S.secs[k]))).join('');
    const undoTools = EMBED ? '' : `<button class="tool" data-act="undo" ${UNDO.length ? '' : 'disabled'} title="Undo (Ctrl+Z)" aria-label="Undo">${ic('undo')}</button>`
      + `<button class="tool" data-act="redo" ${REDO.length ? '' : 'disabled'} title="Redo (Ctrl+Y)" aria-label="Redo">${ic('redo')}</button>`;
    const fin = (KIND === 'alpabasa' ? tabBtn('fin', 'Finishers', 'Finishers', finishers().length, 'up')
      : MEAL ? tabBtn('abs', 'Monthly absentees', 'Absentees', S.abs.filter((a) => a.month === monthOf(TODAY)).length || null, 'cal') : '')
      + (MEAL ? '' : tabBtn('home', 'For Home Visitation', 'Home visits', homeList().length || null, 'home'));
    $('#tabs').innerHTML = `<div class="tabs" role="tablist">${tabBtn('sum', 'Summary', 'Summary', null, 'chart')}${tabBtn('cdt', 'Class disruptions (CDT)', 'CDT', S.cdt.length, 'calx')}${fin}</div>`
      + `<span class="tab-sep"></span><div class="tabs" role="tablist">${secs}</div><span class="tab-sep"></span><div class="tabs" role="tablist">${tabBtn('hist', 'Change history', 'History', null, 'hist')}</div>`
      + `<div class="tools">${undoTools}<button class="tool" data-act="keys" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">${ic('keys')}</button></div>`;
  }
  // The class's own heading above its sheet: name, schedule, teacher, today's progress and the sheet's controls.
  function sheetHead(s, todayOpen) {
    const n = enrolledNow(s), outs = outText(s.rows), att = S.part !== 'lev', small = compact();
    const meta = [schedText(s), teacherText(s.teacher), `${n} ${n === 1 ? WHO : WHOS}${outs ? ` · ${outs}` : ''}`, s.order === 'own' ? 'the class\'s own order' : 'listed A–Z'].filter(Boolean).map(esc).join('<span class="dot"></span>');
    const left = todayOpen ? toMark(s) - marked(s) : 0, blank = blankPast(s);
    const status = todayOpen
      ? (left ? `<span class="pill pill-teal">${ic('mark')}Today · ${marked(s)} of ${toMark(s)} marked</span>` : `<span class="pill pill-good">${ic('check')}Today · all ${toMark(s)} marked</span>`)
      : `<span class="pill pill-grey">${s.today >= 0 ? 'Today: no class (CDT)' : `No class today${s.meta.label ? ` · ${esc(s.meta.label)}` : ''}`}</span>`;
    const fill = todayOpen && left && att && !small ? `<button class="btn sm" data-act="fill" title="Fill the rest with P (F)">${ic('check')}Fill the rest with P</button>` : '';
    const gap = blank.length && att ? `<button class="pill pill-sun" data-go="blank" title="Class days with a date but no marks yet: click to go to the first one">${ic('warn')}${blank.length} earlier session${blank.length > 1 ? 's' : ''} not marked</button>` : '';
    const sw = small ? '<span class="seg"><button data-act="list" aria-pressed="false">Today\'s list</button><button class="on" data-act="sheet" aria-pressed="true">Sheet</button></span>' : '';
    const part = `<span class="seg" role="group" aria-label="Sheet view"><button class="${att ? 'on' : ''}" data-part="att" aria-pressed="${att}">Attendance</button>`
      + `<button class="${att ? '' : 'on'}" data-part="lev" aria-pressed="${!att}" title="${PART2[0]} (L)">${small ? PART2[1] : PART2[0]}</button></span>`;
    const months = [...new Set(s.dates.map((d) => ymd(d)[1]))];
    const go = att && s.dates.length ? `<label class="select" title="Go to a month, or to today (T)">${ic('cal')}<select id="goSel" aria-label="Go to"><option value="">Go to…</option>`
      + `${s.today >= 0 ? '<option value="today">Today</option>' : ''}${months.map((m) => `<option value="m${m}">${MON[m - 1]}</option>`).join('')}`
      + `${blank.length ? '<option value="blank">First session not marked</option>' : ''}</select>${ic('down')}</label>` : '';
    const az = s.order === 'own' ? `<button class="btn sm" data-act="az" title="Put the list back in A–Z order">${ic('az')}Sort A–Z</button>` : '';
    return `<div class="sh-l"><div class="sh-title">${esc(s.name)}</div><div class="sh-meta">${meta}</div></div>
      <div class="sh-r">${sw}${status}${fill}${gap}${part}${go}${az}<button class="btn sm" data-act="class" title="Class name, teacher and class days" aria-label="Class details">${ic('sliders')}<span class="lbl">Class details</span></button></div>`;
  }
  // The key under the sheet: what the marks and colours mean, and how to type.
  function legendHtml() {
    if (S.part === 'lev' && KIND === 'arts') return '<span class="it"><span class="sw calc"></span>Fills itself in, as AHA\'s file: each group\'s total ÷ its questions × its weight</span>'
      + '<span class="r"><span class="it">Click a score, or type a number · <kbd>Enter</kbd> goes down · <kbd>Delete</kbd> clears</span></span>';
    if (S.part === 'lev' && KIND === 'computer') return '<span class="it"><span class="sw calc"></span>Fills itself in, as AHA\'s file: Grand total of D1–D3 ÷ 12, Variance = Endline − Baseline</span>'
      + '<span class="r"><span class="it">Click a score, or type <kbd>1</kbd>–<kbd>4</kbd> · <kbd>Delete</kbd> clears</span></span>';
    if (S.part === 'lev' && MEAL) return `<span class="it"><span class="sw calc"></span>Fills itself in</span><span class="r"><span class="it">Click a cell to type in it · <kbd>F2</kbd> edits the selected one · “Add a column” for an assessment AHA adds</span></span>`;
    if (S.part === 'lev' && !HAS_LEVELS) return '<span class="it"><span class="sw calc"></span>Fills itself in</span><span class="r"><span class="it">Click an anecdote to write it · <kbd>F2</kbd> edits the selected one</span></span>';
    if (S.part === 'lev') {
      return `<span class="it"><span class="pg up">${ic('up')}+1</span>Moved up a level</span><span class="it"><span class="pg kept">${ic('right')}0</span>Retained</span>`
        + `<span class="it"><span class="pg down">${ic('dn')}−1</span>Moved down</span><span class="it"><span class="lv none">—</span>No Assessment</span><span class="it"><span class="sw calc"></span>Fills itself in</span>`
        + `<span class="r"><span class="it">Click a level, or type <kbd>1</kbd>–<kbd>${LEVELS.length}</kbd> · <kbd>0</kbd> No Assessment${OUT_LEVELS.length ? ' · <kbd>D</kbd> Dropped' : ''} · <kbd>W</kbd> Withdrawn</span></span>`;
    }
    return '<span class="it"><b class="m P">P</b>Present</span><span class="it"><b class="m E">E</b>Excused</span><span class="it"><b class="m A">A</b>Absent</span>'
      + '<span class="it"><span class="ndot"></span>Has a reason or note</span><span class="it"><span class="sw nr"></span>Not marked yet</span>'
      + '<span class="it"><span class="sw hatch"></span>No class (in the CDT)</span><span class="it"><span class="sw calc"></span>Fills itself in</span>'
      + `<span class="it">${ic('grip', 'gi')}Drag to reorder</span>`
      + '<span class="r"><span class="it">Type <kbd>P</kbd> <kbd>E</kbd> <kbd>A</kbd> · <kbd>Enter</kbd> goes down · <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes</span></span>';
  }
  function render(keepScroll = true) {
    hideFloating();
    const body = $('#body'), sx = body.scrollLeft, sy = body.scrollTop;
    const s = isSection() ? sec() : null;
    $('#crumb').innerHTML = `Trackers › ${esc(RAW.program)} › <b>${s ? esc(s.name) : { sum: 'Summary', cdt: 'CDT', fin: 'Finishers', abs: 'Monthly absentees', home: 'For Home Visitation', hist: 'Change history' }[S.tab] || ''}</b>`;
    const listMode = !!s && compact() && S.view === 'list', sheetMode = !!s && !listMode;
    const todayOpen = !!s && s.today >= 0 && !cancelledOn(s, s.today);
    $('#markBtn').disabled = !todayOpen;
    $('#markLbl').textContent = todayOpen ? `Mark today · Session ${s.today + 1}` : s && s.today >= 0 ? 'Today: no class (CDT)' : s ? 'No class today' : 'Mark today';
    renderTabs();
    $('#sheet').classList.toggle('bare', !sheetMode);
    $('#bar').hidden = !sheetMode;
    $('#legend').hidden = !sheetMode;
    $('#bar').innerHTML = sheetMode ? sheetHead(s, todayOpen) : '';
    $('#legend').innerHTML = sheetMode ? legendHtml() : '';
    body.innerHTML = s ? (listMode ? renderList() : S.part === 'lev' ? renderLev(s) : renderAtt(s)) : S.tab === 'sum' ? renderSummary() : S.tab === 'hist' ? renderHistory() : S.tab === 'fin' && KIND === 'alpabasa' ? renderFinishers() : S.tab === 'abs' && MEAL ? renderAbsentees() : S.tab === 'home' && !MEAL ? renderHome() : renderCdt();
    // A selected cell scrolls clear of the frozen names, the pinned totals and the sticky headings.
    body.style.scrollPadding = !sheetMode ? '' : S.part === 'lev' ? `72px 0 32px ${frozenW()}px` : `72px ${compact() ? 0 : RW[0] + RW[1]}px 88px ${frozenW()}px`;
    if (keepScroll) { body.scrollLeft = sx; body.scrollTop = sy; }
    tellParent();
  }
  /** Scroll the sheet so a date column sits just right of the frozen names. */
  function scrollToCol(target) {
    if (target) $('#body').scrollLeft = target.offsetLeft - frozenW();
  }
  // Open a class at today's end of the sheet (today is always the last date column). Inside the portal the frame can
  // still be hidden for a moment (no size yet): then it scrolls as soon as it shows.
  let pendingToday = false;
  function toToday() {
    const b = $('#body');
    if (!isSection() || S.part === 'lev' || (compact() && S.view === 'list')) return;
    if (!b.clientWidth) { pendingToday = true; return; }
    // On a phone the whole-year columns scroll with the days: today's column goes to the right edge instead.
    const last = compact() ? [...b.querySelectorAll('th.d')].at(-1) : null;
    b.scrollLeft = last ? last.offsetLeft + last.offsetWidth - b.clientWidth + 6 : b.scrollWidth;
  }
  function openSection(k) {
    S.tab = k; SEL = null; save(); render(false);
    $('#body').scrollTop = 0;
    if (S.part === 'lev') $('#body').scrollLeft = 0; else toToday();
  }
  function setPart(p) {
    if (!isSection() || S.part === p) return;
    S.part = p;
    if (SEL && (p === 'lev' ? SEL.k != null : fieldsNow().includes(SEL.f))) SEL = null;
    const b = $('#body'), y = b.scrollTop;
    save(); render(false);
    b.scrollTop = y;
    if (p === 'att') toToday(); else b.scrollLeft = 0;
  }
  function goTo(v) {
    const s = sec();
    if (!s) return;
    if (S.part !== 'att') setPart('att');
    if (v === 'today') { toToday(); return; }
    if (v === 'blank') {
      const k = blankPast(s)[0];
      if (k == null) return;
      SEL = { r: SEL ? SEL.r : 0, k }; render();
      scrollToCol($(`#body th.d[data-k="${k}"]`));
      return;
    }
    const m = +v.slice(1), k = s.dates.findIndex((d) => ymd(d)[1] === m);
    if (k >= 0) scrollToCol($(`#body th.d[data-k="${k}"]`));
  }

  // ------------------------------------------------------------------ floating pieces
  let floating = [];
  function hideFloating() { floating.forEach((el) => el.remove()); floating = []; hideNote(); modal(false); }
  // While a centred pop-up (or the phone's bottom sheet) is open, the portal dims its top bar too.
  let modalOn = false;
  function modal(on) {
    if (on === modalOn) return;
    modalOn = on;
    if (DS === 'server') parent.postMessage({ type: 'modal', open: on }, location.origin);
  }
  function place(el, cell, prefer = 'right') {
    const a = cell.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    let left = prefer === 'right' ? a.right + 6 : a.left - w - 6;
    if (left + w > vw - 8) left = a.left - w - 6;
    if (left < 8) left = Math.min(vw - w - 8, a.right + 6);
    if (left < 8) left = 8;
    let top = prefer === 'below' ? a.bottom + 4 : a.top - 4;
    if (prefer === 'below') left = Math.min(Math.max(8, a.left), vw - w - 8);
    if (top + h > vh - 8) top = Math.max(8, vh - h - 8);
    el.style.left = `${left}px`; el.style.top = `${top}px`;
  }
  let noteEl = null;
  function showNote(cell, text) {
    hideNote();
    const lines = text.split('\n');
    noteEl = document.createElement('div');
    noteEl.className = 'notebox';
    noteEl.innerHTML = `<b>${esc(lines[0])}</b>${lines.slice(1, -1).map(esc).join('<br>')}${lines.length > 1 ? `<div class="by">${esc(lines[lines.length - 1])}</div>` : ''}`;
    document.body.appendChild(noteEl);
    place(noteEl, cell, 'left');
  }
  function hideNote() { if (noteEl) { noteEl.remove(); noteEl = null; } }
  let toastT = null;
  function toast(msg, withUndo = false) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.innerHTML = `<span>${esc(msg)}</span>${withUndo && UNDO.length ? '<button class="u" data-act="undo">Undo</button>' : ''}<button class="tx" data-act="toastx" aria-label="Close">${ic('x')}</button>`;
    t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, withUndo ? 6500 : 3800);
  }
  const cellOf = (i, k) => $(`#body td.mk[data-r="${i}"][data-k="${k}"]`);
  const noteTime = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  function openDialog(html, cls = '') {
    hideFloating();
    const sc = document.createElement('div'); sc.className = 'scrim';
    const d = document.createElement('div'); d.className = `dialog ${cls}`;
    d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<button class="x" data-x="close" aria-label="Close" title="Close (Esc)">${ic('x')}</button>${html}`;
    document.body.append(sc, d); floating.push(sc, d);
    modal(true);
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideFloating(); });
    setTimeout(() => d.querySelector('input.field:not([type=date]), select')?.focus(), 0);
    return d;
  }
  const dlgErr = (d, text) => { const e = d.querySelector('.err'); e.textContent = text; e.hidden = false; };
  function confirmBox(title, text, ok) {
    return new Promise((resolve) => {
      const d = openDialog(`<h2>${esc(title)}</h2><div class="sub">${esc(text)}</div><div class="ft"><button class="btn ghost" data-x="no">Keep it</button><button class="btn primary danger" data-x="yes">${esc(ok)}</button></div>`, 'small');
      d.addEventListener('click', (e) => { const x = e.target.closest('[data-x]'); if (!x) return; hideFloating(); resolve(x.dataset.x === 'yes'); });
    });
  }

  // ------------------------------------------------------------------ marks and reasons
  function markMenu(cell, i, k) {
    hideFloating();
    const s = sec(), r = s.rows[i], cur = r.marks[k], d = s.dates[k];
    const m = document.createElement('div');
    m.className = 'menu';
    m.setAttribute('role', 'menu');
    m.innerHTML = `<div class="mh"><b>${esc(fullName(r))}</b><span>Session ${k + 1} · ${dayName(d)}, ${short(d)}</span></div>`
      + [['P', 'Present'], ['E', 'Excused'], ['A', 'Absent']].map(([x, t]) => `<button class="mi${cur === x ? ' on' : ''}" data-m="${x}" role="menuitem"><b class="m ${x}">${x}</b><span class="tx">${t}</span><kbd>${x}</kbd></button>`).join('')
      + (cur !== '.' ? `<div class="sep"></div><button class="mi mute" data-m="." role="menuitem">${ic('x')}<span class="tx">Clear the mark</span><kbd>Del</kbd></button>` : '');
    document.body.appendChild(m); floating.push(m);
    place(m, cell, 'right');
    m.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { hideFloating(); choose(i, k, b.dataset.m); } });
  }
  function choose(i, k, m) {
    const s = sec(), r = s.rows[i];
    if (m === 'E' || m === 'A') { reasonPop(i, k, m); return; }
    const old = r.marks[k];
    if (old === m) { if (m === 'P') moveSel(1, 0); return; }
    change(`${fullName(r)} · ${short(s.dates[k])} · ${m === '.' ? `${old} cleared` : m}`, s.name, () => { setMark(s, i, k, m); delete r.notes[k]; }, { log: () => logMark(s, r, k, old, m) });
    if (m === 'P') moveSel(1, 0);
  }
  function fillRest(s, k) {
    const idx = s.rows.map((_, i) => i).filter((i) => inClass(s.rows[i], s.dates[k]) && s.rows[i].marks[k] === '.');
    if (!idx.length) { toast('Everyone in the class is marked for this day.'); return; }
    const d = s.dates[k];
    change(`Filled ${idx.length} with P on ${short(d)}`, s.name, () => { idx.forEach((i) => setMark(s, i, k, 'P')); },
      { log: `Fill the rest with P: ${idx.length} achiever${idx.length > 1 ? 's' : ''} marked P on ${dayName(d)}, ${short(d)} (session ${k + 1})` });
    toast(`${idx.length} marked P on ${short(d)}.`, true);
  }
  // Reason for an E or A: required, saved as the cell note (AHA Guide, item 5)
  function reasonPop(i, k, m) {
    hideFloating();
    const s = sec(), r = s.rows[i], old = r.notes[k] ? r.notes[k].split('\n') : [];
    const oldReason = old[0] && old[0].includes(' · ') ? old[0].split(' · ')[1] : '';
    let reason = oldReason;
    // An earlier reason that is not on AHA's list stays as its own chip, so saving keeps it.
    const reasons = oldReason && !REASONS.includes(oldReason) ? [...REASONS, oldReason] : REASONS;
    const after = streakIf(s, i, k, m), d = s.dates[k], small = compact();
    const p = document.createElement('div');
    p.className = 'pop';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', `Why is ${r.first} ${m === 'A' ? 'absent' : 'excused'}?`);
    p.innerHTML = `<div class="grab"></div><div class="pop-h"><b class="m ${m} big">${m}</b><div><h3>Why is ${esc(r.first)} ${m === 'A' ? 'absent' : 'excused'}?</h3>
        <div class="lead">${esc(fullName(r))} · No. ${i + 1} · Session ${k + 1}, ${dayName(d)} ${short(d)}</div></div><button class="x" data-x="cancel" aria-label="Cancel" title="Cancel (Esc)">${ic('x')}</button></div>
      <div class="chips" role="group" aria-label="Reason">${reasons.map((x) => `<button class="${x === reason ? 'on' : ''}" data-reason="${esc(x)}" aria-pressed="${x === reason}">${esc(x)}</button>`).join('')}</div>
      <label class="flabel">Note <span class="opt">(optional)</span><input class="field" id="rNote" value="${esc(old.length > 2 ? old.slice(1, -1).join(' ') : '')}" maxlength="200" placeholder="Who told you, and anything to follow up"></label>
      ${after >= 3 ? `<div class="flag">${ic('warn')}<div><b>Follow up with the family.</b> This is ${esc(r.first)}'s ${ord(after)} absence in a row (Excused or Absent)${MEAL ? '' : ', so they are on the For Home Visitation list'}.</div></div>` : ''}
      <div class="err" id="rErr" hidden>Pick a reason first. The Guide asks for one on every E and A.</div>
      <div class="acts"><button class="btn sm primary" data-x="save">Save reason</button><button class="btn sm" data-x="cancel">Cancel</button><span class="hint"><kbd>Enter</kbd> saves · <kbd>Esc</kbd> cancels</span></div>`;
    if (small) { const sc = document.createElement('div'); sc.className = 'scrim'; document.body.appendChild(sc); floating.push(sc); modal(true); }
    document.body.appendChild(p); floating.push(p);
    const cell = cellOf(i, k) || $(`#body [data-pea][data-r="${i}"]`);
    if (cell && !small) place(p, cell, 'left');
    const pick = (c) => {
      reason = c.dataset.reason;
      p.querySelectorAll('[data-reason]').forEach((b) => { b.classList.toggle('on', b === c); b.setAttribute('aria-pressed', String(b === c)); });
      $('#rErr').hidden = true;
    };
    p.addEventListener('click', (e) => {
      const c = e.target.closest('[data-reason]');
      if (c) { pick(c); return; }
      const x = e.target.closest('[data-x]');
      if (x?.dataset.x === 'cancel') { hideFloating(); return; }
      if (x?.dataset.x === 'save') saveReason();
    });
    p.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { hideFloating(); return; }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const c = e.target.closest?.('[data-reason]'), x = e.target.closest?.('[data-x="cancel"]');
      if (c) pick(c); else if (x) hideFloating(); else saveReason();
    });
    if (!small) setTimeout(() => $('#rNote')?.focus(), 0); // on a phone the keyboard would cover the reasons
    function saveReason() {
      if (!reason) { $('#rErr').hidden = false; return; }
      const note = $('#rNote').value.trim(), was = r.marks[k];
      const text = [`${m === 'A' ? 'Absent' : 'Excused'} · ${reason}`, ...(note ? [note.endsWith('.') ? note : `${note}.`] : []), `Marked by ${ME} (Pocket Lessons), ${short(s.dates[k])}, ${noteTime()}.`].join('\n');
      change(`${fullName(r)} · ${short(s.dates[k])} · ${m} (${reason})`, s.name, () => { setMark(s, i, k, m); r.notes[k] = text; },
        { log: () => (was === m ? log(`${fullName(r)}: reason for ${short(s.dates[k])} changed (${reason})`, s.name) : logMark(s, r, k, was, m, reason)) });
      moveSel(1, 0);
      toast(`Marked ${fullName(r)} ${m === 'A' ? 'absent' : 'excused'} · ${reason}`, true);
    }
  }
  function streakIf(s, i, k, m) {
    const r = s.rows[i], marks = r.marks.slice(0, k) + m + r.marks.slice(k + 1);
    let n = 0;
    for (let j = k; j >= 0; j--) {
      const st = colState(s, j);
      if (j !== k && (st === 'cancelled' || st === 'blank' || !inClass(r, s.dates[j]))) continue;
      if (marks[j] === 'A' || marks[j] === 'E') n++; else break;
    }
    return n;
  }

  // ------------------------------------------------------------------ the order of the list (Plan 14, step 4)
  // A row is moved by dragging its handle, with Alt+↑ and Alt+↓, or from its details. The class then keeps its own order,
  // also in AHA's file, until "Sort A–Z".
  function moveRow(from, to) {
    const s = sec(), r = s?.rows[from];
    if (!r) return;
    to = Math.max(0, Math.min(s.rows.length - 1, to));
    if (to === from) return;
    const own = s.order === 'own', name = fullName(r), what = `Moved ${name} to No. ${to + 1}`;
    change(what, s.name, () => { s.rows.splice(from, 1); s.rows.splice(to, 0, r); s.order = 'own'; }, {
      // One line for a child moved step by step.
      log: () => {
        const h = S.history[0];
        if (h && h.kind === 'move' && h.by === ME && h.cls === s.name && h.what.startsWith(`Moved ${name} to `) && Date.now() - Date.parse(h.at) < 60e3) { h.what = what; h.at = new Date().toISOString(); }
        else log(what, s.name, { kind: 'move' });
      },
    });
    toast(own ? `${name} is now No. ${to + 1}.` : `${name} is now No. ${to + 1}. This class keeps its own order; “Sort A–Z” brings the alphabet back.`, true);
  }
  function sortAz() {
    const s = sec();
    if (!s || s.order !== 'own') return;
    change('Sorted A–Z', s.name, () => { delete s.order; });
    toast('Sorted A–Z. New names go to their place by themselves.', true);
  }
  let DRAG = null;
  function startDrag(g, e) {
    const s = sec(), from = +g.dataset.grip, body = $('#body');
    const trs = [...body.querySelectorAll('table.grid tbody tr')].slice(0, s.rows.length);
    if (!trs[from] || trs.length < 2) return;
    hideFloating();
    const tag = document.createElement('div'), line = document.createElement('div');
    tag.className = 'dragtag'; line.className = 'dropline';
    document.body.append(line, tag);
    trs[from].classList.add('moving');
    document.documentElement.classList.add('dragging');
    DRAG = { from, to: from, trs, tag, line, name: fullName(s.rows[from]), x: e.clientX, y: e.clientY, raf: 0 };
    try { g.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
    dragTo();
    // Near the top or bottom edge the list scrolls by itself.
    const step = () => {
      if (!DRAG) return;
      const b = body.getBoundingClientRect(), top = b.top + 72, bottom = b.bottom - 88, v = DRAG.y < top + 18 ? -9 : DRAG.y > bottom - 18 ? 9 : 0;
      if (v) { body.scrollTop += v; dragTo(); }
      DRAG.raf = requestAnimationFrame(step);
    };
    DRAG.raf = requestAnimationFrame(step);
  }
  function dragTo() {
    const D = DRAG, rects = D.trs.map((t) => t.getBoundingClientRect());
    let gap = rects.findIndex((r) => D.y < r.top + r.height / 2);
    if (gap < 0) gap = rects.length;
    D.to = gap > D.from ? gap - 1 : gap;
    const b = $('#body').getBoundingClientRect(), y = gap < rects.length ? rects[gap].top : rects.at(-1).bottom;
    D.line.style.cssText = `left:${b.left}px;width:${$('#body').clientWidth}px;top:${Math.max(b.top + 70, Math.min(b.bottom - 2, y)) - 1}px`;
    D.line.hidden = D.to === D.from;
    D.tag.innerHTML = `<b>${esc(D.name)}</b><span>${D.to === D.from ? `No. ${D.from + 1}` : `No. ${D.from + 1} → No. ${D.to + 1}`}</span>`;
    D.tag.style.left = `${Math.min(D.x + 16, window.innerWidth - D.tag.offsetWidth - 8)}px`;
    D.tag.style.top = `${Math.min(D.y + 12, window.innerHeight - D.tag.offsetHeight - 8)}px`;
  }
  function endDrag(keep) {
    const D = DRAG;
    if (!D) return;
    DRAG = null;
    cancelAnimationFrame(D.raf);
    D.tag.remove(); D.line.remove();
    D.trs[D.from]?.classList.remove('moving');
    document.documentElement.classList.remove('dragging');
    if (keep) moveRow(D.from, D.to);
  }
  document.addEventListener('pointerdown', (e) => {
    const g = e.target.closest?.('[data-grip]');
    if (!g || e.button || DRAG || !isSection()) return;
    e.preventDefault();
    startDrag(g, e);
  });
  window.addEventListener('pointermove', (e) => { if (DRAG) { DRAG.x = e.clientX; DRAG.y = e.clientY; dragTo(); } });
  window.addEventListener('pointerup', () => endDrag(true));
  window.addEventListener('pointercancel', () => endDrag(false));

  // ------------------------------------------------------------------ levels, names and anecdotes
  function levelMenu(cell, i, f = 'ml') {
    hideFloating();
    const r = sec().rows[i];
    const m = document.createElement('div');
    m.className = 'menu';
    m.setAttribute('role', 'menu');
    const sub = [f !== 'bl' && rung(r.bl) >= 0 ? `Baseline: ${esc(lvName(r.bl))}` : '', `type 1 to ${LEVELS.length}`].filter(Boolean).join(' · ');
    const item = (l, n, key) => `<button class="mi${r[f] === l ? ' on' : ''}" data-l="${esc(l)}" role="menuitem"><span class="lv"><i style="background:${lvHex(n)}"></i></span><span class="tx">${lvHtml(l)}</span>`
      + `${f !== 'bl' && r.bl === l ? '<span class="tag">Baseline</span>' : ''}${key ? `<kbd>${n + 1}</kbd>` : ''}</button>`;
    // A Pagbasa tracker's Midline and Endline can be a Reading level: for a child who moved on to Reading (step 6). Open at
    // once when they have one, or when the round before ended on the last steps of Pagbasa.
    const more = LIT === 'Pagbasa' && f !== 'bl', last = Math.max(rung(r.bl), f === 'el' ? rung(r.ml) : -1);
    const open = more && (rung(r[f]) >= LEVELS.length || (rung(r[f]) < 0 && last >= LEVELS.indexOf('Short Story')));
    m.innerHTML = `<div class="mh"><b>${ROUND[f]} · ${esc(fullName(r))}</b><span>${sub}</span></div>`
      + LEVELS.map((l, n) => item(l, n, true)).join('')
      + (more ? `<button class="mi mute mmore" data-more="1" aria-expanded="${open}">${ic('down')}<span class="tx">Moved on to Reading</span></button><div class="mreads"${open ? '' : ' hidden'}>${LEVELS.map((l, n) => item(onReading(l), n, false)).join('')}</div>` : '')
      + `<div class="sep"></div><button class="mi mute${lvOf(r, f) === 'No Assessment' ? ' on' : ''}" data-l="No Assessment" role="menuitem"><span class="lv none"><i></i></span><span class="tx">No Assessment</span><kbd>0</kbd></button>`
      + (f !== 'bl' ? OUT_LEVELS.map((o) => `<button class="mi mute${r[f] === o ? ' on' : ''}" data-l="${o}" role="menuitem"><span class="lv drop"><i></i></span><span class="tx">${o}</span><kbd>${o[0]}</kbd></button>`).join('')
        + `<button class="mi mute${lvOf(r, f) === WD ? ' on' : ''}" data-l="${WD}" role="menuitem" title="Opens their details, for the day and the reason"><span class="lv drop"><i></i></span><span class="tx">${WD}${outOf(r) === 'withdrawn' ? '' : '…'}</span><kbd>W</kbd></button>` : '')
      // In the portal (14 Dec): assess the achiever with AHA's own tool on the Assessments page; the level given there
      // comes back into this cell.
      + (ASSESS && !r.left && r[f] !== 'Dropped' ? `<div class="sep"></div><button class="mi" data-assess="1" role="menuitem">${ic('clip')}<span class="tx">${ASSESS}…</span></button>` : '');
    document.body.appendChild(m); floating.push(m);
    place(m, cell, 'right');
    m.addEventListener('click', (e) => {
      const mr = e.target.closest('[data-more]');
      if (mr) {
        const box = m.querySelector('.mreads');
        box.hidden = !box.hidden;
        mr.setAttribute('aria-expanded', String(!box.hidden));
        place(m, cell, 'right');
        return;
      }
      if (e.target.closest('[data-assess]')) {
        hideFloating();
        parent.postMessage({ type: 'assess', section: S.tab, row: i, round: f, sur: r.sur, first: r.first }, location.origin);
        return;
      }
      const b = e.target.closest('[data-l]');
      if (!b) return;
      hideFloating();
      setLevel(i, f, b.dataset.l);
    });
  }
  /** The level menu's way to AHA's own assessment for the program, in the portal only (its Assessments page). */
  const ASSESS = DS !== 'server' ? '' : KIND === 'alpabasa' ? 'Assess with AHA’s Alpabasa test' : KIND !== 'tarl' ? '' : /numeracy/i.test(PROG) ? 'Assess with AHA’s Numeracy cards' : 'Assess with AHA’s Literacy cards';
  function setLevel(i, f, v) {
    const s = sec(), r = s.rows[i], old = r[f];
    // Withdrawn goes with a day and a reason, so it is set in the achiever's details.
    if (v === WD) { achieverDialog(i, 'withdrawn'); return; }
    if (old === v) {
      if (lvOf(r, f) === WD) toast(`${r.first} is withdrawn from ${short(r.left)}, so the level says Withdrawn. To bring them back, click No. ${i + 1}.`);
      return;
    }
    change(`${fullName(r)}: ${ROUND[f]} ${old === 'No Assessment' ? '—' : lvName(old)} → ${lvName(v)}`, s.name, () => {
      r[f] = v;
      if (f === 'ml') { if (v === 'Dropped' && r.el === 'No Assessment') r.el = 'Dropped'; else if (v !== 'Dropped' && r.el === 'Dropped' && !r.left) r.el = 'No Assessment'; }
    });
    const p = f === 'bl' ? null : prog(r, f === 'ml' || KIND === 'alpabasa' ? 'bl' : 'ml', f);
    if (p && p[1] !== 'Not Applicable') toast(`${r.first}: ${ROUND[f]} ${lvName(v)} · ${p[0]} · ${p[1]}`, true);
    else toast(`${r.first}: ${ROUND[f]} ${lvName(v)}.`, true);
  }
  // Click a cell and type: names and anecdotes are corrected in place.
  function editText(cell, i, f) {
    hideFloating();
    const s = sec(), r = s.rows[i], isAs = f.startsWith('as:'), col = isAs ? S.acols[+f.slice(3)] : '';
    const max = isAs ? 80 : { anec: 120, rec: 200, sur: 80, first: 80, mi: 10, grp: 120 }[f];
    const cur = isAs ? (r.as && r.as[col]) || '' : r[f] || '';
    cell.innerHTML = `<input value="${esc(cur)}" maxlength="${max}" aria-label="${esc(isAs ? col : { anec: 'Anecdote', rec: 'Baseline recommendation', sur: 'Surname', first: 'First name', mi: 'Middle initial', grp: GROUP_LABEL }[f])}">`;
    const inp = cell.querySelector('input');
    inp.focus(); inp.select();
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      let v = inp.value.trim();
      if (f === 'mi') v = normMi(v);
      if (!keep || v === cur) { render(); return; }
      if (isAs) {
        change(`${fullName(r)}: ${col} ${cur || '—'} → ${v || '—'}`, s.name, () => { const a = { ...(r.as || {}) }; if (v) a[col] = v; else delete a[col]; r.as = a; });
        return;
      }
      if (f === 'grp') { change(`${fullName(r)}: ${GROUP_LABEL} ${cur || '—'} → ${v || '—'}`, s.name, () => { if (v) r.grp = v; else delete r.grp; }); return; }
      if ((f === 'sur' || f === 'first') && !v) { render(); toast('A name cannot be empty.'); return; }
      if (f === 'anec') { change(`${fullName(r)}: anecdote ${r.anec ? 'changed' : 'added'}`, s.name, () => { r.anec = v; }); return; }
      if (f === 'rec') { change(`${fullName(r)}: Baseline recommendation ${r.rec ? 'changed' : 'added'}`, s.name, () => { if (v) r.rec = v; else delete r.rec; }); return; }
      const before = fullName(r), after = fullName({ ...r, [f]: v });
      change(`Name changed: ${before} → ${after}`, s.name, () => { r[f] = v; });
      const now = s.rows.indexOf(r);
      if (now !== i && SEL) selCell(SEL)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      toast(`Name changed: ${after}${now === i ? '' : ` · now No. ${now + 1}`}`, true);
      void tellName(r);
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
    inp.addEventListener('blur', () => finish(true));
  }
  // The columns the selection moves over, left to right: the name cells (as the layout shows them), then the class
  // days (Attendance) or the three levels and the anecdote (Levels & anecdotes).
  const scF = (from, n) => Array.from({ length: n }, (_, q) => `sc:${from + q}`);
  const FIELDS0 = HAS_LEVELS ? [...ROUNDS, 'anec'] : KIND === 'arts' ? ['anec', ...scF(0, 23), 'rec'] : KIND === 'computer' ? [...scF(0, 10), 'anec'] : ['anec'];
  // The parents' groups: the group, each assessment column (they can be added), the anecdote.
  const fieldsNow = () => (MEAL ? ['grp', ...S.acols.map((_, j) => `as:${j}`), 'anec'] : FIELDS0);
  const isSc = (f) => typeof f === 'string' && f.startsWith('sc:');
  function selCols(s) {
    const names = ['sur', 'first', 'mi'].filter((f) => $(`#body td.ed[data-r="0"][data-f="${f}"]`)).map((f) => ({ f }));
    return [...names, ...(S.part === 'lev' ? fieldsNow().map((f) => ({ f })) : s.dates.map((_, k) => ({ k })))];
  }
  const selCell = (sel) => (sel.k != null ? cellOf(sel.r, sel.k) : $(`#body td.ed[data-r="${sel.r}"][data-f="${sel.f}"]`));
  function moveSel(dr, dk) {
    const s = sec();
    if (!SEL || !s) return;
    const cols = selCols(s);
    const at = cols.findIndex((c) => (SEL.k != null ? c.k === SEL.k : c.f === SEL.f));
    const i = Math.max(0, Math.min(s.rows.length - 1, SEL.r + dr));
    const c = cols[Math.max(0, Math.min(cols.length - 1, (at < 0 ? 0 : at) + dk))];
    SEL = c.k != null ? { r: i, k: c.k } : { r: i, f: c.f };
    render();
    selCell(SEL)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ------------------------------------------------------------------ the name check (Plan 14, step 13; AHA's point 16)
  // A typed name against AHA's Centralized Database and the children in Students: asked of the portal, which asks the
  // server. No answer (no signal) gives null, so nobody is stopped by it. Not for the parents' groups.
  const ASKS = new Map();
  let askNo = 0;
  if (DS === 'server') {
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'names') return;
      const tell = ASKS.get(e.data.no);
      ASKS.delete(e.data.no);
      if (tell) tell(e.data.found && Array.isArray(e.data.found.matches) ? e.data.found : null);
    });
  }
  const checkName = (n) => new Promise((resolve) => {
    if (DS !== 'server' || MEAL) { resolve(null); return; }
    const no = ++askNo;
    ASKS.set(no, resolve);
    setTimeout(() => { ASKS.delete(no); resolve(null); }, 6000);
    parent.postMessage({ type: 'names', no, name: n }, location.origin);
  });
  const nameId = (n) => [n.sur, n.first, n.mi].map(nameKey).join('|');
  /** Another row of this tracker with the name, the open class first. With another M.I. it is another child. */
  function onList(n, self) {
    if (MEAL || !n.sur || !n.first) return null;
    const mi = nameKey(n.mi), here = sec();
    for (const s of [here, ...Object.values(S.secs).filter((x) => x !== here)]) {
      const i = s.rows.findIndex((r) => r !== self && sameName(r, n.sur, n.first) && (!mi || !nameKey(r.mi) || nameKey(r.mi) === mi));
      if (i >= 0) return { here: s === here, text: `${s === here ? 'On this list' : `On the list of ${s.name}`} already: No. ${i + 1}, ${fullName(s.rows[i])}.` };
    }
    return null;
  }
  /** A name corrected in its cell: a line says what was found. */
  async function tellName(r) {
    const n = { sur: r.sur, first: r.first, mi: r.mi }, on = onList(n, r);
    if (on) { toast(on.text, true); return; }
    const a = r.lid ? null : await checkName(n), m = a?.matches[0], at = sec()?.rows.indexOf(r) ?? -1;
    if (!m || at < 0 || nameId(n) !== nameId(r)) return;
    toast(a.state === 'found' ? `${m.name}: ${m.about}.` : `${a.state === 'several' ? `${a.matches.length} children have this name` : `A similar name is there: ${m.name}`}. Click No. ${at + 1} to choose who this is.`, true);
  }
  /**
   * Under the name boxes of an achiever's pop-up: the same name on this tracker, and the children with the same or a
   * similar name to choose from. One child with exactly this name is chosen already.
   */
  function nameCheck(d, r) {
    const box = d.querySelector('.nck');
    const read = () => ({ sur: $('#aSur').value.trim(), first: $('#aFirst').value.trim(), mi: normMi($('#aMi').value.trim()) });
    let found = null, who = '', id = '', timer = 0, waiting = Promise.resolve();
    const draw = () => {
      const on = onList(read(), r), ask = found && found.matches.length;
      const title = !ask ? '' : found.state === 'found' ? 'There is a child with this name' : found.state === 'several' ? `${found.matches.length} children have this name. Who is this?` : 'A similar name is there. Who is this?';
      const choice = (v, name, about) => `<label><input type="radio" name="aWho" value="${esc(v)}"${who === v ? ' checked' : ''}><span><b>${esc(name)}</b><small>${esc(about)}</small></span></label>`;
      box.innerHTML = (on ? `<div class="on">${ic('warn')}<span>${esc(on.text)}</span></div>` : '')
        + (ask ? `<b class="t">${title}</b><div class="radios">${found.matches.map((m) => choice(m.id, m.name, m.about)).join('')}${choice('new', 'Another child', 'The name stays as typed')}</div>` : found ? '<b class="t">Not found: a new name</b>' : '')
        + (found ? `<small>${esc(found.text)}</small>` : '');
      box.hidden = !box.innerHTML;
      box.classList.toggle('ask', !!on || (!!ask && !who));
    };
    const look = () => {
      const n = read();
      if (nameId(n) === id) return;
      id = nameId(n); found = null; who = '';
      draw();
      clearTimeout(timer);
      if (!n.sur || !n.first || r?.lid) return;
      const mine = id;
      waiting = new Promise((done) => {
        timer = setTimeout(async () => {
          const a = await checkName(n);
          if (mine === id && d.isConnected) { found = a; who = a?.state === 'found' ? a.matches[0].id : ''; draw(); }
          done();
        }, 350);
      });
    };
    for (const f of ['#aSur', '#aFirst', '#aMi']) $(f).addEventListener('input', look);
    box.addEventListener('change', (e) => {
      who = e.target.value;
      const m = found.matches.find((x) => x.id === who);
      // The row takes the name as the Centralized Database has it.
      if (m && m.sur) { $('#aSur').value = m.sur; $('#aFirst').value = m.first; if (m.mi) $('#aMi').value = normMi(m.mi); }
      id = nameId(read());
      draw();
      box.querySelector(`input[value="${CSS.escape(who)}"]`)?.focus();
    });
    look();
    return {
      /** The child chosen; "new" for another child; '' when nothing was found. Waits for an answer on its way. */
      async answer() {
        await Promise.race([waiting, new Promise((t) => setTimeout(t, 3000))]);
        const ask = found && found.matches.length;
        return { who: ask ? who : '', open: !!ask && !who, child: ask ? found.matches.find((m) => m.id === who) || null : null };
      },
    };
  }

  // ------------------------------------------------------------------ an achiever: add, details, Dropped, remove
  function achieverDialog(i, want) {
    const s = sec(), isNew = i == null, r = isNew ? { sur: '', first: '', mi: '' } : s.rows[i];
    const all = fullDates(s), firstDay = all[0] || TODAY;
    const joinedDefault = isNew ? (firstDay < TODAY ? TODAY : '') : r.joined || '';
    const wasOut = !isNew && !!leftOf(r), st0 = want && !isNew ? want : wasOut ? outOf(r) : 'in';
    const isMoved = st0 === 'moved', mv = isNew || !CAN_MOVE ? [] : movesOf(s, r);
    const empty = !isNew && noRecords(s, r);
    const d = openDialog(`<h2>${isNew ? `Add ${MEAL ? 'a' : 'an'} ${WHO}` : `${MEAL ? 'Super Parent' : 'Achiever'} details`}</h2>
      <div class="sub">${esc(s.name)} · ${isNew ? `${s.order === 'own' ? `No. ${s.rows.length + 1}` : 'goes to its A–Z place'} · class days before they join stay empty and are not counted`
        : `<span class="place">No. ${i + 1} of ${s.rows.length}<button class="mv" data-x="mv-up" title="Move up in the list" aria-label="Move up in the list"${i ? '' : ' disabled'}>${ic('up')}</button>`
          + `<button class="mv" data-x="mv-dn" title="Move down in the list" aria-label="Move down in the list"${i < s.rows.length - 1 ? '' : ' disabled'}>${ic('dn')}</button></span>`}</div>
      <div class="row3"><label class="flabel">Surname<input class="field" id="aSur" value="${esc(r.sur)}" maxlength="80"></label>
        <label class="flabel">First Name<input class="field" id="aFirst" value="${esc(r.first)}" maxlength="80"></label>
        <label class="flabel">M.I.<input class="field" id="aMi" value="${esc(r.mi)}" maxlength="10"></label></div>
      <div class="nck" aria-live="polite" hidden></div>
      <label class="flabel">In the class from<input class="field" type="date" id="aJoin" value="${joinedDefault}"><span class="hint">Leave it empty if they were there from the first class (${long(firstDay)}).</span></label>
      ${isNew ? '' : `<span class="flabel">Status</span>
        <div class="radios">${(isMoved ? [['in', 'Back in this class'], ['moved', `Moved${r.why ? ` ${esc(r.why.replace(/^To /, 'to '))}` : ''}, from ${long(r.left)}`]] : [['in', 'In the class'], ...Object.entries(OUT)]).map(([v, t]) => `<label><input type="radio" name="aSt" value="${v}" ${st0 === v ? 'checked' : ''}> ${t}</label>`).join('')}</div>
        ${isMoved ? '<span class="hint">“Back in this class” keeps their place in the other program too. A move recorded by mistake is taken back under Moves.</span>' : `<div class="row2 aout"${st0 === 'in' ? ' hidden' : ''}><label class="flabel">From<input class="field" type="date" id="aLeft" value="${r.left || TODAY}"></label>
          <label class="flabel">Reason<input class="field" id="aWhy" value="${esc(r.why || '')}" maxlength="200" placeholder="e.g. The family moved away"></label></div>
        <span class="hint">Every past mark, level and note stays; class days from that day are not counted.${KIND === 'tarl' ? ' Dropped and Withdrawn also show as their Midline and Endline levels, when none was given.' : KIND === 'alpabasa' ? ' Withdrawn also shows as their Endline level, when none was given.' : ''} The export has them only where AHA's file has a choice for them.${empty ? '' : ' "Remove row" is only for a row added by mistake, before it has any records.'}</span>`}
        ${CAN_MOVE ? `<span class="flabel">Moves</span><div class="mvline"><span>${mv.length ? `${mv.length} recorded · last: ${esc(moveTo(mv[0]))}, ${short(mv[0].date)}` : LIT ? 'Up a level, or to another program' : 'To another program'}</span>
          ${mv.length ? '<button class="btn sm" data-x="moves">See the moves</button>' : ''}${wasOut ? '' : `<button class="btn sm" data-x="move">${ic('plus')}Record a move</button>`}</div>` : ''}`}
      <div class="err" hidden></div>
      <div class="ft">${isNew ? '' : `<button class="btn ghost danger-t" data-x="remove" ${empty ? '' : 'disabled'}>Remove row</button>`}<span class="sp"></span>
        <button class="btn ghost" data-x="close">Cancel</button><button class="btn primary" data-x="save">${isNew ? `Add ${WHO}` : 'Save'}</button></div>`);
    d.addEventListener('change', (e) => { const box = d.querySelector('.aout'); if (e.target.name === 'aSt' && box) box.hidden = e.target.value === 'in'; });
    if (want) setTimeout(() => $('#aWhy')?.focus(), 0);
    const names = nameCheck(d, isNew ? null : r);
    let twice = '';
    d.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]');
      if (!x || x.disabled) return;
      if (x.dataset.x === 'close') { hideFloating(); return; }
      if (x.dataset.x === 'mv-up' || x.dataset.x === 'mv-dn') {
        const to = i + (x.dataset.x === 'mv-up' ? -1 : 1);
        moveRow(i, to);
        achieverDialog(to);
        setTimeout(() => { const b = $(`.dialog [data-x="${x.dataset.x}"]`); (b && !b.disabled ? b : $('.dialog .mv:not(:disabled)'))?.focus(); }, 0);
        return;
      }
      if (x.dataset.x === 'move') { askMove(i); return; }
      if (x.dataset.x === 'moves') { movesDialog(i); return; }
      if (x.dataset.x === 'remove') {
        const nm = fullName(r);
        if (!await confirmBox(`Remove ${nm}?`, 'Only for a row added by mistake: the row goes, and the achievers below it move up one number. You can undo it.', 'Remove row')) return;
        change(`Removed ${nm}`, s.name, () => { s.rows.splice(i, 1); }, { log: `Removed ${nm} (No. ${i + 1}), a row added by mistake` });
        SEL = null;
        toast(`Removed ${nm}.`, true);
        return;
      }
      if (x.dataset.x !== 'save') return;
      const sur = $('#aSur').value.trim(), first = $('#aFirst').value.trim(), mi = normMi($('#aMi').value.trim()), joined = $('#aJoin').value || '';
      const st = isNew ? 'in' : d.querySelector('input[name="aSt"]:checked').value, out = st !== 'in', stays = st === 'moved';
      const left = stays ? r.left : out ? $('#aLeft').value || '' : '', why = stays ? r.why || '' : out ? $('#aWhy').value.trim() : '';
      if (!sur || !first) return dlgErr(d, 'Type the surname and the first name.');
      if (out && !left) return dlgErr(d, st === 'inactive' ? 'Pick the day they became inactive.' : 'Pick the day they left.');
      if (out && !stays && !why) return dlgErr(d, st === 'dropped' ? 'Write why they dropped.' : st === 'withdrawn' ? 'Write why they were withdrawn.' : 'Write why they are inactive.');
      if (joined && left && left <= joined) return dlgErr(d, 'The day they left must come after the day they joined.');
      const newName = fullName({ sur, first, mi });
      // Who this is (the name check): a child once on the list, and the same name twice only when the teacher says so.
      x.disabled = true;
      const { who, open, child } = await names.answer();
      x.disabled = false;
      if (!d.isConnected) return;
      if (open) return dlgErr(d, 'Choose who this is: one of these children, or another child.');
      const there = child ? s.rows.findIndex((q) => q !== r && q.lid === child.id) : -1;
      if (there >= 0) return dlgErr(d, `${child.name} is on this list already: No. ${there + 1}, ${fullName(s.rows[there])}.`);
      const on = isNew || newName !== fullName(r) ? onList({ sur, first, mi }, isNew ? null : r) : null;
      if (on?.here && twice !== newName) { twice = newName; x.textContent = isNew ? 'Add anyway' : 'Save anyway'; return dlgErr(d, `${on.text} If this is another child, add their M.I., or click “${x.textContent}”.`); }
      const is = child ? { lid: child.id } : {};
      if (isNew) {
        if (s.rows.length >= MAX_ROWS) return dlgErr(d, `AHA's sheet holds ${MAX_ROWS} ${WHOS}${MEAL ? '' : ' in a class'}.`);
        const row = { sur, first, mi, marks: '.'.repeat(s.dates.length), fut: '.'.repeat((s.futureDates || []).length), notes: {}, bl: 'No Assessment', ml: 'No Assessment', el: 'No Assessment', anec: '', ...(joined ? { joined } : {}), ...(s.classId ? { add: true, ...(who === 'new' ? { other: true } : {}) } : {}), ...is };
        change(`Added ${newName}`, s.name, () => { s.rows.push(row); }, { log: () => log(`Added ${newName} as No. ${s.rows.indexOf(row) + 1}${joined ? `, in the class from ${long(joined)}` : ''}`, s.name) });
        showRow(s.rows.indexOf(row));
        toast(`${newName} added as No. ${s.rows.indexOf(row) + 1}.`, true);
        return;
      }
      // Nothing real is lost: no date may hide a mark that is already there.
      const marks = fullMarks(s, r);
      const early = joined ? all.findIndex((dd, k) => marks[k] !== '.' && dd < joined) : -1;
      if (early >= 0) return dlgErr(d, `${r.first} has a mark on ${long(all[early])}, before that day. Pick an earlier day, or clear that mark first.`);
      const late = left ? all.findIndex((dd, k) => marks[k] !== '.' && dd >= left) : -1;
      if (late >= 0) return dlgErr(d, `${r.first} has a mark on ${long(all[late])}, on or after that day. Pick a later day, or clear that mark first.`);
      const lines = [], oldName = fullName(r);
      if (oldName !== newName) lines.push(`Name changed: ${oldName} → ${newName}`);
      if ((r.joined || '') !== joined) lines.push(joined ? `${newName}: in the class from ${long(joined)}` : `${newName}: in the class from the first class`);
      if (out && (!wasOut || (r.left || '') !== left || outOf(r) !== st || (r.why || '') !== why)) lines.push(`${newName} marked ${OUT_ALL[st]} from ${long(left)}: ${why}`);
      if (!out && wasOut) lines.push(`${newName} is back in the class`);
      if (child && !r.lid) lines.push(`${newName}: ${child.database ? 'found in the Centralized Database' : 'found in Students'}`);
      if (!lines.length) { hideFloating(); return; }
      change(lines.length === 1 ? lines[0] : `${newName}: details changed`, s.name, () => {
        Object.assign(r, { sur, first, mi, ...is });
        if (joined) r.joined = joined; else delete r.joined;
        // AHA's TaRL levels have Dropped (Midline and Endline). Withdrawn shows there by itself (lvOf); Inactive has no level.
        const lv = (from, to) => { if (KIND === 'tarl') for (const f of ['ml', 'el']) if (r[f] === from) r[f] = to; };
        if (out) { r.left = left; r.out = st; r.why = why; if (st === 'dropped') lv('No Assessment', 'Dropped'); else lv('Dropped', 'No Assessment'); }
        else { delete r.left; delete r.out; delete r.why; if (wasOut) lv('Dropped', 'No Assessment'); if (isMoved) r.back = true; }
      }, { log: () => lines.forEach((l) => log(l, s.name)) });
      toast(lines.join(' · '), true);
    });
  }
  /** An achiever's moves, newest first; one recorded by mistake can be taken back by who recorded it or the Center Lead. */
  function movesDialog(i) {
    const s = sec(), r = s.rows[i], list = movesOf(s, r);
    const d = openDialog(`<h2>Moves</h2><div class="sub">${esc(fullName(r))} · ${esc(s.name)}</div>
      <div class="mvl">${list.map((m) => `<div class="mvi">${moveIcon(m)}<div><b>${esc(moveFrom(m))} <span class="ar">→</span> ${esc(moveTo(m))}</b><span>${long(m.date)}${m.by ? ` · ${esc(m.by)}` : ''}</span>${m.note ? `<span class="nt">${esc(m.note)}</span>` : ''}</div>
        ${m.canRemove ? `<button class="btn sm ghost" data-rm="${esc(m.id)}" title="For a move recorded by mistake">Take back</button>` : ''}</div>`).join('')}</div>
      <div class="ft"><span class="sp"></span><button class="btn ghost" data-x="close">Close</button>${leftOf(r) ? '' : `<button class="btn primary" data-x="move">${ic('plus')}Record a move</button>`}</div>`);
    d.addEventListener('click', async (e) => {
      const rm = e.target.closest('[data-rm]'), x = e.target.closest('[data-x]');
      if (rm) {
        const m = list.find((v) => v.id === rm.dataset.rm);
        const text = m.kind === 'level' ? `Their level goes back to what it was before: ${moveFrom(m)} → ${moveTo(m)}, ${long(m.date)}.`
          : `Their place in ${moveFrom(m)} opens again${m.toClass ? `, and the place in ${moveTo(m)} goes` : ''}.`;
        if (!await confirmBox('Take back this move?', text, 'Take back')) return;
        parent.postMessage({ type: 'moveRemove', id: m.id, section: s.key, row: i, sur: r.sur, first: r.first }, location.origin);
        return;
      }
      if (!x) return;
      if (x.dataset.x === 'move') askMove(i); else hideFloating();
    });
    setTimeout(() => d.querySelector('.ft .btn:last-child')?.focus(), 0);
  }
  /** Selects a row's name and brings it into view (a new name goes to its A–Z place, not to the bottom). */
  function showRow(i) {
    if (i < 0 || compact()) return;
    SEL = { r: i, f: 'sur' };
    render();
    selCell(SEL)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ------------------------------------------------------------------ assessment columns (Plan 13, step 15)
  // AHA adds an assessment's columns to its own file (Q25): "Add a column" with the column's name as in AHA's file, so
  // the export fills that column. A column AHA's file already names comes from the file and cannot be renamed here.
  const colKey = (c) => c.replace(/\s+/g, ' ').trim().toLowerCase();
  function acolDialog(j) {
    const isNew = j == null, name = isNew ? '' : S.acols[j];
    const used = isNew ? 0 : Object.values(S.secs).reduce((a, s) => a + s.rows.filter((r) => r.as && r.as[name]).length, 0);
    const d = openDialog(`<h2>${isNew ? 'Add an assessment column' : 'Assessment column'}</h2>
      <div class="sub">${isNew ? "For an assessment AHA adds. Name it as AHA's file names the column under ASSESSMENTS, so the export fills it. Until AHA's file has that column, it stays in Pocket Lessons." : `${used} Super Parent${used === 1 ? ' has' : 's have'} a value in it.`}</div>
      <label class="flabel">Column name<input class="field" id="acName" value="${esc(name)}" maxlength="60" placeholder="e.g. Pre-test"></label>
      <div class="err" hidden></div>
      <div class="ft">${isNew ? '' : `<button class="btn ghost danger-t" data-x="remove" ${used ? 'disabled title="Clear its values first"' : ''}>Remove column</button>`}<span class="sp"></span>
        <button class="btn ghost" data-x="close">Cancel</button><button class="btn primary" data-x="save">${isNew ? 'Add column' : 'Save'}</button></div>`, 'small');
    d.addEventListener('click', (e) => {
      const x = e.target.closest('[data-x]');
      if (!x || x.disabled) return;
      if (x.dataset.x === 'close') { hideFloating(); return; }
      if (x.dataset.x === 'remove') { change(`Removed the assessment column “${name}”`, 'Assessments', () => { S.acols.splice(j, 1); }); SEL = null; return; }
      const v = $('#acName').value.replace(/\s+/g, ' ').trim();
      if (!v) return dlgErr(d, 'Type the column name.');
      if (S.acols.some((c, k) => k !== j && colKey(c) === colKey(v))) return dlgErr(d, 'There is a column with that name already.');
      if (isNew && S.acols.length >= 12) return dlgErr(d, 'Up to 12 assessment columns.');
      if (!isNew && v === name) { hideFloating(); return; }
      if (isNew) { change(`Added the assessment column “${v}”`, 'Assessments', () => { S.acols.push(v); }); toast(`Column “${v}” added. Click a cell under it to type.`, true); return; }
      change(`Renamed the assessment column “${name}” → “${v}”`, 'Assessments', () => {
        S.acols[j] = v;
        for (const s of Object.values(S.secs)) for (const r of s.rows) if (r.as && name in r.as) { r.as[v] = r.as[name]; delete r.as[name]; }
      });
    });
  }

  // ------------------------------------------------------------------ the class: name, teacher, class days
  function classDialog() {
    const s = sec(), all = fullDates(s), last = all[all.length - 1] || TODAY, days = new Set(s.meta.days);
    const d = openDialog(`<h2>Class details</h2>
      <div class="sub">${esc(s.name)} · first class ${all[0] ? long(all[0]) : '—'} · ${all.length} class days. Days that already have marks never change.</div>
      <div class="row2"><label class="flabel">Class name<input class="field" id="kName" value="${esc(s.name)}" maxlength="80"></label>
        <label class="flabel">Teacher<input class="field" id="kTeacher" value="${esc(s.teacher)}" maxlength="120"></label></div>
      <span class="flabel">Class days <span class="hint inline">from today on</span></span>
      <div class="chips" id="kDays">${[1, 2, 3, 4, 5, 6].map((n) => `<button data-day="${n}" class="${days.has(n) ? 'on' : ''}">${DAY[n]}</button>`).join('')}</div>
      <div class="row2"><label class="flabel">Last class<input class="field" type="date" id="kLast" value="${last}"></label>
        <label class="flabel">Add one class day<input class="field" type="date" id="kExtra"><span class="hint">A make-up class, or a day that was missed.</span></label></div>
      <div class="err" hidden></div>
      <div class="ft"><span class="sp"></span><button class="btn ghost" data-x="close">Cancel</button><button class="btn primary" data-x="save">Save</button></div>`);
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-day]');
      if (b) { const n = +b.dataset.day; if (days.has(n)) days.delete(n); else days.add(n); b.classList.toggle('on', days.has(n)); return; }
      const x = e.target.closest('[data-x]');
      if (!x) return;
      if (x.dataset.x === 'close') { hideFloating(); return; }
      const name = $('#kName').value.trim(), teacher = $('#kTeacher').value.trim(), newLast = $('#kLast').value, extra = $('#kExtra').value;
      const nd = [...days].sort((a, b2) => a - b2), oldDays = s.meta.days.slice().sort((a, b2) => a - b2);
      if (!name) return dlgErr(d, 'Type the class name.');
      if (Object.values(S.secs).some((o) => o !== s && o.name.toLowerCase() === name.toLowerCase())) return dlgErr(d, 'Another class in this tracker already has that name.');
      if (!newLast) return dlgErr(d, 'Pick the last class.');
      if (extra && all.includes(extra)) return dlgErr(d, `${long(extra)} is already a class day.`);
      const daysChanged = nd.join() !== oldDays.join(), lastChanged = newLast !== last, lines = [];
      if (!nd.length && (daysChanged || lastChanged)) return dlgErr(d, 'Pick the class days, so the new class days can be set.');
      if (name !== s.name) lines.push(`Class renamed: ${s.name} → ${name}`);
      if (teacher !== s.teacher) lines.push(`Teacher: ${s.teacher || '—'} → ${teacher || '—'}`);
      if (daysChanged) lines.push(`Class days: ${s.meta.label || '—'} → ${dayLabel(nd)} (from ${short(TODAY)})`);
      if (lastChanged) lines.push(`Last class: ${long(last)} → ${long(newLast)}`);
      if (extra) lines.push(`Added a class day: ${dayName(extra)}, ${long(extra)}`);
      if (!lines.length) { hideFloating(); return; }
      const oldName = s.name;
      change(lines.length === 1 ? lines[0] : `${name}: class details changed`, name, () => {
        const withMarks = all.filter((_, k) => s.rows.some((r) => fullMarks(s, r)[k] !== '.'));
        let list = all;
        if (daysChanged || lastChanged) {
          const past = all.filter((dd) => dd < TODAY);
          const keepFuture = daysChanged ? [] : all.filter((dd) => dd >= TODAY && dd <= newLast);
          const gen = classDays(daysChanged ? TODAY : addDays(last, 1), newLast, nd);
          list = [...past, ...keepFuture, ...gen, ...withMarks];
        }
        if (extra) list = [...list, extra];
        if (name !== oldName) for (const c of S.cdt) { const ns = namesIn(c.section); if (ns.includes(oldName)) c.section = joinNames(ns.map((nn) => (nn === oldName ? name : nn))); }
        s.name = name; s.teacher = teacher; s.days = nd;
        setDates(s, list);
        s.meta = metaFor(s.key, s);
      }, { log: () => lines.forEach((l) => log(l, name)) });
      toast(lines.join(' · '), true);
    });
  }
  // A class day's own menu: fill it, cancel it, or remove a day that was never a class day.
  function colMenu(th, k) {
    hideFloating();
    const s = sec(), d = s.dates[k], c = cancelledOn(s, k), marksIn = hasMarks(s, k);
    const unmarked = c ? 0 : s.rows.filter((r) => inClass(r, d) && r.marks[k] === '.').length;
    const m = document.createElement('div');
    m.className = 'menu';
    m.setAttribute('role', 'menu');
    const inDay = s.rows.filter((r) => inClass(r, d)).length, done = inDay - unmarked;
    const sub = c ? `No class · ${esc(c.reason || 'cancelled')} (CDT)` : marksIn ? `${done} of ${inDay} marked` : k === s.today ? 'Today · not marked yet' : 'Not marked yet';
    m.innerHTML = `<div class="mh"><b>Session ${k + 1} · ${dayName(d)}, ${short(d)}</b><span>${sub}</span></div>`
      + (unmarked ? `<button class="mi" data-c="fill" role="menuitem">${ic('check')}<span class="tx">Fill the rest with P</span><span class="tag">${unmarked}</span></button>` : '')
      + (c ? `<button class="mi" data-c="cdt" role="menuitem">${ic('pen')}<span class="tx">Edit its CDT entry…</span></button>`
        : !marksIn ? `<button class="mi" data-c="cancel" role="menuitem">${ic('calx')}<span class="tx">No class this day (CDT)…</span></button>` : '')
      + `<div class="sep"></div>${marksIn ? `<button class="mi mute" disabled>${ic('info')}<span class="tx">Has marks: stays a class day</span></button>`
        : `<button class="mi mute" data-c="remove" role="menuitem">${ic('x')}<span class="tx">Remove this class day</span></button>`}`;
    document.body.appendChild(m); floating.push(m);
    place(m, th, 'below');
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-c]');
      if (!b) return;
      hideFloating();
      const a = b.dataset.c;
      if (a === 'fill') fillRest(s, k);
      else if (a === 'cancel') cdtDialog({ date: d, key: s.key });
      else if (a === 'cdt') cdtDialog({ index: S.cdt.indexOf(c) });
      else if (a === 'remove') {
        if (!await confirmBox(`Remove ${dayName(d)}, ${long(d)}?`, 'For a day that was never a class day: its column goes. It has no marks, so nothing is lost, and you can undo it.', 'Remove the day')) return;
        change(`Removed the class day ${long(d)}`, s.name, () => { setDates(s, fullDates(s).filter((x) => x !== d)); });
        toast(`Removed ${long(d)}.`, true);
      }
    });
  }

  // ------------------------------------------------------------------ CDT: cancel a class, edit or delete an entry
  function cdtDialog(o = {}) {
    const keys = Object.keys(S.secs), edit = Number.isInteger(o.index) && o.index >= 0, c = edit ? S.cdt[o.index] : null;
    let reason = c ? c.reason : '', pre = o.key || (isSection() ? S.tab : keys[0]), keepText = '';
    if (c) {
      const ns = namesIn(c.section), match = keys.filter((k) => ns.includes(S.secs[k].name));
      if (keys.length > 1 && match.length === keys.length) pre = '*';
      else if (match.length === 1 && ns.length === 1) pre = match[0];
      else { pre = '__keep'; keepText = c.section; }
    }
    const opts = keys.map((k) => `<option value="${esc(k)}" ${k === pre ? 'selected' : ''}>${esc(S.secs[k].name)}</option>`).join('')
      + (keys.length > 1 ? `<option value="*" ${pre === '*' ? 'selected' : ''}>All classes (${esc(keys.map((k) => S.secs[k].name).join(', '))})</option>` : '')
      + (keepText ? `<option value="__keep" selected>${esc(keepText)}</option>` : '');
    const sched = c ? c.sched : 'Whole Day', status = c ? c.status : 'For Scheduling';
    const make = c && isIso(c.makeup) ? c.makeup : '', makeText = c && c.makeup && !isIso(c.makeup) ? c.makeup : '';
    const d = openDialog(`<h2>${edit ? 'CDT entry' : 'Cancel a class'}</h2>
      <div class="sub">${edit ? 'Change it, or delete it if the class was held after all: the day becomes a class day again.' : 'It goes to the Class Disruption Tracker (CDT). The day shows as "No class" in the sheet and counts in no one\'s attendance.'}</div>
      <div class="row2"><label class="flabel">Class<select class="field" id="cSec">${opts}</select></label>
        <label class="flabel">Date<input class="field" type="date" id="cDate" value="${c ? c.date : o.date || TODAY}"></label></div>
      <div class="row2"><label class="flabel">Schedule<select class="field" id="cSched">${CDT_SCHED.map((x) => `<option ${x === sched ? 'selected' : ''}>${x}</option>`).join('')}${sched && !CDT_SCHED.includes(sched) ? `<option selected>${esc(sched)}</option>` : ''}</select></label>
        <label class="flabel">Status<select class="field" id="cStatus"><option value="" ${!status ? 'selected' : ''}>—</option>${CDT_STATUS.map((x) => `<option ${x === status ? 'selected' : ''}>${x}</option>`).join('')}${status && !CDT_STATUS.includes(status) ? `<option selected>${esc(status)}</option>` : ''}</select></label></div>
      <span class="flabel">Reason</span><div class="chips" style="margin-top:6px">${CDT_REASONS.map((x) => `<button data-c="${x}" class="${x === reason ? 'on' : ''}">${x}</button>`).join('')}${reason && !CDT_REASONS.includes(reason) ? `<button data-c="${esc(reason)}" class="on">${esc(reason)}</button>` : ''}</div>
      <label class="flabel">Make-up class (optional)<input class="field" type="date" id="cMake" value="${make}">${makeText ? `<span class="hint">Recorded as "${esc(makeText)}": kept unless you pick a date.</span>` : ''}</label>
      <div class="err" hidden></div>
      <div class="ft">${edit ? '<button class="btn ghost danger-t" data-x="delete">Delete entry</button>' : ''}<span class="sp"></span>
        <button class="btn ghost" data-x="close">${edit ? 'Close' : 'Keep the class'}</button>
        <button class="btn primary${edit ? '' : ' danger'}" data-x="ok">${edit ? 'Save changes' : 'Cancel the class'}</button></div>`);
    d.addEventListener('click', async (e) => {
      const ch = e.target.closest('[data-c]');
      if (ch) { reason = ch.dataset.c; d.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', b === ch)); return; }
      const x = e.target.closest('[data-x]');
      if (!x) return;
      if (x.dataset.x === 'close') { hideFloating(); return; }
      const label0 = c ? `${c.section}, ${c.date ? long(c.date) : ''}` : '';
      if (x.dataset.x === 'delete') {
        if (!await confirmBox('Delete this CDT entry?', `${label0}. The day becomes a class day again, ready for marks. You can undo it.`, 'Delete entry')) return;
        change(`Deleted CDT entry: ${label0}`, c.section, () => { S.cdt.splice(o.index, 1); }, { log: `Deleted CDT entry: ${label0} (a class day again)` });
        toast('CDT entry deleted.', true);
        return;
      }
      const which = $('#cSec').value, date = $('#cDate').value;
      const ks = which === '*' ? keys : which === '__keep' ? keys.filter((k) => namesIn(keepText).includes(S.secs[k].name)) : [which];
      if (!date) return dlgErr(d, 'Pick the date.');
      if (!reason) return dlgErr(d, 'Pick a reason.');
      for (const k of ks) {
        const s = S.secs[k], col = s.dates.indexOf(date);
        if (col >= 0 && hasMarks(s, col)) return dlgErr(d, `${s.name} already has attendance for ${long(date)}. Clear those marks first.`);
      }
      const section = which === '__keep' ? keepText : joinNames(ks.map((k) => S.secs[k].name));
      const entry = {
        center: c ? c.center : (RAW.center || '').replace(/^AHA\s+/, ''), date, teacher: c && which === pre ? c.teacher : S.secs[ks[0]]?.teacher || '',
        section, sched: $('#cSched').value, reason, makeup: $('#cMake').value || makeText, status: $('#cStatus').value,
      };
      if (!edit) {
        change(`Cancelled class: ${section}, ${long(date)}`, section, () => { S.cdt.push(entry); }, { log: `Cancelled class: ${section}, ${long(date)} (${reason})` });
        toast(`${section}, ${long(date)}: no class (${reason}). Added to the CDT.`, true);
        return;
      }
      const what = [['date', 'date'], ['section', 'class'], ['sched', 'schedule'], ['reason', 'reason'], ['makeup', 'make-up class'], ['status', 'status']]
        .filter(([f]) => (c[f] || '') !== (entry[f] || '')).map(([f, t]) => `${t} ${c[f] || '—'} → ${entry[f] || '—'}`);
      if (!what.length) { hideFloating(); return; }
      change(`Edited CDT entry: ${section}, ${long(date)}`, section, () => { S.cdt[o.index] = entry; }, { log: `Edited CDT entry (${label0}): ${what.join('; ')}` });
      toast('CDT entry saved.', true);
    });
  }

  // ------------------------------------------------------------------ events
  // From a box that is open straight to another cell: closing the box draws the sheet again, so the cell that was
  // pressed is gone before the click arrives. The same cell of the new sheet is clicked instead.
  let pressed = null;
  document.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest?.('#body td.ed, #body td.mk'), open = $('#body td.ed input');
    pressed = cell && open && !cell.contains(open) && isSection() ? { cell, row: sec().rows[+cell.dataset.r], f: cell.dataset.f, k: cell.dataset.k } : null;
  }, true);
  document.addEventListener('mouseup', () => {
    const p = pressed;
    pressed = null;
    if (!p || p.cell.isConnected || !p.row) return;
    setTimeout(() => {
      const i = isSection() ? sec().rows.indexOf(p.row) : -1;
      if (i >= 0) (p.k != null ? cellOf(i, +p.k) : $(`#body td.ed[data-r="${i}"][data-f="${p.f}"]`))?.click();
    });
  });
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('[data-grip]')) return; // the handle only drags
    if (t.closest('td.ed input')) return; // a click in the box that is open (a double-click on the cell too) is its own
    if (floating.length && !t.closest('.menu, .pop, .dialog')) {
      if (t.closest('.scrim')) { hideFloating(); return; }
      const keep = t.closest('td.mk, td.ed, [data-pea], th.d, td.no, [data-act], [data-tab], [data-part], [data-go], [data-mvs]');
      hideFloating();
      if (!keep) return;
    }
    const tab = t.closest('[data-tab]');
    if (tab) { const k = tab.dataset.tab; if (S.secs[k]) openSection(k); else { S.tab = k; SEL = null; save(); render(false); $('#body').scrollTo(0, 0); } return; }
    const part = t.closest('[data-part]');
    if (part) { setPart(part.dataset.part === 'lev' ? 'lev' : 'att'); return; }
    const go = t.closest('[data-go]');
    if (go) { goTo(go.dataset.go); return; }
    const pair = t.closest('[data-pair]');
    if (pair) { S.sumPair = +pair.dataset.pair; render(); $(`[data-pair="${S.sumPair}"]`)?.focus(); return; }
    const act = t.closest('[data-act]');
    if (act) {
      const a = act.dataset.act, s = isSection() ? sec() : null;
      if (a === 'list' || a === 'sheet') { S.view = a; save(); render(false); if (a === 'sheet') { if (S.part === 'lev') $('#body').scrollLeft = 0; else toToday(); } }
      else if (a === 'fill' && s && s.today >= 0) fillRest(s, s.today);
      else if (a === 'cancel') cdtDialog();
      else if (a === 'add' && s) achieverDialog(null);
      else if (a === 'fam' && s) parent.postMessage({ type: 'parents', section: S.tab, have: s.rows.map((r) => r.fam).filter(Boolean), room: MAX_ROWS - s.rows.length }, location.origin);
      else if (a === 'acol' && s) acolDialog(null);
      else if (a === 'contacts') { CONTACT_ERR = ''; ASKED.clear(); render(); }
      else if (a === 'class' && s) classDialog();
      else if (a === 'az' && s) sortAz();
      else if (a === 'undo') undo();
      else if (a === 'redo') redo();
      else if (a === 'keys') showKeys();
      else if (a === 'toastx') { const el = $('.toast'); if (el) el.hidden = true; }
      return;
    }
    const mvs = t.closest('[data-mvs]');
    if (mvs) { const i = +mvs.dataset.mvs, s = sec(); if (movesOf(s, s.rows[i]).length) movesDialog(i); else askMove(i); return; }
    const cd = t.closest('[data-cdt]');
    if (cd) { cdtDialog({ index: +cd.dataset.cdt }); return; }
    const ac = t.closest('[data-acol]');
    if (ac) { acolDialog(+ac.dataset.acol); return; }
    const ad = t.closest('[data-abs-del]');
    if (ad) { const a = S.abs[+ad.dataset.absDel]; if (a) change(`${a.name}: off the absentee list for ${monthLabel(a.month)}`, 'Absentees', () => { S.abs.splice(+ad.dataset.absDel, 1); }); return; }
    const col = t.closest('th.d');
    if (col && col.dataset.k != null) { colMenu(col, +col.dataset.k); return; }
    const row = t.closest('[data-row]');
    if (row) { achieverDialog(+row.dataset.row); return; }
    const pea = t.closest('[data-pea]');
    if (pea && !pea.disabled) { const s = sec(); choose(+pea.dataset.r, s.today, pea.dataset.pea); return; }
    const mk = t.closest('td.mk');
    if (mk) {
      const s = sec(), i = +mk.dataset.r, k = +mk.dataset.k;
      if (mk.classList.contains('cx')) { const c = cancelledOn(s, k); toast(`No class: ${c?.reason || 'cancelled'} (CDT${c?.status ? ` · ${c.status}` : ''}). Click the date to edit it.`); return; }
      if (mk.classList.contains('out')) { const r = s.rows[i]; toast(`${r.first} is not in the class on ${long(s.dates[k])}. Click No. ${i + 1} to change the dates.`); return; }
      SEL = { r: i, k }; render();
      markMenu(cellOf(i, k), i, k);
      return;
    }
    const ed = t.closest('td.ed');
    if (ed) {
      const i = +ed.dataset.r, f = ed.dataset.f;
      SEL = { r: i, f }; render();
      const cell = $(`#body td.ed[data-r="${i}"][data-f="${f}"]`);
      if (f === 'bl' || f === 'ml' || f === 'el') levelMenu(cell, i, f);
      else if (isSc(f)) { if (KIND === 'computer') scoreMenu(cell, i, +f.slice(3)); else editScore(cell, i, +f.slice(3)); }
      else editText(cell, i, f);
      return;
    }
    const fin = t.closest('[data-fin]');
    if (fin) { const [k, i] = fin.dataset.fin.split('|'); const r = S.secs[k]?.rows[+i]; if (r) parent.postMessage({ type: 'enrol', section: k, row: +i, name: fullName(r), sur: r.sur, first: r.first, cls: S.secs[k].name }, location.origin); }
  });
  document.addEventListener('mouseover', (e) => {
    const c = e.target.closest?.('#body td.mk.nt');
    if (!c || floating.length) return;
    const n = sec().rows[+c.dataset.r].notes[+c.dataset.k];
    if (n) showNote(c, n);
  });
  document.addEventListener('mouseout', (e) => { if (e.target.closest?.('#body td.mk.nt')) hideNote(); });
  // ------------------------------------------------------------------ keyboard (laptops and desktops)
  // Like a spreadsheet: single letters act on the sheet only, never while typing in a box. Inside the portal, keys
  // pressed outside the frame (on its top bar) are passed in, so the shortcuts work wherever the focus is.
  const ROUND_KEYS = HAS_LEVELS ? ROUNDS : [];
  function shortcutGroups() {
    return [
      ['Marking', [['P · E · A', 'Present, Excused or Absent on the selected day (Enter or ↓ goes to the next achiever)'], ['N', 'The reason (note) for the selected E or A'], ['Delete', 'Clear the selected mark'], ['F', 'Fill the rest of the day with P: the selected day, or today'], ['M', 'Mark today: the first achiever not marked yet'], ['C', 'Cancel a class on the selected day (the CDT form)']]],
      ['Moving around', [['← ↑ → ↓', 'Move between cells (Enter goes down)'], ['Tab · Shift+Tab', 'Next or previous cell'], ['Alt+↑ · Alt+↓', 'Move the achiever up or down in the list'], ['T', "Go to today's column"], ['L', `Switch between Attendance and ${PART2[0].replace('&amp;', '&')}`], ['[ · ]', 'Previous or next tab (Summary, CDT, the classes, Change history)']]],
      HAS_LEVELS ? ['Learning Levels and Anecdote', [[`1 – ${LEVELS.length}`, `On a level cell, pick the level: ${LEVELS.map((l, n) => `${n + 1} ${lvName(l)}`).join(', ')}`], ['0', 'No Assessment'], ...(OUT_LEVELS.length ? [['D', 'Dropped (Midline and Endline)']] : []), ['W', 'Withdrawn (Midline and Endline): opens the details, for the day and the reason'], ['F2', 'Open the level list, or edit the name or anecdote']]]
        : NSC ? ['Scores and Anecdote', [[KIND === 'computer' ? '1 – 4' : '0 – 9', KIND === 'computer' ? 'On a score cell, the score (AHA\'s 1 to 4)' : 'On a score cell, the score (F2 types any number)'], ['Delete', 'Clear the selected score'], ['F2', 'Edit the score, the anecdote or the name']]]
          : MEAL ? ['Group, Assessments and Anecdote', [['F2', `Edit the ${GROUP_LABEL}, an assessment, the anecdote or the name`]]]
            : ['Anecdote', [['F2', 'Edit the anecdote or the name']]],
      ['Anywhere', [['Ctrl+Z · Ctrl+Y', 'Undo · Redo'], ['Esc', 'Close a menu or form'], ['?', 'This list']]],
    ];
  }
  function showKeys() {
    const d = openDialog(`<h2>Keyboard shortcuts</h2>
      <div class="sub">On a laptop or desktop. Click a cell first, then type. Single letters never act while you are typing in a box.</div>
      <div class="keys">${shortcutGroups().map(([t, rows]) => `<div class="kg"><h3>${esc(t)}</h3>${rows.map(([k, w]) => `<div class="kr"><span class="kk">${k.split(' · ').map((x) => `<kbd>${esc(x)}</kbd>`).join('<i>·</i>')}</span><span class="kw">${esc(w)}</span></div>`).join('')}</div>`).join('')}</div>
      <div class="ft"><span class="sp"></span><button class="btn primary" data-x="close">Close</button></div>`, 'keysdlg');
    d.addEventListener('click', (e) => { if (e.target.closest('[data-x="close"]')) hideFloating(); });
    setTimeout(() => d.querySelector('[data-x="close"]')?.focus(), 0);
  }
  function stepTab(dir) {
    const order = ['sum', 'cdt', ...(KIND === 'alpabasa' ? ['fin'] : MEAL ? ['abs'] : []), ...(MEAL ? [] : ['home']), ...Object.keys(S.secs), 'hist'];
    const k = order[(order.indexOf(S.tab) + dir + order.length) % order.length];
    if (S.secs[k]) openSection(k); else { S.tab = k; SEL = null; save(); render(false); $('#body').scrollTo(0, 0); }
  }
  function goToday() {
    const s = sec();
    if (s.today < 0) { toast(`No class today · ${s.meta.label}.`); return; }
    S.part = 'att';
    SEL = { r: SEL ? SEL.r : 0, k: s.today };
    const b = $('#body'), y = b.scrollTop;
    save(); render(false);
    b.scrollTop = y;
    toToday();
    selCell(SEL)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // L switches the sheet between its two views, keeping the achiever.
  function goLevels() {
    const s = sec(), i = SEL ? SEL.r : 0, r = s.rows[i];
    if (S.part === 'lev') { SEL = r && s.today >= 0 ? { r: i, k: s.today } : null; setPart('att'); return; }
    if (!r) { setPart('lev'); return; }
    // The first round not assessed yet for this achiever (Baseline when all are done).
    SEL = { r: i, f: HAS_LEVELS ? ROUNDS.find((f) => !r[f] || r[f] === 'No Assessment') || 'bl' : fieldsNow().find((f) => (isSc(f) ? scOf(r, +f.slice(3)) == null : f.startsWith('as:') ? !asOf(r, +f.slice(3)) : !r[f])) || fieldsNow()[0] };
    setPart('lev');
    selCell(SEL)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function onKey(e) {
    if (e.target?.closest?.('input, textarea, select')) return;
    const key = e.key, low = key.length === 1 ? key.toLowerCase() : key, mod = e.ctrlKey || e.metaKey;
    if (mod && !floating.length) {
      if (low === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
      if (low === 'y' || (low === 'z' && e.shiftKey)) { e.preventDefault(); redo(); return; }
    }
    if (key === 'Escape' && DRAG) { endDrag(false); return; }
    if (e.altKey && !mod && (key === 'ArrowUp' || key === 'ArrowDown') && SEL && !floating.length && isSection() && !(compact() && S.view === 'list')) {
      e.preventDefault(); moveRow(SEL.r, SEL.r + (key === 'ArrowUp' ? -1 : 1));
      if (SEL) selCell(SEL)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return;
    }
    if (mod || e.altKey) return;
    if (key === 'Escape') { hideFloating(); return; }
    if (!floating.length && key === '?') { e.preventDefault(); showKeys(); return; }
    if (!floating.length && (key === '[' || key === ']')) { e.preventDefault(); stepTab(key === ']' ? 1 : -1); return; }
    if (!isSection() || (compact() && S.view === 'list')) return;
    const s = sec(), r = SEL ? s.rows[SEL.r] : null;
    // On the selected cell, even with its menu open: P / E / A on a day, a level by its number on a level cell.
    if (r && SEL.k != null) {
      const K = key.toUpperCase(), locked = colState(s, SEL.k) === 'cancelled' || !inClass(r, s.dates[SEL.k]);
      if (['P', 'E', 'A'].includes(K) && !locked) { e.preventDefault(); hideFloating(); choose(SEL.r, SEL.k, K); return; }
    }
    if (r && ROUND_KEYS.includes(SEL.f)) {
      const pick = /^[1-9]$/.test(key) && +key <= LEVELS.length ? LEVELS[+key - 1] : key === '0' ? 'No Assessment' : low === 'd' && OUT_LEVELS.includes('Dropped') ? 'Dropped' : low === 'w' ? WD : null;
      if (pick) {
        e.preventDefault(); hideFloating();
        if ((OUT_LEVELS.includes(pick) || pick === WD) && SEL.f === 'bl') { toast(`Baseline cannot be ${pick}. For an achiever who left, click their No. and choose Dropped, Withdrawn or Inactive.`); return; }
        setLevel(SEL.r, SEL.f, pick);
        if (pick !== WD) moveSel(1, 0);
        return;
      }
    }
    if (r && isSc(SEL.f) && !floating.length) {
      const j = +SEL.f.slice(3);
      if (KIND === 'computer' && /^[1-4]$/.test(key)) { e.preventDefault(); setScore(SEL.r, j, +key); moveSel(1, 0); return; }
      if (KIND === 'arts' && /^[0-9]$/.test(key)) { e.preventDefault(); setScore(SEL.r, j, +key); moveSel(1, 0); return; }
      if (key === 'Backspace' || key === 'Delete') { e.preventDefault(); setScore(SEL.r, j, null); return; }
      if (key === 'F2') { e.preventDefault(); const c = selCell(SEL); if (c) { if (KIND === 'computer') scoreMenu(c, SEL.r, j); else editScore(c, SEL.r, j); } return; }
    }
    if (floating.length) return;
    const nav = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Enter: [1, 0], Tab: [0, e.shiftKey ? -1 : 1] }[key];
    if (nav && SEL) { e.preventDefault(); moveSel(...nav); return; }
    if (low === 't') { e.preventDefault(); goToday(); return; }
    if (low === 'l') { e.preventDefault(); goLevels(); return; }
    if (low === 'm') { e.preventDefault(); markToday(); return; }
    if (low === 'f') {
      e.preventDefault();
      const k = SEL && SEL.k != null ? SEL.k : s.today;
      if (k == null || k < 0) { toast('Click a class day first: there is no class today.'); return; }
      if (colState(s, k) === 'cancelled') { toast('No class on that day (CDT).'); return; }
      fillRest(s, k);
      return;
    }
    if (low === 'c') { e.preventDefault(); if (SEL && SEL.k != null) cdtDialog({ date: s.dates[SEL.k], key: s.key }); else cdtDialog(); return; }
    if (!r) return;
    if (SEL.k != null) {
      const locked = colState(s, SEL.k) === 'cancelled' || !inClass(r, s.dates[SEL.k]);
      if ((key === 'Backspace' || key === 'Delete') && !locked) { e.preventDefault(); choose(SEL.r, SEL.k, '.'); return; }
      if (low === 'n') {
        e.preventDefault();
        const m = r.marks[SEL.k];
        if (m === 'E' || m === 'A') reasonPop(SEL.r, SEL.k, m); else toast('A reason goes with an E or A: type E or A first.');
        return;
      }
      if (key === 'F2' && !locked) { e.preventDefault(); markMenu(cellOf(SEL.r, SEL.k), SEL.r, SEL.k); }
      return;
    }
    const cell = selCell(SEL);
    if (key === 'F2' && cell) { e.preventDefault(); if (ROUND_KEYS.includes(SEL.f)) levelMenu(cell, SEL.r, SEL.f); else editText(cell, SEL.r, SEL.f); return; }
    if (ROUND_KEYS.includes(SEL.f) && (key === 'Backspace' || key === 'Delete')) { e.preventDefault(); setLevel(SEL.r, SEL.f, 'No Assessment'); }
  }
  document.addEventListener('keydown', onKey);
  // Keys the portal passes in from its top bar.
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'key') return;
    const d = e.data;
    onKey({ key: String(d.key || ''), shiftKey: !!d.shiftKey, ctrlKey: !!d.ctrlKey, metaKey: !!d.metaKey, altKey: !!d.altKey, target: document.body, preventDefault() {} });
  });
  function markToday() {
    const s = sec();
    if (!s || s.today < 0) return;
    if (compact()) { S.view = 'list'; save(); render(false); return; }
    const i = s.rows.findIndex((r) => inClass(r, TODAY) && r.marks[s.today] === '.');
    S.part = 'att';
    SEL = { r: Math.max(0, i), k: s.today };
    save(); render(false);
    toToday();
    cellOf(SEL.r, SEL.k)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    toast(i < 0 ? 'Everyone is marked for today.' : 'Type P, E or A. Enter or ↓ goes to the next achiever.');
  }
  $('#markBtn').addEventListener('click', markToday);
  const exportNotice = () => toast('Export (AHA layout) for this tracker comes next. The example file has made-up data only.');
  $('#cancelBtn').addEventListener('click', () => cdtDialog());
  if (DS === 'server') { // the portal's top bar has the tracker's buttons (its export is AHA's own file, made on the server)
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'action') return;
      const n = e.data.name;
      if (n === 'mark') markToday();
      else if (n === 'cancel') cdtDialog();
      else if (n === 'undo') undo();
      else if (n === 'redo') redo();
      else if (n === 'close') hideFloating(); // the portal's dimmed top bar was clicked
    });
  }
  // "Go to…" above the sheet: a month, today, or the first class day not marked yet.
  // The monthly absentees: the month, adding a Super Parent, a reason, notes.
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'absMonth') { S.absMonth = t.value; render(false); return; }
    if (t.id === 'sumMonth' || t.id === 'sumCls') { S[t.id] = t.value; render(); $(`#${t.id}`)?.focus(); return; }
    if (t.id === 'absAdd' && t.value) {
      const name = t.value, m = S.absMonth || monthOf(TODAY);
      const r = Object.values(S.secs).flatMap((s) => s.rows).find((x) => fullName(x) === name);
      change(`${name}: on the absentee list for ${monthLabel(m)}`, 'Absentees', () => { S.abs.push({ month: m, name, reason: '', notes: '', ...(r && r.fam ? { fam: r.fam } : {}) }); });
      return;
    }
    if (t.dataset && t.dataset.absReason != null) { absChange(+t.dataset.absReason, 'reason', t.value); return; }
    if (t.dataset && t.dataset.absNotes != null) { absChange(+t.dataset.absNotes, 'notes', t.value.trim()); }
  });
  document.addEventListener('change', (e) => {
    const sel = e.target.closest?.('#goSel');
    if (!sel) return;
    const v = sel.value;
    sel.value = '';
    sel.blur(); // the sheet's keys work again straight away
    if (v) goTo(v);
  });
  $('#exportBtn').addEventListener('click', (e) => {
    if (DS !== 'example') { e.preventDefault(); exportNotice(); return; }
    toast('Downloading the example export (AHA layout). It holds the example data, not changes made in this demo.');
  });
  $('#reset').addEventListener('click', () => { if (confirm('Put back the data from the file? Changes made in this browser will be lost.')) { localStorage.removeItem(KEY); S = fresh(); SEL = null; UNDO.length = 0; REDO.length = 0; openSection(Object.keys(S.secs)[0]); } });
  // "Continue marking" from the Trackers page waits until the sheet is shown at its size (the frame starts hidden).
  let pendingMark = false;
  let wasCompact = compact(), lastW = window.innerWidth;
  window.addEventListener('resize', () => {
    // The frame can start small (before the portal shows it): when the layout changes, open at today again.
    if (compact() !== wasCompact) { wasCompact = compact(); render(false); if (isSection()) toToday(); }
    else if (window.innerWidth !== lastW && !$('.dialog')) hideFloating(); // menus sit at a cell; centred pop-ups stay
    lastW = window.innerWidth;
    if (pendingToday && $('#body').clientWidth) { pendingToday = false; if (isSection()) toToday(); }
    if (pendingMark && $('#body').clientWidth) { pendingMark = false; markToday(); }
  });

  // who is signed in, and which data this is
  const initials = ME.replace(/^(Tr\.|Teacher)\s+/i, '').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  $('#who').textContent = `${ME} · ${RAW.center}`;
  $('#avatar').textContent = initials || 'T';
  $('#dsTag').hidden = DS !== 'real';
  $('#footText').innerHTML = DS === 'real'
    ? `<b style="color:var(--bad)">Real learner records</b> from AHA's ${esc(RAW.center)} ${esc(RAW.program)} tracker (file of ${long(RAW.asOf)}). For AHA's QA on this computer only.<br><a href="?data=example">Show the made-up example instead</a>`
    : `Prototype with made-up data. Changes stay in this browser.${window.MOCK_REAL ? '<br><a href="./">Show the real AHA data</a>' : ''}`;

  // "home" is the For Home Visitation list (from the dashboard, 15 Dec); the parents' groups have none.
  if (OPEN && (S.secs[OPEN.section] || OPEN.section === 'sum' || (OPEN.section === 'home' && !MEAL))) S.tab = OPEN.section;
  if (isSection()) openSection(S.tab); else render(false);
  if (OPEN && OPEN.mark && isSection()) { if ($('#body').clientWidth) markToday(); else pendingMark = true; }
  if (OPEN && (OPEN.lid || OPEN.who) && isSection()) showRow(OPEN.lid, OPEN.who);

  // From the Learners page (18 Dec): the child's row (by the child, else by the name), shown in the middle and lit up for a moment.
  function showRow(lid, who) {
    const want = String(who || '').trim().toLowerCase();
    const full = (r) => `${r.sur}, ${r.first}${r.mi ? ` ${normMi(r.mi)}` : ''}`.trim().toLowerCase();
    const i = sec().rows.findIndex((r) => (lid && r.lid === lid) || (want && full(r) === want));
    if (i < 0) return;
    setTimeout(() => {
      const tr = $(`#body [data-r="${i}"], #body [data-row="${i}"]`)?.closest('tr');
      if (!tr) return;
      tr.classList.add('found');
      tr.scrollIntoView({ block: 'center', inline: 'nearest' });
      setTimeout(() => tr.classList.remove('found'), 4000);
    }, 250);
  }
  }
})();
